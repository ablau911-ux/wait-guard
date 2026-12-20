# Installation and operation

Wait-guard is a Node.js ES module with no package installation step. Keep `wait-guard.mjs` beside `src/`. Install a stable copy, register a synchronous hook, and inspect the exact command in the host before enabling it. The hook reads a JSON event from standard input and writes either a denial JSON object or nothing.

## Claude Code

Register `UserPromptSubmit` to reset the session’s pause total at each user message. Register tool hooks to check calls and track their results. Replace the path with the stable installed location:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Poll|REPL|Bash|PowerShell|mcp__serena__.*|mcp__gitea__.*|mcp__context-mode__ctx_execute|mcp__context-mode__ctx_batch|mcp__synapse__shell|mcp__ide__executeCode|mcp__synapse__browser_wait",
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Bash|PowerShell|mcp__serena__.*|mcp__gitea__.*|mcp__context-mode__ctx_execute|mcp__context-mode__ctx_batch|mcp__synapse__shell|mcp__ide__executeCode|mcp__synapse__browser_wait",
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      },
      {
        "matcher": "REPL",
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      },
      {
        "matcher": "Poll",
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      }
    ],
    "PostToolUseFailure": [
      {
        "matcher": "Bash|PowerShell|mcp__serena__.*|mcp__gitea__.*|mcp__context-mode__ctx_execute|mcp__context-mode__ctx_batch|mcp__synapse__shell|mcp__ide__executeCode|mcp__synapse__browser_wait",
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      },
      {
        "matcher": "REPL|Poll",
        "hooks": [
          {
            "type": "command",
            "command": "node /absolute/path/wait-guard.mjs"
          }
        ]
      }
    ]
  }
}
```

The call log pairs REPL, Serena, and Gitea starts and ends by tool-use ID. Poll can collect a running call or a Serena or Gitea result that finished within 3 seconds. Poll needs `PostToolUse` to record delivery of the result. Update all three tool hook matchers together so a call's start and end are both recorded. `WAIT_GUARD_STATE_DIR` selects an isolated state directory; otherwise the system temp directory is used. Do not share one test state directory with a production hook.

## Codex CLI

Enable Codex hooks and register a synchronous `PreToolUse` command in `hooks.json`. The matcher's exact names depend on the tool namespaces exposed by the host. This example matches the names observed in the current installation:

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "^(Bash|mcp__context[-_]mode__ctx_(execute|batch)|mcp__serena__execute_shell_command|mcp__synapse__shell|mcp__ide__executeCode|mcp__node_repl__js)$",
      "hooks": [{
        "type": "command",
        "command": "node \"/absolute/path/wait-guard.mjs\" --codex --powershell",
        "timeout": 5
      }]
    }]
  }
}
```

Use `--powershell` only when Codex's unified shell tool actually runs PowerShell. Matchers only cover named tools. A tool outside the matcher receives no pre-hook. Codex does not send another pre-hook when collecting an existing command with `write_stdin`, so repeated collection is outside this hook's enforcement. Use completion events or the board listener to resume work; do not repeatedly call `write_stdin` to wait for completion. Enforce this as an agent instruction, because this adapter receives no event for those collection calls.

**Observed on Adam's PC, 2026-12-20:** Claude Code registers `UserPromptSubmit` and the tool hooks against one versioned install folder; a new revision goes into a new folder and the previous folder is kept as the rollback. Codex reports `hooks` enabled and `hooks.json` registers an installed copy at the versioned path `2e50969`. A direct synthetic invocation of that copy denied a 45-second foreground pause. Live denials and passes were observed in Claude Code on this date (see [Verification](VERIFICATION.md)); a live Codex host denial was not repeated.

## Safe rollout

1. Run the known-answer and station suites in [Verification](VERIFICATION.md).
2. Invoke the hook directly with a synthetic foreground pause and a short legitimate pause. Check the returned decision, exit code, and timing.
3. Inspect the host's hook registration and confirm the exact command is trusted and enabled.
4. Observe a real host pre-tool event with a harmless synthetic input. Check both a denial and an allowed ordinary command. Do not test by launching an actual 30-second foreground sleep.
5. Keep a rollback path: disable the single wait-guard hook entry. Do not alter the installed Claude hook while validating Codex.

The hook intentionally fails open on malformed input or its own errors. A direct response containing `permissionDecision: "deny"` is evidence of the adapter decision, not evidence that every host tool is covered.
