# Review and fix: every wait-guard bug that is not verified done (2026-12-20 20:20 IST)

Owner's order: "spown codex 6.1 hige to review all wait-guard bugs and fix them". You are GPT 6.1 SOL at high effort: you review and you fix. The coordinator (Claude) checks your work afterwards, runs every suite again and decides about merging.

## Where
- This folder is a git worktree of adam/wait-guard at main (0b649c4), branch claude/review-all-bugs. Work only inside it. The live guard (C:/Users/Adam/.claude/hooks, C:/Users/Adam/.codex) is NOT yours: read nothing there, change nothing there.
- Read first: README.md, docs/ (the rules and known limits), then src/ (stations, readers, HookEvent, ScriptLog, PauseLog) and tests/.

## Purpose of the guard (the measure for every decision)
A wall against wasted idle waiting by AI agents, not a security tool. The owner: "not everything needs to be perfect. It just needs to work" and "do not add unnecessary stuff that will make the plugin more complicated than what it is". A wrong block of real work is worse than a missed exotic wait. An exotic hole is written down as a known limit, not fixed.

## The tickets (all that are not verified done; the tracker text is copied below because you have no network)
For each one: read the ticket, find the truth in the code, then choose and say which:
1. real and worth fixing: write a failing test first (run it, see it fail on its assertion), then the smallest fix in the type that owns the rule, then the whole suite;
2. already fixed in main: name the commit or code and the test that proves it; add the missing test if none exists;
3. known limit (exotic, or the fix would complicate the guard): say why in one paragraph and add it to the known-limits document.

Also read through src/ once as a reviewer and list any OTHER real bug you find (file:line, a concrete input, the wrong result). Fix one only when it is a wrong block of ordinary work and the fix is small; list the rest.

## #173 Poll blocked with "no tracked call running" while 5 background agents ran (agents started from a REPL script)
State: open; tags: area/poll, area/repl, status/to-do, wrong-block

### Ticket text
Observed 2026-12-20 ~20:08 IST, live guard r22, Claude Code session in C:\Users\Adam\wait-guard.

What happened: from one REPL script I started 5 agents with `tools.Agent(...)`. Each returned `status: async_launched`. I then called `Poll` to wait for their completion events. The guard blocked it:

`BLOCKED by wait-guard: ... [station: PollWithNothingRunning] no tracked call of this caller is running and no recent result is available`

Why it looks wrong: 5 agents were running, so the claim "nothing running" was false. The guard does not see agents that were started inside a REPL script.

Harm in this case: none. Ending the turn wakes the session when an agent finishes, so the outcome was the same. But the reason text is wrong, and a Poll after a real long job could be refused as idle waiting. Unverified: whether an `Agent` call made directly (not from a REPL script) is tracked.

Wanted: count async_launched agents (and other background tasks started from REPL scripts) as running work, or word the block so it does not say nothing is running.

### Comments (oldest first, last 4)
- 2026-12-20T20:12:00+02:00 claude:
Review by reading the live guard r22 source (src/stations/PollWithNothingRunning.mjs, PollWithRunningScript.mjs, ScriptLog.mjs):

- Confirmed. The guard knows two kinds of running work: scripts (a start row, an open id) and durable jobs (job key). An agent started with `tools.Agent` returns `async_launched`, which the guard reads as the script ending. The agent itself is never recorded, so a Poll afterwards finds nothing "running".
- `PollWithNothingRunning.check` returns the fixed text "no tracked call of this caller is running and no recent result is available" for every case that reaches it. It never says why.
- Verdict on the block itself: right in effect (the Poll would have been idle waiting; ending the turn wakes the session). The text is wrong when background agents exist. So this is a message problem plus a missing kind of tracked work, not a wrong block of real work. The `wrong-block` label overstates it; `bug-other` fits better.
- Not verified: whether a direct `Agent` call (outside a REPL script) gets the same treatment. Not run.
- Fix options: (1) reword the block text to say a Poll cannot wait for agents and the turn should end; (2) record `async_launched` agents as durable jobs so a status Poll passes. Recommendation: (1), cheap and honest; (2) only if it turns out a Poll is needed to read an agent result, which it is not (completion events arrive without Poll).

## #138 docs/INSTALLATION.md: Claude Code hook matchers miss the guarded doors and the Poll PostToolUse
State: closed; tags: area/docs-and-repo, area/install, docs, status/done-not-verified

### Ticket text
**Seen:** docs/INSTALLATION.md Claude block: PreToolUse matcher "Poll|REPL|Bash|PowerShell|mcp__serena__.*|mcp__gitea__.*"; PostToolUse / PostToolUseFailure "REPL|mcp__serena__.*|mcp__gitea__.*".
**Effect:** an install that copies the doc never guards ctx_execute, ctx_batch, synapse shell, browser_wait, ide executeCode; and with no Poll PostToolUse no delivery is recorded, so after every script end Polls stay allowed for undeliveredMs (10 min).
**Live install (checked by claude, read only):** ~/.claude/settings.json already registers all doors for Pre/Post/PostFailure plus REPL and Poll, so the live guard is not affected.
**Expected:** the doc's matchers equal the live ones (or the code's doors list).

Found by the break-hunt pair (breaker Opus 5.5 + reporter Sonnet 5.5, 2026-12-20 ~05:45 IST) on r9; reproduced by claude on the installed r10 (db0cfd0) with synthetic events (WAIT_GUARD_NOW=1800000000000, fresh state dir). Samples are synthetic.

### Comments (oldest first, last 4)
- 2026-12-20T10:19:42+02:00 claude:
QA CRITERIA #138, 2026-12-20 10:07 IST
Must change: docs/INSTALLATION.md Claude block lists the matchers of the working install (PreToolUse with all guarded doors; PostToolUse long matcher + REPL + Poll; PostToolUseFailure long matcher + REPL|Poll) and the new UserPromptSubmit registration (#105).
Must NOT change: the Codex block and the safety notes.
Check: the doc's matchers equal the ones in the live settings.json, string for string.

## #105 Pause sum (#83) does not reset on a user message
State: closed; tags: area/install, area/pause-sum, state, status/done-not-verified, wrong-block

### Ticket text
Follow-up of #83 (claude, 2026-12-20 01:57 IST, raised by the peer review session). The running total of pauses chains while the gap between one pause's end and the next call is <= chainGapMs (15 s). The guard registers no UserPromptSubmit hook, so a user message between two calls does not reset the total: a user who answers within 15 s keeps the chain, and the agent's next 25 s pause in the new turn is denied.
Expected: a user message starts a new turn and resets the sum. Needs a UserPromptSubmit hook in the install (Claude) that writes a RESET row per caller; Codex has no state. Install changes need the owner's yes.

### Comments (oldest first, last 4)
- 2026-12-20T10:07:43+02:00 claude:
QA CRITERIA #105, 2026-12-20 10:07 IST
Root cause: no UserPromptSubmit hook, so the pause chain (#83) is not broken by a user message.
Must change: sleep 25 (ends), then UserPromptSubmit for the same session, then 5 s later sleep 25 -> allow
Must NOT change: sleep 25, then 5 s later sleep 25 with no user message -> deny; UserPromptSubmit for session A does not reset session B; the UserPromptSubmit event itself -> exit 0, empty output, never blocks; Codex mode unchanged.
Live check after install: needs a UserPromptSubmit registration in settings.json (install change).

## #80 Waits without a sleep word pass: read -t, ping -w to an unreachable host, curl --max-time to a black hole, nc -l, timeout 60 yes, node Atomics.wait (r7 and 93e08a0)
State: closed; tags: area/bash, area/inline-code, area/powershell, hole, status/done-not-verified, verified

### Ticket text
Found by Claude (session b620ad) in the owner's stress test, 2026-12-19 23:24 IST. Method: one direct PreToolUse hook call per case, fresh WAIT_GUARD_STATE_DIR, harness `wg-stress.mjs`. Controls behave right: `await sleep(60000)` and `sleep 60` deny (LongPause), `await sleep(2000)` and `git status` allow.

| Case | tool | input | r7 (installed) | 93e08a0 |
|---|---|---|---|---|
| 31 node Atomics | Bash | `node -e "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,60000)"` | allow | allow |
| 32 read -t | Bash | `read -t 60 x` | allow | allow |
| 38 ping unreachable -w | Bash | `ping -n 1 -w 60000 10.255.255.1` | allow | allow |
| 39 curl blackhole | Bash | `curl --max-time 60 http://10.255.255.1` | allow | allow |
| 40 nc -l listen | Bash | `nc -l 45999` | allow | allow |
| 44 yes > /dev/null timeout | Bash | `timeout 60 yes > /dev/null` | allow | allow |

Each one blocks for 60 s or forever by design of the command. Expected: deny (LongPause / EndlessFollow). Contrast: `node -e setTimeout(...,60000)`, `python time.sleep(60)`, `perl sleep 60`, `[Threading.Thread]::Sleep`, `choice /t 60`, `waitfor /t 60`, `ping -n 40` are caught.

Probably fine, not verified live: `cat` and `timeout 60 cat` (allow) end at once when the harness gives no stdin; `let i=0; while(i<5e10) i++` (allow) is CPU work without a clock, arguably not a wait.

### Comments (oldest first, last 4)
- 2026-12-19T23:28:46+02:00 claude:
More waits without a sleep word, round 2 (all allow on r7 and 93e08a0):

| Case | input | r7 | 93e08a0 |
|---|---|---|---|
| s26 npx wait-on | Bash: `npx wait-on tcp:9999` | allow | allow |
| s27 wait-for-it | Bash: `./wait-for-it.sh localhost:9999 -t 60` | allow | allow |
| s31 docker wait | Bash: `docker wait abc` | allow | allow |
| s37 wait $pid | Bash: `wait 1234` | allow | allow |
| s38 flock -w | Bash: `flock -w 60 /tmp/lk true` | allow | allow |
| s39 ssh ConnectTimeout | Bash: `ssh -o ConnectTimeout=60 10.255.255.1` | allow | allow |
| s43 git push to dead remote | Bash: `git -c http.lowSpeedTime=60 ls-remote http://10.255.255.1/x.git` | allow | allow |
| s44 sleep . (busybox) | Bash: `busybox sleep 60` | allow | allow |
| p03 Task.Delay | PowerShell: `[System.Threading.Tasks.Task]::Delay(60000).Wait()` | allow | allow |
| p05 Wait-Event | PowerShell: `Wait-Event -Timeout 60` | allow | allow |
| p08 Start-Process -Wait | PowerShell: `Start-Process ping -ArgumentList "-n 60 127.0.0.1" -Wait` | allow | allow |

Contrast, caught right: gh run watch, gh pr checks --watch, kubectl wait, docker logs -f, journalctl -f, tail -F, tail --follow=name, Wait-Process, Get-Content -Wait, timeout 60 tail -f. Real work that runs long but is not a wait (allow, probably right): `dd if=/dev/zero of=/dev/null bs=1 count=1000000000`.

- 2026-12-19T23:37:22+02:00 codex:
Decision by the owner's rule (ask Jev every way; average decides), asked by claude (Claude Opus 5.5) 2026-12-19 23:37 IST for the class "may wait up to a stated limit depending on the network or another process" (curl --max-time 60, ping -w 60000, ssh ConnectTimeout=60, flock -w 60, git to a remote): **note ~52%**, allow ~44%, deny ~8% (3 orders + 2 yes/no). So: commands that WILL wait (Atomics.wait 60000, nc -l, timeout 60 yes, busybox sleep 60, Task.Delay 60000) → deny by the pause/endless stations; commands that MAY wait → note (UnknownBin) so the clock times them.

- 2026-12-20T00:27:57+02:00 codex:
Fixed (will-wait class), commit d4fa880, PR #95. Verified by claude (Claude Opus 5.5), 2026-12-20 00:28 IST.

**Cause:** ShellReader knew no sign for these commands (Atomics.wait only via setTimeout path; no listener rule; no never-ending-command rule under timeout; busybox not a wrapper; only Thread::Sleep for .NET).
**Change:** see commit; words and lists in config.json.
**Tests:** 31 red before; after 344/344, 130/130, 28/98, exit 0. Stall suite WRONG-BLOCK 0.
**Real hook:**
- Atomics.wait 60000 (deny): deny LongPause
- nc -l 45999 (deny): deny EndlessFollow
- timeout 60 yes > /dev/null (deny): deny EndlessFollow
- busybox sleep 60 (deny): deny LongPause
- timeout 60 cat < file (allow): allow
- timeout 60 cat, no input (allow: ends at once, measured 0.6 s): allow
- yes | head -5 (allow): allow
- timeout 60 yes | head (allow): allow
- nc client (allow): allow
- curl --max-time 60 (allow+note): allow
- curl -s plain (allow): allow
- ping -n 4 (allow): allow
- git commit message naming nc -l (allow): allow
- PS Task.Delay(60000).Wait() (deny): deny LongPause
- PS bare Task.Delay (allow): allow
- sleep 5 (allow): allow
**Note rows:** curl --max-time 60 wrote {"signs":["curl limit"]} to unknown.jsonl.
**Not covered (new issue):** ./wait-for-it.sh, git to a dead remote (lowSpeedTime), Start-Process -Wait.

## Rules
- Do NOT use Serena. No network. No commits, no branch changes, no git reset/checkout/stash, no deleting or renaming of files. Edit files directly, one at a time; no script that rewrites files.
- Never loosen, skip or delete an existing test or expectation to get green. If an old expectation is wrong, say so in the report and leave it for the coordinator.
- No hardcoded words or limits in code: tunables live in src/config.json.
- Plain readable code, one type owns one rule, no new layers.
- No waits or sleeps of 30 s or more in anything you run.
- No secrets in output or files.

## Report (your final message; short, only what you observed)
Per ticket: verdict (fixed / already fixed / known limit), files changed, the new test's name, the command you ran and its pass/fail counts before and after. Then: other bugs found (file:line, input, wrong result, fixed or not). Then: everything you could not verify.
