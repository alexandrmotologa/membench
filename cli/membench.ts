#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_CHECKPOINTS,
  evaluateCiGates,
  exportReportCsv,
  exportReportJunitXml,
  exportScenarioJsonl,
  getScenarioById,
  runBenchmarkReport,
  SCENARIOS,
  type EngineScorecard,
} from "../src/core";
import { benchmarkExternalAdapter } from "../src/core/adapter";
import { parseScenarioImport } from "../src/core/importer";

interface CliArgs {
  command: string;
  flags: Map<string, string | boolean>;
}

function parseArgs(argv: string[]): CliArgs {
  const command = argv[0] ?? "help";
  const flags = new Map<string, string | boolean>();
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (!token.startsWith("--")) continue;
    const eqIndex = token.indexOf("=");
    if (eqIndex !== -1) {
      flags.set(token.slice(2, eqIndex), token.slice(eqIndex + 1));
    } else {
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        flags.set(token.slice(2), next);
        i += 1;
      } else {
        flags.set(token.slice(2), true);
      }
    }
  }
  return { command, flags };
}

function getStringFlag(flags: Map<string, string | boolean>, key: string): string | undefined {
  const val = flags.get(key);
  return typeof val === "string" ? val : undefined;
}

function getNumberFlag(
  flags: Map<string, string | boolean>,
  key: string,
  fallback: number,
): number {
  const raw = getStringFlag(flags, key);
  if (raw === undefined) return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new Error(`Flag --${key} must be a finite number (got "${raw}").`);
  }
  return num;
}

function printUsage(): void {
  const ids = SCENARIOS.map((s) => s.id).join(", ");
  console.log(`membench CLI - 90-day longitudinal agent memory benchmark harness

Usage:
  membench generate --scenario <id> [--seed <n>] [--out <file.membench.jsonl>]
  membench run --scenario <id> [--file <custom.json|jsonl>] [--adapter-url <url>] [--allow-localhost] [--as-of <day>]
  membench compare --scenario <id> [--file <custom.json|jsonl>] [--min-bua <0..1>] [--max-sfgr <0..1>] [--junit <path>] [--csv <path>] [--jsonl <path>]

Built-in scenarios: ${ids}`);
}

function formatScoreTable(scorecards: EngineScorecard[]): string {
  const header = [
    "Engine".padEnd(26),
    "BUA".padStart(7),
    "SFGR".padStart(7),
    "PTF".padStart(7),
    "Abstain".padStart(8),
    "Bytes".padStart(8),
    "Tokens".padStart(8),
  ].join("  ");
  const rule = "-".repeat(header.length);
  const rows = scorecards.map((c) =>
    [
      c.displayName.slice(0, 26).padEnd(26),
      `${(c.bua * 100).toFixed(1)}%`.padStart(7),
      `${(c.sfgr * 100).toFixed(1)}%`.padStart(7),
      `${(c.ptf * 100).toFixed(1)}%`.padStart(7),
      `${(c.abstentionAccuracy * 100).toFixed(1)}%`.padStart(8),
      String(c.storedBytes).padStart(8),
      c.avgRetrievedTokens.toFixed(1).padStart(8),
    ].join("  "),
  );
  return [header, rule, ...rows].join("\n");
}

async function writeTextFile(filePath: string, content: string): Promise<void> {
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, content, "utf8");
}

async function loadScenario(flags: Map<string, string | boolean>) {
  const customFile = getStringFlag(flags, "file");
  if (customFile) {
    const raw = await fs.readFile(path.resolve(customFile), "utf8");
    const parsed = parseScenarioImport(raw);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return parsed.scenario;
  }

  const scenarioId = getStringFlag(flags, "scenario") ?? "saas-account";
  const scenario = getScenarioById(scenarioId);
  if (!scenario) {
    throw new Error(
      `Unknown scenario "${scenarioId}". Valid IDs: ${SCENARIOS.map((s) => s.id).join(", ")}`,
    );
  }
  return scenario;
}

async function main(): Promise<void> {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (command === "help" || flags.has("help") || flags.has("h")) {
    printUsage();
    return;
  }

  const scenario = await loadScenario(flags);
  const seed = Math.round(getNumberFlag(flags, "seed", scenario.seed));
  if (!Number.isInteger(seed) || seed < 0 || seed > 1_000_000) {
    throw new Error(`Flag --seed must be an integer between 0 and 1000000 (got "${seed}").`);
  }
  const activeScenario = { ...scenario, seed };

  if (command === "generate") {
    const jsonl = exportScenarioJsonl(activeScenario);
    const outPath = getStringFlag(flags, "out");
    if (outPath) {
      await writeTextFile(outPath, jsonl);
      console.log(`Wrote ${activeScenario.events.length} events and ${activeScenario.probes.length} probes to ${outPath}`);
    } else {
      process.stdout.write(jsonl);
    }
    return;
  }

  const asOfDay = Math.max(1, Math.min(90, Math.round(getNumberFlag(flags, "as-of", 90))));
  const minBua = getNumberFlag(flags, "min-bua", 0.9);
  const maxSfgr = getNumberFlag(flags, "max-sfgr", 0.05);
  if (minBua < 0 || minBua > 1) {
    throw new Error(`Flag --min-bua must be between 0 and 1 (got "${minBua}").`);
  }
  if (maxSfgr < 0 || maxSfgr > 1) {
    throw new Error(`Flag --max-sfgr must be between 0 and 1 (got "${maxSfgr}").`);
  }
  const adapterUrl = getStringFlag(flags, "adapter-url");
  const allowLocalhost = Boolean(flags.get("allow-localhost"));

  if (command === "run" || command === "compare") {
    const report = runBenchmarkReport(
      activeScenario,
      asOfDay === 90 ? DEFAULT_CHECKPOINTS : [asOfDay],
    );

    let scorecards = report.finalScorecards;
    if (adapterUrl) {
      console.log(`Benchmarking external adapter (anti-SSRF enabled): ${adapterUrl}`);
      const adapterScorecard = await benchmarkExternalAdapter(adapterUrl, activeScenario, {
        asOfDay,
        allowLocalhost,
      });
      scorecards = [...scorecards, adapterScorecard];
      report.finalScorecards = scorecards;
    }

    console.log(`\nScenario: ${activeScenario.title} (${activeScenario.id}, Day ${asOfDay}, seed=${activeScenario.seed})`);
    console.log(formatScoreTable(scorecards));

    const junitPath = getStringFlag(flags, "junit");
    if (junitPath) {
      await writeTextFile(junitPath, exportReportJunitXml(report, { minBua, maxSfgr }));
      console.log(`\nExported JUnit XML to ${junitPath}`);
    }

    const csvPath = getStringFlag(flags, "csv");
    if (csvPath) {
      await writeTextFile(csvPath, exportReportCsv(report));
      console.log(`Exported CSV report to ${csvPath}`);
    }

    const jsonlPath = getStringFlag(flags, "jsonl");
    if (jsonlPath) {
      await writeTextFile(jsonlPath, exportScenarioJsonl(activeScenario, scorecards));
      console.log(`Exported JSONL corpus to ${jsonlPath}`);
    }

    if (command === "compare") {
      const gates = evaluateCiGates(scorecards, { minBua, maxSfgr });
      console.log(`\nCI Gates (min BUA ${(minBua * 100).toFixed(1)}%, max SFGR ${(maxSfgr * 100).toFixed(1)}%):`);
      let anyPass = false;
      for (const gate of gates) {
        if (gate.passed) anyPass = true;
        console.log(
          `  - ${gate.engineId}: ${gate.passed ? "PASS" : `FAIL (${gate.failures.join("; ")})`}`,
        );
      }
      // If benchmarking a specific external adapter or strict --require-all, fail when it misses gates.
      if (adapterUrl) {
        const adapterGate = gates[gates.length - 1];
        if (!adapterGate?.passed) {
          process.exitCode = 1;
        }
      } else if (!anyPass) {
        process.exitCode = 1;
      }
    }
    return;
  }

  printUsage();
  process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(`membench error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
