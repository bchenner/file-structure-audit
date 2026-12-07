---
name: file-structure-audit
description: Audit where a repo's rules live (architecture, checks, verification, prose) and overhaul it in levels so AI coding agents actually follow them. Use when asked to audit a repo's agent setup, CLAUDE.md/AGENTS.md, hooks or docs, to make agents stop repeating mistakes, or to run a level 0–4 overhaul.
---

# File structure audit

Assume every contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. Rules belong, strongest first, in: (1) architecture and primitives, (2) types, lints and CI whose error names the fix, (3) runtime verification, (4) prose, only for judgement calls.

The playbooks live in the `file-structure-audit` repo (`docs/levels/`, `templates/`). If they aren't on disk, clone `https://github.com/bchenner/file-structure-audit` to a scratch folder and read from there; never copy its files into the target repo except the templates you adopt.

## Steps
1. **Run the audit:** `node <fsa>/bin/audit.mjs <repo> --md <scratch>/audit.md`. Read the findings and the recommended level.
2. **Pick the level.** Use the human's if they named one ("level 2", "light", "full overhaul"). Otherwise take the recommendation and say why in one line. Levels are cumulative: don't start Level 2 on a repo that fails Level 1.

   | Level | Name | Effort | Changes |
   |---|---|---|---|
   | 0 | Scan | 30 min | nothing; writes the audit |
   | 1 | Tidy | 1–3 h | root file, contradictions, rivals, lookalikes, briefs |
   | 2 | Encode | 1–2 days | repeat mistakes → primitives/types/checks with fixtures, hooks, CI |
   | 3 | Verify | 1–2 days | driver, verify skill, feature maps, independent review |
   | 4 | Prove & prune | ongoing | ablation, rejection ledger, distill loop |

3. **Read the level's playbook** (`docs/levels/<n>-*.md`) and every level below it that the audit flags. Follow its steps; its finish condition is yours.
4. **Evidence over intent.** Source every rule from a real rejection, revert or correction (git log, review comments, transcripts). No incident, no rule.
5. **Work on a branch.** One commit per mistake class or cleanup. The repo's own gates (push, merge, deploy, paid actions, deleting docs or data) still need the human's yes.
6. **Don't certify yourself.** Hand the diff, the audit and the evidence to a fresh agent using `templates/reviewer.md`; include its Attention list in your report.
7. **Re-run the audit** and report before → after per layer.

## Report
One line per layer (before → after), what you changed with commit SHAs, what you proposed but didn't do (deletions wait for the human), the reviewer's Attention list with your pick per item, and the next level.
