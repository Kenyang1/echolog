# SPEC §10 edge-case traceability matrix

Mode B (jest-expo runs in CI: `npm test -- --ci`). Regenerated from test
titles whenever coverage changes — a row is **covered** only if a named test
would FAIL on regression. Manual repros for uncovered rows live in
`docs/audits/2026-08-23.md` (§10 coverage table).

Last regenerated: 2026-08-24, branch `feature/privacy-cluster` (11 suites).

| EC | Case | Status | Bound tests |
|---|---|---|---|
| 1 | Mic permission denied | **untested** (implemented: `useRecorder.ts` permission flow + type fallback; needs recorder-hook harness) | — |
| 2 | Silence / <1s recording | **untested** (implemented: `MIN_RECORDING_MS`; needs recorder-hook harness) | — |
| 3 | 2-min cap / countdown | **untested** (implemented; constants verified by review only) | — |
| 4 | Multiple habits in one utterance | **partial** (payload integrity, not parser multiplicity) | `saveEntry.test.ts` "keeps every log field intact" |
| 5 | Spoken corrections | **partial** (schema side of the golden fixture; live-model behavior unassertable in jest) | `schema.test.ts` "(EC5 contract fixture)" |
| 6 | Relative dates | **partial** (calendar validity + schema fixture; resolution is prompt-side) | `schema.test.ts` "(EC6 contract fixture)", "rejects malformed and impossible dates" |
| 7 | Non-log content | **covered** | `schema.test.ts` "(EC7)" |
| 8 | STT nonsense | **untested** (flow-level; raw-transcript UI still absent — audit B19) | — |
| 9 | Invalid model JSON → degrade | **covered** | `api.test.ts` "EC9: the 502 degrade body…" |
| 10 | Offline / outbox | **covered** (deepest suite: store + drain state machine) | `outboxStore.test.ts` (move/rollback/caps/age-out/sweep), `useOutbox.test.ts` (B9 retryable, backoff, three-strikes, W24 no-strike, stale-snapshot, re-entrancy, identity, kept-audio custody) |
| 11 | Call/background interruption | **implemented, untested** (needs recorder-hook harness — the standing component-testing decision) | — |
| 12 | Duplicate-log hint chip | **PENDING-IMPL** (no implementation; deferred nowhere in SPEC §11) | — |
| 13 | Midnight boundary / log-for-yesterday | **covered** | `dates.test.ts` (isLateNight boundaries + zones), `saveEntry.test.ts` (shift + selective rewrite, 23:58 capture) |
| 14 | Timezone travel / DST | **covered** (TZ-pinned suite w/ canary; Chile midnight transitions; Tokyo/LA literals) | `dates.test.ts`, `saveEntry.test.ts` zone cases, `compute.test.ts` DST streak |
| 15 | Non-English speech | **untested** (prompt-side; no language rule shipped — audit W57) | — |
| 16 | Crisis content | **partial** (schema flag + §9.8 reflection strip; banner rendering is component-level) | `schema.test.ts` "(EC16)", `saveEntry.test.ts` "zeroes the AI reflection" |
| 17 | Two rapid entries racing | **partial** (module slot + drain re-entrancy; screen guards are component-level) | `pendingEntry.test.ts`, `useOutbox.test.ts` "re-entrancy" |
| 18 | Anonymous reinstall | **untested** (mitigation implemented — nudge + linking; flow-level) | — |

**Tally: 6 covered · 5 partial · 6 untested-implemented · 1 pending-impl.**

## §9 privacy invariants under test (beyond §10)

- Vendor payload is exactly `{transcript, epochMs, timezone}` — `api.test.ts` exact-keys.
- `audioUri` never serialized to the RPC — `saveEntry.test.ts`.
- Kept-take custody: owner-asserted upload, stamp-or-remove, local delete on
  every outcome — `audioRetention.test.ts`.
- Export file never outlives the share; deletion sweeps exports and only
  exports — `exportData.test.ts`.
- Orphan sweep never runs off a failed read — `outboxStore.test.ts`.
- Backup residency bounded (14-day age-out, words preserved) — `outboxStore.test.ts`.
- Cross-identity payloads never save; mid-drain switch caught live — `useOutbox.test.ts`.

## Unblock list (in value order, from the qa gate)

1. Recorder-hook harness (needs `@testing-library/react-native` decision) → EC1/2/3/11.
2. Extract review's post-save custody into a pure function → EC16 banner + retention ordering.
3. Golden-transcript live-model evals (out of jest scope) → EC4/5/6/15 parser side.
