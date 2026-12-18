# Round 7: other doors and the clock

Written 2026-12-18 20:05 IST by the coordinator (Claude). Round 6 (`PLAN-round6.md`) is installed since 19:56 IST and stays the base; this plan only adds to it.

## 1. Why

The owner's answers on the work board, 2026-12-18 19:45 to 19:50 IST:
- Question 241 "there are more tools one can wait through; when to close them?": option 2, "now, in the same round", with his words "קודקס בונה אתה מפקח" (Codex builds, you supervise).
- Question 242 "when do we stop hunting holes?": option 1, "last fix, install, and build a clock". The clock measures how long a call really ran, so nobody has to guess every way of writing a wait.
- Question 239: option 1, a counted loop under 30 s in total passes (decision D1 of round 6, now his).

So round 7 has two parts: **doors** (tools the guard does not look at today) and **the clock**.

## 2. Facts, each measured by the coordinator on 2026-12-18

| Fact | How it was measured |
|---|---|
| Hooks fire for a tool called from inside a REPL script | `tools.Bash` with a text built at run time was refused by the PreToolUse hook with the station tag `PauseOfUnknownLength` |
| The guard's settings entries match only `Poll`, `REPL`, `Bash`, `PowerShell`, `mcp__serena__execute_shell_command` (PreToolUse) and `REPL`, `Poll` (PostToolUse, PostToolUseFailure) | read from the hooks part of settings.json |
| `mcp__context-mode__ctx_execute` takes `language` (shell, powershell, javascript, typescript, python), `code`, `file`, `timeoutMs`, `background` | the tool's input schema |
| `mcp__context-mode__ctx_batch` takes `commands` (a list of shell texts) and `queries` | the tool's input schema |
| `mcp__synapse__shell` takes `operation` (run, start, status, cancel), `command` (one executable), `args` (a list), `execution_mode`; `start` makes a durable background job | the tool's input schema and description |
| `mcp__ide__executeCode` takes `code` (python) | the tool's input schema |
| `mcp__synapse__browser_wait` takes `operation: "for_condition"` and `wait: {condition, <condition>: {…, timeout_ms, polling_interval_ms}}` | the tool's schema, and its own error message listing the accepted fields |
| Of 17,655 timed real calls, 16 ran 30 s or more and passed; all 16 were real work (browser tests) | the clock measurement of round 5 (`break/clock-stage.mjs`) |
| Pre and Post of one call carry the same `tool_use_id`; a subagent has its own `agent_id` | measured live in round 5 |

The last-but-one row decides the shape of the clock: time alone cannot tell work from waiting, so the clock must not block or nag by time alone.

## 3. Doors

A door is a tool whose input holds a text the guard already knows how to read. No new reader and no code per tool: a table in `src/config.json` says, per tool, which field holds what, and the sorter hands the text to the reader that exists.

| Tool | Read as | Background | Examples |
|---|---|---|---|
| `mcp__context-mode__ctx_execute` | `code` by `language`: shell and powershell as a shell text (PowerShell quoting for powershell); python as inline python; javascript and typescript as a script text (timers, pauses in loops) | `background: true` | `{language:"shell", code:"sleep 45"}` blocks; `{language:"python", code:"import time\ntime.sleep(60)"}` blocks; `{language:"shell", code:"sleep 300", background:true}` passes |
| `mcp__context-mode__ctx_batch` | each text of `commands` as a shell text, one after the other (pauses add up); `queries` are never read as commands | none | `{commands:["sleep 20","sleep 20"]}` blocks |
| `mcp__synapse__shell` | `command` and `args` joined as one command line (an argument after `-Command` or `-c` is a shell text, as in round 6) | `operation: "start"` or `execution_mode: "durable"`; `status` and `cancel` are no item | `{command:"sleep", args:["45"]}` blocks |
| `mcp__ide__executeCode` | `code` as inline python | none | `{code:"import time\ntime.sleep(60)"}` blocks |
| `mcp__synapse__browser_wait` | a pause whose length is `timeout_ms` of the condition | none | `timeout_ms: 5000` passes (ShortPause); `timeout_ms: 60000` blocks (LongPause); no `timeout_ms` goes to the unknown bin |

Rules that hold for every door: the background sign `&` is not trusted (as for the Serena shell, round 6 rule 16); a call with no sign is not caught by the net and loads nothing more than today.

## 4. The clock

1. **Record.** For every call of a clocked tool that the guard lets through, PreToolUse appends one START record (caller, `tool_use_id`, time, tool, whether the call got a note, the first characters of the text). PostToolUse and PostToolUseFailure append nothing; they find the START of the same `tool_use_id` and take the real run time.
2. **Its own file.** Clock records live in their own file in the state folder, one file per day. The Poll rule of round 6 (a running script) never reads them, and the clock never reads the script log.
3. **The slow list.** A call that ran for the limit (config, 30 s) or more gets one line in `<state folder>/slow.jsonl`: `{at, tool, ms, noted, signs, text}`, text cut to the length in config. Same care as the unknown list: one append, a size limit from config, a write failure changes nothing.
4. **The message.** Only one case tells the agent: the call got a note at PreToolUse (the unknown bin: something that can wait and could not be measured) and then really ran for the limit or more. Then PostToolUse answers `{"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": "wait-guard: this call ran <n> s and held a wait the guard could not measure. …"}}`. Every other long call gets no message: a long build is work.
5. **Not clocked:** `Poll` (its own rules), a call the guard blocked (it never ran), background jobs.
6. **Contract** as in round 6: exit 0, one JSON object or nothing on stdout, nothing on stderr, no file deleted or rewritten, writes only in the state folder. A Post with no START does nothing.

The slow list is the measurement of round 5 made permanent: it shows which real calls ran long, and a wait that slipped past the readers shows up there. New rules come from that list, not from more guessing.

## 5. Decisions (the coordinator's; the owner can change them)

- **D6.** A browser wait with no `timeout_ms` goes to the unknown bin (passes with a note): the tool's default is not known. With the clock, such a call that really runs 30 s gets the message.
- **D7.** The clock tells the agent only for noted calls (section 4.4). Why not for every long call: all 16 long real calls measured were real work; a message on each would be wrong 16 times of 16.
- **D8.** A script file run by a command (`node check.cjs`) is not opened and read. Why: the real browser checks are such files with short pauses inside; reading them would block real work. They show up in the slow list instead.
- **D9.** `ScheduleWakeup`, `Monitor` and the Cron tools are not doors: they end the turn or run beside it; they do not hold the agent.

## 6. Files

| File | Change |
|---|---|
| `src/config.json` | the door table (tool, fields, reader, background rule), the clocked tools, the clock limit, text length, slow-list size |
| `src/HookEvent.mjs` / the sorter | name the kind of a door call from the table; no tool name in code |
| `src/Belt.mjs` | hand a door's text to the existing reader; a list of texts is read one after the other |
| `src/Clock.mjs` (new) | owns section 4: START record, run time, slow list, the message |
| `src/stations/*` | no new station expected: a door gives the items the stations already know |
| `wait-guard.mjs` | PostToolUse of a clocked tool goes to the clock |

One class owns one rule; no class that only passes a call on; every tool name, word list and number in config. A call the net does not catch still loads only the entry, HookEvent, JsonId, Net and config; the clock's START write must not load the readers.

## 7. Tests (written first by the coordinator)

`stations.test.mjs`, sections "round 7: doors" and "round 7: the clock". All red on commit 4aed2ab. The clock checks run the real hook (not `--explain`) with `WAIT_GUARD_NOW` set, a Pre and then a Post of the same `tool_use_id`. All 194 checks of round 6, the 117 round 5 cases (2 known failures) and the four attack suites must hold as they are.

## 8. Install (the coordinator, after the build is checked)

settings.json: PreToolUse matcher gains the five door tools; PostToolUse and PostToolUseFailure matchers gain every clocked tool. Then a live check: a door call with a long sleep is blocked; a noted call that runs long gets the message; the slow list gets a line for a long build.

## 9. Not in round 7

Reading script files (D8). A name built at run time. Tools of servers that are not connected here. A report screen for the slow list (the file is read by hand until it earns one).

## 10. Work log

- 2026-12-18 20:05 IST: plan written from his answers and the measurements above.
