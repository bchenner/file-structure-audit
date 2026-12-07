# Level 2 · Encode

**1–2 days.** Turn the mistakes agents repeat into things that fail. Nothing fails when an agent skips a rule; a check whose error names the fix can't be skipped.

## Steps
1. **Classes.** Group the Level 0 rejections into mistake classes. A class qualifies once it has happened twice.
2. **Fix each class at the highest level that works:**
   1. *Architecture:* one primitive per job, internals hidden so the wrong import fails, one source of truth instead of hand-synced lists. Delete the alternatives.
   2. *Types:* make the bad state unwritable.
   3. *Check:* a lint or script rule whose message names the file, component or function to use instead (`templates/checks/`).
   4. *Test:* behaviour the user sees, not internals.
   5. *Prose:* only for judgement calls, as one concrete line.
3. **Prove every check on a real incident.** Bad fixture = the commit the human rejected; good fixture = their fix. `node scripts/check/check.mjs --self-test` refuses a rule without both. No incident, no rule: one repo dropped two plausible rules because nothing committed could prove them.
4. **Ratchet.** Count only what a branch adds (`--changed`). A gate that fails on the old red baseline never gets merged, and an unmerged gate does nothing.
5. **Wire the same command everywhere:** the `check-on-write` hook (matcher `Edit|Write|MultiEdit|Bash`), `.githooks/pre-push`, CI. Agents write files through Bash; a hook that matches only `Edit|Write` never fires on those writes.
6. **Gate the irreversible step:** push to the deploy branch, release, delivery, anything that spends money. In one repo the pre-push gate refused a release push with 8 real hits; the agent fixed them in one command.
7. **Audit old checks.** Delete or fix any that always exit 0, pass at 0/0, or go red for path reasons (red that's routinely ignored teaches agents to ignore red).
8. **Update the table.** Each encoded rule's row now names its check; delete the prose that restated it.

## Careful
- Put numbers in code, not prose. Agents read a cap as a target; a one-line target in both doc and code moved a behaviour from 0% to 100% where deleting the bad number did nothing.
- A check that fires on a documented, legitimate use is wrong. Fix the primitive first (rename or retire the ambiguous variant), then add the rule.

## Finish condition
Each qualifying class is impossible or fails a check proven on its real incident; the check runs in the hook, pre-push and CI; the rule table names it; the restating prose is gone.
