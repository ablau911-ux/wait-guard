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
| A real PostToolUse event carries `duration_ms`, `tool_input` and `tool_use_id` | the key list of real events written by the probe hook: 149 of 149 PostToolUse events of REPL and Poll had a numeric `duration_ms` (2026-12-18 20:27 IST) |
| Whether a PostToolUseFailure event carries `duration_ms` | NOT measured: no failure event was in the probe log. The clock times any end event that has the field and ignores one that has not |

The row about the 16 long real calls decides the shape of the clock: time alone cannot tell work from waiting, so the clock must not block or nag by time alone.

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

## 3b. Reader holes seen while checking the first build

Found by the builder and by the coordinator's probes on 2026-12-18; each is a check in "round 7: reader holes".

1. `ctx_execute` with a language the table does not name (the tool accepts any text there, for example `bash`) was not read at all. Rule: such a text is read as a shell text.
2. Inline python read only the first number of a pause: `time.sleep(5 * 60)` passed as 5 s. Rule: a product or sum of plain numbers is worked out; anything the reader cannot work out is a pause of unknown length.
3. `sleep $((1 << 2 + 3))` was worked out wrongly (7 instead of 32) and passed. Rule: shell arithmetic with an operator the reader does not know is a pause of unknown length, never a guessed number.

## 4. The clock

The first build (commit of 2026-12-18 20:15 IST) followed the first version of this section: a START record per call in a file per day, and a search for it at the end of the call. The coordinator's check showed two faults of that plan, not of the builder: the day files grow by about 10 MB a day and are never removed, and an end event with no START read every day file (0.86 s on 77 MB). The measurement in section 2 makes all of it unnecessary: the end event itself says how long the call ran and what the call was.

1. **No record.** The clock writes nothing when a call starts. It acts only on PostToolUse and PostToolUseFailure of a clocked tool, and only when the event has a numeric `duration_ms` of zero or more.
2. **Under the limit** (config, 30 s): nothing is read, nothing is written, nothing is said.
3. **At the limit or more:** the clock reads the event's own `tool_input` the way the start event was read (same sorter, net, readers, belt), without changing any state and without writing to the unknown list. That gives: is it a background job (then stop), did it get a note, its signs, its text.
4. **The slow list.** One line in `<state folder>/slow.jsonl`: `{at, tool, ms, noted, signs, text}`, text cut to the length in config (300). Same care as the unknown list: one append, a size limit from config (1 MiB), a write failure changes nothing. It is the only file the clock writes.
5. **The message.** Only when the call got a note (the unknown bin: something that can wait and could not be measured) and ran for the limit or more: `{"hookSpecificOutput": {"hookEventName": "<the event>", "additionalContext": "wait-guard: this call ran <n> s and held a wait the guard could not measure. …"}}`. Every other long call gets no message: a long build is work.
6. **Not clocked:** `Poll`, background jobs, tools the guard does not check, an event with no usable `duration_ms`. An end event never denies.
7. **Contract** as in round 6: exit 0, one JSON object or nothing on stdout, nothing on stderr, no file deleted or rewritten, writes only in the state folder.
8. The script log of round 6 (START and END of a REPL script, for the Poll rule) is untouched and is not the clock's business.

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
| `src/Clock.mjs` (new) | owns section 4: run time from the end event, the re-read, slow list, the message |
| `src/stations/*` | no new station expected: a door gives the items the stations already know |
| `wait-guard.mjs` | PostToolUse of a clocked tool goes to the clock |

One class owns one rule; no class that only passes a call on; every tool name, word list and number in config. A start event the net does not catch still loads only the entry, HookEvent, JsonId, Net and config. An end event under the limit loads no reader, belt or station.

## 7. Tests (written first by the coordinator)

`stations.test.mjs`, sections "round 7: doors" and "round 7: the clock". All red on commit 4aed2ab. The clock checks send the real hook (not `--explain`) one end event with `duration_ms` and `tool_input`, as a real event has them. All 194 checks of round 6, the 117 round 5 cases (2 known failures) and the four attack suites must hold as they are.

## 8. Install (the coordinator, after the build is checked)

settings.json: PreToolUse matcher gains the five door tools; PostToolUse and PostToolUseFailure matchers gain every clocked tool. Then a live check: a door call with a long sleep is blocked; a noted call that runs long gets the message; the slow list gets a line for a long build.

## 9. Not in round 7

Reading script files (D8). A name built at run time. Tools of servers that are not connected here. A report screen for the slow list (the file is read by hand until it earns one).

## 10. Work log

- 2026-12-18 20:05 IST: plan written from his answers and the measurements above.
- 2026-12-18 20:15 IST: first build by Codex Astra: 234 of 234 checks, attack suites unchanged. Coordinator's read of the code: the plan's START records grow without end and are searched in full when no START exists; a condition on `transcript_path` was added only to keep old file-count checks green.
- 2026-12-18 20:30 IST: measured that real end events carry `duration_ms`; section 4 rewritten (no record at all); section 3b added; clock checks rewritten (254 checks, 18 red on the first build).
