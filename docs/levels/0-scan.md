# Level 0 · Scan

**Read-only, ~30 min.** Find out where this repo's rules live and whether any of them changed a decision. Change nothing.

## Steps
1. `npx github:bchenner/file-structure-audit --md audit.md` (or `node bin/audit.mjs <repo>`). The script covers what can be counted: file sizes, check coverage, hooks, verification, workflow files.
2. Inventory the guidance the script can't judge. One row per root-file section, skill, hook, standards doc, check script, CI job:

   | Item | Says | Fires when | Can actually stop | Agents forced to read? | Evidence it changed a decision |
   |---|---|---|---|---|---|

   Evidence comes from history, not intent: transcripts (did any session open the doc?), `git log` of reverted or rejected work, the human's corrections.
3. Collect the last 20–50 human rejections or corrections. For each: which rule covered it, and why that rule didn't stop it.
4. Test the checks you have. Feed each one a known-bad input. Look for checks that always exit 0, pass vacuously ("0/0 GREEN"), never run automatically, or are wired to a hook that never fires.
5. Write `docs/agent-workflow-audit.md`: the table, the rejection table, and the top 5 root causes. Keep it under a page.

## Finish condition
The audit doc exists, the human has read it, and the next level is chosen.

## What usually turns up
- Many recurring failures already had a written rule when they recurred.
- The biggest docs were opened in 0 sessions.
- Most checks test syntax (tokens, word counts), not the decisions the human rejected.
- A lint hook matched only `Edit|Write`, so it never saw the files agents wrote with Bash.
- Read-gates were obeyed, and the edit after the forced read was byte-identical to the one before.
