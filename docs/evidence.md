# Evidence: four repos, one week

In December 2026 we applied Lauren Tan's agent workflow (below) to four real repos that AI coding agents work in every day, audited why their existing guidance failed, built the replacements and measured them. Repos are described generically.

| Repo | What it is |
|---|---|
| **A** | Next.js multi-role dashboard |
| **B** | Node-graph canvas app for AI image/video generation, web + desktop |
| **C** | Remotion explainer-video studio |
| **D** | AI content pipeline: prompt → generate → edit |

## What the audits found

- **Every rejected UI passed every check.** Repo A: 15 UI rejections in one day; all 15 commits passed tests, lint and the docs check. The checks tested CSS token syntax and a 10-word copy budget. A browser-default checkbox with `size-4 accent-accent` passed the token scanner 100%.
- **Every recurring failure already had a written rule.** Repo D's audit, and 15 of C's rejections, hit a rule that was already in a doc.
- **Big docs go unread.** Repo B: the workflow spec and the tools doc were opened in 0 sessions. Repo C: of 1,526 Read calls, 75 touched `docs/` (61% partial) and the three core style docs got 0. Repo A's design-system page was 77 KB and contradicted itself.
- **Read-gates prove reading, not deciding.** Repo B's UX read-gate denied 53 times across 35 sessions and 35 ended in a full read; nothing showed any of those reads changed a decision. Repo C measured it: 4 of 4 denials ended with the byte-identical edit re-run after the read.
- **Hooks miss writes.** Repo C's post-edit lint hook matched `Edit|Write`; agents wrote those files 141 times through Bash, so it fired 0 times. A reminder hook timed out 164 times.
- **Checks rot quietly.** Repo C: 55 check scripts, 1 ran automatically, 8 always exited 0, and a visibility check passed 38/38 items while 11 were visibly broken. Repo D: 4 of 31 gates were dead or vacuous (one reported GREEN at 0/0); one gate existed only as a name.
- **Agents can overwrite locked decisions.** Repo A: an agent edited the design doc in the same commit that broke a locked decision, and every hook passed.
- **No CI meant red for days.** Repo B's lint ran only on agent edits and nothing ran before deploy, so the main branch sat red for about six days before anyone noticed. A cache-bust rule in the root file was missed 9 times, costing 18 follow-up commits.
- **Stale files teach.** Stale skills and scripts that showed deleted patterns got copied (B). A root file contradicted current practice in 9 places, and 27 of 41 memory pointers were dead (D).

## What was built and what it did

- **Repo-specific checks with fix-naming messages and real fixtures.** In B, each rule fails on the rejected commit and passes on the fix (60 test cases). After the merge, pre-push refused a release with 8 real hits, fixed in one command. During B's ablation the gate refused 9 commits across 5 sessions.
- **Lint closed most of the gap.** In A, a widened `no-sort-dropdown` rule plus `request-verbs`, with the edit hook on, fixed the three items that made up the whole doc-vs-no-doc margin. With no doc, both runs drafted the wrong control, got flagged, and rewrote it correctly.
- **Verification found what "QA clean" hid.** C's first verify of an already-delivered "QA clean" video covered 3 scenes in 10.5 minutes and found a prop across a face, edge cuts and 7 kit errors.
- **Fresh reviewers found real defects.** In B, 7 of 10 flagged items were proved. In C, 15 findings, 2 critical, including checks that could crash and still stamp a clean receipt. In D, a review caught a parallel agent's revert that had wiped another agent's edits. A's reviews failed rounds 1–4 before passing.
- **A retired-terms registry made pruning mechanical.** In D, 626 stale rules in 104 files went to 0.

## What the ablations showed

| Finding | Evidence |
|---|---|
| Neighbouring code teaches the common primitives | A (pilot, 1 run per arm, at the ceiling): without the design doc, agents still used the right filter, checkbox and export button by copying neighbours, and wrote 172 lines instead of 268. C: builders copied neighbouring scenes; no one opened the 48–56 KB docs. Limit: on a harder task in A, no-doc picked the wrong filter variant 2 of 2 times (row below). |
| Short decision records steer hard | A: every arm (6/6) found and respected a locked access-control decision, backed by a code guard. |
| Big docs can hurt | D: a 73 KB prompting doc lost to no doc (3 vs 8): invented detail, banned patterns. A 46 KB root file scored the same as a 6.5 KB one. |
| One concrete line beats pages | B: with a trimmed framework, 3/3 runs built a typed number field; without it, 3/3 built a slider. A: a one-line summary matched an 87-line card on 11/11 items (n=1, so not yet a replacement). |
| Don't drop to lint alone | A, lint on: no doc 8.5/11 (2 runs) vs 11/11 with the card (1 run). Two defects (wrong filter variant, a primary button in every row) survived lint in every no-doc run. |
| n=1 lies | B: round 1 (n=1) said a 9-line root beat the full file on 2 of 3 tasks; round 2 (3 replicates) reversed it, 8 vs 5 and 8 vs 6. |
| Easy tasks prove nothing | A's first pilot: the no-doc arm scored 8/8 and 7/8, so the +2 bar couldn't be reached. Ablate on tasks where no-doc scores ≤5/8. |
| Numbers in prose become targets | D: removing a rejected cap from a doc changed nothing; a one-line target in both doc and code moved the behaviour from 0% to 100%. |

## What didn't work

- **Unmerged overhauls.** C's overhaul stayed on its branch, because its all-or-nothing gate would have blocked every video over 7 pre-existing errors. Two days later the same mistakes were recurring on the working branch. Ratchet, and plan the merge path on day one.
- **Read-gates and nag hooks.** These show compliance without changing anything (above).
- **Long prose standards.** 77 KB, contradictory, and anyone shipping a change could overwrite them.
- **Book-derived rule frameworks.** In A, a 1,635-line rules file with reactive regexes for last week's bugs had empty hook arrays and was never wired up.
- **Single-vendor dependency for review.** The cross-vendor reviewer model returned 404 one morning. Briefs said "never self-review" and named no fallback, so work stalled until the human picked a fresh same-vendor reviewer.
- **"Councils" for taste.** Debating agents converge and defer to the most confident voice. Independent drafts plus an evidence-checking judge work better, and taste goes to 2–3 variants the human picks from.

## Ablation harness pitfalls we hit
- On Windows, a `tasks/claude.md` file was loaded as a CLAUDE.md.
- Delegates started in the parent checkout, so doc leaks had to be audited out of transcripts.
- Blinding leaked through doc names in comments; redact names with and without `.md`.
- The arms need a neutral "Start" commit so the judge can't tell them apart from git history.
- `Opened:` lists are self-reported; transcripts are the record.
- Hook feedback isn't in transcripts; re-lint the drafts to see what the hook said.
- Arms that all pass every check can't be separated; you need a judge.
