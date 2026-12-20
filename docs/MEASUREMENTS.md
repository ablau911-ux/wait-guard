# Measurements and history

These figures came from different versions and data sets. They describe observations, not a current false-positive or productivity rate.

## Earlier guard replay

The round-5 report dated 2026-12-18 replayed 46,480 real local calls. It reported 85 distinct denials, roughly eight judged wrong. Four attack areas produced both missed waits and wrong blocks. Those figures motivated the net-and-station design in round 6; they are **not** a validation result for the current checkout.

The round-6 and round-7 plans are historical design records in the working repository. Current behavior must be checked against `src/` and the test suites. A plan decision does not prove that a host hook is installed or that a specific input is handled.

## Codex usage audit

A local 14-day audit ending 2026-12-18 counted 11,055 command records and 12 commands meeting a deliberately narrow waiting rule (0.109%). It also counted repeated empty tool returns, but those records cannot by themselves establish that each return was unnecessary. The detailed local audit includes rollout identifiers and is not part of this published repository.

## Checkout of 2026-12-19 (historical)

Current results are in [Verification](VERIFICATION.md); the figures below describe the revision of that date.

- `stations.test.mjs`: 254/254 passed.
- `wait-guard.test.mjs`: 115/117 passed. One missed loop wait and one wrong block of an oversized invalid sleep argument remain.
- Source and installed Codex adapter copies returned a synthetic `LongPause` denial when invoked directly.
- Codex hooks were registered and the feature was enabled on Adam's PC. A live host denial was not measured in this review.

See [Verification](VERIFICATION.md) for exact commands and failure names. Do not use the historical numbers to claim that this revision prevents a measured share of idle turns.
