# Metrics and Adapter Specification

## Mutation Event Types

Each event in a longitudinal timeline carries `(id, day, recordedDay, sessionId, subject, predicate, value, kind, aliasOfEventId?, text, tags)`.

- `ADD`: introduces a new fact with validity interval `[day, null)`.
- `SUPERSEDE`: closes the active interval of `(subject, predicate)` by setting `validTo = day`, then opens a new interval `[day, null)` with the updated value.
- `RETRACT`: closes the active interval of `(subject, predicate)` without creating a replacement. Current probes expect abstention (`Not recorded`).
- `ALIAS_CORRECTION`: references an earlier event indirectly (via `aliasOfEventId`) and replaces its value. Engines without alias resolution fail to close the old slot or update the canonical entity key.

## Evaluation Metrics

Given ground-truth world state `W(d)` at evaluation day `d`:

- **Belief Update Accuracy (`BUA`)**: `correct_current / total_current`. A current-truth probe passes only if the engine returns the exact active value and does not report abstention.
- **Stale Fact Ghosting Rate (`SFGR`)**: `ghosted_current / total_current`. A current-truth probe ghosts if any superseded value for `(subject, predicate)` appears in the returned answer or top-k retrieved context chunks.
- **Point-in-Time Fidelity (`PTF`)**: `correct_historical / total_historical`. Queries specify `targetDay <= d` and check whether the engine recovers the value valid on `targetDay` (or abstains if none existed).
- **Abstention Calibration**: `correct_abstentions / total_abstention`. Probes target unrecorded attributes or retracted facts; passing requires returning `Not recorded` without leaking retracted or fabricated values.
- **Memory Overhead**: exact UTF-8 byte size of the serialized internal store (`storedBytes`), estimated tokens per retrieved context (`avgRetrievedTokens`), and measured probe latency in milliseconds (`avgLatencyMs`).

## Probe Verdict Classification

- `VERIFIED`: exact match for current, historical, or abstention expectation with zero stale leak.
- `STALE_GHOST`: superseded or retracted value leaked into the answer or retrieved context.
- `HISTORY_LOST`: engine failed a historical `as-of` probe because prior values were overwritten or compacted away.
- `COMPRESSION_LOSS`: engine retained a fuzzy match or partial fragment after compaction, losing an exact identifier, code, or numeric value.
- `HALLUCINATED`: engine returned a non-abstention value for an unrecorded or retracted fact.

## External HTTP Adapter Contract (`--adapter-url`)

The CLI invokes three stateless JSON `POST` actions against `--adapter-url`:

1. **Reset**: `{ "action": "reset", "scenarioId": "..." }` -> `{ "ok": true }`
2. **Ingest**: `{ "action": "ingest", "event": { "id": "...", "day": 14, "recordedDay": 14, "text": "...", "subject": "...", "predicate": "..." } }` -> `{ "ok": true, "storedBytes": 1240 }`
3. **Query**: `{ "action": "query", "probe": { "id": "...", "kind": "current|historical|abstention", "question": "...", "asOfDay": 90, "targetDay": 20 } }` -> `{ "answer": "...", "abstained": false, "retrievedChunks": ["..."], "tokensUsed": 84 }`

### Anti-SSRF Guardrails

- Only `https:` URLs are allowed by default. `http://127.0.0.1` or `http://localhost` requires explicit `--allow-localhost`.
- DNS resolution rejects IPv4/IPv6 loopback (unless `--allow-localhost`), RFC1918 private blocks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local and cloud metadata (`169.254.0.0/16`, `fe80::/10`), multicast, unique-local IPv6 (`fc00::/7`), NAT64 (`64:ff9b::/96`), deprecated IPv4-compatible IPv6 (`::a.b.c.d`), and non-dotted-quad `::ffff:` forms.
- The validated resolved IP is pinned via a custom `lookup` callback on `node:http`/`node:https` (preserving TLS `servername` SNI) to eliminate DNS rebinding TOCTOU windows.
- External adapter runs report under the isolated `external-adapter` `engineId` so CI JUnit XML suites never collide with `bitemporal-graph`.
- Redirects are disabled (`3xx` responses rejected).
- Request timeout is fixed at 5000 ms and response body size is capped at 262144 bytes (256 KB).
