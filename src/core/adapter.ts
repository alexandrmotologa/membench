import { z } from "zod";
import { validateAdapterUrl } from "./ssrf";
import type {
  EngineScorecard,
  ProbeEvaluation,
  Scenario,
} from "./types";
import {
  buildWorldLedger,
  estimateTokens,
  getSupersededValues,
  resolveWorldFact,
  sortEvents,
} from "./timeline";
import { classifyProbeVerdict } from "./evaluator";

const ADAPTER_TIMEOUT_MS = 5_000;
const ADAPTER_MAX_BYTES = 256 * 1024; // 256 KB

const IngestRespSchema = z.object({
  ok: z.boolean().default(true),
  storedBytes: z.number().int().min(0).optional(),
});

const QueryRespSchema = z.object({
  answer: z.string(),
  abstained: z.boolean().default(false),
  retrievedChunks: z.array(z.string()).default([]),
  tokensUsed: z.number().min(0).optional(),
});

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    const fallback = await response.text();
    if (Buffer.byteLength(fallback, "utf8") > maxBytes) {
      throw new Error(`Adapter response exceeded ${maxBytes} byte limit.`);
    }
    return fallback;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(`Adapter response exceeded ${maxBytes} byte limit.`);
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function postAdapterJson(
  url: URL,
  body: Record<string, unknown>,
  allowLocalhost: boolean,
): Promise<unknown> {
  // Re-check DNS before requests to narrow DNS rebinding windows.
  const check = await validateAdapterUrl(url.toString(), { allowLocalhost });
  if (!check.allowed) {
    throw new Error(`SSRF guard blocked adapter request: ${check.reason}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ADAPTER_TIMEOUT_MS);
  try {
    const response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "membench-cli/0.1",
      },
      body: JSON.stringify(body),
      redirect: "manual",
      signal: controller.signal,
    });

    if (response.status >= 300 && response.status < 400) {
      throw new Error(`Adapter returned redirect (${response.status}); redirects are disabled.`);
    }
    if (!response.ok) {
      throw new Error(`Adapter returned HTTP ${response.status}.`);
    }

    const raw = await readBoundedText(response, ADAPTER_MAX_BYTES);
    return JSON.parse(raw);
  } finally {
    clearTimeout(timer);
  }
}

export async function benchmarkExternalAdapter(
  adapterUrl: string,
  scenario: Scenario,
  options: { asOfDay?: number; allowLocalhost?: boolean } = {},
): Promise<EngineScorecard> {
  const asOfDay = options.asOfDay ?? 90;
  const allowLocalhost = Boolean(options.allowLocalhost);

  const validation = await validateAdapterUrl(adapterUrl, { allowLocalhost });
  if (!validation.allowed || !validation.normalizedUrl) {
    throw new Error(`Invalid adapter URL: ${validation.reason}`);
  }
  const url = validation.normalizedUrl;

  await postAdapterJson(
    url,
    { action: "reset", scenarioId: scenario.id },
    allowLocalhost,
  );

  const ordered = sortEvents(scenario.events).filter(
    (ev) => ev.recordedDay <= asOfDay,
  );
  let storedBytes = 0;

  for (const event of ordered) {
    const parsed = IngestRespSchema.parse(
      await postAdapterJson(
        url,
        {
          action: "ingest",
          event: {
            id: event.id,
            day: event.day,
            recordedDay: event.recordedDay,
            sessionId: event.sessionId,
            subject: event.subject,
            predicate: event.predicate,
            text: event.text,
          },
        },
        allowLocalhost,
      ),
    );
    if (parsed.storedBytes !== undefined) {
      storedBytes = parsed.storedBytes;
    }
  }

  const ledger = buildWorldLedger(scenario.events, asOfDay);
  const activeProbes = scenario.probes.filter((p) => p.minAsOfDay <= asOfDay);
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

    const started = performance.now();
    const response = QueryRespSchema.parse(
      await postAdapterJson(
        url,
        {
          action: "query",
          probe: {
            id: probe.id,
            kind: probe.kind,
            question: probe.question,
            asOfDay,
            targetDay: probe.targetDay,
          },
        },
        allowLocalhost,
      ),
    );
    const latencyMs = Number((performance.now() - started).toFixed(3));
    const tokensUsed =
      response.tokensUsed ??
      response.retrievedChunks.reduce((sum, c) => sum + estimateTokens(c), 0);

    totalTokens += tokensUsed;
    totalLatency += latencyMs;

    const { verdict, reason, staleLeakedValues } = classifyProbeVerdict({
      probe,
      expectedAnswer,
      expectedAbstain,
      expectedExactCode: Boolean(expectedFact?.exactCode),
      supersededValues,
      actualAnswer: response.answer,
      abstained: response.abstained,
      retrievedChunks: response.retrievedChunks,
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
      engineId: "bitemporal-graph",
      actualAnswer: response.answer,
      abstained: response.abstained,
      retrievedChunks: response.retrievedChunks,
      tokensUsed,
      latencyMs,
      verdict,
      reason,
      staleLeakedValues,
    });
  }

  const probeCount = Math.max(1, evaluations.length);
  return {
    engineId: "bitemporal-graph",
    displayName: `External Adapter (${url.host})`,
    shortName: "External",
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
    storedBytes,
    avgRetrievedTokens: Number((totalTokens / probeCount).toFixed(1)),
    avgLatencyMs: Number((totalLatency / probeCount).toFixed(3)),
    compactionCount: 0,
    evaluations,
  };
}
