# Round 6 building plan: a net, then a sorting machine

Written 2026-12-18 15:50 IST by Claude (coordinator). Design by the owner, the same day:
"maybe we need the script to be multi stage filtering"; "deterministic stages, each stage doing one filter type and check one type of action"; "like fishing net, and then sorting machine".

This file is the spec for the builder. A deviation is reported, not made silently.

## 1. Why

Round 5 catches and judges in one pass over the text. The attack round of 2026-12-18 shows what that costs:

| Source | Result |
|---|---|
| Shell attacks (194) | 69 waits pass, 9 harmless calls blocked |
| Script attacks (170) | 49 waits pass, 18 harmless calls blocked |
| State attacks (141) | 4 low breaks |
| Contract and fuzz (514) | 16 waits pass, 1 clock case |
| Replay of 46,480 real calls | 85 distinct calls blocked, about 8 of them wrongly; no crash; slowest answer 181 ms |

Most passing waits never reached a check: the reader lost its place (a brace in a loop header, a regex literal with a quote, a wrapper it does not know) and the wait was simply not seen. Most wrong blocks come from one rule doing two jobs. Splitting "is there any sign of waiting" from "which kind is it, and what is the answer for that kind" fixes both at the root.

## 2. The shape

```
event ─▶ Sorter ─▶ Net ─▶ (nothing caught) ─▶ pass, no further work
                    │
                    ▼ caught, with its signs
                 Reader (shell or script) ─▶ items
                    │
                    ▼
                  Belt: station 1 ─▶ station 2 ─▶ … (fixed order, first answer wins)
                    │
                    ▼ no station knew it
                 Unknown bin: pass, with a note, and one line in the unknown list
```

- **Sorter**: reads the event and names the kind of action: `poll`, `script`, `shell`, `script-end`, `other`. One kind, one belt.
- **Net**: one cheap test of the raw text against the sign list. It never judges. Its only failure that matters is letting a wait through, so it errs wide.
- **Reader**: turns the text into items. `ShellReader` gives simple commands with their context; `ScriptReader` gives wait calls and shell snippets with their context. Readers do not judge either.
- **Station**: one class, one rule, one kind of item. Same input, same answer, always. It answers `pass`, `block`, or "not mine".
- **Unknown bin**: the catch that no station knew. It passes, and it is written down. That list is the backlog of stations to build, from real catches.

A call can hold many items. The call is blocked if any item is blocked; otherwise it passes; a note is added if any item went to the unknown bin.

## 3. Files

Each file holds one class that owns one rule. No file exists only to pass a call on.

| File | Class | Owns |
|---|---|---|
| `wait-guard.mjs` | (entry) | read stdin, run, print the answer, fail open |
| `src/config.json` | | every number and every word list |
| `src/HookEvent.mjs` | `HookEvent` | kind of action, caller key, the text to check |
| `src/Net.mjs` | `Net` | the sign list; `catch(text)` gives the signs found |
| `src/readers/ShellReader.mjs` | `ShellReader` | shell text to commands (quotes, comments, here-documents, substitutions, loops, background mark, wrappers peeled) |
| `src/readers/ScriptReader.mjs` | `ScriptReader` | script text to wait calls (strings, templates, regex literals and comments masked; loops; helper functions; constants; shell snippets) |
| `src/Belt.mjs` | `Belt` | the fixed order of stations for one kind of action |
| `src/stations/*.mjs` | one per station | one rule each (section 5) |
| `src/UnknownBin.mjs` | `UnknownBin` | the append-only unknown list |
| `src/ScriptLog.mjs` | `ScriptLog` | start and end of scripts per caller (round 5 logic, moved as it is) |

The entry loads `HookEvent` and `Net` only. Readers, belt and stations are loaded after the net has caught something, so a call with no sign costs what it costs today.

## 4. The net: signs

All in `config.json`, matched case-insensitively on the raw text (before any reading, so nothing can hide a sign from it):

- pause words: `sleep`, `Start-Sleep`, `Thread.Sleep`, `time.sleep`, `usleep`, `timeout`, `choice`, `waitfor`, `ping`, `Test-Connection`
- timer words: `setTimeout`, `setInterval`, `Atomics.wait`, `waitForTimeout`
- follow words: `tail`, `-Wait`, `--follow`, `--watch`, ` watch`, `journalctl`, ` logs `, `inotifywait`, `wait`
- busy-loop shapes: a loop whose body is empty, `:` or `true`; a loop whose condition reads the clock

The tool `Poll` is always caught. A call that is caught by nothing passes at once.

## 5. The stations

Order matters and is fixed. Numbers come from `config.json` (today: long wait 30,000 ms; interval 5,000 ms).

### Belt for `poll`

| # | Station | Rule | Answer |
|---|---|---|---|
| 1 | `PollWithRunningScript` | a script of this caller has a start with no end, younger than 2 h; or the last start is 0 to 3 s old | pass |
| 2 | `PollWithNothingRunning` | everything else | block |

Clock rules. The 3 s window is two-sided: the last start counts when it is at most 3 s before or 3 s after now, so a small clock correction changes nothing and a start an hour "in the future" opens no window. A start with no end counts as running for 2 h, the 2 h mark included, also when its time is later than now (a script that runs is running whatever the clock did). Ids: a start and an end pair when their ids are equal as JSON values; a missing, null or empty id all mean "no id" and pair with each other; any text id pairs, whatever characters it holds; one end closes every start of its id. A record that is not exactly `[kind, id, time]` with a known kind and a finite time is skipped and changes nothing. A caller key that cannot be built (for example an id nested too deep to serialise) is no evidence: the Poll is blocked, nothing crashes.

Removed on 2026-12-18 16:25 IST: a station `PollAfterEnd` (one free Poll after each ended script). It was the coordinator's addition, it contradicted the rule "a Poll is allowed only while a script runs" and about 70 existing checks, and what it fixed is small (a refused Poll whose result arrives with the next turn anyway).

### Belt for one shell command

| # | Station | Rule | Answer | Examples |
|---|---|---|---|---|
| 1 | `BackgroundJob` | `run_in_background` is true, or the command (or its group) ends with `&`, or it is the body of `Start-Job` | pass | `sleep 60 &`; `(sleep 120; touch x) &` |
| 2 | `MentionOnly` | every sign sits in data: a quoted argument of a command that does not run its arguments, a here-document that is not fed to a shell, a comment | pass | `git commit -m "... sleep 60 ..."`; `echo 'tail -f x'` |
| 3 | `EndlessFollow` | a follow or watch command from the list, in the foreground | block | `tail -f`, `Get-Content -Wait`, `journalctl -f`, `docker logs -f`, `kubectl logs -f`, `gh run watch`, `gh pr checks --watch`, `kubectl wait`, `inotifywait`, `waitfor`, `ping -t` |
| 4 | `BusyLoop` | a loop that can spin: `while` / `until` (or a `for` with no list and no count) with no pause, whose body does nothing or only tests. A loop over a list or a counted loop always ends and is never a busy loop | block | `until [ -f x ]; do :; done`; not `for f in a b; do :; done` |
| 5 | `PauseInLoop` | a pause inside a loop where the count cannot be read, or count times pause is 30 s or more | block | `while ! curl ...; do sleep 2; done`; `for i in {1..30}; do sleep 2; done` (60 s) |
| 6 | `PauseOfUnknownLength` | a pause whose length cannot be read after constants, arithmetic and line joins are resolved | block | `sleep $N` with no value for N in the command |
| 7 | `LongPause` | the fixed pauses of the whole call, added up, reach 30 s | block | `sleep 45`; `sleep 20; sleep 20`; `timeout /t 60`; `ping -n 60 host`; `Start-Sleep 25; Start-Sleep 25` |
| 8 | `ShortPause` | fixed pauses that add up to less than 30 s, loops included | pass | `sleep 2`; `for i in 1 2 3; do sleep 1; done` (3 s) |

Stations 5 to 8 share one fact from the reader: for every pause, its length (a number or "not readable") and how many times it runs (a number or "not readable"). The reader computes it; each station only compares.

**Peeling wrappers** is the reader's job, before the belt: `sudo`, `!`, `env`, `VAR=x`, `nice`, `nohup`, `time`, `command`, `stdbuf`, `rtk`, `rtk proxy`, `rtk bypass`, `timeout N` (a deadline under 30 s makes what it guards short), `xargs`, `eval`, `ssh host`, `wsl`, and shells with their flags (`bash|sh|zsh -c|-lc|-ec`, `pwsh|powershell -c|-Command` with other flags before it, `cmd /c` and `cmd //c`, with or without quotes, here-document and here-string as the script). Inline code of another language (`python -c`, `node -e`, `perl -e`, `ruby -e`, `php -r`) is read for its own pause words with a plain number: `time.sleep(60)`, `setTimeout(..., 60000)`, `sleep(60)`.

Reader facts that closed breaks depend on: a brace inside a loop header (`{1..30}`, `${PORT}`, `Where-Object { }`) is not a loop body; PowerShell `do { } until/while ( )`, `ForEach-Object { }` and `% { }` are loops; `$(( ))` is arithmetic and `<<` inside it is not a here-document; a backslash before a quote outside quotes escapes it; `#` starts a comment after `;` too; `<# #>` is a block comment; backslash-newline joins lines; `$( )` and backticks run their content, also inside double quotes.

### Belt for one wait in a script

| # | Station | Rule | Answer | Examples |
|---|---|---|---|---|
| 1 | `MentionOnly` | the sign sits in a string, a template, a regex literal or a comment that is not run as shell | pass | writing a file whose text says `sleep(60000)` |
| 2 | `TimerAsLimit` | a timer inside `Promise.race` / `Promise.any` next to at least one member that is not a timer | pass | `Promise.race([build(), sleep(60000)])` |
| 3 | `LongInterval` | `setInterval` of 5 s or more, or of unreadable length | block | `setInterval(check, 1e4)` |
| 4 | `BusyLoop` | a `while` / `do while` / `for (;;)` that only reads the clock or tests a condition, with an empty body. A `for of`, `for in` or counted `for` always ends and is never a busy loop | block | `while (Date.now() < end) {}`; not `for (const k of list) {}` |
| 5 | `PauseInLoop` | as the shell rule | block | `while (!up && tries < 20) { ...; await sleep(8000) }` (160 s) |
| 6 | `PauseOfUnknownLength` | as the shell rule | block | `await sleep(ms)` with no value for ms in the script |
| 7 | `LongPause` | fixed pauses of the whole script, added up, reach 30 s; a shell snippet's pauses count in the same sum; pauses that run side by side (members of one `Promise.all` / `allSettled`, or a `.map` of pauses given to one) count once, as the longest of them | block | `await sleep(45000)`; three `sleep(20000)`; not `await Promise.all([sleep(20000), sleep(20000)])` (20 s) |
| 8 | `ShortPause` | less than 30 s in all | pass | `await sleep(1500)`; `for (i<4) { key('Tab'); await sleep(500) }` (2 s) |

What `ScriptReader` must resolve so the stations can compare: number forms (`6e4`, `0x..`, `1_000`, sums and products of literals, `n` suffix); a constant defined once in the script as a number; a default parameter value; `Math.min(x, N)` (N is the length); a conditional of two numbers (the larger); helper functions that only pause (`const delay = ms => new Promise(r => setTimeout(r, ms))`, `function pause(ms) { return sleep(ms) }`) at each call site; aliases of `sleep` (`const s = sleep`, `sleep.call`, `(0, sleep)(…)`, `[sleep][0](…)`, `sleep?.(…)`, destructured from `self`/`globalThis`); a promise stored and awaited later; `for await`, unbraced loops, `.map`/`.reduce` chains over a pause; recursion by reference (`.then(tick)`, `setTimeout(tick, …)`); a regex literal (decided by the token before the slash), so a quote in it opens no string; template interpolation `${ }` is code. A function named like a method it calls (`start` calling `server.start()`) is not recursion. `.timeout(ms)` under 30 s anywhere in a shell call's chain makes that call short. Shell snippets (`$\`…\``, `$("…")`, `tools.Bash({command})`, `tools.PowerShell({command})`) go through `ShellReader` and the shell belt, with the loop count of the place they stand in; a snippet with an interpolated pause length is of unknown length unless the value resolves.

### `script-end` and `other`

`script-end` (PostToolUse or PostToolUseFailure for `REPL`): `ScriptLog` appends the end. Nothing is printed. `other`: nothing.

## 6. The answer

- **block**: the round 5 deny JSON; the reason ends with `[station: <Name>] <short reason>`.
- **pass**: nothing is printed.
- **pass with a note** (unknown bin, bin name `note`): nothing is printed; one JSON line is appended to `<state dir>/unknown.jsonl`: `{at, tool, signs, text}` with the first 300 characters of the item. In round 6 the list is the whole note; telling the agent as well is left for a later round, after it is measured that a hook answer can carry a note without blocking.
- `node wait-guard.mjs --explain` prints one JSON object for the event on stdin and nothing else: `{kind, signs: [...], bin: "pass"|"block"|"note", items: [{station, bin, text}]}`. A call the net does not catch gives `signs: []` and `items: []`. `--explain` never changes state: it appends no start, no end, uses up no `PollAfterEnd`, writes no unknown line. `stations.test.mjs` reads it to check which station answered.

Contract kept from round 5: exit 0 always; valid JSON or nothing on stdout; nothing on stderr; fail open on its own errors; never delete or rewrite a file; state is append-only; input over 1 MB passes.

Speed: a call the net does not catch answers as fast as today (about 40 ms); a caught call under 150 ms for ordinary sizes; 1 MB of input under 2 s.

## 7. Decisions in this plan that are mine and wait for the owner's word

| # | Question | In this plan | The other way |
|---|---|---|---|
| D1 | A short pause inside a loop with a readable count (4 clicks, 0.5 s apart) | passes when count times pause is under 30 s | round 5 blocks every pause in every loop |
| D2 | Several pauses in one call | added up; 30 s in all blocks | round 5 looks at each one alone |
| D3 | A script that starts and never reports its end | its caller may Poll for 2 h (as round 5) | a shorter time |
| D4 | Other tools that can wait (`ctx_execute`, `ctx_batch_execute`, `Monitor`, `browser_wait`, tools called from inside a script) | not in round 6; measured in step 1, built as round 7 | add them now |
| D5 | Foreground watch tools (`tsc --watch`, `npm run watch`) | unknown bin (pass, listed) | block |

Tests for D1 and D2 are written to this plan; if he decides the other way, those tests change before the build.

## 8. Tests (written by the coordinator before the build; the builder writes none)

1. `wait-guard.test.mjs`: the 117 round 5 cases. They stay as they are, except the cases that state the old D1 rule, which are listed and changed in one commit that names the decision.
2. `break/*.break.test.mjs`: every BREAK line of 2026-12-18 must become HOLD. A break test is never edited to pass; a test judged wrong is reported with the reason.
3. `stations.test.mjs` (new): for every station, known inputs with the expected station name and bin, read through `--explain`. Each new case is seen red on round 5 first.
4. `break/replay-history.mjs` on the last 48 h: the wrong blocks found on 2026-12-18 pass; the right ones still block; no crash; no answer over 2 s.

Run from the repository with `WAIT_GUARD_HOOK` set to the repository's `wait-guard.mjs`.

## 9. Steps

1. Tests of section 8 written and seen red (coordinator). Done 2026-12-18 16:00 IST: `stations.test.mjs` 86 of 88 red on round 5; the break files 166 red.
2. Measure for round 7 (coordinator, beside the build): do hooks fire for a tool called from inside a script; the input shape of `ctx_execute` and `ctx_batch_execute`; can a hook answer carry a note without blocking.
3. Build on branch `round-6-net-and-sorter` (builder: Codex `gpt-6.3-astra`, xhigh; product code only).
4. Run all tests (coordinator). A failure goes back to the builder with the failing case, once; a second failing round means this plan is wrong and is fixed first.
5. Review by a different agent (read-only), then by the coordinator.
6. Install: the folder is copied to `~/.claude/hooks/wait-guard/`, the four entries in `settings.json` point at its `wait-guard.mjs`, the old single file stays until the live check passes.
7. Live check in a running session: a lone Poll is blocked, `sleep 45` is blocked, a short pause passes, a Poll with a running script passes.

## 10. Not in round 6

- A clock or repeat check after the call. Measured on 2026-12-18: of 17,655 timed calls, 16 ran 30 s or more and passed, and all 16 were real work. Nothing to catch yet.
- Other tools that can wait (D4).
- Any clean-up of temp folders or old state files. The hook deletes nothing; leftovers are listed for the owner.

## 5b. Reader rules found by the review (2026-12-18 17:10 IST)

A read-only reviewer (Sonnet) read the build against this plan. The coordinator ran each of its inputs through the hook: 36 of 38 gave the wrong answer or took too long. The attack suites had none of these shapes; the plan had not said how the readers must treat them. The rules below close that. Each has checks in `stations.test.mjs`, section "found by the review" (39 checks, all red on commit 0ba5222).

1. **Shell grammar.** `case … esac` does not end a loop. `&>`, `&>>` and `|&` are a redirect and a pipe, never the background sign. `${#name[@]}` is not a comment. The body of a here-document whose word is not quoted is read for `$( )`.
2. **Wrappers.** A wrapper's flags are read per wrapper and by exact case, from config: which flags take a value and which do not (`sudo -E`, `env -i`, `time -p`, `ssh -t`, `wsl -e`, `wsl -d <name>`). `exec` and `setsid` are wrappers. `timeout` with its own flags (`-k <n>`, `-s <signal>`, `--preserve-status`) is still a limit on the command behind it.
3. **PowerShell.** When the tool is PowerShell the text is read by PowerShell quoting: a backtick escapes, a backslash does not.
4. **The net sees through word splitting.** For a shell text it also tests the text with quote marks and backslashes taken out, so `sl""eep 60` is caught and the reader joins the word.
5. **MentionOnly needs a reason.** The sign sits in a comment, inside a quoted argument, or is an argument of a command on the config list of commands that only print, search or store text. A bare pause-command word (`sleep`, `Start-Sleep`, the config list of pause commands) after any other command goes to the unknown bin. So does text piped into a shell, and a command that runs its own words (`find -exec`, `docker exec`), when those words hold a pause command. Rule 12 says what never gets a note.
6. **Inline code.** A pause length written as a number in any form (`1e3`) is read; a name is `PauseOfUnknownLength`. The interpreter name may carry a version (`python3.12`).
7. **Script reader.** A shell text joined from parts (`"sleep " + n`) is a pause; a part with no known value makes it `PauseOfUnknownLength`. `run_in_background: true` next to `command` is a background job. Helpers that call each other in a ring, with a pause, are a loop of unknown count. A loop body that holds only a comment is empty.
8. **A reader never loses what it already found.** When a part cannot be read (too deep, too long, the step budget used up) the reader stops that part, keeps every item found so far, and sends the unread part to the unknown bin. Each helper function is read once and its result reused, so helpers that call helpers cost no more than their text. A failure to write the unknown list changes no answer.
9. **Speed.** Every input up to 1 MB is answered within 2 s. No pattern and no loop may take time that grows with the square of the input.
10. **Unknown list.** One append per call, at most 20 lines from one call, and no append once the file is over the size named in config.
11. **Owner's rules.** The add-up rule (D2, and side-by-side pauses counted once) lives in `LongPause`, not in `Belt`. The record format of the script log is read and written by `ScriptLog` only. Every tool name and word list (follow tools and their flags, wrappers, shells, commands that only print, pause commands, interpreters) is in `src/config.json`. Grammar keywords of the shell and of JavaScript stay in the readers. `JsonId.mjs` joins the file table and the list of files an uncaught call loads.
12. **A note is only for something that can wait and cannot be measured** (added 17:50 IST). A sample of 3,742 real calls gave 225 notes (6 of 100); the unknown list is for rare cases. A sign that the net catches and no station claims passes with no item and no note. In particular:
    - a word used as a name in a script (`timeout`, `tail`, `wait`, `watch`), an option `{timeout: n}`, and the limit `.timeout(n)` on a command are no item;
    - `tail`, `Get-Content -Tail` and `journalctl` with no follow flag (`-f`, `-F`, `--follow`, `-Wait`) are reads: no item, and a time limit on a read adds no pause. A time limit makes a pause only on a real follow or a real wait;
    - the net matches a sign as a whole word: `test_sleeping_transcriber` holds no `sleep` and no `ping`;
    - the busy-loop shape of the net with no busy loop found is no item.
    A note stays for: the three cases of rule 5, a part the reader gave up on that holds a sign (rule 8), and a foreground watch tool that no station measures (D5).

Not in round 6: a name built at run time in a script (`globalThis['set' + 'Timeout']`).

## 5c. Rules from the second review (2026-12-18 18:25 IST)

A second read-only reviewer (Sonnet) read the two fix rounds (commits 065815f and 22bdba7). The coordinator ran its inputs: 51 of 52 gave the wrong answer. Contract, speed and the Poll rules were clean. Checks: `stations.test.mjs`, section "found by the second review" (50 red on 22bdba7, 2 guards green).

**Scope line (the coordinator's, to stop an endless tail).** The guard stops habits, not an agent that sets out to hide a wait. In scope: every shape an agent writes in ordinary work. Out of scope: spellings nobody writes by accident (brace expansion `{sleep,60}`, `env -S`, a backtick inside a PowerShell command word, a name built at run time). A wait that slips through in real use is to be caught by the clock (round 7), not by more grammar.

Waits that passed:
13. **Code handed to an interpreter.** A here-document or `-` input to an interpreter or shell on the config list (`python3 - <<'EOF'`, `node - <<'EOF'`, `bash <<'EOF'`) is read as inline code of that interpreter. Text piped into an interpreter goes to the unknown bin, like text piped into a shell.
14. **A loop count that cannot be read is unknown, never 1.** `seq 1 $N`, `seq 1 ${MAX}`: with a known value the count is used, without one the loop is of unknown count.
15. **Shell tools called from a script.** Every shell tool on the config list (`tools.Bash`, `tools.PowerShell`, `tools.mcp__serena__execute_shell_command`) is read as a shell text. A command taken from a list of written texts (`for (const c of ['sleep 40', 'sleep 40'])`) is read per text.
16. **The background sign depends on the shell.** In the Serena shell tool and inside `cmd /c "…"` an ampersand joins commands; it never makes a background job. Which tools have a background sign is in config.
17. **A command that runs its words.** For a runner on the config list (`docker exec`, `docker run`, `kubectl exec`, `kubectl run`, `find -exec`, `su -c`, `flock -c`, `git rebase -x`, like `ssh` and `wsl` before) the words or the quoted text behind it are read as a command line: a pause is a pause, a follow is a follow. (This replaces the note for `find -exec` and `docker exec` in rule 5.)
18. **Follow tools and flags are per tool, in config.** `docker-compose logs -f`, `oc logs -f`, `aws logs tail --follow`, `tail -fn100`, `Get-Content -Wait:$true`, and in PowerShell `type` / `cat` with `-Wait`. `journalctl -F` lists field values and is no follow.
19. **PowerShell assignment.** `$x = <command>` is read for the command on its right.
20. **Inline python.** A `for` over `range(n)` with a pause is a counted loop; `asyncio.sleep` is a pause. `ping6` is a probe like `ping`.

Ordinary work that was blocked:
21. **`timeout` in front of a command is a limit, also when its length is a name** (`timeout $T npm test`). It is a pause only where it stands alone (`timeout /t 60`).
22. **`wait` is not a follow.** The shell's `wait` brings the background jobs of the same command to the front: pauses and follows inside them count as if in the foreground (`sleep 300 & wait` blocks); real work in them passes (`npm test & npm run lint & wait`). `Wait-Process` with `-Timeout n` is a pause of n seconds.
23. **Asking is not running.** `command -v sleep` asks whether a command exists. `ping` with a count is counted whatever other flags it has (`-t 64` is a TTL there).
24. **Loops and branches.** A `while read` loop over input ends by itself and is never a busy loop. `if` and `else` are two ways through: the longer one counts, they are not added up.
25. **Item text.** An item shows the text as written; an inserted value shows as `${name}`, never as `NaN`. An unknown command with the word `watch` gets no note (rule 12).

## Work log

- 2026-12-18 15:50 IST: plan written from the attack results and the owner's design.
- 2026-12-18 18:25 IST: fix round 3 checked (commit 22bdba7): stations 144 of 144, attacks 1,005 of 1,019, replay 72 blocked (about 51 clear waits, about 20 pacing in loops of unknown count, 1 script that does not parse), sample of 3,744 real calls: 0 notes, 9 blocks. Second review: 51 of 52 inputs confirmed wrong. Section 5c written with a scope line; 50 checks red. The find -exec and docker exec checks changed from note to block (rule 17).
- 2026-12-18 17:50 IST: fix round 2 checked (commit 065815f): stations 134 of 134, attack suites unchanged, replay 79 blocked with one new wrong block (two reads with a time limit added up as 40 s). A sample of 3,742 real calls: 2,836 not caught by the net, 670 passed as mention, 225 noted, 7 blocked. The notes come from my rule 5 being too wide and from the build noting every unclaimed sign. Rule 12 written, 10 checks added, all red.
- 2026-12-18 17:10 IST: independent review (Sonnet, read-only) of commit 0ba5222. No contract break and no executed input found; Poll rules clean. 36 of 38 reader inputs confirmed wrong by my own runs (waits behind wrapper flags, case in a loop, PowerShell quoting, a lost block when a reader gives up, five inputs that take 3 to 20 s). Section 5b written, 39 checks added, all red. One fix round follows.
- 2026-12-18 16:55 IST: the fix round checked: 1,005 of 1,019 attacks held. A replay of 29,860 real calls: 81 blocked (round 5: 85), 13 old wrong blocks gone, 9 new blocks. Of the 9: 3 are a fault (a loop over a list with an empty body called a busy loop; rule written out above, 7 checks added, 3 red), 2 are scripts that do not parse, 4 follow D1 and D2 on real work with pacing.
- 2026-12-18 16:25 IST: first build checked. The plan was wrong in one place and unclear in two: `PollAfterEnd` removed; the clock and id rules written out; pauses side by side count as the longest. One fix round follows.
- 2026-12-18 16:00 IST: `stations.test.mjs` written (88 checks) and seen red on round 5 (86 red; the 2 green ones check that nothing is printed or written). Decisions D1, D2 and D4 are on the owner's board as questions 239 to 241; the build starts on the plan's choices.
