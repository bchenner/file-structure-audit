# Level 1 · Tidy

**1–3 hours, no new tooling.** Remove what misleads agents before adding anything. Agents treat the tree as memory: they copy the nearest example and believe the nearest doc.

## Steps
1. **Thin root file.** Cut `CLAUDE.md` / `AGENTS.md` to ≤60 lines: one-line purpose, hard gates, pointers to `worker.md` and the verify skill, and the rule→enforcement table (`templates/CLAUDE.md`). Move task-specific judgement into on-demand skills or feature maps.
2. **One root source.** Keep one file; make the others a one-line pointer. Two root files drift; one repo's root contradicted current practice in 9 places.
3. **Code wins contradictions.** Where a doc and the code disagree, fix the doc to match the code, or the code to match a human decision. A stale one-line summary is enough to make agents rebuild something the human rejected.
4. **Delete rivals.** One standard per topic. Delete or move out of the repo old audits, superseded standards and orphaned drafts. Leave no doc an agent could open and get the opposite rule from.
5. **Delete lookalikes.** Legacy components, `-v2`/`-old` copies, backup files, stale skills and scripts that show deleted patterns. Migrate callers, then delete in the same change.
6. **Delete workaround comments.** Fix the cause, or put the exception on the line with a reason and an expiry.
7. **Retired terms.** List renamed or removed concepts in `retired.json` (`templates/checks/retired.json`); scan for them. One repo found 626 stale rules in 104 files, 507 from two retired tools.
8. **Worker and reviewer briefs.** Add `docs/agents/worker.md` and `reviewer.md` (templates). Every spawned agent's first line points at `worker.md`.
9. **Decision log.** One dated line per decision; mark the human's as locked. Short decision records were the one kind of prose seen to steer agents every time (6/6).

## Careful
- Check dead memory pointers before deleting them: in one repo 30 of 31 pointed at the only copy of a rule. Restore, don't drop.
- Deleting docs is the human's call. Propose the list; delete on their yes.

## Finish condition
`file-structure-audit` passes P1–P5, A1–A3 and W1; the human approved every deletion.
