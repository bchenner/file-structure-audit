# Level 3 · Verify

**1–2 days.** Give agents hands and eyes on the real thing, and take sign-off away from the builder. Builders' self-reports were wrong often enough to be worthless: "0 errors" against 187 probe faults, "QA clean" claimed four times on broken output, a deploy called live that wasn't.

## Steps
1. **Driver.** A small CLI over the running app: `doctor` (server up, build fresh, right branch), `open`, `click`, `snapshot`, `screenshot`, `wait-settle`, a `--port` per worktree, JSON output. Use mock or free backends; never spend money to verify.
2. **Verify skill.** `.claude/skills/verify-<project>/SKILL.md` from `templates/verify-skill/`: Launch · Doctor · Drive · Evidence · Cleanup.
3. **Feature maps.** One ≤50-line file per area under `features/`: Sub-features · How to get to it · Driving it · Gotchas. Agents open only the map matching their diff. A wiki is for humans; agents pay for every token they reread.
4. **Proof bar.** Every touched state (empty, error, cancel, open menus, phone and desktop width), trigger and settled end state in one capture, side effects asserted (DOM, network, reload). "It opens" fails.
5. **Independent review.** A fresh agent with `reviewer.md` re-runs the checks and the verify steps and returns an Attention list. Fresh context matters more than vendor; prefer another model family when available and name a fallback so work doesn't stall when it isn't.
6. **Decisions log.** `decisions.tsv`, one row per non-obvious choice with an evidence path, so the reviewer audits choices, not just diffs.
7. **Variants for big choices.** New page, navigation, role layout, chart type: 2–3 throwaway variants behind one switcher, screenshot each, the human picks. Then build. The worst rejections were structural decisions made before the first line of code.
8. **Thin context.** `templates/hooks/inject-index.mjs` at SessionStart: paths only, no content.

## Careful
- Scope verification to the diff. A first full verify of a 120-scene video took about two hours; a gate that slow doesn't get used.
- A gate that verifies output (a receipt keyed by input hashes) should start as a ratchet too, or pre-existing errors block every delivery and the gate never merges.

## Finish condition
A fresh agent, given only the skill and a real recent change, drives it end to end and returns evidence a human accepts; the reviewer brief is in use.
