# Fix #176: a node test tool with a watchdog timer is blocked as LongPause "combined pauses reach the limit" (2026-12-20)

You are GPT 6.1 SOL at high effort in a git worktree of adam/wait-guard at main c8738fe (branch claude/fix-176-watchdog-run). Read README.md, docs/, src/, tests first. Rules: no Serena, no network, no commits, no branch changes, no deleting or renaming, edit files directly; never loosen or delete an existing test; tunables live in src/config.json; plain code, one type owns one rule; nothing you run waits 30 s or more; no secrets.

## What happened (live guard r22, 2026-12-20 20:33-20:36 IST)
1. An agent ran, through a shell tool:  node C:/Users/Adam/AppData/Local/Temp/claude/s/697241634230/scratchpad/ref-look/cdp-run4w.cjs run-combo.steps.json <log file>
   The script is a page checker that drives Chrome and ends by itself; it holds a 110 s watchdog timer (a time LIMIT that kills a hung run, not a pause). One run hung 300 s. After that every later shell call of that agent was refused.
2. The coordinator ran the same command once through the Claude Code REPL tool ($ shell inside a script) and was refused with: [station: LongPause] combined pauses reach the limit. Earlier in the same user turn the coordinator had used three real short sleeps inside REPL scripts (5 s, 8 s, 12 s: 25 s together).
The two files are readable at that path (cdp-run4w.cjs, run-combo.steps.json). Read them; copy what you need into a test fixture inside the worktree (never edit the originals).

## Purpose of the guard
A wall against wasted idle waiting, not a security tool. A wrong block of real work is worse than a missed exotic wait. "Do not add unnecessary stuff."

## Do
1. Reproduce with the real hook entry (wait-guard.mjs, synthetic events, --explain if it exists): which stage decides, and what pause length does it compute for this command? Two suspects: (a) the watchdog timer in the script FILE is read as a pause and added to the pause sum; (b) the pause sum of earlier short sleeps (25 s) plus anything small in this call crosses the limit, so an unrelated work command is refused. Find the true cause; do not assume.
2. Failing tests first in review-regressions.test.mjs (see them fail on their assertion): the exact shape that was wrongly refused must pass; a real long pause (sleep 45; a file whose top level really sleeps 60 s) must still be blocked; a sum of real pauses over the limit must still be blocked.
3. Smallest fix in the type that owns the rule. If the honest answer is "this is by design and the fix would complicate the guard", change nothing in src, write the known limit into README, and say so.
4. Run: node stations.test.mjs ; node wait-guard.test.mjs ; node poll-edge-cases.test.mjs ; node --test review-regressions.test.mjs.

## Report (final message)
The cause with proof (command, output), test names, counts before and after, files changed, what you could not verify.
