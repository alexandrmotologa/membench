import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <section className="surface-panel rounded-2xl p-6 sm:p-10 max-w-lg mx-auto mt-12 text-center">
      <p className="font-mono-num text-sm text-[#14B8A6] mb-2">404</p>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F1F5F9] mb-2">
        Route not recorded on this timeline
      </h1>
      <p className="text-sm text-[#8FA8B5] leading-relaxed mb-6">
        The requested path does not exist in membench. Return to the Day 1 to Day 90 timeline theater.
      </p>
      <Link
        href="/"
        className="focus-ring inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#14B8A6] px-4 py-2.5 text-sm font-semibold text-[#081014] hover:bg-[#2DD4BF] active:scale-[0.98] transition-all"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Timeline
      </Link>
    </section>
  );
}
