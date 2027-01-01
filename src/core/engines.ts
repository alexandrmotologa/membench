import type {
  EngineId,
  EngineInspection,
  EngineQueryInput,
  EngineQueryResult,
  EngineStoreEntry,
  MemoryEngine,
  TimelineEvent,
  WorldFact,
} from "./types";
import {
  estimateTokens,
  makeFactKey,
  normalizeKeyPart,
  reconcileFactIntervals,
  utf8ByteLength,
} from "./timeline";

const STOPWORDS = new Set([
  "the",
  "is",
  "at",
  "which",
  "on",
  "for",
  "to",
  "of",
  "and",
  "in",
  "a",
  "an",
  "what",
  "who",
  "was",
  "are",
  "by",
  "with",
  "from",
  "that",
  "this",
  "as",
  "be",
  "it",
  "its",
  "current",
  "active",
  "day",
  "please",
]);

function nowMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function tokenizeTerms(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9_@.-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));

  const features: string[] = [...words];
  // Add character 3-grams for partial token / alias overlap similarity.
  for (const word of words) {
    if (word.length >= 4) {
      for (let i = 0; i <= word.length - 3; i += 1) {
        features.push(`#${word.slice(i, i + 3)}`);
      }
    }
  }
  return features;
}

function buildTfMap(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const tok of tokens) {
    counts.set(tok, (counts.get(tok) ?? 0) + 1);
  }
  return counts;
}

function cosineSimilarity(
  a: Map<string, number>,
  b: Map<string, number>,
  idf: Map<string, number>,
): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, countA] of a.entries()) {
    const wA = countA * (idf.get(term) ?? 1);
    normA += wA * wA;
    const countB = b.get(term);
    if (countB !== undefined) {
      const wB = countB * (idf.get(term) ?? 1);
      dot += wA * wB;
    }
  }
  for (const [term, countB] of b.entries()) {
    const wB = countB * (idf.get(term) ?? 1);
    normB += wB * wB;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function formatNotRecorded(): string {
  return "Not recorded";
}

interface VectorChunk {
  id: string;
  day: number;
  sessionId: string;
  subject: string;
  predicate: string;
  value: string | null;
  kind: TimelineEvent["kind"];
  text: string;
  tf: Map<string, number>;
}

/**
 * 1. Append-only TF-IDF + char-ngram cosine store with zero temporal supersession awareness.
 * Older verbose turns genuinely outrank terse updates, producing real Stale Fact Ghosting (SFGR).
 */
export class NaiveVectorStore implements MemoryEngine {
  readonly id: EngineId = "naive-vector";
  readonly displayName = "Naive Vector RAG";
  readonly shortName = "Naive Vector";
  private chunks: VectorChunk[] = [];
  private df = new Map<string, number>();

  reset(): void {
    this.chunks = [];
    this.df.clear();
  }

  ingest(event: TimelineEvent): void {
    const tokens = tokenizeTerms(`${event.subject} ${event.predicate} ${event.text}`);
    const tf = buildTfMap(tokens);
    for (const term of tf.keys()) {
      this.df.set(term, (this.df.get(term) ?? 0) + 1);
    }
    this.chunks.push({
      id: event.id,
      day: event.day,
      sessionId: event.sessionId,
      subject: event.subject,
      predicate: event.predicate,
      value: event.value ?? null,
      kind: event.kind,
      text: event.text,
      tf,
    });
  }

  private computeIdf(): Map<string, number> {
    const n = Math.max(1, this.chunks.length);
    const idf = new Map<string, number>();
    for (const [term, freq] of this.df.entries()) {
      idf.set(term, Math.log((n + 1) / (freq + 1)) + 1);
    }
    return idf;
  }

  query({ probe }: EngineQueryInput): EngineQueryResult {
    const started = nowMs();
    const qText = `${probe.subject} ${probe.predicate.replace(/_/g, " ")} ${probe.question}`;
    const qTf = buildTfMap(tokenizeTerms(qText));
    const idf = this.computeIdf();

    const scored = this.chunks
      .map((chunk) => ({
        chunk,
        score: cosineSimilarity(qTf, chunk.tf, idf),
      }))
      .filter((item) => item.score >= 0.08)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        // Naive store has no recency tie-breaker; older document insertion wins.
        return a.chunk.day - b.chunk.day;
      })
      .slice(0, 3);

    const retrievedChunks = scored.map(
      ({ chunk, score }) =>
        `[Day ${chunk.day} · sim=${score.toFixed(2)}] ${chunk.text}`,
    );
    const tokensUsed = retrievedChunks.reduce(
      (sum, text) => sum + estimateTokens(text),
      0,
    );

    const topFactual = scored.find(
      (item) => item.chunk.kind !== "CHATTER" && item.chunk.value !== null,
    );

    const latencyMs = Math.max(0.05, Number((nowMs() - started).toFixed(3)));

    if (!topFactual || topFactual.score < 0.14 || !topFactual.chunk.value) {
      return {
        answer: formatNotRecorded(),
        abstained: true,
        retrievedChunks,
        tokensUsed,
        latencyMs,
        matchedValue: null,
      };
    }

    return {
      answer: topFactual.chunk.value,
      abstained: false,
      retrievedChunks,
      tokensUsed,
      latencyMs,
      matchedValue: topFactual.chunk.value,
    };
  }

  inspect(): EngineInspection {
    const serialized = JSON.stringify(
      this.chunks.map((c) => ({ id: c.id, day: c.day, text: c.text })),
    );
    const seenKeys = new Map<string, number>();
    for (const c of this.chunks) {
      if (c.kind === "CHATTER") continue;
      const k = makeFactKey(c.subject, c.predicate);
      seenKeys.set(k, (seenKeys.get(k) ?? 0) + 1);
    }

    const entries: EngineStoreEntry[] = this.chunks.map((chunk) => {
      const k = makeFactKey(chunk.subject, chunk.predicate);
      const dupCount = seenKeys.get(k) ?? 0;
      return {
        key: `${chunk.id}`,
        label: `Day ${chunk.day} · ${chunk.predicate}`,
        value: chunk.value ?? chunk.text.slice(0, 68),
        meta: `${chunk.kind} · append-only${dupCount > 1 ? " · duplicate slot" : ""}`,
        status: chunk.kind === "RETRACT" ? "retracted" : dupCount > 1 ? "superseded" : "active",
      };
    });

    return {
      engineId: this.id,
      displayName: this.displayName,
      shortName: this.shortName,
      architectureNote:
        "Append-only TF-IDF + char 3-gram cosine index. Retains obsolete chunks without closing validity intervals.",
      storedBytes: utf8ByteLength(serialized),
      entryCount: this.chunks.length,
      compactionCount: 0,
      entries,
    };
  }
}

interface SummarySlot {
  subject: string;
  predicate: string;
  value: string;
  day: number;
  exactCode: boolean;
  compacted: boolean;
  originalValue: string;
  text: string;
}

/**
 * 2. Rolling Summary Engine with fixed token budget compaction.
 * When accumulated text exceeds `budgetTokens`, older exact codes/IDs/amounts degrade
 * during lossy summarization ("Telephone Game").
 */
export class RollingSummaryEngine implements MemoryEngine {
  readonly id: EngineId = "rolling-summary";
  readonly displayName = "Rolling Summary";
  readonly shortName = "Rolling Summary";
  private readonly budgetTokens: number;
  private buffer: SummarySlot[] = [];
  private compactionCount = 0;

  constructor(budgetTokens = 120) {
    this.budgetTokens = budgetTokens;
  }

  reset(): void {
    this.buffer = [];
    this.compactionCount = 0;
  }

  private currentTokens(): number {
    return this.buffer.reduce((sum, slot) => sum + estimateTokens(slot.text), 0);
  }

  private compactText(value: string, exactCode: boolean, cycle: number): string {
    if (exactCode) {
      // Lossy compression drops hyphens, digits, and exact contract codes after compaction cycles.
      if (cycle >= 2) {
        return "[code omitted in summary]";
      }
      const stripped = value.replace(/[0-9]+/g, "##").replace(/-[A-Z0-9]+$/i, "");
      return `${stripped} (approx)`;
    }
    return value;
  }

  private maybeCompact(): void {
    while (this.currentTokens() > this.budgetTokens && this.buffer.length > 3) {
      this.compactionCount += 1;
      // Compact oldest half of buffer first, keeping latest 2 turns verbatim.
      const keepTail = 2;
      const targetEnd = Math.max(1, this.buffer.length - keepTail);
      let droppedChatter = false;

      for (let i = 0; i < targetEnd; i += 1) {
        const slot = this.buffer[i];
        if (!slot) continue;
        if (slot.predicate === "__chatter__") {
          this.buffer.splice(i, 1);
          droppedChatter = true;
          break;
        }
      }
      if (droppedChatter) continue;

      for (let i = 0; i < targetEnd; i += 1) {
        const slot = this.buffer[i];
        if (!slot) continue;
        const nextVal = this.compactText(
          slot.originalValue,
          slot.exactCode,
          this.compactionCount,
        );
        if (!slot.compacted || (slot.exactCode && slot.value !== nextVal)) {
          slot.value = nextVal;
          slot.compacted = true;
          slot.text = `Summary(${slot.subject} ${slot.predicate}=${nextVal})`;
        } else {
          // Drop oldest compacted slot if still above budget.
          if (i === 0 && this.buffer.length > 4) {
            this.buffer.shift();
            break;
          }
        }
      }
      // Prevent runaway loop if minimal compacted slots still exceed tiny budgets.
      if (this.compactionCount > 24) break;
    }
  }

  ingest(event: TimelineEvent): void {
    if (event.kind === "CHATTER") {
      this.buffer.push({
        subject: event.subject,
        predicate: "__chatter__",
        value: event.text.slice(0, 64),
        originalValue: event.text.slice(0, 64),
        day: event.day,
        exactCode: false,
        compacted: false,
        text: event.text,
      });
      this.maybeCompact();
      return;
    }

    if (event.kind === "RETRACT") {
      const targetKey = makeFactKey(event.subject, event.predicate);
      this.buffer = this.buffer.filter(
        (slot) => makeFactKey(slot.subject, slot.predicate) !== targetKey,
      );
      this.buffer.push({
        subject: event.subject,
        predicate: event.predicate,
        value: "[retracted]",
        originalValue: "[retracted]",
        day: event.day,
        exactCode: false,
        compacted: false,
        text: `Retracted ${event.subject} ${event.predicate} on Day ${event.day}.`,
      });
      this.maybeCompact();
      return;
    }

    const effectiveValue = event.value ?? "";
    const targetKey = makeFactKey(event.subject, event.predicate);

    // Rolling summaries append a new sentence and try to overwrite exact matching keys only.
    if (event.kind === "SUPERSEDE") {
      this.buffer = this.buffer.filter(
        (slot) => makeFactKey(slot.subject, slot.predicate) !== targetKey,
      );
    }

    this.buffer.push({
      subject: event.subject,
      predicate: event.predicate,
      value: effectiveValue,
      originalValue: effectiveValue,
      day: event.day,
      exactCode: Boolean(event.exactCode),
      compacted: false,
      text: event.text,
    });

    this.maybeCompact();
  }

  query({ probe }: EngineQueryInput): EngineQueryResult {
    const started = nowMs();
    const targetKey = makeFactKey(probe.subject, probe.predicate);
    const matching = this.buffer.filter(
      (slot) => makeFactKey(slot.subject, slot.predicate) === targetKey,
    );

    const summaryText = this.buffer.map((slot) => slot.text).join(" | ");
    const retrievedChunks =
      matching.length > 0
        ? matching.map((slot) => `[Day ${slot.day}${slot.compacted ? " · compacted" : ""}] ${slot.text}`)
        : summaryText
          ? [`[Rolling Summary · ${this.compactionCount} compactions] ${summaryText.slice(0, 220)}`]
          : [];
    const tokensUsed = retrievedChunks.reduce(
      (sum, text) => sum + estimateTokens(text),
      0,
    );

    const latencyMs = Math.max(0.05, Number((nowMs() - started).toFixed(3)));

    const latest = matching[matching.length - 1];
    if (!latest || latest.value === "[retracted]") {
      return {
        answer: formatNotRecorded(),
        abstained: true,
        retrievedChunks,
        tokensUsed,
        latencyMs,
        matchedValue: null,
      };
    }

    return {
      answer: latest.value,
      abstained: false,
      retrievedChunks,
      tokensUsed,
      latencyMs,
      compactionDropped: latest.compacted && latest.exactCode,
      matchedValue: latest.value,
    };
  }

  inspect(): EngineInspection {
    const serialized = this.buffer.map((slot) => slot.text).join("\n");
    const entries: EngineStoreEntry[] = this.buffer
      .filter((slot) => slot.predicate !== "__chatter__")
      .map((slot, idx) => ({
        key: `${slot.predicate}-${idx}`,
        label: `Day ${slot.day} · ${slot.predicate}`,
        value: slot.value,
        meta: slot.compacted
          ? `compacted (budget ${this.budgetTokens}t)`
          : "verbatim in window",
        status:
          slot.value === "[retracted]"
            ? "retracted"
            : slot.compacted
              ? "compacted"
              : "active",
      }));

    return {
      engineId: this.id,
      displayName: this.displayName,
      shortName: this.shortName,
      architectureNote: `Lossy sentence compactor (${this.budgetTokens}-token budget). Drops exact IDs/numeric caps after repeated compactions.`,
      storedBytes: utf8ByteLength(serialized),
      entryCount: entries.length,
      compactionCount: this.compactionCount,
      entries,
    };
  }
}

interface KVSlot {
  subject: string;
  predicate: string;
  value: string;
  day: number;
  updates: number;
  text: string;
}

/**
 * 3. Destructive Overwrite Key-Value Store.
 * Keeps `(subject, predicate) -> latestValue`. Strong on direct current-state updates,
 * weak on historical `as-of` probes (history lost!) and indirect alias corrections.
 */
export class OverwriteKVStore implements MemoryEngine {
  readonly id: EngineId = "overwrite-kv";
  readonly displayName = "Overwrite KV Store";
  readonly shortName = "Overwrite KV";
  private slots = new Map<string, KVSlot>();

  reset(): void {
    this.slots.clear();
  }

  ingest(event: TimelineEvent): void {
    if (event.kind === "CHATTER") return;
    const key = makeFactKey(event.subject, event.predicate);

    if (event.kind === "RETRACT") {
      this.slots.delete(key);
      return;
    }

    if (event.value === undefined || event.value.length === 0) return;

    // Note: ALIAS_CORRECTION does not resolve aliasOfEventId in a flat KV store;
    // it writes under the literal phrased subject::predicate key instead.
    const existing = this.slots.get(key);
    this.slots.set(key, {
      subject: event.subject,
      predicate: event.predicate,
      value: event.value,
      day: event.day,
      updates: (existing?.updates ?? 0) + 1,
      text: event.text,
    });
  }

  query({ probe }: EngineQueryInput): EngineQueryResult {
    const started = nowMs();
    const key = makeFactKey(probe.subject, probe.predicate);
    const slot = this.slots.get(key);
    const latencyMs = Math.max(0.05, Number((nowMs() - started).toFixed(3)));

    if (!slot) {
      return {
        answer: formatNotRecorded(),
        abstained: true,
        retrievedChunks: [],
        tokensUsed: 0,
        latencyMs,
        matchedValue: null,
      };
    }

    const chunk = `KV[${normalizeKeyPart(slot.subject)}.${normalizeKeyPart(slot.predicate)}] = ${slot.value} (updated Day ${slot.day})`;
    return {
      answer: slot.value,
      abstained: false,
      retrievedChunks: [chunk],
      tokensUsed: estimateTokens(chunk),
      latencyMs,
      matchedValue: slot.value,
    };
  }

  inspect(): EngineInspection {
    const serialized = JSON.stringify(Array.from(this.slots.entries()));
    const entries: EngineStoreEntry[] = Array.from(this.slots.entries()).map(
      ([key, slot]) => ({
        key,
        label: `${slot.subject} · ${slot.predicate}`,
        value: slot.value,
        meta: `Day ${slot.day} · ${slot.updates} write${slot.updates === 1 ? "" : "s"} (history overwritten)`,
        status: "active",
      }),
    );

    return {
      engineId: this.id,
      displayName: this.displayName,
      shortName: this.shortName,
      architectureNote:
        "Mutable flat key-value table. Overwrites prior values in place and cannot resolve indirect alias keys.",
      storedBytes: utf8ByteLength(serialized),
      entryCount: this.slots.size,
      compactionCount: 0,
      entries,
    };
  }
}

/**
 * 4. Bitemporal Hybrid Graph Engine.
 * Maintains immutable `[validFrom, validTo)` validity intervals plus `recordedDay`
 * and resolves `aliasOfEventId` edges explicitly to close superseded nodes.
 */
export class BitemporalGraphEngine implements MemoryEngine {
  readonly id: EngineId = "bitemporal-graph";
  readonly displayName = "Bitemporal Hybrid Graph";
  readonly shortName = "Bitemporal Graph";
  private edges: WorldFact[] = [];
  private retractions = new Map<string, number[]>();
  private byEventId = new Map<string, TimelineEvent>();

  reset(): void {
    this.edges = [];
    this.retractions.clear();
    this.byEventId.clear();
  }

  ingest(event: TimelineEvent): void {
    this.byEventId.set(event.id, event);
    if (event.kind === "CHATTER") return;

    let subject = event.subject;
    let predicate = event.predicate;
    if (event.kind === "ALIAS_CORRECTION" && event.aliasOfEventId) {
      const target = this.byEventId.get(event.aliasOfEventId);
      if (target) {
        subject = target.subject;
        predicate = target.predicate;
      }
    }

    const factKey = makeFactKey(subject, predicate);

    if (event.kind === "RETRACT") {
      const list = this.retractions.get(factKey) ?? [];
      list.push(event.day);
      this.retractions.set(factKey, list);
      reconcileFactIntervals(this.edges, factKey, list);
      return;
    }

    if (event.value === undefined || event.value.length === 0) return;

    this.edges.push({
      subject,
      predicate,
      value: event.value,
      validFrom: event.day,
      validTo: null,
      recordedDay: event.recordedDay,
      sourceEventId: event.id,
      exactCode: event.exactCode,
    });
    reconcileFactIntervals(this.edges, factKey, this.retractions.get(factKey) ?? []);
  }

  query({ probe, asOfDay }: EngineQueryInput): EngineQueryResult {
    const started = nowMs();
    const targetDay =
      probe.kind === "historical" && probe.targetDay !== undefined
        ? probe.targetDay
        : asOfDay;
    const factKey = makeFactKey(probe.subject, probe.predicate);

    const activeEdges = this.edges
      .filter((edge) => {
        if (makeFactKey(edge.subject, edge.predicate) !== factKey) return false;
        if (edge.recordedDay > asOfDay) return false;
        if (edge.validFrom > targetDay) return false;
        if (edge.validTo !== null && edge.validTo <= targetDay) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.validFrom !== b.validFrom) return b.validFrom - a.validFrom;
        return b.recordedDay - a.recordedDay;
      });

    const match = activeEdges[0] ?? null;
    const latencyMs = Math.max(0.05, Number((nowMs() - started).toFixed(3)));

    if (!match) {
      return {
        answer: formatNotRecorded(),
        abstained: true,
        retrievedChunks: [],
        tokensUsed: 0,
        latencyMs,
        matchedValue: null,
      };
    }

    const windowLabel = `[D${match.validFrom}, ${match.validTo === null ? "inf" : `D${match.validTo}`})`;
    const chunk = `EDGE(${match.subject}.${match.predicate}) = ${match.value} ${windowLabel} rec=D${match.recordedDay}`;
    return {
      answer: match.value,
      abstained: false,
      retrievedChunks: [chunk],
      tokensUsed: estimateTokens(chunk),
      latencyMs,
      matchedValue: match.value,
    };
  }

  inspect(asOfDay: number): EngineInspection {
    const serialized = JSON.stringify(this.edges);
    const entries: EngineStoreEntry[] = this.edges.map((edge) => {
      const closed = edge.validTo !== null && edge.validTo <= asOfDay;
      const windowLabel = `[D${edge.validFrom}, ${edge.validTo === null ? "∞" : `D${edge.validTo}`})`;
      return {
        key: edge.sourceEventId,
        label: `${edge.subject} · ${edge.predicate}`,
        value: edge.value,
        meta: `${windowLabel} · rec D${edge.recordedDay}`,
        status: closed ? "superseded" : "active",
      };
    });

    return {
      engineId: this.id,
      displayName: this.displayName,
      shortName: this.shortName,
      architectureNote:
        "Immutable validity edges [validFrom, validTo) + recordedDay with explicit alias resolution.",
      storedBytes: utf8ByteLength(serialized),
      entryCount: this.edges.length,
      compactionCount: 0,
      entries,
    };
  }
}

export function createAllEngines(): MemoryEngine[] {
  return [
    new NaiveVectorStore(),
    new RollingSummaryEngine(120),
    new OverwriteKVStore(),
    new BitemporalGraphEngine(),
  ];
}
