import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_EVENTS,
  MAX_IMPORT_PROBES,
  ProbeQuerySchema,
  ScenarioSchema,
  TimelineEventSchema,
  type ProbeQuery,
  type Scenario,
  type TimelineEvent,
} from "./types";
import { utf8ByteLength } from "./timeline";

export type ParseImportResult =
  | { ok: true; scenario: Scenario }
  | { ok: false; error: string };

/**
 * Strictly validates JSON or `.membench.jsonl` timeline uploads with size and cardinality bounds.
 */
export function parseScenarioImport(rawText: string): ParseImportResult {
  const byteSize = utf8ByteLength(rawText);
  if (byteSize === 0) {
    return { ok: false, error: "Import payload is empty." };
  }
  if (byteSize > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      error: `Import payload is ${Math.ceil(byteSize / 1024)} KB, exceeding the ${MAX_IMPORT_BYTES / 1024} KB limit.`,
    };
  }

  const trimmed = rawText.trim();

  // Attempt single JSON object parse first so indented or CRLF JSONL files fall through cleanly.
  if (trimmed.startsWith("{")) {
    try {
      const single = JSON.parse(trimmed) as unknown;
      const result = ScenarioSchema.safeParse(single);
      if (!result.success) {
        const issue = result.error.issues[0];
        return {
          ok: false,
          error: `Schema validation failed at "${issue?.path.join(".") || "root"}": ${issue?.message ?? "invalid value"}.`,
        };
      }
      return { ok: true, scenario: result.data };
    } catch {
      // Multi-line JSONL naturally fails full-document JSON.parse; continue to JSONL parser below.
      if (!trimmed.includes("\n")) {
        return { ok: false, error: "Invalid JSON syntax in scenario file." };
      }
    }
  }

  // JSONL format (`meta`, `event`, `probe` records)
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  let meta: {
    id?: string;
    title?: string;
    domain?: string;
    description?: string;
    seed?: number;
  } = {};
  const events: TimelineEvent[] = [];
  const probes: ProbeQuery[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return { ok: false, error: `Invalid JSON on line ${i + 1}.` };
    }

    const recordType = obj.type;
    if (recordType === "meta") {
      meta = {
        id: typeof obj.id === "string" ? obj.id : undefined,
        title: typeof obj.title === "string" ? obj.title : undefined,
        domain: typeof obj.domain === "string" ? obj.domain : undefined,
        description:
          typeof obj.description === "string" ? obj.description : undefined,
        seed: typeof obj.seed === "number" ? obj.seed : undefined,
      };
    } else if (recordType === "event") {
      if (events.length >= MAX_IMPORT_EVENTS) {
        return {
          ok: false,
          error: `JSONL exceeds maximum of ${MAX_IMPORT_EVENTS} events.`,
        };
      }
      const ev = TimelineEventSchema.safeParse(obj);
      if (!ev.success) {
        return {
          ok: false,
          error: `Invalid event on line ${i + 1}: ${ev.error.issues[0]?.message ?? "schema error"}.`,
        };
      }
      events.push(ev.data);
    } else if (recordType === "probe") {
      if (probes.length >= MAX_IMPORT_PROBES) {
        return {
          ok: false,
          error: `JSONL exceeds maximum of ${MAX_IMPORT_PROBES} probes.`,
        };
      }
      const pr = ProbeQuerySchema.safeParse(obj);
      if (!pr.success) {
        return {
          ok: false,
          error: `Invalid probe on line ${i + 1}: ${pr.error.issues[0]?.message ?? "schema error"}.`,
        };
      }
      probes.push(pr.data);
    } else if (recordType === "scorecard") {
      // Skip historical scorecard entries when re-importing a corpus.
      continue;
    } else {
      return {
        ok: false,
        error: `Unknown JSONL record type "${String(recordType)}" on line ${i + 1}.`,
      };
    }
  }

  const milestoneDays = Array.from(
    new Set(
      [
        ...events
          .filter((ev) => ev.kind !== "CHATTER")
          .slice(0, 4)
          .map((ev) => ev.day),
        90,
      ].sort((a, b) => a - b),
    ),
  ).slice(0, 6);

  const assembled = ScenarioSchema.safeParse({
    id: meta.id ?? "custom-import",
    title: meta.title ?? "Imported Custom Timeline",
    domain: meta.domain ?? "Custom Benchmark",
    description:
      meta.description ??
      `Imported JSONL scenario with ${events.length} events and ${probes.length} probes.`,
    seed: meta.seed ?? 42,
    milestones: milestoneDays.length > 0 ? milestoneDays : [90],
    events,
    probes,
  });

  if (!assembled.success) {
    const issue = assembled.error.issues[0];
    return {
      ok: false,
      error: `Imported JSONL failed scenario validation at "${issue?.path.join(".") || "root"}": ${issue?.message ?? "invalid"}.`,
    };
  }

  return { ok: true, scenario: assembled.data };
}
