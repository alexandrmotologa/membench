"use client";

import type { TimelineEvent } from "@/core/types";
import { CalendarClock } from "lucide-react";

interface DayScrubberProps {
  day: number;
  onDayChange: (nextDay: number) => void;
  milestones: number[];
  events: TimelineEvent[];
}

export function DayScrubber({
  day,
  onDayChange,
  milestones,
  events,
}: DayScrubberProps) {
  const mutationDays = Array.from(
    new Set(events.filter((e) => e.kind !== "CHATTER").map((e) => e.day)),
  ).sort((a, b) => a - b);

  const recordedCount = events.filter((e) => e.recordedDay <= day).length;
  const activeMutations = events.filter(
    (e) => e.recordedDay <= day && e.kind !== "CHATTER",
  );
  const latestMutation = activeMutations[activeMutations.length - 1];

  return (
    <section
      className="surface-panel rounded-2xl p-4 sm:p-5"
      aria-label="90-day timeline scrubber"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#14B8A6]/15 border border-[#14B8A6]/35 text-[#5EEAD4] shrink-0">
            <CalendarClock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5F9] font-mono-num">
                Day {day}
              </span>
              <span className="text-xs font-mono-num text-[#8FA8B5]">
                of 90 · {recordedCount}/{events.length} events recorded
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#C4D5DE] truncate max-w-[65ch] m-0">
              {latestMutation
                ? `Latest mutation (D${latestMutation.day} ${latestMutation.kind}): ${latestMutation.text}`
                : "No factual mutations recorded yet at this day."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {milestones.map((ms) => {
            const active = day === ms;
            return (
              <button
                key={ms}
                type="button"
                onClick={() => onDayChange(ms)}
                className={`focus-ring whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-mono-num font-semibold transition-all active:scale-[0.98] cursor-pointer min-h-[36px] ${
                  active
                    ? "bg-[#14B8A6] text-[#081014] border border-[#14B8A6]"
                    : "bg-[#16242C] text-[#C4D5DE] border border-[#243843] hover:border-[#14B8A6]/60 hover:text-[#F1F5F9]"
                }`}
              >
                Day {ms}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="relative pt-1 pb-2">
          <label htmlFor="day-scrubber-range" className="sr-only">
            Select evaluation day between 1 and 90
          </label>
          <input
            id="day-scrubber-range"
            type="range"
            min={1}
            max={90}
            step={1}
            value={day}
            onChange={(e) => onDayChange(Number(e.target.value))}
            className="chrono-slider"
            aria-valuetext={`Day ${day} of 90`}
          />
          <div
            className="relative h-2.5 mt-2 pointer-events-none"
            aria-hidden="true"
          >
            {mutationDays.map((mDay) => {
              const leftPct = ((mDay - 1) / 89) * 100;
              const reached = mDay <= day;
              return (
                <span
                  key={mDay}
                  className={`absolute top-0 w-1.5 h-1.5 rounded-full -translate-x-1/2 ${
                    reached ? "bg-[#14B8A6]" : "bg-[#243843]"
                  }`}
                  style={{ left: `${leftPct}%` }}
                />
              );
            })}
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono-num text-[#8FA8B5]">
          <span>Day 1</span>
          <span>Day 30</span>
          <span>Day 60</span>
          <span>Day 90</span>
        </div>
      </div>
    </section>
  );
}
