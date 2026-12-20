# Gitea bugfix report — 2026-12-19

Scope: the 51 open reports read at the start of this pass, on `codex-adapter`. No worktree was created, no branch was merged or pushed, and no installed hook was changed. All supplied commands were synthetic classifier input; pauses and watcher commands were never executed. No independent reviewer was used.

Result: 11 reports resolved in this pass, 5 already-correct reports verified, 35 reports not fixed or not verified. The 11 resolutions include documentation and tracker corrections; they are not 11 new classifier defects.

## Fixed or resolved

| Issue | Failure and cause | Change | Before / after and running-software proof |
| --- | --- | --- | --- |
| #21 — FIXED | BOM-prefixed JSON bypassed classification because JSON.parse threw. | Strip only a leading BOM. `c35ad33`. | Two regression failures before; 261 station checks passed afterward. Five direct hook calls covered original Bash input, new PowerShell input, 30-second boundary, malformed JSON, and mention-only data. |
| #3 — FIXED | An invalid decimal GNU sleep suffix became an unknown-duration pause and was denied. | Represent immediate command failure as zero duration; retain the fact so unbounded loops still block. Restore the original timing assertion. `07c692c`. | Two new regressions failed before; 267 station and 130 end-to-end checks passed afterward. Seven direct hook calls covered the 100000-digit original, new multi-operand failure, invalid sleep in a loop, 30 seconds, an unknown variable, hex input, and a short valid unit. |
| #49 — FIXED in source | END removed running-state evidence even when an earlier Poll had returned before the result settled. | Record successful COLLECT events and retain matched results crossing the latest collection for ten minutes. Compare timestamps and ignore repeated END events. `d65694f`. | Original event sequence denied before the fix. Afterward: 28 Poll cases / 98 hook calls, 267 station checks, 130 end-to-end cases. Eleven additional direct events covered interruption, result delivery, exact expiry and +1ms, idle caller, consumption, and duplicate completion. Live Claude host delivery was not measured. |
| #23 — FIXED | Short intervals passed even when used for an unbounded awaited foreground poll. | Retain executor resolver identity; distinguish direct/unconditional resolution from unknown conditional polling. `c5f2048`. | Two original regressions failed before. Neighbor tests caught two intermediate false denials, corrected before commit. Final 273 station and 130 end-to-end checks passed. Six direct workflows covered original poll, fresh readiness poll, standalone 4999/5000ms boundary, direct resolver, and a race with work. |
| #9 / D12 — FIXED | Definitely bare short asynchronous pauses were summed despite overlapping. | Count their longest duration beside the awaited total. Ambiguous expressions, loops, members, and blocking waits remain conservative. `25fb72a`. | Two D12 regressions failed before; 279 station and 130 end-to-end checks passed after. Seven direct workflows included original one-minute denial, overlapping short calls, fresh overlap, 30 seconds, awaited totals, member calls, and Atomics. D12 still denies a single bare one-minute pause. |
| #28 — FIXED | PowerShell WaitForExit was absent from signs and method parsing. | Recognize the method and its balanced millisecond argument through existing pause stations. `30604ae`. | Five regressions failed before; 285 station and 130 end-to-end checks passed. Seven direct hook calls covered omitted limit, fresh process name, 30000, 0, -1, 1500, and a quoted mention. Numeric semantics checked against Microsoft Process.WaitForExit documentation. |
| #27 — FIXED with note outcome | Known readiness utilities silently passed without diagnostic evidence. | Route direct/npx wait-on, wait-port and wait-for-it calls to UnknownBin. `9a2ae9b`. | Three regressions failed before; 291 station and 130 end-to-end checks passed after. Seven direct hook workflows covered direct/npx calls, flags, a bounded call, package installation, data mentions, and background use. The issue allowed a note; no timeout or endlessness was guessed. |
| #41 — FIXED assertions; broad runners remain red | Five attack assertions contradicted the approved cumulative-wait rule. | Strengthen expected decisions to deny for independently calculated totals of 100000s, 25000s, 30s, 20000s and 65s. Keep the non-awaited D12 case allowed. `a42223c` (`wip:`). | All five targeted assertions failed in the original runners, then passed after correction. Seven direct hook workflows passed within 53–282ms. Broader contract runner still reports 2 unrelated stale failures / 512 holds; script runner 4 stale failures / 166 holds. These runners are not green. |
| #47 — FIXED documentation | README included a personal name and omitted a recorded host verification. | Remove the name and attribute the historical live result to the work-board reply dated 2026-12-19 04:54 UTC. Correct the earlier erroneous #3 explanation. `75a4b5f`. | Read the original lines and the actual board card/reply, then reviewed the changed text and diff. No new host enforcement was claimed. |
| #36 — FIXED documentation | Installation guidance lacked the explicit agent rule for collection outside hook coverage. | Require completion events or the board listener instead of repeated write_stdin collection. `f85e6a1`. | Reviewed the existing boundary and final guidance. This does not add host events or claim adapter enforcement for write_stdin. |
| #48 — RESOLVED tracker | GitHub issue 2 remained open after its existing fix. | Reverified and closed GitHub issue 2 and Gitea #48. No new code. | Four direct hook workflows passed: original 16 × 500ms guarded loop, fresh long retry, exact 30-second boundary, and short neighboring pause. Existing fix: `18357f0`. |

## Already correct; no duplicate fix

| Issue | Evidence |
| --- | --- |
| #2 | Nine two-second pauses total at most 18 seconds; an early break only shortens this. Direct reported braced-loop input allows, as approved. The stale assertion was corrected in earlier `23f5b9f`. |
| #40 | Five direct hook calls proved invalid/empty/nonfinite clock overrides fall back to a finite current timestamp, while a valid override is preserved exactly. Already fixed in HookEvent. |
| #51 | Unmatched MCP completion does not open Poll. Existing `421f269` fix reverified against source and installed hook. |
| #52 | Duplicate MCP completion does not renew an expired window. Same existing fix reverified. |
| #53 | Installed hook correctly records in-flight Serena calls. Source and installed hook each passed nine direct events covering idle, in-flight, completion, duplicate and unmatched behavior. No installed files were changed. |

## Not fixed / not verified

| Issue | Outcome and reason |
| --- | --- |
| #1 | NOT VERIFIED: its independent-review and live-host acceptance criteria remain incomplete. #2 and #3 source outcomes are documented above. |
| #4 | NOT VERIFIED: source Poll cases pass, but no live Claude host collection was observed in this session. |
| #5 | NOT REPRODUCED: fresh mention-only input passes; existing investigation found actual waits or invalid JavaScript in the historical examples. No exact remaining input supplied. |
| #7 | NOT FIXED: host coercion of string/number background flags is unmeasured. Accepting them without evidence could exempt foreground work. |
| #8 | NOT FIXED: cancellation and useful-work resolution in the clearTimeout promise require further static analysis. No blanket cleared-timer exemption was added. |
| #10 | NOT FIXED: heartbeat exemption conflicts with the current >=5-second interval rule; no approved exception established. |
| #11 | NOT FIXED: the report leaves unrelated member sleep versus real sleep ambiguous; exempting all members recreates #54. |
| #12 | NOT FIXED: a local executable name alone cannot establish one-shot versus watcher behavior; policy remains undecided. |
| #22 | NOT FIXED: above-1MiB policy remains explicitly undecided. No unsafe partial-prefix parsing added. |
| #24 | NOT FIXED: D13 evaluated-string support requires a real-history no-false-block gate. This synthetic-data pass did not satisfy it; separate round-8 code was not copied. |
| #25 | PARTIAL EVIDENCE ONLY: tsc/jest --watch already produce notes; nodemon server.js has no sign. Further required Serena code access stalled and was canceled. |
| #26 | POLICY OPEN: npm run watch:css already produces an UnknownBin note; the issue leaves stronger denial by task name undecided. |
| #29 | NOT FIXED: piped executable text is noted, not parsed from producer output. A correct fix needs constant-output propagation with quoting/filter/expansion handling. No blanket pipe denial added; required Serena access stalled. |
| #30 | NOT FIXED: process launch/readiness timeout scope remains undecided; no blanket startup timeout denial added. |
| #31 | NOT FIXED: Monitor may be legitimate completion-driven waiting; the issue explicitly requests a scope decision. |
| #32 | DOCUMENTED LIMIT: following script files would add filesystem-reading behavior beyond supplied-text classification. No real files were read to infer waits. |
| #33 | POLICY OPEN: existing tests explicitly require a note for browser_wait without a timeout. No assertion changed to invent denial policy. |
| #34 | POLICY OPEN: abandoned and genuinely long-running starts cannot be distinguished without lifecycle evidence. No arbitrary shorter expiry chosen. |
| #35 | POLICY OPEN: status/cancel operations are intentionally ignored. No collection cadence contract or new polling state machine invented. |
| #37 | BY DESIGN: report explicitly says dynamic/unusual spellings are outside scope and not planned for a fix. |
| #38 | POLICY OPEN: safe retention/rotation must preserve concurrent state. No real logs truncated, deleted or rewritten. |
| #39 | POLICY OPEN: local diagnostic text retention is undecided; no real diagnostic text was read, printed or deleted. |
| #42 | NOT FIXED: hardcoded four-tool replay omits five doors. Its old default reads real transcripts and writes a shared result. A safe synthetic fixture/root/output path is required before running it; subsequent required Serena access stalled. No real transcript replay performed. |
| #43 | NOT VERIFIED: needs actual host delivery of the noted-long-call context message, not synthetic response construction. |
| #44 | NOT VERIFIED: needs a real PostToolUseFailure schema observation. No actual failed-host duration field was measured. |
| #45 | BLOCKED: mcp__ide__executeCode is unavailable in this tool inventory. |
| #46 | OWNER ACTION: already-published content and remote-history rewrite require a publication decision; no push/merge/rewrite performed. |
| #50 | NOT VERIFIED at host level: source and installed synthetic workflows pass, but live Claude MCP-result collection was not observed. |
| #54 | SEPARATE BRANCH: reported round-8 regression does not reproduce on this branch; awaited members still deny after #9. Other worktree untouched. |
| #55 | SEPARATE BRANCH: PowerShell 1kb/60L and hex guards deny on this branch; separate round-8 code untouched. |
| #56 | SEPARATE BRANCH: invalid sleeps in unbounded loops deny here before and after #3; its fact is retained rather than dropped. |
| #57 | SEPARATE BRANCH: #49's successful COLLECT path handles five response shapes here. Failed Polls deliberately do not consume results, per approved rule. Other worktree untouched. |
| #58 | SEPARATE BRANCH: duplicate script END cannot rearm source delivery after #49; regression sequence passes. Other worktree untouched. |
| #59 | NOT FIXED: member eval passes, reproduced directly. D13's prerequisite direct-eval implementation and release gate are not satisfied on this branch. |
| #60 | NOT VERIFIED at host level: both synthetic append-order permutations pass after #49; actual host scheduling was not measured. |

## Limits and handoff

Required Serena source search stopped responding for several minutes and was canceled. No alternate code-reading/editing tool or private MCP service was used to bypass that requirement. This blocked further parser, replay and stale-assertion work. Final station/end-to-end/Poll verification is recorded in the accompanying Gitea comments and REVIEW.md; the broad adversarial runners remain red as described above.

Reports #61 and #62 appeared in the tracker during this pass and were not part of the initial 51-report snapshot. They were noticed but not modified here. Pre-existing untracked `research_notes/` and REVIEW.md were not committed. Gitea reports were updated individually; unresolved reports were left open.
