# Verification

Tests use synthetic hook events. They never execute the command text being classified. Run from the repository root with Node.js.

## Suites

| Command | What it checks | Observed in this checkout on 2026-12-19 |
| --- | --- | --- |
| `node stations.test.mjs` | Reader and station decisions | **291/291 passed** |
| `node wait-guard.test.mjs` | End-to-end hook decisions, contract, concurrency, and timing | **130/130 passed** |
| `node poll-edge-cases.test.mjs` | Poll delivery edge cases | **28 cases passed; 98 hook calls** |

Inclusive counted loops now use floor(distance / step) + 1. Regression tests cover ascending and descending fractional bounds and fractional increments. Before the fix, two of those cases incorrectly blocked 20 seconds of pauses.

Two older end-to-end expectations were stale: nine 2-second pauses are below the 30-second limit, while an invalid decimal GNU sleep suffix fails immediately. Issue #3 restored the original allow assertion and fixed classification; truly unknown durations remain denied by PauseOfUnknownLength. Passing these suites does not establish that the classifier covers every command shape. The `break/*.break.test.mjs` files are adversarial probes with expected breaks; they are not a clean release gate. Historical replay tools read local transcripts and should only be run with explicit access to those files.

The latest complete adversarial runs remain red: contract-and-fuzz has two stale expectations (512 holds); script-evasion has four (166 holds). The targeted cumulative-wait cases pass. Required Serena source access stalled before remaining assertions could be inspected. See [the per-issue bugfix report](../reports/bugfix-gitea-2026-12-19.md).

## Direct Codex contract check

The following input is data. The hook must classify it; it must not run the pause:

```powershell
$event = '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"Start-Sleep -Seconds 45"}}'
$event | node ./wait-guard.mjs --codex --powershell
```

The observed source and installed `2f3c240` copy both returned a `hookSpecificOutput` with `permissionDecision: "deny"` and station `LongPause`. Exit code was zero. This verifies the adapter's direct protocol response only. Host registration and live enforcement require separate checks.

Use a fresh `WAIT_GUARD_STATE_DIR` for tests of Claude script tracking. Keep test input synthetic and keep the test state away from the installed hook's state.

## Evidence levels

- **Unit or known-answer tests:** demonstrate parser/station behavior for specific inputs.
- **Direct hook invocation:** demonstrates event parsing and response shape.
- **Host integration:** requires observing the host invoke the registered hook and honor its denial.
- **Real behavior:** requires observing that an agent stops repeated active waiting while ordinary work still runs.

Do not infer a later level from an earlier one. Record the exact host version, registration, input, output, and outcome when validating a new installation.
