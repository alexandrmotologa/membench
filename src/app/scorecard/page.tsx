import type { Metadata } from "next";
import { ScorecardView } from "@/components/ScorecardView";

export const metadata: Metadata = {
  title: "Scorecard",
  description:
    "Full-horizon Day 15/30/60/90 benchmark matrix, degradation curves, CI gates, and .membench.jsonl / CSV / junit.xml exports.",
};

export default function ScorecardPage() {
  return <ScorecardView />;
}
