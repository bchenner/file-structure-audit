# Level 4 · Prove & prune

**Ongoing.** Measure what each remaining doc adds, delete what adds nothing, and keep promoting repeat mistakes into checks.

## Steps
1. **Ablate the big docs** with [`docs/ablation.md`](../ablation.md) and `bin/ablate-prep.mjs`: full vs none vs one-line summary, ≥3 fresh runs per arm, keep/shorten/delete bar fixed before any run, blinded judge. Act on the bar, not on taste.
2. **Rejection ledger.** Every human rejection gets one row in `rejections.tsv` (`date · area · quote · class · enforced_by`), committed to the main branch so sibling worktrees inherit it.
3. **Distill on a schedule** (weekly, or after a burst of rejections). Propose, don't edit:
   - promote any class rejected twice with no check (Level 2);
   - contradictions between docs and code;
   - duplicates to merge, stale docs to shorten;
   - retired terms still in the tree.
   The human approves; then apply in its own change.
4. **Correct on every correction.** When the human corrects an agent: fix it, add the rule row. If the row already existed with nothing enforcing it, that's a repeat: encode it now.
5. **Maintain the verify skill.** When a step or map drifts from the app, fix the skill in its own change. Never edit a map to hide a regression.

## Finish condition
Every doc over 300 lines has a keep/shorten/delete call backed by n≥3 runs per arm; the distill pass is scheduled; the rule table has no rule broken twice without a check.
