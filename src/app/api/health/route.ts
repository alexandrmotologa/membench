import { NextResponse } from "next/server";
import { SCENARIOS } from "@/core";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "membench",
      mode: "stateless-in-memory",
      engines: 4,
      scenarios: SCENARIOS.length,
    },
    {
      status: 200,
      headers: {
        "cache-control": "no-store",
      },
    },
  );
}
