# Codex adapter plan

Plan only. No adapter, hook registration, or settings change is authorized by this document.

## Decision

Use a synchronous `PreToolUse` command hook. The [Codex hooks guide](https://learn.chatgpt.com/docs/hooks) documents the inline TOML keys `[[hooks.PreToolUse]]` and `[[hooks.PreToolUse.hooks]]`. The equivalent JSON path is `hooks.PreToolUse[].hooks[]` in `hooks.json`. The feature switch is `features.hooks`. Review and trust the exact command before use. Keep the installed Claude guard unchanged.

**Measured on CLI 0.179.0.** The following two invocations returned exit code 0. The override lasted one invocation.

```powershell
rtk proxy codex --disable hooks features list | Select-String '^hooks\s'
# hooks    stable    false
rtk proxy codex features list | Select-String '^hooks\s'
# hooks    stable    true
```

**Measured on round 7, commit `9bca7af`.** This direct invocation returned `hookSpecificOutput.permissionDecision = deny` from `LongPause`. The command inside the JSON stayed data.

```powershell
'{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"sleep 45"}}' | rtk proxy node wait-guard.mjs
```

**Unverified.** A trusted Codex hook has yet to deny a real invocation here. Neither measurement proves enforcement. The [versioned hook schema](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/hooks/src/schema.rs) and [decision handler](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/hooks/src/events/pre_tool_use.rs) specify the protocol.

## Build after approval

1. Start with the round 7 readers. Feed one stdin JSON object into `HookEvent`, then reuse `Net`, `Belt`, and the existing stations. Keep parsing and threshold logic in their current modules. Keep Codex-specific mapping at the boundary.
2. Match `^Bash$` for shell commands, including unified exec. Read `tool_input.command`. Use the actual shell evidence before selecting PowerShell semantics. A Windows host alone does not establish the shell. For supported `mcp__<server>__<tool>` calls pass their argument objects to existing door definitions. Check exact observed names before aliasing them. Never infer background execution from a short yield.
3. Read `hook_event_name`, `tool_name`, `tool_input`, `session_id`, `turn_id`, `tool_use_id`, `cwd`, `model`, `permission_mode`, and `transcript_path` as event fields. Never open the transcript. Use IDs for correlation. On a block return exit 0 and `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Use a completion event."}}`. Keep pass output empty. Record only decision, station, timing and opaque IDs. Do not persist command bodies.
4. Before enforcement, check round 7 issues [#1](https://github.com/ablau911-ux/wait-guard/issues/1) and [#2](https://github.com/ablau911-ux/wait-guard/issues/2). Preserve pending results until collection when the host supplies delivery evidence. Respect a counted loop's upper bound with an extra early exit. Resolve missed Python loops and Node timers in shared readers. Keep the clock advisory until end events and durations have been measured.
5. Begin in observation mode. Compare real decisions with the known answers below. Enable denial only for verified inputs after owner approval. Roll back by disabling that registration.

## Coverage and checks for Claude

| Input or situation | Required outcome |
|---|---|
| Foreground sleep of 45 seconds | Deny before execution. |
| One necessary 1-second pause | Pass. |
| Two 15-second pauses in one command | Deny at the 30-second boundary. |
| Verified background job with a completion signal | Pass. |
| Unbounded loop that checks a process and sleeps | Deny. |
| At most 16 pauses of 500 ms with an earlier exit | Pass. The upper bound is 8 seconds. |
| First collection of a finished, undelivered result | Pass where the host exposes collection. |
| An ordinary long build or a timeout used only as a deadline | Pass. |
| A quoted example or an uncalled function | Pass. |
| A real MCP Python polling loop and a Node timer that keeps the process alive for 60 seconds | Deny. |
| Unsupported input, missing duration or malformed event | Preserve the existing fail-open policy. Record the coverage gap without the payload. |

**Documented boundary.** [Tool coverage](https://learn.chatgpt.com/docs/hooks#tool-coverage) excludes a new pre-hook on `write_stdin`. A shell hook cannot prevent those repeated checks. Verify separately whether the host exposes cell and agent waits. Use completion notifications and a manager rule for uncovered calls. A [background hook](https://learn.chatgpt.com/docs/hooks) cannot start a turn after it ends. The board listener belongs in a live turn when an answer is the only remaining dependency.
