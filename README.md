# Wait-guard

A synchronous hook that stops coding agents from spending paid turns on **active waiting**: long foreground sleeps, polling loops, and endless follow commands. It classifies a proposed tool call before execution; it never runs that call. Ordinary work, short pauses, and real background jobs should pass. The hook exits successfully and fails open on its own errors.

The current checkout contains the round-7 classifier and a Codex adapter. It supports Claude Code hook events and Codex `PreToolUse` events. Host coverage depends on the registered matcher and the host's hook implementation.

## Start here

| Document | Contents |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Decision path, modules, station order, state |
| [Installation](docs/INSTALLATION.md) | Claude Code and Codex hook registration, rollout, rollback |
| [Verification](docs/VERIFICATION.md) | Commands, observed test results, direct contract check |
| [Measurements](docs/MEASUREMENTS.md) | Historical replay and usage evidence with limits |

Historical development records remain in `PLAN-round6.md`, `PLAN-round7.md`, `PLAN-codex.md`, `CODEX-BEHAVIOUR.md`, and [the round-5 README](docs/README-round5.md). They record decisions and measurements from earlier revisions; use current code and verification results for current behavior. The detailed Codex behavior file contains local rollout identifiers (session file names, time stamps and token totals); a scan found no secrets, names, paths or command text, and the owner approved publishing it on 2026-12-20 (#46).

## Current verification, 2026-12-19

- `node stations.test.mjs`: **291/291 passed**, including fractional-bound loop regressions.
- `node wait-guard.test.mjs`: **130/130 passed**. Corrected stale expectations: nine 2-second pauses total 18 seconds and pass; an invalid decimal sleep suffix fails immediately and passes; unknown durations remain denied.
- `node poll-edge-cases.test.mjs`: **28 cases passed (98 hook calls)**.
- The full adversarial runners remain red: two stale expectations in contract-and-fuzz and four in script-evasion. See [the bugfix report](reports/bugfix-gitea-2026-12-19.md) for per-issue outcomes and blockers.
- Direct synthetic calls to both the source and installed Codex adapter returned a `LongPause` denial for a 45-second foreground pause. The command text was not executed.
- Codex hooks were registered and enabled locally. The work board records a fresh-session live denial on 2026-12-19 at 04:54 UTC; this bugfix session has not independently repeated that host check.

See [Verification](docs/VERIFICATION.md) before relying on the guard. Do not treat passing tests, a configured hook, or a direct adapter response as proof of live enforcement.

## Quick direct check

Run from this directory with Node.js. The JSON is synthetic input; `Start-Sleep` is **not** executed:

```powershell
$event = '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"Start-Sleep -Seconds 45"}}'
$event | node ./wait-guard.mjs --codex --powershell
```

Expected response: JSON with `hookSpecificOutput.permissionDecision` set to `deny` and station `LongPause`. The process exits with code zero. A pass writes nothing.

## Boundaries

The default foreground pause threshold is 30 seconds. The interval threshold is 5 seconds. The hook does not parse every language or dynamically generated command. Unsupported shapes can pass. Codex does not issue a new pre-hook for `write_stdin` result collection, so repeated collection is outside this adapter's reach. The hook should guide agents toward completion events or a board listener; it does not replace application-level job orchestration.

Released under the MIT License. See [LICENSE](LICENSE).
