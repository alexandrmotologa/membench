import type { Metadata } from "next";
import { BuilderView } from "@/components/BuilderView";

export const metadata: Metadata = {
  title: "Builder",
  description:
    "Author or import custom JSON/JSONL mutation timelines with Zod validation and run all four memory engines instantly.",
};

export default function BuilderPage() {
  return <BuilderView />;
}
