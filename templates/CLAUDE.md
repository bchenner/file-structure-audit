# <Project>

<One line: what this repo is and who uses it.>

## Hard gates (ask the human first)
- Push or merge to `main`, deploy, release.
- Anything that spends money or posts publicly.
- Deleting user data.

## Work
- Spawned agents: read `docs/agents/worker.md` first.
- Verify with the `verify-<project>` skill; a fresh agent reviews, never the builder.
- Docs index is injected at session start. Open a doc only when your change touches its area.

## Rules and what enforces them
Add a row each time a human corrects an agent. A rule broken twice with "prose" in the right column becomes a check in the same change; delete the row once the mistake can't happen.

| Rule | Enforced by |
|---|---|
| Filters use `FilterMenu`, forms use `Select` | `check: no-native-select` |
| Lists sort by headers, no sort dropdown | `check: no-sort-dropdown` |
| Say "allowlist", never "whitelist" | `check: retired-terms` (`scripts/check/retired.json`) |
| New page / nav / role layout: show 2–3 variants first | prose (judgement call) |
