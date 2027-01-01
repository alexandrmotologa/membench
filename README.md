<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="membench Archival Owl Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">membench</h1>

<p align="center">
  <a href="https://github.com/alexandrmotologa/membench/actions/workflows/ci.yml"><img src="https://github.com/alexandrmotologa/membench/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://membench-bay.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-membench--bay.vercel.app-14B8A6?style=flat" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Next.js-15-081014?style=flat&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/License-MIT-0F1A20?style=flat" alt="MIT License" />
</p>

<p align="center">
  Deterministic 90-day longitudinal benchmark harness comparing four real AI agent memory architectures on Belief Update Accuracy (<code>BUA</code>), Stale Fact Ghosting Rate (<code>SFGR</code>), Point-in-Time Fidelity (<code>PTF</code>), and abstention calibration.
</p>

<p align="center">
  <img src="docs/images/membench_demo.gif" alt="membench interactive 90-day scrubber and scorecard walkthrough" width="900" />
</p>

## Live Demo

- Web workbench: [https://membench-bay.vercel.app](https://membench-bay.vercel.app)
- `/` : interactive Day 1 to Day 90 timeline scrubber, 4-column internal store inspector, and live probe verdict comparator.
- `/scorecard` : checkpoint degradation curves (`Day 15`, `30`, `60`, `90`), Day 90 engine matrix, CI gates, and `.membench.jsonl`, CSV, and `junit.xml` exports.
- `/builder` : Zod-validated custom timeline and probe editor (JSON/JSONL import capped at 500 KB, 200 events, 100 probes) with instant 4-engine execution.

## Screenshots

| 90-Day Timeline Theater | Benchmark Scorecard & Degradation Curves |
| :---: | :---: |
| <img src="docs/images/membench_theater.png" alt="membench 90-day timeline theater" width="440" /> | <img src="docs/images/membench_scorecard.png" alt="membench scorecard and SVG degradation curves" width="440" /> |

| Custom Timeline Builder | Mobile Viewport (`375x812`) |
| :---: | :---: |
| <img src="docs/images/membench_builder.png" alt="membench custom timeline builder" width="440" /> | <img src="docs/images/membench_mobile.png" alt="membench mobile view" width="240" /> |

## Metrics

- **Belief Update Accuracy (`BUA`)**: fraction of current-truth probes that return the latest active value.
- **Stale Fact Ghosting Rate (`SFGR`)**: fraction of current-truth probes that leak superseded values into retrieved context or answers (`0.0%` is ideal).
- **Point-in-Time Fidelity (`PTF`)**: accuracy on historical `as-of` audit probes across past days.
- **Abstention Calibration**: fraction of unrecorded or retracted probes that cleanly abstain (`Not recorded`) instead of confabulating old or guessed values.
- **Memory Growth & Context Overhead**: exact UTF-8 stored bytes, retrieved tokens per probe, and measured latency from Day 1 to Day 90.

## Four Runnable Memory Engines

1. **`NaiveVectorStore`**: append-only TF-IDF and character n-gram cosine retrieval store with no supersession awareness. Older verbose turns frequently outrank terse updates, producing real `SFGR` ghosting.
2. **`RollingSummaryEngine`**: compacts stored episode sentences whenever token footprint exceeds `budgetTokens`. Repeated compaction cycles drop exact IDs, contract codes, and exception caps.
3. **`OverwriteKVStore`**: maintains `(subject, predicate) -> latestValue` slots in place. Current-state recall stays high while historical audit queries lose prior values.
4. **`BitemporalGraphEngine`**: maintains immutable validity intervals `[validFrom, validTo)` alongside `recordedDay` with explicit supersession, retraction, retroactive interval reconciliation, and alias-resolution edges.

### Sample CLI Output (`saas-account`, Day 90, `seed=42`)

```text
Engine                          BUA     SFGR      PTF   Abstain     Bytes    Tokens
-----------------------------------------------------------------------------------
Naive Vector RAG              20.0%    80.0%    33.3%      0.0%      3299      87.7
Rolling Summary               20.0%     0.0%     0.0%    100.0%       562      22.4
Overwrite KV Store            80.0%    20.0%    33.3%    100.0%      1288       6.6
Bitemporal Hybrid Graph      100.0%     0.0%   100.0%    100.0%      1722       8.1
```

## Ecosystem Positioning

| Companion Project | Primary Responsibility | Boundary vs `membench` |
| --- | --- | --- |
| [agentmem](https://github.com/alexandrmotologa/agentmem) | Hierarchical memory storage engine runtime | Implements a single memory engine; `membench` benchmarks four competing architectures side by side over 90 days |
| [temporag](https://github.com/alexandrmotologa/temporag) | PostgreSQL `daterange` + `pgvector` policy RAG | Effective-dated policy documents; does not simulate conversational mutation timelines or score `SFGR`/`BUA` |
| [needlescope](https://github.com/alexandrmotologa/needlescope) | Single-prompt long-context attention profiler | Measures intra-prompt recall; `membench` measures cross-session mutation over 90 days |
| [ragfuzz](https://github.com/alexandrmotologa/ragfuzz) | Adversarial query fuzzer for static RAG indices | Phrasing attacks on static corpora without temporal supersession |
| [evalarena](https://github.com/alexandrmotologa/evalarena) | Blind pairwise LLM model tournament | Compares base models rather than stateful agent memory stores |
| [evalgraph](https://github.com/alexandrmotologa/evalgraph) | LangGraph execution trajectory diff | Compares workflow graphs rather than longitudinal memory engines |

## Quick Start

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
npm run dev
```

Open `http://localhost:3000`.

## CLI Usage

```bash
# Run all 4 reference engines on a built-in scenario
npm run cli -- run --scenario saas-account

# Compare engines with CI release gates and export JUnit XML
npm run cli -- compare --scenario saas-account --min-bua 0.90 --max-sfgr 0.05 --junit reports/membench-junit.xml

# Export deterministic timeline corpus as JSONL (supports --seed 0)
npm run cli -- generate --scenario executive-cos --seed 42 --out data/executive.membench.jsonl

# Benchmark an external HTTP memory adapter (HTTPS required; pass --allow-localhost for 127.0.0.1 testing)
npm run cli -- run --scenario saas-account --adapter-url https://memory.example.com/v1/membench
```

## Security & Architecture Notes

- **Stateless zero-database core**: all four engines run deterministically in memory with zero external API keys required.
- **Anti-SSRF adapter guard**: `--adapter-url` enforces `https://` by default (explicit `--allow-localhost` required for loopback dev), resolves DNS and blocks RFC1918, loopback, link-local, NAT64, transition IPv6, and cloud-metadata IP ranges, pins the resolved IP on the socket (`node:http`/`node:https` custom `lookup`) to close DNS rebinding windows, disables redirects, applies a 5-second timeout, and caps responses at 256 KB.
- **External adapter isolation**: external runs emit a dedicated `external-adapter` `engineId` so CI JUnit XML suites never collide with the built-in `bitemporal-graph` engine.
- **XSS, CSV, and XML safety**: UI renders all episode text and extracted values as plain React text nodes. `junit.xml` escapes XML entities, and CSV exports neutralize leading spreadsheet formula characters.
- **Validation bounds**: custom JSON/JSONL imports validate through Zod and reject payloads above 500 KB, 200 events, or 100 probes.

## Documentation

- [Documentation Index](docs/INDEX.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Metrics and Adapter Specification](docs/METRICS_AND_ADAPTER_SPEC.md)

## License

MIT. See [LICENSE](LICENSE).
