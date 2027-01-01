"use client";

import type { Verdict } from "@/core/types";
import {
  AlertOctagon,
  ArchiveX,
  CheckCircle2,
  Minimize2,
  ShieldAlert,
} from "lucide-react";

const VERDICT_META: Record<
  Verdict,
  {
    label: string;
    className: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  VERIFIED: {
    label: "VERIFIED",
    className:
      "bg-[#14B8A6]/15 text-[#5EEAD4] border border-[#14B8A6]/45",
    icon: CheckCircle2,
  },
  STALE_GHOST: {
    label: "STALE GHOST",
    className:
      "bg-[#F43F5E]/15 text-[#FDA4AF] border border-[#F43F5E]/45",
    icon: AlertOctagon,
  },
  HISTORY_LOST: {
    label: "HISTORY LOST",
    className:
      "bg-[#A78BFA]/15 text-[#DDD6FE] border border-[#A78BFA]/45",
    icon: ArchiveX,
  },
  COMPRESSION_LOSS: {
    label: "COMPRESSION LOSS",
    className:
      "bg-[#F59E0B]/15 text-[#FCD34D] border border-[#F59E0B]/45",
    icon: Minimize2,
  },
  HALLUCINATED: {
    label: "HALLUCINATED",
    className:
      "bg-[#F43F5E]/15 text-[#FDA4AF] border border-[#F43F5E]/45",
    icon: ShieldAlert,
  },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const meta = VERDICT_META[verdict];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2 py-0.5 text-[11px] font-mono-num font-semibold tracking-wide ${meta.className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
