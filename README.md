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
| [Changelog](CHANGELOG.md) | What changed from one installed version (r1 to r23) to the next |

Historical development records remain in `PLAN-round6.md`, `PLAN-round7.md`, `PLAN-codex.md`, `CODEX-BEHAVIOUR.md`, and [the round-5 README](docs/README-round5.md). They record decisions and measurements from earlier revisions; use current code and verification results for current behavior. The detailed Codex behavior file contains local rollout identifiers (session file names, time stamps and token totals); a scan found no secrets, names, paths or command text, and the owner approved publishing it on 2026-12-20 (#46).

## Current verification, 2026-12-20

Observed on main `2e50969`:

- `node stations.test.mjs`: **1348 passed**.
- `node wait-guard.test.mjs`: **248 passed**.
- `node poll-edge-cases.test.mjs`: **88 edge cases passed (400 hook calls)**.
- The adversarial runners all hold with no break: state-and-concurrency 156, script-evasion 174, shell-evasion 197, contract-and-fuzz 522. `node break/replay-history.test.mjs`: 47 passed.
- `node break/stall-suite/wg-stall-suite.mjs wait-guard.mjs`: 161 cases, 160 OK, 0 holes, 0 wrong blocks, 1 skipped.
- Live host checks in Claude Code with the installed copy, real tool calls on the same day: a script file holding a straight 60-second sleep was denied; a product-style script whose watch loop is not reached ran; three calls in one reply with a 9-second shell pause each ran, and a fourth right after was denied at 36 seconds. A second session doing unrelated work started a local server through the guard without a block.
- Codex: a direct synthetic call to the installed adapter copy of this revision returned a `LongPause` denial; the command text was not executed. A live Codex host denial was not repeated on this date.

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

A standalone Node `setTimeout` whose callback ends with a direct `process.exit(...)` call is treated as a watchdog deadline, including inside a script file. It contributes no pause time. Other pauses in that file or callback still count. This deliberately also permits a script that only schedules its exit; the guard does not prove that a watchdog protects real work.

Known limits accepted on 2026-12-20 (numbers are tracker tickets):

- Background agents, whether launched directly or inside a REPL script, are not tracked as running calls for Poll. The guard cannot establish that such a Poll has a result to collect; end the turn to receive agent completion events. The Poll denial describes this tracking limit rather than claiming that no work is running (#173). Tracking arbitrary tasks returned by scripts would add state and completion rules without evidence that Poll is needed for those results.
- A pause of unknown length found inside a script **file** that a command runs (a loop of unknown rounds, a timer of unknown length) is noted and passes. Static reading cannot tell which branch of a real script runs, and real product scripts and server starts were being denied. The same shapes written inline stay blocked, a known long pause inside a file stays blocked, and the after-call clock still reports a long run (#168).
- A known interval of 5 seconds or more inside a script file is still blocked, so a server with such a refresh timer can be denied (#168).
- A tool reached through a computed name inside a script loop can be blocked as a pause loop (#163).
- A network call with a long time cap is not judged (#165).
- Rare wait words (`select.select`, `threading.Event().wait`, `ManualResetEvent.WaitOne`, a date busy loop) pass (#166).
- A shell pause announced by a script call is matched to its shell step by length: an announced step that never runs can excuse one later direct shell step of the same length, and a shell step that starts more than 15 seconds after its script step was checked drops out of the pause sum (#164).

Released under the MIT License. See [LICENSE](LICENSE).
