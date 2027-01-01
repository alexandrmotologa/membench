"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_CHECKPOINTS,
  evaluateCiGates,
  exportReportCsv,
  exportReportJunitXml,
  exportScenarioJsonl,
  runBenchmarkReport,
  SCENARIOS,
  type Scenario,
} from "@/core";
import { MetricCurve } from "./MetricCurve";
import { triggerTextDownload } from "./download";
import { loadCustomScenarios } from "./storage";
import { CheckCircle2, Download, FileCode2, FileSpreadsheet, FileText, XCircle } from "lucide-react";

export function ScorecardView() {
  const [customScenarios, setCustomScenarios] = useState<Scenario[]>([]);
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0]!.id);
  const [minBuaPct, setMinBuaPct] = useState<number>(90);
  const [maxSfgrPct, setMaxSfgrPct] = useState<number>(5);

  useEffect(() => {
    setCustomScenarios(loadCustomScenarios());
  }, []);

  const allScenarios = useMemo(
    () => [...SCENARIOS, ...customScenarios],
    [customScenarios],
  );

  const activeScenario = useMemo(
    () => allScenarios.find((s) => s.id === scenarioId) ?? SCENARIOS[0]!,
    [allScenarios, scenarioId],
  );

  const report = useMemo(
    () => runBenchmarkReport(activeScenario, DEFAULT_CHECKPOINTS),
    [activeScenario],
  );

  const gates = useMemo(
    () =>
      evaluateCiGates(report.finalScorecards, {
        minBua: minBuaPct / 100,
        maxSfgr: maxSfgrPct / 100,
      }),
    [report.finalScorecards, minBuaPct, maxSfgrPct],
  );

  const handleDownloadJsonl = () => {
    const content = exportScenarioJsonl(activeScenario, report.finalScorecards);
    triggerTextDownload(
      `${activeScenario.id}.membench.jsonl`,
      content,
      "application/x-ndjson;charset=utf-8",
    );
  };

  const handleDownloadCsv = () => {
    const content = exportReportCsv(report);
    triggerTextDownload(
      `${activeScenario.id}-scorecard.csv`,
      content,
      "text/csv;charset=utf-8",
    );
  };

  const handleDownloadJunit = () => {
    const content = exportReportJunitXml(report, {
      minBua: minBuaPct / 100,
      maxSfgr: maxSfgrPct / 100,
    });
    triggerTextDownload(
      `${activeScenario.id}-junit.xml`,
      content,
      "application/xml;charset=utf-8",
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + export actions */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="max-w-2xl">
          <h1
            className="font-display font-bold tracking-tight text-[#F1F5F9] m-0"
            style={{
              fontSize: "clamp(1.65rem, 2.6vw + 0.7rem, 2.35rem)",
              lineHeight: 1.12,
              textWrap: "balance",
            }}
          >
            Full-Horizon Benchmark Scorecard
          </h1>
          <p className="text-sm text-[#C4D5DE] leading-relaxed m-0 mt-2 max-w-[65ch]">
            Checkpoint evaluation across Days 15, 30, 60, and 90 comparing belief accuracy, ghosting leakage, historical fidelity, abstention, and footprint.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleDownloadJsonl}
            className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#243843] bg-[#0F1A20] px-3.5 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#14B8A6]/60 active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
          >
            <FileText className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
            .membench.jsonl
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#243843] bg-[#0F1A20] px-3.5 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#14B8A6]/60 active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
            CSV Summary
          </button>
          <button
            type="button"
            onClick={handleDownloadJunit}
            className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-[#081014] hover:bg-[#2DD4BF] active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
          >
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            Export junit.xml
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Scenario switcher + CI gate threshold controls */}
      <section className="surface-panel rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          {allScenarios.map((scenario) => {
            const active = scenario.id === activeScenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => setScenarioId(scenario.id)}
                className={`focus-ring whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.98] cursor-pointer min-h-[38px] ${
                  active
                    ? "bg-[#16242C] text-[#5EEAD4] border border-[#14B8A6]/60"
                    : "bg-[#0B1419] text-[#C4D5DE] border border-[#243843] hover:text-[#F1F5F9]"
                }`}
              >
                {scenario.title}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs text-[#C4D5DE] whitespace-nowrap">
            <span>Min BUA %</span>
            <input
              type="number"
              min={0}
              max={100}
              step={5}
              value={minBuaPct}
              onChange={(e) =>
                setMinBuaPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
              }
              className="focus-ring w-16 rounded-md bg-[#081014] border border-[#527484] px-2 py-1 text-xs font-mono-num text-[#F1F5F9]"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-[#C4D5DE] whitespace-nowrap">
            <span>Max SFGR %</span>
            <input
              type="number"
              min={0}
              max={100}
              step={5}
              value={maxSfgrPct}
              onChange={(e) =>
                setMaxSfgrPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
              }
              className="focus-ring w-16 rounded-md bg-[#081014] border border-[#527484] px-2 py-1 text-xs font-mono-num text-[#F1F5F9]"
            />
          </label>
        </div>
      </section>

      {/* Final Day 90 comparison matrix */}
      <section className="surface-panel rounded-2xl overflow-hidden" aria-labelledby="matrix-table-heading">
        <div className="px-4 py-3.5 border-b border-[#1B2C35] flex items-center justify-between gap-2">
          <h2
            id="matrix-table-heading"
            className="font-display text-base sm:text-lg font-semibold text-[#F1F5F9] m-0"
          >
            Day 90 Engine Matrix
          </h2>
          <span className="font-mono-num text-xs text-[#8FA8B5]">
            seed={activeScenario.seed} · {activeScenario.events.length} events ·{" "}
            {activeScenario.probes.length} probes
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-[#1B2C35] bg-[#0B1419] text-[11px] font-mono-num uppercase text-[#8FA8B5]">
                <th className="py-3 px-4 font-medium">Memory Engine</th>
                <th className="py-3 px-3 text-right font-medium">BUA</th>
                <th className="py-3 px-3 text-right font-medium">SFGR</th>
                <th className="py-3 px-3 text-right font-medium">PTF</th>
                <th className="py-3 px-3 text-right font-medium">Abstain</th>
                <th className="py-3 px-3 text-right font-medium">Bytes</th>
                <th className="py-3 px-3 text-right font-medium">Avg Tok</th>
                <th className="py-3 px-3 text-right font-medium">Latency</th>
                <th className="py-3 px-4 text-right font-medium">CI Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B2C35] text-sm">
              {report.finalScorecards.map((card) => {
                const gate = gates.find((g) => g.engineId === card.engineId);
                return (
                  <tr
                    key={card.engineId}
                    className="hover:bg-[#16242C]/55 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <span className="font-display font-semibold text-[#F1F5F9] block">
                        {card.displayName}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#8FA8B5]">
                        {card.engineId}
                        {card.compactionCount > 0
                          ? ` · ${card.compactionCount} compactions`
                          : ""}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#F1F5F9]">
                      {(card.bua * 100).toFixed(1)}%
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-num font-semibold ${
                        card.sfgr > maxSfgrPct / 100
                          ? "text-[#FDA4AF]"
                          : "text-[#5EEAD4]"
                      }`}
                    >
                      {(card.sfgr * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#F1F5F9]">
                      {(card.ptf * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#C4D5DE]">
                      {(card.abstentionAccuracy * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#C4D5DE]">
                      {card.storedBytes.toLocaleString("en-US")}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#C4D5DE]">
                      {card.avgRetrievedTokens.toFixed(1)}
                    </td>
                    <td
                      suppressHydrationWarning
                      className="py-3 px-3 text-right font-mono-num text-[#8FA8B5]"
                    >
                      {card.avgLatencyMs.toFixed(2)} ms
                    </td>
                    <td className="py-3 px-4 text-right">
                      {gate?.passed ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-[#14B8A6]/15 border border-[#14B8A6]/45 px-2.5 py-1 text-[11px] font-mono-num font-semibold text-[#5EEAD4]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          PASS
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-[#F43F5E]/15 border border-[#F43F5E]/45 px-2.5 py-1 text-[11px] font-mono-num font-semibold text-[#FDA4AF]"
                          title={gate?.failures.join("; ")}
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          FAIL
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Degradation & Overhead Curves */}
      <section aria-label="Longitudinal metric curves" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <MetricCurve
          title="Belief Update Accuracy (BUA)"
          subtitle="Current-truth accuracy across Days 15, 30, 60, and 90."
          checkpoints={report.checkpoints}
          metric="bua"
        />
        <MetricCurve
          title="Stale Fact Ghosting Rate (SFGR)"
          subtitle="Rate of obsolete superseded values leaking into answers or top-k context."
          checkpoints={report.checkpoints}
          metric="sfgr"
          lowerIsBetter
        />
        <MetricCurve
          title="Point-in-Time Fidelity (PTF)"
          subtitle="Historical audit recall for past active values."
          checkpoints={report.checkpoints}
          metric="ptf"
        />
        <MetricCurve
          title="Stored Memory Footprint"
          subtitle="Serialized UTF-8 byte growth across the 90-day horizon."
          checkpoints={report.checkpoints}
          metric="storedBytes"
          isBytes
        />
      </section>
    </div>
  );
}
