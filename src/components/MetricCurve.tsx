"use client";

import type { CheckpointSnapshot, EngineId } from "@/core/types";

type MetricKey = "bua" | "sfgr" | "ptf" | "abstentionAccuracy" | "storedBytes";

const SERIES: Array<{
  engineId: EngineId;
  label: string;
  color: string;
}> = [
  { engineId: "naive-vector", label: "Naive Vector", color: "#F43F5E" },
  { engineId: "rolling-summary", label: "Rolling Summary", color: "#F59E0B" },
  { engineId: "overwrite-kv", label: "Overwrite KV", color: "#A78BFA" },
  { engineId: "bitemporal-graph", label: "Bitemporal Graph", color: "#14B8A6" },
];

export function MetricCurve({
  title,
  subtitle,
  checkpoints,
  metric,
  isBytes = false,
  lowerIsBetter = false,
}: {
  title: string;
  subtitle: string;
  checkpoints: CheckpointSnapshot[];
  metric: MetricKey;
  isBytes?: boolean;
  lowerIsBetter?: boolean;
}) {
  const width = 560;
  const height = 220;
  const padL = 48;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const days = checkpoints.map((cp) => cp.day);
  const minDay = Math.min(...days, 15);
  const maxDay = Math.max(...days, 90);
  const daySpan = Math.max(1, maxDay - minDay);

  let maxVal = isBytes ? 100 : 1;
  if (isBytes) {
    for (const cp of checkpoints) {
      for (const card of cp.scorecards) {
        if (card.storedBytes > maxVal) maxVal = card.storedBytes;
      }
    }
    maxVal = Math.ceil(maxVal / 500) * 500;
  }

  const xPos = (day: number) => padL + ((day - minDay) / daySpan) * plotW;
  const yPos = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const yTicks = isBytes ? [0, maxVal * 0.5, maxVal] : [0, 0.5, 1];

  return (
    <figure className="surface-panel rounded-xl p-4 m-0 flex flex-col gap-3 min-w-0">
      <figcaption className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-semibold text-[#F1F5F9] m-0">
            {title}
          </h3>
          <p className="text-xs text-[#8FA8B5] m-0 mt-0.5">{subtitle}</p>
        </div>
        <span className="whitespace-nowrap shrink-0 rounded px-2 py-0.5 text-[10px] font-mono-num uppercase bg-[#16242C] text-[#8FA8B5] border border-[#243843]">
          {isBytes ? "bytes" : lowerIsBetter ? "lower better" : "higher better"}
        </span>
      </figcaption>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[280px] block"
          role="img"
          aria-label={`${title} curve across benchmark checkpoints`}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((tick) => {
            const y = yPos(tick);
            const label = isBytes ? `${Math.round(tick)}` : `${Math.round(tick * 100)}%`;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#1B2C35"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#8FA8B5"
                  fontSize="10"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* X-axis day ticks */}
          {checkpoints.map((cp) => {
            const x = xPos(cp.day);
            return (
              <text
                key={cp.day}
                x={x}
                y={height - 10}
                textAnchor="middle"
                fill="#8FA8B5"
                fontSize="10"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                D{cp.day}
              </text>
            );
          })}

          {/* Engine series paths */}
          {SERIES.map((series, sIdx) => {
            const pts = checkpoints.map((cp) => {
              const card = cp.scorecards.find((c) => c.engineId === series.engineId);
              const raw = card ? card[metric] : 0;
              // Slight visual offset only for overlapping lines so every stroke remains visible.
              const jitter = isBytes ? 0 : (sIdx - 1.5) * 0.008;
              const clamped = isBytes ? raw : Math.max(0, Math.min(1, raw + jitter));
              return { x: xPos(cp.day), y: yPos(clamped), raw };
            });
            const d = pts
              .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(" ");

            return (
              <g key={series.engineId}>
                <path
                  d={d}
                  fill="none"
                  stroke={series.color}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r="3.6"
                    fill="#081014"
                    stroke={series.color}
                    strokeWidth="2"
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap pt-1 border-t border-[#1B2C35]">
        {SERIES.map((series) => (
          <span
            key={series.engineId}
            className="inline-flex items-center gap-1.5 text-[11px] text-[#C4D5DE] whitespace-nowrap"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: series.color }}
              aria-hidden="true"
            />
            {series.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
