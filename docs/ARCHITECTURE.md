# membench Architecture

## Layers

1. **Deterministic Core (`src/core/`)**
   - `types.ts`: shared TypeScript interfaces and Zod validation schemas for timelines, mutation events, probes, engine states, verdicts, and benchmark reports.
   - `timeline.ts`: seeded PRNG world-state solver that replays `ADD`, `SUPERSEDE`, `RETRACT`, and `ALIAS_CORRECTION` events up to any `asOfDay` (`1..90`) and generates deterministic conversational distractor turns alongside factual updates.
   - `engines.ts`: four real, runnable in-memory engines implementing a common `MemoryEngine` contract (`ingest`, `query`, `inspect`, `reset`).
   - `evaluator.ts`: executes `Q_current`, `Q_historical`, and `Q_abstention` probe suites at checkpoint days and computes `BUA`, `SFGR`, `PTF`, abstention calibration, byte footprint, retrieved token counts, and execution latency.
   - `reporters.ts`: serializes deterministic `.membench.jsonl` corpora, flat CSV summaries, and XML-escaped `junit.xml` CI release gate reports.
   - `scenarios.ts`: three longitudinal enterprise timelines (`saas-account`, `patient-care`, `executive-cos`).

2. **CLI and External Adapter (`cli/membench.ts`, `src/core/adapter.ts`)**
   - Commands: `generate`, `run`, `compare`.
   - Exit codes: `0` when CI gates pass, `1` when thresholds (`--min-bua`, `--max-sfgr`) fail or adapter errors occur.
   - Anti-SSRF guard (`src/core/ssrf.ts`): validates scheme, blocks private/loopback/link-local/metadata IPs after DNS lookup, disables redirects, enforces a 5-second timeout, and limits response size to 256 KB.

3. **Web Application (`src/app/`, `src/components/`)**
   - `/` (`src/app/page.tsx`): interactive Day 1..90 timeline theater with milestone scrubber, 4-column internal store inspector, and live probe verdict comparison.
   - `/scorecard` (`src/app/scorecard/page.tsx`): full-horizon checkpoint matrix (`Day 15`, `30`, `60`, `90`), SVG degradation curves, CI threshold controls, and client-side downloads for `.membench.jsonl`, CSV, and `junit.xml`.
   - `/builder` (`src/app/builder/page.tsx`): interactive custom timeline editor and bounded JSON/JSONL importer with instant 4-engine benchmarking and optional `localStorage` persistence.

## Why Zero Database

All four engines execute in memory in milliseconds. Avoiding a runtime database removes cold-start failures, eliminates external API costs, and guarantees identical numbers between local CLI runs, CI pipelines, and browser sessions.
