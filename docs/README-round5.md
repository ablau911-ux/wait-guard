# Historical README (round 5)

This archived README describes the 2026-12-18 round-5 state. Its installation status and test counts are historical. See the root README for the current checkout.

# wait-guard

A Claude Code hook that stops an agent from spending paid turns on waiting.

An agent that sleeps, polls a file in a loop, or calls `Poll` again and again while nothing runs pays for every empty turn. The hook reads each tool call before it runs and denies the ones that only wait. The agent is told to start the work in the background and end its turn; the result wakes it.

## What it denies

- A foreground sleep of 30 seconds or more (shell or script).
- Any sleep inside a loop (polling).
- A sleep whose length cannot be read from the call.
- `setInterval` of 5 seconds or more.
- Follow commands that never end, such as `tail -f`.
- `Poll` when no script of the same caller is running (allowed while one runs, and for 3 seconds after one starts).

It allows real work, short pauses, background commands, and text that only mentions waiting. It always exits 0, answers in valid JSON, fails open on its own errors, and never deletes a file.

## Files

| File | What it is |
|---|---|
| `wait-guard.mjs` | The hook (round 5). |
| `wait-guard.test.mjs` | 117 known-answer cases. Run: `node wait-guard.test.mjs`. |
| `break/harness.mjs` | Runs the hook with a private temp state folder. |
| `break/*.break.test.mjs` | Attack tests. Each BREAK line is an input where the hook gives the wrong answer today. |
| `break/replay-history.mjs` | Sends every real call from the last 48 hours of local transcripts through the hook and lists the denials. Reads only. |
| `break/clock-stage.mjs` | Measures how long real calls took, to see what a check after the call would catch. Reads only. |

The harness tests the installed copy of the hook unless `WAIT_GUARD_HOOK` names another file; set it to this repository's `wait-guard.mjs` to test the copy here. The building plan for the next version is `PLAN-round6.md`.

## Codex CLI

Use a synchronous `PreToolUse` command in the user's `hooks.json`. Keep the entry point and its `src` directory together. Choose a stable absolute path and review the command in `/hooks`. The example assumes PowerShell for unified exec. Omit `--powershell` for a POSIX shell.

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "^(Bash|mcp__context[-_]mode__ctx_(execute|batch)|mcp__serena__execute_shell_command|mcp__synapse__shell|mcp__ide__executeCode|mcp__node_repl__js)$",
      "hooks": [{
        "type": "command",
        "command": "node \"/absolute/path/to/wait-guard.mjs\" --codex --powershell",
        "timeout": 5
      }]
    }]
  }
}
```

This mode uses the same readers and stations. It skips the Claude script log, slow list and input previews. It allows the normal collection of a running command's output. Codex does not send a second pre-hook for `write_stdin`. Use completion events for those operations. To disable this registration, select the wait-guard entry in `/hooks` and disable it.

## Install

In `~/.claude/settings.json`, with the path of your copy:

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Poll|REPL|Bash|PowerShell|mcp__serena__execute_shell_command",
        "hooks": [{ "type": "command", "command": "node /path/to/wait-guard.mjs" }] }
    ],
    "PostToolUse": [
      { "matcher": "REPL", "hooks": [{ "type": "command", "command": "node /path/to/wait-guard.mjs" }] }
    ],
    "PostToolUseFailure": [
      { "matcher": "REPL", "hooks": [{ "type": "command", "command": "node /path/to/wait-guard.mjs" }] }
    ]
  }
}
```

The hook pairs the start and the end of each script by `tool_use_id`, in an append-only log per caller under the system temp folder.

## State on 2026-12-18

Round 5 is installed and its 117 cases pass. An attack round the same day ran four attackers against it:

| Area | Attacks | Held | Breaks |
|---|---|---|---|
| Shell commands | 194 | 116 | 78 (69 waits pass, 9 wrong blocks) |
| Scripts | 170 | 103 | 67 (49 waits pass, 18 wrong blocks) |
| State and concurrency | 141 | 137 | 4 (all low) |
| Contract and fuzz | 514 | 497 | 17 (16 waits pass, 1 clock case) |

No attack made the hook crash, hang or answer slowly. A replay of 46,480 real calls denied 85 distinct calls, about 8 of them wrongly.

## Next: round 6

The hook today tries to catch and to judge in one step. Round 6 splits it in two:

1. **A net.** One cheap step that only asks whether a call carries any sign of waiting. Most calls carry none and pass at once.
2. **A sorting machine.** What the net caught passes fixed stations in a fixed order. Each station knows one kind of call (background job, text that only mentions waiting, long sleep, sleep in a loop, sleep of unknown length, endless follow, `Poll` with nothing running) and gives the same answer every time.
3. **An unknown bin.** A catch that no station knows passes with a note and is written to a list. That list says which station to build next.

Every station has its own known-answer test list, and every denial names the station that made it.
