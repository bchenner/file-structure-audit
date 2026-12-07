# file-structure-audit

Zero-dependency Node (≥18) CLI + playbooks that audit where a repo's agent rules live and overhaul it in levels.

## Work
- Run `npm test` before reporting done; it proves every audit check on a good and a bad repo and runs the tools against throwaway git repos.
- Dogfood: `node bin/audit.mjs . --strict` must pass (no ✗). Verify-skill and feature-map warnings are expected: the tests are the driver.
- Docs practise what they preach: playbooks ≤60 lines, evidence before claims.

## Rules and what enforces them

| Rule | Enforced by |
|---|---|
| No runtime dependencies | `package.json` has no `dependencies` (review) |
| Each audit check proven on good + bad fixtures | `test/audit.test.mjs` (asserts every check's status on both repos and the check count) |
| Each template rule has a fix message + fixtures | `node templates/checks/check.mjs --self-test` (in `npm test`) |
| Hooks cover Bash writes | `test/tools.test.mjs` |
| Lint clean | `npx @biomejs/biome lint` in CI and pre-push |
