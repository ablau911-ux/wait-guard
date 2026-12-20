# Architecture

Wait-guard is a synchronous pre-tool filter. It reads one hook event from standard input, classifies the proposed tool call, and either emits a denial or emits nothing. It never runs the proposed command. Errors fail open: the process exits successfully without blocking the tool.

## Decision path

```text
hook JSON
  → HookEvent: identify tool, input field, shell or script, background flag
  → Net: cheap scan for waiting signs
  → Belt: parse commands or scripts into facts
  → ordered stations: pass, block, or leave undecided
  → UnknownBin: record an unclassified wait sign and pass
  → hook response: JSON denial only when a station blocks
```

The net avoids loading the full readers for calls with no waiting sign. `src/config.json` defines recognized tool doors, input fields, thresholds, and parser vocabulary. `src/readers/ShellReader.mjs` and `src/readers/ScriptReader.mjs` turn a caught call into facts. `src/Belt.mjs` selects stations according to the fact type and stops at the first station with a decision for each fact.

Station order matters. Shell calls first check background work and quoted mentions, then endless follow commands and pauses. Script calls first check quoted mentions and timeout-as-deadline, then intervals and pauses. Poll calls check whether a REPL, Serena, or Gitea call from the same caller is running, or whether a Serena or Gitea result just finished, before rejecting an empty poll. A call with several facts is blocked if any fact is blocked.

## Current rules

- Foreground pauses of 30 seconds or more are blocked. Sequential pauses add up; parallel pauses are not added as if sequential.
- Pauses also add up across calls: a call that starts within 15 seconds of the end of the previous pause continues the chain, and a new user message starts a fresh count. A shell pause announced by a script call is counted once, not at both steps.
- Script files that a command runs are read in the supported shapes: a known long pause inside the file is blocked.
- A pause inside an unbounded polling loop is blocked. A bounded loop can pass when its maximum total wait is below 30 seconds.
- `setInterval` of 5 seconds or more and endless follow commands are blocked.
- A delay whose duration cannot be determined is blocked in the supported shapes when it is written inline in the command or script. The same shape found inside a script file is noted and passes, because static reading cannot tell which branch of a real script runs.
- Real background jobs, short necessary pauses, deadlines around real work, and text that merely mentions a wait pass.
- Unclassified shapes pass with a note. The guard does not claim to parse every language or every way to construct a command at runtime.

These are classification rules, not a guarantee that a host will invoke the hook. See [Installation](INSTALLATION.md) for host coverage and [Verification](VERIFICATION.md) for current test results.

## Host adapters

The Claude Code path uses `PreToolUse` to decide and `PostToolUse` / `PostToolUseFailure` for script lifetime and timing records. Script starts and ends are paired by the tool-use ID in a caller-specific append-only log under the system temp directory or `WAIT_GUARD_STATE_DIR`. Timing alone never proves that a call was idle.

The Codex path is selected with `--codex`. It accepts a Codex `PreToolUse` event, normalizes supported tool names, and emits a Codex `hookSpecificOutput` denial. `--powershell` selects PowerShell syntax for the unified `Bash` tool. Codex does not send a new pre-hook for `write_stdin`; this adapter cannot block repeated collection calls through that path. The Codex path does not use Claude's script lifetime log or post-tool clock.

## Modules

| Module | Role |
| --- | --- |
| `wait-guard.mjs` | Hook entry point, Codex boundary, fail-open contract |
| `src/HookEvent.mjs` | Event normalization, configured tool doors, caller identity, script records |
| `src/Net.mjs` | Fast whole-word wait-sign scan |
| `src/Belt.mjs` | Reader dispatch, station order, aggregate decision |
| `src/readers/*` | Shell, script, and numeric parsing |
| `src/stations/*` | Individual pass/block decisions |
| `src/UnknownBin.mjs` | Bounded notes for caught but unclassified shapes |
| `src/Clock.mjs` | Claude post-tool timing evidence |
| `src/config.json` | Data-driven thresholds, tool mappings, parser vocabulary |

The source of truth for an individual decision is the station result plus a real host event. Direct invocation only checks the adapter contract; it does not prove the host invoked it.
