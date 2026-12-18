# How Codex waited and revisited work

**Measured window** — 4 December 2026 at 19:52:40 UTC through 18 December 2026 at 19:52:40 UTC, exclusive. The cutoff is the request for this audit. It excludes the audit itself.

**Measured.** 12 of 11,055 command records met the narrow waiting rule (0.109%). The largest repeated waiting pattern was outside shell commands. A tool cell returned no data 1,638 times after an earlier empty return on the same cell. There were 672 repeated read, list or search operations with unchanged nonempty results.

**Interpretation.** Empty returns and duplicate output identify places to investigate. The logs do not establish how many calls were unnecessary. A long build, collecting its result, and time spent doing other work are different activities. No dollar cost, free-time guarantee or exact avoidable token count can be recovered from these records.

## What was measured

**Measured.** All 394 local rollout JSONL files were scanned under the Codex sessions directory. 391 had at least one event in the window. File dates present in December were 13, 14, 15, 16, 17, 18. No observations were imputed for missing dates. Active, interrupted and child sessions are included. Archived sessions outside that directory are excluded.

| Measured quantity | Value |
|---|---|
| Unique response usage records | 50,276 |
| Input tokens, including cache hits | 6,443,783,440 |
| Cached input tokens | 6,384,629,968 |
| Output tokens, including reasoning counted by the host | 11,079,226 |
| Total recorded tokens | 6,454,862,666 |
| Total excluding cached input | 70,232,698 |
| Distinct turn IDs with usage | 1,074 |
| Turns with a command, tool operation or paired wait | 849 |
| Shell command items | 5,016 |
| Context execution items, including batches | 6,039 |
| Outer tool calls, including orchestration | 56,336 |
| Commands, reads, lists, searches and images in the navigation denominator | 53,065 |

**Method.** A task here is one logged turn ID. A request can span several turns and agents. A command is a completed CommandExecution item or a context-mode execution or batch item. A batch counts once. Nested shell lines are not separate commands. The outer orchestration calls form a different denominator. The analysis used event timestamps, item IDs and line positions. It did not execute recorded commands. Only aggregate data and source locations are included.

**Token attribution is an estimate.** Counts come from usage on unique token_usage_record response IDs. Cumulative counters were excluded. For a completed operation, use the preceding usage row in that turn. For a wait request, use the following usage row. This approximates the response that issued the request. Parallel tools can share one response. Each row counts each response once. The last column sums all usage in affected turns once per turn. These are surrounding costs, including productive work. Rows overlap. Never add them. Cached input is included in total tokens. Cache reads and generated tokens do not have the same price.

**Timing.** Command seconds use logged item duration. Control seconds use the elapsed time between a call ID and its output. These are sums of elapsed intervals across agents. Intervals can overlap. A mixed command has no separate stopwatch for its delay. The estimates below never assign its full duration to idle time.

## Waiting

**Measured classifications.** The narrow rule includes a standalone numeric delay, compiler-gate polls with an explicit busy result, readiness-only probes and a repeated unchanged status check. It includes short, legitimate readiness waits. A wider screen detects both loop and delay syntax plus a process, file or readiness signal. The same command can contain unrelated syntax or launch and exercise a real application. Process-wait mentions and the broader loop screen are reported separately.

| Measured class | Calls | Seconds | Linked tokens¹ | Less cache¹ | Output¹ | Turns | All tokens in turns |
|---|---|---|---|---|---|---|---|
| Pure delay | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 |
| Start-Sleep syntax | 66 | 2,069.34 | 9,975,979 | 34,216 | 9,642 | 10 | 956,400,537 |
| sleep syntax | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 |
| timeout syntax | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 |
| Python time.sleep syntax | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 |
| Compiler queue, busy result | 2 | 482.23 | 255,259 | 332 | 94 | 1 | 187,406,289 |
| Only readiness probes | 4 | 13.67 | 542,850 | 4,370 | 966 | 2 | 100,127,796 |
| Unchanged checks | 6 | 1.57 | 890,870 | 6,110 | 1,129 | 5 | 545,127,586 |
| All strict commands | 12 | 497.47 | 1,688,979 | 10,812 | 2,189 | 8 | 832,661,671 |
| All loop candidates | 271 | 4,322.88 | 39,453,854 | 169,932 | 47,728 | 15 | 1,363,022,978 |
| UI or startup with loop | 254 | 2,371.54 | 37,234,023 | 161,950 | 45,490 | 11 | 1,227,779,576 |
| Build gates with loop | 12 | 1,708.19 | 1,752,723 | 2,667 | 1,227 | 3 | 401,082,800 |
| Process wait mentions | 87 | 7,236.09 | 12,981,887 | 122,648 | 11,939 | 12 | 1,043,231,325 |
| Mixed delay | 1 | 3.36 | 46,031 | 729 | 109 | 1 | 6,381,713 |
| First empty cell return | 1,276 | 7,897.89 | 159,304,810 | 1,097,758 | 68,406 | 241 | 4,256,193,212 |
| Later empty returns | 1,638 | 8,119.13 | 179,513,440 | 1,005,813 | 84,010 | 173 | 3,310,811,729 |
| Empty stdin return | 43 | 586.79 | 5,652,177 | 31,461 | 4,516 | 21 | 241,652,887 |
| Agent deadline elapsed | 52 | 2,831.41 | 7,963,571 | 26,338 | 5,530 | 19 | 376,088,131 |
| Agent message received | 59 | 1,990.14 | 10,106,354 | 39,940 | 9,408 | 30 | 535,334,238 |
| Empty controls | 3,009 | 19,435.22 | 352,196,675 | 2,157,708 | 162,052 | 262 | 4,402,023,285 |
| Strict and empty | 3,021 | 19,932.69 | 353,756,363 | 2,168,384 | 164,200 | 263 | 4,418,504,469 |

Rows marked syntax include mixed work, command text or examples. They can overlap with one another. The timeout row looks for the Windows /t form. The pure delay rule also recognizes numeric timeout commands.

¹ The usage counts are measured. The association with a call is estimated. A zero means no match to this rule. The scan accepts sleep, Start-Sleep and timeout with a literal duration as standalone delays. It distinguishes process waits from a timeout used as a deadline. An unchanged check requires equal command and nonempty output, success both times, the same turn, at most five minutes between results, and no intervening recognized write. Examples of eligible checks include process, file, health and Git status queries.

A cell is one asynchronous tool invocation. Empty means the tool reported it was still running with no output. The first empty return is separated from subsequent empty returns on that cell in the same turn. An empty stdin check required an empty input and an output showing an open session with no data. Agent timeouts and successful notifications are separate. A single blocking call can be a valid way to receive an event.

| Measured waiting signal | Calls or tokens | Share of stated base |
|---|---|---|
| Narrow commands / commands | 12 | 0.109% |
| All loop candidates / commands | 271 | 2.451% |
| Empty controls / outer tool calls | 3,009 | 5.341% |
| Narrow linked tokens / all tokens | 1,688,979 | 0.026% |
| Empty return linked tokens / all tokens | 352,196,675 | 5.456% |
| Union of both token sets / all tokens | 353,756,363 | 5.480% |
| Union excluding cache / all excluding cache | 2,168,384 | 3.087% |

Each # represents five percentage points. A + marks the remaining fraction. Numeric percentages use the exact counts.

~~~text
Narrow commands / commands              +................... 0.109%
Loop candidates / commands              +................... 2.451%
Empty controls / outer calls            #+.................. 5.341%
Waiting signals / total tokens          #+.................. 5.480%
Cache hits / total input                ###################+ 99.082%
~~~

**Likely target, inferred.** Names come from the launching command or cell text, in order of build, test or browser, server, agent, tracker, code, Git, process and file signals. The compiler gate and readiness probes have stronger direct evidence. An agent deadline identifies the agent channel. Unknown means the code wrapper did not expose the target. A target label does not prove that the target itself was stalled.

| Inferred target | Narrow commands | Empty controls | Combined seconds | Linked tokens¹ |
|---|---|---|---|---|
| agent | 0 | 90 | 2,925.82 | 9,528,085 |
| build | 4 | 282 | 2,394.87 | 34,509,971 |
| code | 0 | 680 | 4,226.69 | 78,266,490 |
| file | 1 | 59 | 151.38 | 6,956,183 |
| git | 0 | 54 | 309.68 | 4,012,332 |
| process | 2 | 51 | 262.53 | 5,562,769 |
| server | 4 | 62 | 256.91 | 8,791,976 |
| test | 1 | 1041 | 4,839.47 | 122,605,402 |
| tracker | 0 | 23 | 44.32 | 2,128,930 |
| unknown | 0 | 667 | 4,521.03 | 83,121,972 |

**Documented.** The [Codex hook guide](https://learn.chatgpt.com/docs/hooks) says a background hook can return context to an active turn. After the turn ends its output waits for the next user turn. It cannot start a turn. The [configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference) defines notify as an outgoing command that receives a JSON payload. It does not promise to resume an idle session. A later write_stdin check does not cause another PreToolUse event.

**Observed.** There were 59 paired agent waits with a non-timeout result and 52 with a timeout, excluding interrupted calls. This session received agent completion messages and tool completion notifications. The logs do not establish that a notify program ran, that an idle session restarted, or that any mode was free of charge. Use a live event wait for agent work and a single board listener for owner input. Do not issue repeated short status requests.

## Wandering

**Measured proxies.** A repeated request needs the same operation, arguments and nonempty successful result within one turn. Session routing and answer-size options are ignored. A path revisit can read different lines. Read operations include symbol lookups and file reads. A read in a multi-action command may be classified under that command’s main action. An outside signal means a different working directory outside the recorded root, an external path argument, or an absolute Windows path in a command. A path can simply name a compiler or an evidence file. Rule and skill references and known writes are excluded from the outside-only candidates. A candidate combines the remaining outside signals with unchanged read, search or list results. A tool can count in multiple rows.

| Measured signal | Items | Turns | Share of navigation base | Linked tokens¹ | Share of all tokens¹ |
|---|---|---|---|---|---|
| Repeated identical reads | 572 | 109 | 1.078% | 43,416,643 | 0.673% |
| Repeated identical lists | 80 | 30 | 0.151% | 5,671,044 | 0.088% |
| Repeated identical searches | 20 | 12 | 0.038% | 1,969,486 | 0.031% |
| All three | 672 | 120 | 1.266% | 50,374,198 | 0.780% |
| Adjacent subset | 21 | 16 | 0.040% | 2,391,777 | 0.037% |
| Same path again | 7,325 | 563 | 13.804% | 468,320,629 | 7.255% |
| Outside signals | 1,696 | 299 | 3.196% | 140,921,402 | 2.183% |
| All candidates | 1,510 | 187 | 2.846% | 144,521,391 | 2.239% |
| Command subset | 832 | 87 | 1.568% | 94,060,659 | 1.457% |
| Read subset | 639 | 133 | 1.204% | 46,687,361 | 0.723% |

~~~text
Unchanged repeats / navigation          +................... 1.266%
All candidates / navigation             +................... 2.846%
Command candidates / commands           #+.................. 7.526%
Read candidates / reads                 +................... 2.459%
Candidate tokens / all tokens           +................... 2.239%
~~~

**Measured.** 154 sessions have a first candidate. 72 have a first command candidate. The appendix gives the first event and its preceding operation. When a candidate is a required dependency, the task link is real even if the path lies elsewhere. The first actual departure from a goal is **unknown**. A necessary dependency or changed context can justify another read. No token in this table is asserted to be wasted solely because of its directory or its matching hash.

## What preceded the extra work

**Measured.** A task brief was recoverable for 230 of the 849 active task IDs in this analysis. The two brief rows below use only that subset. They screen the first captured user text. No brief was invented for a delegated or resumed turn. For the other rows the base is all active task IDs. Brief examples point to the turn start. Other examples point to a matching operation.

| Signal | Turns | Base share | With candidate | Example file and line | Evidence |
|---|---|---|---|---|---|
| Broad wording | 87 | 37.826% | 48 | rollout-2026-12-13T09-52-31-01a26e63-879f-76c2-a864-b68b1ade231a.jsonl:2 | Guess. Phrases such as “fix all bugs” can expand scope. They do not establish an unclear brief. |
| No explicit stop marker | 99 | 43.043% | 50 | rollout-2026-12-13T09-52-31-01a26e63-879f-76c2-a864-b68b1ade231a.jsonl:2 | Guess. No selected stop or acceptance phrase was found. Natural language can express completion another way. |
| Instructions and setup | 553 | 65.135% | 165 | rollout-2026-12-13T15-37-15-01a26f9f-2f71-7803-8937-5f701f17d096.jsonl:180 | Proven setup activity. Instruction, skill or project activation calls occurred. Whether every one was required is unknown. |
| Location discovery | 352 | 41.461% | 114 | rollout-2026-12-13T22-35-40-01a2711e-4ac2-7773-84fa-cee151873d5c.jsonl:36 | Guess. A path or command locator was used. This can also check an expected installation. |
| Retry after failure | 145 | 17.079% | 85 | rollout-2026-12-13T21-08-50-01a270ce-c9d5-75e2-a8d4-e285d2a005ba.jsonl:547 | Proven retry sequence. The same operation and input followed an earlier failed attempt. The reason for trying again is inferred. |

Brief markers included broad continuation language, all issues or tasks, and “keep going”. Stop markers included stop, finish, until, done when, success or acceptance criteria, and equivalent selected Hebrew words. Matching is lexical. Path discovery includes find_file, Test-Path, Get-Command, recursive listing and related locate operations. A failed operation has an error status, a nonzero exit or a recognized error response. Counts show co-occurrence. They do not prove a causal effect.

**Measured.** 1,775 setup and instruction references, 1,688 location probes and 484 repeated requests after a failure were recorded. 50 of those retries were also navigation candidates. An error may require a retry. A rule may require setup.

## Three places to reduce token use

**Estimate.** The ranking compares three actionable signals by linked total tokens. It is not a forecast of savings. Productive recovery, shared context and cache hits remain included. The proposed changes are recommendations.

| Rank and signal | Linked tokens¹ | Share | Excluding cache¹ | Concrete change |
|---|---|---|---|---|
| 1. Empty returns | 352,196,675 | 5.456% | 2,157,708 | Wait for a completion message once. Do not ask the same unfinished cell for an empty update. Keep the board listener as the final blocking command when waiting for the owner. |
| 2. Identical requests after failure | 59,720,356 | 0.925% | 380,039 | Require a changed prerequisite, corrected input or a named transient error before a retry. Preserve the error and next action in the handoff. |
| 3. Identical reads, lists and searches | 50,374,198 | 0.780% | 589,769 | Keep a per-task index of path, range, query and last edit. Reuse unchanged results until the file changes or a new question requires another range. |

~~~text
Empty returns                           #+.................. 5.456%
Identical requests after failure        +................... 0.925%
Identical reads, lists and searches     +................... 0.780%
~~~


## Audit appendix

**Measured locations.** References use one-based JSONL lines. The session index maps local file names to short row IDs. Task labels use the first logged line for that turn. No account names, command bodies, private answers or tool output are included. In the previous-operation column, ! marks an error. The previous operation is the preceding substantive tool record in that file. Control, reasoning and chat messages are skipped.

<details>
<summary>Session index and first possible departure for each session</summary>

| ID | Rollout file | First candidate | Previous | First command candidate | Previous |
|---|---|---|---|---|---|
| S001 | rollout-2026-12-13T09-52-31-01a26e63-879f-76c2-a864-b68b1ade231a.jsonl | 60 shell (read) | 59 shell | 60 shell (read) | 59 shell |
| S002 | rollout-2026-12-13T09-53-34-01a26e64-923c-7b70-842c-b9f8add47b8c.jsonl | — | — | — | — |
| S003 | rollout-2026-12-13T09-53-46-01a26e64-c114-73a1-b168-b2a4ab32867b.jsonl | 50 shell (read) | 49 shell | 50 shell (read) | 49 shell |
| S004 | rollout-2026-12-13T09-54-25-01a26e65-5a2f-7ca2-a0df-ac9859cf6b14.jsonl | — | — | — | — |
| S005 | rollout-2026-12-13T11-35-58-01a26ec2-3d72-7c33-97c7-755a8858b9b9.jsonl | — | — | — | — |
| S006 | rollout-2026-12-13T11-37-14-01a26ec3-7a57-7920-9d21-bdcf43b147e9.jsonl | — | — | — | — |
| S007 | rollout-2026-12-13T11-37-25-01a26ec3-a704-7230-83ee-850e857e3004.jsonl | — | — | — | — |
| S008 | rollout-2026-12-13T11-37-36-01a26ec3-ceee-7543-a6ff-0f40ee4fbfe1.jsonl | — | — | — | — |
| S009 | rollout-2026-12-13T13-01-53-01a26f10-f211-79a1-a4ab-f96fbbeef65e.jsonl | — | — | — | — |
| S010 | rollout-2026-12-13T13-02-42-01a26f11-b831-7112-95ff-81cda5cd43a5.jsonl | — | — | — | — |
| S011 | rollout-2026-12-13T13-07-42-01a26f16-4e07-7cb2-bef2-2bd117dd3f3f.jsonl | — | — | — | — |
| S012 | rollout-2026-12-13T13-08-27-01a26f16-fe03-7021-a187-9d1269cfe709.jsonl | — | — | — | — |
| S013 | rollout-2026-12-13T13-08-45-01a26f17-4420-72c3-ba99-175058eccaf3.jsonl | — | — | — | — |
| S014 | rollout-2026-12-13T15-37-15-01a26f9f-2f71-7803-8937-5f701f17d096.jsonl | 180 shell (read) | 127 shell | 180 shell (read) | 127 shell |
| S015 | rollout-2026-12-13T15-38-28-01a26fa0-557b-7730-9988-71312d78522b.jsonl | — | — | — | — |
| S016 | rollout-2026-12-13T15-38-39-01a26fa0-8155-7cf0-94b0-6a4936fefca8.jsonl | — | — | — | — |
| S017 | rollout-2026-12-13T15-38-50-01a26fa0-acab-77c2-b25d-3ce9eebb0d94.jsonl | — | — | — | — |
| S018 | rollout-2026-12-13T16-05-24-01a26fb8-f953-7601-84f9-6452e7b4ae78.jsonl | — | — | — | — |
| S019 | rollout-2026-12-13T16-06-56-01a26fba-64c2-73e1-bf99-c743d0322efa.jsonl | — | — | — | — |
| S020 | rollout-2026-12-13T16-07-05-01a26fba-8762-7ad1-b903-913877747a06.jsonl | — | — | — | — |
| S021 | rollout-2026-12-13T16-07-15-01a26fba-ae8d-7d40-9306-ab3eee945d03.jsonl | — | — | — | — |
| S022 | rollout-2026-12-13T16-13-43-01a26fc0-9d6e-72d2-9885-1e3d46c8e4b7.jsonl | — | — | — | — |
| S023 | rollout-2026-12-13T16-14-26-01a26fc1-42d1-79b2-a9ea-485376ee83f0.jsonl | — | — | — | — |
| S024 | rollout-2026-12-13T16-27-03-01a26fcc-d260-7c70-aa3e-657f53f413bf.jsonl | — | — | — | — |
| S025 | rollout-2026-12-13T16-28-16-01a26fcd-ecce-72f1-b1d9-e120f3a48515.jsonl | — | — | — | — |
| S026 | rollout-2026-12-13T16-28-25-01a26fce-105a-7fb0-b470-f24c3c4bb52b.jsonl | — | — | — | — |
| S027 | rollout-2026-12-13T16-28-38-01a26fce-431b-78b1-a44a-0b166717c3d8.jsonl | — | — | — | — |
| S028 | rollout-2026-12-13T18-25-55-01a27039-9e28-7e80-934f-8ab46932d070.jsonl | — | — | — | — |
| S029 | rollout-2026-12-13T18-27-31-01a2703b-198a-7f32-9604-1ab7358fa897.jsonl | — | — | — | — |
| S030 | rollout-2026-12-13T21-08-50-01a270ce-c9d5-75e2-a8d4-e285d2a005ba.jsonl | 218 shell (status) | 217 serena.read_file | 218 shell (status) | 217 serena.read_file |
| S031 | rollout-2026-12-13T21-09-51-01a270cf-b902-7e30-953b-4dab9e8544e6.jsonl | — | — | — | — |
| S032 | rollout-2026-12-13T21-09-59-01a270cf-d9de-7bb0-98f7-aee9152b511c.jsonl | — | — | — | — |
| S033 | rollout-2026-12-13T21-10-08-01a270cf-f948-7630-bc46-edb7f9f211a4.jsonl | — | — | — | — |
| S034 | rollout-2026-12-13T22-04-40-01a27101-eaaa-7b41-abde-da0d05f8acc5.jsonl | 102 shell (cmd) | 97 serena.replace_content | 102 shell (cmd) | 97 serena.replace_content |
| S035 | rollout-2026-12-13T22-35-40-01a2711e-4ac2-7773-84fa-cee151873d5c.jsonl | 36 shell (status) | 35 context! | 36 shell (status) | 35 context! |
| S036 | rollout-2026-12-13T22-35-46-01a2711e-6224-7542-89e2-7bed63bf76f3.jsonl | — | — | — | — |
| S037 | rollout-2026-12-13T22-35-52-01a2711e-79ef-7da3-8fe4-a4a2366fe76b.jsonl | 107 shell (status) | 64 shell | 107 shell (status) | 64 shell |
| S038 | rollout-2026-12-13T22-35-58-01a2711e-928f-7833-bf09-967ded8ca13a.jsonl | 93 shell (list) | 86 shell | 93 shell (list) | 86 shell |
| S039 | rollout-2026-12-13T22-37-15-01a2711f-be8c-7963-801e-772253038e0b.jsonl | — | — | — | — |
| S040 | rollout-2026-12-13T22-37-22-01a2711f-d7fd-7543-b8c8-d7c256ebe1c9.jsonl | — | — | — | — |
| S041 | rollout-2026-12-13T22-37-34-01a27120-08f1-76b2-a7f6-86dff3e6fcfd.jsonl | — | — | — | — |
| S042 | rollout-2026-12-13T22-37-40-01a27120-20e3-7f50-b114-ebe50a095a87.jsonl | — | — | — | — |
| S043 | rollout-2026-12-13T22-37-40-01a27120-216d-7542-bb78-a01a6c1fe632.jsonl | — | — | — | — |
| S044 | rollout-2026-12-13T22-37-46-01a27120-35f3-74b2-a572-bd20a08e2e30.jsonl | — | — | — | — |
| S045 | rollout-2026-12-13T22-37-50-01a27120-4762-7071-ab5f-27c84d7a8f7c.jsonl | — | — | — | — |
| S046 | rollout-2026-12-13T22-37-53-01a27120-520e-7ee2-958a-7f53b50320a3.jsonl | — | — | — | — |
| S047 | rollout-2026-12-13T22-38-00-01a27120-6e8f-73d2-bc0e-616ca2d43d58.jsonl | — | — | — | — |
| S048 | rollout-2026-12-13T23-08-47-01a2713c-9b7c-7991-a0ef-d1830d39a009.jsonl | 491 serena.read_file (read) | 482 serena.replace_content | — | — |
| S049 | rollout-2026-12-13T23-09-38-01a2713d-633a-7121-89cb-98a0b1ca5686.jsonl | — | — | — | — |
| S050 | rollout-2026-12-13T23-09-43-01a2713d-7938-7281-a872-a5773f0c82c4.jsonl | — | — | — | — |
| S051 | rollout-2026-12-13T23-09-49-01a2713d-8f47-70e1-a5ca-171f82f7a251.jsonl | — | — | — | — |
| S052 | rollout-2026-12-13T23-43-59-01a2715c-d4fe-7351-89b1-c77b24ae187a.jsonl | 287 serena.read_file (read) | 286 serena.read_file | — | — |
| S053 | rollout-2026-12-13T23-44-57-01a2715d-b92e-72b3-b1f1-e82b9d77f948.jsonl | — | — | — | — |
| S054 | rollout-2026-12-13T23-45-03-01a2715d-cf7a-7d42-90c0-d8db85935cda.jsonl | — | — | — | — |
| S055 | rollout-2026-12-13T23-58-05-01a27169-be4c-7a71-87cf-258fcfdec772.jsonl | 702 serena.read_file (read) | 693 shell | — | — |
| S056 | rollout-2026-12-14T00-00-03-01a2716b-8d76-7270-afc3-89458c2d696d.jsonl | — | — | — | — |
| S057 | rollout-2026-12-14T00-45-28-01a27195-1fc9-7ea3-9540-e6bd49003b08.jsonl | 134 serena.read_file (read) | 133 serena.replace_content | — | — |
| S058 | rollout-2026-12-14T00-46-25-01a27196-0062-7f70-a9ee-118ceed72e4c.jsonl | — | — | — | — |
| S059 | rollout-2026-12-14T00-57-31-01a271a0-295f-7ce3-a661-8240f3133039.jsonl | 882 serena.read_file (read) | 881 serena.read_file | — | — |
| S060 | rollout-2026-12-14T00-58-16-01a271a0-d9e8-7d73-8135-35032d1015fa.jsonl | 57 serena.list_dir (list) | 52 shell | — | — |
| S061 | rollout-2026-12-14T00-58-23-01a271a0-f371-7ac2-9916-5b9ed3660e25.jsonl | 404 serena.read_file (read) | 397 serena.read_file | — | — |
| S062 | rollout-2026-12-14T00-58-29-01a271a1-0b84-7ad2-a1b3-c8540a221cc5.jsonl | 416 serena.read_file (read) | 402 serena.read_file | — | — |
| S063 | rollout-2026-12-14T01-50-21-01a271d0-88e2-7550-b714-d10fd656058a.jsonl | 777 serena.read_file (read) | 776 serena.search_for_pattern | — | — |
| S064 | rollout-2026-12-14T01-50-51-01a271d0-fc7e-7913-9e21-83f8aa62197c.jsonl | — | — | — | — |
| S065 | rollout-2026-12-14T01-50-57-01a271d1-14ca-7b93-9202-da32b66db033.jsonl | — | — | — | — |
| S066 | rollout-2026-12-14T01-56-11-01a271d5-dfb9-7382-96a1-d36114051330.jsonl | — | — | — | — |
| S067 | rollout-2026-12-14T02-33-43-01a271f8-3d4e-7561-8b09-e697eee41ac0.jsonl | 1138 serena.read_file (read) | 1131 serena.read_file | — | — |
| S068 | rollout-2026-12-14T02-34-11-01a271f8-a875-7823-a642-08c6af3c2f43.jsonl | — | — | — | — |
| S069 | rollout-2026-12-14T02-35-58-01a271fa-4d35-79d2-8fdb-f21929cde63e.jsonl | 163 serena.read_file (read) | 162 serena.read_file | — | — |
| S070 | rollout-2026-12-14T02-36-04-01a271fa-62cf-74b3-8d12-7d101bac15f2.jsonl | — | — | — | — |
| S071 | rollout-2026-12-14T03-06-18-01a27216-0f2b-7401-baf1-403d0add9a26.jsonl | 143 serena.read_file (read) | 128 shell! | — | — |
| S072 | rollout-2026-12-14T03-10-01-01a27219-75fb-7d30-9df3-07dd9a54a485.jsonl | — | — | — | — |
| S073 | rollout-2026-12-14T03-16-28-01a2721f-5ef0-7190-bbec-43abe8d6a7e5.jsonl | — | — | — | — |
| S074 | rollout-2026-12-14T03-25-13-01a27227-62f4-7cb1-979e-9d01a4946ec3.jsonl | 526 serena.list_dir (list) | 513 serena.read_file | — | — |
| S075 | rollout-2026-12-14T03-25-13-01a27227-62f6-7250-8876-d1664922a26c.jsonl | 1753 serena.read_file (read) | 1736 serena.read_file | — | — |
| S076 | rollout-2026-12-14T03-25-13-01a27227-62f6-7ac2-a1dc-1e78fd40b8b2.jsonl | 515 serena.read_file (read) | 514 shell | — | — |
| S077 | rollout-2026-12-14T03-25-13-01a27227-62fb-77e0-8fcb-41fecb925a6b.jsonl | 877 serena.read_file (read) | 875 serena.read_file | — | — |
| S078 | rollout-2026-12-14T03-25-13-01a27227-6310-7173-a105-5b7d31a7a262.jsonl | — | — | — | — |
| S079 | rollout-2026-12-14T03-26-29-01a27228-89da-76e3-bbb8-c43b0971526e.jsonl | — | — | — | — |
| S080 | rollout-2026-12-14T03-26-53-01a27228-e709-7230-9532-0500790d7380.jsonl | — | — | — | — |
| S081 | rollout-2026-12-14T03-26-54-01a27228-ed50-7d73-ada2-faa69e6aa309.jsonl | — | — | — | — |
| S082 | rollout-2026-12-14T03-26-56-01a27228-f50b-7c53-9cd2-d52d59169b3a.jsonl | — | — | — | — |
| S083 | rollout-2026-12-14T03-32-29-01a2722e-09bd-7eb0-8880-910229a5bf4b.jsonl | — | — | — | — |
| S084 | rollout-2026-12-14T03-55-08-01a27242-c65c-7393-a522-5872db77c70c.jsonl | 1216 serena.read_file (read) | 1215 serena.read_file | — | — |
| S085 | rollout-2026-12-14T03-55-08-01a27242-c65c-7951-a07a-ee8c555ea679.jsonl | 1066 shell (status) | 1041 serena.replace_content | 1066 shell (status) | 1041 serena.replace_content |
| S086 | rollout-2026-12-14T03-55-08-01a27242-c65c-79b0-9ea2-a1ddef6918bf.jsonl | 669 serena.read_file (read) | 668 serena.read_file | — | — |
| S087 | rollout-2026-12-14T03-55-08-01a27242-c65c-7b32-ab0a-b88b4045955b.jsonl | 1375 serena.read_file (read) | 1370 shell | — | — |
| S088 | rollout-2026-12-14T03-55-56-01a27243-7ffd-75a1-9033-53cc75d0207c.jsonl | 678 serena.read_file (read) | 671 serena.replace_content | — | — |
| S089 | rollout-2026-12-14T03-56-02-01a27243-99a3-7600-99ef-91ae2759e76c.jsonl | — | — | — | — |
| S090 | rollout-2026-12-14T03-56-04-01a27243-9ff6-7903-aef3-ce1f732aafca.jsonl | — | — | — | — |
| S091 | rollout-2026-12-14T03-56-07-01a27243-ad59-7b73-bafb-61839bc4492a.jsonl | — | — | — | — |
| S092 | rollout-2026-12-14T03-56-08-01a27243-b1f8-78d2-ac88-6fcd45774461.jsonl | — | — | — | — |
| S093 | rollout-2026-12-14T03-56-11-01a27243-bd50-7df0-b200-45cd59c493ca.jsonl | — | — | — | — |
| S094 | rollout-2026-12-14T03-56-14-01a27243-c5f2-7a90-b81b-9b2b86113b2e.jsonl | — | — | — | — |
| S095 | rollout-2026-12-14T03-56-16-01a27243-ce7c-76a3-a880-0be4a47c4d50.jsonl | — | — | — | — |
| S096 | rollout-2026-12-14T03-56-29-01a27244-000d-7210-99a9-efea4965f7a3.jsonl | — | — | — | — |
| S097 | rollout-2026-12-14T03-56-39-01a27244-2852-7b72-8555-b9b1bb04dfa7.jsonl | — | — | — | — |
| S098 | rollout-2026-12-14T03-56-48-01a27244-4b3a-7940-8ce0-33a0732dce15.jsonl | — | — | — | — |
| S099 | rollout-2026-12-14T04-13-29-01a27253-8f15-74d1-b336-bdcf443a9360.jsonl | — | — | — | — |
| S100 | rollout-2026-12-14T04-58-59-01a2727d-3b0d-7021-812d-6081c024c7a5.jsonl | 814 serena.read_file (read) | 813 serena.read_file | — | — |
| S101 | rollout-2026-12-14T04-59-05-01a2727d-5140-75c2-8c8a-0a734d485919.jsonl | 1561 serena.read_file (read) | 1558 serena.read_file | — | — |
| S102 | rollout-2026-12-14T04-59-10-01a2727d-6537-7cf2-8f81-aa9b6505ee03.jsonl | 638 serena.list_dir (list) | 625 serena.read_file | — | — |
| S103 | rollout-2026-12-14T04-59-15-01a2727d-79f6-70f1-bc44-bcd3e40b436e.jsonl | 254 serena.search_for_pattern (search) | 253 serena.read_file! | — | — |
| S104 | rollout-2026-12-14T04-59-20-01a2727d-8ebb-7882-b7c5-88b374522bf9.jsonl | 188 serena.list_dir (list) | 186 serena.list_dir | — | — |
| S105 | rollout-2026-12-14T05-00-05-01a2727e-3d82-77a3-9c9b-6c91e830e3c2.jsonl | — | — | — | — |
| S106 | rollout-2026-12-14T05-00-16-01a2727e-684b-7721-b9cb-af3a2ab6c079.jsonl | — | — | — | — |
| S107 | rollout-2026-12-14T05-00-21-01a2727e-7d28-7ff0-87fc-4d75e1516de6.jsonl | 1025 serena.read_file (read) | 1024 serena.read_file | — | — |
| S108 | rollout-2026-12-14T05-00-24-01a2727e-8589-7843-b249-9cf9e1344f2e.jsonl | 273 serena.read_file (read) | 272 serena.read_file | — | — |
| S109 | rollout-2026-12-14T05-00-30-01a2727e-9ffc-77b0-8bd3-4bb63b62cdaf.jsonl | 467 serena.read_file (read) | 436 serena.search_for_pattern | — | — |
| S110 | rollout-2026-12-14T05-00-30-01a2727e-a006-7932-bcc8-d270d8ad4cf7.jsonl | — | — | — | — |
| S111 | rollout-2026-12-14T05-00-40-01a2727e-c662-78d2-88ac-9ad7883176a4.jsonl | — | — | — | — |
| S112 | rollout-2026-12-14T05-00-44-01a2727e-d573-7b10-be08-cc7e4f12bf7b.jsonl | — | — | — | — |
| S113 | rollout-2026-12-14T05-00-44-01a2727e-d57d-7720-93e6-e16b6c76e068.jsonl | — | — | — | — |
| S114 | rollout-2026-12-14T05-00-45-01a2727e-d9a8-7550-8289-c7a251162357.jsonl | — | — | — | — |
| S115 | rollout-2026-12-14T05-00-54-01a2727e-fa71-7fa1-aa01-af42ba2d900d.jsonl | — | — | — | — |
| S116 | rollout-2026-12-14T05-00-55-01a2727f-003a-7221-bf4a-40377dda7c3f.jsonl | — | — | — | — |
| S117 | rollout-2026-12-14T05-39-37-01a272a2-6de0-7d52-b7f7-a072d397b9b0.jsonl | — | — | — | — |
| S118 | rollout-2026-12-14T05-39-45-01a272a2-8f84-7fe0-b04a-5e06fc4a6189.jsonl | 150 shell (read) | 143 serena.list_dir | 150 shell (read) | 143 serena.list_dir |
| S119 | rollout-2026-12-14T05-39-54-01a272a2-aff9-7892-97bb-6e66b725fd0e.jsonl | 67 serena.list_dir (list) | 66 serena.read_file | — | — |
| S120 | rollout-2026-12-14T05-40-07-01a272a2-e3ea-72a3-956d-76bc4c13c351.jsonl | — | — | — | — |
| S121 | rollout-2026-12-14T05-40-35-01a272a3-4fde-77f2-96fd-7fa21af3c33b.jsonl | — | — | — | — |
| S122 | rollout-2026-12-14T05-40-42-01a272a3-6dd9-7f22-bc01-156f3cee5e06.jsonl | — | — | — | — |
| S123 | rollout-2026-12-14T05-41-01-01a272a3-b83b-76a0-80ea-bd01545cf631.jsonl | — | — | — | — |
| S124 | rollout-2026-12-14T05-41-09-01a272a3-d5c9-7881-9f1a-7117ade50389.jsonl | — | — | — | — |
| S125 | rollout-2026-12-14T05-41-11-01a272a3-db83-77a3-b758-bc1a466c3632.jsonl | 73 serena.list_dir (list) | 72 serena.read_file | — | — |
| S126 | rollout-2026-12-14T05-41-35-01a272a4-3849-7b21-ac49-51999f8a220c.jsonl | — | — | — | — |
| S127 | rollout-2026-12-14T05-46-34-01a272a8-c99a-75f3-b814-ca6a3be48dcc.jsonl | — | — | — | — |
| S128 | rollout-2026-12-14T05-46-41-01a272a8-e7c6-7bb0-a73c-86530390e957.jsonl | 252 serena.read_file (read) | 245 serena.read_file | — | — |
| S129 | rollout-2026-12-14T05-46-44-01a272a8-f0e7-7611-84df-db2860afef25.jsonl | — | — | — | — |
| S130 | rollout-2026-12-14T05-47-03-01a272a9-3b95-7470-8d44-36e5d38977a3.jsonl | — | — | — | — |
| S131 | rollout-2026-12-14T05-54-18-01a272af-dd8e-7f91-9765-10d5a9e4e14a.jsonl | — | — | — | — |
| S132 | rollout-2026-12-14T05-54-27-01a272b0-01e4-7971-b781-5567232e1c71.jsonl | — | — | — | — |
| S133 | rollout-2026-12-14T05-56-02-01a272b1-751e-7fb0-b677-97d6bb536937.jsonl | — | — | — | — |
| S134 | rollout-2026-12-14T05-56-03-01a272b1-7b76-7271-855b-c81de46f719e.jsonl | — | — | — | — |
| S135 | rollout-2026-12-14T05-56-11-01a272b1-9ac3-7bc1-91c6-e53e5b317f8f.jsonl | — | — | — | — |
| S136 | rollout-2026-12-14T05-56-11-01a272b1-9ae9-7962-940f-1df6cbef8c42.jsonl | — | — | — | — |
| S137 | rollout-2026-12-14T09-35-57-01a2737a-c433-7d81-83aa-eb4f4fe7af4d.jsonl | 82 shell (status) | 78 serena.read_file | 82 shell (status) | 78 serena.read_file |
| S138 | rollout-2026-12-14T09-38-51-01a2737d-734a-7ba3-bcb6-a051eee8fb77.jsonl | 80 shell (list) | 73 shell | 80 shell (list) | 73 shell |
| S139 | rollout-2026-12-14T09-39-00-01a2737d-97db-79e0-b58d-52f649989dda.jsonl | 138 shell (status) | 132 shell | 138 shell (status) | 132 shell |
| S140 | rollout-2026-12-14T17-04-52-01a27515-c716-7311-b9ad-ab6b0d1c2cde.jsonl | 67 serena.list_dir (list) | 60 serena.find_file | — | — |
| S141 | rollout-2026-12-14T17-04-53-01a27515-c70e-7eb3-81c1-bccffd5a3f4c.jsonl | 572 serena.read_file (read) | 571 serena.read_file | — | — |
| S142 | rollout-2026-12-14T17-04-53-01a27515-c719-7f82-b14f-d3d0bdadaefc.jsonl | 78 serena.list_dir (list) | 69 serena.list_dir | — | — |
| S143 | rollout-2026-12-14T17-14-11-01a2751e-52df-7281-a9f3-28531f9275d9.jsonl | 79 serena.list_dir (list) | 72 serena.read_file | — | — |
| S144 | rollout-2026-12-14T17-38-23-01a27534-7c01-7791-a9ff-5229a0e0fb03.jsonl | 113 serena.list_dir (list) | 112 serena.list_dir | — | — |
| S145 | rollout-2026-12-14T17-41-54-01a27537-b493-76c2-a9fe-26eaf80de1d9.jsonl | 76 serena.read_file (read) | 75 serena.read_file | — | — |
| S146 | rollout-2026-12-14T17-47-56-01a2753d-39ca-7691-a675-2a44b74c9cfd.jsonl | 86 serena.read_file (read) | 85 serena.read_file | — | — |
| S147 | rollout-2026-12-14T17-48-00-01a2753d-49a3-7511-bca7-d0f79dba4e72.jsonl | 187 serena.read_file (read) | 172 serena.replace_content | — | — |
| S148 | rollout-2026-12-14T17-48-36-01a2753d-d69f-7991-a164-9dd86d307fab.jsonl | — | — | — | — |
| S149 | rollout-2026-12-14T18-06-42-01a2754e-687d-79e1-b336-9aa1e0044e9d.jsonl | — | — | — | — |
| S150 | rollout-2026-12-14T18-06-52-01a2754e-8e4e-7243-b8c4-61ccf70f1af7.jsonl | 508 serena.read_file (read) | 507 serena.read_file | — | — |
| S151 | rollout-2026-12-14T18-07-03-01a2754e-ba4c-7eb1-a57c-51287f9f451c.jsonl | — | — | — | — |
| S152 | rollout-2026-12-14T18-07-11-01a2754e-d783-7010-8819-4ba880be07f0.jsonl | — | — | — | — |
| S153 | rollout-2026-12-14T18-10-26-01a27551-cde7-7951-8b85-a39fc845dfa8.jsonl | — | — | — | — |
| S154 | rollout-2026-12-14T18-10-41-01a27552-0b49-7953-9f46-17b31fc49a40.jsonl | — | — | — | — |
| S155 | rollout-2026-12-14T18-10-55-01a27552-4318-7151-a899-877733e82d28.jsonl | — | — | — | — |
| S156 | rollout-2026-12-14T19-29-46-01a2759a-6ce9-7ab3-a3e4-b05cbbc44e65.jsonl | 951 serena.search_for_pattern (search) | 942 serena.replace_in_files | — | — |
| S157 | rollout-2026-12-14T19-29-48-01a2759a-7bc3-71a1-a636-cfb33cc6a834.jsonl | 48 serena.list_dir (list) | 39 shell | — | — |
| S158 | rollout-2026-12-14T19-29-51-01a2759a-8923-7a50-b227-7cc67aaad303.jsonl | — | — | — | — |
| S159 | rollout-2026-12-14T19-29-55-01a2759a-95ed-7ba1-82cb-b481bcb47742.jsonl | — | — | — | — |
| S160 | rollout-2026-12-14T19-44-48-01a275a8-37e2-7a00-aad4-04afd5d88523.jsonl | — | — | — | — |
| S161 | rollout-2026-12-14T19-44-52-01a275a8-482c-78b0-ba33-4a6511ac84d6.jsonl | — | — | — | — |
| S162 | rollout-2026-12-14T19-47-17-01a275aa-7f7b-7bc0-9d40-3889ad5f9218.jsonl | 187 serena.read_file (read) | 182 serena.read_file | — | — |
| S163 | rollout-2026-12-14T19-52-17-01a275af-1349-7551-bc22-9c5067fecafa.jsonl | 38 serena.read_file (read) | 33 serena.read_file | — | — |
| S164 | rollout-2026-12-14T19-57-01-01a275b3-6919-7301-99a0-99da99acf66d.jsonl | 385 serena.read_file (read) | 368 serena.read_file | — | — |
| S165 | rollout-2026-12-14T20-00-33-01a275b6-a4a0-7b72-a0d8-9c874c8edca4.jsonl | 86 serena.read_file (read) | 81 serena.list_dir | — | — |
| S166 | rollout-2026-12-14T20-02-01-01a275b7-f9fb-77c2-b8a8-0200d52268db.jsonl | 640 serena.read_file (read) | 639 serena.replace_content | — | — |
| S167 | rollout-2026-12-14T20-02-43-01a275b8-9ef5-7342-a4fc-c2afce248da8.jsonl | 764 serena.read_file (read) | 763 serena.read_file | — | — |
| S168 | rollout-2026-12-14T20-05-10-01a275ba-daf0-7c32-9794-7d7867735c6b.jsonl | — | — | — | — |
| S169 | rollout-2026-12-14T20-07-10-01a275bc-b201-7e63-aeb7-2bc7e52af872.jsonl | — | — | — | — |
| S170 | rollout-2026-12-14T20-08-36-01a275be-014e-7880-9da3-4b044df24c44.jsonl | 414 serena.read_file (read) | 413 serena.replace_content | — | — |
| S171 | rollout-2026-12-14T20-21-00-01a275c9-5d95-7d40-950a-ecc02220ddef.jsonl | 43 shell (cmd) | 37 serena.get_current_config | 43 shell (cmd) | 37 serena.get_current_config |
| S172 | rollout-2026-12-14T20-21-57-01a275ca-39e6-7313-9d57-7957b8bd1818.jsonl | — | — | — | — |
| S173 | rollout-2026-12-14T20-24-23-01a275cc-7593-7b92-a505-1ac4b6073ccf.jsonl | 75 serena.list_dir (list) | 70 serena.list_dir | — | — |
| S174 | rollout-2026-12-14T20-26-55-01a275ce-c8e0-7662-a942-67199dc4423a.jsonl | 501 serena.read_file (read) | 500 serena.read_file | — | — |
| S175 | rollout-2026-12-14T20-28-19-01a275d0-106a-78c1-bd04-b87bdb6869c5.jsonl | 224 serena.read_file (read) | 223 serena.search_for_pattern | — | — |
| S176 | rollout-2026-12-14T20-28-29-01a275d0-3696-7762-9b79-49e4203608df.jsonl | 284 serena.read_file (read) | 283 serena.read_file! | — | — |
| S177 | rollout-2026-12-14T20-28-43-01a275d0-6c5c-7da3-9a07-30250e4b70db.jsonl | — | — | — | — |
| S178 | rollout-2026-12-14T20-32-51-01a275d4-364f-75b1-b6d0-f101571bc8e4.jsonl | 160 serena.read_file (read) | 159 serena.read_file | — | — |
| S179 | rollout-2026-12-14T20-36-46-01a275d7-caef-7ee2-a4cf-ffd441be75c0.jsonl | — | — | — | — |
| S180 | rollout-2026-12-14T20-36-46-01a275d7-cbd2-7571-8d80-c2f1234e026c.jsonl | — | — | — | — |
| S181 | rollout-2026-12-14T20-37-06-01a275d8-18ae-7040-83ef-12888b311ddf.jsonl | 413 serena.list_dir (list) | 400 serena.search_for_pattern | — | — |
| S182 | rollout-2026-12-14T20-37-06-01a275d8-1a65-7a10-aaec-aa33df31e7b4.jsonl | — | — | — | — |
| S183 | rollout-2026-12-14T20-37-42-01a275d8-a5a5-76c2-96f5-15ecf51fd614.jsonl | 422 serena.list_dir (list) | 415 serena.read_file | — | — |
| S184 | rollout-2026-12-14T20-37-42-01a275d8-a666-7482-820c-507c59946400.jsonl | — | — | — | — |
| S185 | rollout-2026-12-14T20-40-54-01a275db-95e7-7a43-b7a4-e1258c0ac442.jsonl | 740 serena.read_file (read) | 739 serena.read_file | — | — |
| S186 | rollout-2026-12-14T20-42-14-01a275dc-ce12-78a1-90ba-7865a74703a6.jsonl | — | — | — | — |
| S187 | rollout-2026-12-14T20-52-21-01a275e6-10ab-7131-b38c-9e2d1f4e1708.jsonl | — | — | — | — |
| S188 | rollout-2026-12-14T20-52-32-01a275e6-3c62-7341-8fce-7e33bc6191a8.jsonl | — | — | — | — |
| S189 | rollout-2026-12-14T20-52-34-01a275e6-41ad-76b3-9862-cea3b0b5c86a.jsonl | — | — | — | — |
| S190 | rollout-2026-12-14T20-52-46-01a275e6-7095-7aa1-bfe8-5ed2c02c7bf9.jsonl | 555 serena.read_file (read) | 534 serena.replace_content! | — | — |
| S191 | rollout-2026-12-14T20-56-57-01a275ea-45b2-7992-bb6c-68a78965e43a.jsonl | — | — | — | — |
| S192 | rollout-2026-12-14T20-57-02-01a275ea-5992-7bb1-9d8c-66a96ef542bd.jsonl | — | — | — | — |
| S193 | rollout-2026-12-14T21-01-38-01a275ee-8ecb-7873-979b-5f123bb81da0.jsonl | 394 serena.read_file (read) | 393 serena.read_file | — | — |
| S194 | rollout-2026-12-14T21-02-03-01a275ee-f29c-7dc3-b7d7-518d8c5754d0.jsonl | — | — | — | — |
| S195 | rollout-2026-12-14T21-02-45-01a275ef-936d-7bf0-be39-d30775a0a6e3.jsonl | 351 serena.read_file (read) | 350 serena.read_file | — | — |
| S196 | rollout-2026-12-14T21-06-48-01a275f3-49b4-7b31-aacf-2078b1cc2c62.jsonl | 564 serena.read_file (read) | 557 serena.read_file | — | — |
| S197 | rollout-2026-12-14T21-07-11-01a275f3-a316-7b33-bf78-a74137d1add0.jsonl | 736 serena.read_file (read) | 735 serena.read_file | — | — |
| S198 | rollout-2026-12-14T21-18-46-01a275fe-3f56-7c30-b985-f4b1be87c4af.jsonl | 372 serena.list_dir (list) | 367 serena.read_file | — | — |
| S199 | rollout-2026-12-14T21-18-50-01a275fe-4dc0-7da2-bb67-6e6d56cbac53.jsonl | — | — | — | — |
| S200 | rollout-2026-12-15T11-31-02-01a2790a-86c2-7ac3-b1d1-c2b07e0d21ea.jsonl | 109 shell (cmd) | 94 shell | 109 shell (cmd) | 94 shell |
| S201 | rollout-2026-12-15T11-46-27-01a27918-a508-78c2-837a-a7500e031175.jsonl | — | — | — | — |
| S202 | rollout-2026-12-15T11-55-53-01a27921-467d-7643-ae93-4519b2691a64.jsonl | 271 shell (list) | 268 synapse.act | 271 shell (list) | 268 synapse.act |
| S203 | rollout-2026-12-15T11-58-31-01a27923-afe0-7f41-a593-59e015c1a405.jsonl | — | — | — | — |
| S204 | rollout-2026-12-15T11-58-40-01a27923-d0d0-7570-becf-1d59490bec5b.jsonl | 257 serena.read_file (read) | 256 serena.search_for_pattern | — | — |
| S205 | rollout-2026-12-15T11-58-48-01a27923-f047-74f0-bf69-a9da38669675.jsonl | — | — | — | — |
| S206 | rollout-2026-12-15T12-13-33-01a27931-71ca-7aa1-8ebd-d2ae8e4f25aa.jsonl | — | — | — | — |
| S207 | rollout-2026-12-15T13-04-51-01a27960-6aac-71b2-8cd9-6d871904545b.jsonl | — | — | — | — |
| S208 | rollout-2026-12-15T13-44-31-01a27984-bb1c-7812-aad1-f0f0bf9fd68a.jsonl | 2216 context (status) | 2211 node_repl.js! | 2216 context (status) | 2211 node_repl.js! |
| S209 | rollout-2026-12-15T13-44-50-01a27985-0334-7b83-a355-a89d53943225.jsonl | 1235 context (list) | 1214 context | 1235 context (list) | 1214 context |
| S210 | rollout-2026-12-15T13-45-02-01a27985-35b8-75c3-8725-649233ee9200.jsonl | 1101 serena.read_file (read) | 1098 context | 2978 context (status) | 2965 serena.replace_content |
| S211 | rollout-2026-12-15T17-08-14-01a27a3f-3dbf-7ed2-bd44-0f3512b2bfaa.jsonl | 227 context (status) | 220 context | 227 context (status) | 220 context |
| S212 | rollout-2026-12-15T17-12-07-01a27a42-ca8b-7a11-946e-f34e6b2046fe.jsonl | — | — | — | — |
| S213 | rollout-2026-12-15T17-15-56-01a27a46-4858-7172-b4fe-05b46013e317.jsonl | 358 serena.list_dir (list) | 357 serena.list_dir | — | — |
| S214 | rollout-2026-12-15T17-16-04-01a27a46-694d-7432-b0f6-af44517234cb.jsonl | 502 serena.read_file (read) | 495 serena.search_for_pattern | — | — |
| S215 | rollout-2026-12-15T17-38-26-01a27a5a-e1e3-7353-9cb1-fa36de8d6e8c.jsonl | — | — | — | — |
| S216 | rollout-2026-12-15T17-38-26-01a27a5a-e1fa-79c1-ad85-7d9907d3cb9d.jsonl | — | — | — | — |
| S217 | rollout-2026-12-15T17-38-26-01a27a5a-e204-76f1-89cc-3307d29db6d7.jsonl | — | — | — | — |
| S218 | rollout-2026-12-15T17-41-12-01a27a5d-6d14-77c3-8baa-ad22911115ad.jsonl | — | — | — | — |
| S219 | rollout-2026-12-15T19-48-45-01a27ad2-32ee-76a0-9095-c071149e4235.jsonl | — | — | — | — |
| S220 | rollout-2026-12-15T19-48-50-01a27ad2-4670-7582-9c9d-15b10e124240.jsonl | — | — | — | — |
| S221 | rollout-2026-12-15T19-49-01-01a27ad2-6f81-70c2-89cd-50fbfb54c94e.jsonl | — | — | — | — |
| S222 | rollout-2026-12-15T19-52-31-01a27ad5-a49d-7110-afc2-88895d4281bb.jsonl | — | — | — | — |
| S223 | rollout-2026-12-15T19-53-39-01a27ad6-ad09-7553-9be5-19993a8004cd.jsonl | — | — | — | — |
| S224 | rollout-2026-12-15T19-54-27-01a27ad7-6bf0-7750-8eaa-cb5dccb5555a.jsonl | — | — | — | — |
| S225 | rollout-2026-12-15T19-54-29-01a27ad7-7280-7092-8521-ee05e94fdf60.jsonl | 133 shell (status) | 119 shell | 133 shell (status) | 119 shell |
| S226 | rollout-2026-12-15T19-56-40-01a27ad9-71d2-7691-920b-09938f969848.jsonl | — | — | — | — |
| S227 | rollout-2026-12-15T19-56-44-01a27ad9-7ffb-7fe0-a031-22631d886f75.jsonl | — | — | — | — |
| S228 | rollout-2026-12-15T19-56-44-01a27ad9-80f2-70a2-a450-f85e869cf7e6.jsonl | — | — | — | — |
| S229 | rollout-2026-12-15T19-56-56-01a27ad9-afb9-7712-aea2-5e7c18f9c33f.jsonl | — | — | — | — |
| S230 | rollout-2026-12-15T19-56-56-01a27ad9-b087-7c40-8834-1ad2dd925224.jsonl | — | — | — | — |
| S231 | rollout-2026-12-15T19-58-36-01a27adb-3539-71a2-8a25-2805c8084f3c.jsonl | — | — | — | — |
| S232 | rollout-2026-12-15T19-59-09-01a27adb-b6ee-7ad0-87da-3932aa8bf9af.jsonl | — | — | — | — |
| S233 | rollout-2026-12-15T19-59-15-01a27adb-cf19-71a2-9aa9-e82301b1b573.jsonl | — | — | — | — |
| S234 | rollout-2026-12-15T20-00-18-01a27adc-c3bc-72c2-8747-4332dd9bf919.jsonl | — | — | — | — |
| S235 | rollout-2026-12-16T02-05-11-01a27c2a-d3c2-78e3-be3e-5530a57825bd.jsonl | 81 context (list) | 74 context | 81 context (list) | 74 context |
| S236 | rollout-2026-12-16T02-08-37-01a27c2d-f796-7850-ad29-29bb0492fa1b.jsonl | — | — | — | — |
| S237 | rollout-2026-12-16T02-08-42-01a27c2e-0df0-7472-b0d3-edc5d72905ac.jsonl | — | — | — | — |
| S238 | rollout-2026-12-16T02-15-47-01a27c34-87f8-7961-9da9-4fef19de5244.jsonl | 166 shell (list) | 161 synapse.target | 166 shell (list) | 161 synapse.target |
| S239 | rollout-2026-12-16T02-18-00-01a27c36-8fcc-7432-972c-557fadbd783f.jsonl | 229 context (status) | 228 serena.initial_instructions | 229 context (status) | 228 serena.initial_instructions |
| S240 | rollout-2026-12-16T02-18-05-01a27c36-a61b-77d1-adce-de7eaa450301.jsonl | — | — | — | — |
| S241 | rollout-2026-12-16T02-38-10-01a27c49-062e-7ed3-b6a1-ac19cf7ac998.jsonl | 1167 serena.read_file (read) | 1153 serena.search_for_pattern | — | — |
| S242 | rollout-2026-12-16T02-42-59-01a27c4d-6ce3-7a50-a141-dfd47cdd1309.jsonl | 34 serena.read_file (read) | 33 context | — | — |
| S243 | rollout-2026-12-16T02-57-07-01a27c5a-5d24-77e0-829f-8edf2c652807.jsonl | 34 shell (cmd) | 29 context! | 34 shell (cmd) | 29 context! |
| S244 | rollout-2026-12-16T03-21-02-01a27c70-3f71-7461-b5ee-a379db770f38.jsonl | 46 shell (read) | 37 context! | 46 shell (read) | 37 context! |
| S245 | rollout-2026-12-16T03-40-52-01a27c82-6b18-7bf2-802e-a2c9373e9056.jsonl | 46 shell (read) | 37 context | 46 shell (read) | 37 context |
| S246 | rollout-2026-12-16T04-00-38-01a27c94-82f0-7152-909c-dbffc8386d09.jsonl | 41 shell (read) | 36 context! | 41 shell (read) | 36 context! |
| S247 | rollout-2026-12-16T04-19-35-01a27ca5-d618-7091-8088-45d22afc85fa.jsonl | 43 shell (read) | 38 context! | 43 shell (read) | 38 context! |
| S248 | rollout-2026-12-16T04-39-59-01a27cb8-8a44-7d21-a2de-b1aa2ba7d967.jsonl | 40 shell (cmd) | 35 context! | 40 shell (cmd) | 35 context! |
| S249 | rollout-2026-12-16T04-58-14-01a27cc9-3c2a-7f62-b26f-0f1896e2b631.jsonl | 40 shell (cmd) | 35 context! | 40 shell (cmd) | 35 context! |
| S250 | rollout-2026-12-16T05-09-41-01a27cd3-ba7a-7030-ad45-ad74722ec906.jsonl | — | — | — | — |
| S251 | rollout-2026-12-16T05-19-49-01a27cdd-02e0-7410-8f31-1cb8480fb706.jsonl | 327 serena.list_dir (list) | 320 shell | — | — |
| S252 | rollout-2026-12-16T05-33-33-01a27ce9-970a-7ba1-bc29-415f20e4d3e8.jsonl | 46 shell (read) | 41 context | 46 shell (read) | 41 context |
| S253 | rollout-2026-12-16T05-48-20-01a27cf7-1f8c-7bf1-ac0a-408045cfd940.jsonl | 43 shell (read) | 36 context | 43 shell (read) | 36 context |
| S254 | rollout-2026-12-16T05-59-25-01a27d01-443e-78a3-a8fa-f8fff3be8597.jsonl | 37 shell (read) | 36 context | 37 shell (read) | 36 context |
| S255 | rollout-2026-12-16T08-05-24-01a27d74-9e21-7bf1-994f-982f7e979159.jsonl | 203 serena.read_file (read) | 202 serena.activate_project | 7617 context (list) | 7601 node_repl.js |
| S256 | rollout-2026-12-16T08-07-33-01a27d76-944f-7111-b7f8-e60b5e52adb0.jsonl | 307 context (list) | 284 serena.read_file | 307 context (list) | 284 serena.read_file |
| S257 | rollout-2026-12-16T08-11-57-01a27d7a-9d61-70c0-9c25-35bd4149d914.jsonl | — | — | — | — |
| S258 | rollout-2026-12-16T08-12-06-01a27d7a-bf8d-79e3-884b-96741b36906c.jsonl | — | — | — | — |
| S259 | rollout-2026-12-16T08-14-54-01a27d7d-520c-7572-93f2-11473041f80b.jsonl | — | — | — | — |
| S260 | rollout-2026-12-16T08-15-04-01a27d7d-7864-7cd1-b795-7762b95be47e.jsonl | — | — | — | — |
| S261 | rollout-2026-12-16T08-15-14-01a27d7d-9d65-7371-b967-c8408dd63571.jsonl | — | — | — | — |
| S262 | rollout-2026-12-16T08-26-17-01a27d87-bdf3-7302-badc-7d0d8d3973ee.jsonl | — | — | — | — |
| S263 | rollout-2026-12-16T09-01-49-01a27da8-4417-7e33-a76d-108c047c5914.jsonl | — | — | — | — |
| S264 | rollout-2026-12-16T09-02-31-01a27da8-e7b8-7972-a59e-77e384effc5f.jsonl | — | — | — | — |
| S265 | rollout-2026-12-16T09-03-20-01a27da9-aa37-7b63-a4fe-5bf32e5d0e0a.jsonl | — | — | — | — |
| S266 | rollout-2026-12-16T11-18-03-01a27e24-ff00-7681-a0f7-0bcf00fc57c7.jsonl | 438 serena.list_dir (list) | 437 serena.read_file | 2989 context (status) | 2962 serena.read_file |
| S267 | rollout-2026-12-16T11-18-21-01a27e25-4474-7bd0-a030-8b8b519900a8.jsonl | 741 serena.read_file (read) | 733 context | 1402 context (status) | 1399 gitea.issue_read |
| S268 | rollout-2026-12-16T11-18-33-01a27e25-74fd-7b40-9989-d822bc9b5de5.jsonl | 2684 context (status) | 2670 node_repl.js! | 2684 context (status) | 2670 node_repl.js! |
| S269 | rollout-2026-12-16T12-39-40-01a27e6f-b945-7b12-a469-ef6c1b362805.jsonl | 134 shell (list) | 133 serena.read_file | 134 shell (list) | 133 serena.read_file |
| S270 | rollout-2026-12-16T12-41-28-01a27e71-5b80-7d63-9356-6d9d08253a4e.jsonl | 284 serena.read_file (read) | 277 serena.search_for_pattern! | — | — |
| S271 | rollout-2026-12-16T12-41-35-01a27e71-76f4-7490-80c1-02a99784d049.jsonl | — | — | — | — |
| S272 | rollout-2026-12-16T12-41-43-01a27e71-9953-7c12-b0bf-8cfc04610631.jsonl | 517 serena.read_file (read) | 508 serena.read_file | — | — |
| S273 | rollout-2026-12-16T14-02-31-01a27ebb-8c34-7c62-9465-ee5483028d0d.jsonl | — | — | — | — |
| S274 | rollout-2026-12-16T14-06-33-01a27ebf-3ea6-7561-9a0d-0ea7eade83f2.jsonl | — | — | — | — |
| S275 | rollout-2026-12-16T14-18-30-01a27eca-30c8-77f0-8e5c-f95f0467491e.jsonl | — | — | — | — |
| S276 | rollout-2026-12-16T16-57-48-01a27f5c-0806-7072-b7e8-de98a36ea161.jsonl | — | — | — | — |
| S277 | rollout-2026-12-16T17-04-34-01a27f62-3bc9-7373-b72d-ca1e4bfda73d.jsonl | 325 serena.read_file (read) | 312 context | — | — |
| S278 | rollout-2026-12-16T17-34-16-01a27f7d-6db9-77e0-834b-51f4034684aa.jsonl | — | — | — | — |
| S279 | rollout-2026-12-16T17-48-40-01a27f8a-9bb3-7353-a92b-32e00193bc79.jsonl | 243 serena.read_file (read) | 242 serena.read_file | — | — |
| S280 | rollout-2026-12-16T18-06-08-01a27f9a-9ce8-7be1-8083-96ed5dc61a62.jsonl | 40 serena.read_file (read) | 39 serena.read_file | 60 context (status) | 53 serena.read_file |
| S281 | rollout-2026-12-16T18-10-51-01a27f9e-ee8e-7630-9d8b-b15b9a60cce0.jsonl | — | — | — | — |
| S282 | rollout-2026-12-16T18-19-35-01a27fa6-ed68-7942-bdc8-156fe6df0cef.jsonl | 259 shell (cmd) | 242 serena.read_file | 259 shell (cmd) | 242 serena.read_file |
| S283 | rollout-2026-12-16T18-21-18-01a27fa8-7f7b-7782-98d9-a63884b3ae36.jsonl | — | — | — | — |
| S284 | rollout-2026-12-16T18-23-11-01a27faa-38aa-78c2-9039-67fef77d43d6.jsonl | — | — | — | — |
| S285 | rollout-2026-12-16T18-32-15-01a27fb2-8387-75f3-9f17-d94119495d17.jsonl | — | — | — | — |
| S286 | rollout-2026-12-16T18-42-24-01a27fbb-cf11-7b21-8bda-7fdcf5ec9ffb.jsonl | 57 serena.read_file (read) | 56 serena.search_for_pattern | 86 context (status) | 79 context |
| S287 | rollout-2026-12-16T18-58-26-01a27fca-7c1d-7283-a3a2-4641fc56b543.jsonl | — | — | — | — |
| S288 | rollout-2026-12-16T18-59-33-01a27fcb-83ce-7f01-ad23-2d703d41272b.jsonl | — | — | — | — |
| S289 | rollout-2026-12-16T19-01-59-01a27fcd-bd70-7be2-b468-6645412fefcf.jsonl | 230 context (status) | 229 serena.read_file | 230 context (status) | 229 serena.read_file |
| S290 | rollout-2026-12-16T19-57-48-01a28000-d0ea-7e12-b526-859482db7d82.jsonl | 98 context (read) | 91 context7.query-docs | 98 context (read) | 91 context7.query-docs |
| S291 | rollout-2026-12-16T20-15-02-01a28010-9834-7e63-98aa-98ca663f0ab2.jsonl | 110 shell (status) | 109 serena.search_for_pattern | 110 shell (status) | 109 serena.search_for_pattern |
| S292 | rollout-2026-12-16T21-15-50-01a28048-43ab-7cd3-9e4c-9d9a089e1192.jsonl | 339 serena.search_for_pattern (search) | 338 serena.search_for_pattern | — | — |
| S293 | rollout-2026-12-16T21-54-57-01a2806c-10c2-71b2-b15d-a5f535a844b1.jsonl | — | — | — | — |
| S294 | rollout-2026-12-16T22-48-13-01a2809c-d778-70f3-9a76-f96af99ff99f.jsonl | — | — | — | — |
| S295 | rollout-2026-12-16T23-23-22-01a280bd-0788-7270-83f8-7c70defd1245.jsonl | — | — | — | — |
| S296 | rollout-2026-12-17T00-05-25-01a280e3-857d-7fe1-a7f9-492ca3661264.jsonl | 109 context (cmd) | 100 serena.read_file | 109 context (cmd) | 100 serena.read_file |
| S297 | rollout-2026-12-17T00-39-10-01a28102-6ccd-71a0-ab5d-01d0f7ed0939.jsonl | — | — | — | — |
| S298 | rollout-2026-12-17T01-00-10-01a28115-a672-7572-95b7-29368658429d.jsonl | — | — | — | — |
| S299 | rollout-2026-12-17T01-29-54-01a28130-dd8c-7ff3-96b8-b55f6b88a768.jsonl | — | — | — | — |
| S300 | rollout-2026-12-17T01-41-03-01a2813b-155f-79c3-b9c4-c1578f223a20.jsonl | — | — | — | — |
| S301 | rollout-2026-12-17T02-42-14-01a28173-1999-7353-a1db-819cfc649315.jsonl | — | — | — | — |
| S302 | rollout-2026-12-17T02-58-29-01a28181-f976-7472-b61a-09f8ecd22e6d.jsonl | — | — | — | — |
| S303 | rollout-2026-12-17T03-32-46-01a281a1-5f30-7590-9c90-65fcebd11e9f.jsonl | — | — | — | — |
| S304 | rollout-2026-12-17T03-46-21-01a281ad-cc0f-7873-86d7-3cdd572cf0d8.jsonl | 93 shell (status) | 86 serena.search_for_pattern | 93 shell (status) | 86 serena.search_for_pattern |
| S305 | rollout-2026-12-17T04-51-00-01a281e8-fad5-7df2-8f8f-e682a2d05051.jsonl | — | — | — | — |
| S306 | rollout-2026-12-17T05-20-40-01a28204-2756-77d0-a767-19b0aa8c3d8c.jsonl | — | — | — | — |
| S307 | rollout-2026-12-17T05-56-09-01a28224-a271-7b90-9611-d0ca3e983b70.jsonl | 64 shell (status) | 57 context | 64 shell (status) | 57 context |
| S308 | rollout-2026-12-17T05-56-10-01a28224-a253-7361-a0a6-c9009c19a88c.jsonl | — | — | — | — |
| S309 | rollout-2026-12-17T06-16-34-01a28237-537b-76e2-90c5-f827ac7b53b8.jsonl | 42 shell (list) | 37 shell! | 42 shell (list) | 37 shell! |
| S310 | rollout-2026-12-17T06-26-31-01a28240-7043-70e3-b7a3-8a98bfe76e53.jsonl | — | — | — | — |
| S311 | rollout-2026-12-17T07-48-00-01a2828b-0aab-7072-a1b6-15e7d079fef5.jsonl | — | — | — | — |
| S312 | rollout-2026-12-17T09-16-22-01a282db-f14c-7c12-9c4d-e1ee81a8e570.jsonl | 47 context (cmd) | 42 serena.read_file | 47 context (cmd) | 42 serena.read_file |
| S313 | rollout-2026-12-17T09-17-32-01a282dd-0647-7962-94f3-b5a0b3d807c1.jsonl | — | — | — | — |
| S314 | rollout-2026-12-17T09-46-25-01a282f7-7630-7360-bcd6-001090340570.jsonl | 40 context (read) | 35 context | 40 context (read) | 35 context |
| S315 | rollout-2026-12-17T09-46-40-01a282f7-b184-75c0-afb9-1843a064199e.jsonl | 41 context (read) | 36 context | 41 context (read) | 36 context |
| S316 | rollout-2026-12-17T09-56-25-01a28300-9dc2-75b0-b2a0-9e949c39d2d5.jsonl | 62 serena.list_dir (list) | 57 serena.list_dir | — | — |
| S317 | rollout-2026-12-17T09-56-32-01a28300-b986-74c0-a325-9c4dba37c169.jsonl | 251 serena.search_for_pattern (search) | 250 serena.read_file | — | — |
| S318 | rollout-2026-12-17T09-56-39-01a28300-d5b3-7722-863e-cc38e4f0b93b.jsonl | — | — | — | — |
| S319 | rollout-2026-12-17T09-56-47-01a28300-f1d5-7dc3-bb18-bc77cf6441f6.jsonl | — | — | — | — |
| S320 | rollout-2026-12-17T10-26-06-01a2831b-cb2a-7fa1-ae92-f25ef1ecc856.jsonl | 36 context (cmd) | 31 shell | 36 context (cmd) | 31 shell |
| S321 | rollout-2026-12-17T10-30-06-01a2831f-746f-70c1-950f-806157728639.jsonl | 776 serena.search_for_pattern (search) | 775 serena.search_for_pattern | — | — |
| S322 | rollout-2026-12-17T10-46-38-01a2832e-977a-7fd0-bc3e-7a4a7dd9be57.jsonl | — | — | — | — |
| S323 | rollout-2026-12-17T11-33-51-01a28359-d0ed-7190-bcd8-486c76a06ece.jsonl | 72 context (status) | 61 serena.read_file | 72 context (status) | 61 serena.read_file |
| S324 | rollout-2026-12-17T11-44-48-01a28363-d7f3-7450-9be6-dcdc6b008f06.jsonl | — | — | — | — |
| S325 | rollout-2026-12-17T12-20-45-01a28384-c04e-7492-93b1-d7f47a5fea2a.jsonl | 74 context (status) | 73 serena.search_for_pattern | 74 context (status) | 73 serena.search_for_pattern |
| S326 | rollout-2026-12-17T12-31-44-01a2838e-cf93-7391-9fe6-261cdf293fb4.jsonl | — | — | — | — |
| S327 | rollout-2026-12-17T12-46-51-01a2839c-a818-75a0-ba20-841633302346.jsonl | 151 context (list) | 143 context | 151 context (list) | 143 context |
| S328 | rollout-2026-12-17T12-50-21-01a2839f-dbb9-7fc3-b864-ef64dd695390.jsonl | — | — | — | — |
| S329 | rollout-2026-12-17T12-50-31-01a283a0-0481-72b3-bf81-05bc0a3d9b1d.jsonl | — | — | — | — |
| S330 | rollout-2026-12-17T12-50-41-01a283a0-282d-7f12-9c0e-1e324f0435be.jsonl | — | — | — | — |
| S331 | rollout-2026-12-17T14-23-23-01a283f5-06b4-7d92-9a47-f711a2b723a2.jsonl | — | — | — | — |
| S332 | rollout-2026-12-17T14-25-53-01a283f7-53f6-7b23-9dce-0c11d09af70b.jsonl | 80 context (status) | 74 context | 80 context (status) | 74 context |
| S333 | rollout-2026-12-17T14-26-04-01a283f7-7ec8-71d3-8bbb-023aca3b0c55.jsonl | — | — | — | — |
| S334 | rollout-2026-12-17T14-26-15-01a283f7-a941-7932-9c8f-90f105de8b13.jsonl | — | — | — | — |
| S335 | rollout-2026-12-17T14-46-17-01a28409-fe30-77d1-9293-5fb92f91f57a.jsonl | — | — | — | — |
| S336 | rollout-2026-12-17T14-59-48-01a28416-60eb-7122-b967-12cb40257fc8.jsonl | — | — | — | — |
| S337 | rollout-2026-12-17T15-02-50-01a28419-26a9-7c03-9ab5-bec5014924c7.jsonl | — | — | — | — |
| S338 | rollout-2026-12-17T15-03-00-01a28419-4c4a-7cb0-af29-449dae8f6f19.jsonl | — | — | — | — |
| S339 | rollout-2026-12-17T15-03-10-01a28419-7650-7bf0-8a4a-113d8c8b1e74.jsonl | — | — | — | — |
| S340 | rollout-2026-12-17T15-05-15-01a2841b-5ba1-78f1-a216-59706520277e.jsonl | 1578 context (status) | 1577 synapse.browser_debugger | 1578 context (status) | 1577 synapse.browser_debugger |
| S341 | rollout-2026-12-17T15-08-08-01a2841d-fff0-75a1-b9df-d7b02aa439b7.jsonl | — | — | — | — |
| S342 | rollout-2026-12-17T15-08-16-01a2841e-1de4-7a90-b6ec-78cee033c412.jsonl | — | — | — | — |
| S343 | rollout-2026-12-17T15-44-21-01a2843f-2a38-7b63-9768-b6d4bf6da638.jsonl | 391 context (read) | 385 context | 391 context (read) | 385 context |
| S344 | rollout-2026-12-17T15-46-46-01a28441-60a8-7803-bc1e-78e60ef9547f.jsonl | — | — | — | — |
| S345 | rollout-2026-12-17T15-46-54-01a28441-7ea0-76c2-80cc-d3ae1e50c235.jsonl | 712 context (status) | 704 context | 712 context (status) | 704 context |
| S346 | rollout-2026-12-17T15-47-01-01a28441-989e-7df3-b60c-c46a67a4abdb.jsonl | — | — | — | — |
| S347 | rollout-2026-12-17T15-56-42-01a2844a-761c-7dd3-9055-bf33de1d073c.jsonl | — | — | — | — |
| S348 | rollout-2026-12-17T15-56-51-01a2844a-9b8d-7381-9f4c-343fd148aad2.jsonl | 97 shell (read) | 82 context-mode.ctx_index | 97 shell (read) | 82 context-mode.ctx_index |
| S349 | rollout-2026-12-17T16-37-15-01a2846f-95e5-7cc0-a5f5-47e299b57079.jsonl | 1990 serena.read_file (read) | 1967 serena.read_file | — | — |
| S350 | rollout-2026-12-17T16-37-25-01a2846f-bd77-7a30-9209-3b5b8bac0a2b.jsonl | — | — | — | — |
| S351 | rollout-2026-12-17T16-37-33-01a2846f-dd76-7ed1-b4b9-28786c018d15.jsonl | 1197 serena.read_file (read) | 1179 serena.search_for_pattern | — | — |
| S352 | rollout-2026-12-17T16-49-32-01a2847a-d498-7671-a68d-e1fab245013c.jsonl | 5163 serena.read_file (read) | 5117 shell | — | — |
| S353 | rollout-2026-12-17T21-11-40-01a2856a-d42b-76d2-a35a-4f8bcf8cba52.jsonl | — | — | — | — |
| S354 | rollout-2026-12-17T21-11-58-01a2856b-16d3-7fc3-9b97-32da0a2075a6.jsonl | — | — | — | — |
| S355 | rollout-2026-12-17T21-55-58-01a28593-52bc-7d81-aaf6-829ed6387ed4.jsonl | — | — | — | — |
| S356 | rollout-2026-12-17T22-00-47-01a28597-bfaf-7843-9ccd-6e5470d2ecb5.jsonl | — | — | — | — |
| S357 | rollout-2026-12-18T01-43-11-01a28663-66f3-7010-b985-f34ec79f649b.jsonl | 1409 serena.read_file (read) | 1386 serena.read_file | — | — |
| S358 | rollout-2026-12-18T01-43-17-01a28663-7f31-73c1-888e-7dfcfd5216dc.jsonl | 2741 serena.read_file (read) | 2734 shell | — | — |
| S359 | rollout-2026-12-18T01-43-26-01a28663-a3a5-7a91-9a25-2a4393fa8f31.jsonl | — | — | — | — |
| S360 | rollout-2026-12-18T04-19-25-01a286f2-6ffd-7c21-8d49-3b7968f1659f.jsonl | — | — | — | — |
| S361 | rollout-2026-12-18T04-19-31-01a286f2-8758-7512-b17f-d1d3886cb746.jsonl | 2629 context (status) | 2619 context | 2629 context (status) | 2619 context |
| S362 | rollout-2026-12-18T05-40-23-01a2873c-93e2-7bb3-80f8-7605967201ce.jsonl | — | — | — | — |
| S363 | rollout-2026-12-18T09-20-02-01a28805-a5b1-7a63-baf8-cc3b4abdc1ce.jsonl | — | — | — | — |
| S364 | rollout-2026-12-18T15-49-07-01a28969-e08f-7170-a33b-597b0494f896.jsonl | — | — | — | — |
| S365 | rollout-2026-12-18T15-49-46-01a2896a-79f8-7c70-b9bb-5661d90c330a.jsonl | 254 shell (list) | 249 shell | 254 shell (list) | 249 shell |
| S366 | rollout-2026-12-18T16-17-00-01a28983-67bc-7761-a253-91d56d557156.jsonl | — | — | — | — |
| S367 | rollout-2026-12-18T16-18-39-01a28984-ed8e-73f1-ba80-50ec7bc12174.jsonl | — | — | — | — |
| S368 | rollout-2026-12-18T16-30-32-01a2898f-cdf2-7af3-8d7b-eb99f0dd8b8e.jsonl | 613 context (cmd) | 612 serena.create_text_file | 613 context (cmd) | 612 serena.create_text_file |
| S369 | rollout-2026-12-18T16-30-45-01a2898f-fe02-75b3-b203-9b1fb45be0d3.jsonl | 789 context (cmd) | 788 serena.replace_content | 789 context (cmd) | 788 serena.replace_content |
| S370 | rollout-2026-12-18T16-30-52-01a28990-1b18-7730-947c-fd55e6b1fb85.jsonl | — | — | — | — |
| S371 | rollout-2026-12-18T16-48-25-01a289a0-2dba-7af2-a26c-9530107dc403.jsonl | — | — | — | — |
| S372 | rollout-2026-12-18T16-49-30-01a289a1-2926-7532-8869-9b66ca9a9158.jsonl | — | — | — | — |
| S373 | rollout-2026-12-18T16-56-27-01a289a7-88f6-7da2-99e0-f7963ef02507.jsonl | — | — | — | — |
| S374 | rollout-2026-12-18T19-59-18-01a28a4e-ee6a-73d1-abae-a541ce23522a.jsonl | — | — | — | — |
| S375 | rollout-2026-12-18T19-59-26-01a28a4f-0e05-71c2-b5d4-0298aae4c001.jsonl | — | — | — | — |
| S376 | rollout-2026-12-18T19-59-38-01a28a4f-3d46-7fa2-9244-36da6b198ba5.jsonl | 70 context (cmd) | 59 gitea.search_repos | 70 context (cmd) | 59 gitea.search_repos |
| S377 | rollout-2026-12-18T20-02-09-01a28a51-8961-7693-a494-4abda4666761.jsonl | — | — | — | — |
| S378 | rollout-2026-12-18T20-10-00-01a28a58-bab4-7063-8b10-c6ec29f84024.jsonl | — | — | — | — |
| S379 | rollout-2026-12-18T20-16-45-01a28a5e-e9d9-7bc3-96bb-414be39a78af.jsonl | — | — | — | — |
| S380 | rollout-2026-12-18T20-16-59-01a28a5f-1e45-7580-8402-bb77fcd5a29b.jsonl | 300 context (cmd) | 290 context | 300 context (cmd) | 290 context |
| S381 | rollout-2026-12-18T20-18-41-01a28a60-ac02-7ed3-9ace-ba4935a7db27.jsonl | — | — | — | — |
| S382 | rollout-2026-12-18T20-26-54-01a28a68-345b-7ed0-b294-f9b057c5bcb3.jsonl | — | — | — | — |
| S383 | rollout-2026-12-18T21-24-27-01a28a9c-e4cf-7583-bfae-649bf955cb34.jsonl | — | — | — | — |
| S384 | rollout-2026-12-18T21-25-12-01a28a9d-9248-7092-b7cc-eb08b5eb7cb3.jsonl | 185 shell (status) | 184 gitea.list_issues | 185 shell (status) | 184 gitea.list_issues |
| S385 | rollout-2026-12-18T21-27-03-01a28a9f-441b-7923-8883-ebb9dcae1131.jsonl | 132 context (status) | 131 serena.search_for_pattern! | 132 context (status) | 131 serena.search_for_pattern! |
| S386 | rollout-2026-12-18T21-27-11-01a28a9f-6533-73b0-bdb0-21452c59a17d.jsonl | — | — | — | — |
| S387 | rollout-2026-12-18T21-30-39-01a28aa2-92ec-7160-9cb0-75c819d9f73b.jsonl | — | — | — | — |
| S388 | rollout-2026-12-18T21-39-48-01a28aaa-f153-7710-9ecd-88990cabcd68.jsonl | — | — | — | — |
| S389 | rollout-2026-12-18T21-44-29-01a28aaf-3b3f-7413-a2ad-b3a7af2bdc1f.jsonl | — | — | — | — |
| S390 | rollout-2026-12-18T21-45-31-01a28ab0-2ee8-7713-ada0-ec4cf5692dad.jsonl | 229 shell (cmd) | 215 serena.replace_content | 229 shell (cmd) | 215 serena.replace_content |
| S391 | rollout-2026-12-18T21-50-43-01a28ab4-ee90-75f3-8397-4480d709a36e.jsonl | 50 shell (status) | 49 serena.search_for_pattern | 50 shell (status) | 49 serena.search_for_pattern |

</details>

<details>
<summary>Counts by task, including tasks with no candidate</summary>

C = command records. R = reads. CC and RC = candidate commands and candidate reads. A command that reads a file can be in both. Same = unchanged read, list and search totals. Out = outside signals before exclusions. Path = repeated read paths. Wait = narrow waiting commands. Empty = empty control returns. The main analysis covers turns with scanned operations. For completeness, the appendix includes other turn IDs with zero attributable actions.

| Session and turn line | C | R | CC | RC | Same | Out | Path | Wait | Empty | Turn tokens |
|---|---|---|---|---|---|---|---|---|---|---|
| S001:2 | 11 | 19 | 1 | 1 | 0 | 2 | 2 | 0 | 4 | 3,022,604 |
| S002:30 | 1 | 12 | 0 | 0 | 0 | 1 | 2 | 0 | 3 | 992,769 |
| S002:139 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 485,467 |
| S003:33 | 3 | 10 | 1 | 1 | 0 | 2 | 0 | 0 | 6 | 1,460,567 |
| S004:43 | 1 | 12 | 0 | 0 | 0 | 1 | 2 | 0 | 4 | 1,540,032 |
| S004:179 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 456,236 |
| S005:2 | 15 | 47 | 0 | 0 | 0 | 4 | 10 | 0 | 0 | 3,496,091 |
| S006:31 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 708,141 |
| S007:34 | 2 | 10 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 1,261,031 |
| S007:182 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 160,768 |
| S008:37 | 3 | 15 | 0 | 0 | 0 | 2 | 1 | 0 | 0 | 1,301,218 |
| S009:2 | 7 | 13 | 0 | 0 | 0 | 3 | 5 | 0 | 0 | 1,024,660 |
| S010:27 | 4 | 12 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 787,748 |
| S011:2 | 7 | 10 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,252,610 |
| S012:30 | 2 | 16 | 0 | 0 | 0 | 1 | 5 | 0 | 0 | 1,097,676 |
| S013:33 | 0 | 8 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 526,286 |
| S014:2 | 18 | 13 | 2 | 2 | 2 | 1 | 0 | 0 | 7 | 2,715,925 |
| S015:35 | 2 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 9 | 1,321,586 |
| S015:158 | 0 | 10 | 0 | 0 | 0 | 0 | 3 | 0 | 1 | 1,054,945 |
| S016:38 | 1 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 11 | 1,350,389 |
| S016:175 | 0 | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 550,352 |
| S017:41 | 5 | 7 | 0 | 0 | 0 | 1 | 1 | 0 | 7 | 1,748,841 |
| S018:2 | 9 | 37 | 0 | 0 | 0 | 1 | 8 | 0 | 1 | 3,099,619 |
| S019:38 | 2 | 8 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 880,096 |
| S019:142 | 0 | 10 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 613,051 |
| S019:195 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 457,693 |
| S020:41 | 5 | 36 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 1,357,669 |
| S021:44 | 2 | 31 | 0 | 0 | 0 | 1 | 14 | 0 | 3 | 1,619,181 |
| S022:2 | 19 | 28 | 0 | 0 | 0 | 1 | 6 | 0 | 3 | 4,233,147 |
| S023:29 | 1 | 9 | 0 | 0 | 0 | 1 | 2 | 0 | 0 | 726,057 |
| S023:110 | 0 | 15 | 0 | 0 | 0 | 0 | 10 | 0 | 0 | 670,840 |
| S023:182 | 0 | 18 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 509,851 |
| S024:2 | 9 | 38 | 0 | 0 | 0 | 1 | 15 | 0 | 0 | 1,419,996 |
| S025:33 | 0 | 24 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 608,215 |
| S026:36 | 2 | 9 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 540,531 |
| S027:39 | 1 | 11 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 413,331 |
| S027:105 | 0 | 11 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 746,071 |
| S028:2 | 14 | 32 | 0 | 0 | 0 | 1 | 13 | 0 | 0 | 5,765,130 |
| S029:42 | 0 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 743,876 |
| S029:122 | 0 | 5 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 332,080 |
| S029:158 | 0 | 19 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 649,193 |
| S029:229 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 196,978 |
| S030:2 | 97 | 65 | 79 | 0 | 0 | 82 | 21 | 0 | 12 | 28,618,040 |
| S031:32 | 3 | 40 | 0 | 0 | 0 | 1 | 29 | 0 | 1 | 7,853,788 |
| S032:35 | 3 | 33 | 0 | 0 | 0 | 1 | 12 | 0 | 0 | 1,612,760 |
| S032:196 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 419,319 |
| S033:38 | 1 | 21 | 0 | 0 | 0 | 1 | 2 | 0 | 0 | 749,523 |
| S033:143 | 2 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 523,583 |
| S034:2 | 13 | 26 | 4 | 1 | 1 | 8 | 16 | 0 | 0 | 1,181,289 |
| S035:2 | 50 | 187 | 2 | 0 | 0 | 5 | 2 | 0 | 15 | 16,823,597 |
| S036:2 | 31 | 148 | 0 | 0 | 0 | 3 | 18 | 0 | 9 | 14,748,946 |
| S037:2 | 30 | 173 | 2 | 1 | 1 | 8 | 59 | 0 | 14 | 20,265,226 |
| S038:2 | 22 | 156 | 1 | 7 | 7 | 5 | 13 | 0 | 18 | 24,561,615 |
| S039:54 | 0 | 20 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 1,070,426 |
| S040:57 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,852,592 |
| S041:50 | 3 | 18 | 0 | 0 | 0 | 2 | 1 | 0 | 2 | 4,082,418 |
| S042:53 | 0 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 2,416,745 |
| S043:56 | 2 | 19 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 6,681,290 |
| S044:52 | 2 | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 3,384,713 |
| S045:59 | 2 | 43 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 6,158,401 |
| S046:55 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,303,820 |
| S047:62 | 4 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 7,325,459 |
| S048:2 | 8 | 100 | 0 | 3 | 3 | 3 | 16 | 0 | 0 | 8,519,666 |
| S049:36 | 0 | 25 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 840,137 |
| S050:39 | 0 | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,022,245 |
| S051:42 | 0 | 33 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 3,771,633 |
| S052:2 | 11 | 33 | 0 | 1 | 1 | 2 | 17 | 0 | 0 | 4,521,293 |
| S053:36 | 11 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 872,364 |
| S054:39 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 646,188 |
| S055:2 | 40 | 116 | 0 | 8 | 8 | 4 | 42 | 0 | 0 | 10,644,810 |
| S056:57 | 0 | 46 | 0 | 0 | 0 | 0 | 16 | 0 | 0 | 2,054,604 |
| S056:229 | 0 | 37 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 2,002,564 |
| S057:2 | 30 | 51 | 0 | 8 | 8 | 4 | 31 | 0 | 0 | 3,308,127 |
| S058:37 | 0 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 580,901 |
| S059:2 | 26 | 155 | 0 | 1 | 1 | 2 | 56 | 0 | 4 | 12,311,197 |
| S060:32 | 5 | 161 | 0 | 4 | 5 | 1 | 69 | 0 | 1 | 6,087,640 |
| S060:573 | 0 | 54 | 0 | 0 | 0 | 0 | 14 | 0 | 0 | 2,859,281 |
| S061:35 | 7 | 119 | 0 | 5 | 7 | 1 | 46 | 0 | 3 | 6,149,980 |
| S062:38 | 5 | 158 | 0 | 2 | 2 | 1 | 57 | 0 | 1 | 7,692,034 |
| S062:587 | 0 | 51 | 0 | 0 | 0 | 0 | 12 | 0 | 0 | 2,654,144 |
| S063:2 | 36 | 128 | 0 | 4 | 4 | 3 | 51 | 0 | 0 | 12,007,129 |
| S064:26 | 4 | 30 | 0 | 0 | 0 | 2 | 5 | 0 | 0 | 1,564,612 |
| S064:235 | 4 | 38 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 3,228,945 |
| S065:29 | 2 | 17 | 0 | 0 | 0 | 2 | 6 | 0 | 0 | 1,209,438 |
| S065:190 | 0 | 20 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,172,592 |
| S065:298 | 0 | 70 | 0 | 0 | 0 | 0 | 12 | 0 | 0 | 4,871,849 |
| S066:111 | 0 | 13 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 1,330,637 |
| S066:198 | 5 | 17 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 1,836,825 |
| S067:2 | 32 | 315 | 0 | 14 | 14 | 3 | 153 | 0 | 0 | 21,039,329 |
| S068:27 | 7 | 19 | 0 | 0 | 0 | 2 | 6 | 0 | 0 | 871,496 |
| S068:174 | 5 | 53 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 2,575,550 |
| S069:57 | 4 | 105 | 0 | 2 | 2 | 0 | 5 | 0 | 0 | 7,537,076 |
| S069:548 | 0 | 38 | 0 | 1 | 1 | 0 | 2 | 0 | 0 | 3,388,255 |
| S070:60 | 0 | 44 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,505,891 |
| S070:295 | 5 | 14 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 1,930,710 |
| S070:438 | 0 | 72 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,971,513 |
| S071:2 | 33 | 40 | 0 | 10 | 10 | 7 | 30 | 0 | 0 | 9,914,997 |
| S072:73 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 487,777 |
| S073:147 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 934,640 |
| S074:2 | 17 | 100 | 0 | 1 | 2 | 4 | 5 | 0 | 0 | 19,193,736 |
| S075:2 | 66 | 104 | 0 | 1 | 1 | 4 | 34 | 0 | 54 | 39,979,498 |
| S076:2 | 41 | 50 | 0 | 1 | 1 | 4 | 17 | 0 | 1 | 12,859,949 |
| S077:2 | 33 | 82 | 0 | 4 | 4 | 3 | 28 | 0 | 12 | 18,851,616 |
| S078:2 | 43 | 48 | 0 | 0 | 0 | 4 | 7 | 0 | 4 | 11,625,960 |
| S079:36 | 5 | 18 | 0 | 0 | 0 | 1 | 2 | 0 | 0 | 1,155,684 |
| S079:168 | 1 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 599,012 |
| S080:38 | 0 | 26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,231,680 |
| S080:177 | 0 | 54 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,683,363 |
| S081:39 | 0 | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 1,831,800 |
| S081:197 | 0 | 22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,874,625 |
| S082:34 | 2 | 8 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 770,083 |
| S082:117 | 0 | 11 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 778,509 |
| S083:141 | 5 | 23 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 4,409,211 |
| S084:2 | 54 | 77 | 0 | 2 | 2 | 3 | 10 | 0 | 43 | 26,823,788 |
| S085:2 | 35 | 131 | 1 | 8 | 8 | 4 | 42 | 0 | 17 | 27,906,583 |
| S086:2 | 46 | 127 | 0 | 12 | 12 | 3 | 22 | 0 | 30 | 34,892,840 |
| S087:2 | 38 | 151 | 0 | 15 | 15 | 2 | 28 | 0 | 31 | 37,830,719 |
| S088:29 | 2 | 46 | 0 | 0 | 0 | 2 | 0 | 0 | 7 | 5,267,361 |
| S088:463 | 0 | 53 | 0 | 5 | 6 | 0 | 8 | 0 | 8 | 9,372,236 |
| S089:31 | 3 | 19 | 0 | 0 | 0 | 3 | 3 | 0 | 2 | 1,484,091 |
| S089:225 | 0 | 13 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 846,483 |
| S090:32 | 2 | 44 | 0 | 0 | 0 | 2 | 3 | 0 | 6 | 5,437,873 |
| S090:472 | 0 | 13 | 0 | 0 | 0 | 0 | 1 | 0 | 7 | 5,389,007 |
| S091:31 | 6 | 35 | 0 | 0 | 0 | 4 | 4 | 0 | 3 | 2,585,976 |
| S092:34 | 2 | 20 | 0 | 0 | 0 | 2 | 0 | 0 | 5 | 2,373,261 |
| S092:278 | 0 | 11 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 696,341 |
| S093:35 | 2 | 47 | 0 | 0 | 0 | 2 | 7 | 0 | 9 | 4,064,386 |
| S093:420 | 2 | 39 | 0 | 0 | 0 | 0 | 8 | 0 | 3 | 8,519,702 |
| S094:34 | 2 | 26 | 0 | 0 | 0 | 2 | 3 | 0 | 1 | 1,533,456 |
| S095:37 | 5 | 24 | 0 | 0 | 0 | 5 | 1 | 0 | 6 | 2,140,207 |
| S095:283 | 0 | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 917,264 |
| S096:35 | 0 | 26 | 0 | 0 | 0 | 0 | 0 | 0 | 9 | 3,949,190 |
| S096:374 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 2,688,235 |
| S096:571 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 494,779 |
| S097:38 | 0 | 29 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 3,592,553 |
| S098:41 | 0 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 6 | 1,831,222 |
| S098:224 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 954,180 |
| S098:305 | 0 | 21 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 987,124 |
| S099:353 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 754,170 |
| S100:2 | 29 | 52 | 0 | 9 | 9 | 3 | 23 | 0 | 50 | 14,837,552 |
| S101:2 | 37 | 119 | 0 | 1 | 1 | 3 | 8 | 0 | 35 | 35,624,136 |
| S102:2 | 31 | 159 | 0 | 10 | 11 | 3 | 19 | 0 | 33 | 37,969,279 |
| S103:2 | 40 | 81 | 0 | 1 | 2 | 3 | 21 | 0 | 40 | 55,188,903 |
| S104:2 | 37 | 164 | 0 | 4 | 6 | 3 | 6 | 0 | 44 | 49,757,151 |
| S105:27 | 3 | 32 | 0 | 0 | 0 | 2 | 0 | 0 | 9 | 4,482,586 |
| S105:386 | 0 | 29 | 0 | 0 | 0 | 0 | 4 | 0 | 10 | 8,360,714 |
| S105:823 | 0 | 16 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,130,573 |
| S106:30 | 3 | 59 | 0 | 0 | 0 | 2 | 12 | 0 | 9 | 6,624,860 |
| S106:547 | 0 | 33 | 0 | 0 | 0 | 0 | 6 | 0 | 15 | 10,412,776 |
| S107:27 | 3 | 44 | 0 | 0 | 0 | 2 | 5 | 0 | 8 | 6,963,862 |
| S107:517 | 4 | 75 | 0 | 1 | 1 | 0 | 14 | 0 | 4 | 12,313,959 |
| S107:1045 | 0 | 7 | 0 | 0 | 0 | 0 | 3 | 0 | 1 | 3,417,995 |
| S108:33 | 3 | 72 | 0 | 1 | 2 | 2 | 12 | 0 | 6 | 4,473,324 |
| S108:447 | 0 | 36 | 0 | 0 | 0 | 0 | 1 | 0 | 9 | 6,453,428 |
| S109:30 | 2 | 97 | 0 | 2 | 2 | 2 | 9 | 0 | 14 | 18,279,220 |
| S109:1096 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,954,125 |
| S110:32 | 2 | 49 | 0 | 0 | 0 | 1 | 0 | 0 | 12 | 5,471,150 |
| S110:435 | 0 | 19 | 0 | 0 | 0 | 0 | 1 | 0 | 11 | 9,072,982 |
| S111:33 | 3 | 101 | 0 | 0 | 0 | 2 | 38 | 0 | 16 | 19,261,442 |
| S111:1050 | 0 | 33 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 4,130,155 |
| S112:35 | 2 | 47 | 0 | 0 | 0 | 2 | 0 | 0 | 11 | 8,546,485 |
| S112:614 | 0 | 20 | 0 | 0 | 0 | 0 | 1 | 0 | 10 | 9,381,649 |
| S113:36 | 6 | 7 | 0 | 0 | 0 | 1 | 0 | 0 | 7 | 1,267,984 |
| S113:175 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 676,531 |
| S114:35 | 1 | 26 | 0 | 0 | 0 | 1 | 0 | 0 | 7 | 3,297,787 |
| S115:38 | 1 | 16 | 0 | 0 | 0 | 1 | 1 | 0 | 3 | 1,567,312 |
| S115:198 | 0 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 926,757 |
| S116:38 | 2 | 31 | 0 | 0 | 0 | 1 | 0 | 0 | 9 | 4,767,832 |
| S116:410 | 0 | 18 | 0 | 0 | 0 | 0 | 1 | 0 | 5 | 4,413,015 |
| S117:2 | 16 | 48 | 0 | 0 | 0 | 3 | 10 | 0 | 25 | 10,040,691 |
| S118:2 | 26 | 65 | 1 | 2 | 2 | 3 | 1 | 0 | 8 | 9,014,229 |
| S119:2 | 15 | 105 | 0 | 2 | 7 | 2 | 3 | 0 | 21 | 11,962,488 |
| S120:2 | 16 | 99 | 0 | 0 | 0 | 4 | 0 | 0 | 3 | 8,282,869 |
| S121:27 | 3 | 11 | 0 | 0 | 0 | 2 | 2 | 0 | 0 | 696,495 |
| S122:30 | 2 | 10 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 586,030 |
| S123:27 | 2 | 66 | 0 | 0 | 0 | 2 | 2 | 0 | 1 | 3,290,846 |
| S124:30 | 2 | 23 | 0 | 0 | 0 | 2 | 0 | 0 | 3 | 4,554,421 |
| S125:29 | 0 | 44 | 0 | 0 | 3 | 0 | 0 | 0 | 1 | 2,385,442 |
| S125:245 | 6 | 22 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 3,343,939 |
| S126:38 | 3 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 854,139 |
| S127:150 | 6 | 11 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 2,320,106 |
| S128:130 | 5 | 41 | 0 | 3 | 3 | 0 | 4 | 0 | 1 | 5,739,868 |
| S129:153 | 8 | 10 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 2,973,815 |
| S130:137 | 7 | 27 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 4,455,307 |
| S131:2 | 3 | 6 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 349,097 |
| S132:2 | 2 | 13 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 382,537 |
| S133:41 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 48,339 |
| S134:40 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 52,314 |
| S135:43 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S136:44 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S137:2 | 14 | 43 | 6 | 0 | 0 | 9 | 5 | 0 | 3 | 3,804,137 |
| S138:57 | 12 | 6 | 9 | 5 | 0 | 12 | 0 | 0 | 1 | 2,718,620 |
| S139:60 | 14 | 2 | 5 | 1 | 0 | 5 | 0 | 0 | 0 | 1,541,000 |
| S139:170 | 0 | 27 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 1,439,239 |
| S140:2 | 4 | 127 | 0 | 22 | 24 | 2 | 51 | 0 | 7 | 12,955,886 |
| S141:2 | 7 | 175 | 0 | 2 | 2 | 3 | 12 | 0 | 7 | 26,598,988 |
| S142:2 | 4 | 108 | 0 | 7 | 8 | 1 | 11 | 0 | 2 | 12,175,225 |
| S143:2 | 8 | 68 | 0 | 0 | 5 | 1 | 10 | 0 | 8 | 8,569,297 |
| S144:2 | 6 | 100 | 0 | 0 | 3 | 1 | 7 | 0 | 8 | 9,720,064 |
| S145:2 | 15 | 51 | 0 | 1 | 2 | 2 | 16 | 0 | 4 | 9,188,809 |
| S146:2 | 2 | 93 | 0 | 21 | 21 | 3 | 39 | 0 | 15 | 7,419,595 |
| S147:2 | 5 | 92 | 0 | 11 | 13 | 1 | 38 | 0 | 5 | 11,441,464 |
| S148:2 | 6 | 57 | 0 | 0 | 0 | 1 | 23 | 0 | 3 | 6,157,696 |
| S149:2 | 3 | 121 | 0 | 0 | 0 | 3 | 6 | 0 | 8 | 7,933,680 |
| S150:2 | 4 | 181 | 0 | 2 | 2 | 1 | 11 | 0 | 24 | 9,421,298 |
| S151:2 | 3 | 113 | 0 | 0 | 0 | 3 | 11 | 0 | 9 | 9,939,000 |
| S152:2 | 3 | 22 | 0 | 0 | 0 | 3 | 0 | 0 | 7 | 7,981,654 |
| S153:68 | 0 | 18 | 0 | 0 | 0 | 0 | 0 | 0 | 9 | 6,704,549 |
| S154:71 | 0 | 34 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 9,199,431 |
| S155:74 | 0 | 37 | 0 | 0 | 0 | 0 | 2 | 0 | 6 | 8,901,112 |
| S156:2 | 6 | 196 | 0 | 3 | 6 | 2 | 34 | 0 | 31 | 28,431,222 |
| S157:2 | 7 | 114 | 0 | 1 | 2 | 2 | 7 | 0 | 25 | 21,479,322 |
| S158:2 | 7 | 147 | 0 | 0 | 0 | 2 | 14 | 0 | 17 | 17,110,220 |
| S159:2 | 5 | 81 | 0 | 0 | 0 | 2 | 8 | 0 | 15 | 13,799,621 |
| S160:2 | 7 | 24 | 0 | 0 | 0 | 3 | 4 | 0 | 1 | 1,663,425 |
| S161:2 | 7 | 38 | 0 | 0 | 0 | 1 | 5 | 0 | 2 | 6,783,231 |
| S162:2 | 4 | 90 | 0 | 1 | 1 | 2 | 11 | 0 | 5 | 36,702,349 |
| S163:2 | 6 | 217 | 0 | 30 | 34 | 3 | 65 | 0 | 17 | 41,173,994 |
| S164:2 | 5 | 206 | 0 | 7 | 7 | 4 | 34 | 0 | 22 | 35,496,006 |
| S165:2 | 2 | 48 | 0 | 1 | 17 | 1 | 20 | 0 | 1 | 9,345,616 |
| S166:2 | 7 | 140 | 0 | 2 | 2 | 3 | 28 | 0 | 7 | 21,449,692 |
| S167:2 | 12 | 134 | 0 | 11 | 11 | 1 | 47 | 0 | 19 | 12,413,398 |
| S168:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S169:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S170:2 | 43 | 21 | 0 | 2 | 2 | 0 | 7 | 0 | 0 | 5,304,800 |
| S171:2 | 53 | 29 | 24 | 0 | 3 | 28 | 7 | 0 | 77 | 18,829,585 |
| S172:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 12,006 |
| S172:19 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 14,994 |
| S172:33 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 17,777 |
| S172:44 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 25,498 |
| S172:56 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 26,238 |
| S172:68 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 29,890 |
| S172:80 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 32,874 |
| S172:91 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 36,478 |
| S172:103 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 37,233 |
| S172:115 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 40,216 |
| S172:127 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 42,076 |
| S172:139 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 45,131 |
| S172:150 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 47,542 |
| S172:161 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50,488 |
| S172:173 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 53,373 |
| S172:185 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 54,375 |
| S172:197 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 55,600 |
| S172:209 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 56,706 |
| S172:221 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 57,824 |
| S172:233 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 59,343 |
| S172:244 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 60,216 |
| S172:256 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 62,747 |
| S172:267 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 66,295 |
| S172:278 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 67,771 |
| S172:292 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 68,302 |
| S172:306 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 69,250 |
| S172:320 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 70,443 |
| S172:332 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 71,906 |
| S172:344 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 75,210 |
| S172:357 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 76,170 |
| S172:373 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 78,295 |
| S172:386 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 79,161 |
| S172:402 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 81,598 |
| S172:415 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 85,805 |
| S172:426 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 87,895 |
| S172:438 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 91,928 |
| S172:450 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 94,324 |
| S172:461 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 98,904 |
| S172:473 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 101,919 |
| S172:484 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 104,427 |
| S172:496 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 106,972 |
| S172:507 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 111,030 |
| S173:2 | 7 | 119 | 0 | 5 | 14 | 1 | 27 | 0 | 28 | 19,753,351 |
| S174:2 | 12 | 130 | 0 | 9 | 9 | 2 | 21 | 0 | 17 | 24,348,038 |
| S175:46 | 0 | 21 | 0 | 1 | 1 | 0 | 1 | 0 | 3 | 4,017,817 |
| S176:49 | 0 | 47 | 0 | 1 | 1 | 0 | 2 | 0 | 3 | 4,786,447 |
| S177:52 | 0 | 29 | 0 | 0 | 0 | 0 | 12 | 0 | 6 | 5,640,257 |
| S178:2 | 6 | 116 | 0 | 5 | 6 | 1 | 34 | 0 | 1 | 20,312,061 |
| S179:346 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,010,090 |
| S180:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21,001 |
| S180:26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 24,437 |
| S181:349 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 992,141 |
| S182:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,566 |
| S183:361 | 0 | 30 | 0 | 0 | 1 | 0 | 2 | 0 | 0 | 2,110,595 |
| S184:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 18,951 |
| S184:32 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,531 |
| S185:2 | 7 | 153 | 0 | 3 | 3 | 1 | 46 | 0 | 27 | 20,182,166 |
| S186:2 | 6 | 113 | 0 | 0 | 0 | 3 | 4 | 0 | 1 | 10,250,001 |
| S189:2 | 6 | 1 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 646,401 |
| S190:2 | 15 | 254 | 0 | 27 | 30 | 0 | 93 | 0 | 68 | 34,249,578 |
| S191:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,251 |
| S192:71 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S193:2 | 5 | 204 | 0 | 10 | 10 | 3 | 60 | 0 | 27 | 24,605,290 |
| S194:2 | 3 | 49 | 0 | 0 | 0 | 4 | 9 | 0 | 17 | 27,885,224 |
| S195:2 | 2 | 240 | 0 | 42 | 42 | 1 | 94 | 0 | 22 | 27,854,545 |
| S196:2 | 4 | 79 | 0 | 1 | 1 | 3 | 10 | 0 | 2 | 11,326,279 |
| S197:2 | 4 | 167 | 0 | 5 | 5 | 3 | 36 | 0 | 20 | 20,522,607 |
| S198:2 | 10 | 52 | 0 | 1 | 2 | 3 | 5 | 0 | 25 | 10,965,053 |
| S199:2 | 3 | 114 | 0 | 0 | 0 | 1 | 51 | 0 | 33 | 11,381,761 |
| S200:2 | 34 | 6 | 21 | 0 | 0 | 24 | 2 | 0 | 4 | 3,396,825 |
| S200:473 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S200:481 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 79,206 |
| S200:493 | 26 | 0 | 21 | 0 | 0 | 24 | 0 | 0 | 0 | 4,333,794 |
| S201:241 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 809,761 |
| S201:313 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 656,413 |
| S201:364 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 972,627 |
| S202:2 | 54 | 74 | 18 | 4 | 4 | 25 | 18 | 0 | 23 | 16,444,974 |
| S202:1383 | 40 | 51 | 4 | 5 | 5 | 5 | 11 | 0 | 10 | 25,776,102 |
| S202:2406 | 5 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 3,426,346 |
| S202:2533 | 51 | 6 | 4 | 0 | 0 | 5 | 1 | 0 | 68 | 10,068,456 |
| S202:3406 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 77,340 |
| S202:3424 | 408 | 307 | 3 | 41 | 41 | 13 | 144 | 1 | 109 | 254,664,614 |
| S202:15927 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 919,657 |
| S203:50 | 3 | 37 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,247,703 |
| S203:324 | 1 | 51 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 3,681,383 |
| S204:53 | 1 | 51 | 0 | 1 | 1 | 0 | 1 | 0 | 2 | 3,280,235 |
| S204:337 | 13 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,744,011 |
| S205:56 | 3 | 41 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 4,167,333 |
| S205:420 | 10 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,035,073 |
| S206:401 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 338,313 |
| S208:595 | 8 | 7 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 2,350,844 |
| S208:719 | 61 | 36 | 0 | 0 | 0 | 0 | 4 | 0 | 1 | 36,768,118 |
| S208:2039 | 266 | 343 | 22 | 11 | 12 | 26 | 173 | 2 | 200 | 187,406,289 |
| S209:600 | 113 | 42 | 1 | 0 | 0 | 1 | 10 | 0 | 9 | 45,629,631 |
| S209:2194 | 463 | 267 | 0 | 2 | 2 | 5 | 79 | 0 | 80 | 111,745,865 |
| S209:8270 | 79 | 20 | 20 | 0 | 0 | 20 | 6 | 0 | 9 | 18,752,539 |
| S210:603 | 50 | 12 | 0 | 2 | 2 | 2 | 5 | 0 | 23 | 16,363,067 |
| S210:1298 | 519 | 308 | 195 | 1 | 1 | 195 | 84 | 1 | 118 | 197,313,444 |
| S211:5 | 185 | 87 | 5 | 1 | 1 | 9 | 22 | 0 | 31 | 53,536,958 |
| S211:2863 | 131 | 69 | 0 | 0 | 0 | 0 | 22 | 0 | 63 | 47,655,934 |
| S211:5861 | 131 | 57 | 0 | 0 | 0 | 0 | 14 | 0 | 55 | 68,402,749 |
| S212:70 | 2 | 18 | 0 | 0 | 0 | 1 | 6 | 0 | 0 | 1,516,868 |
| S212:238 | 4 | 11 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,485,058 |
| S212:363 | 2 | 17 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 1,013,024 |
| S212:459 | 5 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 1,833,631 |
| S212:551 | 3 | 14 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,457,803 |
| S212:651 | 3 | 10 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,138,067 |
| S212:724 | 3 | 18 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 1,568,064 |
| S212:830 | 1 | 26 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 2,706,114 |
| S212:976 | 0 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,120,386 |
| S212:1055 | 13 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 24 | 11,597,493 |
| S212:1407 | 7 | 9 | 0 | 0 | 0 | 0 | 1 | 0 | 18 | 9,221,242 |
| S212:1677 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 2,586,444 |
| S212:1748 | 5 | 20 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 3,377,607 |
| S212:1905 | 9 | 26 | 0 | 0 | 0 | 0 | 13 | 0 | 4 | 1,701,287 |
| S212:2166 | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 318,684 |
| S212:2207 | 17 | 31 | 0 | 0 | 0 | 0 | 13 | 0 | 8 | 6,597,929 |
| S212:2728 | 19 | 16 | 0 | 0 | 0 | 0 | 2 | 0 | 15 | 16,346,429 |
| S213:124 | 7 | 19 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 2,081,011 |
| S213:322 | 6 | 9 | 0 | 0 | 2 | 0 | 2 | 0 | 0 | 2,139,528 |
| S213:483 | 2 | 9 | 0 | 0 | 0 | 0 | 3 | 0 | 1 | 1,316,327 |
| S213:567 | 5 | 26 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 3,299,532 |
| S213:774 | 4 | 22 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 3,226,563 |
| S213:938 | 2 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,488,355 |
| S213:1005 | 12 | 25 | 0 | 0 | 0 | 0 | 4 | 0 | 22 | 15,481,001 |
| S213:1478 | 6 | 9 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 4,414,444 |
| S213:1619 | 5 | 26 | 0 | 0 | 0 | 0 | 12 | 0 | 7 | 4,857,762 |
| S213:1925 | 8 | 9 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 991,845 |
| S213:2050 | 13 | 21 | 0 | 0 | 0 | 0 | 3 | 0 | 6 | 5,198,885 |
| S213:2500 | 9 | 21 | 0 | 0 | 0 | 0 | 6 | 0 | 4 | 4,601,066 |
| S214:127 | 4 | 23 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 1,818,532 |
| S214:311 | 2 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 785,911 |
| S214:382 | 5 | 12 | 0 | 1 | 1 | 0 | 2 | 0 | 5 | 2,480,994 |
| S214:533 | 4 | 22 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 2,388,093 |
| S214:698 | 3 | 24 | 0 | 1 | 1 | 0 | 12 | 0 | 0 | 2,666,823 |
| S214:854 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 667,755 |
| S214:886 | 2 | 30 | 0 | 1 | 1 | 0 | 8 | 0 | 0 | 2,750,349 |
| S214:1024 | 2 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 3,165,701 |
| S214:1132 | 17 | 27 | 0 | 0 | 0 | 0 | 9 | 0 | 44 | 22,436,606 |
| S214:1788 | 9 | 17 | 0 | 1 | 4 | 0 | 7 | 0 | 2 | 4,050,781 |
| S214:2053 | 0 | 8 | 0 | 0 | 0 | 0 | 4 | 0 | 1 | 614,005 |
| S214:2159 | 5 | 20 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 1,326,669 |
| S214:2354 | 11 | 17 | 0 | 0 | 0 | 0 | 4 | 0 | 4 | 2,469,209 |
| S214:2585 | 5 | 33 | 0 | 0 | 0 | 0 | 12 | 0 | 6 | 5,292,113 |
| S214:2973 | 3 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,623,854 |
| S214:3084 | 2 | 18 | 0 | 0 | 0 | 0 | 6 | 0 | 4 | 4,077,298 |
| S218:2 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 132,250 |
| S218:46 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 764,675 |
| S218:195 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 40,542 |
| S218:208 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 40,675 |
| S218:221 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 209,858 |
| S218:259 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S219:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 16,230 |
| S219:22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 16,747 |
| S219:36 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 17,202 |
| S220:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 19,401 |
| S220:26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 22,853 |
| S220:40 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 26,755 |
| S220:54 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 30,131 |
| S221:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 19,605 |
| S221:29 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 22,234 |
| S222:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S225:2 | 49 | 59 | 1 | 0 | 0 | 3 | 16 | 0 | 15 | 75,322,775 |
| S226:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 16,524 |
| S226:22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 17,054 |
| S226:36 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21,844 |
| S226:48 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 26,451 |
| S226:64 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 28,168 |
| S226:77 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 29,283 |
| S226:89 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 30,402 |
| S226:103 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 31,846 |
| S226:115 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 33,982 |
| S226:127 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 35,918 |
| S226:139 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 37,825 |
| S226:152 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 40,666 |
| S226:164 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 43,331 |
| S226:176 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 46,578 |
| S226:188 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 48,193 |
| S226:199 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50,168 |
| S226:213 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50,892 |
| S226:225 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 53,183 |
| S226:237 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 54,845 |
| S226:250 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 56,237 |
| S226:262 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 58,214 |
| S226:274 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 60,404 |
| S226:287 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 62,737 |
| S226:299 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 64,140 |
| S226:311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 66,099 |
| S226:323 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 67,711 |
| S226:336 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 68,523 |
| S226:348 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 69,251 |
| S226:360 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 70,523 |
| S226:372 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 72,142 |
| S226:384 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 74,942 |
| S226:395 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 76,160 |
| S226:407 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 77,301 |
| S226:419 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 79,272 |
| S226:431 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 80,516 |
| S226:443 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 81,839 |
| S226:455 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 87,058 |
| S226:467 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 88,265 |
| S226:479 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 90,209 |
| S226:493 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 91,130 |
| S226:505 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 92,695 |
| S226:517 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 93,988 |
| S226:529 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 95,492 |
| S226:542 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 97,665 |
| S226:555 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 98,893 |
| S226:567 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 101,140 |
| S226:579 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 102,051 |
| S226:591 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 103,772 |
| S226:603 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 104,966 |
| S226:615 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 106,962 |
| S226:627 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 108,474 |
| S226:638 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 109,675 |
| S226:650 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 111,139 |
| S226:662 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 112,557 |
| S226:674 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 113,684 |
| S226:686 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 116,127 |
| S226:698 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 117,201 |
| S226:710 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 118,174 |
| S226:722 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 118,559 |
| S226:736 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 119,642 |
| S226:748 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 120,974 |
| S226:760 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 122,014 |
| S226:772 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 123,920 |
| S226:784 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 124,978 |
| S226:796 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 126,489 |
| S226:808 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 127,585 |
| S226:820 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 128,771 |
| S226:832 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 129,887 |
| S226:844 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 130,713 |
| S226:856 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 132,553 |
| S226:867 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 133,923 |
| S226:879 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 135,927 |
| S226:891 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 136,842 |
| S226:903 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 138,218 |
| S226:915 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 141,004 |
| S226:927 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 143,668 |
| S226:939 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 144,852 |
| S226:951 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 145,880 |
| S226:963 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 146,751 |
| S226:975 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 148,659 |
| S226:987 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 151,056 |
| S226:999 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 153,174 |
| S226:1010 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 154,629 |
| S226:1022 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 157,046 |
| S226:1034 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 158,546 |
| S226:1046 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 160,849 |
| S226:1058 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 161,889 |
| S226:1070 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 163,429 |
| S226:1082 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 165,891 |
| S226:1094 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 167,525 |
| S226:1106 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 168,713 |
| S226:1118 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 170,541 |
| S226:1130 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 171,578 |
| S226:1142 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 172,814 |
| S226:1154 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 173,831 |
| S226:1166 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 175,312 |
| S226:1178 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 176,605 |
| S226:1190 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 177,322 |
| S226:1202 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 178,567 |
| S226:1214 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 180,004 |
| S226:1226 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 181,265 |
| S226:1238 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 183,941 |
| S226:1249 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 187,719 |
| S226:1261 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 190,669 |
| S226:1273 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 193,003 |
| S226:1287 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 193,776 |
| S226:1299 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 195,316 |
| S226:1311 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 196,727 |
| S226:1323 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 198,325 |
| S226:1335 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 200,644 |
| S226:1348 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 284,098 |
| S226:1367 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 97,133 |
| S226:1396 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 99,622 |
| S226:1408 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 100,992 |
| S226:1420 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 102,165 |
| S226:1432 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 104,148 |
| S226:1444 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 108,300 |
| S226:1456 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 109,213 |
| S226:1468 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 111,218 |
| S226:1480 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 112,161 |
| S227:43 | 3 | 20 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 941,368 |
| S227:180 | 2 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,037,384 |
| S228:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,104 |
| S229:46 | 4 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 969,080 |
| S229:179 | 0 | 10 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,374,742 |
| S229:314 | 0 | 12 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,145,036 |
| S230:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,563 |
| S231:85 | 8 | 9 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,116,456 |
| S231:216 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 161,819 |
| S232:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,005 |
| S232:27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 28,193 |
| S232:43 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 33,082 |
| S233:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 19,962 |
| S233:27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 24,198 |
| S233:43 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 29,224 |
| S233:57 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 35,528 |
| S233:69 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 47,131 |
| S234:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20,451 |
| S235:2 | 11 | 10 | 3 | 0 | 0 | 7 | 2 | 0 | 0 | 2,704,506 |
| S236:37 | 2 | 20 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 1,930,187 |
| S237:40 | 2 | 22 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 933,321 |
| S238:5 | 102 | 35 | 8 | 0 | 0 | 11 | 8 | 0 | 6 | 27,818,384 |
| S238:1803 | 41 | 64 | 0 | 0 | 0 | 0 | 45 | 0 | 2 | 20,630,771 |
| S238:3162 | 50 | 56 | 0 | 0 | 0 | 1 | 21 | 0 | 0 | 26,168,883 |
| S238:4602 | 52 | 83 | 0 | 1 | 1 | 0 | 44 | 0 | 1 | 25,445,947 |
| S238:6248 | 39 | 49 | 0 | 0 | 0 | 0 | 24 | 1 | 0 | 16,481,184 |
| S238:7174 | 18 | 27 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 18,085,357 |
| S238:8201 | 26 | 52 | 0 | 0 | 0 | 0 | 19 | 0 | 1 | 14,728,293 |
| S238:9272 | 72 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 2 | 22,456,758 |
| S238:10379 | 10 | 17 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 8,926,737 |
| S238:10785 | 8 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 671,820 |
| S239:38 | 7 | 12 | 0 | 0 | 0 | 2 | 4 | 0 | 0 | 612,618 |
| S239:140 | 0 | 12 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 564,484 |
| S239:219 | 5 | 9 | 2 | 0 | 0 | 2 | 2 | 0 | 0 | 739,373 |
| S239:317 | 6 | 22 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 1,495,067 |
| S239:473 | 1 | 5 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 569,827 |
| S239:527 | 1 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,082,126 |
| S239:606 | 3 | 28 | 0 | 0 | 0 | 0 | 12 | 0 | 0 | 3,486,433 |
| S239:835 | 0 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 742,741 |
| S239:875 | 2 | 12 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,734,228 |
| S239:970 | 2 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,159,734 |
| S239:1024 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 844,150 |
| S239:1062 | 2 | 21 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,758,618 |
| S239:1204 | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 978,380 |
| S239:1242 | 1 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,415,951 |
| S239:1300 | 1 | 22 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 3,245,206 |
| S239:1419 | 2 | 23 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 3,509,326 |
| S239:1551 | 0 | 18 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 1,308,241 |
| S240:41 | 4 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 986,470 |
| S240:199 | 5 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 706,555 |
| S240:286 | 0 | 18 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 1,669,112 |
| S240:472 | 3 | 18 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 2,057,184 |
| S240:649 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,117,487 |
| S240:716 | 3 | 21 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 2,788,105 |
| S240:895 | 2 | 18 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,730,374 |
| S240:1044 | 0 | 14 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 2,450,010 |
| S240:1167 | 2 | 6 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,113,088 |
| S240:1219 | 0 | 8 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 756,756 |
| S240:1256 | 2 | 11 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,805,545 |
| S240:1371 | 0 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,155,689 |
| S240:1449 | 1 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,813,813 |
| S240:1532 | 0 | 16 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 2,598,315 |
| S240:1634 | 2 | 8 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,083,203 |
| S240:1698 | 1 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 820,615 |
| S240:1826 | 0 | 33 | 0 | 0 | 0 | 0 | 12 | 0 | 0 | 969,807 |
| S240:1977 | 0 | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 535,767 |
| S240:2044 | 0 | 10 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 857,331 |
| S241:338 | 3 | 31 | 0 | 0 | 0 | 1 | 15 | 0 | 0 | 4,070,580 |
| S241:609 | 2 | 30 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 4,328,824 |
| S241:811 | 1 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,190,644 |
| S241:895 | 3 | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,126,776 |
| S241:983 | 4 | 16 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 3,196,715 |
| S241:1122 | 4 | 8 | 0 | 1 | 1 | 0 | 2 | 0 | 0 | 1,761,960 |
| S241:1244 | 2 | 19 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,534,781 |
| S241:1458 | 0 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,257,455 |
| S241:1572 | 0 | 23 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,603,584 |
| S241:1787 | 0 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,615,692 |
| S241:1903 | 0 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 2,725,284 |
| S241:2047 | 7 | 6 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 2,902,359 |
| S241:2189 | 0 | 16 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 2,716,083 |
| S241:2329 | 10 | 5 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,736,818 |
| S242:2 | 7 | 196 | 0 | 1 | 0 | 3 | 168 | 0 | 0 | 4,729,465 |
| S243:2 | 20 | 116 | 7 | 6 | 0 | 10 | 91 | 0 | 0 | 3,302,744 |
| S244:2 | 12 | 105 | 2 | 2 | 0 | 5 | 85 | 0 | 0 | 3,252,325 |
| S245:2 | 23 | 113 | 11 | 11 | 0 | 12 | 83 | 0 | 0 | 2,176,409 |
| S246:2 | 15 | 83 | 4 | 4 | 0 | 6 | 64 | 0 | 0 | 2,232,754 |
| S247:2 | 23 | 85 | 1 | 1 | 0 | 2 | 64 | 0 | 0 | 2,555,736 |
| S248:2 | 18 | 95 | 2 | 1 | 0 | 2 | 69 | 0 | 0 | 2,144,489 |
| S249:2 | 15 | 71 | 2 | 1 | 0 | 2 | 55 | 0 | 0 | 2,269,151 |
| S250:2 | 13 | 89 | 0 | 0 | 0 | 2 | 72 | 0 | 0 | 1,959,941 |
| S251:2 | 18 | 106 | 0 | 0 | 0 | 10 | 84 | 0 | 0 | 2,824,174 |
| S252:2 | 12 | 138 | 1 | 1 | 0 | 2 | 111 | 0 | 0 | 4,086,183 |
| S253:2 | 13 | 105 | 1 | 1 | 0 | 2 | 83 | 0 | 4 | 2,997,308 |
| S254:2 | 15 | 112 | 1 | 1 | 0 | 5 | 90 | 0 | 0 | 2,740,081 |
| S255:5 | 136 | 156 | 0 | 1 | 1 | 9 | 70 | 0 | 39 | 66,708,519 |
| S255:4128 | 53 | 15 | 0 | 0 | 0 | 0 | 4 | 0 | 8 | 47,686,473 |
| S255:5946 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 236,312 |
| S255:5963 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 951,230 |
| S255:5999 | 30 | 12 | 0 | 0 | 0 | 0 | 4 | 0 | 16 | 4,280,660 |
| S255:6541 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 62,641 |
| S255:6558 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| S255:6567 | 15 | 20 | 1 | 0 | 0 | 2 | 3 | 0 | 5 | 17,443,027 |
| S255:7923 | 91 | 48 | 0 | 1 | 1 | 4 | 9 | 2 | 7 | 62,770,030 |
| S255:11761 | 81 | 27 | 3 | 0 | 0 | 7 | 9 | 2 | 12 | 37,357,766 |
| S255:13675 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,617,257 |
| S256:5 | 114 | 120 | 25 | 0 | 0 | 36 | 92 | 0 | 57 | 50,565,070 |
| S256:2612 | 27 | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 9 | 2,511,782 |
| S256:3092 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 8 | 1,815,234 |
| S256:3317 | 48 | 50 | 0 | 1 | 1 | 1 | 26 | 0 | 5 | 9,529,565 |
| S257:72 | 12 | 28 | 0 | 0 | 0 | 1 | 16 | 0 | 0 | 2,685,480 |
| S258:75 | 11 | 44 | 0 | 0 | 0 | 0 | 31 | 0 | 0 | 4,354,802 |
| S259:158 | 6 | 23 | 0 | 0 | 0 | 1 | 4 | 0 | 0 | 2,131,743 |
| S260:161 | 11 | 28 | 0 | 0 | 0 | 1 | 6 | 0 | 0 | 2,456,343 |
| S261:164 | 18 | 17 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 2,149,384 |
| S261:376 | 1 | 26 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 1,989,601 |
| S261:532 | 8 | 28 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 3,068,673 |
| S261:726 | 5 | 10 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,386,533 |
| S261:857 | 4 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 710,253 |
| S261:895 | 5 | 25 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 3,354,187 |
| S261:1078 | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,051,866 |
| S261:1121 | 5 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,671,265 |
| S261:1232 | 5 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,077,727 |
| S262:281 | 1 | 44 | 0 | 0 | 0 | 1 | 35 | 0 | 0 | 2,369,572 |
| S263:728 | 1 | 10 | 0 | 0 | 0 | 1 | 5 | 0 | 0 | 1,279,848 |
| S263:794 | 1 | 3 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 884,460 |
| S264:886 | 7 | 62 | 0 | 0 | 0 | 1 | 22 | 0 | 5 | 2,924,771 |
| S264:1252 | 2 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 527,070 |
| S264:1297 | 7 | 8 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,059,475 |
| S264:1396 | 5 | 24 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 1,918,243 |
| S264:1545 | 1 | 16 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 761,362 |
| S264:1602 | 4 | 28 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 2,932,412 |
| S264:1789 | 1 | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 945,432 |
| S264:1843 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,298,864 |
| S264:1909 | 3 | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,689,358 |
| S264:1996 | 6 | 3 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,589,364 |
| S265:898 | 9 | 25 | 0 | 0 | 0 | 1 | 7 | 0 | 7 | 2,254,742 |
| S265:1228 | 14 | 22 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 2,701,805 |
| S265:1514 | 18 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,637,652 |
| S265:1748 | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 832,234 |
| S265:1803 | 3 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,119,491 |
| S265:1873 | 5 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 642,952 |
| S265:1918 | 6 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 932,595 |
| S265:1973 | 13 | 10 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 4,760,321 |
| S266:292 | 104 | 245 | 7 | 1 | 9 | 7 | 101 | 0 | 11 | 63,521,352 |
| S266:4260 | 18 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 11,544,905 |
| S266:4709 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 681,186 |
| S266:4739 | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,507,485 |
| S267:296 | 16 | 19 | 0 | 0 | 0 | 2 | 3 | 0 | 0 | 4,621,470 |
| S267:704 | 72 | 112 | 7 | 10 | 3 | 10 | 58 | 0 | 8 | 49,570,834 |
| S267:3752 | 1 | 9 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 3,561,825 |
| S267:3938 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 10,468,577 |
| S267:4425 | 10 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,134,154 |
| S267:4551 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9,367,121 |
| S268:300 | 19 | 60 | 0 | 0 | 0 | 2 | 15 | 0 | 2 | 12,771,809 |
| S268:1126 | 52 | 161 | 1 | 0 | 0 | 1 | 73 | 0 | 8 | 46,915,919 |
| S268:3859 | 0 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,684,078 |
| S268:3997 | 31 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 8,625,808 |
| S268:4341 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,424,909 |
| S269:5 | 64 | 55 | 11 | 3 | 3 | 14 | 25 | 0 | 2 | 10,239,842 |
| S269:1067 | 31 | 24 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 6,094,211 |
| S269:1431 | 5 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 829,341 |
| S269:1477 | 54 | 28 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 15,441,761 |
| S270:40 | 6 | 10 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 664,392 |
| S270:153 | 1 | 10 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 709,446 |
| S270:237 | 2 | 10 | 0 | 1 | 1 | 0 | 3 | 0 | 0 | 521,312 |
| S270:295 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 487,374 |
| S270:342 | 6 | 11 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,209,401 |
| S270:458 | 1 | 5 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 831,143 |
| S271:43 | 8 | 12 | 0 | 0 | 0 | 1 | 3 | 0 | 0 | 1,102,622 |
| S271:215 | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 363,796 |
| S271:264 | 1 | 10 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 528,336 |
| S271:334 | 5 | 17 | 0 | 0 | 0 | 0 | 12 | 0 | 0 | 1,278,929 |
| S272:46 | 7 | 16 | 0 | 0 | 0 | 1 | 7 | 0 | 0 | 1,040,850 |
| S272:203 | 3 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 426,797 |
| S272:254 | 1 | 9 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 482,806 |
| S272:308 | 1 | 16 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 648,313 |
| S272:380 | 4 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 951,105 |
| S272:460 | 5 | 10 | 0 | 1 | 0 | 1 | 3 | 0 | 1 | 1,965,483 |
| S273:2 | 4 | 5 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 493,390 |
| S274:2 | 7 | 4 | 0 | 0 | 0 | 6 | 1 | 0 | 0 | 334,880 |
| S275:2 | 1 | 2 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 210,574 |
| S276:3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 23,594 |
| S277:2 | 13 | 32 | 0 | 7 | 7 | 1 | 17 | 0 | 0 | 2,214,781 |
| S278:2 | 37 | 36 | 0 | 0 | 0 | 3 | 18 | 0 | 0 | 3,075,821 |
| S279:2 | 14 | 38 | 0 | 2 | 2 | 5 | 13 | 0 | 2 | 1,917,418 |
| S280:2 | 16 | 48 | 5 | 2 | 0 | 8 | 16 | 0 | 0 | 2,796,037 |
| S281:2 | 7 | 29 | 0 | 0 | 0 | 1 | 9 | 0 | 2 | 2,570,702 |
| S282:2 | 18 | 28 | 2 | 0 | 0 | 5 | 6 | 0 | 4 | 2,923,800 |
| S283:2 | 14 | 39 | 0 | 0 | 0 | 3 | 9 | 0 | 1 | 4,407,544 |
| S284:2 | 3 | 13 | 0 | 0 | 0 | 2 | 5 | 0 | 0 | 493,975 |
| S284:125 | 1 | 17 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 503,209 |
| S285:2 | 12 | 27 | 0 | 0 | 0 | 2 | 15 | 0 | 0 | 669,236 |
| S286:2 | 13 | 22 | 3 | 2 | 0 | 7 | 13 | 0 | 0 | 1,138,268 |
| S287:2 | 5 | 42 | 0 | 0 | 0 | 3 | 9 | 0 | 0 | 964,463 |
| S288:2 | 3 | 13 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 754,519 |
| S289:2 | 13 | 36 | 1 | 0 | 0 | 5 | 8 | 0 | 0 | 2,429,744 |
| S290:2 | 4 | 34 | 2 | 2 | 0 | 4 | 5 | 0 | 0 | 2,316,273 |
| S290:309 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 91,876 |
| S291:2 | 27 | 34 | 3 | 0 | 0 | 6 | 4 | 0 | 6 | 4,808,553 |
| S292:2 | 21 | 129 | 0 | 1 | 2 | 1 | 57 | 0 | 1 | 8,206,715 |
| S293:2 | 11 | 21 | 0 | 0 | 0 | 3 | 4 | 0 | 0 | 1,807,149 |
| S294:2 | 12 | 53 | 0 | 0 | 0 | 5 | 8 | 0 | 1 | 1,732,850 |
| S295:2 | 15 | 20 | 0 | 0 | 0 | 3 | 7 | 0 | 1 | 1,309,064 |
| S296:2 | 13 | 15 | 2 | 0 | 0 | 4 | 1 | 0 | 4 | 1,410,499 |
| S297:2 | 28 | 49 | 0 | 0 | 0 | 8 | 11 | 0 | 0 | 2,190,734 |
| S298:2 | 14 | 14 | 0 | 0 | 0 | 5 | 2 | 0 | 0 | 701,462 |
| S299:2 | 18 | 47 | 0 | 0 | 0 | 2 | 24 | 0 | 0 | 1,910,844 |
| S300:2 | 9 | 7 | 0 | 0 | 0 | 3 | 2 | 0 | 0 | 757,635 |
| S301:2 | 13 | 23 | 0 | 0 | 0 | 2 | 10 | 0 | 0 | 935,320 |
| S302:2 | 13 | 10 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 576,477 |
| S303:2 | 9 | 14 | 0 | 0 | 0 | 4 | 1 | 0 | 0 | 1,024,273 |
| S304:2 | 18 | 17 | 6 | 0 | 0 | 10 | 6 | 0 | 1 | 1,830,387 |
| S305:2 | 12 | 14 | 0 | 0 | 0 | 3 | 4 | 0 | 0 | 997,083 |
| S306:2 | 11 | 9 | 0 | 0 | 0 | 3 | 0 | 0 | 1 | 870,167 |
| S307:2 | 18 | 15 | 8 | 3 | 3 | 11 | 8 | 0 | 0 | 1,426,418 |
| S308:2 | 15 | 19 | 0 | 0 | 0 | 1 | 5 | 0 | 0 | 1,691,561 |
| S309:2 | 24 | 9 | 1 | 0 | 0 | 2 | 0 | 0 | 0 | 3,219,783 |
| S310:2 | 6 | 14 | 0 | 0 | 0 | 5 | 9 | 0 | 0 | 806,731 |
| S311:3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 23,137 |
| S312:2 | 13 | 40 | 1 | 0 | 0 | 2 | 5 | 0 | 5 | 6,676,762 |
| S313:2 | 29 | 38 | 0 | 0 | 0 | 1 | 3 | 0 | 10 | 7,967,534 |
| S314:2 | 16 | 66 | 3 | 3 | 0 | 6 | 20 | 0 | 0 | 4,644,099 |
| S315:2 | 10 | 60 | 3 | 4 | 1 | 7 | 23 | 0 | 9 | 5,467,830 |
| S316:2 | 16 | 71 | 0 | 1 | 3 | 13 | 23 | 0 | 4 | 11,326,378 |
| S317:2 | 19 | 152 | 0 | 29 | 31 | 12 | 65 | 0 | 25 | 18,717,647 |
| S318:2 | 14 | 62 | 0 | 0 | 0 | 8 | 30 | 0 | 3 | 6,581,501 |
| S319:2 | 12 | 37 | 0 | 0 | 0 | 7 | 3 | 0 | 0 | 5,610,445 |
| S320:2 | 18 | 30 | 7 | 0 | 0 | 15 | 15 | 0 | 0 | 2,181,172 |
| S321:2 | 40 | 145 | 0 | 0 | 1 | 12 | 66 | 0 | 2 | 9,886,854 |
| S322:2 | 9 | 31 | 0 | 0 | 0 | 2 | 26 | 0 | 1 | 2,522,384 |
| S323:2 | 41 | 15 | 4 | 4 | 4 | 10 | 9 | 0 | 6 | 6,384,091 |
| S324:2 | 24 | 2 | 0 | 0 | 0 | 4 | 1 | 0 | 0 | 3,666,882 |
| S325:2 | 23 | 29 | 2 | 0 | 0 | 6 | 24 | 0 | 0 | 3,316,632 |
| S327:2 | 64 | 55 | 6 | 1 | 0 | 9 | 7 | 0 | 1 | 25,226,160 |
| S328:61 | 6 | 25 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 1,331,224 |
| S328:270 | 7 | 19 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 1,793,615 |
| S328:456 | 4 | 11 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,037,071 |
| S328:599 | 2 | 12 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 929,531 |
| S328:676 | 1 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,849,448 |
| S329:65 | 7 | 16 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 911,344 |
| S329:233 | 8 | 13 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,109,177 |
| S329:428 | 1 | 19 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 1,516,783 |
| S329:564 | 3 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,441,669 |
| S329:657 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5,725,730 |
| S330:69 | 3 | 30 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 1,830,292 |
| S330:360 | 5 | 9 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 1,760,203 |
| S330:532 | 3 | 25 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 2,091,550 |
| S330:700 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,045,370 |
| S330:1084 | 0 | 18 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 3,199,865 |
| S331:2 | 60 | 53 | 0 | 0 | 0 | 3 | 24 | 0 | 0 | 18,299,955 |
| S332:54 | 41 | 60 | 1 | 0 | 0 | 2 | 26 | 0 | 0 | 37,890,357 |
| S333:58 | 35 | 57 | 0 | 0 | 0 | 1 | 22 | 0 | 0 | 34,860,231 |
| S334:62 | 31 | 57 | 0 | 0 | 0 | 1 | 24 | 0 | 0 | 45,904,854 |
| S336:2 | 11 | 5 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 800,664 |
| S337:45 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,246,235 |
| S338:48 | 4 | 10 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 1,841,141 |
| S339:51 | 5 | 7 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,073,793 |
| S340:2 | 79 | 25 | 2 | 0 | 0 | 2 | 8 | 0 | 0 | 30,623,185 |
| S340:2331 | 545 | 440 | 16 | 23 | 22 | 17 | 146 | 0 | 11 | 387,235,820 |
| S340:27657 | 30 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 14,665,323 |
| S340:28228 | 10 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 10,962,641 |
| S340:28577 | 9 | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 11,727,538 |
| S340:28939 | 7 | 13 | 0 | 0 | 0 | 0 | 4 | 0 | 1 | 11,286,309 |
| S340:29249 | 12 | 10 | 0 | 0 | 0 | 1 | 3 | 0 | 1 | 16,694,888 |
| S340:29706 | 9 | 6 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 12,016,081 |
| S340:30006 | 11 | 9 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 16,615,332 |
| S340:30418 | 14 | 25 | 0 | 0 | 0 | 0 | 10 | 0 | 0 | 30,138,101 |
| S340:31256 | 28 | 12 | 0 | 0 | 0 | 1 | 3 | 0 | 1 | 15,293,179 |
| S340:32433 | 51 | 17 | 0 | 0 | 0 | 1 | 4 | 0 | 1 | 18,526,929 |
| S340:33286 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,290,298 |
| S340:33334 | 4 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 3,949,340 |
| S340:33495 | 42 | 9 | 0 | 0 | 0 | 1 | 1 | 0 | 2 | 7,360,703 |
| S340:35062 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 826,006 |
| S340:35187 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 107,221 |
| S340:35202 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 109,150 |
| S340:35217 | 8 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3,995,349 |
| S340:35485 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,062,935 |
| S341:39 | 2 | 15 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 547,936 |
| S341:140 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 925,495 |
| S341:252 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,135,005 |
| S341:617 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,915,495 |
| S342:42 | 4 | 29 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 985,960 |
| S342:240 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 971,064 |
| S342:330 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 801,868 |
| S342:458 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,344,548 |
| S343:2 | 55 | 96 | 1 | 1 | 0 | 5 | 42 | 0 | 0 | 17,006,673 |
| S343:1320 | 9 | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 4,972,035 |
| S343:1552 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,035,800 |
| S343:1598 | 95 | 124 | 0 | 0 | 0 | 1 | 58 | 0 | 13 | 67,399,016 |
| S343:5219 | 83 | 13 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 9,664,196 |
| S343:6018 | 25 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,944,905 |
| S343:6287 | 26 | 37 | 1 | 1 | 1 | 0 | 22 | 0 | 0 | 4,253,548 |
| S343:6620 | 198 | 105 | 12 | 0 | 0 | 18 | 38 | 1 | 10 | 40,851,026 |
| S343:8999 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 83,088 |
| S344:47 | 6 | 21 | 0 | 0 | 0 | 1 | 6 | 0 | 0 | 754,289 |
| S344:177 | 3 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 784,867 |
| S344:281 | 4 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 922,783 |
| S344:390 | 3 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,185,417 |
| S345:51 | 5 | 24 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 605,621 |
| S345:166 | 4 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 797,936 |
| S345:266 | 1 | 13 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 587,802 |
| S345:340 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,124,990 |
| S345:439 | 7 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 560,888 |
| S345:484 | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 477,936 |
| S345:520 | 11 | 6 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,496,741 |
| S345:685 | 11 | 8 | 1 | 0 | 0 | 4 | 0 | 0 | 0 | 1,401,063 |
| S345:774 | 4 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,997,738 |
| S345:927 | 2 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,110,647 |
| S345:985 | 4 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,147,073 |
| S346:55 | 4 | 27 | 0 | 0 | 0 | 0 | 10 | 0 | 0 | 864,558 |
| S346:185 | 3 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 704,818 |
| S346:265 | 2 | 22 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 680,155 |
| S346:341 | 2 | 21 | 0 | 0 | 0 | 0 | 10 | 0 | 0 | 795,374 |
| S348:2 | 20 | 13 | 2 | 2 | 1 | 14 | 0 | 0 | 0 | 486,320 |
| S348:123 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 48,490 |
| S348:135 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50,521 |
| S348:147 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50,913 |
| S348:159 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 55,569 |
| S348:171 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 174,310 |
| S349:791 | 4 | 10 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 4,956,420 |
| S349:995 | 1 | 12 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 1,851,795 |
| S349:1075 | 4 | 18 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 1,823,596 |
| S349:1250 | 1 | 30 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 899,008 |
| S349:1452 | 0 | 10 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 627,792 |
| S349:1545 | 3 | 32 | 0 | 0 | 0 | 0 | 16 | 0 | 0 | 2,559,786 |
| S349:1836 | 2 | 39 | 0 | 5 | 5 | 0 | 19 | 0 | 0 | 3,338,367 |
| S349:2108 | 4 | 23 | 0 | 3 | 3 | 0 | 8 | 0 | 0 | 3,150,054 |
| S349:2310 | 5 | 31 | 0 | 3 | 3 | 0 | 12 | 0 | 0 | 5,936,139 |
| S349:2610 | 3 | 24 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 3,885,157 |
| S349:2908 | 6 | 16 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9,595,257 |
| S349:3591 | 3 | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11,782,689 |
| S349:4149 | 6 | 26 | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 10,969,892 |
| S349:4844 | 8 | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 8,079,133 |
| S349:5339 | 9 | 34 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 15,680,105 |
| S349:6112 | 11 | 35 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 13,635,209 |
| S349:7079 | 14 | 105 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 37,605,303 |
| S349:9059 | 8 | 40 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11,951,745 |
| S349:9857 | 6 | 38 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 11,994,920 |
| S349:10386 | 6 | 31 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,669,919 |
| S349:10857 | 6 | 31 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,448,924 |
| S349:11313 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 2,310,756 |
| S349:11433 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,594,999 |
| S349:11519 | 8 | 33 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11,042,712 |
| S349:12010 | 8 | 43 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 13,569,877 |
| S349:12881 | 6 | 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11,411,916 |
| S349:13316 | 3 | 21 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 3,329,106 |
| S349:13537 | 5 | 15 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,837,399 |
| S349:13799 | 3 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,197,777 |
| S349:13895 | 5 | 25 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,087,060 |
| S349:14089 | 3 | 26 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 4,502,114 |
| S349:14319 | 7 | 23 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 6,496,249 |
| S349:14640 | 6 | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,035,161 |
| S349:14888 | 7 | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,715,474 |
| S349:15260 | 1 | 19 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,840,217 |
| S349:15421 | 4 | 23 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 3,018,846 |
| S349:15596 | 2 | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,970,120 |
| S349:15676 | 0 | 14 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 3,266,942 |
| S349:15816 | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,210,476 |
| S349:15865 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,192,864 |
| S349:15928 | 3 | 12 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 635,752 |
| S349:16033 | 1 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 315,303 |
| S349:16083 | 0 | 21 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 958,367 |
| S349:16205 | 1 | 9 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 412,178 |
| S349:16256 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 340,002 |
| S349:16287 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 258,101 |
| S349:16311 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,276,749 |
| S349:16427 | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,865,363 |
| S349:16572 | 5 | 14 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 1,777,203 |
| S349:16721 | 4 | 17 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 1,575,305 |
| S349:16847 | 3 | 38 | 0 | 0 | 1 | 0 | 15 | 0 | 0 | 3,066,966 |
| S350:795 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,342,932 |
| S351:799 | 5 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,429,353 |
| S351:967 | 2 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,309,913 |
| S351:1078 | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,921,637 |
| S351:1156 | 3 | 15 | 0 | 1 | 3 | 0 | 4 | 0 | 0 | 1,146,861 |
| S351:1302 | 8 | 15 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,160,510 |
| S351:1504 | 3 | 4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 446,589 |
| S351:1564 | 9 | 12 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 3,595,426 |
| S351:1871 | 5 | 15 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,563,279 |
| S351:2075 | 6 | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,412,745 |
| S351:2318 | 9 | 32 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 6,552,515 |
| S351:2780 | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,962,742 |
| S351:3391 | 5 | 20 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 7,601,693 |
| S351:3823 | 6 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 18,458,842 |
| S351:4563 | 21 | 8 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 30,805,287 |
| S351:6306 | 11 | 35 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 20,184,263 |
| S351:7438 | 14 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 18,297,677 |
| S351:8677 | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 890,407 |
| S351:8728 | 7 | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 16,166,231 |
| S351:9414 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 8,498,757 |
| S351:10008 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 3,408,471 |
| S351:10218 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 17,513,682 |
| S351:10965 | 2 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 3,869,044 |
| S351:11104 | 7 | 15 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 5,226,086 |
| S351:11471 | 6 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,982,544 |
| S351:11847 | 7 | 6 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 3,875,426 |
| S351:12118 | 6 | 6 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3,556,631 |
| S351:12324 | 8 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 5,287,921 |
| S351:12567 | 10 | 19 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 3,965,569 |
| S351:12939 | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,342,699 |
| S351:13242 | 14 | 27 | 0 | 1 | 0 | 1 | 13 | 0 | 0 | 10,536,985 |
| S351:13828 | 2 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5,199,277 |
| S352:924 | 4 | 9 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,166,364 |
| S352:1020 | 0 | 12 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 1,031,175 |
| S352:1146 | 10 | 12 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 602,454 |
| S352:1274 | 12 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,831,008 |
| S352:1508 | 6 | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,887,968 |
| S352:1680 | 7 | 13 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 3,218,249 |
| S352:1908 | 6 | 16 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 3,385,469 |
| S352:2125 | 4 | 16 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 4,702,364 |
| S352:2353 | 4 | 28 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 5,046,648 |
| S352:2798 | 4 | 17 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 5,000,302 |
| S352:3211 | 5 | 31 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 8,138,421 |
| S352:3685 | 3 | 26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11,122,421 |
| S352:4148 | 3 | 16 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,685,399 |
| S352:4549 | 7 | 46 | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 14,877,035 |
| S352:5509 | 16 | 86 | 0 | 3 | 3 | 0 | 6 | 0 | 0 | 42,652,561 |
| S352:7717 | 8 | 22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 10,855,880 |
| S352:8477 | 8 | 43 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 17,894,963 |
| S352:9457 | 7 | 32 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11,732,971 |
| S352:10233 | 7 | 44 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 11,374,111 |
| S352:10728 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,346,683 |
| S352:10883 | 6 | 35 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7,590,727 |
| S352:11411 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 2,198,470 |
| S352:11554 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 4,956,570 |
| S352:11865 | 7 | 25 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 10,878,265 |
| S352:12418 | 10 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 13,999,613 |
| S352:13146 | 7 | 30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9,892,141 |
| S352:13787 | 2 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6,987,229 |
| S352:14103 | 5 | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9,669,940 |
| S352:14480 | 7 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3,968,771 |
| S352:14707 | 9 | 22 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,899,137 |
| S352:14926 | 3 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,363,233 |
| S352:15055 | 5 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,573,762 |
| S352:15194 | 6 | 10 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,554,471 |
| S352:15316 | 10 | 12 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 4,651,416 |
| S352:15621 | 1 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,028,412 |
| S353:755 | 1 | 4 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,061,476 |
| S353:809 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 663,790 |
| S353:838 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,124,443 |
| S353:880 | 4 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 2,529,640 |
| S353:969 | 3 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,897,058 |
| S353:1035 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 888,282 |
| S353:1102 | 0 | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 178,674 |
| S354:759 | 2 | 3 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,065,430 |
| S354:811 | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 671,214 |
| S354:841 | 3 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,290,435 |
| S355:435 | 2 | 4 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,288,403 |
| S356:502 | 1 | 5 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 2,014,380 |
| S357:838 | 5 | 10 | 0 | 0 | 0 | 1 | 2 | 0 | 0 | 2,372,175 |
| S357:935 | 4 | 6 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,765,329 |
| S357:1042 | 3 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3,432,839 |
| S357:1155 | 2 | 8 | 0 | 0 | 0 | 0 | 2 | 0 | 1 | 4,286,388 |
| S357:1281 | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,054,100 |
| S357:1314 | 2 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,915,695 |
| S357:1373 | 1 | 4 | 0 | 1 | 1 | 0 | 2 | 0 | 0 | 2,236,746 |
| S357:1426 | 6 | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5,924,838 |
| S357:1591 | 2 | 9 | 0 | 0 | 0 | 0 | 2 | 0 | 1 | 3,415,469 |
| S357:1669 | 3 | 11 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 3,842,344 |
| S357:1770 | 2 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,654,462 |
| S357:1838 | 3 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,122,776 |
| S357:1938 | 2 | 21 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 7,859,954 |
| S358:841 | 2 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,815,906 |
| S358:958 | 1 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 851,060 |
| S358:991 | 3 | 13 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,913,611 |
| S358:1095 | 2 | 14 | 0 | 0 | 0 | 0 | 2 | 0 | 1 | 6,891,131 |
| S358:1307 | 1 | 11 | 0 | 0 | 0 | 0 | 5 | 0 | 2 | 3,915,722 |
| S358:1412 | 3 | 22 | 0 | 0 | 0 | 0 | 11 | 0 | 0 | 8,744,701 |
| S358:1668 | 2 | 15 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 4,913,796 |
| S358:1823 | 3 | 16 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 4,316,432 |
| S358:1951 | 2 | 16 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 5,746,717 |
| S358:2105 | 0 | 10 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 2,615,301 |
| S358:2164 | 2 | 25 | 0 | 0 | 0 | 0 | 13 | 0 | 0 | 6,663,334 |
| S358:2306 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 402,860 |
| S358:2315 | 1 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 3,685,868 |
| S358:2388 | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,656,161 |
| S358:2421 | 1 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,507,800 |
| S358:2466 | 0 | 10 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 2,557,649 |
| S358:2520 | 0 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,291,287 |
| S358:2549 | 2 | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 5,254,674 |
| S358:2649 | 8 | 20 | 0 | 1 | 1 | 0 | 13 | 0 | 0 | 2,860,892 |
| S358:2820 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 233,015 |
| S358:2861 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 99,159 |
| S358:2878 | 8 | 7 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 378,392 |
| S358:2936 | 4 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 302,331 |
| S358:2980 | 0 | 12 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 546,735 |
| S358:3048 | 1 | 19 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 2,178,813 |
| S359:844 | 8 | 16 | 0 | 0 | 0 | 2 | 6 | 0 | 0 | 5,252,880 |
| S359:1051 | 3 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,845,503 |
| S359:1118 | 4 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,431,484 |
| S359:1262 | 5 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,187,318 |
| S359:1388 | 4 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 4,474,892 |
| S359:1512 | 6 | 10 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 8,128,688 |
| S359:1732 | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,230,008 |
| S359:1791 | 4 | 6 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,936,169 |
| S359:1859 | 4 | 14 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 4,084,667 |
| S359:1973 | 2 | 14 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 3,910,235 |
| S359:2064 | 6 | 24 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 7,529,425 |
| S359:2259 | 1 | 15 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 3,546,341 |
| S359:2336 | 2 | 6 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2,005,447 |
| S359:2380 | 1 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,216,286 |
| S359:2405 | 2 | 11 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,877,451 |
| S359:2472 | 2 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,395,528 |
| S359:2537 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2,571,545 |
| S359:2589 | 0 | 7 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 2,164,889 |
| S359:2632 | 1 | 17 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 3,957,708 |
| S359:2703 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,791,862 |
| S359:2740 | 1 | 14 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 1,435,622 |
| S359:2858 | 12 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 611,982 |
| S359:2946 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 1,146,216 |
| S359:3525 | 6 | 14 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 1,326,760 |
| S360:1614 | 35 | 5 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1,937,304 |
| S360:1919 | 9 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 666,835 |
| S360:2004 | 7 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 959,803 |
| S360:2101 | 11 | 6 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 3,481,354 |
| S360:2366 | 13 | 25 | 0 | 0 | 0 | 0 | 17 | 0 | 0 | 5,373,430 |
| S360:2672 | 1 | 13 | 0 | 0 | 0 | 0 | 9 | 0 | 0 | 2,471,557 |
| S360:2793 | 5 | 9 | 0 | 0 | 0 | 0 | 4 | 0 | 4 | 4,339,934 |
| S361:1617 | 12 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,071,644 |
| S361:1746 | 12 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 942,241 |
| S361:1857 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 747,626 |
| S361:1937 | 12 | 5 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 4,539,532 |
| S361:2250 | 11 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4,300,955 |
| S361:2501 | 8 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,589,748 |
| S361:2579 | 8 | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1,743,887 |
| S361:2660 | 9 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 2,578,418 |
| S362:2 | 10 | 3 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 411,154 |
| S363:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 26,899 |
| S365:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21,414 |
| S365:22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21,519 |
| S365:34 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21,608 |
| S365:44 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 21,738 |
| S365:54 | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 5 | 500,836 |
| S365:217 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 30,075 |
| S365:227 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 30,557 |
| S365:237 | 56 | 14 | 36 | 1 | 1 | 66 | 6 | 0 | 15 | 6,381,713 |
| S365:1075 | 111 | 58 | 75 | 3 | 2 | 177 | 28 | 2 | 5 | 35,817,318 |
| S365:3430 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 232,018 |
| S365:3448 | 23 | 0 | 14 | 0 | 0 | 27 | 0 | 0 | 12 | 7,721,139 |
| S365:4129 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 55,014 |
| S365:4162 | 16 | 24 | 8 | 0 | 0 | 14 | 2 | 0 | 2 | 4,920,410 |
| S367:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 24,086 |
| S368:575 | 4 | 2 | 2 | 0 | 0 | 4 | 0 | 0 | 0 | 854,347 |
| S369:581 | 5 | 10 | 0 | 0 | 0 | 1 | 3 | 0 | 0 | 2,015,014 |
| S369:736 | 15 | 15 | 12 | 0 | 0 | 15 | 6 | 0 | 0 | 3,347,008 |
| S369:991 | 7 | 6 | 6 | 0 | 0 | 7 | 2 | 0 | 0 | 1,582,554 |
| S369:1099 | 6 | 4 | 5 | 0 | 0 | 6 | 2 | 0 | 0 | 1,358,544 |
| S370:585 | 0 | 9 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1,311,346 |
| S370:692 | 5 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 3,390,298 |
| S371:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 24,149 |
| S372:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 24,161 |
| S373:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 23,539 |
| S374:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 22,401 |
| S374:24 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 22,865 |
| S375:1398 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 234,516 |
| S376:2 | 8 | 4 | 7 | 3 | 0 | 8 | 0 | 0 | 0 | 599,853 |
| S378:2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 22,413 |
| S378:24 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 22,813 |
| S379:260 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3,571,170 |
| S380:264 | 10 | 0 | 9 | 0 | 0 | 10 | 0 | 0 | 0 | 1,135,353 |
| S381:308 | 1 | 24 | 0 | 0 | 0 | 1 | 6 | 0 | 0 | 2,206,143 |
| S382:2 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 195,396 |
| S383:25 | 4 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 438,514 |
| S384:2 | 67 | 26 | 4 | 0 | 0 | 5 | 3 | 0 | 7 | 11,865,470 |
| S385:52 | 17 | 5 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1,403,648 |
| S385:300 | 18 | 16 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 3,901,119 |
| S386:57 | 16 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,422,228 |
| S386:296 | 10 | 9 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1,778,118 |
| S386:504 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 437,593 |
| S387:126 | 47 | 44 | 0 | 0 | 0 | 0 | 17 | 0 | 0 | 8,806,955 |
| S388:2 | 14 | 2 | 0 | 0 | 0 | 1 | 0 | 0 | 3 | 1,438,191 |
| S389:2 | 21 | 17 | 0 | 0 | 0 | 1 | 3 | 0 | 5 | 2,513,307 |
| S390:2 | 19 | 13 | 2 | 0 | 0 | 6 | 5 | 0 | 1 | 2,092,437 |
| S391:2 | 2 | 5 | 1 | 0 | 0 | 2 | 0 | 0 | 0 | 424,769 |

</details>

<details>
<summary>Waiting ledger by session and target</summary>

Each entry gives the one-based source line and elapsed seconds. Category totals above deduplicate linked responses. Build, test and server assignments use the text signals described above. Mixed entries show full call duration only. Agent signals that produced a result are shown separately from timeouts.

An asterisk marks a narrow command. The style gate denotes a compiler check. The style probe denotes a readiness query. The style startup-ui denotes browser or startup code. Other styles describe native command or JavaScript syntax.

| File | Class | Target | Calls | Seconds | Linked tokens¹ | Line/seconds |
|---|---|---|---|---|---|---|
| S001 | empty cell | code | 1 | 1.02 | 78,586 | 108/1.02 |
| S001 | repeated empty cell | code | 3 | 3.07 | 238,571 | 120/1.02, 139/1.02, 153/1.02 |
| S002 | empty cell | code | 1 | 1.18 | 73,959 | 82/1.18 |
| S002 | repeated empty cell | code | 2 | 2.03 | 149,149 | 93/1.02, 114/1.01 |
| S003 | empty cell | code | 1 | 1.02 | 76,924 | 86/1.02 |
| S003 | repeated empty cell | code | 5 | 35.12 | 386,807 | 97/1.02, 103/1.02, 109/11.02, 120/11.03, 126/11.04 |
| S004 | empty cell | code | 1 | 1.01 | 73,061 | 69/1.01 |
| S004 | repeated empty cell | code | 3 | 3.07 | 220,202 | 80/1.03, 86/1.02, 99/1.02 |
| S011 | agent signal | agent | 1 | 8.68 | 79,057 | 149/8.68 |
| S014 | empty cell | agent | 2 | 2.06 | 117,213 | 83/1.04, 204/1.03 |
| S014 | repeated empty cell | agent | 5 | 25.16 | 267,898 | 89/1.03, 95/11.03, 107/1.04, 119/11.04, 151/1.03 |
| S015 | empty cell | code | 2 | 2.06 | 146,436 | 64/1.03, 169/1.04 |
| S015 | repeated empty cell | code | 8 | 68.23 | 566,675 | 70/1.01, 79/1.03, 85/1.02, 98/1.03, 104/1.03, 110/21.03, 132/21.04, 143/21.04 |
| S016 | empty cell | code | 2 | 12.05 | 131,571 | 69/1.02, 198/11.03 |
| S016 | repeated empty cell | code | 10 | 40.42 | 652,459 | 80/1.03, 86/1.03, 92/11.03, 105/1.04, 111/11.14, 124/1.03, 130/1.02, 136/11.03, 149/1.04, 155/1.04 |
| S017 | empty cell | test | 2 | 22.08 | 140,106 | 59/11.04, 165/11.04 |
| S017 | repeated empty cell | test | 5 | 55.17 | 278,606 | 65/11.04, 69/11.05, 80/11.04, 90/11.03, 105/11.03 |
| S018 | agent timeout | agent | 1 | 11.74 | 122,361 | 290/11.74 |
| S020 | empty cell | code | 1 | 11.03 | 96,767 | 157/11.03 |
| S021 | empty cell | code | 1 | 1.02 | 70,847 | 75/1.02 |
| S021 | repeated empty cell | code | 2 | 2.05 | 141,925 | 81/1.03, 87/1.02 |
| S022 | empty cell | build | 1 | 1.02 | 66,530 | 102/1.02 |
| S022 | empty cell | test | 1 | 1.12 | 63,327 | 71/1.12 |
| S022 | repeated empty cell | build | 1 | 1.02 | 66,664 | 112/1.02 |
| S024 | agent signal | agent | 1 | 8.69 | 81,046 | 219/8.69 |
| S030 | empty cell | unknown | 6 | 41.62 | 723,786 | 130/1.14, 234/1.02, 286/1.21, 381/1.19, 716/16.03, 1561/21.02 |
| S030 | repeated empty cell | unknown | 6 | 56.65 | 618,542 | 147/1.04, 299/11.12, 313/11.12, 327/11.08, 387/11.08, 399/11.20 |
| S031 | empty cell | code | 1 | 1.06 | 154,346 | 197/1.06 |
| S035 | empty cell | code | 4 | 4.17 | 577,822 | 204/1.10, 385/1.03, 462/1.02, 579/1.02 |
| S035 | empty cell | test | 2 | 2.28 | 198,726 | 166/1.15, 283/1.13 |
| S035 | repeated empty cell | code | 1 | 1.17 | 88,801 | 238/1.17 |
| S035 | repeated empty cell | test | 8 | 28.60 | 982,170 | 175/11.11, 216/1.07, 227/11.11, 309/1.02, 334/1.11, 359/1.13, 377/1.02, 458/1.02 |
| S036 | empty cell | code | 2 | 2.22 | 310,474 | 269/1.17, 296/1.05 |
| S036 | empty cell | test | 2 | 2.12 | 304,329 | 200/1.10, 367/1.02 |
| S036 | repeated empty cell | code | 4 | 4.18 | 630,753 | 290/1.02, 319/1.12, 359/1.03, 363/1.01 |
| S036 | repeated empty cell | test | 1 | 1.12 | 145,877 | 227/1.12 |
| S037 | empty cell | code | 1 | 1.02 | 232,086 | 780/1.02 |
| S037 | empty cell | test | 3 | 3.13 | 450,213 | 195/1.03, 309/1.09, 380/1.02 |
| S037 | repeated empty cell | code | 1 | 1.02 | 233,187 | 797/1.02 |
| S037 | repeated empty cell | test | 9 | 20.09 | 1,322,994 | 203/11.07, 216/1.02, 230/1.02, 241/1.12, 255/1.22, 268/1.26, 280/1.03, 305/1.12, 339/1.23 |
| S038 | empty cell | code | 2 | 2.05 | 399,307 | 407/1.02, 753/1.02 |
| S038 | empty cell | test | 2 | 2.15 | 316,802 | 189/1.13, 644/1.01 |
| S038 | repeated empty cell | test | 14 | 14.83 | 2,058,067 | 200/1.16, 223/1.07, 235/1.11, 249/1.09, 270/1.09, 289/1.02, 301/1.03, 318/1.03, 347/1.11, 386/1.05, 414/1.02, 432/1.02, 472/1.02, 514/1.02 |
| S041 | empty cell | code | 2 | 2.22 | 229,456 | 104/1.20, 230/1.02 |
| S042 | empty cell | test | 1 | 1.13 | 91,770 | 80/1.13 |
| S043 | empty cell | test | 2 | 2.13 | 228,051 | 75/1.12, 335/1.02 |
| S043 | empty cell | unknown | 1 | 1.03 | 126,155 | 261/1.03 |
| S044 | empty cell | code | 2 | 6.31 | 204,586 | 99/1.29, 200/5.02 |
| S044 | empty cell | file | 1 | 1.08 | 92,000 | 103/1.08 |
| S044 | empty cell | unknown | 1 | 1.08 | 99,968 | 135/1.08 |
| S044 | repeated empty cell | file | 1 | 1.12 | 97,152 | 116/1.12 |
| S045 | empty cell | code | 1 | 0.26 | 105,850 | 111/0.26 |
| S045 | repeated empty cell | code | 1 | 5.03 | 113,306 | 258/5.03 |
| S047 | empty cell | code | 1 | 1.08 | 110,633 | 177/1.08 |
| S047 | empty cell | test | 2 | 2.12 | 218,227 | 144/1.10, 173/1.02 |
| S059 | empty cell | code | 1 | 1.02 | 123,642 | 436/1.02 |
| S059 | repeated empty cell | code | 3 | 3.09 | 373,793 | 442/1.02, 454/1.03, 480/1.04 |
| S060 | empty cell | code | 1 | 31.01 | 141,346 | 484/31.01 |
| S061 | empty cell | code | 1 | 11.03 | 109,327 | 462/11.03 |
| S061 | repeated empty cell | code | 2 | 22.15 | 218,852 | 468/11.02, 472/11.14 |
| S062 | empty cell | code | 1 | 31.02 | 165,872 | 493/31.02 |
| S075 | empty cell | code | 1 | 1.02 | 212,005 | 742/1.02 |
| S075 | empty cell | test | 8 | 18.02 | 952,164 | 449/1.02, 575/1.01, 1465/1.03, 1568/1.25, 1645/1.23, 1665/2.19, 1892/3.06, 1900/7.24 |
| S075 | empty cell | unknown | 4 | 6.24 | 609,061 | 384/1.02, 1129/1.02, 1551/1.28, 1799/2.92 |
| S075 | repeated empty cell | code | 3 | 3.08 | 639,786 | 758/1.03, 780/1.03, 800/1.02 |
| S075 | repeated empty cell | test | 14 | 54.08 | 1,499,191 | 596/1.02, 610/1.02, 1478/1.02, 1498/1.08, 1510/4.35, 1525/1.07, 1583/1.26, 1633/1.16, 1658/6.38, 1672/5.29, 1680/4.14, 1692/11.24, 1923/4.03, 1943/11.02 |
| S075 | repeated empty cell | unknown | 20 | 59.46 | 3,099,295 | 402/1.02, 424/1.03, 443/1.03, 478/1.02, 509/1.02, 533/1.02, 559/1.02, 581/1.02, 1141/1.02, 1162/1.04, 1174/1.03, 1564/1.32, 1589/3.13, 1607/1.33, 1629/1.41, 1651/8.25, 1686/7.14, 1715/1.19, 1730/11.16, 1751/13.26 |
| S075 | repeated empty cell | unknown | 4 | 30.13 | 400,483 | 1783/11.04, 1824/6.01, 1886/5.05, 1916/8.03 |
| S076 | empty cell | unknown | 1 | 11.02 | 186,722 | 711/11.02 |
| S077 | empty cell | build | 1 | 1.02 | 197,475 | 797/1.02 |
| S077 | empty cell | test | 1 | 1.03 | 177,057 | 479/1.03 |
| S077 | empty cell | unknown | 4 | 4.09 | 732,484 | 346/1.02, 448/1.02, 715/1.03, 896/1.02 |
| S077 | repeated empty cell | test | 6 | 6.15 | 1,083,186 | 498/1.02, 514/1.03, 520/1.02, 541/1.02, 570/1.03, 576/1.02 |
| S078 | empty cell | test | 1 | 1.02 | 169,830 | 586/1.02 |
| S078 | repeated empty cell | test | 3 | 13.07 | 518,136 | 601/1.03, 615/1.02, 656/11.03 |
| S081 | empty cell | test | 1 | 1.27 | 69,405 | 112/1.27 |
| S081 | repeated empty cell | test | 1 | 1.40 | 73,208 | 129/1.40 |
| S084 | empty cell | code | 1 | 1.24 | 65,690 | 184/1.24 |
| S084 | empty cell | test | 5 | 5.23 | 493,025 | 77/1.12, 122/1.05, 565/1.02, 583/1.02, 781/1.02 |
| S084 | empty cell | unknown | 4 | 4.20 | 539,551 | 347/1.06, 610/1.02, 873/1.02, 1033/1.11 |
| S084 | repeated empty cell | test | 17 | 37.62 | 2,104,114 | 126/11.03, 138/11.07, 170/1.02, 180/1.24, 604/1.02, 652/1.02, 669/1.01, 692/1.02, 707/1.02, 793/1.02, 799/1.02, 855/1.02, 901/1.02, 931/1.02, 964/1.02, 998/1.03, 1039/1.02 |
| S085 | empty cell | build | 2 | 1.60 | 317,205 | 976/1.05, 1375/0.55 |
| S085 | empty cell | code | 1 | 1.04 | 143,953 | 920/1.04 |
| S085 | empty cell | test | 7 | 5.02 | 792,558 | 127/1.15, 179/0.42, 254/0.23, 707/1.10, 1258/0.07, 1517/1.01, 1600/1.04 |
| S085 | empty cell | unknown | 1 | 0.44 | 39,289 | 117/0.44 |
| S085 | repeated empty cell | build | 2 | 1.54 | 297,191 | 993/0.52, 1016/1.02 |
| S085 | repeated empty cell | test | 2 | 2.20 | 222,662 | 143/1.09, 1537/1.11 |
| S085 | repeated empty cell | unknown | 2 | 2.23 | 90,057 | 135/1.08, 235/1.15 |
| S086 | empty cell | code | 5 | 5.12 | 691,626 | 209/1.02, 590/1.02, 1139/1.04, 1310/1.02, 1730/1.03 |
| S086 | empty cell | test | 7 | 7.63 | 888,260 | 191/1.30, 284/1.20, 725/1.03, 812/1.04, 915/1.02, 1066/1.01, 1576/1.02 |
| S086 | empty cell | unknown | 1 | 1.03 | 150,682 | 1114/1.03 |
| S086 | repeated empty cell | code | 1 | 1.01 | 75,071 | 230/1.01 |
| S086 | repeated empty cell | test | 15 | 15.85 | 1,863,067 | 247/1.12, 270/1.06, 323/1.11, 351/1.21, 757/1.02, 792/1.03, 806/1.07, 857/1.04, 883/1.03, 902/1.02, 928/1.02, 948/1.03, 968/1.05, 1048/1.03, 1096/1.03 |
| S086 | repeated empty cell | unknown | 1 | 1.07 | 150,936 | 1133/1.07 |
| S087 | empty cell | build | 1 | 1.02 | 182,418 | 1272/1.02 |
| S087 | empty cell | code | 2 | 0.35 | 293,190 | 342/0.23, 1493/0.12 |
| S087 | empty cell | test | 7 | 4.33 | 971,756 | 112/0.27, 299/0.36, 773/0.03, 835/1.51, 937/0.12, 1022/0.52, 1746/1.53 |
| S087 | empty cell | unknown | 3 | 0.38 | 275,724 | 151/0.08, 226/0.13, 712/0.16 |
| S087 | repeated empty cell | code | 1 | 0.21 | 99,013 | 352/0.21 |
| S087 | repeated empty cell | test | 1 | 1.02 | 149,849 | 846/1.02 |
| S087 | repeated empty cell | unknown | 16 | 3.27 | 2,139,559 | 165/0.52, 173/0.69, 220/0.22, 281/0.62, 762/0.12, 800/0.08, 829/0.13, 852/0.07, 870/0.07, 894/0.12, 911/0.03, 923/0.12, 968/0.12, 1009/0.12, 1042/0.12, 1074/0.12 |
| S088 | agent signal | agent | 1 | 8.28 | 148,598 | 863/8.28 |
| S088 | agent timeout | agent | 6 | 178.22 | 889,379 | 804/21.03, 811/23.84, 828/32.85, 842/32.83, 849/33.08, 856/34.59 |
| S088 | empty cell | build | 1 | 1.10 | 76,984 | 217/1.10 |
| S088 | empty cell | code | 3 | 3.09 | 215,282 | 101/1.02, 143/1.04, 353/1.03 |
| S088 | empty cell | test | 2 | 2.05 | 273,167 | 627/1.02, 737/1.03 |
| S088 | empty cell | unknown | 2 | 2.44 | 139,628 | 180/1.15, 190/1.29 |
| S088 | repeated empty cell | code | 1 | 1.32 | 63,767 | 158/1.32 |
| S089 | empty cell | test | 1 | 11.36 | 51,533 | 150/11.36 |
| S089 | repeated empty cell | test | 1 | 11.18 | 51,591 | 154/11.18 |
| S090 | agent signal | agent | 2 | 25.15 | 242,125 | 648/10.81, 730/14.35 |
| S090 | agent timeout | agent | 7 | 354.91 | 848,716 | 624/33.63, 677/34.36, 684/34.49, 697/63.05, 704/64.04, 716/62.57, 723/62.77 |
| S090 | empty cell | code | 2 | 2.26 | 175,884 | 260/1.21, 410/1.06 |
| S090 | empty cell | test | 1 | 1.03 | 61,908 | 140/1.03 |
| S090 | empty cell | unknown | 2 | 2.34 | 141,684 | 171/1.23, 267/1.11 |
| S090 | repeated empty cell | test | 1 | 2.05 | 62,048 | 167/2.05 |
| S091 | empty cell | code | 1 | 1.02 | 55,107 | 108/1.02 |
| S091 | empty cell | test | 1 | 1.05 | 41,430 | 70/1.05 |
| S091 | empty cell | unknown | 1 | 1.04 | 70,200 | 225/1.04 |
| S092 | empty cell | test | 4 | 14.75 | 194,482 | 70/5.08, 93/3.11, 128/5.15, 212/1.41 |
| S092 | repeated empty cell | test | 1 | 2.18 | 50,286 | 146/2.18 |
| S093 | agent signal | agent | 1 | 20.93 | 133,136 | 815/20.93 |
| S093 | agent timeout | agent | 3 | 146.90 | 398,356 | 781/33.33, 788/47.62, 808/65.95 |
| S093 | empty cell | code | 2 | 2.76 | 139,406 | 128/1.19, 390/1.57 |
| S093 | empty cell | test | 5 | 10.14 | 325,851 | 124/1.09, 185/4.17, 230/2.22, 250/1.25, 299/1.41 |
| S093 | empty cell | unknown | 1 | 1.17 | 80,759 | 303/1.17 |
| S093 | repeated empty cell | test | 1 | 1.07 | 72,380 | 244/1.07 |
| S094 | empty cell | code | 1 | 21.36 | 52,073 | 119/21.36 |
| S095 | empty cell | code | 1 | 1.11 | 56,279 | 197/1.11 |
| S095 | empty cell | test | 2 | 12.44 | 102,009 | 92/11.14, 220/1.30 |
| S095 | repeated empty cell | code | 1 | 1.09 | 56,431 | 205/1.09 |
| S095 | repeated empty cell | test | 2 | 12.59 | 86,338 | 101/11.30, 133/1.29 |
| S096 | agent signal | agent | 2 | 35.22 | 193,011 | 492/30.87, 559/4.35 |
| S096 | agent timeout | agent | 6 | 261.77 | 578,146 | 459/33.43, 485/34.57, 520/48.18, 527/48.71, 534/48.29, 547/48.59 |
| S096 | empty cell | code | 5 | 5.31 | 324,406 | 142/1.02, 146/1.02, 175/1.03, 229/1.09, 235/1.15 |
| S096 | repeated empty cell | code | 4 | 5.06 | 262,331 | 166/1.53, 171/1.18, 213/1.11, 225/1.23 |
| S097 | empty cell | code | 5 | 8.56 | 331,500 | 105/2.20, 144/3.12, 184/1.02, 200/1.07, 227/1.14 |
| S097 | repeated empty cell | code | 1 | 3.17 | 72,568 | 210/3.17 |
| S098 | empty cell | code | 4 | 17.10 | 220,219 | 78/1.14, 130/2.56, 156/2.09, 199/11.30 |
| S098 | repeated empty cell | code | 2 | 7.86 | 112,505 | 141/3.84, 152/4.02 |
| S099 | repeated empty cell | code | 1 | 0.00 | 42,124 | 91/0.00 |
| S099 | repeated empty cell | test | 13 | 0.00 | 819,585 | 41/0.00, 61/0.00, 63/0.00, 68/0.00, 84/0.00, 89/0.00, 255/0.00, 263/0.00, 275/0.00, 300/0.00, 308/0.00, 319/0.00, 327/0.00 |
| S099 | repeated empty cell | unknown | 2 | 0.00 | 137,793 | 162/0.00, 278/0.00 |
| S100 | empty cell | build | 7 | 7.60 | 626,550 | 102/1.36, 386/1.05, 535/1.05, 683/1.02, 763/1.05, 888/1.05, 1073/1.02 |
| S100 | empty cell | code | 3 | 6.03 | 245,949 | 277/3.84, 441/1.12, 496/1.06 |
| S100 | empty cell | git | 1 | 1.16 | 66,371 | 189/1.16 |
| S100 | empty cell | test | 7 | 11.84 | 558,338 | 132/4.92, 211/1.33, 231/1.24, 340/1.04, 398/1.26, 677/1.02, 937/1.03 |
| S100 | empty cell | unknown | 4 | 4.61 | 288,058 | 128/1.36, 162/1.19, 348/1.04, 598/1.02 |
| S100 | repeated empty cell | build | 11 | 41.51 | 1,034,516 | 417/1.07, 431/1.08, 460/1.03, 476/1.12, 489/1.03, 515/1.02, 554/1.05, 585/1.02, 1079/11.02, 1085/11.05, 1091/11.03 |
| S100 | repeated empty cell | code | 4 | 4.64 | 311,600 | 284/1.25, 296/1.06, 302/1.17, 454/1.16 |
| S100 | repeated empty cell | test | 12 | 33.24 | 1,077,234 | 158/1.16, 225/1.22, 256/1.25, 271/1.17, 689/1.02, 724/1.02, 737/1.10, 757/1.20, 770/11.04, 787/1.01, 799/11.03, 952/1.02 |
| S100 | repeated empty cell | unknown | 1 | 1.06 | 78,643 | 358/1.06 |
| S101 | empty cell | server | 2 | 4.04 | 359,677 | 908/1.02, 942/3.02 |
| S101 | empty cell | test | 13 | 24.20 | 2,028,162 | 202/1.31, 206/1.23, 465/1.17, 552/1.07, 622/1.05, 754/5.18, 816/1.04, 881/4.04, 924/1.03, 1006/1.03, 1131/1.02, 1497/4.03, 1548/1.01 |
| S101 | empty cell | unknown | 1 | 1.27 | 86,520 | 352/1.27 |
| S101 | repeated empty cell | server | 5 | 21.17 | 904,920 | 920/1.02, 936/3.02, 955/11.02, 971/1.03, 988/5.09 |
| S101 | repeated empty cell | test | 13 | 43.71 | 1,819,370 | 234/1.13, 240/5.41, 261/11.31, 274/1.19, 306/5.77, 485/3.63, 961/1.10, 1022/3.04, 1039/2.02, 1051/5.06, 1143/1.02, 1150/1.03, 1509/2.01 |
| S101 | repeated empty cell | unknown | 1 | 11.04 | 86,715 | 365/11.04 |
| S102 | empty cell | build | 3 | 3.57 | 293,019 | 87/1.36, 478/1.18, 877/1.03 |
| S102 | empty cell | code | 4 | 4.45 | 469,846 | 293/1.31, 394/1.07, 1059/1.02, 1154/1.05 |
| S102 | empty cell | test | 11 | 16.64 | 1,375,791 | 106/1.18, 118/5.23, 217/1.46, 289/1.22, 297/1.37, 896/1.08, 1010/1.03, 1314/1.02, 1615/1.01, 1679/1.03, 1715/1.02 |
| S102 | empty cell | unknown | 1 | 1.03 | 218,926 | 1854/1.03 |
| S102 | repeated empty cell | build | 6 | 7.58 | 831,743 | 228/2.41, 903/1.07, 969/1.02, 1000/1.03, 1046/1.02, 1115/1.03 |
| S102 | repeated empty cell | code | 3 | 9.08 | 479,531 | 1078/2.02, 1097/2.04, 1123/5.02 |
| S102 | repeated empty cell | test | 5 | 7.21 | 774,579 | 345/1.11, 1022/1.03, 1358/1.03, 1381/1.02, 1394/3.03 |
| S103 | empty cell | code | 5 | 10.07 | 486,478 | 174/1.17, 200/1.37, 262/5.27, 576/1.03, 2160/1.24 |
| S103 | empty cell | test | 6 | 6.38 | 1,084,447 | 196/1.20, 976/1.02, 1586/1.02, 1638/1.02, 1979/1.11, 2077/1.02 |
| S103 | empty cell | unknown | 12 | 12.57 | 2,202,189 | 98/1.18, 247/1.04, 998/1.03, 1104/1.02, 1274/1.02, 1489/1.02, 1762/1.02, 1960/1.02, 2058/1.02, 2108/1.03, 2153/1.04, 2199/1.14 |
| S103 | empty stdin | unknown | 1 | 5.05 | 152,747 | 908/5.05 |
| S103 | repeated empty cell | code | 2 | 23.46 | 90,217 | 190/11.27, 276/12.19 |
| S103 | repeated empty cell | test | 7 | 7.29 | 1,262,792 | 986/1.02, 1010/1.05, 1041/1.07, 1067/1.06, 1596/1.04, 1608/1.03, 1651/1.02 |
| S103 | repeated empty cell | unknown | 7 | 8.82 | 1,086,945 | 110/2.00, 179/1.28, 1014/1.02, 1282/1.02, 1299/1.02, 2121/1.26, 2166/1.21 |
| S104 | empty cell | agent | 1 | 1.14 | 33,488 | 61/1.14 |
| S104 | empty cell | build | 1 | 1.24 | 35,132 | 112/1.24 |
| S104 | empty cell | code | 1 | 2.35 | 69,542 | 278/2.35 |
| S104 | empty cell | git | 1 | 1.01 | 38,428 | 2092/1.01 |
| S104 | empty cell | test | 8 | 10.09 | 959,649 | 92/1.35, 143/0.77, 195/1.15, 316/2.84, 1099/1.03, 1105/1.30, 1111/1.13, 1948/0.53 |
| S104 | empty cell | unknown | 4 | 2.66 | 735,893 | 1009/0.57, 1015/1.05, 1295/0.52, 1532/0.51 |
| S104 | repeated empty cell | agent | 1 | 1.30 | 33,694 | 73/1.30 |
| S104 | repeated empty cell | code | 1 | 1.09 | 73,399 | 312/1.09 |
| S104 | repeated empty cell | git | 12 | 147.77 | 539,516 | 2102/1.12, 2114/1.02, 2128/11.04, 2136/11.05, 2148/11.05, 2160/11.11, 2172/1.04, 2183/11.19, 2195/21.03, 2204/11.06, 2231/26.04, 2239/31.02 |
| S104 | repeated empty cell | test | 6 | 10.39 | 476,315 | 100/1.24, 108/1.39, 207/1.16, 358/0.36, 429/1.08, 1123/5.16 |
| S104 | repeated empty cell | unknown | 8 | 17.21 | 1,419,790 | 1023/11.02, 1028/1.02, 1065/1.02, 1077/0.52, 1095/1.02, 1146/1.03, 1184/0.56, 1210/1.02 |
| S105 | agent signal | agent | 1 | 31.07 | 131,316 | 730/31.07 |
| S105 | empty cell | code | 3 | 6.20 | 340,413 | 245/1.15, 615/1.03, 621/4.03 |
| S105 | empty cell | test | 5 | 27.24 | 390,849 | 75/11.16, 128/0.63, 158/1.28, 180/7.15, 668/7.02 |
| S105 | repeated empty cell | code | 7 | 42.81 | 905,281 | 627/3.02, 639/3.03, 643/3.02, 656/11.03, 662/0.53, 674/11.07, 680/11.12 |
| S105 | repeated empty cell | test | 4 | 26.02 | 254,702 | 84/11.19, 92/11.30, 173/0.37, 196/3.17 |
| S106 | agent signal | agent | 1 | 6.28 | 156,533 | 941/6.28 |
| S106 | empty cell | code | 3 | 1.98 | 190,805 | 106/0.74, 151/0.69, 306/0.55 |
| S106 | empty cell | test | 7 | 5.09 | 912,588 | 227/0.66, 466/0.16, 574/0.62, 689/0.54, 758/1.03, 774/1.02, 909/1.06 |
| S106 | empty cell | unknown | 1 | 0.73 | 44,093 | 112/0.73 |
| S106 | repeated empty cell | code | 1 | 0.73 | 58,272 | 171/0.73 |
| S106 | repeated empty cell | test | 12 | 32.01 | 1,669,336 | 246/0.87, 261/0.54, 768/1.02, 780/5.02, 786/5.02, 792/2.02, 803/8.02, 813/2.03, 825/1.03, 829/1.02, 844/0.34, 854/5.07 |
| S107 | agent signal | agent | 2 | 28.08 | 387,951 | 726/22.54, 1138/5.54 |
| S107 | agent timeout | agent | 2 | 49.27 | 422,093 | 1007/32.31, 1131/16.97 |
| S107 | empty cell | code | 1 | 1.02 | 186,148 | 834/1.02 |
| S107 | empty cell | test | 5 | 5.97 | 456,036 | 64/1.14, 133/1.30, 176/1.17, 238/1.26, 746/1.10 |
| S107 | empty cell | unknown | 1 | 1.20 | 87,345 | 229/1.20 |
| S107 | repeated empty cell | code | 1 | 1.02 | 186,316 | 840/1.02 |
| S107 | repeated empty cell | test | 3 | 7.61 | 224,147 | 149/1.16, 159/1.36, 188/5.09 |
| S108 | empty cell | code | 2 | 2.45 | 204,937 | 149/1.41, 665/1.03 |
| S108 | empty cell | test | 4 | 4.69 | 380,193 | 87/1.27, 232/1.32, 486/1.09, 644/1.01 |
| S108 | repeated empty cell | code | 2 | 6.04 | 282,821 | 677/1.02, 689/5.02 |
| S108 | repeated empty cell | test | 7 | 27.68 | 771,495 | 97/1.22, 238/1.08, 248/1.11, 654/1.02, 671/1.03, 683/11.02, 695/11.21 |
| S109 | agent signal | agent | 1 | 18.30 | 190,851 | 881/18.30 |
| S109 | agent timeout | agent | 1 | 47.08 | 209,996 | 1084/47.08 |
| S109 | empty cell | agent | 1 | 1.08 | 40,031 | 62/1.08 |
| S109 | empty cell | code | 2 | 17.58 | 156,440 | 167/16.49, 326/1.09 |
| S109 | empty cell | test | 4 | 4.51 | 596,786 | 248/1.24, 629/1.12, 752/1.10, 902/1.05 |
| S109 | empty cell | unknown | 2 | 16.39 | 111,798 | 81/11.23, 147/5.16 |
| S109 | repeated empty cell | test | 1 | 11.04 | 194,503 | 908/11.04 |
| S109 | repeated empty cell | unknown | 3 | 23.55 | 167,276 | 93/11.18, 115/1.18, 156/11.19 |
| S110 | agent signal | agent | 3 | 55.21 | 415,993 | 614/17.69, 698/4.08, 778/33.44 |
| S110 | agent timeout | agent | 8 | 199.52 | 1,124,510 | 607/33.04, 672/19.43, 679/24.19, 686/20.79, 731/14.47, 744/24.98, 758/29.01, 771/33.61 |
| S110 | empty cell | code | 1 | 1.56 | 96,278 | 312/1.56 |
| S110 | empty cell | test | 5 | 12.47 | 472,120 | 142/5.26, 203/3.59, 239/1.57, 469/1.03, 714/1.02 |
| S110 | empty cell | unknown | 3 | 3.67 | 287,750 | 265/1.43, 333/1.18, 370/1.07 |
| S110 | repeated empty cell | test | 4 | 10.69 | 367,462 | 223/1.33, 235/2.75, 269/1.59, 482/5.02 |
| S110 | repeated empty cell | unknown | 2 | 2.97 | 190,563 | 287/1.65, 307/1.32 |
| S111 | empty cell | code | 3 | 8.06 | 373,233 | 156/1.89, 620/1.15, 754/5.02 |
| S111 | empty cell | test | 3 | 4.67 | 275,210 | 71/1.11, 169/0.43, 786/3.13 |
| S111 | empty cell | unknown | 1 | 1.15 | 77,453 | 256/1.15 |
| S111 | repeated empty cell | code | 5 | 19.26 | 633,830 | 177/0.80, 192/5.19, 768/1.02, 780/1.02, 792/11.23 |
| S111 | repeated empty cell | test | 4 | 15.32 | 260,191 | 188/1.27, 199/13.48, 208/0.39, 235/0.17 |
| S112 | agent timeout | agent | 8 | 186.13 | 1,311,676 | 802/13.11, 822/12.74, 829/12.50, 836/18.30, 843/23.84, 864/38.12, 877/33.40, 884/34.12 |
| S112 | empty cell | code | 6 | 5.55 | 667,023 | 114/0.96, 240/1.31, 292/1.03, 408/0.20, 745/1.03, 935/1.02 |
| S112 | empty cell | test | 5 | 4.03 | 405,158 | 127/0.91, 170/1.11, 214/1.37, 297/0.21, 373/0.43 |
| S112 | repeated empty cell | test | 2 | 4.62 | 145,680 | 146/3.42, 232/1.20 |
| S113 | empty cell | code | 2 | 3.94 | 98,981 | 80/1.11, 143/2.84 |
| S113 | empty cell | unknown | 3 | 7.61 | 148,212 | 76/1.11, 101/1.20, 147/5.30 |
| S113 | repeated empty cell | code | 2 | 6.77 | 98,101 | 89/1.31, 97/5.45 |
| S114 | empty cell | code | 1 | 11.22 | 94,129 | 213/11.22 |
| S114 | empty cell | test | 2 | 12.26 | 146,318 | 77/1.12, 270/11.14 |
| S114 | repeated empty cell | code | 1 | 1.23 | 96,804 | 230/1.23 |
| S114 | repeated empty cell | test | 3 | 13.55 | 158,869 | 86/1.27, 101/11.21, 138/1.07 |
| S115 | empty cell | test | 2 | 12.28 | 109,025 | 87/11.14, 125/1.14 |
| S115 | repeated empty cell | test | 1 | 13.10 | 48,796 | 100/13.10 |
| S116 | agent signal | agent | 2 | 112.30 | 227,780 | 499/29.90, 567/82.39 |
| S116 | agent timeout | agent | 1 | 93.15 | 117,295 | 597/93.15 |
| S116 | empty cell | code | 3 | 7.42 | 212,953 | 84/1.12, 176/5.17, 274/1.14 |
| S116 | empty cell | test | 2 | 13.08 | 196,334 | 219/2.05, 611/11.03 |
| S116 | empty cell | unknown | 3 | 3.44 | 252,823 | 223/1.24, 280/1.10, 312/1.10 |
| S116 | repeated empty cell | code | 2 | 12.46 | 128,951 | 92/1.26, 190/11.19 |
| S116 | repeated empty cell | test | 3 | 63.15 | 353,030 | 617/21.02, 623/11.11, 634/31.02 |
| S117 | empty cell | build | 1 | 1.03 | 76,563 | 137/1.03 |
| S117 | empty cell | code | 2 | 2.41 | 137,423 | 105/1.20, 165/1.21 |
| S117 | empty cell | test | 2 | 2.15 | 185,356 | 203/1.09, 429/1.06 |
| S117 | empty cell | unknown | 3 | 3.07 | 318,133 | 370/1.02, 480/1.02, 595/1.03 |
| S117 | empty stdin | unknown | 1 | 5.17 | 99,885 | 349/5.17 |
| S117 | repeated empty cell | code | 2 | 2.33 | 159,823 | 173/1.11, 189/1.22 |
| S117 | repeated empty cell | test | 1 | 1.07 | 82,381 | 215/1.07 |
| S117 | repeated empty cell | unknown | 13 | 63.29 | 1,436,485 | 384/1.02, 494/1.02, 504/1.02, 516/1.02, 528/1.02, 542/1.03, 550/11.03, 562/11.02, 608/1.03, 628/1.02, 652/11.02, 664/11.02, 670/11.02 |
| S118 | empty cell | unknown | 2 | 2.03 | 247,341 | 514/1.02, 605/1.01 |
| S118 | empty stdin | unknown | 1 | 5.03 | 116,031 | 471/5.03 |
| S118 | repeated empty cell | unknown | 5 | 9.10 | 621,014 | 527/1.02, 533/1.02, 544/1.02, 557/5.02, 621/1.02 |
| S119 | empty cell | code | 1 | 1.19 | 56,630 | 195/1.19 |
| S119 | empty cell | file | 3 | 3.33 | 199,475 | 158/1.15, 220/1.07, 320/1.10 |
| S119 | empty cell | test | 3 | 3.09 | 325,515 | 92/1.05, 505/1.02, 701/1.02 |
| S119 | repeated empty cell | file | 1 | 1.04 | 97,780 | 333/1.04 |
| S119 | repeated empty cell | test | 1 | 1.03 | 152,919 | 719/1.03 |
| S120 | empty cell | test | 1 | 11.11 | 73,656 | 255/11.11 |
| S123 | empty cell | test | 1 | 1.08 | 83,847 | 150/1.08 |
| S124 | empty cell | unknown | 2 | 3.25 | 156,860 | 130/1.07, 193/2.18 |
| S124 | repeated empty cell | unknown | 1 | 1.14 | 69,584 | 144/1.14 |
| S125 | empty cell | code | 1 | 1.37 | 81,681 | 144/1.37 |
| S125 | empty stdin | unknown | 1 | 5.03 | 148,104 | 398/5.03 |
| S127 | empty stdin | unknown | 1 | 15.03 | 125,623 | 240/15.03 |
| S127 | repeated empty cell | code | 1 | 0.00 | 45,316 | 73/0.00 |
| S127 | repeated empty cell | file | 4 | 0.00 | 177,890 | 62/0.00, 84/0.00, 123/0.00, 129/0.00 |
| S127 | repeated empty cell | test | 1 | 0.00 | 34,997 | 40/0.00 |
| S128 | empty cell | unknown | 1 | 1.03 | 137,643 | 347/1.03 |
| S128 | repeated empty cell | test | 1 | 0.00 | 44,193 | 97/0.00 |
| S129 | empty stdin | unknown | 2 | 35.15 | 246,136 | 219/5.09, 230/30.05 |
| S129 | repeated empty cell | code | 1 | 0.00 | 45,316 | 73/0.00 |
| S129 | repeated empty cell | file | 4 | 0.00 | 177,890 | 62/0.00, 84/0.00, 123/0.00, 129/0.00 |
| S129 | repeated empty cell | test | 1 | 0.00 | 34,997 | 40/0.00 |
| S130 | repeated empty cell | test | 1 | 0.00 | 44,193 | 97/0.00 |
| S137 | empty cell | code | 1 | 1.03 | 109,469 | 212/1.03 |
| S137 | empty stdin | test | 1 | 5.54 | 150,951 | 344/5.54 |
| S137 | repeated empty cell | code | 1 | 1.01 | 111,473 | 231/1.01 |
| S138 | empty cell | code | 1 | 1.02 | 114,585 | 160/1.02 |
| S140 | empty cell | agent | 1 | 1.32 | 39,772 | 147/1.32 |
| S140 | empty cell | code | 3 | 3.08 | 348,055 | 571/1.03, 634/1.02, 929/1.02 |
| S140 | empty cell | test | 1 | 1.02 | 135,581 | 986/1.02 |
| S140 | empty cell | unknown | 1 | 1.02 | 123,192 | 819/1.02 |
| S140 | repeated empty cell | unknown | 1 | 1.03 | 124,061 | 845/1.03 |
| S141 | empty cell | code | 2 | 1.58 | 391,645 | 1105/1.03, 1295/0.56 |
| S141 | empty cell | server | 1 | 1.02 | 189,298 | 1111/1.02 |
| S141 | empty cell | test | 2 | 11.54 | 391,372 | 1099/11.02, 1283/0.52 |
| S141 | repeated empty cell | code | 1 | 5.02 | 189,520 | 1129/5.02 |
| S141 | repeated empty cell | test | 1 | 1.02 | 189,453 | 1123/1.02 |
| S142 | empty cell | test | 1 | 1.83 | 44,585 | 111/1.83 |
| S142 | repeated empty cell | test | 1 | 2.51 | 44,797 | 123/2.51 |
| S143 | empty cell | test | 1 | 5.01 | 106,126 | 591/5.01 |
| S143 | empty cell | unknown | 1 | 1.03 | 105,994 | 585/1.03 |
| S143 | repeated empty cell | test | 3 | 13.06 | 323,657 | 607/1.02, 623/1.02, 637/11.03 |
| S143 | repeated empty cell | unknown | 3 | 13.07 | 323,271 | 595/1.02, 619/1.02, 643/11.03 |
| S144 | empty cell | build | 2 | 92.06 | 268,228 | 698/31.02, 735/61.04 |
| S144 | empty cell | test | 4 | 4.11 | 412,006 | 209/1.02, 251/1.02, 531/1.05, 619/1.02 |
| S144 | repeated empty cell | build | 2 | 92.04 | 267,871 | 704/31.02, 714/61.02 |
| S145 | empty cell | test | 2 | 2.13 | 210,679 | 143/1.03, 502/1.10 |
| S145 | empty cell | unknown | 1 | 1.14 | 141,082 | 445/1.14 |
| S145 | repeated empty cell | unknown | 1 | 5.24 | 141,426 | 453/5.24 |
| S146 | empty cell | build | 1 | 11.03 | 118,108 | 628/11.03 |
| S146 | empty cell | code | 1 | 11.02 | 90,820 | 272/11.02 |
| S146 | empty cell | server | 1 | 1.01 | 116,259 | 567/1.01 |
| S146 | empty cell | test | 2 | 2.07 | 169,640 | 148/1.05, 280/1.02 |
| S146 | repeated empty cell | build | 1 | 31.02 | 118,193 | 636/31.02 |
| S146 | repeated empty cell | code | 4 | 4.10 | 368,989 | 286/1.02, 298/1.01, 320/1.05, 335/1.02 |
| S146 | repeated empty cell | server | 4 | 24.12 | 466,231 | 573/1.02, 579/1.03, 586/11.03, 592/11.03 |
| S146 | repeated empty cell | test | 1 | 1.04 | 91,461 | 313/1.04 |
| S147 | empty cell | build | 1 | 11.01 | 157,723 | 802/11.01 |
| S147 | empty cell | server | 1 | 1.03 | 94,942 | 255/1.03 |
| S147 | empty cell | test | 1 | 1.09 | 85,849 | 211/1.09 |
| S147 | repeated empty cell | build | 1 | 31.02 | 157,934 | 816/31.02 |
| S147 | repeated empty cell | server | 1 | 1.02 | 95,055 | 261/1.02 |
| S148 | empty cell | code | 2 | 2.16 | 141,423 | 136/1.13, 274/1.03 |
| S148 | empty cell | unknown | 1 | 1.04 | 82,759 | 288/1.04 |
| S149 | empty cell | code | 1 | 0.02 | 63,030 | 293/0.02 |
| S149 | empty cell | test | 1 | 0.14 | 36,231 | 100/0.14 |
| S149 | repeated empty cell | code | 1 | 1.12 | 64,423 | 303/1.12 |
| S149 | repeated empty cell | test | 5 | 80.67 | 192,197 | 122/11.17, 137/16.11, 174/11.08, 200/21.02, 218/21.28 |
| S150 | empty cell | agent | 1 | 1.30 | 40,598 | 177/1.30 |
| S150 | empty cell | code | 1 | 1.09 | 48,225 | 223/1.09 |
| S150 | empty cell | test | 1 | 1.05 | 37,298 | 154/1.05 |
| S150 | repeated empty cell | agent | 2 | 2.21 | 83,120 | 201/1.15, 209/1.06 |
| S150 | repeated empty cell | test | 1 | 1.18 | 40,651 | 187/1.18 |
| S151 | empty cell | code | 2 | 1.20 | 188,291 | 134/1.07, 782/0.12 |
| S151 | empty cell | test | 2 | 2.09 | 123,220 | 140/1.05, 296/1.04 |
| S151 | empty cell | unknown | 2 | 0.11 | 282,321 | 712/0.04, 778/0.08 |
| S151 | repeated empty cell | code | 1 | 0.03 | 144,781 | 803/0.03 |
| S151 | repeated empty cell | test | 1 | 1.14 | 48,060 | 164/1.14 |
| S151 | repeated empty cell | unknown | 1 | 0.02 | 144,718 | 795/0.02 |
| S152 | empty cell | agent | 1 | 11.33 | 36,741 | 67/11.33 |
| S152 | empty cell | code | 1 | 1.07 | 71,716 | 282/1.07 |
| S152 | empty cell | test | 3 | 23.25 | 170,622 | 144/11.05, 212/11.16, 266/1.04 |
| S152 | repeated empty cell | agent | 2 | 42.24 | 74,779 | 81/31.11, 91/11.13 |
| S153 | empty cell | code | 5 | 9.24 | 467,163 | 172/1.11, 249/1.02, 327/1.02, 508/1.01, 545/5.08 |
| S153 | repeated empty cell | agent | 3 | 0.00 | 68,953 | 41/0.00, 50/0.00, 54/0.00 |
| S153 | repeated empty cell | code | 5 | 8.13 | 422,691 | 60/0.00, 259/1.03, 266/1.07, 514/1.01, 520/5.01 |
| S153 | repeated empty cell | test | 2 | 0.00 | 66,782 | 37/0.00, 43/0.00 |
| S154 | empty cell | code | 2 | 2.20 | 189,166 | 136/1.18, 644/1.02 |
| S154 | empty cell | test | 1 | 1.14 | 89,239 | 253/1.14 |
| S154 | repeated empty cell | agent | 3 | 0.00 | 68,953 | 41/0.00, 50/0.00, 54/0.00 |
| S154 | repeated empty cell | code | 2 | 1.02 | 107,300 | 60/0.00, 144/1.02 |
| S154 | repeated empty cell | test | 2 | 0.00 | 66,782 | 37/0.00, 43/0.00 |
| S155 | empty cell | code | 2 | 2.04 | 198,458 | 192/1.01, 597/1.02 |
| S155 | empty cell | test | 2 | 12.07 | 149,744 | 107/11.02, 249/1.05 |
| S155 | repeated empty cell | agent | 3 | 0.00 | 68,953 | 41/0.00, 50/0.00, 54/0.00 |
| S155 | repeated empty cell | code | 3 | 2.03 | 278,959 | 60/0.00, 609/1.01, 621/1.02 |
| S155 | repeated empty cell | test | 2 | 0.00 | 66,782 | 37/0.00, 43/0.00 |
| S156 | empty cell | build | 1 | 1.03 | 198,110 | 1302/1.03 |
| S156 | empty cell | code | 2 | 2.03 | 212,332 | 331/1.02, 652/1.02 |
| S156 | empty cell | server | 1 | 11.03 | 129,881 | 646/11.03 |
| S156 | empty cell | test | 6 | 16.32 | 736,180 | 23/11.03, 126/1.20, 349/1.04, 967/1.01, 1334/1.01, 1369/1.03 |
| S156 | empty cell | unknown | 2 | 32.04 | 394,802 | 1208/1.02, 1432/31.02 |
| S156 | repeated empty cell | build | 4 | 19.09 | 802,259 | 1316/1.03, 1328/1.02, 1359/1.03, 1389/16.03 |
| S156 | repeated empty cell | code | 4 | 4.10 | 448,275 | 345/1.02, 369/1.05, 662/1.02, 680/1.02 |
| S156 | repeated empty cell | server | 1 | 1.02 | 134,991 | 668/1.02 |
| S156 | repeated empty cell | test | 5 | 5.33 | 453,693 | 36/1.05, 148/1.11, 359/1.14, 373/1.02, 1346/1.02 |
| S156 | repeated empty cell | unknown | 5 | 275.12 | 1,008,041 | 1226/1.01, 1449/31.03, 1461/61.03, 1469/91.03, 1475/91.01 |
| S157 | empty cell | code | 7 | 2.43 | 1,102,514 | 305/1.06, 387/1.03, 716/0.02, 762/0.05, 860/0.04, 896/0.03, 964/0.20 |
| S157 | empty cell | server | 1 | 0.06 | 179,684 | 872/0.06 |
| S157 | empty cell | test | 3 | 16.18 | 335,819 | 173/5.10, 309/0.06, 998/11.02 |
| S157 | empty stdin | unknown | 1 | 20.03 | 189,654 | 1086/20.03 |
| S157 | repeated empty cell | code | 6 | 5.70 | 950,968 | 321/0.33, 337/0.17, 878/0.04, 890/0.06, 920/0.07, 926/5.02 |
| S157 | repeated empty cell | server | 4 | 2.59 | 735,725 | 908/0.04, 951/1.06, 979/0.47, 1038/1.02 |
| S157 | repeated empty cell | test | 3 | 6.90 | 272,076 | 200/1.30, 325/0.57, 343/5.03 |
| S158 | empty cell | agent | 1 | 1.14 | 37,510 | 135/1.14 |
| S158 | empty cell | code | 1 | 1.24 | 40,311 | 149/1.24 |
| S158 | empty cell | test | 6 | 20.22 | 651,696 | 35/11.03, 153/1.07, 350/1.03, 864/1.02, 888/5.02, 1035/1.04 |
| S158 | empty cell | unknown | 1 | 1.02 | 157,344 | 858/1.02 |
| S158 | repeated empty cell | test | 5 | 39.27 | 627,308 | 360/11.02, 370/11.15, 398/1.06, 882/5.03, 894/11.02 |
| S158 | repeated empty cell | unknown | 3 | 17.65 | 474,625 | 876/5.01, 908/11.02, 926/1.61 |
| S159 | empty cell | code | 2 | 2.14 | 192,604 | 155/1.13, 727/1.02 |
| S159 | empty cell | test | 5 | 5.25 | 445,266 | 26/1.03, 132/1.16, 291/1.02, 745/1.02, 773/1.02 |
| S159 | empty cell | unknown | 1 | 16.03 | 141,340 | 875/16.03 |
| S159 | repeated empty cell | code | 4 | 24.37 | 483,149 | 220/11.31, 739/1.02, 757/1.02, 779/11.02 |
| S159 | repeated empty cell | test | 3 | 3.35 | 223,419 | 35/1.16, 144/1.17, 769/1.01 |
| S160 | empty stdin | test | 1 | 20.06 | 56,195 | 229/20.06 |
| S161 | empty cell | code | 1 | 1.15 | 78,974 | 447/1.15 |
| S161 | empty cell | test | 1 | 1.03 | 75,006 | 380/1.03 |
| S162 | empty cell | build | 1 | 11.23 | 113,647 | 445/11.23 |
| S162 | empty cell | code | 1 | 0.08 | 200,073 | 1219/0.08 |
| S162 | empty cell | test | 1 | 0.15 | 119,998 | 540/0.15 |
| S162 | empty cell | unknown | 1 | 0.05 | 221,877 | 1532/0.05 |
| S162 | repeated empty cell | code | 1 | 0.13 | 202,094 | 1254/0.13 |
| S163 | empty cell | build | 2 | 0.08 | 429,434 | 1674/0.04, 1778/0.05 |
| S163 | empty cell | code | 7 | 3.47 | 1,105,074 | 511/1.07, 628/1.02, 788/0.12, 816/0.05, 1012/0.04, 1663/0.04, 1954/1.12 |
| S163 | empty cell | git | 1 | 0.05 | 203,396 | 1498/0.05 |
| S163 | empty cell | test | 4 | 2.27 | 553,747 | 153/1.11, 321/1.09, 1730/0.03, 1905/0.03 |
| S163 | repeated empty cell | code | 2 | 12.10 | 372,583 | 844/1.03, 1962/11.07 |
| S163 | repeated empty cell | test | 1 | 11.03 | 41,200 | 190/11.03 |
| S164 | empty cell | build | 2 | 2.08 | 139,474 | 1693/1.03, 1951/1.05 |
| S164 | empty cell | code | 4 | 4.22 | 310,070 | 1627/1.07, 1633/1.03, 2068/1.09, 2185/1.03 |
| S164 | empty cell | test | 2 | 2.05 | 271,719 | 530/1.03, 662/1.02 |
| S164 | repeated empty cell | build | 12 | 117.63 | 851,035 | 1713/1.03, 1728/1.03, 1745/11.12, 1764/1.06, 1776/11.05, 1797/16.03, 1815/1.11, 1833/11.03, 1841/31.03, 1847/31.10, 1971/1.03, 1988/1.03 |
| S164 | repeated empty cell | code | 1 | 1.06 | 57,587 | 1652/1.06 |
| S164 | repeated empty cell | test | 1 | 1.03 | 130,401 | 548/1.03 |
| S165 | empty stdin | unknown | 1 | 15.07 | 91,423 | 511/15.07 |
| S166 | empty cell | build | 1 | 31.17 | 192,118 | 1215/31.17 |
| S166 | empty cell | test | 1 | 1.03 | 133,824 | 472/1.03 |
| S166 | empty cell | unknown | 1 | 61.12 | 192,711 | 1251/61.12 |
| S166 | repeated empty cell | unknown | 4 | 454.40 | 771,691 | 1259/91.06, 1267/121.17, 1273/121.07, 1279/121.10 |
| S167 | empty cell | build | 4 | 0.21 | 367,280 | 69/0.04, 300/0.05, 803/0.04, 961/0.09 |
| S167 | repeated empty cell | build | 15 | 5.97 | 1,214,091 | 79/0.04, 107/0.14, 138/0.09, 157/0.04, 174/1.09, 196/1.13, 326/0.03, 356/0.05, 391/0.17, 445/0.03, 509/0.06, 546/0.05, 818/1.02, 826/1.02, 991/1.02 |
| S171 | empty cell | agent | 1 | 1.02 | 64,588 | 326/1.02 |
| S171 | empty cell | code | 4 | 4.62 | 387,039 | 239/1.45, 1233/1.04, 1259/1.05, 1308/1.08 |
| S171 | empty cell | git | 3 | 3.39 | 259,643 | 431/1.03, 557/1.20, 1360/1.17 |
| S171 | empty cell | process | 1 | 1.38 | 94,120 | 950/1.38 |
| S171 | empty cell | server | 1 | 1.10 | 68,740 | 384/1.10 |
| S171 | empty cell | test | 8 | 8.58 | 697,911 | 406/1.12, 667/1.05, 686/1.02, 737/1.15, 772/1.09, 889/1.06, 1076/1.07, 1237/1.03 |
| S171 | empty cell | unknown | 4 | 4.51 | 339,539 | 244/1.32, 572/1.06, 956/1.06, 1304/1.08 |
| S171 | repeated empty cell | git | 1 | 1.12 | 71,503 | 452/1.12 |
| S171 | repeated empty cell | server | 1 | 1.05 | 69,525 | 410/1.05 |
| S171 | repeated empty cell | test | 5 | 17.07 | 488,935 | 743/11.07, 785/2.69, 1090/1.03, 1253/1.18, 1273/1.09 |
| S173 | empty cell | agent | 1 | 0.03 | 127,666 | 730/0.03 |
| S173 | empty cell | code | 5 | 1.46 | 714,785 | 568/0.12, 635/0.07, 1061/0.04, 1148/1.09, 1163/0.15 |
| S173 | empty cell | test | 6 | 13.12 | 650,752 | 173/1.02, 344/11.06, 392/0.12, 428/0.11, 1126/0.15, 1205/0.65 |
| S173 | empty cell | unknown | 3 | 0.33 | 363,711 | 418/0.14, 751/0.14, 816/0.05 |
| S173 | empty stdin | unknown | 6 | 240.54 | 1,021,437 | 1248/10.26, 1267/15.07, 1279/15.09, 1292/20.03, 1325/60.07, 1331/120.02 |
| S173 | repeated empty cell | code | 4 | 1.60 | 607,841 | 675/0.11, 1107/0.21, 1137/1.05, 1169/0.23 |
| S173 | repeated empty cell | unknown | 3 | 0.18 | 310,283 | 451/0.06, 468/0.08, 502/0.05 |
| S174 | empty cell | build | 2 | 2.06 | 339,300 | 995/0.04, 1084/2.02 |
| S174 | empty cell | code | 1 | 1.25 | 42,624 | 118/1.25 |
| S174 | empty cell | unknown | 3 | 1.19 | 481,118 | 741/0.10, 989/0.05, 1209/1.03 |
| S174 | empty stdin | unknown | 9 | 76.95 | 1,662,645 | 1108/5.02, 1136/5.03, 1161/5.05, 1173/5.08, 1270/5.05, 1288/5.04, 1300/5.06, 1313/17.06, 1328/24.57 |
| S174 | repeated empty cell | build | 1 | 0.06 | 169,878 | 1037/0.06 |
| S174 | repeated empty cell | unknown | 1 | 0.22 | 169,817 | 1031/0.22 |
| S175 | empty cell | code | 1 | 1.09 | 82,685 | 159/1.09 |
| S175 | empty cell | test | 2 | 2.20 | 170,314 | 85/1.03, 328/1.17 |
| S176 | empty cell | test | 3 | 8.22 | 286,127 | 146/1.09, 260/2.04, 330/5.08 |
| S177 | empty cell | build | 1 | 0.04 | 73,855 | 333/0.04 |
| S177 | empty cell | code | 1 | 4.83 | 89,003 | 489/4.83 |
| S177 | empty cell | test | 4 | 4.28 | 235,157 | 75/1.11, 106/1.07, 110/2.06, 346/0.04 |
| S178 | empty cell | test | 1 | 1.07 | 97,076 | 262/1.07 |
| S179 | repeated empty cell | agent | 1 | 0.00 | 50,889 | 136/0.00 |
| S179 | repeated empty cell | code | 1 | 0.00 | 41,149 | 103/0.00 |
| S179 | repeated empty cell | git | 3 | 0.00 | 166,086 | 181/0.00, 191/0.00, 234/0.00 |
| S179 | repeated empty cell | server | 2 | 0.00 | 103,990 | 160/0.00, 172/0.00 |
| S179 | repeated empty cell | test | 7 | 0.00 | 430,329 | 170/0.00, 280/0.00, 288/0.00, 311/0.00, 314/0.00, 326/0.00, 332/0.00 |
| S179 | repeated empty cell | unknown | 2 | 0.00 | 100,643 | 105/0.00, 240/0.00 |
| S181 | repeated empty cell | agent | 1 | 0.00 | 50,889 | 136/0.00 |
| S181 | repeated empty cell | code | 1 | 0.00 | 41,149 | 103/0.00 |
| S181 | repeated empty cell | git | 3 | 0.00 | 166,086 | 181/0.00, 191/0.00, 234/0.00 |
| S181 | repeated empty cell | server | 2 | 0.00 | 103,990 | 160/0.00, 172/0.00 |
| S181 | repeated empty cell | test | 7 | 0.00 | 430,329 | 170/0.00, 280/0.00, 288/0.00, 311/0.00, 314/0.00, 326/0.00, 332/0.00 |
| S181 | repeated empty cell | unknown | 2 | 0.00 | 100,643 | 105/0.00, 240/0.00 |
| S183 | repeated empty cell | agent | 1 | 0.00 | 50,889 | 136/0.00 |
| S183 | repeated empty cell | code | 1 | 0.00 | 41,149 | 103/0.00 |
| S183 | repeated empty cell | git | 3 | 0.00 | 166,086 | 181/0.00, 191/0.00, 234/0.00 |
| S183 | repeated empty cell | server | 2 | 0.00 | 103,990 | 160/0.00, 172/0.00 |
| S183 | repeated empty cell | test | 7 | 0.00 | 430,329 | 170/0.00, 280/0.00, 288/0.00, 311/0.00, 314/0.00, 326/0.00, 332/0.00 |
| S183 | repeated empty cell | unknown | 2 | 0.00 | 100,643 | 105/0.00, 240/0.00 |
| S185 | empty cell | build | 1 | 0.11 | 173,294 | 827/0.11 |
| S185 | empty cell | code | 1 | 1.17 | 92,444 | 246/1.17 |
| S185 | empty cell | server | 2 | 0.13 | 269,330 | 442/0.10, 566/0.03 |
| S185 | empty cell | test | 8 | 13.75 | 1,151,644 | 174/0.23, 252/1.24, 355/11.02, 446/0.08, 809/0.07, 911/0.03, 1034/0.04, 1103/1.04 |
| S185 | empty cell | unknown | 2 | 22.14 | 398,522 | 1080/1.04, 1185/21.10 |
| S185 | empty stdin | test | 1 | 5.02 | 179,283 | 919/5.02 |
| S185 | repeated empty cell | server | 1 | 0.03 | 130,827 | 480/0.03 |
| S185 | repeated empty cell | test | 9 | 68.37 | 1,716,546 | 841/0.03, 858/0.05, 873/0.05, 1048/0.03, 1066/0.04, 1086/31.07, 1123/5.03, 1131/31.04, 1143/1.03 |
| S185 | repeated empty cell | unknown | 2 | 17.18 | 398,092 | 1111/16.05, 1138/1.13 |
| S186 | empty cell | test | 1 | 1.03 | 104,805 | 445/1.03 |
| S190 | empty cell | build | 4 | 5.17 | 470,626 | 55/0.05, 327/0.05, 915/0.06, 1768/5.02 |
| S190 | empty cell | code | 5 | 0.34 | 705,552 | 604/0.06, 742/0.05, 788/0.04, 828/0.11, 909/0.10 |
| S190 | empty cell | test | 4 | 1.25 | 538,408 | 150/1.02, 993/0.11, 1240/0.03, 1254/0.09 |
| S190 | empty cell | unknown | 10 | 2.21 | 1,566,757 | 263/0.05, 718/0.03, 762/0.06, 936/0.18, 989/0.18, 1364/0.05, 1450/0.02, 1514/0.47, 1545/0.02, 1631/1.15 |
| S190 | repeated empty cell | build | 17 | 19.31 | 1,902,743 | 74/0.03, 91/0.02, 110/0.02, 131/0.21, 160/1.10, 207/1.03, 215/1.02, 951/1.08, 979/5.14, 1024/0.18, 1041/1.10, 1055/5.02, 1096/1.03, 1126/0.14, 1142/1.02, 1161/0.04, 1186/1.14 |
| S190 | repeated empty cell | code | 6 | 0.47 | 858,861 | 628/0.03, 792/0.03, 813/0.11, 818/0.19, 866/0.04, 929/0.08 |
| S190 | repeated empty cell | test | 4 | 7.42 | 694,001 | 1263/1.24, 1290/0.10, 1309/5.06, 1350/1.02 |
| S190 | repeated empty cell | unknown | 18 | 30.40 | 2,800,989 | 285/0.03, 299/0.05, 323/0.13, 736/0.13, 822/0.07, 872/0.14, 964/0.04, 1064/0.17, 1104/0.04, 1319/0.10, 1423/0.02, 1539/0.05, 1558/1.02, 1576/5.03, 1584/11.07, 1602/1.05, 1615/11.22, 1729/0.04 |
| S193 | empty cell | build | 1 | 0.02 | 227,445 | 897/0.02 |
| S193 | empty cell | code | 7 | 2.42 | 1,189,684 | 402/0.03, 568/0.03, 592/0.05, 781/0.08, 946/1.09, 998/0.10, 1238/1.03 |
| S193 | empty cell | test | 3 | 1.27 | 458,764 | 297/0.11, 341/0.11, 1062/1.05 |
| S193 | empty cell | unknown | 2 | 1.23 | 213,496 | 508/0.22, 1294/1.02 |
| S193 | repeated empty cell | code | 3 | 1.08 | 357,653 | 424/0.04, 586/0.02, 1249/1.02 |
| S193 | repeated empty cell | test | 1 | 1.04 | 243,230 | 1069/1.04 |
| S193 | repeated empty cell | unknown | 10 | 44.30 | 701,844 | 1307/1.03, 1320/1.03, 1340/1.03, 1353/1.05, 1365/5.02, 1393/1.03, 1419/1.02, 1435/11.02, 1447/11.05, 1461/11.02 |
| S194 | empty cell | build | 2 | 32.08 | 341,213 | 1228/1.06, 1425/31.02 |
| S194 | empty cell | code | 5 | 1.74 | 736,372 | 133/0.25, 361/0.14, 365/0.03, 439/0.05, 1088/1.27 |
| S194 | empty cell | unknown | 2 | 2.11 | 328,872 | 1273/1.09, 1299/1.01 |
| S194 | repeated empty cell | code | 1 | 0.02 | 153,620 | 1100/0.02 |
| S194 | repeated empty cell | unknown | 7 | 92.25 | 1,205,167 | 1316/1.03, 1328/11.02, 1340/11.02, 1355/1.02, 1363/21.12, 1375/16.02, 1381/31.02 |
| S195 | empty cell | build | 1 | 11.03 | 141,564 | 593/11.03 |
| S195 | empty cell | code | 3 | 2.29 | 487,610 | 370/1.03, 633/0.16, 1337/1.09 |
| S195 | empty cell | server | 1 | 0.05 | 233,385 | 1240/0.05 |
| S195 | empty cell | test | 4 | 12.23 | 577,097 | 148/1.03, 489/11.14, 898/0.03, 1038/0.04 |
| S195 | empty cell | unknown | 2 | 1.11 | 369,172 | 543/0.03, 1286/1.08 |
| S195 | repeated empty cell | build | 1 | 0.15 | 147,212 | 626/0.15 |
| S195 | repeated empty cell | test | 7 | 5.69 | 741,875 | 204/1.14, 214/1.14, 222/1.09, 232/1.12, 501/1.09, 933/0.07, 1052/0.03 |
| S195 | repeated empty cell | unknown | 3 | 3.06 | 608,510 | 561/1.01, 1295/1.03, 1310/1.02 |
| S196 | empty cell | build | 1 | 1.14 | 102,098 | 287/1.14 |
| S196 | empty cell | code | 1 | 0.08 | 101,376 | 270/0.08 |
| S197 | empty cell | code | 1 | 1.02 | 137,233 | 559/1.02 |
| S197 | empty cell | test | 5 | 5.41 | 500,989 | 131/1.11, 237/1.03, 346/1.03, 406/1.23, 703/1.02 |
| S197 | empty cell | unknown | 4 | 74.17 | 700,891 | 822/1.02, 888/1.03, 1074/11.03, 1126/61.09 |
| S197 | empty stdin | unknown | 1 | 5.08 | 174,252 | 996/5.08 |
| S197 | repeated empty cell | test | 8 | 8.52 | 798,659 | 143/1.27, 165/1.05, 352/1.02, 364/1.02, 376/1.02, 388/1.03, 433/1.11, 718/1.01 |
| S197 | repeated empty cell | unknown | 1 | 1.11 | 168,952 | 848/1.11 |
| S198 | empty cell | build | 1 | 0.08 | 35,505 | 63/0.08 |
| S198 | empty cell | code | 1 | 0.72 | 81,099 | 579/0.72 |
| S198 | empty cell | test | 5 | 14.24 | 474,825 | 591/0.12, 857/1.06, 902/1.01, 908/11.03, 968/1.02 |
| S198 | empty cell | unknown | 3 | 1.16 | 263,090 | 559/0.06, 686/0.05, 916/1.05 |
| S198 | repeated empty cell | code | 1 | 1.06 | 81,721 | 607/1.06 |
| S198 | repeated empty cell | unknown | 14 | 130.91 | 1,325,611 | 575/0.36, 597/1.02, 699/0.09, 742/0.12, 759/1.02, 782/1.08, 792/1.03, 939/0.04, 957/11.02, 981/11.02, 997/11.01, 1005/31.03, 1011/31.03, 1017/31.02 |
| S199 | empty cell | build | 1 | 1.03 | 111,187 | 367/1.03 |
| S199 | empty cell | code | 6 | 16.38 | 711,579 | 311/1.02, 347/11.15, 432/1.03, 483/1.15, 662/1.02, 744/1.02 |
| S199 | empty cell | test | 1 | 1.20 | 112,592 | 399/1.20 |
| S199 | empty cell | unknown | 4 | 4.47 | 506,184 | 457/1.03, 568/1.02, 655/1.40, 799/1.02 |
| S199 | repeated empty cell | code | 3 | 7.09 | 364,139 | 321/1.03, 496/5.04, 762/1.02 |
| S199 | repeated empty cell | test | 9 | 15.28 | 1,083,179 | 428/1.02, 451/1.04, 470/1.06, 489/1.02, 529/1.02, 545/1.07, 594/1.01, 606/3.01, 616/5.02 |
| S199 | repeated empty cell | unknown | 9 | 47.35 | 1,183,532 | 523/1.07, 552/1.08, 590/1.04, 600/1.02, 622/5.07, 807/5.02, 829/11.03, 843/11.02, 868/11.02 |
| S200 | empty cell | test | 1 | 11.02 | 24,029 | 27/11.02 |
| S200 | repeated empty cell | test | 1 | 1.02 | 25,787 | 42/1.02 |
| S201 | repeated empty cell | test | 2 | 0.00 | 47,957 | 20/0.00, 27/0.00 |
| S202 | empty cell | agent | 3 | 3.07 | 267,892 | 496/1.03, 766/1.02, 821/1.02 |
| S202 | empty cell | build | 7 | 5.35 | 987,914 | 802/1.06, 1844/1.12, 2919/1.02, 4965/1.02, 6040/1.03, 10358/0.06, 11056/0.04 |
| S202 | empty cell | code | 7 | 16.20 | 693,007 | 2851/1.03, 3060/1.02, 3229/1.03, 5396/1.03, 8398/11.03, 9364/1.03, 9798/0.05 |
| S202 | empty cell | file | 1 | 11.02 | 211,438 | 8634/11.02 |
| S202 | empty cell | server | 2 | 2.10 | 201,188 | 480/1.08, 14716/1.02 |
| S202 | empty cell | test | 20 | 46.84 | 2,984,831 | 27/1.03, 927/1.02, 1045/1.15, 1544/1.07, 1646/1.05, 2491/1.03, 3290/11.02, 3605/1.02, 4371/1.03, 4462/1.03, 5290/1.04, 5444/1.03, 7755/1.02, 7786/1.02, 8851/11.01, 9122/11.03, 10225/0.04, 10263/0.12, 11829/0.04, 11976/0.05 |
| S202 | empty cell | test | 6 | 4.24 | 942,901 | 12036/0.12, 13129/0.04, 14453/1.02, 14795/1.02, 14825/1.02, 15034/1.02 |
| S202 | empty cell | unknown | 20 | 14.74 | 3,114,000 | 1933/1.01, 2758/1.02, 4513/1.03, 4521/1.02, 4562/1.02, 4595/1.02, 4784/1.02, 5186/1.03, 5219/1.02, 5297/1.03, 5352/1.06, 5415/1.03, 5820/1.03, 6476/1.03, 9926/0.17, 10126/0.03, 10409/0.05, 10468/0.06, 11907/0.03, 12524/0.03 |
| S202 | empty cell | unknown | 5 | 14.13 | 507,304 | 12624/0.04, 13448/1.02, 13588/11.02, 13656/1.03, 14616/1.02 |
| S202 | poll / startup-ui | server | 11 | 59.94 | 1,833,211 | 3791/8.04, 4461/3.12, 4498/3.53, 5652/4.85, 5713/4.75, 5889/4.42, 5972/4.71, 6433/4.44, 8031/5.39, 10871/8.52, 14558/8.18 |
| S202 | process / native | build | 2 | 457.52 | 246,127 | 10475/287.46, 11238/170.06 |
| S202 | process / native | process | 2 | 30.18 | 243,400 | 10738/29.77, 10971/0.41 |
| S202 | process / native | test | 8 | 60.47 | 1,575,089 | 5626/3.86, 5698/3.67, 5873/5.19, 5958/5.26, 6069/9.06, 8023/6.95, 10858/12.63, 14549/13.86 |
| S202 | repeated empty cell | build | 8 | 2.94 | 1,072,308 | 850/1.02, 1870/1.14, 10439/0.04, 11095/0.04, 11134/0.57, 11172/0.04, 11201/0.03, 11233/0.06 |
| S202 | repeated empty cell | code | 13 | 60.40 | 822,619 | 3073/1.03, 3085/1.03, 3246/1.03, 3259/11.03, 3271/11.03, 3284/11.03, 3303/1.03, 3316/11.03, 3334/1.03, 3360/11.02, 9386/0.08, 9404/0.03, 9437/0.04 |
| S202 | repeated empty cell | server | 6 | 6.31 | 733,457 | 501/1.21, 14731/1.02, 14760/1.02, 14785/1.02, 14851/1.01, 14950/1.02 |
| S202 | repeated empty cell | test | 15 | 24.58 | 2,348,816 | 1074/1.03, 1668/1.05, 1707/1.04, 1741/1.03, 1779/1.16, 1816/1.04, 3347/1.03, 3617/1.02, 3643/1.03, 5458/1.03, 8878/11.03, 8903/1.02, 12086/0.05, 14892/1.01, 14983/1.03 |
| S202 | repeated empty cell | unknown | 20 | 17.57 | 2,242,014 | 4527/1.03, 4798/1.03, 5364/1.04, 5833/1.03, 10138/0.07, 12645/0.04, 12665/0.05, 13612/1.02, 13670/1.03, 13681/1.03, 13698/1.02, 13719/1.03, 13734/1.01, 13758/1.02, 13782/1.02, 13840/1.02, 13871/1.01, 13904/1.02, 13936/1.03, 14648/1.02 |
| S202 | repeated empty cell | unknown | 6 | 6.12 | 798,818 | 14674/1.02, 14754/1.01, 14801/1.03, 14863/1.02, 14945/1.01, 14998/1.02 |
| S202 | unchanged * | build | 1 | 0.20 | 107,313 | 14212/0.20 |
| S203 | repeated empty cell | test | 1 | 0.00 | 23,491 | 20/0.00 |
| S204 | empty cell | unknown | 1 | 1.03 | 62,458 | 98/1.03 |
| S204 | repeated empty cell | test | 1 | 0.00 | 23,491 | 20/0.00 |
| S204 | repeated empty cell | unknown | 1 | 1.01 | 62,683 | 106/1.01 |
| S205 | empty cell | unknown | 1 | 11.03 | 102,736 | 324/11.03 |
| S205 | repeated empty cell | test | 1 | 0.00 | 23,491 | 20/0.00 |
| S206 | repeated empty cell | agent | 3 | 0.00 | 179,682 | 202/0.00, 307/0.00, 334/0.00 |
| S206 | repeated empty cell | build | 2 | 0.00 | 125,644 | 325/0.00, 344/0.00 |
| S206 | repeated empty cell | server | 2 | 0.00 | 108,647 | 194/0.00, 204/0.00 |
| S206 | repeated empty cell | test | 2 | 0.00 | 88,411 | 20/0.00, 379/0.00 |
| S208 | empty cell | build | 2 | 8.06 | 347,207 | 7116/3.02, 8999/5.03 |
| S208 | empty cell | code | 7 | 6.81 | 897,179 | 2113/1.06, 2424/1.01, 3847/0.52, 8600/0.52, 8880/1.84, 8934/1.03, 11045/0.83 |
| S208 | empty cell | file | 1 | 5.01 | 88,657 | 5022/5.01 |
| S208 | empty cell | git | 3 | 15.07 | 374,382 | 5094/4.03, 5136/8.02, 6469/3.02 |
| S208 | empty cell | process | 4 | 5.40 | 575,953 | 4202/0.33, 4845/1.02, 5482/3.03, 5571/1.02 |
| S208 | empty cell | test | 20 | 24.98 | 2,518,140 | 2997/0.12, 3243/1.03, 3286/1.02, 3652/0.62, 6166/5.03, 6867/5.01, 6957/1.03, 7522/0.52, 7848/1.23, 7963/1.02, 8019/0.73, 8067/0.73, 8104/0.52, 8145/1.12, 8193/0.71, 8286/1.02, 8430/0.52, 8499/1.22, 10108/0.55, 10433/1.25 |
| S208 | empty cell | test | 2 | 1.33 | 401,422 | 10617/0.81, 10971/0.52 |
| S208 | empty cell | unknown | 20 | 48.92 | 2,272,748 | 1577/1.03, 2558/1.41, 3597/0.21, 3949/0.51, 4010/0.43, 4266/1.02, 4435/1.02, 4545/1.02, 4660/1.02, 4736/1.02, 4795/1.01, 4839/4.03, 4983/5.02, 5055/3.02, 5184/5.02, 5203/15.03, 5329/1.02, 5489/1.02, 5552/1.02, 5647/4.05 |
| S208 | empty cell | unknown | 20 | 79.77 | 2,492,664 | 5689/5.02, 5814/4.03, 6391/2.63, 6430/3.05, 6482/4.03, 6621/5.02, 6910/6.01, 7345/1.02, 7442/0.53, 7593/0.82, 7597/1.02, 7653/1.53, 7790/1.52, 8243/1.02, 9227/11.02, 9339/26.52, 9620/1.52, 9656/1.02, 9717/1.23, 10252/1.21 |
| S208 | empty cell | unknown | 7 | 11.97 | 1,422,045 | 10394/0.82, 10445/1.52, 10623/4.52, 10818/0.73, 11064/1.52, 11153/2.04, 11159/0.82 |
| S208 | poll / gate | build | 1 | 251.70 | 131,080 | 9432/251.70 |
| S208 | poll / gate * | build | 2 | 482.23 | 255,259 | 9185/240.92, 9324/241.30 |
| S208 | poll / startup-ui | server | 16 | 112.07 | 2,429,606 | 763/5.07, 1132/5.88, 1467/10.23, 1889/4.26, 2139/4.37, 2511/4.08, 2523/5.01, 2547/5.84, 2555/7.38, 2667/3.61, 4086/10.02, 7098/18.35, 7149/13.44, 9589/5.61, 10376/4.28, 10592/4.62 |
| S208 | process / native | build | 4 | 10.62 | 873,530 | 1085/8.80, 1636/0.47, 1987/0.84, 11264/0.51 |
| S208 | repeated empty cell | build | 10 | 40.09 | 1,347,911 | 112/0.00, 9011/5.02, 9032/1.52, 9085/0.72, 9107/1.52, 9126/4.73, 9136/5.02, 9156/5.02, 9164/8.52, 9170/8.03 |
| S208 | repeated empty cell | code | 20 | 22.80 | 1,116,714 | 82/0.00, 167/0.00, 173/0.00, 179/0.00, 240/0.00, 248/0.00, 254/0.00, 260/0.00, 266/0.00, 275/0.00, 281/0.00, 289/0.00, 301/0.00, 3860/1.56, 8612/0.63, 8639/2.02, 8658/1.52, 8683/4.53, 8697/5.52, 8709/7.02 |
| S208 | repeated empty cell | code | 13 | 67.55 | 1,603,572 | 8735/4.51, 8754/6.52, 8779/4.82, 8791/9.51, 8812/9.01, 8824/11.02, 8947/0.82, 8953/3.22, 8968/3.62, 8980/1.72, 8993/5.02, 9005/6.52, 11057/1.23 |
| S208 | repeated empty cell | git | 2 | 11.04 | 183,326 | 5100/4.02, 5149/7.02 |
| S208 | repeated empty cell | test | 20 | 27.72 | 2,549,684 | 269/0.00, 295/0.00, 406/0.00, 412/0.00, 424/0.00, 3249/6.03, 3257/1.01, 3270/5.51, 3282/0.33, 3304/0.73, 3308/0.72, 3321/1.52, 3325/1.52, 3358/0.22, 3362/0.23, 6873/6.02, 7533/0.52, 7543/1.02, 8151/1.82, 8443/0.53 |
| S208 | repeated empty cell | test | 20 | 53.84 | 2,171,386 | 8466/1.03, 8478/1.02, 8491/2.02, 8512/1.03, 8537/1.22, 8543/2.22, 8556/1.53, 8569/2.51, 8581/0.13, 8595/0.52, 8616/0.53, 8626/3.03, 8651/1.52, 8677/4.52, 8689/3.52, 8703/5.02, 8715/6.02, 8741/4.51, 8767/5.51, 8785/6.42 |
| S208 | repeated empty cell | test | 6 | 26.93 | 972,086 | 8806/9.52, 8818/11.02, 10439/2.53, 10629/1.52, 10641/2.02, 10679/0.32 |
| S208 | repeated empty cell | unknown | 20 | 51.97 | 2,183,064 | 45/0.00, 4032/2.52, 4558/1.02, 4570/1.02, 4581/2.03, 4749/3.03, 4807/1.02, 4851/4.02, 5003/5.03, 6403/4.06, 6634/6.02, 6640/8.02, 6916/6.04, 7608/0.52, 7618/3.52, 7669/0.82, 7680/1.23, 7692/0.51, 7703/1.02, 7714/0.53 |
| S208 | repeated empty cell | unknown | 20 | 300.37 | 2,605,114 | 7726/2.01, 8253/1.02, 9233/16.02, 9239/11.03, 9259/17.03, 9272/19.02, 9278/15.53, 9298/22.03, 9314/11.02, 9320/16.01, 9352/28.02, 9358/31.02, 9377/24.52, 9416/20.02, 9424/23.02, 9430/27.02, 9626/3.52, 9662/2.97, 10464/1.02, 10635/8.52 |
| S208 | repeated empty cell | unknown | 4 | 16.90 | 793,716 | 10647/9.03, 10660/5.03, 10675/1.03, 11178/1.82 |
| S209 | empty cell | build | 2 | 18.05 | 428,413 | 1403/11.03, 7117/7.02 |
| S209 | empty cell | code | 5 | 7.60 | 403,629 | 3389/1.02, 7665/1.01, 7798/2.02, 8055/2.52, 8133/1.03 |
| S209 | empty cell | file | 7 | 23.17 | 801,357 | 3256/1.03, 8574/3.02, 8591/3.02, 8798/2.03, 8841/2.03, 8858/7.02, 8879/5.02 |
| S209 | empty cell | test | 14 | 35.39 | 2,263,135 | 1041/1.02, 1068/1.02, 1923/1.02, 2832/1.02, 3090/1.02, 3358/1.02, 3762/1.02, 4025/1.10, 4045/3.03, 4393/1.03, 5578/13.02, 6803/4.02, 7527/1.02, 9194/5.03 |
| S209 | empty cell | unknown | 11 | 60.48 | 1,892,019 | 1539/11.03, 1958/1.04, 3385/1.02, 4443/1.02, 5142/11.02, 6397/1.73, 6530/13.03, 6581/5.02, 7034/9.02, 8804/3.01, 8924/3.53 |
| S209 | poll / js | test | 1 | 229.48 | 120,545 | 8942/229.48 |
| S209 | poll / startup-ui | server | 5 | 39.71 | 811,461 | 634/6.61, 1467/7.43, 1488/10.67, 1657/7.15, 2253/7.86 |
| S209 | poll / startup-ui | test | 20 | 184.19 | 3,805,630 | 650/4.06, 661/2.68, 668/3.01, 704/2.61, 739/3.27, 759/4.89, 766/7.78, 786/9.66, 1137/3.72, 1145/4.29, 1315/6.92, 1495/28.42, 1528/22.91, 1543/14.19, 1550/31.29, 1561/8.07, 1892/11.39, 1899/3.83, 1986/7.90, 1993/3.32 |
| S209 | poll / startup-ui | test | 20 | 132.77 | 2,715,939 | 2004/3.46, 2015/6.16, 2051/10.08, 2058/10.33, 2086/12.36, 2102/5.76, 2476/4.48, 2500/4.25, 2518/5.53, 2661/4.75, 2675/7.89, 2684/9.83, 2793/5.41, 2807/4.08, 2970/5.29, 2977/5.87, 3011/7.77, 3018/8.17, 3083/5.17, 3098/6.13 |
| S209 | poll / startup-ui | test | 20 | 144.12 | 2,914,023 | 3110/3.99, 3176/12.58, 3184/4.03, 3213/7.60, 3262/14.70, 3285/9.87, 3380/4.63, 3432/7.30, 3468/8.47, 3522/4.28, 3529/4.15, 3536/4.09, 3557/4.44, 3567/4.33, 3576/3.54, 3583/4.27, 3590/6.37, 3755/10.09, 3918/6.85, 3993/18.55 |
| S209 | poll / startup-ui | test | 20 | 198.94 | 4,340,323 | 4001/4.99, 4174/8.56, 4182/4.92, 4190/7.37, 4197/7.85, 4204/7.48, 4211/10.98, 4218/18.13, 4270/10.87, 4294/11.89, 4301/10.65, 4308/10.88, 4346/3.11, 4360/2.70, 4367/8.96, 4399/27.29, 4423/3.19, 4447/17.91, 4465/11.17, 4486/10.05 |
| S209 | poll / startup-ui | test | 20 | 256.80 | 1,793,663 | 4562/7.68, 4585/9.82, 4688/10.40, 4708/16.04, 4767/6.59, 4812/6.70, 4853/15.08, 4868/13.11, 4903/18.65, 4987/14.95, 5024/4.62, 5109/18.99, 5144/28.69, 5170/15.90, 5197/5.86, 5220/8.49, 5259/22.39, 5270/19.66, 5535/10.92, 5551/2.25 |
| S209 | poll / startup-ui | test | 20 | 332.41 | 2,996,068 | 5560/2.06, 5580/24.58, 5611/27.60, 5682/10.64, 5689/9.90, 5762/14.86, 5783/14.98, 5798/12.63, 5867/6.18, 6204/10.67, 6217/37.10, 6233/14.21, 6256/15.02, 6286/17.59, 6401/14.92, 6415/14.83, 6427/13.66, 6438/11.01, 6483/20.33, 6511/39.64 |
| S209 | poll / startup-ui | test | 20 | 289.00 | 3,338,824 | 6538/36.00, 6551/19.41, 6590/26.79, 6612/30.05, 6628/26.91, 6645/15.75, 6688/29.42, 6708/13.48, 6715/10.16, 7182/5.08, 7196/5.03, 7250/4.15, 7251/3.88, 7319/17.50, 7381/3.86, 7388/14.60, 7389/8.58, 7396/5.92, 7397/3.74, 7398/8.70 |
| S209 | poll / startup-ui | test | 17 | 104.97 | 902,429 | 7470/3.79, 7488/6.13, 7510/7.17, 7526/9.43, 7553/9.80, 7571/5.59, 7583/6.40, 7601/7.35, 7618/5.31, 7706/3.58, 7732/4.90, 7747/5.98, 7754/5.72, 7834/5.90, 7849/9.68, 7893/4.63, 7912/3.61 |
| S209 | process / native | build | 4 | 30.11 | 866,320 | 1356/15.57, 1374/1.76, 1587/8.88, 2131/3.91 |
| S209 | repeated empty cell | build | 5 | 56.12 | 1,078,162 | 112/0.00, 1416/11.02, 1429/11.04, 1442/21.03, 7132/13.02 |
| S209 | repeated empty cell | code | 20 | 7.16 | 973,237 | 82/0.00, 167/0.00, 173/0.00, 179/0.00, 240/0.00, 248/0.00, 254/0.00, 260/0.00, 266/0.00, 275/0.00, 281/0.00, 289/0.00, 301/0.00, 3409/1.03, 3452/1.03, 3493/1.03, 3549/1.02, 7677/1.02, 7692/1.02, 7702/1.03 |
| S209 | repeated empty cell | code | 20 | 109.95 | 1,263,356 | 7728/1.02, 7743/1.02, 7757/1.02, 7767/1.02, 7804/5.03, 7815/4.52, 7826/2.03, 7841/2.03, 7853/1.03, 7867/3.02, 7891/3.02, 7910/7.02, 7930/11.03, 7942/5.02, 7953/8.03, 7965/11.02, 7978/11.02, 7986/11.02, 7992/5.02, 7998/16.01 |
| S209 | repeated empty cell | code | 10 | 80.21 | 743,095 | 8011/16.02, 8019/31.02, 8061/5.02, 8067/5.02, 8139/2.03, 8145/3.02, 8151/5.02, 8161/5.02, 8180/3.03, 8193/5.02 |
| S209 | repeated empty cell | test | 16 | 27.28 | 1,997,505 | 269/0.00, 295/0.00, 406/0.00, 412/0.00, 424/0.00, 3103/1.02, 3381/1.02, 3401/1.02, 3428/3.02, 3444/1.03, 3464/5.03, 3477/5.02, 3541/1.03, 3772/5.02, 4039/1.05, 4056/3.04 |
| S209 | repeated empty cell | unknown | 8 | 44.18 | 1,395,239 | 45/0.00, 3405/1.02, 3448/1.02, 3489/1.02, 3545/1.04, 6545/11.03, 6624/16.04, 7047/13.02 |
| S210 | agent signal | agent | 1 | 16.03 | 132,369 | 10307/16.03 |
| S210 | agent timeout | agent | 1 | 61.91 | 132,487 | 10316/61.91 |
| S210 | empty cell | build | 6 | 61.15 | 942,488 | 732/1.02, 942/26.02, 987/31.03, 1198/1.03, 1482/1.02, 5266/1.03 |
| S210 | empty cell | code | 4 | 10.09 | 405,807 | 2306/1.03, 9422/1.03, 9551/1.02, 9769/7.02 |
| S210 | empty cell | file | 18 | 47.88 | 2,552,952 | 3601/2.02, 4046/0.52, 4142/0.52, 4271/11.02, 4615/1.03, 4665/1.03, 5227/1.01, 5420/1.02, 5866/1.01, 5987/1.02, 6033/1.02, 6065/1.02, 6776/1.02, 8077/5.03, 8103/7.02, 8343/6.52, 8681/1.02, 8749/5.04 |
| S210 | empty cell | git | 2 | 12.04 | 242,387 | 5426/1.02, 6205/11.02 |
| S210 | empty cell | process | 7 | 46.17 | 972,902 | 786/1.02, 846/1.03, 904/21.02, 7218/1.03, 9138/1.02, 9232/5.02, 9866/16.02 |
| S210 | empty cell | test | 15 | 73.93 | 2,400,727 | 1038/46.01, 1376/1.09, 1649/1.05, 3168/1.02, 3706/0.53, 3719/1.02, 4497/5.03, 4783/1.02, 5031/1.02, 6249/3.03, 6440/1.03, 7480/1.02, 7670/5.03, 8163/1.02, 9530/5.02 |
| S210 | empty cell | unknown | 10 | 58.26 | 1,409,773 | 1083/41.04, 1411/1.03, 1996/1.04, 5272/1.02, 5646/1.02, 7377/1.02, 7528/1.03, 7647/5.01, 8991/1.02, 9357/5.02 |
| S210 | poll / gate | build | 9 | 974.26 | 1,366,384 | 1020/160.75, 1072/161.06, 1098/91.14, 1210/32.57, 7291/120.68, 7430/141.64, 9194/96.67, 9293/118.64, 9887/51.11 |
| S210 | poll / startup-ui | build | 20 | 185.45 | 3,453,262 | 5249/34.67, 5278/12.80, 6479/44.29, 6503/6.83, 6717/4.69, 6906/7.15, 7102/6.74, 7241/4.99, 7267/4.22, 7286/5.30, 7309/4.95, 7322/5.38, 7585/4.80, 7594/4.33, 7601/5.20, 7610/4.68, 7619/4.71, 7626/4.25, 7630/4.81, 7651/10.66 |
| S210 | poll / startup-ui | build | 11 | 95.87 | 2,278,094 | 7704/4.56, 7729/6.66, 7768/5.42, 7788/5.56, 7812/5.20, 8052/3.41, 8081/18.15, 8105/10.83, 8345/18.98, 8374/8.97, 8648/8.12 |
| S210 | poll / startup-ui | server | 9 | 71.93 | 985,008 | 5650/13.18, 5817/9.94, 7570/8.29, 8641/8.04, 8683/5.68, 9325/10.40, 9446/4.69, 9519/6.23, 10474/5.50 |
| S210 | process / native | build | 5 | 406.25 | 798,547 | 745/44.51, 819/92.00, 886/101.95, 916/67.16, 969/100.62 |
| S210 | repeated empty cell | build | 11 | 144.25 | 1,551,932 | 112/0.00, 948/26.03, 954/26.02, 993/31.04, 1006/31.03, 1012/25.03, 5283/1.02, 5300/1.02, 5323/1.01, 5336/1.02, 5362/1.03 |
| S210 | repeated empty cell | code | 20 | 13.66 | 962,440 | 82/0.00, 167/0.00, 173/0.00, 179/0.00, 240/0.00, 248/0.00, 254/0.00, 260/0.00, 266/0.00, 275/0.00, 281/0.00, 289/0.00, 301/0.00, 9439/1.03, 9451/1.02, 9469/1.01, 9487/1.02, 9600/1.02, 9621/5.01, 9658/3.53 |
| S210 | repeated empty cell | code | 3 | 23.06 | 326,195 | 9683/4.02, 9716/8.03, 9745/11.02 |
| S210 | repeated empty cell | file | 13 | 28.28 | 1,557,481 | 4676/1.02, 4687/3.03, 5238/1.03, 5442/1.01, 5455/1.02, 5468/1.03, 5879/1.02, 5891/1.02, 6082/1.03, 6088/4.02, 6782/5.02, 6795/3.02, 6801/5.02 |
| S210 | repeated empty cell | process | 16 | 125.85 | 2,163,819 | 800/11.02, 806/1.03, 865/11.02, 878/21.02, 910/25.03, 7237/1.01, 7257/1.01, 7284/1.03, 9158/1.02, 9186/3.02, 9238/11.02, 9244/11.02, 9257/8.03, 9277/5.02, 9289/6.52, 9879/8.02 |
| S210 | repeated empty cell | test | 20 | 96.86 | 3,268,248 | 269/0.00, 295/0.00, 406/0.00, 412/0.00, 424/0.00, 1044/31.03, 1057/33.02, 3723/1.02, 3743/1.02, 3747/1.02, 3759/1.53, 3779/5.02, 3783/1.53, 6451/1.03, 6457/4.51, 6468/1.03, 7681/6.02, 7687/7.02, 8175/1.02, 8188/1.04 |
| S210 | repeated empty cell | test | 8 | 33.18 | 975,133 | 8194/6.52, 9543/5.03, 9569/6.02, 9584/2.03, 9596/1.03, 9613/5.02, 9641/2.52, 9654/5.02 |
| S210 | repeated empty cell | unknown | 7 | 61.17 | 1,344,427 | 45/0.00, 1089/36.04, 1115/1.03, 1418/3.02, 1431/1.03, 7411/1.03, 7424/19.02 |
| S210 | unchanged * | build | 1 | 0.42 | 92,231 | 9146/0.42 |
| S211 | empty cell | build | 5 | 1.31 | 980,825 | 2100/1.01, 5564/0.05, 6779/0.11, 7269/0.08, 7699/0.07 |
| S211 | empty cell | code | 16 | 6.71 | 2,397,736 | 1179/1.02, 2116/1.02, 2603/1.05, 2707/1.07, 2943/1.02, 3287/1.03, 3512/0.05, 4087/0.03, 4487/0.05, 5757/0.03, 6857/0.05, 7318/0.04, 7416/0.06, 8351/0.06, 8666/0.05, 9030/0.08 |
| S211 | empty cell | process | 3 | 1.15 | 321,469 | 2725/1.06, 8300/0.06, 8496/0.03 |
| S211 | empty cell | server | 2 | 1.16 | 453,148 | 2661/1.07, 7832/0.09 |
| S211 | empty cell | test | 20 | 6.31 | 2,375,526 | 2536/1.20, 2598/1.05, 2749/1.06, 3104/1.03, 3173/1.03, 3362/0.03, 3462/0.05, 3508/0.04, 3648/0.04, 3692/0.03, 3718/0.04, 3895/0.05, 4333/0.06, 4465/0.04, 4890/0.08, 5056/0.05, 5227/0.21, 5332/0.03, 5449/0.06, 5596/0.15 |
| S211 | empty cell | test | 12 | 0.86 | 1,948,634 | 5653/0.03, 5944/0.06, 6256/0.06, 6468/0.04, 6874/0.07, 6935/0.07, 7039/0.04, 7561/0.28, 7844/0.13, 8180/0.03, 8572/0.03, 9026/0.02 |
| S211 | empty cell | unknown | 8 | 4.24 | 834,808 | 466/1.03, 947/1.03, 954/1.03, 3023/1.02, 3686/0.05, 4194/0.02, 5022/0.04, 8719/0.03 |
| S211 | process / native | build | 7 | 1045.79 | 1,087,612 | 6944/231.22, 7345/300.00, 7579/0.42, 7777/161.08, 8350/102.45, 8493/47.79, 8914/202.84 |
| S211 | repeated empty cell | build | 8 | 2.61 | 1,739,616 | 2130/1.02, 2162/1.03, 6829/0.16, 6923/0.12, 7750/0.03, 7828/0.10, 7865/0.05, 7901/0.09 |
| S211 | repeated empty cell | code | 20 | 13.85 | 2,701,283 | 1209/1.02, 1221/1.02, 1235/1.02, 1255/1.03, 1268/1.02, 2148/1.02, 2168/1.03, 2738/1.06, 2779/1.02, 2797/1.02, 2974/1.02, 2998/1.02, 3017/1.02, 3559/0.04, 8376/0.08, 8411/0.09, 8441/0.10, 8713/0.03, 8751/0.03, 8800/0.16 |
| S211 | repeated empty cell | code | 1 | 0.05 | 82,732 | 9103/0.05 |
| S211 | repeated empty cell | server | 1 | 0.05 | 242,952 | 7882/0.05 |
| S211 | repeated empty cell | test | 20 | 4.87 | 1,981,400 | 2547/1.16, 3143/1.01, 3165/1.02, 3204/1.02, 3377/0.03, 3475/0.03, 3502/0.05, 3545/0.02, 3555/0.05, 3584/0.04, 3735/0.04, 3781/0.04, 3921/0.05, 3956/0.02, 3976/0.03, 4081/0.04, 4120/0.03, 4500/0.05, 5240/0.04, 5262/0.07 |
| S211 | repeated empty cell | test | 20 | 37.85 | 3,286,743 | 5292/0.03, 5319/0.05, 5346/0.03, 5608/0.03, 5659/0.03, 5672/0.02, 5688/16.03, 5701/21.02, 5714/0.04, 6494/0.03, 6530/0.05, 6554/0.05, 6599/0.09, 7602/0.07, 7632/0.07, 7680/0.05, 7725/0.03, 7771/0.07, 8217/0.02, 8239/0.06 |
| S211 | repeated empty cell | test | 2 | 0.07 | 130,491 | 8258/0.04, 9099/0.03 |
| S211 | repeated empty cell | unknown | 11 | 6.69 | 1,122,425 | 965/1.23, 977/1.03, 990/1.03, 1004/1.02, 1025/1.02, 3083/1.03, 3731/0.03, 8755/0.18, 8819/0.04, 8866/0.04, 8915/0.05 |
| S212 | empty cell | build | 1 | 11.01 | 231,564 | 1500/11.01 |
| S212 | empty cell | code | 13 | 285.56 | 2,088,170 | 1189/1.29, 1319/11.02, 1362/11.02, 1449/11.03, 1689/21.02, 2241/11.02, 2370/11.02, 2658/31.02, 2912/31.02, 3065/51.03, 3237/23.03, 3436/51.03, 3463/21.03 |
| S212 | empty cell | test | 8 | 120.43 | 1,000,676 | 1090/1.28, 1984/2.02, 2316/11.03, 2767/17.03, 2827/16.02, 3059/11.02, 3312/31.02, 3442/31.02 |
| S212 | empty cell | tracker | 1 | 1.24 | 118,703 | 469/1.24 |
| S212 | empty cell | unknown | 1 | 1.02 | 34,921 | 1938/1.02 |
| S212 | repeated empty cell | build | 13 | 292.29 | 3,026,417 | 1520/16.02, 1526/26.02, 1532/21.02, 1545/23.03, 1553/21.03, 1559/16.03, 1577/31.02, 1590/17.03, 1601/31.02, 1607/31.02, 1632/19.02, 1638/21.02, 1644/19.02 |
| S212 | repeated empty cell | code | 20 | 298.56 | 4,140,742 | 1213/1.02, 1235/1.02, 1248/1.03, 1267/1.02, 1325/21.01, 1331/11.02, 1344/11.08, 1368/21.02, 1374/31.02, 1380/16.02, 1386/21.07, 1455/11.02, 1468/11.03, 1476/16.07, 1695/21.01, 1713/26.02, 1719/31.02, 1725/31.01, 2259/4.02, 2277/11.03 |
| S212 | repeated empty cell | code | 3 | 83.14 | 310,806 | 2303/11.02, 2329/31.09, 3469/41.02 |
| S212 | repeated empty cell | test | 14 | 81.55 | 2,473,622 | 1099/1.03, 1111/1.03, 1127/1.03, 1145/1.01, 1161/1.02, 1209/1.23, 1231/1.03, 1254/1.02, 1271/1.02, 1994/11.02, 2841/23.03, 3077/21.02, 3343/1.03, 3359/16.02 |
| S212 | repeated empty cell | tracker | 2 | 2.04 | 239,186 | 475/1.02, 488/1.02 |
| S212 | repeated empty cell | unknown | 1 | 1.04 | 35,601 | 1951/1.04 |
| S213 | empty cell | code | 7 | 262.20 | 1,140,242 | 1100/11.02, 1365/1.03, 1393/11.02, 1629/26.03, 2138/51.01, 2332/61.05, 2408/101.03 |
| S213 | empty cell | test | 12 | 524.46 | 1,751,190 | 491/31.02, 1026/26.17, 1150/16.02, 1220/16.02, 1304/16.02, 1532/13.02, 1864/1.02, 1964/11.02, 2526/61.03, 2646/121.02, 2677/121.03, 2727/91.07 |
| S213 | repeated empty cell | code | 15 | 415.35 | 3,006,892 | 1380/11.03, 1399/19.03, 1405/17.02, 1419/14.03, 1425/21.01, 1431/21.02, 1444/21.02, 1455/21.04, 1635/21.01, 1662/26.02, 1674/19.02, 1686/11.02, 2150/41.02, 2161/51.03, 2420/101.03 |
| S213 | repeated empty cell | test | 9 | 131.39 | 1,731,652 | 1036/16.21, 1047/16.02, 1167/11.03, 1175/13.02, 1237/21.01, 1314/16.02, 1326/11.02, 1552/26.02, 1874/1.02 |
| S214 | empty cell | code | 7 | 149.15 | 1,220,943 | 1062/1.02, 1488/7.03, 1549/5.02, 1583/13.01, 2386/31.03, 2845/31.02, 3256/61.02 |
| S214 | empty cell | git | 1 | 1.21 | 102,485 | 393/1.21 |
| S214 | empty cell | test | 15 | 454.33 | 2,403,255 | 425/1.01, 1225/4.02, 1275/8.03, 1292/13.02, 1340/16.02, 1346/15.03, 1396/5.02, 1428/11.02, 1820/15.02, 2020/121.02, 2069/91.02, 2758/61.03, 2805/31.03, 2869/31.02, 3187/31.03 |
| S214 | empty cell | unknown | 1 | 11.02 | 201,295 | 1168/11.02 |
| S214 | repeated empty cell | code | 20 | 217.51 | 4,460,138 | 1068/3.03, 1079/5.29, 1085/11.02, 1091/11.02, 1097/11.03, 1501/13.01, 1507/14.02, 1518/16.32, 1555/8.02, 1561/8.52, 1577/7.03, 1589/15.03, 1595/8.02, 1601/5.05, 1607/11.02, 1613/11.02, 1626/11.01, 1637/11.02, 1643/18.02, 1649/19.03 |
| S214 | repeated empty cell | code | 12 | 272.25 | 2,237,866 | 1674/6.03, 1680/14.02, 1700/17.02, 1706/17.02, 1731/16.02, 1737/21.03, 1743/21.02, 1749/26.02, 2401/31.02, 2422/31.02, 2443/11.02, 3268/61.01 |
| S214 | repeated empty cell | git | 3 | 3.16 | 309,552 | 402/1.01, 412/1.02, 421/1.13 |
| S214 | repeated empty cell | test | 9 | 275.33 | 1,680,081 | 1286/7.03, 1298/13.06, 1352/15.02, 1358/14.09, 1409/5.03, 1422/8.02, 2882/61.03, 2905/121.03, 3197/31.02 |
| S214 | repeated empty cell | unknown | 4 | 8.32 | 812,913 | 1181/1.25, 1195/1.02, 1208/3.03, 1219/3.02 |
| S225 | empty cell | build | 1 | 1.02 | 131,589 | 1263/1.02 |
| S225 | empty cell | file | 1 | 11.02 | 227,176 | 3204/11.02 |
| S225 | empty cell | git | 1 | 1.04 | 51,348 | 177/1.04 |
| S225 | empty cell | server | 1 | 1.02 | 114,075 | 888/1.02 |
| S225 | empty cell | test | 1 | 11.02 | 113,590 | 876/11.02 |
| S225 | empty cell | unknown | 2 | 2.04 | 373,064 | 1335/1.01, 3487/1.02 |
| S225 | repeated empty cell | server | 2 | 2.29 | 232,907 | 942/1.27, 995/1.01 |
| S225 | repeated empty cell | test | 4 | 4.30 | 462,358 | 892/1.03, 914/1.24, 962/1.02, 988/1.01 |
| S225 | repeated empty cell | unknown | 1 | 1.03 | 139,675 | 1419/1.03 |
| S231 | repeated empty cell | git | 1 | 0.00 | 41,433 | 71/0.00 |
| S238 | empty cell | build | 2 | 2.04 | 225,269 | 558/1.02, 1088/1.02 |
| S238 | empty cell | code | 1 | 61.02 | 71,062 | 8271/61.02 |
| S238 | empty cell | test | 1 | 1.02 | 157,650 | 1377/1.02 |
| S238 | empty cell | tracker | 1 | 0.39 | 184,223 | 9842/0.39 |
| S238 | empty cell | unknown | 2 | 12.05 | 304,670 | 2195/1.03, 5437/11.03 |
| S238 | repeated empty cell | build | 1 | 1.03 | 92,431 | 577/1.03 |
| S238 | repeated empty cell | tracker | 1 | 11.03 | 184,892 | 9859/11.03 |
| S238 | repeated empty cell | unknown | 1 | 1.03 | 240,779 | 2218/1.03 |
| S238 | unchanged * | file | 1 | 0.36 | 133,476 | 6458/0.36 |
| S240 | empty cell | code | 1 | 1.03 | 37,493 | 1766/1.03 |
| S240 | repeated empty cell | code | 1 | 1.01 | 38,412 | 1783/1.01 |
| S241 | empty cell | test | 1 | 1.01 | 145,256 | 1970/1.01 |
| S241 | repeated empty cell | build | 2 | 0.00 | 114,333 | 211/0.00, 219/0.00 |
| S253 | empty cell | unknown | 1 | 1.02 | 78,169 | 135/1.02 |
| S253 | repeated empty cell | unknown | 3 | 33.06 | 234,984 | 141/11.02, 147/11.01, 155/11.03 |
| S255 | empty cell | build | 5 | 4.19 | 671,409 | 958/1.02, 1696/1.01, 3360/0.12, 6251/1.02, 12501/1.02 |
| S255 | empty cell | file | 1 | 1.02 | 179,279 | 12323/1.02 |
| S255 | empty cell | git | 1 | 0.52 | 145,760 | 3853/0.52 |
| S255 | empty cell | server | 3 | 2.56 | 430,364 | 4596/0.52, 6905/1.02, 12076/1.02 |
| S255 | empty cell | test | 17 | 15.07 | 2,044,711 | 854/1.03, 2656/1.02, 2797/0.53, 3401/1.02, 3849/1.03, 4374/0.11, 4384/0.12, 6399/1.03, 7116/1.03, 7594/1.02, 7640/1.03, 9271/1.02, 9802/1.02, 10764/1.01, 12237/1.02, 12422/1.03, 13565/1.02 |
| S255 | empty cell | tracker | 1 | 1.03 | 72,638 | 10352/1.03 |
| S255 | empty cell | unknown | 15 | 11.92 | 1,999,816 | 2510/0.12, 2685/0.51, 2739/1.02, 3110/0.52, 3350/0.53, 3916/1.03, 5223/1.02, 5386/1.02, 5465/1.02, 5498/1.02, 5544/1.01, 8769/1.02, 9847/1.02, 10128/1.02, 13351/0.04 |
| S255 | poll / probe * | server | 4 | 13.67 | 542,850 | 9783/3.61, 11520/3.21, 12204/3.41, 12548/3.44 |
| S255 | repeated empty cell | build | 6 | 6.15 | 616,165 | 973/1.02, 988/1.02, 1018/1.01, 1036/1.05, 6280/1.03, 6305/1.02 |
| S255 | repeated empty cell | test | 1 | 1.04 | 127,234 | 7652/1.04 |
| S255 | repeated empty cell | unknown | 11 | 3.46 | 746,332 | 2754/0.58, 2770/1.02, 2786/1.02, 2805/0.22, 2825/0.32, 3381/0.12, 13388/0.04, 13444/0.05, 13497/0.03, 13524/0.03, 13559/0.04 |
| S256 | empty cell | build | 3 | 3.05 | 428,084 | 1373/1.02, 2259/1.01, 2746/1.01 |
| S256 | empty cell | git | 4 | 28.07 | 458,420 | 808/1.01, 3231/11.02, 3951/13.02, 4040/3.01 |
| S256 | empty cell | process | 2 | 14.03 | 137,538 | 336/1.02, 3000/13.01 |
| S256 | empty cell | test | 5 | 5.14 | 792,310 | 125/1.03, 1707/1.02, 2050/1.02, 2063/1.06, 3834/1.02 |
| S256 | empty cell | tracker | 1 | 1.02 | 51,102 | 2877/1.02 |
| S256 | empty cell | unknown | 4 | 11.09 | 578,385 | 1012/1.02, 1050/1.03, 2549/1.02, 3125/8.02 |
| S256 | process / native | process | 2 | 157.30 | 116,698 | 3050/140.59, 3078/16.71 |
| S256 | repeated empty cell | build | 7 | 197.15 | 1,069,007 | 2277/1.02, 2296/1.02, 2341/61.02, 2355/121.02, 2788/1.01, 2852/1.03, 2954/11.03 |
| S256 | repeated empty cell | git | 4 | 60.10 | 408,783 | 3246/5.02, 3273/19.04, 3970/17.02, 4062/19.02 |
| S256 | repeated empty cell | process | 5 | 65.11 | 374,751 | 354/1.02, 378/1.02, 396/1.03, 3026/26.02, 3041/36.02 |
| S256 | repeated empty cell | test | 4 | 4.10 | 705,937 | 144/1.01, 2069/1.02, 2087/1.03, 2097/1.03 |
| S256 | repeated empty cell | tracker | 1 | 3.02 | 51,259 | 2889/3.02 |
| S256 | repeated empty cell | unknown | 11 | 18.94 | 1,257,714 | 1063/1.02, 1098/1.02, 1120/1.03, 1148/1.02, 1152/1.02, 1173/1.03, 1198/1.07, 3140/8.66, 3157/1.02, 3177/1.02, 3190/1.02 |
| S257 | repeated empty cell | test | 2 | 0.00 | 70,685 | 54/0.00, 62/0.00 |
| S258 | repeated empty cell | test | 2 | 0.00 | 70,685 | 54/0.00, 62/0.00 |
| S262 | repeated empty cell | process | 4 | 0.00 | 179,693 | 124/0.00, 130/0.00, 139/0.00, 145/0.00 |
| S262 | repeated empty cell | test | 2 | 0.00 | 70,685 | 54/0.00, 62/0.00 |
| S263 | repeated empty cell | build | 1 | 0.00 | 97,897 | 509/0.00 |
| S263 | repeated empty cell | git | 1 | 0.00 | 78,782 | 293/0.00 |
| S263 | repeated empty cell | process | 4 | 0.00 | 179,693 | 124/0.00, 130/0.00, 139/0.00, 145/0.00 |
| S263 | repeated empty cell | test | 3 | 0.00 | 178,552 | 54/0.00, 62/0.00, 634/0.00 |
| S263 | repeated empty cell | unknown | 9 | 0.00 | 714,452 | 368/0.00, 382/0.00, 388/0.00, 402/0.00, 411/0.00, 422/0.00, 424/0.00, 433/0.00, 444/0.00 |
| S264 | empty cell | test | 1 | 11.02 | 47,890 | 978/11.02 |
| S264 | repeated empty cell | build | 6 | 0.00 | 353,724 | 364/0.00, 370/0.00, 376/0.00, 388/0.00, 396/0.00, 647/0.00 |
| S264 | repeated empty cell | test | 5 | 38.08 | 258,363 | 324/0.00, 984/11.01, 990/11.03, 998/11.02, 1009/5.02 |
| S265 | empty cell | code | 1 | 1.02 | 29,036 | 969/1.02 |
| S265 | empty cell | tracker | 1 | 1.04 | 26,046 | 935/1.04 |
| S265 | poll / startup-ui | test | 14 | 98.03 | 1,593,891 | 1588/10.46, 1595/9.96, 1604/5.10, 1627/14.43, 1655/15.39, 1668/4.16, 1680/3.19, 1717/9.21, 1731/7.12, 1779/2.26, 1786/7.38, 1837/2.98, 1844/3.33, 1858/3.05 |
| S265 | repeated empty cell | build | 6 | 0.00 | 353,724 | 364/0.00, 370/0.00, 376/0.00, 388/0.00, 396/0.00, 647/0.00 |
| S265 | repeated empty cell | code | 1 | 1.02 | 30,792 | 989/1.02 |
| S265 | repeated empty cell | test | 1 | 0.00 | 63,978 | 324/0.00 |
| S265 | repeated empty cell | tracker | 4 | 7.09 | 118,557 | 944/1.03, 965/1.01, 985/1.03, 1007/4.02 |
| S266 | empty cell | build | 2 | 2.06 | 219,501 | 1125/1.02, 2241/1.04 |
| S266 | empty cell | code | 1 | 1.02 | 157,349 | 3629/1.02 |
| S266 | empty cell | server | 1 | 1.03 | 200,637 | 4374/1.03 |
| S266 | empty cell | test | 5 | 5.11 | 508,964 | 2329/1.02, 2415/1.02, 2762/1.03, 2985/1.03, 4402/1.01 |
| S266 | empty cell | unknown | 4 | 4.08 | 618,503 | 2702/1.02, 3510/1.01, 3820/1.03, 4604/1.02 |
| S266 | repeated empty cell | build | 4 | 1.02 | 291,131 | 101/0.00, 116/0.00, 129/0.00, 2254/1.02 |
| S266 | repeated empty cell | test | 1 | 0.00 | 239,860 | 177/0.00 |
| S267 | empty cell | build | 1 | 1.01 | 208,632 | 1615/1.01 |
| S267 | empty cell | code | 1 | 1.02 | 119,819 | 758/1.02 |
| S267 | empty cell | tracker | 4 | 3.24 | 601,858 | 954/1.08, 1445/1.02, 1876/1.02, 2162/0.13 |
| S267 | empty cell | unknown | 1 | 1.02 | 223,561 | 1867/1.02 |
| S267 | repeated empty cell | build | 3 | 0.00 | 239,860 | 101/0.00, 116/0.00, 129/0.00 |
| S267 | repeated empty cell | test | 1 | 0.00 | 239,860 | 177/0.00 |
| S267 | repeated empty cell | tracker | 1 | 0.13 | 53,867 | 2252/0.13 |
| S268 | empty cell | build | 1 | 1.02 | 109,331 | 2584/1.02 |
| S268 | empty cell | test | 3 | 3.27 | 465,497 | 946/1.02, 1001/1.24, 3464/1.02 |
| S268 | empty cell | unknown | 4 | 9.09 | 511,575 | 2183/1.04, 2632/1.01, 3382/1.01, 3681/6.03 |
| S268 | repeated empty cell | build | 3 | 0.00 | 239,860 | 101/0.00, 116/0.00, 129/0.00 |
| S268 | repeated empty cell | test | 2 | 6.03 | 395,272 | 177/0.00, 3471/6.03 |
| S268 | repeated empty cell | unknown | 1 | 6.02 | 150,678 | 3389/6.02 |
| S269 | empty stdin | git | 1 | 14.71 | 70,566 | 347/14.71 |
| S269 | empty stdin | unknown | 1 | 8.77 | 70,304 | 331/8.77 |
| S272 | empty cell | code | 1 | 1.03 | 114,292 | 498/1.03 |
| S279 | empty cell | code | 1 | 1.02 | 45,443 | 59/1.02 |
| S279 | repeated empty cell | code | 1 | 1.03 | 47,106 | 68/1.03 |
| S281 | empty cell | unknown | 1 | 1.01 | 78,677 | 195/1.01 |
| S281 | repeated empty cell | unknown | 1 | 2.02 | 79,020 | 206/2.02 |
| S282 | empty cell | build | 1 | 1.06 | 75,980 | 167/1.06 |
| S282 | empty cell | code | 2 | 2.04 | 152,092 | 150/1.01, 191/1.02 |
| S282 | repeated empty cell | build | 1 | 1.02 | 76,100 | 173/1.02 |
| S283 | empty cell | process | 1 | 1.02 | 96,240 | 469/1.02 |
| S291 | empty cell | build | 1 | 1.08 | 87,305 | 202/1.08 |
| S291 | repeated empty cell | build | 5 | 5.09 | 455,681 | 218/1.02, 235/1.01, 258/1.02, 274/1.02, 294/1.02 |
| S292 | empty cell | code | 1 | 1.02 | 146,361 | 482/1.02 |
| S294 | empty cell | build | 1 | 1.02 | 87,454 | 203/1.02 |
| S295 | empty cell | test | 1 | 1.03 | 52,909 | 110/1.03 |
| S296 | empty cell | build | 3 | 3.07 | 167,970 | 87/1.02, 128/1.02, 166/1.02 |
| S296 | repeated empty cell | build | 1 | 1.02 | 52,744 | 103/1.02 |
| S304 | empty cell | process | 1 | 1.02 | 52,261 | 135/1.02 |
| S306 | empty cell | build | 1 | 1.01 | 43,709 | 74/1.01 |
| S307 | poll / startup-ui | test | 6 | 17.68 | 334,591 | 114/3.22, 139/2.30, 146/1.17, 164/1.42, 189/3.13, 210/6.45 |
| S312 | empty cell | build | 2 | 2.03 | 176,131 | 195/1.02, 221/1.01 |
| S312 | empty cell | code | 1 | 1.02 | 89,844 | 239/1.02 |
| S312 | repeated empty cell | build | 2 | 2.05 | 179,716 | 233/1.02, 245/1.02 |
| S313 | empty cell | build | 1 | 1.02 | 101,021 | 441/1.02 |
| S313 | empty cell | code | 1 | 11.02 | 94,990 | 324/11.02 |
| S313 | empty cell | process | 1 | 1.02 | 96,430 | 368/1.02 |
| S313 | empty cell | test | 2 | 2.04 | 210,816 | 494/1.01, 541/1.03 |
| S313 | repeated empty cell | build | 1 | 1.02 | 101,927 | 459/1.02 |
| S313 | repeated empty cell | code | 4 | 4.09 | 384,429 | 341/1.02, 351/1.02, 364/1.02, 374/1.03 |
| S315 | empty cell | git | 1 | 1.17 | 107,810 | 556/1.17 |
| S315 | empty cell | process | 1 | 0.04 | 85,026 | 271/0.04 |
| S315 | empty cell | server | 1 | 0.02 | 80,989 | 199/0.02 |
| S315 | empty cell | test | 4 | 3.13 | 380,316 | 319/0.02, 352/1.01, 437/1.03, 477/1.07 |
| S315 | repeated empty cell | process | 1 | 0.04 | 85,355 | 284/0.04 |
| S315 | repeated empty cell | server | 1 | 0.02 | 81,192 | 210/0.02 |
| S316 | empty cell | test | 3 | 3.25 | 255,521 | 89/1.04, 133/1.07, 633/1.15 |
| S316 | repeated empty cell | test | 1 | 11.02 | 161,095 | 639/11.02 |
| S317 | empty cell | code | 3 | 3.06 | 525,336 | 430/1.02, 484/1.03, 891/1.02 |
| S317 | empty cell | server | 1 | 1.02 | 173,563 | 595/1.02 |
| S317 | empty cell | test | 2 | 12.08 | 313,520 | 229/11.06, 942/1.02 |
| S317 | repeated empty cell | code | 11 | 21.27 | 2,140,892 | 511/1.03, 526/1.01, 552/1.02, 591/1.05, 897/1.03, 905/1.02, 917/1.02, 936/1.02, 954/1.02, 970/1.03, 994/11.02 |
| S317 | repeated empty cell | server | 4 | 4.09 | 728,033 | 627/1.03, 651/1.02, 698/1.02, 727/1.02 |
| S317 | repeated empty cell | test | 4 | 24.08 | 734,200 | 254/1.03, 948/11.01, 974/1.02, 1000/11.02 |
| S318 | empty cell | code | 1 | 1.09 | 70,737 | 178/1.09 |
| S318 | empty cell | test | 1 | 1.03 | 104,246 | 501/1.03 |
| S318 | empty stdin | unknown | 1 | 26.26 | 108,698 | 589/26.26 |
| S321 | empty cell | code | 1 | 1.02 | 129,030 | 386/1.02 |
| S321 | empty stdin | unknown | 1 | 5.02 | 191,650 | 846/5.02 |
| S322 | empty cell | test | 1 | 1.02 | 51,855 | 105/1.02 |
| S323 | empty cell | unknown | 3 | 3.05 | 275,833 | 279/1.02, 385/1.02, 478/1.01 |
| S323 | repeated empty cell | unknown | 3 | 14.06 | 277,783 | 285/8.02, 411/1.01, 501/5.03 |
| S327 | empty cell | build | 1 | 48.12 | 177,086 | 1865/48.12 |
| S333 | agent signal | agent | 5 | 495.99 | 1,093,154 | 2253/73.21, 2269/123.80, 2279/57.13, 2289/13.00, 2299/228.85 |
| S340 | agent signal | agent | 20 | 444.08 | 4,927,039 | 27966/9.09, 28053/9.75, 28451/16.56, 28717/53.00, 28751/19.63, 28830/20.36, 28843/21.92, 28852/5.61, 29876/6.31, 30250/11.71, 30295/22.34, 30520/48.27, 30601/21.96, 31958/44.80, 32036/16.60, 32060/11.30, 32129/13.28, 32139/17.28, 32790/48.97, 33199/25.34 |
| S340 | agent timeout | agent | 7 | 339.00 | 1,675,012 | 27954/12.67, 28534/11.86, 28787/62.26, 28801/61.92, 29525/66.38, 32114/61.96, 33216/61.95 |
| S340 | empty cell | build | 2 | 302.18 | 309,822 | 5690/121.15, 34897/181.02 |
| S340 | empty cell | code | 1 | 181.03 | 203,441 | 18173/181.03 |
| S340 | empty cell | server | 1 | 151.10 | 185,514 | 8184/151.10 |
| S340 | empty cell | test | 8 | 783.99 | 1,491,310 | 5869/121.12, 13155/49.80, 14286/7.95, 16962/241.03, 18348/241.02, 28281/1.03, 29075/1.02, 34544/121.02 |
| S340 | empty cell | tracker | 1 | 1.01 | 265,363 | 33449/1.01 |
| S340 | empty cell | unknown | 3 | 543.13 | 387,993 | 11349/181.06, 12855/181.05, 20445/181.02 |
| S340 | poll / startup-ui | test | 5 | 47.65 | 708,000 | 15711/5.59, 15893/26.62, 18233/2.60, 21876/3.68, 27052/9.15 |
| S340 | process / native | build | 20 | 1908.53 | 3,311,360 | 4875/6.21, 5125/8.20, 5357/59.09, 5495/110.28, 5568/74.84, 5753/300.01, 5892/265.01, 6401/15.58, 7145/2.26, 7502/36.03, 8190/28.53, 9174/215.49, 10052/20.27, 10176/9.28, 10701/315.78, 11042/1.43, 11227/145.93, 11395/215.05, 11653/50.39, 11879/28.87 |
| S340 | process / native | build | 20 | 2636.05 | 2,443,594 | 12998/293.68, 13067/66.50, 13769/10.48, 13910/24.38, 15392/307.12, 15503/42.42, 15732/129.32, 15837/9.37, 16274/144.54, 17255/672.08, 17527/68.15, 20556/2.59, 21099/69.58, 21749/345.88, 23195/73.87, 24316/68.69, 25447/81.62, 26191/132.59, 26554/3.42, 27330/89.75 |
| S343 | agent signal | agent | 8 | 139.12 | 652,105 | 5938/12.17, 6085/43.08, 6095/7.14, 6104/10.87, 6148/17.20, 6157/27.43, 6167/18.99, 6176/2.25 |
| S343 | empty cell | code | 1 | 31.02 | 67,024 | 8762/31.02 |
| S343 | empty cell | file | 1 | 11.02 | 179,226 | 7477/11.02 |
| S343 | empty cell | test | 2 | 11.45 | 310,996 | 8375/11.02, 8929/0.43 |
| S343 | empty cell | unknown | 3 | 163.91 | 289,356 | 2152/3.44, 2656/39.44, 4335/121.03 |
| S343 | process / native | process | 2 | 9.51 | 278,532 | 8523/6.74, 8561/2.78 |
| S343 | repeated empty cell | code | 2 | 82.04 | 135,897 | 8786/61.02, 8815/21.02 |
| S343 | repeated empty cell | file | 2 | 6.05 | 360,844 | 7494/1.02, 7509/5.02 |
| S343 | repeated empty cell | test | 2 | 2.03 | 476,221 | 8392/1.02, 8415/1.01 |
| S343 | unchanged * | test | 1 | 0.28 | 230,638 | 8246/0.28 |
| S349 | empty cell | code | 1 | 301.03 | 151,716 | 11325/301.03 |
| S349 | process / native | process | 11 | 483.75 | 1,141,078 | 15887/32.15, 15900/1.31, 16265/54.72, 16436/56.27, 16442/56.57, 16450/56.27, 16458/56.36, 16472/56.33, 16480/56.39, 16486/56.24, 16506/1.15 |
| S351 | agent signal | agent | 1 | 66.67 | 108,004 | 11743/66.67 |
| S351 | empty cell | test | 1 | 181.04 | 128,512 | 10136/181.04 |
| S351 | empty cell | unknown | 1 | 181.01 | 217,840 | 10848/181.01 |
| S352 | agent signal | agent | 3 | 419.48 | 315,974 | 6205/74.57, 6215/266.28, 11852/78.63 |
| S352 | agent timeout | agent | 1 | 901.81 | 133,544 | 11805/901.81 |
| S352 | empty cell | unknown | 1 | 181.02 | 107,761 | 11445/181.02 |
| S353 | empty cell | code | 2 | 212.11 | 255,188 | 915/91.07, 1075/121.04 |
| S355 | repeated empty cell | unknown | 2 | 0.00 | 208,119 | 24/0.00, 280/0.00 |
| S356 | repeated empty cell | unknown | 2 | 0.00 | 208,119 | 24/0.00, 280/0.00 |
| S357 | agent signal | agent | 1 | 7.89 | 278,975 | 1400/7.89 |
| S357 | empty cell | code | 2 | 2.09 | 564,316 | 1239/1.03, 1620/1.06 |
| S358 | empty cell | test | 2 | 22.04 | 511,892 | 1222/11.02, 1379/11.02 |
| S358 | repeated empty cell | test | 1 | 11.02 | 263,652 | 1390/11.02 |
| S359 | empty cell | test | 1 | 1.02 | 282,838 | 1472/1.02 |
| S359 | empty cell | unknown | 1 | 1.02 | 65,184 | 3048/1.02 |
| S359 | repeated empty cell | test | 1 | 11.01 | 283,023 | 1483/11.01 |
| S359 | repeated empty cell | unknown | 3 | 183.14 | 196,269 | 3062/61.06, 3200/61.03, 3344/61.04 |
| S360 | empty cell | code | 1 | 11.02 | 174,129 | 2858/11.02 |
| S360 | repeated empty cell | code | 3 | 33.04 | 523,058 | 2864/11.01, 2872/11.02, 2878/11.01 |
| S360 | repeated empty cell | unknown | 3 | 0.00 | 208,119 | 24/0.00, 280/0.00, 1124/0.00 |
| S361 | empty cell | code | 1 | 1.02 | 184,313 | 2714/1.02 |
| S361 | repeated empty cell | code | 2 | 12.04 | 371,512 | 2727/1.03, 2740/11.02 |
| S361 | repeated empty cell | unknown | 3 | 0.00 | 208,119 | 24/0.00, 280/0.00, 1124/0.00 |
| S365 | empty cell | test | 3 | 3.06 | 218,790 | 757/1.02, 846/1.02, 1316/1.01 |
| S365 | empty cell | unknown | 2 | 12.05 | 63,414 | 138/11.02, 3773/1.02 |
| S365 | empty stdin | code | 1 | 5.04 | 62,639 | 4249/5.04 |
| S365 | mixed / native | process | 1 | 3.36 | 46,031 | 438/3.36 |
| S365 | repeated empty cell | test | 1 | 1.03 | 61,815 | 767/1.03 |
| S365 | repeated empty cell | unknown | 2 | 2.04 | 75,790 | 3795/1.02, 3807/1.02 |
| S365 | unchanged * | process | 2 | 0.31 | 327,212 | 2327/0.15, 2365/0.16 |
| S368 | repeated empty cell | test | 4 | 0.00 | 181,734 | 279/0.00, 283/0.00, 316/0.00, 503/0.00 |
| S368 | repeated empty cell | unknown | 1 | 0.00 | 21,838 | 58/0.00 |
| S369 | repeated empty cell | test | 4 | 0.00 | 181,734 | 279/0.00, 283/0.00, 316/0.00, 503/0.00 |
| S369 | repeated empty cell | unknown | 1 | 0.00 | 21,838 | 58/0.00 |
| S370 | repeated empty cell | test | 4 | 0.00 | 181,734 | 279/0.00, 283/0.00, 316/0.00, 503/0.00 |
| S370 | repeated empty cell | unknown | 1 | 0.00 | 21,838 | 58/0.00 |
| S375 | repeated empty cell | test | 4 | 0.00 | 181,734 | 279/0.00, 283/0.00, 316/0.00, 503/0.00 |
| S375 | repeated empty cell | unknown | 1 | 0.00 | 21,838 | 58/0.00 |
| S379 | repeated empty cell | unknown | 3 | 0.00 | 232,600 | 63/0.00, 74/0.00, 81/0.00 |
| S380 | repeated empty cell | unknown | 3 | 0.00 | 232,600 | 63/0.00, 74/0.00, 81/0.00 |
| S381 | empty stdin | code | 1 | 0.00 | 56,040 | 285/0.00 |
| S381 | repeated empty cell | unknown | 3 | 0.00 | 232,600 | 63/0.00, 74/0.00, 81/0.00 |
| S384 | agent signal | agent | 2 | 42.70 | 211,337 | 1236/6.58, 1253/36.11 |
| S384 | empty cell | build | 1 | 8.17 | 70,223 | 650/8.17 |
| S384 | empty cell | tracker | 1 | 1.03 | 43,346 | 193/1.03 |
| S384 | repeated empty cell | build | 2 | 70.30 | 142,366 | 672/27.37, 690/42.93 |
| S384 | repeated empty cell | tracker | 1 | 11.03 | 44,052 | 216/11.03 |
| S387 | repeated empty cell | tracker | 2 | 0.00 | 73,838 | 95/0.00, 102/0.00 |
| S388 | empty stdin | unknown | 3 | 15.08 | 163,308 | 77/5.03, 84/5.02, 204/5.04 |
| S389 | empty stdin | git | 1 | 7.04 | 92,355 | 284/7.04 |
| S389 | empty stdin | test | 3 | 31.53 | 252,005 | 120/8.87, 155/10.79, 295/11.87 |
| S389 | empty stdin | unknown | 1 | 5.03 | 93,385 | 304/5.03 |
| S390 | empty stdin | test | 1 | 9.56 | 76,861 | 137/9.56 |

</details>
