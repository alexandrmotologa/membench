"use client";

import { useEffect, useMemo, useState } from "react";
import { runAllEnginesAtDay, SCENARIOS, type Scenario } from "@/core";
import { DayScrubber } from "./DayScrubber";
import { StoreMatrix } from "./StoreMatrix";
import { ProbeVerdictGrid } from "./ProbeVerdictGrid";
import { loadCustomScenarios } from "./storage";
import { ArrowRight, GitBranch } from "lucide-react";
import Link from "next/link";

export function TimelineTheater() {
  const [customScenarios, setCustomScenarios] = useState<Scenario[]>([]);
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0]!.id);
  const [day, setDay] = useState<number>(90);
  const [selectedProbeId, setSelectedProbeId] = useState<string>(
    SCENARIOS[0]!.probes[0]!.id,
  );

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

  const handleSelectScenario = (nextId: string) => {
    const target = allScenarios.find((s) => s.id === nextId);
    if (!target) return;
    setScenarioId(target.id);
    setDay(target.milestones[target.milestones.length - 1] ?? 90);
    setSelectedProbeId(target.probes[0]?.id ?? "");
  };

  const results = useMemo(
    () => runAllEnginesAtDay(activeScenario, day),
    [activeScenario, day],
  );

  const activeProbes = useMemo(
    () => activeScenario.probes.filter((p) => p.minAsOfDay <= day),
    [activeScenario, day],
  );

  const effectiveProbeId = useMemo(() => {
    if (activeProbes.some((p) => p.id === selectedProbeId)) {
      return selectedProbeId;
    }
    return activeProbes[0]?.id ?? "";
  }, [activeProbes, selectedProbeId]);

  const bitemporal = results.find(
    (r) => r.inspection.engineId === "bitemporal-graph",
  )?.scorecard;
  const naive = results.find(
    (r) => r.inspection.engineId === "naive-vector",
  )?.scorecard;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact Theater Header + Scenario Switcher */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="max-w-2xl">
          <h1
            className="font-display font-bold tracking-tight text-[#F1F5F9] m-0"
            style={{
              fontSize: "clamp(1.65rem, 2.8vw + 0.75rem, 2.45rem)",
              lineHeight: 1.12,
              textWrap: "balance",
            }}
          >
            90-Day Longitudinal Memory Theater
          </h1>
          <p className="text-sm sm:text-[15px] text-[#C4D5DE] leading-relaxed m-0 mt-2 max-w-[65ch]">
            Scrub across 90 days of factual mutations, alias corrections, and retractions to observe how four real memory engines retain, compress, overwrite, or ghost beliefs.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Link
            href="/scorecard"
            className="focus-ring inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#14B8A6] px-4 py-2.5 text-sm font-semibold text-[#081014] hover:bg-[#2DD4BF] active:scale-[0.98] transition-all min-h-[42px]"
          >
            Full Scorecard
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Scenario Picker Strip */}
      <section
        aria-label="Scenario selector"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-center gap-2 flex-wrap">
          {allScenarios.map((scenario) => {
            const active = scenario.id === activeScenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => handleSelectScenario(scenario.id)}
                className={`focus-ring whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all active:scale-[0.98] cursor-pointer min-h-[40px] ${
                  active
                    ? "bg-[#16242C] text-[#5EEAD4] border border-[#14B8A6]/60 shadow-[inset_0_1px_0_rgba(20,184,166,0.22)]"
                    : "bg-[#0F1A20] text-[#C4D5DE] border border-[#243843] hover:border-[#3A5666] hover:text-[#F1F5F9]"
                }`}
              >
                {scenario.title}
              </button>
            );
          })}
        </div>

        {bitemporal && naive && (
          <div className="flex items-center gap-2 text-xs font-mono-num text-[#8FA8B5] whitespace-nowrap shrink-0">
            <GitBranch className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            <span>
              Naive SFGR:{" "}
              <strong className="text-[#FDA4AF]">
                {(naive.sfgr * 100).toFixed(0)}%
              </strong>
            </span>
            <span className="text-[#243843]">|</span>
            <span>
              Bitemporal BUA:{" "}
              <strong className="text-[#5EEAD4]">
                {(bitemporal.bua * 100).toFixed(0)}%
              </strong>
            </span>
          </div>
        )}
      </section>

      {/* Interactive Day 1..90 Scrubber */}
      <DayScrubber
        day={day}
        onDayChange={setDay}
        milestones={activeScenario.milestones}
        events={activeScenario.events}
      />

      {/* 4-Column Internal Store Inspector */}
      <StoreMatrix results={results} />

      {/* Live Probe Comparator */}
      <ProbeVerdictGrid
        probes={activeProbes}
        selectedProbeId={effectiveProbeId}
        onSelectProbe={setSelectedProbeId}
        results={results}
      />
    </div>
  );
}
