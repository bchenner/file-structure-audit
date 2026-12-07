# Worker rules (read before anything else)

Every spawned agent's brief starts with: `Read <abs path>/docs/agents/worker.md before anything else.`
Briefs pass file pointers, not pasted context.

1. **Goal + finish condition.** Restate both in one line before coding. Done means the check passes, not that it compiles.
2. **Own branch / worktree.** Never two agents in one checkout. Don't push, merge or release without the human's yes.
3. **Read only what your change touches:** the root agent file, the feature map for your area, the files you edit and their nearest working example. Copy that example; don't invent a new pattern.
4. **Big choices** (new page, navigation, role layout, data model): build 2–3 variants behind a switcher and stop for the human's pick.
5. **Locked decisions stay locked.** Don't supersede a decision the human made without their quote in the commit (`User-Override: <date> "<quote>"`).
6. **Checks:** run `npm run check` and the tests. Fix what they name; don't silence them. An exception goes on the line with a reason and an expiry.
7. **Verify the real thing** with the `verify-<project>` skill: drive every state you touched (empty, error, open menus, phone width). A screenshot of a page that merely opens is not proof.
8. **Don't certify yourself.** A fresh agent with `docs/agents/reviewer.md` reviews your evidence.
9. **Log non-obvious choices**, one row each, in `decisions.tsv`: `date  thread  decision  why  evidence`.
10. **Report:** status, branch + SHA, checks run and results, evidence paths, and the reviewer's Attention list with your pick for each item.
