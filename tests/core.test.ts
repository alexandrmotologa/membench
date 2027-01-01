import { describe, expect, it } from "vitest";
import {
  BitemporalGraphEngine,
  buildWorldLedger,
  evaluateCiGates,
  evaluateEngineAtDay,
  exportReportCsv,
  exportReportJunitXml,
  exportScenarioJsonl,
  NaiveVectorStore,
  OverwriteKVStore,
  resolveWorldFact,
  RollingSummaryEngine,
  runBenchmarkReport,
  SCENARIOS,
} from "../src/core";
import { parseScenarioImport } from "../src/core/importer";

describe("World-state bitemporal timeline solver", () => {
  const saas = SCENARIOS.find((s) => s.id === "saas-account")!;

  it("handles ADD, SUPERSEDE, ALIAS_CORRECTION, and RETRACT deterministically", () => {
    const ledger90 = buildWorldLedger(saas.events, 90);
    expect(resolveWorldFact(ledger90, "Acme Cloud", "billing_hq", 10)?.value).toBe(
      "Berlin",
    );
    expect(resolveWorldFact(ledger90, "Acme Cloud", "billing_hq", 30)?.value).toBe(
      "London",
    );
    expect(resolveWorldFact(ledger90, "Acme Cloud", "billing_hq", 90)?.value).toBe(
      "Zurich",
    );
    expect(resolveWorldFact(ledger90, "Acme Cloud", "eu_data_opt_out", 20)?.value).toBe(
      "Enabled",
    );
    expect(resolveWorldFact(ledger90, "Acme Cloud", "eu_data_opt_out", 90)).toBeNull();
  });

  it("respects recordedDay visibility when queried before an update is recorded", () => {
    const ledger20 = buildWorldLedger(saas.events, 20);
    expect(resolveWorldFact(ledger20, "Acme Cloud", "billing_hq", 20)?.value).toBe(
      "Berlin",
    );
    expect(resolveWorldFact(ledger20, "Acme Cloud", "sla_tier", 20)?.value).toBe(
      "Growth-995",
    );
  });
});

describe("Four real reference memory engines", () => {
  const saas = SCENARIOS.find((s) => s.id === "saas-account")!;

  it("BitemporalGraphEngine achieves 100% BUA, 0% SFGR, 100% PTF, and 100% Abstention", () => {
    const { scorecard } = evaluateEngineAtDay(new BitemporalGraphEngine(), saas, 90);
    expect(scorecard.bua).toBe(1);
    expect(scorecard.sfgr).toBe(0);
    expect(scorecard.ptf).toBe(1);
    expect(scorecard.abstentionAccuracy).toBe(1);
  });

  it("NaiveVectorStore genuinely suffers stale fact ghosting (SFGR > 0)", () => {
    const { scorecard } = evaluateEngineAtDay(new NaiveVectorStore(), saas, 90);
    expect(scorecard.sfgr).toBeGreaterThan(0);
    expect(scorecard.bua).toBeLessThan(1);
  });

  it("OverwriteKVStore genuinely loses historical point-in-time fidelity (PTF < 1)", () => {
    const { scorecard } = evaluateEngineAtDay(new OverwriteKVStore(), saas, 90);
    expect(scorecard.ptf).toBeLessThan(1);
    expect(scorecard.abstentionAccuracy).toBe(1);
  });

  it("RollingSummaryEngine triggers compaction cycles and drops exact identifiers", () => {
    const { scorecard, inspection } = evaluateEngineAtDay(
      new RollingSummaryEngine(120),
      saas,
      90,
    );
    expect(inspection.compactionCount).toBeGreaterThan(0);
    expect(scorecard.bua).toBeLessThan(1);
    expect(
      scorecard.evaluations.some((ev) => ev.verdict === "COMPRESSION_LOSS"),
    ).toBe(true);
  });

  it("runs cleanly across all 3 enterprise scenarios", () => {
    for (const scenario of SCENARIOS) {
      const report = runBenchmarkReport(scenario);
      expect(report.checkpoints).toHaveLength(4);
      expect(report.finalScorecards).toHaveLength(4);
      const bitemporal = report.finalScorecards.find(
        (c) => c.engineId === "bitemporal-graph",
      )!;
      expect(bitemporal.bua).toBe(1);
      expect(bitemporal.sfgr).toBe(0);
      expect(bitemporal.ptf).toBe(1);
      expect(bitemporal.abstentionAccuracy).toBe(1);
    }
  });
});

describe("Reporters, CI gates, and bounded JSON/JSONL imports", () => {
  const saas = SCENARIOS.find((s) => s.id === "saas-account")!;

  it("exports valid XML-escaped JUnit XML, CSV, and JSONL", () => {
    const report = runBenchmarkReport(saas);
    const malicious = {
      ...saas,
      title: `Acme <script> & "quotes"`,
    };
    const jsonl = exportScenarioJsonl(malicious, report.finalScorecards);
    expect(jsonl.trim().split("\n").length).toBeGreaterThan(
      saas.events.length + saas.probes.length,
    );

    const reimported = parseScenarioImport(jsonl);
    expect(reimported.ok).toBe(true);

    const csv = exportReportCsv(report);
    expect(csv.split("\n")[0]).toContain("bua_pct,sfgr_pct,ptf_pct");

    const xml = exportReportJunitXml(
      {
        ...report,
        finalScorecards: report.finalScorecards.map((card) => ({
          ...card,
          evaluations: card.evaluations.map((ev, i) =>
            i === 0
              ? {
                  ...ev,
                  reason: `Value <bad> & "quoted" 'single'`,
                }
              : ev,
          ),
        })),
      },
      { minBua: 0.9, maxSfgr: 0.05 },
    );
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).not.toContain("<bad>");
    expect(xml).toContain("&lt;bad&gt;");
    expect(xml).toContain("&amp;");
    expect(xml).toContain("&quot;");
  });

  it("evaluates CI gates correctly", () => {
    const report = runBenchmarkReport(saas);
    const gates = evaluateCiGates(report.finalScorecards, {
      minBua: 0.9,
      maxSfgr: 0.05,
    });
    expect(gates.find((g) => g.engineId === "bitemporal-graph")?.passed).toBe(
      true,
    );
    expect(gates.find((g) => g.engineId === "naive-vector")?.passed).toBe(false);
  });

  it("rejects oversized imports above 500 KB", () => {
    const huge = JSON.stringify({ pad: "x".repeat(520 * 1024) });
    const result = parseScenarioImport(huge);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("500 KB");
    }
  });
});
