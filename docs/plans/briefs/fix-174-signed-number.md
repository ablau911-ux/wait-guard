# Fix #174: a signed number is read wrong (2026-12-20)

You are GPT 6.1 SOL at high effort, in a git worktree of adam/wait-guard (branch claude/review-all-bugs). Same rules as docs/plans/briefs/review-all-bugs-2026-12-20.md, section "Rules" (read it).

Bug (you reported it): src/readers/NumberReader.mjs:55: `await sleep(+2000)` is denied while `await sleep(2000)` passes. A unary plus must read as the same number; a unary minus or anything not a plain number keeps today's behaviour unless a test shows it is wrong too.

Do: add failing tests to review-regressions.test.mjs first (signed short pause passes like the unsigned one; a signed LONG pause, e.g. sleep(+60000), is still blocked like the unsigned one), run them and see them fail on their assertion, then the smallest fix in NumberReader, then run: node stations.test.mjs ; node wait-guard.test.mjs ; node poll-edge-cases.test.mjs ; node --test review-regressions.test.mjs.

Report: test names, counts before and after, files changed, what you could not verify. No commits.
