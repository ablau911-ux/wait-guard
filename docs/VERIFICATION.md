# Verification

Tests use synthetic hook events. They never execute the command text being classified. Run from the repository root with Node.js.

## Suites

| Command | What it checks | Observed in this checkout on 2026-12-19 |
| --- | --- | --- |
| `node stations.test.mjs` | Reader and station decisions | **254/254 passed** |
| `node wait-guard.test.mjs` | End-to-end hook decisions, contract, concurrency, and timing | **115/117 passed; exit 1** |

The two current known-answer failures are:

1. `REPL short shell sleep inside a braced loop`: the hook allowed a shape the test expects to deny.
2. `a 100,000-digit sleep argument answers within 3 s`: the hook denied this invalid oversized argument, while the test expects it to pass. The response was fast (about 100 ms in the observed run).

These are unresolved. Do not describe the full suite as passing or the current classifier as complete. The `break/*.break.test.mjs` files are adversarial probes with expected breaks; they are not a clean release gate. Historical replay tools read local transcripts and should only be run with explicit access to those files.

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
