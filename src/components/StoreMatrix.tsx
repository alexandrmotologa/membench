"use client";

import type { EngineInspection, EngineScorecard } from "@/core/types";
import { Database, GitBranch, Layers, Minimize2 } from "lucide-react";

const ENGINE_ACCENT: Record<
  EngineInspection["engineId"],
  {
    ring: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  "naive-vector": {
    ring: "border-[#F43F5E]/35",
    badge: "text-[#FDA4AF] bg-[#F43F5E]/12 border-[#F43F5E]/30",
    icon: Database,
  },
  "rolling-summary": {
    ring: "border-[#F59E0B]/35",
    badge: "text-[#FCD34D] bg-[#F59E0B]/12 border-[#F59E0B]/30",
    icon: Minimize2,
  },
  "overwrite-kv": {
    ring: "border-[#A78BFA]/35",
    badge: "text-[#DDD6FE] bg-[#A78BFA]/12 border-[#A78BFA]/30",
    icon: Layers,
  },
  "bitemporal-graph": {
    ring: "border-[#14B8A6]/50",
    badge: "text-[#5EEAD4] bg-[#14B8A6]/15 border-[#14B8A6]/40",
    icon: GitBranch,
  },
  "external-adapter": {
    ring: "border-[#38BDF8]/45",
    badge: "text-[#7DD3FC] bg-[#38BDF8]/15 border-[#38BDF8]/40",
    icon: GitBranch,
  },
};

const ENTRY_STATUS_CLASS = {
  active: "text-[#5EEAD4] bg-[#14B8A6]/12",
  superseded: "text-[#FDA4AF] bg-[#F43F5E]/12 line-through decoration-[#F43F5E]/70",
  retracted: "text-[#FDA4AF] bg-[#F43F5E]/15",
  compacted: "text-[#FCD34D] bg-[#F59E0B]/12",
} as const;

export function StoreMatrix({
  results,
}: {
  results: Array<{ scorecard: EngineScorecard; inspection: EngineInspection }>;
}) {
  return (
    <section aria-labelledby="store-matrix-heading" className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h2
            id="store-matrix-heading"
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#F1F5F9] m-0"
          >
            Internal Store Inspector
          </h2>
          <p className="text-xs sm:text-sm text-[#8FA8B5] m-0 mt-0.5">
            Live serialized memory state across all four architectures at the scrubbed day.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">
        {results.map(({ scorecard, inspection }) => {
          const accent = ENGINE_ACCENT[inspection.engineId];
          const Icon = accent.icon;

          return (
            <article
              key={inspection.engineId}
              className={`surface-panel rounded-xl p-3.5 sm:p-4 flex flex-col min-w-0 ${accent.ring}`}
            >
              <header className="flex items-start justify-between gap-2 mb-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border shrink-0 ${accent.badge}`}
                      aria-hidden="true"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="font-display text-sm font-semibold text-[#F1F5F9] truncate m-0">
                      {inspection.displayName}
                    </h3>
                  </div>
                  <p className="text-[11px] text-[#8FA8B5] leading-snug mt-1.5 mb-0">
                    {inspection.architectureNote}
                  </p>
                </div>
              </header>

              {/* Live metrics bar */}
              <div className="grid grid-cols-4 gap-1.5 py-2.5 border-y border-[#1B2C35] mb-3">
                <div className="min-w-0">
                  <span className="block text-[10px] text-[#8FA8B5] uppercase">
                    BUA
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#F1F5F9]">
                    {(scorecard.bua * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] text-[#8FA8B5] uppercase">
                    SFGR
                  </span>
                  <span
                    className={`font-mono-num text-xs font-semibold ${
                      scorecard.sfgr > 0 ? "text-[#FDA4AF]" : "text-[#5EEAD4]"
                    }`}
                  >
                    {(scorecard.sfgr * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] text-[#8FA8B5] uppercase">
                    PTF
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#F1F5F9]">
                    {(scorecard.ptf * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] text-[#8FA8B5] uppercase">
                    Bytes
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#C4D5DE]">
                    {inspection.storedBytes}
                  </span>
                </div>
              </div>

              {/* Scrollable internal entries */}
              <div
                tabIndex={0}
                role="region"
                aria-label={`${inspection.displayName} stored entries`}
                className="focus-ring flex-1 min-h-[160px] max-h-[260px] overflow-y-auto space-y-1.5 pr-1 rounded-lg"
              >
                {inspection.entries.length === 0 ? (
                  <p className="text-xs text-[#8FA8B5] py-6 text-center m-0">
                    Store is empty at this day.
                  </p>
                ) : (
                  inspection.entries.map((entry) => (
                    <div
                      key={entry.key}
                      className="rounded-lg bg-[#16242C] border border-[#1E313B] px-2.5 py-2 text-xs min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5 min-w-0">
                        <span className="font-mono-num text-[11px] text-[#8FA8B5] truncate">
                          {entry.label}
                        </span>
                        <span
                          className={`whitespace-nowrap shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono-num uppercase ${ENTRY_STATUS_CLASS[entry.status]}`}
                        >
                          {entry.status}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#F1F5F9] font-medium m-0 break-words">
                        {entry.value}
                      </p>
                      <p className="text-[10px] text-[#8FA8B5] font-mono-num m-0 mt-0.5 truncate">
                        {entry.meta}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <footer className="mt-3 pt-2 border-t border-[#1B2C35] flex items-center justify-between text-[11px] font-mono-num text-[#8FA8B5]">
                <span>{inspection.entryCount} slots</span>
                <span>
                  {inspection.compactionCount > 0
                    ? `${inspection.compactionCount} compactions`
                    : `${scorecard.avgRetrievedTokens.toFixed(1)} avg tok`}
                </span>
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
