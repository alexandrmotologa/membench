# membench

`membench` is a deterministic 90-day longitudinal benchmark harness for AI agent memory architectures. It executes four real, in-memory reference engines side by side across evolving mutation timelines (`ADD`, `SUPERSEDE`, `RETRACT`, `ALIAS_CORRECTION`) and scores them on:

- **Belief Update Accuracy (`BUA`)**: fraction of current-truth probes that return the latest active value.
- **Stale Fact Ghosting Rate (`SFGR`)**: fraction of current-truth probes that leak superseded values into retrieved context or answers (`0.0%` is ideal).
- **Point-in-Time Fidelity (`PTF`)**: accuracy on historical `as-of` audit probes across past days.
- **Abstention Calibration**: fraction of unrecorded or retracted probes that cleanly abstain (`Not recorded`) instead of confabulating old or guessed values.
- **Memory Growth & Context Overhead**: exact stored bytes, retrieved tokens per probe, and measured latency from Day 1 to Day 90.

## Four Runnable Memory Engines

1. **`NaiveVectorStore`**: append-only TF-IDF and character n-gram cosine retrieval store with no supersession awareness. Older verbose turns frequently outrank terse updates, producing real `SFGR` ghosting.
2. **`RollingSummaryEngine`**: compacts stored episode sentences whenever token footprint exceeds `budgetTokens`. Repeated compaction cycles drop exact IDs, contract codes, and exception caps.
3. **`OverwriteKVStore`**: maintains `(subject, predicate) -> latestValue` slots in place. Current-state recall stays high while historical audit queries lose prior values.
4. **`BitemporalGraphEngine`**: maintains immutable validity intervals `[validFrom, validTo)` alongside `recordedDay` with explicit supersession, retraction, and alias-resolution edges.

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

Open `http://localhost:3000`:

- `/` : 90-day interactive timeline scrubber, 4-column internal store inspector, and live probe verdict comparator.
- `/scorecard` : checkpoint degradation curves (`Day 15`, `30`, `60`, `90`), comparison matrix, and `.membench.jsonl`, CSV, and `junit.xml` exports.
- `/builder` : Zod-validated custom timeline and probe editor (JSON/JSONL import capped at 500 KB, 200 events, 100 probes) with instant 4-engine execution.

## CLI Usage

```bash
# Run all 4 reference engines on a built-in scenario
npm run cli -- run --scenario saas-account

# Compare engines with CI release gates and export JUnit XML
npm run cli -- compare --scenario saas-account --min-bua 0.90 --max-sfgr 0.05 --junit reports/membench-junit.xml

# Export deterministic timeline corpus as JSONL
npm run cli -- generate --scenario executive-cos --seed 42 --out data/executive.membench.jsonl

# Benchmark an external HTTP memory adapter (HTTPS required; pass --allow-localhost for 127.0.0.1 testing)
npm run cli -- run --scenario saas-account --adapter-url https://memory.example.com/v1/membench
```

## Security & Architecture Notes

- **Stateless zero-database core**: all four engines run deterministically in memory with zero external API keys required.
- **Anti-SSRF adapter guard**: `--adapter-url` enforces `https://` by default (explicit `--allow-localhost` required for loopback dev), resolves DNS and blocks RFC1918/link-local/cloud-metadata IP ranges, disables automatic redirects, applies a 5-second timeout, and caps responses at 256 KB.
- **XSS and XML safety**: UI renders all episode text and extracted values as plain React text nodes. `junit.xml` escapes all XML entities cleanly.
- **Validation bounds**: custom JSON/JSONL imports validate through Zod and reject payloads above 500 KB, 200 events, or 100 probes.

## Documentation

- [Documentation Index](docs/INDEX.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Metrics and Adapter Specification](docs/METRICS_AND_ADAPTER_SPEC.md)

## License

MIT. See [LICENSE](LICENSE).
