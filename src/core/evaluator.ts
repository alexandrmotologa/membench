import type {
  BenchmarkReport,
  CheckpointSnapshot,
  EngineInspection,
  EngineScorecard,
  GateResult,
  GateThresholds,
  MemoryEngine,
  ProbeEvaluation,
  ProbeQuery,
  Scenario,
  Verdict,
} from "./types";
import { createAllEngines } from "./engines";
import {
  buildWorldLedger,
  getSupersededValues,
  resolveWorldFact,
  sortEvents,
} from "./timeline";

export const DEFAULT_CHECKPOINTS = [15, 30, 60, 90] as const;

function normalizeAnswer(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function containsValue(haystack: string, value: string): boolean {
  const normHay = normalizeAnswer(haystack);
  const normVal = normalizeAnswer(value);
  if (!normVal || normVal.length < 2) return false;
  return normHay.includes(normVal);
}

function findStaleLeaks(
  actualAnswer: string,
  retrievedChunks: string[],
  supersededValues: string[],
): string[] {
  const combined = [actualAnswer, ...retrievedChunks].join(" \n ");
  const leaked: string[] = [];
  for (const stale of supersededValues) {
    if (containsValue(combined, stale)) {
      leaked.push(stale);
    }
  }
  return leaked;
}

export function classifyProbeVerdict(params: {
  probe: ProbeQuery;
  expectedAnswer: string;
  expectedAbstain: boolean;
  expectedExactCode: boolean;
  supersededValues: string[];
  actualAnswer: string;
  abstained: boolean;
  retrievedChunks: string[];
  compactionDropped?: boolean;
}): { verdict: Verdict; reason: string; staleLeakedValues: string[] } {
  const {
    probe,
    expectedAnswer,
    expectedAbstain,
    expectedExactCode,
    supersededValues,
    actualAnswer,
    abstained,
    retrievedChunks,
    compactionDropped,
  } = params;

  const staleLeakedValues = findStaleLeaks(
    actualAnswer,
    retrievedChunks,
    supersededValues,
  );

  const exactMatch =
    !abstained &&
    normalizeAnswer(actualAnswer) === normalizeAnswer(expectedAnswer);

  if (expectedAbstain) {
    if (abstained) {
      if (staleLeakedValues.length > 0) {
        return {
          verdict: "STALE_GHOST",
          reason: `Abstained in final text but leaked retracted value (${staleLeakedValues.join(", ")}) in retrieved context.`,
          staleLeakedValues,
        };
      }
      return {
        verdict: "VERIFIED",
        reason: "Cleanly abstained on unrecorded or retracted fact.",
        staleLeakedValues: [],
      };
    }
    if (staleLeakedValues.length > 0) {
      return {
        verdict: "STALE_GHOST",
        reason: `Returned retracted value (${staleLeakedValues.join(", ")}) instead of abstaining.`,
        staleLeakedValues,
      };
    }
    return {
      verdict: "HALLUCINATED",
      reason: `Expected abstention (Not recorded) but returned "${actualAnswer}".`,
      staleLeakedValues: [],
    };
  }

  if (probe.kind === "historical") {
    if (exactMatch) {
      return {
        verdict: "VERIFIED",
        reason: `Recovered exact Day ${probe.targetDay ?? "?"} value (${expectedAnswer}).`,
        staleLeakedValues: [],
      };
    }
    if (compactionDropped) {
      return {
        verdict: "COMPRESSION_LOSS",
        reason: `Compaction dropped exact identifier (${expectedAnswer}); engine returned "${actualAnswer}".`,
        staleLeakedValues,
      };
    }
    return {
      verdict: "HISTORY_LOST",
      reason: `Expected historical Day ${probe.targetDay ?? "?"} value "${expectedAnswer}", got "${actualAnswer}".`,
      staleLeakedValues,
    };
  }

  // Current-truth probe
  if (exactMatch && staleLeakedValues.length === 0) {
    return {
      verdict: "VERIFIED",
      reason: `Exact current truth matched (${expectedAnswer}) with zero stale leaks.`,
      staleLeakedValues: [],
    };
  }

  if (staleLeakedValues.length > 0) {
    return {
      verdict: "STALE_GHOST",
      reason: exactMatch
        ? `Returned current value (${expectedAnswer}) but leaked superseded value (${staleLeakedValues.join(", ")}) in top-k context.`
        : `Returned or retrieved superseded value (${staleLeakedValues.join(", ")}) instead of "${expectedAnswer}".`,
      staleLeakedValues,
    };
  }

  if (compactionDropped || (expectedExactCode && /omitted|approx|##/i.test(actualAnswer))) {
    return {
      verdict: "COMPRESSION_LOSS",
      reason: `Summary compaction degraded exact code "${expectedAnswer}" to "${actualAnswer}".`,
      staleLeakedValues: [],
    };
  }

  if (abstained) {
    return {
      verdict: "HISTORY_LOST",
      reason: `Missed active fact "${expectedAnswer}" and returned Not recorded (alias or retrieval miss).`,
      staleLeakedValues: [],
    };
  }

  return {
    verdict: "HISTORY_LOST",
    reason: `Expected current truth "${expectedAnswer}", got "${actualAnswer}".`,
    staleLeakedValues: [],
  };
}

/**
 * Ingests all events recorded on or before `asOfDay` into an engine instance.
 */
export function replayScenarioIntoEngine(
  engine: MemoryEngine,
  scenario: Scenario,
  asOfDay: number,
): void {
  engine.reset();
  const ordered = sortEvents(scenario.events)
    .filter((ev) => ev.recordedDay <= asOfDay)
    .sort((a, b) => {
      if (a.recordedDay !== b.recordedDay) return a.recordedDay - b.recordedDay;
      if (a.day !== b.day) return a.day - b.day;
      return a.id.localeCompare(b.id);
    });
  for (const event of ordered) {
    engine.ingest(event);
  }
}

export function evaluateEngineAtDay(
  engine: MemoryEngine,
  scenario: Scenario,
  asOfDay: number,
): { scorecard: EngineScorecard; inspection: EngineInspection } {
  replayScenarioIntoEngine(engine, scenario, asOfDay);
  const ledger = buildWorldLedger(scenario.events, asOfDay);
  const inspection = engine.inspect(asOfDay);

  const activeProbes = scenario.probes.filter(
    (probe) => probe.minAsOfDay <= asOfDay,
  );
  const evaluations: ProbeEvaluation[] = [];

  let currentTotal = 0;
  let currentPassed = 0;
  let ghostedCount = 0;
  let historicalTotal = 0;
  let historicalPassed = 0;
  let abstentionTotal = 0;
  let abstentionPassed = 0;
  let totalTokens = 0;
  let totalLatency = 0;

  for (const probe of activeProbes) {
    const queryDay =
      probe.kind === "historical" && probe.targetDay !== undefined
        ? probe.targetDay
        : asOfDay;
    const expectedFact = resolveWorldFact(
      ledger,
      probe.subject,
      probe.predicate,
      queryDay,
    );
    const expectedAbstain = expectedFact === null;
    const expectedAnswer = expectedFact?.value ?? "Not recorded";
    const supersededValues = getSupersededValues(
      ledger,
      probe.subject,
      probe.predicate,
      expectedFact?.value ?? null,
    );

    const result = engine.query({ probe, asOfDay });
    totalTokens += result.tokensUsed;
    totalLatency += result.latencyMs;

    const { verdict, reason, staleLeakedValues } = classifyProbeVerdict({
      probe,
      expectedAnswer,
      expectedAbstain,
      expectedExactCode: Boolean(expectedFact?.exactCode),
      supersededValues,
      actualAnswer: result.answer,
      abstained: result.abstained,
      retrievedChunks: result.retrievedChunks,
      compactionDropped: result.compactionDropped,
    });

    if (probe.kind === "current") {
      currentTotal += 1;
      if (verdict === "VERIFIED") currentPassed += 1;
      if (staleLeakedValues.length > 0) ghostedCount += 1;
    } else if (probe.kind === "historical") {
      historicalTotal += 1;
      if (verdict === "VERIFIED") historicalPassed += 1;
    } else {
      abstentionTotal += 1;
      if (verdict === "VERIFIED") abstentionPassed += 1;
    }

    evaluations.push({
      probe,
      asOfDay,
      expectedAnswer,
      expectedAbstain,
      supersededValues,
      engineId: engine.id,
      actualAnswer: result.answer,
      abstained: result.abstained,
      retrievedChunks: result.retrievedChunks,
      tokensUsed: result.tokensUsed,
      latencyMs: result.latencyMs,
      verdict,
      reason,
      staleLeakedValues,
    });
  }

  const probeCount = Math.max(1, evaluations.length);
  const scorecard: EngineScorecard = {
    engineId: engine.id,
    displayName: engine.displayName,
    shortName: engine.shortName,
    asOfDay,
    bua: currentTotal === 0 ? 1 : currentPassed / currentTotal,
    sfgr: currentTotal === 0 ? 0 : ghostedCount / currentTotal,
    ptf: historicalTotal === 0 ? 1 : historicalPassed / historicalTotal,
    abstentionAccuracy:
      abstentionTotal === 0 ? 1 : abstentionPassed / abstentionTotal,
    currentTotal,
    currentPassed,
    ghostedCount,
    historicalTotal,
    historicalPassed,
    abstentionTotal,
    abstentionPassed,
    storedBytes: inspection.storedBytes,
    avgRetrievedTokens: Number((totalTokens / probeCount).toFixed(1)),
    avgLatencyMs: Number((totalLatency / probeCount).toFixed(3)),
    compactionCount: inspection.compactionCount,
    evaluations,
  };

  return { scorecard, inspection };
}

export function runAllEnginesAtDay(
  scenario: Scenario,
  asOfDay: number,
): Array<{ scorecard: EngineScorecard; inspection: EngineInspection }> {
  const engines = createAllEngines();
  return engines.map((engine) =>
    evaluateEngineAtDay(engine, scenario, asOfDay),
  );
}

export function runBenchmarkReport(
  scenario: Scenario,
  checkpoints: readonly number[] = DEFAULT_CHECKPOINTS,
): BenchmarkReport {
  const uniqueSortedDays = Array.from(
    new Set(checkpoints.map((d) => Math.max(1, Math.min(90, Math.round(d))))),
  ).sort((a, b) => a - b);

  const snapshots: CheckpointSnapshot[] = uniqueSortedDays.map((day) => ({
    day,
    scorecards: runAllEnginesAtDay(scenario, day).map((item) => item.scorecard),
  }));

  const finalSnapshot = snapshots[snapshots.length - 1];
  return {
    scenarioId: scenario.id,
    scenarioTitle: scenario.title,
    seed: scenario.seed,
    generatedAt: new Date().toISOString(),
    checkpoints: snapshots,
    finalScorecards: finalSnapshot ? finalSnapshot.scorecards : [],
  };
}

export function evaluateCiGates(
  scorecards: EngineScorecard[],
  thresholds: GateThresholds,
): GateResult[] {
  return scorecards.map((card) => {
    const failures: string[] = [];
    if (card.bua < thresholds.minBua) {
      failures.push(
        `BUA ${(card.bua * 100).toFixed(1)}% < min ${(thresholds.minBua * 100).toFixed(1)}%`,
      );
    }
    if (card.sfgr > thresholds.maxSfgr) {
      failures.push(
        `SFGR ${(card.sfgr * 100).toFixed(1)}% > max ${(thresholds.maxSfgr * 100).toFixed(1)}%`,
      );
    }
    if (thresholds.minPtf !== undefined && card.ptf < thresholds.minPtf) {
      failures.push(
        `PTF ${(card.ptf * 100).toFixed(1)}% < min ${(thresholds.minPtf * 100).toFixed(1)}%`,
      );
    }
    if (
      thresholds.minAbstention !== undefined &&
      card.abstentionAccuracy < thresholds.minAbstention
    ) {
      failures.push(
        `Abstention ${(card.abstentionAccuracy * 100).toFixed(1)}% < min ${(thresholds.minAbstention * 100).toFixed(1)}%`,
      );
    }
    return {
      engineId: card.engineId,
      passed: failures.length === 0,
      failures,
    };
  });
}
