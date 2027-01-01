import type { TimelineEvent, WorldFact } from "./types";

/**
 * Deterministic Mulberry32 PRNG for reproducible distractor selection and ordering.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeKeyPart(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function makeFactKey(subject: string, predicate: string): string {
  return `${normalizeKeyPart(subject)}::${normalizeKeyPart(predicate)}`;
}

/**
 * Deterministic UTF-8 byte length calculation usable in both Node.js and browser bundles.
 */
const textEncoder = new TextEncoder();
export function utf8ByteLength(text: string): number {
  return textEncoder.encode(text).byteLength;
}

/**
 * Deterministic token count estimate (whitespace + punctuation split heuristic).
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.split(/\s+/).length * 1.32));
}

/**
 * Sort events chronologically by day, then recordedDay, then stable id order.
 */
export function sortEvents(events: TimelineEvent[]): TimelineEvent[] {
  return [...events].sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.recordedDay !== b.recordedDay) return a.recordedDay - b.recordedDay;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Replays events up to `asOfDay` and produces the complete bitemporal fact ledger.
 * Handles ADD, SUPERSEDE, RETRACT, and ALIAS_CORRECTION deterministically.
 */
export function buildWorldLedger(
  events: TimelineEvent[],
  asOfDay: number,
): WorldFact[] {
  const ordered = sortEvents(events).filter((ev) => ev.recordedDay <= asOfDay);
  const byEventId = new Map<string, TimelineEvent>();
  const ledger: WorldFact[] = [];

  for (const ev of ordered) {
    byEventId.set(ev.id, ev);
    if (ev.kind === "CHATTER") continue;

    let subject = ev.subject;
    let predicate = ev.predicate;

    if (ev.kind === "ALIAS_CORRECTION" && ev.aliasOfEventId) {
      const target = byEventId.get(ev.aliasOfEventId);
      if (target) {
        subject = target.subject;
        predicate = target.predicate;
      }
    }

    const factKey = makeFactKey(subject, predicate);

    if (ev.kind === "ADD") {
      // Close any prior open interval defensively if timeline re-adds same key.
      for (const fact of ledger) {
        if (
          makeFactKey(fact.subject, fact.predicate) === factKey &&
          fact.validTo === null
        ) {
          fact.validTo = Math.max(fact.validFrom, ev.day);
        }
      }
      if (ev.value !== undefined && ev.value.length > 0) {
        ledger.push({
          subject,
          predicate,
          value: ev.value,
          validFrom: ev.day,
          validTo: null,
          recordedDay: ev.recordedDay,
          sourceEventId: ev.id,
          exactCode: ev.exactCode,
        });
      }
    } else if (ev.kind === "SUPERSEDE" || ev.kind === "ALIAS_CORRECTION") {
      for (const fact of ledger) {
        if (
          makeFactKey(fact.subject, fact.predicate) === factKey &&
          fact.validTo === null
        ) {
          fact.validTo = Math.max(fact.validFrom, ev.day);
        }
      }
      if (ev.value !== undefined && ev.value.length > 0) {
        ledger.push({
          subject,
          predicate,
          value: ev.value,
          validFrom: ev.day,
          validTo: null,
          recordedDay: ev.recordedDay,
          sourceEventId: ev.id,
          exactCode: ev.exactCode,
        });
      }
    } else if (ev.kind === "RETRACT") {
      for (const fact of ledger) {
        if (
          makeFactKey(fact.subject, fact.predicate) === factKey &&
          fact.validTo === null
        ) {
          fact.validTo = Math.max(fact.validFrom, ev.day);
        }
      }
    }
  }

  return ledger;
}

/**
 * Resolves the ground-truth active value for `(subject, predicate)` as of `targetDay`,
 * considering only records known by `asOfDay`.
 */
export function resolveWorldFact(
  ledger: WorldFact[],
  subject: string,
  predicate: string,
  targetDay: number,
): WorldFact | null {
  const factKey = makeFactKey(subject, predicate);
  const matches = ledger.filter((fact) => {
    if (makeFactKey(fact.subject, fact.predicate) !== factKey) return false;
    if (fact.validFrom > targetDay) return false;
    if (fact.validTo !== null && fact.validTo <= targetDay) return false;
    return true;
  });
  if (matches.length === 0) return null;
  // Most recent validFrom wins if multiple edges cover the same day (same-day correction).
  return matches.sort((a, b) => {
    if (a.validFrom !== b.validFrom) return b.validFrom - a.validFrom;
    return b.recordedDay - a.recordedDay;
  })[0] ?? null;
}

/**
 * Returns every superseded or retracted value for `(subject, predicate)` strictly
 * different from `activeValue` so SFGR can detect ghosting accurately.
 */
export function getSupersededValues(
  ledger: WorldFact[],
  subject: string,
  predicate: string,
  activeValue: string | null,
): string[] {
  const factKey = makeFactKey(subject, predicate);
  const normalizedActive = activeValue?.trim().toLowerCase() ?? null;
  const seen = new Set<string>();
  const stale: string[] = [];

  for (const fact of ledger) {
    if (makeFactKey(fact.subject, fact.predicate) !== factKey) continue;
    const norm = fact.value.trim().toLowerCase();
    if (!norm || norm === normalizedActive || seen.has(norm)) continue;
    seen.add(norm);
    stale.push(fact.value);
  }
  return stale;
}
