import { z } from "zod";

export const MutationKindSchema = z.enum([
  "ADD",
  "SUPERSEDE",
  "RETRACT",
  "ALIAS_CORRECTION",
  "CHATTER",
]);

export type MutationKind = z.infer<typeof MutationKindSchema>;

export const EngineIdSchema = z.enum([
  "naive-vector",
  "rolling-summary",
  "overwrite-kv",
  "bitemporal-graph",
  "external-adapter",
]);

export type EngineId = z.infer<typeof EngineIdSchema>;

export const ProbeKindSchema = z.enum(["current", "historical", "abstention"]);

export type ProbeKind = z.infer<typeof ProbeKindSchema>;

export const VerdictSchema = z.enum([
  "VERIFIED",
  "STALE_GHOST",
  "HISTORY_LOST",
  "COMPRESSION_LOSS",
  "HALLUCINATED",
]);

export type Verdict = z.infer<typeof VerdictSchema>;

export const TimelineEventSchema = z.object({
  id: z.string().min(1).max(80),
  day: z.number().int().min(1).max(90),
  recordedDay: z.number().int().min(1).max(90),
  sessionId: z.string().min(1).max(40),
  kind: MutationKindSchema,
  subject: z.string().min(1).max(80),
  predicate: z.string().min(1).max(80),
  value: z.string().max(240).optional(),
  aliasOfEventId: z.string().max(80).optional(),
  aliasLabel: z.string().max(120).optional(),
  exactCode: z.boolean().optional(),
  text: z.string().min(1).max(800),
});

export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const ProbeQuerySchema = z.object({
  id: z.string().min(1).max(80),
  kind: ProbeKindSchema,
  label: z.string().min(1).max(120),
  question: z.string().min(1).max(400),
  subject: z.string().min(1).max(80),
  predicate: z.string().min(1).max(80),
  /** Optional target day for historical as-of queries. */
  targetDay: z.number().int().min(1).max(90).optional(),
  /** Optional minimum evaluation day when this probe becomes meaningful. */
  minAsOfDay: z.number().int().min(1).max(90).default(1),
});

export type ProbeQuery = z.infer<typeof ProbeQuerySchema>;

export const ScenarioSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(120),
  domain: z.string().min(1).max(80),
  description: z.string().min(1).max(400),
  seed: z.number().int().min(0).max(1_000_000).default(42),
  milestones: z.array(z.number().int().min(1).max(90)).min(1).max(12),
  events: z.array(TimelineEventSchema).min(1).max(200),
  probes: z.array(ProbeQuerySchema).min(1).max(100),
});

export type Scenario = z.infer<typeof ScenarioSchema>;

export const MAX_IMPORT_BYTES = 500 * 1024; // 500 KB
export const MAX_IMPORT_EVENTS = 200;
export const MAX_IMPORT_PROBES = 100;

export interface EngineQueryInput {
  probe: ProbeQuery;
  asOfDay: number;
}

export interface EngineQueryResult {
  answer: string;
  abstained: boolean;
  retrievedChunks: string[];
  tokensUsed: number;
  latencyMs: number;
  /** Internal engine hint indicating whether compaction dropped exact identifiers. */
  compactionDropped?: boolean;
  /** Internal engine hint showing exact matched value if structured. */
  matchedValue?: string | null;
}

export interface EngineStoreEntry {
  key: string;
  label: string;
  value: string;
  meta: string;
  status: "active" | "superseded" | "retracted" | "compacted";
}

export interface EngineInspection {
  engineId: EngineId;
  displayName: string;
  shortName: string;
  architectureNote: string;
  storedBytes: number;
  entryCount: number;
  compactionCount: number;
  entries: EngineStoreEntry[];
}

export interface MemoryEngine {
  readonly id: EngineId;
  readonly displayName: string;
  readonly shortName: string;
  reset(): void;
  ingest(event: TimelineEvent): void;
  query(input: EngineQueryInput): EngineQueryResult;
  inspect(asOfDay: number): EngineInspection;
}

export interface WorldFact {
  subject: string;
  predicate: string;
  value: string;
  validFrom: number;
  validTo: number | null;
  recordedDay: number;
  sourceEventId: string;
  exactCode?: boolean;
}

export interface ProbeEvaluation {
  probe: ProbeQuery;
  asOfDay: number;
  expectedAnswer: string;
  expectedAbstain: boolean;
  supersededValues: string[];
  engineId: EngineId;
  actualAnswer: string;
  abstained: boolean;
  retrievedChunks: string[];
  tokensUsed: number;
  latencyMs: number;
  verdict: Verdict;
  reason: string;
  staleLeakedValues: string[];
}

export interface EngineScorecard {
  engineId: EngineId;
  displayName: string;
  shortName: string;
  asOfDay: number;
  bua: number; // 0..1
  sfgr: number; // 0..1 (lower is better)
  ptf: number; // 0..1
  abstentionAccuracy: number; // 0..1
  currentTotal: number;
  currentPassed: number;
  ghostedCount: number;
  historicalTotal: number;
  historicalPassed: number;
  abstentionTotal: number;
  abstentionPassed: number;
  storedBytes: number;
  avgRetrievedTokens: number;
  avgLatencyMs: number;
  compactionCount: number;
  evaluations: ProbeEvaluation[];
}

export interface CheckpointSnapshot {
  day: number;
  scorecards: EngineScorecard[];
}

export interface BenchmarkReport {
  scenarioId: string;
  scenarioTitle: string;
  seed: number;
  generatedAt: string;
  checkpoints: CheckpointSnapshot[];
  finalScorecards: EngineScorecard[];
}

export interface GateThresholds {
  minBua: number;
  maxSfgr: number;
  minPtf?: number;
  minAbstention?: number;
}

export interface GateResult {
  engineId: EngineId;
  passed: boolean;
  failures: string[];
}
