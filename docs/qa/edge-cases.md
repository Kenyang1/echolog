# SPEC §10 edge-case traceability matrix

Mode B (jest-expo runs in CI: `npm test -- --ci`). **Regenerable from test
titles**: every `it()` carries an `EC<n>` or `EC-` tag (qa gate), so
`grep -rhoE "it\(['\"]EC[0-9-]+" src` re-derives the census. A row is
**covered** only if a named test would FAIL on regression.

Last regenerated: 2026-08-31, branch `feature/privacy-cluster` — **13 suites,
117 tests** (census: EC10 ×38 · EC13 ×12 · EC14 ×4 · EC17 ×3 · EC4/5/6/9/16
×1 each · EC- ×55, plus 2 legacy inline-tagged titles).

| EC | Case | Status | Bound tests |
|---|---|---|---|
| 1 | Mic permission denied | **untested** (implemented; needs recorder-hook harness) | — |
| 2 | Silence / <1s recording | **untested** (implemented: `MIN_RECORDING_MS`; needs harness) | — |
| 3 | 2-min cap / countdown | **untested** (implemented; constants review-verified only) | — |
| 4 | Multiple habits in one utterance | **partial** (payload integrity, not parser multiplicity) | `saveEntry.test.ts` "EC4: keeps every log field intact" |
| 5 | Spoken corrections | **partial** (schema side only; live-model behavior not jest-assertable — title says so) | `schema.test.ts` "EC5 schema-side fixture only…" |
| 6 | Relative dates | **partial** (calendar validity + schema fixture; resolution is prompt-side) | `schema.test.ts` "EC6 schema-side fixture only…", "EC-: rejects malformed and impossible dates" |
| 7 | Non-log content | **covered** | `schema.test.ts` "(EC7)" |
| 8 | STT nonsense | **untested** (flow-level; raw-transcript UI absent — audit B19) | — |
| 9 | Invalid model JSON → degrade | **covered** | `api.test.ts` "EC9: the 502 degrade body…" |
| 10 | Offline / outbox | **covered** (deepest suite: store + drain state machine, 38 tagged tests) | `outboxStore.test.ts`, `useOutbox.test.ts` |
| 11 | Call/background interruption | **implemented, untested** (needs the recorder-hook harness — the standing component-testing decision) | — |
| 12 | Duplicate-log hint chip | **PENDING-IMPL** (no implementation; deferred nowhere in SPEC §11) | — |
| 13 | Midnight boundary / log-for-yesterday | **covered** | `dates.test.ts` EC13 set, `saveEntry.test.ts` EC13 set |
| 14 | Timezone travel / DST | **covered** (TZ-pinned suite w/ canary; Chile midnight transitions; Tokyo/LA literals) | `dates.test.ts` EC14 set, `saveEntry.test.ts` zone case, `compute.test.ts` "EC14: walks across the DST" |
| 15 | Non-English speech | **untested** (prompt-side; no language rule shipped — audit W57) | — |
| 16 | Crisis content | **partial** (schema flag + §9.8 reflection strip pure-tested; banner rendering on both surfaces is component-level) | `schema.test.ts` "(…EC16)", `saveEntry.test.ts` "EC16: zeroes the AI reflection" |
| 17 | Two rapid entries racing | **partial** (module slot + drain re-entrancy; screen guards are component-level) | `pendingEntry.test.ts` EC17 set, `useOutbox.test.ts` re-entrancy |
| 18 | Anonymous reinstall | **untested** (mitigation implemented — nudge + linking; flow-level) | — |

**Tally: 5 covered · 5 partial · 7 untested-implemented · 1 pending-impl.**

## §9 privacy invariants under test (beyond §10)

- Vendor payload is exactly `{transcript, epochMs, timezone}` — `api.test.ts` exact-keys.
- `audioUri` never serialized to the RPC — `saveEntry.test.ts`.
- Kept-take custody: owner-asserted upload, rows-returned stamp-or-remove,
  local delete on every outcome — `audioRetention.test.ts`.
- Cache-orphan invariant: kept takes stash into the sweep's `ob-` namespace,
  via the REAL imported pattern — `audioFiles.test.ts`.
- Export file never outlives the share; deletion sweeps exports and only
  exports — `exportData.test.ts`.
- Account-deletion orchestration: failure aborts BEFORE the local wipe;
  success wipes before sign-out — `profileQueries.test.ts`.
- Orphan sweep never runs off a failed read — `outboxStore.test.ts`.
- Backup residency bounded (14-day age-out, words preserved) — `outboxStore.test.ts`.
- Cross-identity payloads never save; mid-drain switch caught live — `useOutbox.test.ts`.

## Unblock list (in value order, from the qa gate)

1. Recorder-hook harness (needs the `@testing-library/react-native` decision) → EC1/2/3/11.
2. Extract review's post-save custody into a pure function → EC16 banner + retention ordering.
3. Golden-transcript live-model evals (out of jest scope) → EC4/5/6/15 parser side.
