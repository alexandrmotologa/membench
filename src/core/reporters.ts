import type { BenchmarkReport, EngineScorecard, Scenario } from "./types";

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeCsvCell(value: string | number): string {
  let str = String(value);
  // Neutralize spreadsheet formula injection on string cells.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes a scenario timeline and optional benchmark results into `.membench.jsonl`.
 */
export function exportScenarioJsonl(
  scenario: Scenario,
  scorecards?: EngineScorecard[],
): string {
  const lines: string[] = [];
  lines.push(
    JSON.stringify({
      type: "meta",
      schemaVersion: "1.0",
      id: scenario.id,
      title: scenario.title,
      domain: scenario.domain,
      seed: scenario.seed,
      eventCount: scenario.events.length,
      probeCount: scenario.probes.length,
    }),
  );

  for (const event of scenario.events) {
    lines.push(JSON.stringify({ type: "event", ...event }));
  }

  for (const probe of scenario.probes) {
    lines.push(JSON.stringify({ type: "probe", ...probe }));
  }

  if (scorecards) {
    for (const card of scorecards) {
      lines.push(
        JSON.stringify({
          type: "scorecard",
          engineId: card.engineId,
          asOfDay: card.asOfDay,
          bua: Number(card.bua.toFixed(4)),
          sfgr: Number(card.sfgr.toFixed(4)),
          ptf: Number(card.ptf.toFixed(4)),
          abstentionAccuracy: Number(card.abstentionAccuracy.toFixed(4)),
          storedBytes: card.storedBytes,
          avgRetrievedTokens: card.avgRetrievedTokens,
          avgLatencyMs: card.avgLatencyMs,
        }),
      );
    }
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Serializes benchmark checkpoint scorecards into CSV format.
 */
export function exportReportCsv(report: BenchmarkReport): string {
  const headers = [
    "scenario_id",
    "day",
    "engine_id",
    "engine_name",
    "bua_pct",
    "sfgr_pct",
    "ptf_pct",
    "abstention_pct",
    "stored_bytes",
    "avg_retrieved_tokens",
    "avg_latency_ms",
    "compactions",
  ];
  const rows: string[] = [headers.join(",")];

  for (const checkpoint of report.checkpoints) {
    for (const card of checkpoint.scorecards) {
      rows.push(
        [
          report.scenarioId,
          checkpoint.day,
          card.engineId,
          card.displayName,
          (card.bua * 100).toFixed(1),
          (card.sfgr * 100).toFixed(1),
          (card.ptf * 100).toFixed(1),
          (card.abstentionAccuracy * 100).toFixed(1),
          card.storedBytes,
          card.avgRetrievedTokens.toFixed(1),
          card.avgLatencyMs.toFixed(3),
          card.compactionCount,
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }
  }

  return `${rows.join("\n")}\n`;
}

/**
 * Exports a fully XML-escaped JUnit XML report suitable for CI release gates.
 */
export function exportReportJunitXml(
  report: BenchmarkReport,
  options?: { minBua?: number; maxSfgr?: number },
): string {
  const minBua = options?.minBua ?? 0.9;
  const maxSfgr = options?.maxSfgr ?? 0.05;
  const suites: string[] = [];
  let totalTests = 0;
  let totalFailures = 0;

  for (const card of report.finalScorecards) {
    const cases: string[] = [];
    let suiteFailures = 0;

    for (const ev of card.evaluations) {
      const caseName = `${ev.probe.id} (${ev.probe.label})`;
      const className = `membench.${report.scenarioId}.${card.engineId}`;
      const timeSec = (ev.latencyMs / 1000).toFixed(4);
      if (ev.verdict === "VERIFIED") {
        cases.push(
          `    <testcase classname="${escapeXml(className)}" name="${escapeXml(caseName)}" time="${timeSec}" />`,
        );
      } else {
        suiteFailures += 1;
        cases.push(
          [
            `    <testcase classname="${escapeXml(className)}" name="${escapeXml(caseName)}" time="${timeSec}">`,
            `      <failure type="${escapeXml(ev.verdict)}" message="${escapeXml(ev.reason)}">${escapeXml(`Expected: ${ev.expectedAnswer} | Actual: ${ev.actualAnswer} | Verdict: ${ev.verdict}`)}</failure>`,
            `    </testcase>`,
          ].join("\n"),
        );
      }
    }

    // Add CI threshold gate checks per engine as explicit testcases.
    const buaPassed = card.bua >= minBua;
    const sfgrPassed = card.sfgr <= maxSfgr;
    if (!buaPassed) {
      suiteFailures += 1;
      cases.push(
        `    <testcase classname="${escapeXml(`membench.${report.scenarioId}.${card.engineId}`)}" name="gate.min_bua" time="0.0001">\n      <failure type="GATE_FAILED" message="${escapeXml(`BUA ${(card.bua * 100).toFixed(1)}% below ${(minBua * 100).toFixed(1)}%`)}"></failure>\n    </testcase>`,
      );
    } else {
      cases.push(
        `    <testcase classname="${escapeXml(`membench.${report.scenarioId}.${card.engineId}`)}" name="gate.min_bua" time="0.0001" />`,
      );
    }

    if (!sfgrPassed) {
      suiteFailures += 1;
      cases.push(
        `    <testcase classname="${escapeXml(`membench.${report.scenarioId}.${card.engineId}`)}" name="gate.max_sfgr" time="0.0001">\n      <failure type="GATE_FAILED" message="${escapeXml(`SFGR ${(card.sfgr * 100).toFixed(1)}% above ${(maxSfgr * 100).toFixed(1)}%`)}"></failure>\n    </testcase>`,
      );
    } else {
      cases.push(
        `    <testcase classname="${escapeXml(`membench.${report.scenarioId}.${card.engineId}`)}" name="gate.max_sfgr" time="0.0001" />`,
      );
    }

    const suiteTests = cases.length;
    totalTests += suiteTests;
    totalFailures += suiteFailures;
    suites.push(
      [
        `  <testsuite name="${escapeXml(`${report.scenarioId}:${card.engineId}`)}" tests="${suiteTests}" failures="${suiteFailures}" errors="0" timestamp="${escapeXml(report.generatedAt)}">`,
        ...cases,
        `  </testsuite>`,
      ].join("\n"),
    );
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuites name="${escapeXml(`membench:${report.scenarioId}`)}" tests="${totalTests}" failures="${totalFailures}" errors="0">`,
    ...suites,
    `</testsuites>`,
    ``,
  ].join("\n");
}
