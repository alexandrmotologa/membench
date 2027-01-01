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

  it("parses spaced CRLF JSONL imports cleanly (regression)", () => {
    const jsonl = [
      `{ "type": "meta", "id": "spaced-crlf", "title": "Spaced JSONL" }`,
      `{ "type": "event", "id": "e1", "day": 5, "recordedDay": 5, "sessionId": "S1", "kind": "ADD", "subject": "Org", "predicate": "tier", "value": "Pro", "text": "Tier set to Pro." }`,
      `{ "type": "probe", "id": "p1", "kind": "current", "label": "Tier", "question": "What tier?", "subject": "Org", "predicate": "tier", "minAsOfDay": 1 }`,
    ].join("\r\n");
    const parsed = parseScenarioImport(jsonl);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.scenario.id).toBe("spaced-crlf");
      expect(parsed.scenario.events).toHaveLength(1);
    }
  });

  it("neutralizes CSV formula injection on string cells (regression)", () => {
    const report = runBenchmarkReport(saas);
    const csv = exportReportCsv({
      ...report,
      scenarioId: "=HYPERLINK(\"https://evil.example\")",
    });
    expect(csv).toContain(`"'=HYPERLINK(""https://evil.example"")"`);
  });

  it("emits distinct JUnit testsuite names for external-adapter (regression)", () => {
    const report = runBenchmarkReport(saas);
    const bitemporal = report.finalScorecards.find(
      (c) => c.engineId === "bitemporal-graph",
    )!;
    const ext = {
      ...bitemporal,
      engineId: "external-adapter" as const,
      displayName: "External Adapter (api.example.com)",
    };
    const xml = exportReportJunitXml({
      ...report,
      finalScorecards: [...report.finalScorecards, ext],
    });
    expect(xml).toContain(`name="saas-account:bitemporal-graph"`);
    expect(xml).toContain(`name="saas-account:external-adapter"`);
    expect(
      xml.match(/name="saas-account:bitemporal-graph"/g)?.length ?? 0,
    ).toBe(1);
  });

  it("reconciles retroactive corrections (recordedDay > day) consistently (regression)", () => {
    const retroactive = {
      ...saas,
      id: "retroactive-test",
      events: [
        {
          id: "r-1",
          day: 20,
          recordedDay: 20,
          sessionId: "S1",
          kind: "ADD" as const,
          subject: "Acme",
          predicate: "plan",
          value: "Enterprise",
          text: "Plan on Day 20 is Enterprise.",
        },
        {
          id: "r-2",
          day: 10,
          recordedDay: 50,
          sessionId: "S2",
          kind: "ADD" as const,
          subject: "Acme",
          predicate: "plan",
          value: "Starter",
          text: "Retroactive audit entry: on Day 10 plan was Starter.",
        },
      ],
      probes: [
        {
          id: "pr-d15",
          kind: "historical" as const,
          label: "Day 15 Plan",
          question: "Plan on Day 15?",
          subject: "Acme",
          predicate: "plan",
          targetDay: 15,
          minAsOfDay: 50,
        },
        {
          id: "pr-curr",
          kind: "current" as const,
          label: "Current Plan",
          question: "Current plan?",
          subject: "Acme",
          predicate: "plan",
          minAsOfDay: 50,
        },
      ],
    };

    const ledger = buildWorldLedger(retroactive.events, 60);
    expect(resolveWorldFact(ledger, "Acme", "plan", 15)?.value).toBe("Starter");
    expect(resolveWorldFact(ledger, "Acme", "plan", 60)?.value).toBe("Enterprise");

    const { scorecard } = evaluateEngineAtDay(
      new BitemporalGraphEngine(),
      retroactive,
      60,
    );
    expect(scorecard.bua).toBe(1);
    expect(scorecard.ptf).toBe(1);
  });
});
