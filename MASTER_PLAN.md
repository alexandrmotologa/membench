# `membench`: Architecture, Engineering and Vercel Deployment Master Plan

> Long-Horizon Agent Memory Stress Benchmarker comparing 4 runnable memory architectures (**Naive Vector RAG**, **Rolling Summary**, **Overwrite KV Store**, **Bitemporal Hybrid Graph**) across 90-day mutation timelines on **Belief Update Accuracy (`BUA`)**, **Stale Fact Ghosting Rate (`SFGR`)**, **Point-in-Time Recall (`PTF`)**, and **Abstention Calibration** built with TypeScript, Next.js 15, and Node.js CLI.
> Target Positioning: Senior AI Engineer, Stateful Agent Architect, Memory & Evaluation Systems Lead.
> Ecosystem Synergy: Benchmarks longitudinal multi-session agent memory systems (like `agentmem`, `Mem0`, `Zep`, `Letta`) with `0%` overlap against storage engines, policy-document temporal RAG, or graph trajectory diffing.

---

## 1. Executive Summary and Strategic Positioning

### 1.1 The "Stale Fact Ghosting" Crisis in Long-Horizon AI Agents
Personal assistants, customer-support copilots, and account managers persist user facts across weeks or months. Real-world facts **mutate continuously** (*"Moved from Berlin to London on Day 14"*, *"Upgraded to Enterprise SLA on Day 31"*, *"Revoked vendor token on Day 62"*). Standard single-turn RAG benchmarks miss four severe longitudinal bugs:
1. **Stale Fact Ghosting (Supersession Failure):** Append-only vector stores retain both `"User lives in Berlin"` (Day 4) and `"User lives in London"` (Day 42). Because older turns often hold richer phrasing, cosine similarity retrieves the obsolete Day-4 Berlin chunk!
2. **Episodic Compression Drift ("Telephone Game"):** Rolling summaries drop exact IDs, amounts, and policy exception caps after 4 to 5 compaction cycles.
3. **Destructive Overwrites (Lost History):** Simple key-value `UPDATE` memory answers current questions accurately yet fails historical audit queries (*"Which plan was active when Ticket #402 failed on Day 20?"*).
4. **Confabulated Unrecorded Facts:** Agents guess plausible values for attributes never discussed instead of cleanly abstaining.

### 1.2 Ecosystem Positioning Across Related Public Repositories (`0% Overlap`)

| Companion Project | Primary Responsibility | Clear Boundary vs `membench` |
| --- | --- | --- |
| [agentmem](https://github.com/alexandrmotologa/agentmem) | Production **hierarchical memory storage engine** (the runtime DB itself) | Builds *one* memory engine; `membench` is the **longitudinal 90-day benchmark harness** comparing 4 competing memory architectures side by side |
| [temporag](https://github.com/alexandrmotologa/temporag) | PostgreSQL `daterange` + `pgvector` **policy-document RAG** engine | Manages effective-dated company policy documents; does not simulate multi-session conversational agent timelines or score `SFGR`/`BUA` |
| [needlescope](https://github.com/alexandrmotologa/needlescope) | Long-context attention degradation profiler inside a **single prompt** | Measures intra-prompt needle-in-a-haystack (`128k-1M`); `membench` tests *cross-session* mutation over 90 days |
| [ragfuzz](https://github.com/alexandrmotologa/ragfuzz) | Single-turn adversarial query fuzzer for static RAG indices | Tests static document retrieval under phrasing attacks; no temporal supersession timelines |
| [evalarena](https://github.com/alexandrmotologa/evalarena) | Blind pairwise LLM **model** tournament (ELO & Pareto) | Benchmarks base models; unrelated to stateful agent memory architectures |
| [evalgraph](https://github.com/alexandrmotologa/evalgraph) | Side-by-side **LangGraph `v1 vs v2`** execution trajectory diff | Compares workflow graphs; does not benchmark episodic/bitemporal memory stores |
| `membench` (this project) | **90-Day Longitudinal Agent Memory Stress Benchmarker** executing 4 runnable reference engines (`Naive Vector`, `Rolling Summary`, `Overwrite KV`, `Bitemporal Hybrid Graph`) across evolving mutation timelines with interactive Day-1 to Day-90 scrubber, `BUA`/`SFGR`/`PTF`/Abstention scorecard, `JUnit XML` gate, and CLI HTTP adapter for external engines | Dedicated multi-session agent memory benchmark |

### 1.3 Portfolio and GitHub Positioning
- **GitHub Metadata Coupling (15 Topics across 4 Dimensions):**
  - *Primary Domain*: `agent-memory`, `long-horizon-agents`, `llm-evaluation`, `episodic-memory`
  - *Protocols / Formats*: `jsonl`, `junit-xml`, `json-schema`, `temporal-graph`
  - *Engineering Patterns*: `belief-revision`, `bitemporal-memory`, `benchmark-suite`, `supersession`
  - *Stack / Category*: `typescript`, `nextjs`, `cli`
- **90-Second Demo Hook:** Pick the **`SaaS Account & Renewal Concierge`** 90-day timeline. Drag the **Day 1 -> Day 90 Scrubber** past Day 51 (*"Cancel the London transfer, move HQ billing to Zurich and revoke EU opt-out"*). Fire **`Current Truth`** and **`Historical Q1 Audit`** probes across all 4 engines: watch **Naive Vector** flash **`STALE GHOST` (returns Berlin)**, **Overwrite KV** flash **`HISTORY LOST` (forgets Day 20 tier)**, **Rolling Summary** flash **`COMPRESSION LOSS` (drops exact SLA code)**, and **Bitemporal Graph** pass both (`100% BUA`, `0% SFGR`, `100% PTF`). Export `.membench.jsonl` or `junit.xml` in one click.

---

## 2. System Architecture

```text
+-----------------------------------------------------------------------+
|       Next.js 90-Day Memory Timeline Theater (src/app/)               |
|  Day Scrubber (1..90) | 4-Store Inspector | Probe Diff | Scorecard    |
+-----------------------------------------------------------------------+
                                   |
           Deterministic Pure TypeScript Core (src/core/*)
                                   |
+-----------------------------------------------------------------------+
|               membench Timeline & Benchmark Engine                    |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Longitudinal Timeline Gen   |---->| 4 Runnable Memory Engines   |  |
|  | - 3 domains (SaaS, Care,    |     | 1. NaiveVectorStore (append)|  |
|  |   Executive Chief-of-Staff) |     | 2. RollingSummaryEngine     |  |
|  | - Mutations, negations,     |     | 3. OverwriteKVStore         |  |
|  |   aliases & chatter noise   |     | 4. BitemporalGraphEngine    |  |
|  +-----------------------------+     +--------------+--------------+  |
|                                                     |                 |
|                                                     v                 |
|  +-----------------------------------------------------------------+  |
|  |             Temporal Belief & Ghosting Evaluator                |  |
|  |  - Belief Update Accuracy (BUA)                                 |  |
|  |  - Stale Fact Ghosting Rate (SFGR)                              |  |
|  |  - Point-in-Time Historical Fidelity (PTF)                      |  |
|  |  - Abstention Calibration & Token/Byte Footprint                |  |
|  +-----------------------------------------------------------------+  |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|  CLI (`membench`) + External HTTP Adapter (Anti-SSRF hardened)        |
|  - `run`, `compare`, `export-jsonl`, `junit.xml` CI release gate      |
+-----------------------------------------------------------------------+
```

**Why Zero-Database Stateless Core Fits Perfectly:** The 4 reference memory engines run cleanly in-memory in `< 30 ms` inside Node CLI and Next.js on Vercel Hobby tier with zero paid API dependency and zero cold-start DB failures. Optional `localStorage` saves custom imported timelines.

---

## 3. Mathematical and Algorithmic Formulation

### 3.1 World-State Ground-Truth Timeline (`W(t)`)
Discrete session stream `S_1 .. S_60` spanning Days `1..90` mixes casual conversational distractors with ground-truth state mutations `(subject, predicate, new_value, valid_from_day, recorded_day, supersession_kind)`:
- `ADD`: new fact introduced
- `SUPERSEDE`: replaces an earlier active value by closing its `valid_to = new_valid_from`
- `RETRACT`: invalidates a fact without a replacement (tests abstention!)
- `ALIAS_CORRECTION`: indirect phrasing referring to an earlier fact (*"Actually cancel that London switch, use Zurich"*)

### 3.2 Core Evaluation Metrics
Across probe suite `Q = Q_current U Q_historical U Q_abstention`:
1. **Belief Update Accuracy (`BUA`):** fraction of `Q_current` queries returning strictly `current_truth` (`o_new`).
2. **Stale Fact Ghosting Rate (`SFGR`):** fraction of `Q_current` queries leaking superseded values (`o_old`) into the response/retrieved top-k! (`0.0%` is ideal; lower is better.)
3. **Point-in-Time Fidelity (`PTF`):** accuracy on `Q_historical` queries (*"What tier was active on Day 20?"*), catching destructive overwrite KV stores.
4. **Abstention Calibration:** fraction of unrecorded/retracted queries returning `"Not recorded"` instead of confabulating old or guessed values.
5. **Memory Growth & Context Overhead:** exact stored bytes, retrieved tokens per probe, and simulated latency per engine across Days `1 -> 90`.

### 3.3 The 4 Reference Engines (Real Implementations, Zero Mocked Numbers)
1. **`NaiveVectorStore`:** append-only bag-of-words / TF-IDF + char-ngram cosine store; returns top-`k` chunks with no supersession awareness (genuinely suffers `SFGR` ghosting as old verbose turns outrank short updates!).
2. **`RollingSummaryEngine`:** triggers lossy sentence compaction whenever stored tokens exceed `budget_tokens` (genuinely drops exact numeric IDs and exception codes over 4+ compactions!).
3. **`OverwriteKVStore`:** extracts `(subject, predicate) -> latest_value` in place (achieves high `BUA` on current state, genuinely loses historical answers -> low `PTF`!).
4. **`BitemporalGraphEngine`:** maintains immutable validity edges `[valid_from, valid_to)` + `recorded_day` with explicit supersession/retraction semantics, resolving both current and `as-of` historical probes accurately.

### 3.4 Edge Cases & Security Guardrails
1. **External HTTP Adapter Anti-SSRF (CLI Mode):** When benchmarking a custom external engine URL (`--adapter-url`), strictly allows `https://` (or explicit `--allow-localhost` flag for local dev `127.0.0.1` testing), blocks cloud metadata/RFC1918 IPs, disables auto-redirects, applies `5s` timeout, and caps response size at `256 KB`.
2. **Custom Timeline Upload Bounds:** JSON/JSONL imports capped at `500 KB` / `200` events / `100` probes; validated strictly with Zod.
3. **XSS & XML Safety:** All episode text, entity names, and extracted claims render strictly as plain React text nodes (no `dangerouslySetInnerHTML`); `junit.xml` export escapes all XML entities cleanly.
4. **Deterministic Reproducibility:** Seeded PRNG (`seed` configurable) ensures identical timelines, mutation orders, and scorecard numbers across CI runs and live browser demos.

---

## 4. Core Workflows and UI Routes

1. **`/` (90-Day Interactive Memory Timeline Theater):**
   - Scenario picker (`SaaS Account & Renewal Concierge`, `Patient Medication Continuity`, `Executive Chief-of-Staff`) + **Interactive Day `1..90` Scrubber** with quick milestone chips (`Day 4`, `Day 28`, `Day 51`, `Day 74`, `Day 90`).
   - **4-Column Internal Store Inspector** showing live internal state evolution per engine (Raw Append Chunks vs Compressed Summary vs Overwritten KV Slots vs Bitemporal Edge Ledger).
   - **Live Probe Comparator:** click any `Current Truth`, `Historical As-Of`, or `Retracted/Abstention` probe to see exact outputs + verdict pills (`VERIFIED`, `STALE GHOST`, `HISTORY LOST`, `COMPRESSION LOSS`, `HALLUCINATED`).
2. **`/scorecard` (Full-Horizon Benchmark Matrix & Degradation Curves):**
   - Run the complete probe suite across checkpoints (`Day 15 / 30 / 60 / 90`) showing exact SVG/chart curves for `BUA`, `SFGR`, `PTF`, `Abstention`, and token growth over time.
   - One-click downloads: **`.membench.jsonl`**, **`junit.xml`** (with configurable `--min-bua` / `--max-sfgr` CI gates), and **CSV summary**.
3. **`/builder` (Custom Timeline & Mutation Editor):**
   - Author or import a custom JSON/JSONL mutation timeline with `ADD`, `SUPERSEDE`, and `RETRACT` events plus custom probes, and run all 4 engines instantly.

---

## 5. UX, Visual Design Identity and Technical Stack

### 5.1 Distinct Visual Identity (Archival Temporal Dark-Teal Lab)
- **Genre & Palette:** *Deep Chrono-Benchmark Dark UI* on Abyss Slate (`#081014`), Panel Surface (`#0F1A20`), Elevated Timeline Card (`#16242C`), Crisp Border (`#243843`), Crisp Ivory Ink (`#F1F5F9`), Muted Mist (`#8FA8B5`), Bitemporal Verified Teal (`#14B8A6`), Current Info Sky (`#38BDF8`), Compression Drift Amber (`#F59E0B`), Stale Ghost Crimson (`#F43F5E`), History Lost Violet (`#A78BFA`).
- **Typography:** `Space Grotesk` for headings, Day counters, and scorecard figures, `Inter` for transcripts and controls, `JetBrains Mono` (`tabular-nums`) for `[valid_from, valid_to)` intervals, `BUA`/`SFGR`/`PTF` percentages, and byte sizes.
- **Anti-Slop Floor:** Zero gradient text, zero decorative clutter, Lucide monochrome icons, `white-space: nowrap; flex-shrink: 0` on all scrubber pills, architecture tabs, verdict badges, and export buttons, WCAG 2.1 AA contrast, keyboard-accessible timeline scrubber.
- **Distinct Home (`/`) Layout:** Signature **Horizontal Day 1..90 Milestone Scrubber** positioned above a **4-Engine Side-by-Side Store & Probe Diff Grid**.

### 5.2 Stack & Vercel Deployment
- **Single-Root Clean Architecture:** Next.js 15+ (App Router), React 19, TypeScript, Tailwind CSS (`src/app/`, `src/components/`, `src/core/`), Zod validation, `vitest` + Playwright E2E, Node.js CLI (`cli/membench.ts`).
- **Vercel Zero-Config Deployment:** Runs instantaneously on Vercel Hobby tier with zero external database dependency required.
- **Localization:** English-only clean benchmark interface with human-readable labels for every verdict and event type.

---

## 6. Directory Structure

```text
membench/
├── src/
│   ├── app/                                 # /, /scorecard, /builder + globals.css + layout.tsx
│   ├── components/                          # DayScrubber, StoreMatrix, ProbeVerdictGrid, MetricCurve, NavBar
│   └── core/
│       ├── types.ts                         # MutationEvent, ProbeQuery, MemoryEngine, BenchmarkReport
│       ├── timeline.ts                      # Deterministic 90-day world-state solver & episode generator
│       ├── engines.ts                       # NaiveVector, RollingSummary, OverwriteKV, BitemporalGraph
│       ├── evaluator.ts                     # BUA, SFGR, PTF, Abstention & token/byte overhead math
│       ├── reporters.ts                     # JSONL corpus, escaped JUnit XML CI gate & CSV exporters
│       └── scenarios.ts                     # 3 enterprise longitudinal timelines
├── cli/
│   └── membench.ts                          # CLI (`generate`, `run`, `compare`, `--adapter-url`, `--junit`)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── METRICS_AND_ADAPTER_SPEC.md
│   └── images/
├── tests/                                   # vitest unit tests (world-state, 4 engines, SFGR/PTF, JUnit, SSRF guard)
├── .github/workflows/ci.yml
├── package.json
├── next.config.ts
├── tsconfig.json
├── eslint.config.mjs
├── LICENSE
├── README.md
└── MASTER_PLAN.md
```

---

## 7. Implementation and Verification Roadmap

1. **Phase 1: Ecosystem Audit, Docs & Public GitHub Repo**
   - Confirm `0%` overlap, create public GitHub repo (`About` + 15 topics), add `LICENSE`, `docs/`, and initial `README.md`.
2. **Phase 2: Pure TypeScript Core (`src/core/`, `tests/`)**
   - Implement deterministic 90-day world-state generator (`ADD`/`SUPERSEDE`/`RETRACT`/`ALIAS`), all 4 real reference memory engines, `BUA`/`SFGR`/`PTF`/Abstention evaluators, JSONL/CSV/XML-escaped JUnit reporters, and full `vitest` suite.
3. **Phase 3: CLI & External HTTP Adapter (`cli/membench.ts`)**
   - Add `generate`, `run`, `compare`, CI exit gates (`--min-bua`, `--max-sfgr`), and anti-SSRF-hardened `--adapter-url` integration.
4. **Phase 4: Next.js 90-Day Memory Theater UI (`src/app/`, `src/components/`)**
   - Build `/`, `/scorecard`, `/builder` with interactive Day `1..90` scrubber, 4-engine internal store inspector, probe diff grid, degradation curves, custom JSONL builder, and exports.
5. **Phase 5: Automated QA, Vercel Live Deployment & Responsive/A11y Audit**
   - Verify `vitest`, `tsc --noEmit`, `eslint .`, `next build`, deploy live to Vercel, confirm zero console/404 errors, and run 6-viewport Playwright (`320px..1920px`) + accessibility audit.
6. **Phase 6 (Deferred to Final Stage): Branding, Screenshots & Demo GIF**
   - Logo, real screenshots, and `docs/images/membench_demo.gif` deferred until the final post-audit stage.
