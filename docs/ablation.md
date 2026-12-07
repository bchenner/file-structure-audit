# Doc ablation protocol

Question: does this doc change what an agent builds? Answer it with blinded runs, not opinion.

## Before any run (pre-register)
1. **Task.** One small real task the doc should matter for. Pilot it once without the doc: if no-doc already scores near the top, pick a harder task (judgement calls the code doesn't show).
2. **Checklist.** 8–12 pass/fail items, each scored from the code: regexes, your checks, behaviour probes. Don't double-count one defect under two items.
3. **Bar.** For example: keep the doc only if its mean beats no-doc by ≥2 items over ≥3 runs, with no probe regressions. Write it down before running.
4. **Strip overlaps.** Docs that say the same thing must be stripped together (`--strip`), or the arm without the doc reads its twin.
5. **Same hooks in every arm.** If the repo's lint hook would run in real sessions, run it in every arm. Otherwise you measure docs against a repo that doesn't exist.

## Run
```sh
node bin/ablate-prep.mjs --doc docs/ui-card.md --strip docs/design-system.md \
  --task task.txt --summary "Filters use FilterMenu; lists sort by headers; one primary button." --runs 3
```
- Three arms × N runs, each a detached worktree with a neutral `Start` commit and a random label. The key goes to `.sealed/key.json`.
- Run each `<label>.prompt.md` in a **fresh** agent whose working directory is that worktree only. No meta words in the task ("test", "ablation", "experiment").
- Keep each run's transcript. The record of what an agent opened is the transcript, not what it says it opened.

## Score
```sh
node bin/ablate-prep.mjs --bundle <out>   # redacted diffs, one per label
```
- Automated items first: your checks, probes, regexes.
- Then a judge from another model family, given only the shuffled bundles and the checklist.
- Open the key last. Report per item and per arm: means, spread, tokens.
- Have a fresh reviewer read the write-up before you act on it.

## Decide
- Below the bar → shorten or delete (the human's call), and turn each failure the doc *did* prevent into a check.
- Above the bar → keep, then try the one-line summary in front of it next round.
- At the ceiling or n=1 → no verdict. Say so.

`node bin/ablate-prep.mjs --cleanup <out>` removes the worktrees.

Budget reality: 15 Opus arms cost ~2.2M tokens in one round; 4 headless runs cost ~$5. Run the arm the decision turns on first.
