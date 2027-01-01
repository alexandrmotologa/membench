"use client";

import type { EngineInspection, EngineScorecard, ProbeQuery } from "@/core/types";
import { VerdictBadge } from "./VerdictBadge";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { useState } from "react";

interface ProbeVerdictGridProps {
  probes: ProbeQuery[];
  selectedProbeId: string;
  onSelectProbe: (id: string) => void;
  results: Array<{ scorecard: EngineScorecard; inspection: EngineInspection }>;
}

const KIND_STYLE: Record<ProbeQuery["kind"], string> = {
  current: "text-[#38BDF8] bg-[#38BDF8]/12 border-[#38BDF8]/30",
  historical: "text-[#DDD6FE] bg-[#A78BFA]/12 border-[#A78BFA]/30",
  abstention: "text-[#FCD34D] bg-[#F59E0B]/12 border-[#F59E0B]/30",
};

export function ProbeVerdictGrid({
  probes,
  selectedProbeId,
  onSelectProbe,
  results,
}: ProbeVerdictGridProps) {
  const [expandedChunks, setExpandedChunks] = useState(false);

  const selectedProbe =
    probes.find((p) => p.id === selectedProbeId) ?? probes[0] ?? null;

  const evaluationsForProbe = selectedProbe
    ? results.map((r) => ({
        displayName: r.inspection.displayName,
        engineId: r.inspection.engineId,
        evaluation: r.scorecard.evaluations.find(
          (ev) => ev.probe.id === selectedProbe.id,
        ),
      }))
    : [];

  const groundTruth = evaluationsForProbe.find((e) => e.evaluation)?.evaluation;

  return (
    <section aria-labelledby="probe-comparator-heading" className="surface-panel rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2
            id="probe-comparator-heading"
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#F1F5F9] m-0"
          >
            Live Probe Comparator
          </h2>
          <p className="text-xs sm:text-sm text-[#8FA8B5] m-0 mt-0.5">
            Select a Current Truth, Historical As-Of, or Abstention probe to inspect outputs and stale leaks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpandedChunks((v) => !v)}
          className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto rounded-lg border border-[#243843] bg-[#16242C] px-3 py-1.5 text-xs font-medium text-[#C4D5DE] hover:text-[#F1F5F9] hover:border-[#14B8A6]/50 active:scale-[0.98] transition-all cursor-pointer min-h-[36px]"
        >
          {expandedChunks ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {expandedChunks ? "Hide context chunks" : "Show context chunks"}
        </button>
      </div>

      {/* Probe selector chips */}
      <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Evaluation probes">
        {probes.map((probe) => {
          const active = selectedProbe?.id === probe.id;
          return (
            <button
              key={probe.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectProbe(probe.id)}
              className={`focus-ring inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.98] cursor-pointer min-h-[38px] ${
                active
                  ? "bg-[#14B8A6] text-[#081014] border border-[#14B8A6] font-semibold"
                  : "bg-[#16242C] text-[#C4D5DE] border border-[#243843] hover:border-[#14B8A6]/50 hover:text-[#F1F5F9]"
              }`}
            >
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                  active
                    ? "bg-[#081014]"
                    : probe.kind === "current"
                      ? "bg-[#38BDF8]"
                      : probe.kind === "historical"
                        ? "bg-[#A78BFA]"
                        : "bg-[#F59E0B]"
                }`}
                aria-hidden="true"
              />
              {probe.label}
            </button>
          );
        })}
      </div>

      {selectedProbe && groundTruth ? (
        <div className="space-y-3">
          {/* Active probe summary banner */}
          <div className="rounded-xl bg-[#0B1419] border border-[#1B2C35] p-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Search
                className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span
                    className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 text-[10px] font-mono-num uppercase border ${KIND_STYLE[selectedProbe.kind]}`}
                  >
                    {selectedProbe.kind}
                    {selectedProbe.targetDay ? ` · D${selectedProbe.targetDay}` : ""}
                  </span>
                  <span className="text-[11px] font-mono-num text-[#8FA8B5]">
                    {selectedProbe.subject}.{selectedProbe.predicate}
                  </span>
                </div>
                <p className="text-sm text-[#F1F5F9] font-medium m-0">
                  {selectedProbe.question}
                </p>
              </div>
            </div>

            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-[#1B2C35] pt-2 md:pt-0 md:pl-4">
              <span className="block text-[10px] font-mono-num uppercase text-[#8FA8B5]">
                Ground Truth
              </span>
              <span className="font-mono-num text-sm font-semibold text-[#5EEAD4]">
                {groundTruth.expectedAnswer}
              </span>
            </div>
          </div>

          {/* 4-engine probe responses */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
            {evaluationsForProbe.map(({ engineId, displayName, evaluation }) => {
              if (!evaluation) {
                return (
                  <div
                    key={engineId}
                    className="surface-card rounded-xl p-3.5 text-xs text-[#8FA8B5]"
                  >
                    Probe activates at Day {selectedProbe.minAsOfDay}. Scrub forward to evaluate.
                  </div>
                );
              }
              return (
                <div
                  key={engineId}
                  className="surface-card rounded-xl p-3.5 flex flex-col gap-2 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="font-display text-xs font-semibold text-[#C4D5DE] truncate">
                      {displayName}
                    </span>
                    <VerdictBadge verdict={evaluation.verdict} />
                  </div>

                  <div className="rounded-lg bg-[#081014] border border-[#1B2C35] px-2.5 py-2">
                    <span className="block text-[10px] font-mono-num uppercase text-[#8FA8B5] mb-0.5">
                      Output
                    </span>
                    <p className="font-mono-num text-sm text-[#F1F5F9] font-semibold m-0 break-words">
                      {evaluation.actualAnswer}
                    </p>
                  </div>

                  <p className="text-xs text-[#8FA8B5] leading-relaxed m-0 flex-1">
                    {evaluation.reason}
                  </p>

                  {evaluation.staleLeakedValues.length > 0 && (
                    <p className="text-[11px] font-mono-num text-[#FDA4AF] bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded px-2 py-1 m-0">
                      Leaked: {evaluation.staleLeakedValues.join(", ")}
                    </p>
                  )}

                  {expandedChunks && (
                    <div className="space-y-1 pt-2 border-t border-[#1B2C35]">
                      <span className="block text-[10px] font-mono-num uppercase text-[#8FA8B5]">
                        Retrieved ({evaluation.tokensUsed} tok)
                      </span>
                      {evaluation.retrievedChunks.length === 0 ? (
                        <p className="text-[11px] font-mono-num text-[#8FA8B5] m-0">
                          [empty context]
                        </p>
                      ) : (
                        evaluation.retrievedChunks.map((chunk, idx) => (
                          <p
                            key={idx}
                            className="text-[11px] font-mono-num text-[#C4D5DE] bg-[#081014] rounded px-2 py-1.5 m-0 break-words"
                          >
                            {chunk}
                          </p>
                        ))
                      )}
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-[#1B2C35] flex items-center justify-between text-[11px] font-mono-num text-[#8FA8B5]">
                    <span>{evaluation.tokensUsed} tok</span>
                    <span suppressHydrationWarning>
                      {evaluation.latencyMs.toFixed(2)} ms
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="text-sm text-[#8FA8B5] m-0">
          No probes are active at this day. Move the scrubber forward to evaluate queries.
        </p>
      )}
    </section>
  );
}
