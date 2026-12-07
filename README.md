# file-structure-audit

**Make AI coding agents follow your repo's rules by putting the rules where agents can't skip them.**

Agents mostly don't fail because a rule is missing. In the four repos behind this project, most mistakes that kept coming back were already written down somewhere; in one repo, every single one was. Agents copy the nearest example, skim or skip long docs, and take the shortest path that compiles. Nothing fails when an agent skips a paragraph.

This repo packages Lauren Tan's ([@poteto](https://github.com/poteto)) agent workflow into an audit you can run, five levels of overhaul, and templates that worked on real repos ([evidence](docs/evidence.md)).

## The inverse trust pyramid

Put each rule at the strongest level that can hold it:

| | Where the rule lives | Why |
|---|---|---|
| 1 | **Architecture & primitives** | One component per job, the old one deleted. Agents copy what's there. |
| 2 | **Types, lints, CI** | The error message names the fix, so it can't be ignored. |
| 3 | **Runtime verification** | A driven app and captures of every state, not a green build. |
| 4 | **Prose** | Only for judgement calls, as short as possible. Last resort. |

## Quick start

```sh
npx github:bchenner/file-structure-audit /path/to/repo
# or
git clone https://github.com/bchenner/file-structure-audit && node file-structure-audit/bin/audit.mjs /path/to/repo --md audit.md
```

```
  ██████░░░░  63%  1 · Architecture & primitives
  █████████░  90%  2 · Types, lints & CI
  ████████░░  75%  3 · Runtime verification
  █████░░░░░  50%  4 · Prose (last resort)
  ████████░░  75%  Agent workflow
✗ P2 Every rule names what enforces it: 9 imperative rules, no "Enforced by" table.
    fix: Add a | Rule | Enforced by | table. Promote any rule broken twice to a check; delete the prose once the check exists.
✗ A1 No legacy lookalikes for agents to copy: 5 legacy-named file(s), 25 same-name group(s).
! W5 Edit hooks also see shell writes: 1 hook(s) match Edit/Write only. ...
Recommended: Level 1 · Tidy (1–3 hours) → docs/levels/1-tidy.md
```

It has no dependencies and needs Node 18+. It runs 24 checks across the five layers, each with the fix in its message. `--json` gives machine output, `--strict` exits 1 on any failure, and `--verbose` lists passing checks too.

## Levels of overhaul

Levels are cumulative. The audit recommends where to start.

| Level | | Effort | What changes |
|---|---|---|---|
| 0 | [Scan](docs/levels/0-scan.md) | 30 min | Nothing. Inventory every rule, hook and doc; trace recent rejections to why nothing stopped them. |
| 1 | [Tidy](docs/levels/1-tidy.md) | 1–3 h | Root file ≤60 lines with a rule→enforcement table. Delete contradictions, rival standards, legacy lookalikes and workaround comments. Worker and reviewer briefs. |
| 2 | [Encode](docs/levels/2-encode.md) | 1–2 days | Each mistake made twice becomes a primitive, type or check whose error names the fix, proven on the real incident. Ratcheted, and run in an edit hook, pre-push and CI. |
| 3 | [Verify](docs/levels/3-verify.md) | 1–2 days | A driver and `verify-<repo>` skill, ≤50-line feature maps, a proof bar, independent review, variants for big choices. |
| 4 | [Prove & prune](docs/levels/4-prove-and-prune.md) | ongoing | Blinded doc ablation, a rejection ledger, a scheduled distill pass. |

### Use it with an agent

Copy `skills/file-structure-audit/` to `~/.claude/skills/` (or `.claude/skills/` in a repo) and ask: *"run file-structure-audit level 1 on this repo"*. The skill runs the audit, follows the level's playbook, and hands its work to a fresh reviewer.

## What's inside

| Path | What it is |
|---|---|
| `bin/audit.mjs` | The audit CLI |
| `bin/ablate-prep.mjs` | Blinded doc ablation: arms in git worktrees, a sealed key, redacted diff bundles for a judge |
| `templates/checks/` | Rule runner. Each rule needs a fix-naming message and good + bad fixtures (`--self-test`); `--changed` ratchets to what a branch adds; per-line `check-allow`. Includes a retired-terms registry. |
| `templates/hooks/` | Paths-only SessionStart index; a check-on-write hook that also covers Bash writes; `settings.json` |
| `templates/githooks/pre-push` | The same checks at the irreversible step |
| `templates/CLAUDE.md`, `worker.md`, `reviewer.md` | Thin root file with the rule table; spawned-agent brief; independent reviewer brief |
| `templates/verify-skill/` | Launch · Doctor · Drive · Evidence · Cleanup, plus a four-section feature map |
| `templates/decisions.tsv`, `rejections.tsv` | Decision trail; rejection ledger that feeds Level 2 |
| `docs/` | Level playbooks, [evidence](docs/evidence.md), [ablation protocol](docs/ablation.md), [sources](docs/sources.md) |

## Ten habits that held up

1. Source every rule from a real rejection. No incident, no rule.
2. Fix at the highest level: architecture, then types, then a check, then a test, then prose.
3. Every check fails on a bad fixture taken from the real mistake and passes on the fix.
4. Ratchet: fail only on what a change adds, so the gate actually gets merged.
5. Gate where mistakes become irreversible: push to the deploy branch, release, spend.
6. Hooks are plumbing (index, run-the-checks), never read-gates. Match Bash too.
7. Keep context thin: a paths-only index, plus ≤50-line maps opened on demand.
8. The builder never signs off. A fresh reviewer re-runs the evidence.
9. Big choices get 2–3 variants the human picks from, before any production code.
10. Measure docs with blinded ablation (n≥3, bar fixed in advance) before keeping or deleting them.

## Credits

The workflow is Lauren Tan's; see [sources](docs/sources.md) for pstack, brainmaxxing, verification-skill-example and her talk. This project is independent and not affiliated with her. MIT licensed.
