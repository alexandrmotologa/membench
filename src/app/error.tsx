"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="surface-panel rounded-2xl p-6 sm:p-8 max-w-xl mx-auto mt-10 text-center">
      <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#F43F5E]/15 text-[#F43F5E] mb-4">
        <AlertTriangle className="w-5 h-5" aria-hidden="true" />
      </div>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F1F5F9] mb-2">
        Benchmark view encountered an error
      </h1>
      <p className="text-sm text-[#8FA8B5] leading-relaxed mb-6">
        {error.message || "Unexpected runtime error while evaluating timeline state."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="focus-ring inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#14B8A6] px-4 py-2.5 text-sm font-semibold text-[#081014] hover:bg-[#2DD4BF] active:scale-[0.98] transition-all cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" aria-hidden="true" />
        Retry evaluation
      </button>
    </section>
  );
}
