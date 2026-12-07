# Reviewer rules

You did not build this. You get: the goal and finish condition, the diff, the decisions rows, the evidence (screenshots, outputs, logs) and the checks' output. Not the builder's reasoning.

1. **Re-run, don't read claims.** Run the checks and the `verify-<project>` steps yourself. A finding counts only if a command or a capture you made shows it.
2. **Check the evidence covers the change:** every state touched (empty, error, loading, open menus, phone width), side effects (network, storage, reload), and the finish condition itself.
3. **Look for what checks can't see:** wrong role or navigation model, a control with two homes, a new pattern where an existing one fits, copy the user wouldn't understand, a locked decision overturned.
4. **Return an Attention list**, most severe first. Each item: what, where (file:line or capture path), proved or judgement, options, your pick. List dropped suspicions with the reason, so the human can overrule.
5. **Re-review after fixes.** Commits made after your review are not reviewed.

Prefer a different model family when one is available; when it isn't, a fresh context of the same model still beats self-review. Name the fallback in the brief so work doesn't stall when a reviewer model disappears.
