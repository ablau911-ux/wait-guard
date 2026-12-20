# Verification

Tests use synthetic hook events. They never execute the command text being classified. Run from the repository root with Node.js.

## Suites

| Command | What it checks | Observed on main `2e50969`, 2026-12-20 |
| --- | --- | --- |
| `node stations.test.mjs` | Reader and station decisions | **1348 passed** |
| `node wait-guard.test.mjs` | End-to-end hook decisions, contract, concurrency, timing, pause sum across calls | **248 passed** |
| `node poll-edge-cases.test.mjs` | Poll delivery edge cases | **88 edge cases passed; 400 hook calls** |
| `node break/state-and-concurrency.break.test.mjs` | Adversarial: state and concurrency | no break, 156 held |
| `node break/script-evasion.break.test.mjs` | Adversarial: script shapes | no break, 174 held |
| `node break/shell-evasion.break.test.mjs` | Adversarial: shell shapes | no break, 197 held |
| `node break/contract-and-fuzz.break.test.mjs` | Adversarial: contract and fuzz | no break, 522 held |
| `node break/replay-history.test.mjs` | Replay tool on synthetic history | 47 passed, 0 failed |
| `node break/stall-suite/wg-stall-suite.mjs wait-guard.mjs` | Catalogue of stall shapes with known answers | 161 cases: 160 OK, 0 holes, 0 wrong blocks, 1 skipped |

Passing these suites does not establish that the classifier covers every command shape. The sequence tests use a fake clock: on 2026-12-20 a fix passed every suite and still failed its live check twice, first because the tests used commands without interpolated values, then because the fake clock did not reproduce how several calls of one reply are checked together and run one after another. Both shapes are now tests. Treat a live check on the installed copy as a separate, required step.

Historical replay tools read local transcripts and should only be run with explicit access to those files. Results of earlier revisions are in [the 2026-12-19 bugfix report](../reports/bugfix-gitea-2026-12-19.md).

## Live checks on the installed copy, 2026-12-20

Real tool calls in Claude Code, not synthetic events. They ran on the copies installed during that day (revisions `49c78fc` to `2e50969`):

| Call | Expected | Observed |
| --- | --- | --- |
| A script file holding a straight `sleep 60` | denied | denied, `LongPause` |
| A product-style script whose watch loop is not reached (prints usage and exits) | runs | ran |
| Three script calls in one reply, each with a 9-second shell pause | run (27 s) | all ran |
| A fourth such call right after | denied (36 s) | denied, `LongPause`, "36 s across 4 calls" |
| `python -c` with a 60-second sleep through an alias | denied | denied |

## Direct Codex contract check

The following input is data. The hook must classify it; it must not run the pause:

```powershell
$event = '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"Start-Sleep -Seconds 45"}}'
$event | node ./wait-guard.mjs --codex --powershell
```

On 2026-12-20 the installed `2e50969` copy returned a `hookSpecificOutput` with `permissionDecision: "deny"` and station `LongPause`. Exit code was zero. This verifies the adapter's direct protocol response only. Host registration and live enforcement require separate checks.

Use a fresh `WAIT_GUARD_STATE_DIR` for tests of Claude script tracking. Keep test input synthetic and keep the test state away from the installed hook's state.

## Evidence levels

- **Unit or known-answer tests:** demonstrate parser/station behavior for specific inputs.
- **Direct hook invocation:** demonstrates event parsing and response shape.
- **Host integration:** requires observing the host invoke the registered hook and honor its denial.
- **Real behavior:** requires observing that an agent stops repeated active waiting while ordinary work still runs.

Do not infer a later level from an earlier one. Record the exact host version, registration, input, output, and outcome when validating a new installation.
