# Changelog of the wait guard

This file is the full history of what changed from one installed version of the guard to the next: what was added, changed, fixed, dropped, and which limits were accepted.
A "version" is an installed copy named r<N>: Claude Code runs it from ~/.claude/hooks/wait-guard-r<N>, Codex from ~/.codex/wait-guard/<short commit>. Times are IST (Israel time).
Rule: every new installed version adds a section here, in the same change that installs it.

How to read the lines. A line with no mark is shown by git (commit subject, commit message or diff) or by a probe. "(probe)" = I sent a synthetic hook event to the installed copy on 2026-12-20 about 21:05 IST (fresh state folder per call, nothing was executed): the same event gave the answers named. "(wiki)" = the Gitea wiki of adam/wait-guard (pages "Work log 2026-12-20 installs r18 to r22", "Handoff 2026-12-20 1810 shutdown", "Handoff-2026-12-20-0633-shutdown"). "(diary)" = Adam's diary. "(from the conversation record, <day hour>)" = only the old conversation transcripts say it; git does not confirm it. Numbers like #156 are tickets or pull requests of adam/wait-guard (they share one numbering). Where records disagree the section says so. Where git and the conversation record disagree, git wins for code.

## All versions

| Version | Installed (IST) | Commit | One line |
|---|---|---|---|
| r24 | 2026-12-20 21:20 | 81a6fe1 | A watchdog timer in a script file is a time limit, not a pause |
| r23 | 2026-12-20 20:46 | c8738fe | Honest Poll block text; sleep --help and sleep(+2000) pass |
| r22 | 2026-12-20 17:35 | 2e50969 | A pause of unknown length inside a script file is a note, not a block |
| r21 | 2026-12-20 16:23 | f2a67da | Pause total across several calls in one reply is exact; double count fixed |
| r20 | 2026-12-20 15:55 | 52a2e58 | Double count: pause matched by its length (left one hole) |
| r19 | 2026-12-20 15:31 | b41a8aa | Double count, first try (failed its live check) |
| r18 | 2026-12-20 13:01 | 49c78fc | Work loops, script files, Python aliases, PowerShell functions, user message resets the count |
| r17 | 2026-12-20 09:20 | b2af53b | Piped job joins, tools called from scripts, endless dev servers, MIT licence |
| r16 | 2026-12-20 about 08:40 | 99c5687 | For-in loops over a fixed list |
| r15 | 2026-12-20 08:33 | c7b4b85 | PowerShell colon values, foreach, shell functions per call (plus the changes of r13 and r14) |
| r14 | not installed | 0208c11 | Clock-deadline loops, switch cases, ctx_execute time limit (merged on main 08:14) |
| r13 | no installed copy found | ec6161c | Wait-Job round 3 (merged on main 08:04) |
| r12 | 2026-12-20 about 06:32 | aecdbba | Bare Bash() inside scripts read; Wait-Job on real work passes |
| r11 | 2026-12-20 about 06:25 | 3430fc4 | Wait-Job on real work passes (first fix) |
| r10 | 2026-12-20 about 05:42 | db0cfd0 | Pause total reads yesterday's log too (midnight) |
| r9 | 2026-12-20 about 05:26 | 3d5d6ba | A script ending is not a delivery of its result |
| r8 | 2026-12-20 about 04:43 | 57a9efd | 29 fix branches merged into one build |
| r7 | 2026-12-19 19:55 | 2f3c240 | Five more tools checked, the clock, the Codex adapter |
| r6 | 2026-12-18 19:56 | 4aed2ab | New design: a net, one rule per station, an unknown bin |
| r5 | 2026-12-18 about 13:10 | 4dee2aa | Start/end of scripts paired by id; 117 known-answer tests |
| r4 | 2026-12-18 about 12:40 | commit not found | Running count, stripped strings and comments |
| r3 | 2026-12-18 12:35 | commit not found | One state file per caller |
| r2 | 2026-12-18 12:00 | commit not found | Poll allowed only while a script runs |
| r1 | built 2026-12-18 11:45; install not stated | commit not found | First Codex build (failed 16 of 73 tests) |

The names r1 to r6 are the owner's numbering; the records call these builds "round 1" to "round 6". The first record that uses the folder name wait-guard-r<N> is wait-guard-r7. The Claude copy of r12 and r15 to r23 and the Codex copy of ten commits still exist and were compared file by file with git (see each section). r7 to r11 were deleted on 2026-12-20 08:44 and are proven by the records only.

---

## r24 — installed 2026-12-20 21:20 IST — commit 81a6fe1 — replaced r23 (c8738fe)

Proof: the Claude folder wait-guard-r24 and the Codex folder 81a6fe1 were unpacked from `git archive 81a6fe1 wait-guard.mjs src`. Before the switch both copies were sent three synthetic events: `sleep 45` was denied, `git status` passed, and the command of #176 passed. ~/.claude/settings.json (7 hook lines) and ~/.codex/hooks.json (1 line) point at the new folders. Rollback: point them back at wait-guard-r23 and c8738fe.

Added
- Tests for #176 in review-regressions.test.mjs (12 tests in the file now) and a copied fixture of the real checker script under tests/.
- The brief docs/plans/briefs/fix-176-watchdog-run.md and the evidence reports/fix-176.md with its probe.

Changed
- Nothing else.

Fixed
- A Node timer whose callback ends with `process.exit(...)` is a watchdog deadline (station TimerAsLimit), also when it sits inside a script FILE that a command runs. It adds no pause time. Example: `node cdp-run4w.cjs run-combo.steps.json log.txt` (a page checker with a 110 s watchdog) was refused on r23 as "[station: LongPause] combined pauses reach the limit" and passes on r24. A real pause in the same file still counts; `sleep 45` is still blocked. (#176, PR #177)

Removed: nothing.

Known limits accepted
- A script that only schedules its own exit with such a timer also passes: the guard does not prove that a watchdog protects real work (README).

Sources: commit d1380be, merge 81a6fe1 (PR #177). Built by Codex GPT 6.1 SOL at high effort; suites re-run by the coordinator (stations 1348, wait-guard 248, poll edge cases 88, review regressions 12, break and replay 5).

---

## r23 — installed 2026-12-20 20:46 IST — commit c8738fe — replaced r22 (2e50969)

Proof: the Claude folder wait-guard-r23 and the Codex folder c8738fe hold 27 files each; every file has the same git hash as the file in commit c8738fe (and in 2d804d1) (`git hash-object` against `git ls-tree`).

Added
- A test file that pins this round (review-regressions.test.mjs): tests for #173 and #174, plus proof tests that two older tickets are already fixed in main: the hook list of the install guide (#138) and "a user message restarts the pause count" (#105).
- Two written briefs: docs/plans/briefs/review-all-bugs-2026-12-20.md (the review of all open bugs) and docs/plans/briefs/fix-174-signed-number.md.

Changed
- The text of a blocked lone Poll no longer says that nothing is running. It says the guard cannot establish a tracked result, background agents are not tracked here, and the turn should end to receive completion events. The words now sit in src/config.json. (#173)
- Documents only, not installed files: README, VERIFICATION, ARCHITECTURE, INSTALLATION and MEASUREMENTS were brought to the results observed on main 2e50969 and the live checks of 2026-12-20 (PR #172). They came after r22 was installed, so r23 is the first copy that carries them.

Fixed
- "sleep --help" and "sleep --version" are questions, not pauses, and now pass. Example: `sleep --help` was blocked (PauseOfUnknownLength) on r22 and passes on r23 (probe). `sleep 60; sleep --help` stays blocked (pinned by the new test file). (#173)
- A plus sign in front of a number reads as the same number. Example: `await sleep(+2000)` was blocked on r22 and passes on r23; `await sleep(+60000)` is still blocked as a long pause (probe, test file). (#174)

Removed: nothing found.

Known limits accepted
- Background agents, started directly or inside a script, are not tracked for Poll; a Poll after launching them is blocked, now with honest text. Tracking them would add state and finish rules without evidence that Poll is needed for those results. (#173, README)

Sources: commits 8ec42de, 2d804d1, merge c8738fe (PR #175), f9eba57 and merge 0b649c4 (PR #172).

---

## r22 — installed 2026-12-20 17:35 IST — commit 2e50969 (documents 0b649c4) — replaced r21 (f2a67da)

Proof: the Claude folder wait-guard-r22 and the Codex folder 2e50969: the 27 guard files equal commit 2e50969 (also equal to a58bff8, f9eba57 and 0b649c4, which change only documents). The Claude folder holds three extra files in .serena/ (editor settings, not part of the guard). Installed time: the work log of the wiki and the conversation record, 12-20 17:35.

Changed
- A pause of unknown length found inside a script file that a command runs (a loop of unknown rounds, a timer of unknown length) is now written down as a note and the call passes. Since #123 (r18) the guard read the whole file as if every line runs, so real product scripts were blocked. (#168, PR #171)
- A known long pause inside a file stays blocked, and anything typed straight into a command stays blocked. A call that only notes an unknown pause still gets the after-call clock message when it ran 30 s or more ("this call ran N s and held a wait the guard could not measure"). Each noted item writes a line to unknown.jsonl (at most 20 per call).

Fixed (behaviour that changed for the user)
- Starting the work board server and running a tray script that only prints its usage line were blocked ("pause length is unknown"), also on r17 and r18; on r22 they run (wiki). Example from the record: `act bogus` on the tray script, and `node server.js` of the work board (from the conversation record, 12-20 16:26 and 17:35).
- Still blocked on r22: a script file holding a straight `sleep 60` (wiki live check).

Removed: nothing deleted. The block on unknown pauses inside script files stopped. One old test expectation was changed to match the owner's decision: a node file with a poll loop of unknown rounds ("#156 Bash poll" in stations.test.mjs) was a block by PauseInLoop and is now a note.
Records disagree on the hour of the owner's decision: the commit message and the wiki say 16:35 IST; the conversation record headers show "yes" at 16:58 and "yes = codex astra 6.3 fix it" at 16:59.

Known limits accepted
- A known interval of 5 seconds or more inside a script file is still blocked, so a script with a fixed refresh timer can be denied. An awaited interval that nothing resolves also still blocks. `timeout N` around a file with an unknown pause is now noted instead of blocked. (#168, README, commit a58bff8)

---

## r21 — installed 2026-12-20 16:23 IST — commit f2a67da — replaced r20 (52a2e58)

Proof: Claude folder wait-guard-r21 and Codex folder f2a67da: 27 files equal commit f2a67da (also cf96ce8, the commit before its merge PR #170).

Fixed
- The last hole of the double-count fix. Several script calls sent in one reply are checked together at the start, but their shell steps run one after another. The pause log skipped the stored step of an announced pause (it holds 0 ms) when it measured the gap, so the chain was cut and a fourth call, 8.9 s after the last real pause, saw a gap of 27.7 s and passed. That stored step now takes part in the gap test with its real end. (#164 round 3, PR #170, commit cf96ce8)
- Example: four calls in one reply, each running `sleep 9` in a shell: the first three run, the fourth is denied ("pauses add up to 36 s across 4 calls") (wiki live check).

Removed: nothing found.

Known limits accepted (README)
- A shell pause announced by a script call is matched to its shell step by length: an announced step that never runs can excuse one later direct shell step of the same length.
- A shell step that starts more than 15 seconds after its script step was checked drops out of the pause total. (#164)

Records disagree on the cause: the wiki says the coordinator's first reading (the stored zero length) was wrong and the agent found the real cause in the state log (several calls checked together at the start, then run one after another); the commit message names the skipped 0 ms row. Both describe the same repair.

---

## r20 — installed 2026-12-20 15:55 IST (the record also says 15:57) — commit 52a2e58 — replaced r19 (b41a8aa)

Proof: Claude folder wait-guard-r20 and Codex folder 52a2e58: the 27 guard files equal commit 52a2e58 (also a93612a). The Claude folder holds three extra files in .serena/ (editor settings).

Changed
- A pause that a script announced is now matched to the shell step by its length, not by the full command text. Real commands hold variables the reader cannot resolve, so round 1 never matched them. (#164 round 2, PR #169)

Fixed
- Example: three script calls in one reply, each with a 9 s shell pause, now all run; on r19 the second and third were blocked with "36 s across 4 calls" (wiki).

Known limits accepted: none new in this version.

Records say the live check was half: the three calls ran, but a fourth right after (36 s in total) also ran, where a denial was expected (wiki). Fixed in r21.

---

## r19 — installed 2026-12-20 15:31 IST — commit b41a8aa — replaced r18 (49c78fc)

Proof: Claude folder wait-guard-r19 and Codex folder b41a8aa: 27 files equal commit b41a8aa (also 230c942). Installed time from the conversation record, 12-20 15:31. An earlier install try was lost when the process exited at about 13:41 (from the conversation record, 12-20 15:30).

Fixed
- A shell pause inside a script was counted twice: once at the script step and again at its inner shell step, when several script calls were checked before the first one ran. Three calls with 9 s each (27 s planned) were denied as "36 s across 4 calls". The pause log now matches the inner shell step to the announced pause. (#164 round 1, PR #167)

Behaviour: the live check FAILED. The first call ran, the second and third were still denied with "36 s across 4 calls", because the match used the full command text and real commands hold shell variables the reader cannot resolve (wiki). It was kept installed because it was not worse than r18 (from the conversation record, 12-20 15:32).

Removed: nothing found.

---

## r18 — installed 2026-12-20 13:01 IST — commit 49c78fc — replaced r17 (b2af53b)

Proof: Claude folder wait-guard-r18 and Codex folder 49c78fc: 27 files equal commit 49c78fc (also 3b0ea19). Installed time from the conversation record, 12-20 13:01 and 13:04.

Added
- A user message starts a fresh pause count. The guard now reads the Claude Code "user prompt" event; this needs one new UserPromptSubmit entry in settings.json (registered with this install, from the conversation record, 12-20 13:01). Example: `sleep 25` in one turn and another `sleep 25` after the owner's next message are no longer added together. (#105 and the install guide fix #138, PR #157). The work log lists #105 as installed but without a live check.
- Script files run without an interpreter word are read: `./wait.sh`, `source`, a quoted path, .ps1 files, `pwsh -File`, `py`, `npx tsx`, `cmd /c`, and make targets (`make -C jobs`). Example: a script file with a 60 s sleep is denied, a script with a 2 s sleep runs (wiki live check). (#123, PR #161)
- Python module aliases are read. Example: `python -c "import time as t; t.sleep(60)"` passed on r17 and is denied on r18 (probe). (#137, PR #160)

Changed
- A PowerShell function with a pause is charged per call, not where it is defined. Example: an uncalled 60 s function (`function Wait-Db { Start-Sleep 60 }`) was denied on r17 and passes on r18; `function F { Start-Sleep 15 }; F; F; F` passed on r17 and is denied on r18 (probe). (#122, PR #162)

Fixed (wrong blocks)
- A loop over a list with real work and a short pause in every round was blocked as "the number of rounds is unknown". Example: `for (const u of urls) { await fetch(u); await sleep(1000) }` was denied on r17 and passes on r18 (probe). Also a script run from a file with node. (#156, PR #159)
- Old break tests and the stall list expected answers that the owner had decided otherwise; each changed expectation now names its ticket (#154, PR #158). Every long twin over 30 s still blocks.

Removed: nothing found.

Known limits accepted (from the conversation record, 12-20 12:29)
- An import written over a backslash line break (#137); `make -q` is judged as a run (#123); function names with non-English letters (#122).
- Found by the hole hunt on r18 (about 30 tricks, wiki; from the conversation record, 12-20 13:09 to 13:29): a tool reached through a computed name inside a loop can be blocked as a pause loop (#163); a network call with a long time cap is not judged (#165); rare wait words and a date busy loop pass (#166). The real bug of that hunt, the double count, is #164 (fixed r19 to r21).

---

## r17 — installed 2026-12-20 09:20 IST — commit b2af53b — replaced r16 (99c5687)

Proof: Claude folder wait-guard-r17 and Codex folder b2af53b: 27 files equal commit b2af53b (also 9974b7e). Installed time from the conversation record, 12-20 09:19 and 09:20 ("I switched to r17 without asking you this time"; no owner "yes" is quoted).

Added
- Endless dev servers behind package-manager flags are blocked: `npm run -w web dev`, `npm --prefix web run dev`, `pnpm --filter`, `yarn workspace`, `bun --cwd`; and endless commands outside the old word list. Example: `npm run -w web dev` passed on r16 and is denied on r17 (EndlessFollow); `kubectl get pods -w` the same (probe); `docker compose up -d` still passes (probe). (#127, #128, PR #155)
- Tools called from inside a script are read: `await tools['mcp__synapse__shell']({command:'sleep 60'})` passed on r16 and is denied on r17 (probe). (#139, PR #153)
- The repository is published under the MIT licence (LICENSE; README lines changed from "keep private"). The owner approved: "I approve 46 to be public. Do it. This is a free MIT license." (#46, PR #151; owner's words from the conversation record, 12-20 08:53)
- The helper break/locate.mjs, which finds where a wait word sits in replayed scripts, was saved into the repository (PR #150).

Fixed (wrong block)
- A PowerShell job started and joined in one pipeline was blocked as an endless follow. Example: `Start-Job { npm test } | Wait-Job | Receive-Job` was denied on r16 and passes on r17 (probe). (#144, PR #152)

Removed: nothing found.

Known limits accepted (from the conversation record, 12-20 10:21 summary)
- A job started inside another job is not handled (#144); `docker run -p 8080:80 hello-world` is blocked; `php -d x=1 -S` passes.
- Left allowed by decision (#80): `npx wait-on`, `wait-on`, `Wait-Event -Timeout 60`, `docker wait`, `wait $pid`, `read -t 60`.

---

## r16 — installed 2026-12-20 about 08:40 IST — commit 99c5687 — replaced r15 (c7b4b85)

Proof: Claude folder wait-guard-r16 and Codex folder 99c5687: 27 files equal commit 99c5687 (and equal 2af3280, ce2f69d, be3d683, 234d66f, fdad5b8, which change only tests and documents). Installed time from the conversation record (owner 08:39: "Yes, sure, install R16.").

Fixed
- A for-in loop over a fixed object or list is counted once per key. Example: `for (const k in {a:1,b:2}) { await sleep(2000) }` was denied on r15 (PauseInLoop) and passes on r16 (probe). (#133, PR #149)

Removed: nothing found.

Removed (files on disk, not guard behaviour; from the conversation record, 12-20 08:44 and 08:50, after the owner said "If we don't need these files, we can delete them." The record has no explicit yes to the exact list)
- Ten old install folders: ~/.claude/hooks/wait-guard-r7 to r11 and ~/.codex/wait-guard/2f3c240, 3430fc4, 3d5d6ba, 57a9efd, db0cfd0. These are the proof folders of r7 to r11.
- The round 5 hook (~/.claude/hooks/wait-guard.mjs and its test), the round 6 folder (~/.claude/hooks/wait-guard/) and the first break kit (~/.claude/hooks/wait-guard-break/, only locate.mjs was saved first, PR #150).
- 46 Gitea branches, 44 local branches and 46 scratch worktrees (each checked to be inside main); kept: main, codex-adapter, round-8.

Known limits accepted
- A fixed object changed with `Object.assign(o, big)` is not seen (#133; from the conversation record, 12-20 08:31).
- Decided at 08:52 while r16 was live (from the conversation record, 12-20 08:52): tickets #125 (encoded commands such as `base64 -d | sh`), #126 (inline `node` or `python` code that waits through child processes), #129 (a short PowerShell switch prefix), #134 (a sleep reached through an object property), #140 (a command hidden in a prepared input object), #141 (fixed text spliced into a command), #143 (busy loops inside `node -e` or `python -c`), #145 (`Start-Process -Wait` with a comma-list argument list) and #37 were tagged "extreme case" and closed as accepted limits (titles read in the tracker).

---

## r15 — installed 2026-12-20 08:33 IST — commit c7b4b85 — replaced r12 (aecdbba)

Proof: Claude folder wait-guard-r15 and Codex folder c7b4b85: 27 files equal commit c7b4b85 (also c61a48f). Installed time and the owner's yes from the conversation record, 12-20 08:33 ("Yes, of course. I want to see how it's going with our 15 and close all the old ones if we don't need them anymore."). r13 and r14 (below) have no installed copy, so everything in them first reached a user here: git log aecdbba..c7b4b85 lists 8 commits.

Added
- Standard PowerShell colon values are read: `Start-Sleep -Seconds:2` was blocked on r12 (PauseOfUnknownLength) and passes on r15; `-Seconds:60` is a long pause. (#142, 5eb9e7c)
- A shell function's pause is charged per call, also inside `$(f)` and backticks; recursion counts as unknown. Example: `f() { sleep 15; }; f; f; f` passed on r12 and is blocked on r15 (45 s); the function defined but never called, `f() { sleep 60; }`, was blocked on r12 and passes on r15 (probe). (#122, 76def76)
- The pass suite: 45 normal-work calls from a real session that a correct guard must allow (break/stall-suite/wg-stall-pass.json). (#89, 47b3179)
- Everything of r13 and r14 below.

Fixed (wrong blocks that stopped)
- `foreach ($i in 1..3) { Start-Sleep 5 }` (a loop over a short fixed list) was blocked on r12 (PauseInLoop) and passes on r15 (probe). (#135)
- PowerShell `Wait-Job -Job $j -Timeout 10` after `Start-Job { npm test }` was blocked as an endless follow and passes (probe). (#124 round 3)
- `ctx_execute` with `sleep 60` and `timeoutMs: 5000` was blocked and passes: the tool kills the call at its time limit (probe). (#136)
- A switch with three 20 s cases (only one runs) was blocked as 60 s and passes (probe). (#131)
- A polling loop that stops at a fixed 20 s deadline, with 1 s pauses and real work, was blocked and passes; its 60 s twin is still blocked (probe, test df29a68). (#130, #132)

Removed
- One old check was replaced on purpose: it expected the 20 s deadline loop above to be blocked (written for #77); it now expects a pass for 20 s and a block for the 60 s twin (df29a68, #130).
- Housekeeping beside this install (not guard behaviour): 31 old pull requests closed, content already in main (from the conversation record, 12-20 08:33).

Known limits accepted (from the conversation record, 12-20 08:14 to 08:37; written on PR #147 and #148)
- A for-loop variable named Bash leaks out of its loop (#121); `$j,$k = Get-Job` keeps the old job (#124); a `case await f():` label (#131); `timeoutMs` written as text "5000" counts as no limit (#136); a function defined inside `$(...)` is still seen after it (#122); nested `Start-Job` is not handled (#144).

---

## r14 — merged on main 2026-12-20 08:14 IST (PR #147) — commit 0208c11 — not installed

Proof of existence: commit 0208c11 "Merge r14 into main (PR #147)". No folder wait-guard-r14 exists. The record says: asked at 08:14 "Install r14 as the live guard?", no yes quoted, and r15 was installed instead (from the conversation record, 12-20 08:14 and 08:33).

Fixed (what reached users with r15)
- A loop that waits for a fixed clock deadline counts as one bounded pause (deadline plus the longest inner pause). (#130, #132, 1b370a7)
- Switch cases that end in break, return, throw or continue, and the two arms of a ternary, exclude each other: the longest branch counts, not the sum. (#131, ccb5397)
- `ctx_execute` `timeoutMs` is a hard time limit for shell, JavaScript, TypeScript and Python code alike. (#136, 4e927ad)
- The pass suite of 45 normal-work calls joined main. (#89, 47b3179)

Changed: the #77 check described under r15 (df29a68).

---

## r13 — merged on main 2026-12-20 08:04 IST (PR #146) — commit ec6161c — no installed copy found

Proof of existence: commit ec6161c "Merge the fix chain into main (r13, PR #146)". No folder wait-guard-r13 exists, and the record shows r15 replacing r12 directly (from the conversation record, 12-20 08:33); it also shows no install of r13.

Fixed
- PowerShell: waiting for a job that was started in the same command with real work is a join, not an endless follow. Round 3 also reads `-Job $var`, treats `Wait-Job -Timeout N` as a bounded wait, and knows `Start-ThreadJob`. (#124, 803790a)

Known limits accepted: `$j,$k = Get-Job` keeps the old job identity (#124).

---

## r12 — installed 2026-12-20 about 06:32 IST — commit aecdbba — replaced r10/r11

Proof: Claude folder wait-guard-r12 and Codex folder aecdbba: 27 files equal commit aecdbba (the commit is the merge of the #121 work into the #124 work, "for live trial r12").

Added
- A tool called by its bare name inside a script is read. Example: `await Bash({command:'sleep 60'})` passed before and is blocked on r12 (LongPause) (probe; before-state from the conversation record, 12-20 05:50). (#121, commit 8968cb8)

Fixed
- The first version of that fix made very deep loop nesting slow (40000 nested loops took 7.6 s; 100000 timed out). A flat lookup table removed it; the slowest call is 1.3 s (wiki handoff; from the conversation record, 12-20 06:16 and 06:31). (#121 round 2)

Removed: nothing found.

Known limits accepted: a for-loop variable named Bash leaks out of its loop (#121). Not done at install time: the full central test run and the second review of #121 round 2 (wiki handoff).

Owner's words (wiki handoff): "Put also the slowdown fix. We'll try it live." and "if the slowdown fix is not correct, we can just remove it or go back to the last version."
Records disagree: the live record says r12 was live at 06:32, the owner's line "install the new version R12" is stamped 06:36; the record says r12 replaced r10 and kept r10 and r11 for rollback, the handoff names r11 as the rollback.

---

## r11 — installed 2026-12-20 about 06:25 IST — commit 3430fc4 — replaced r10 (db0cfd0)

Proof: commit 3430fc4 "wip: #124 fix in progress (saved before PC shutdown)" exists (3 files). The handoff page names "wait-guard-r11 (3430fc4 = r10 + #124)" and the Codex folder 3430fc4 is in the list of folders deleted on 12-20 08:44 (from the conversation record, 12-20 08:44). The folder is gone, so its files cannot be compared. The record shows "Installing as r11" (06:25) but not a live check.

Fixed
- PowerShell `$a = Start-Job { npm test }; Wait-Job $a | Receive-Job` was blocked as an endless follow (a wrong block) and passes; a bare `Wait-Job -Id 1` stays blocked. Two extra conservative guards were added after a review (wiki handoff; from the conversation record, 12-20 05:50 and 06:25). (#124 round 1 and 2)

Removed: nothing found.

---

## r10 — installed 2026-12-20 about 05:42 IST — commit db0cfd0 — replaced r9 (3d5d6ba)

Proof: commit db0cfd0 exists (PR #120); the Claude folder wait-guard-r10 and the Codex folder db0cfd0 are named in the records and in the deletion list of 12-20 08:44 (from the conversation record); folders gone, files not compared.

Fixed
- The pause total forgot yesterday's log. Since #38 the state log is written per UTC day, and the pause total read only today's, so a chain across midnight was lost. Example: `sleep 20` at 23:59:40Z then `sleep 25` at 00:00:00Z: r9 allowed the second, r10 denies it (45 s over the 30 s wall) (from the conversation record, 12-20 05:42). (#118)
- Two 1 MB test files now size themselves under the guard's read limit, so they test reading speed again.

Removed: nothing found.

---

## r9 — installed 2026-12-20 about 05:26 IST — commit 3d5d6ba — replaced r8 (57a9efd)

Proof: commit 3d5d6ba exists (PR #119); Claude folder wait-guard-r9 and Codex folder 3d5d6ba are named in the records and in the deletion list of 12-20 08:44 (from the conversation record); folders gone, files not compared.

Fixed
- A script ending was taken as the delivery of its result, so the next Poll was denied while the result still waited. Seen live on r8 at 02:47Z. Now a script end never counts as a delivery: a Poll stays allowed after it until a Poll reply collected the result (at most 10 minutes). Example: a background script finishes and the next Poll was denied "nothing running" on r8; on r9 it is allowed, and the one after the result is delivered is denied (from the conversation record, 12-20 05:15). (#117)

Removed: the old rule "a REPL end writes a delivery" (from #4) was dropped (commit 3d5d6ba). Tests that pinned it were renamed with the issue number.

---

## r8 — installed 2026-12-20 about 04:43 IST — commit 57a9efd — replaced r7 (2f3c240)

Proof: records only. The Claude folder wait-guard-r8 and the Codex folder 57a9efd are named in the records and in the deletion list of 12-20 08:44 (from the conversation record, 12-20 04:43); folders gone, files not compared. Commit 57a9efd exists: the merge that closes claude/integration-1 (29 fix branches, merged 03:58 to 04:31). The conversation headers after midnight still show the 19th; the commits and the diary date it the 20th. git log 2f3c240..57a9efd lists 49 commits (38 fixes, 2 tests, 5 documents, 3 work-in-progress notes, 1 other).
Owner's words (from the conversation record, 12-20 04:42): "I don't understand what is going on. [...] install the new merge guard that we can use it with the bugs, with everything that he has I need something that is working until we solve this problem. I don't want to continue to use the old guard because it's blocking stuff."

Added (what the guard now catches)
- Pauses of consecutive calls add up to the same 30 s wall; calls less than 15 s apart are one chain. Example: three separate `sleep 25` calls in a row are blocked at the third (from the conversation record, 12-20 01:32). New file src/PauseLog.mjs. (#83, df98307)
- Waits hidden in small script files are read: `bash x.sh`, `node x.mjs`, `python x.py`, `make -f M target` (file up to 64 KiB). New file src/readers/ScriptFile.mjs. (#86)
- Waits hidden in built code: `await eval(atob(...))`, `new Function('return sleep(60000)')()`, `globalThis['sl'+'eep'](60000)`, `Reflect.apply(sleep, null, [60000])` (#78); indirect eval such as `window.eval(...)`, `(0, eval)(...)`, `eval.call(null, ...)` (#59); shell words made from echoed text or variables such as `$(echo sleep) 60`, `c=sleep; $c 60`, `echo 'sleep 60' | bash` (#79).
- Waits without the word sleep: `Atomics.wait`, `nc -l`, `timeout 60 yes`, `busybox sleep`, `Task.Delay(...).Wait()` are blocked; `curl -m`, `ping -w`, `ssh ConnectTimeout`, `flock -w`, `read -t`, `docker wait` leave a note only. (#80)
- `bunx`, `bun x`, `pnpm dlx`, `yarn dlx`, `npm exec`, `pnpx` are read as wrappers: `bunx sleep 60` passed with a note and is blocked. (#99)
- Endless programs run in the foreground with no short limit are blocked: `pnpm dev`, `python -m http.server`, `npx serve`, `node -e` with an uncleared interval, `cmd /c pause`, `Read-Host`, `less +F`. In the background or with a short time limit they still pass. (#85)
- `await new Promise(() => {})` and `await Promise.race([])` (an awaited promise nothing can settle) are blocked. (#84)
- A loop that only re-runs a probe with no pause (`while(true){ await curl ... }`) is a busy poll. (#81)
- A loop that spins on the clock until a deadline (`while (Date.now() < t) { n++ }`) counts as a pause of the remaining time. (#77)
- `wait-for-it.sh host:port -t 60` is read; git network time limits leave a note; `Start-Process ... -Wait` reads the program it starts. (#96)
- A Synapse shell status read of a job already seen ending counts as a Poll. (#35)
- A command or script over the 1 MiB read limit is denied as unreadable (before, a 1 MiB command that began with `sleep 60` passed). New station OversizedSource. (#22)
- More catches from the Codex pass: unbounded awaited interval polls (#23), PowerShell process exit waits (#28), a note for known readiness-waiter commands (#27), overlapping bare pauses count once (#9). Also `nodemon` run in the foreground leaves a note like `tsc --watch` (#25).
- A Poll may follow a Serena or Gitea call (746694c); a runner for Poll edge cases (421f269); a stall suite of 161 cases with its runner (#89); the replay tool now replays every guarded tool from the hook's own settings (#42) and judges every replayed call as its own caller (#114).
- Documents: ARCHITECTURE, INSTALLATION, VERIFICATION, MEASUREMENTS and reports/bugfix-gitea-2026-12-19.md.

Changed
- The state log is one file per UTC day, so it stops growing for ever (1,000,000 lines took 1,027 ms to read). (#38)
- The lists of slow and unknown calls keep only the first word of a call; before they kept up to 300 characters of the real command, which can hold a secret. (#39)
- A script that was started and never reported its end keeps Polls open 15 minutes, not 2 hours. (#34)
- The block reason of PauseInLoop says which case applied: "24 rounds × 5 s = 120 s reaches the 30 s limit" or "the number of rounds is unknown". (#75)
- Counted loops with fractional steps follow JavaScript's own float steps (`for (let i = 0; i <= 0.6; i += 0.1) await sleep(4500)` is blocked: it runs 7 times); a spent step budget never decides a block; a negative start or bound is read. (#61, #62, 23f5b9f)
- A script result nobody collected is delivered by the next Poll; in async REPL mode the script ends when it settles, not when it is sent. (#4, #49)

Fixed (wrong blocks that stopped)
- `./watch`, `scripts/watch` (a project script named watch) were read as the endless watch tool; they pass now, while `watch -n 5 ls` stays blocked (probe). (#12)
- A heartbeat timer that only prints progress while real work is awaited is no longer blocked. (#10)
- A timeout guard written as one awaited promise next to real work is a limit, not a pause. (#8)
- `run_in_background: "true"` (the text form the Bash tool accepts) counts as a background job. (#7)
- Hook events that start with a byte-order mark are parsed. (#21)
- A sleep with an invalid operand is an immediate failure, not a wait. (#3)

Removed
- The 2 hour allowance for a script that never ends (now 15 minutes), the undated state log (now one file per day) and the full command text in the slow and unknown lists (now the first word). Break tests that expected those old answers fail on purpose on r8 (from the conversation record, 12-20 04:51).
- Two old unit checks "NaN after the loop step cap" were replaced by design (from the conversation record, 12-19 23:37).

Known limits accepted
- "Spellings nobody writes by accident" (hidden names, a name built letter by letter) are outside the guard's job (#37; from the conversation record, 12-19 23:25 and 12-20 08:52).
- At install, on r8 itself: the stall suite of 161 cases gave OK 143, HOLE 13, WRONG-BLOCK 4 (the four were the q01 to q04 cases whose expected answers were then changed); holes were #80 (10 cases), #81, #86, #87 (from the conversation record, 12-20 04:55). On r12 the wiki handoff shows OK 147, HOLE 13, WRONG-BLOCK 0.
- Known defects of r8 found right after the install: results finishing just before midnight UTC were wrongly denied (fixed in r10, #118); a Poll right after a script end was wrongly denied (fixed in r9, #117); two 1 MB test scripts hung (the break tests; the reader limit work of #22).
Records disagree on the name: one session called this install "round 8"; the other "r8 = 57a9efd". Do not confuse it with the Codex branch "round-8" (build 609f71b, plan decisions D10 to D14, a station PollWithUndeliveredResult), which was never merged into main and never installed; the branch round-8 still exists (wiki work log).

---

## r7 — installed 2026-12-19 19:55 IST — commit 2f3c240 — replaced r6 (4aed2ab)

Proof: records only. The diary of 12-19 19:55: "Installed into a new folder ~/.claude/hooks/wait-guard-r7/ and changed settings.json"; the conversation record: 24 files, each file hash equal to the blob of commit 2f3c240; Codex got the same commit in ~/.codex/wait-guard/2f3c240 (from the conversation record, 12-19 19:55 and 20:00). Folders deleted 12-20 08:44, so not compared. Commit 2f3c240 exists in git. Owner: "review and install" (from the conversation record, 12-19 19:42).
The round 6 folder stayed as the fallback. The diary notes before installing: 19,735 real calls replayed, 26 of 26 direct probes of the new tools right, no regression.

Added
- Five more tools are checked, so a long wait through them is blocked: `ctx_execute` (code by language, background flag), `ctx_batch` (command list, pauses add up), Synapse `shell`, IDE `executeCode` and Synapse `browser_wait` (a table in src/config.json maps each to an existing reader). Example (from the conversation record, 12-19 19:55): `sleep 45` in ctx_execute, `sleep 60` in ctx_batch and `sleep 45` in the Serena shell were each blocked (LongPause); on r6 these tools were not covered by the hook's matcher (from the conversation record, 12-18 13:22). (8a72228)
- The clock, src/Clock.mjs: after a call ends, a call that ran 30 s or more is written to a list of slow calls; when it held a wait the guard could not measure, the guard answers "wait-guard: this call ran <n> s and held a wait the guard could not measure". An end event never denies. The first plan kept a START record per call (about 10 MB a day); it was replaced by a clock with no record (4ff8564, 9bca7af).
- The Codex adapter: the modes `--codex` and `--powershell`, stateless, PreToolUse only, and the inputs are not logged. Documents: PLAN-codex.md, CODEX-BEHAVIOUR.md, the 14-day measurement of Codex waiting. (2f3c240, c1937ad, 5714a26)

Fixed
- A counted loop with a boolean guard keeps its bounded retry count. (#2, 18357f0)
- Python while loops and inline timer durations are read; timers that keep a script's subprocess alive are counted. (7d63df1, 71676eb)
- `time.sleep(5 * 60)` passed as 5 s; `sleep $((1 << 2 + 3))` was worked out as 7; `ctx_execute` code in language bash was not read. (9bca7af)

Removed: no file was removed in git. The START-record clock of the first plan was dropped before this install.

Known limits accepted (Codex notes of the build, from the conversation record, 12-18 20:50)
- `sleep $((30 - 1 / 2))` passes; `sleep $((010 * 3))` is blocked (octal read as decimal); `sleep $(( $1 ))` treats $1 as 1; a signless `npm run dev &` goes to the slow list.
- Not measured at install: duration_ms on failed calls; the clock message for a noted long call was not seen live; the IDE tool was absent in that session.
Records disagree on "which commit is round 7": the branch round-7-doors-and-clock ends at 9bca7af; the installed commit is 2f3c240 (round 7 plus the Codex commits).

---

## r6 — installed 2026-12-18 19:56 IST — commit 4aed2ab — replaced r5 (kept as fallback, ~/.claude/hooks/wait-guard.mjs)

Proof: git has the commit 4aed2ab "Round 6 fix round 4" (12-18 18:48). The conversation record says the install was a copy of that commit into ~/.claude/hooks/wait-guard/ at 19:56 (from the conversation record, 12-18 19:56); the folder was deleted on 12-20 08:50, so the files were not compared. The owner's answer to board question 242 was "1" = "last fix, install, and build a clock" (from the conversation record, 12-18 19:45 to 19:50).
Git: 12 commits, 26 files changed, 2,628 lines added, 416 removed (4dee2aa..4aed2ab).

Added
- A new design, the owner's own picture: "a net, then a sorting machine". One wide net catches only calls with a sign of waiting; readers (shell, script) read what the call does; a belt of stations, each with one rule for one kind of action; and an unknown bin for what no station knows. (PLAN-round6.md, 880b879, 0b7f9a4)
- Stations: Poll belt PollWithRunningScript and PollWithNothingRunning; shell belt BackgroundJob, MentionOnly, EndlessFollow, BusyLoop, PauseInLoop, PauseOfUnknownLength, LongPause, ShortPause; script belt adds TimerAsLimit and LongInterval; UnknownBin.
- Every block ends with "[station: Name]"; `--explain` prints what the guard saw and changes nothing; the unknown bin writes one line (at most 20 per call, 1 MiB cap) to unknown.jsonl.
- 194 station checks (stations.test.mjs), written before the build and re-run by hand after each of four fix rounds.

Changed
- A pause in a counted loop passes when rounds times pause stay under 30 s in total. The owner's answer to question 239 (from the conversation record, 12-18 19:45 to 19:50): "calculate: under 30 seconds in total passes". Example: counted loops of 3 rounds of 1 s and of 10 rounds of 2 s pass (from the conversation record, 12-19 20:44 summary).
- A loop over a list, or a counted loop, is never a busy wait (d037d68, 7 checks from the replay of real calls).
- A note only for what can wait and cannot be measured (rule 12; 375f29d, 22bdba7). Rules 13 to 25 came from a second independent review (5fcb674, 4aed2ab). Pauses side by side (`Promise.all`) count once, as the longest.

Removed
- The round 5 single-file design (kept on disk as the fallback).
- The station PollAfterEnd, an extra rule ("one free Poll after every script ends") that the plan added by mistake: it contradicted the Poll rule and about 70 checks. It exists in the first build 0b7f9a4 and is gone in 0ba5222, before this install (from the conversation record, 12-18 16:20).
- The old rule "anything unplaced goes to the unknown bin" was narrowed to rule 12; `find -exec` and `docker exec` changed from a note to a block (from the conversation record, 12-18 19:57). The ".poll claim files" of the first build were marked for removal (not stated as done).

Behaviour (from the conversation record): on 28,772 distinct real calls the guard blocked 70 (50 clear waits, 19 short pauses in a loop it cannot count, 1 broken script), no crash; the attack round held 1,005 of 1,019 (r5: 853). Live check 19:56 to 20:03: `sleep 45` in a script was blocked, a 1 s pause passed, a lone Poll was blocked.

Known limits accepted: 14 open attacks state old rules; scope line of the plan: "The guard stops habits, not an agent that sets out to hide a wait" - rare spellings (`{sleep,60}`, `env -S`, a backtick in a PowerShell command word, a name built at run time) are out of scope (from the conversation record, 12-18 18:04 and 18:26).

---

## r5 — installed 2026-12-18 about 13:10 IST — commit 4dee2aa — replaced r4

Proof: the commit message of 4dee2aa (12-18 15:51, the first commit in git): "The hook as installed on 2026-12-18 (round 5 plus the 3-second pairing window), its 117 known-answer cases, and the four attack test files with their harness." Install hour from the conversation record (live check at 13:10); the installed file was deleted on 12-20 08:50, so not compared.

Added (from the conversation record, 12-18 13:22; git holds the resulting files)
- The log is append-only and each script START is paired with its END by the tool call id. This replaced the running counter of r4, which drifted (it sat at 2 to 4 with one script running, so lone Polls passed). A start that never ends expires after 2 hours.
- A 3 s pairing window: a script that finished in under 0.2 s ended before its own Poll was checked and the Poll was blocked wrongly.
- Reader fixes: scope of `setTimeout`, do-while and PowerShell brace loops, here-document redirection, the wrappers `bash -c`, `pwsh -Command`, `cmd /c`, `timeout D cmd`, `Promise.all`, `.exe` path names.
- A failure entry (PostToolUseFailure) for REPL and Poll in settings.json.
- 117 known-answer cases and four attack files with a harness (shell, scripts, state, garbage and speed) in break/.
Behaviour (live, 13:10): a lone Poll blocked; a Poll while a script runs allowed.

Known limits accepted (from the conversation record, 12-18 13:22 and 15:57)
- The attack round: 1,019 attacks, 853 held, 137 waits passed, 29 harmless calls were blocked; on 28,637 distinct real calls: 85 blocked, about 55 right, 22 to 25 short pauses in loops (a rule question), about 8 wrong.
- Not covered by the hook's matcher: ctx_execute, ctx_batch, Synapse browser_wait, Monitor, ScheduleWakeup, CronCreate, SendMessage (ctx_execute, ctx_batch and browser_wait became checked tools in r7; Monitor, ScheduleWakeup and Cron were decided not to be doors).
- When a script has ended and its result is not yet delivered, the Poll for it is blocked (seen twice).
Records disagree on the test count: the commit message and one record say 117 cases, another summary says 115 of 115.

---

## r4 — installed 2026-12-18 about 12:40 IST — commit not found — replaced r3

All from the conversation record, 12-18 12:40 to 13:22. "It is now on Codex's round 4 ... All 81 tests pass in place"; copied in by a script whose result the summary had not yet seen.

Added: the state keeps the time of the last script, a running count and the last 50 settled ids; Poll reply tags are parsed; strings and comments are masked; self-calling functions and loop bodies count as polling; `Atomics.wait` is blocked; 81 known-answer cases.
Fixed: a false block when one reply had no status line for a second running script.
Known limits accepted: the counter drift described under r5 (fixed there); a Codex review of the same hour found 16 points, every testable one held; slow spots: 27.75 s on a 700 KB event flood and 7.45 s on 100,000 digits against a 10 s hook limit, normal calls 37 ms.
Removed: nothing stated.

---

## r3 — installed 2026-12-18 12:35 IST — commit not found — replaced r2

From the conversation record, 12-18 12:40.
Fixed: one state file per caller (a key made from session id, agent id and transcript path). Before, agents shared the main session's id and reset each other's running mark, so their Polls were blocked wrongly ("all 28 agent blocks between 12:00 and 12:31 were false"; the same summary elsewhere says about 52, not reconciled).
Known limits accepted: it failed 4 of the 81 round-4 tests (red on purpose).

---

## r2 — installed 2026-12-18 12:00 IST — commit not found — replaced the interim build of 11:53

From the conversation record, 12-18 12:00 and 12:05: round 2 by Codex Astra 6.3, installed in ~/.claude/hooks, 73 known-answer cases, a PostToolUse entry for Poll added.
Added: a Poll is allowed only while a script is still running, and at most 10 minutes after the last script; a short sleep counts as waiting only inside a loop; new blocks: `ping -t`, `tail -f`, `Wait-Job`, `Get-Content -Wait`, `sleep infinity`, `rtk proxy sleep 60`; in scripts `setInterval` of 5 s or more, a `setTimeout` promise of 30 s or more, `sleep` of 30 s or more.
Behaviour: after a script had finished, a Poll was blocked ("[no recent pending REPL]"); a Poll for a running script passed. Allowed: background shell commands, `timeout 60 node x`, text that only mentions sleep.
Removed: the 6 s pairing window of v2 and the 10-minute interim build; "any loop anywhere counts as polling" of round 1; the Codex idea "block every Poll" was rejected ("Blocking such a Poll only gives me an empty extra turn").
Known limits accepted: the live proof at 12:00 did not show the Poll part working (Claude's own words, from the conversation record, 12-18 12:40).

---

## r1 — built 2026-12-18 11:45 IST, install not stated — commit not found

From the conversation record, 12-18 12:00 and 12:40: the first Codex Astra 6.3 round (11:45); it failed 16 of 73 known-answer tests. Faults: it blocked every Poll, counted any loop anywhere as polling, and counted `timeout 60 cmd` as a wait. Whether it was installed is not stated. The first brief to Codex was incomplete (Claude: "I owned that").

---

## Before r1 — 2026-12-18 11:27 to 11:53 IST

Git has nothing before the r5 snapshot 4dee2aa (12-18 15:51); the early commits were rebuilt as orphan commits and force-pushed so that user-name paths would not go public (old commits 22edee6 and 2e4f70f kept only locally; from the conversation record, 12-18 16:40). Everything below is from the conversation record.
- v1, 11:27, installed in the user settings, 18 of 18 tests. The owner: "stop active waiting !1" and "create a script that check if you are active waiting or not and telling you to stop if you do". It blocked a lone Poll, a script `sleep` of 30 s or more, a sleep inside a loop, a timer loop, a shell `sleep` of 30 s or more, `Start-Sleep`, `timeout /t` and a while-sleep loop, with the text "this is active waiting ... background work wakes you ... write one short status line and end the turn". It read the last 600 KB of the transcript and failed open. It was wrong both ways (it let a lone Poll through and blocked an automatic one), so reading the transcript was dropped.
- v2, 11:34: a small state file (%TEMP%\wait-guard\<session>.json); a Poll was allowed only within 20 s after a script (later a 6 s pairing window); 21 of 21 tests. The records disagree on the hour (11:33, 11:34, 11:35).
- Interim build, 11:53: a Poll allowed for 10 minutes after a REPL; replaced by r2.

---

## Not found

- Commits of r1, r2, r3 and r4: no record names a commit and git starts with the r5 snapshot 4dee2aa (12-18 15:51). Older commits 22edee6 and 2e4f70f exist only locally according to the record; I did not look for them.
- Whether r1 was ever installed: the record is silent. The names "r1" to "r6" are not used by any record; the records say "round 1" to "round 6". The first record that uses an r<N> folder name is wait-guard-r7.
- The installed files of r5, r6 and r7 to r11 cannot be compared with git: the folders were deleted on 2026-12-20 08:44 and 08:50. r5 is proven by the commit message of 4dee2aa, r6 and r7 to r11 by records (diary, wiki handoff, conversation record) plus the existing commits.
- Install hours that are approximate or disagree: r5 (live check 13:10, patch 13:22), r8 to r11 (the conversation headers after midnight are still dated 12-19), r12 (06:32 against the owner's line stamped 06:36), r16 (about 08:40), r20 (15:55 against 15:57). r11 was named "Installing as r11" but no record confirms it went live.
- The owner's words for each install: no explicit "yes" is quoted in the records I read for r9, r10, r11, r17 (the record says "I switched to r17 without asking you this time"), r18, r19, r20, r21. Quoted: r7 ("review and install"), r8 (04:42), r12 ("install the new version R12"), r15, r16 ("install R16"), r22 ("yes"). r23: no page or diary entry for it exists yet; its hour (20:46) is from the task text, the contents are proven by the folder hashes.
- r13 and r14: no installed copy exists (no folder wait-guard-r13, wait-guard-r14, or Codex folders ec6161c, 0208c11). The record says r14 was never installed live; for r13 it only shows no install.
- The Codex branch "round-8" (build 609f71b, PollWithUndeliveredResult station): not part of main; known only from the conversation record; not read in git.
- Not read in full: docs/ARCHITECTURE.md, INSTALLATION.md, VERIFICATION.md, MEASUREMENTS.md (only searched for version labels), PLAN-round6.md, PLAN-round7.md, PLAN-codex.md, CODEX-BEHAVIOUR.md, reports/bugfix-gitea-2026-12-19.md, the research pages of the wiki, the diary before 12-19 except filtered lines, and settings.json (so I do not know which copy the hooks point at now).
- Tickets that appear in no commit (#37, #87, #119, #120, #125, #126, #129, #134, #140, #141, #143, #145, #165) were checked only by their titles in the tracker; their bodies and comments were not read.
- Test counts per version are not given for every version; the numbers that are given come from commit messages, the wiki and the records.
