// Every audit check is proven on a good repo (must pass) and a bad repo (must not pass).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { audit, CHECKS } from "../bin/audit.mjs";

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "fsa-"));
  for (const [path, body] of Object.entries(files)) {
    if (body === undefined) continue;
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}
const lines = (n, s = "line") => Array.from({ length: n }, (_, i) => `${s} ${i}`).join("\n");

const HEALTHY = {
  "CLAUDE.md": "# App\nGoal: ship the dashboard.\n\n| Rule | Enforced by |\n|---|---|\n| One dropdown primitive | eslint no-restricted-syntax |\n",
  "package.json": JSON.stringify({ scripts: { test: "node --test", lint: "eslint ." }, devDependencies: { "@playwright/test": "1.50.0" } }),
  "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
  "eslint.config.js": "export default [{ rules: { 'no-restricted-syntax': ['error', { selector: 'JSXOpeningElement[name.name=\"select\"]', message: 'Use <FilterMenu> from @/ui/filter-menu.' }] } }];",
  ".github/workflows/ci.yml": "on: push\njobs:\n  ci:\n    steps:\n      - run: npm run lint && npm test\n",
  "src/components/button.tsx": "export const Button = () => null;\n",
  "src/app/page.tsx": "export default function Page() { return null; }\n",
  "src/components/button.test.tsx": "test('renders', () => {});\n",
  "lint/fixtures/good-select.tsx": "<FilterMenu />\n",
  "lint/fixtures/bad-select.tsx": "<select />\n",
  ".claude/skills/verify-app/SKILL.md": "---\nname: verify-app\n---\n## Launch\n## Doctor\n## Drive\n## Evidence\n## Cleanup\n",
  ".claude/skills/verify-app/features/checkout.md": "## Sub-features\n## How to get to it\n## Driving it\n## Gotchas\n",
  "docs/agents/worker.md": "# Worker\nGoal + finish condition first.\n",
  "docs/decisions.tsv": "date\tdecision\twhy\tevidence\n",
  ".claude/settings.json": JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "node .claude/hooks/inject-index.mjs" }] }] } }),
  ".claude/hooks/inject-index.mjs": "console.log('index');\n",
  ".githooks/pre-push": "#!/bin/sh\nnpm run lint && npm test\n",
};

const MESSY = {
  "CLAUDE.md": lines(200, "- Never use raw select; always use the shared one"),
  "AGENTS.md": lines(40, "- Always follow the design system"),
  "tsconfig.json": '{ "compilerOptions": {} }',
  "package.json": JSON.stringify({ scripts: { test: 'echo "Error: no test specified"' } }),
  ...Object.fromEntries(["ui-standard", "style-guide", "design-system", "ux-guidelines", "conventions"].map((n) => [`docs/${n}.md`, lines(400)])),
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`docs/notes/page-${i}.md`, "note\n"])),
  "src/components/button.tsx": "export const Button = 1;\n",
  "src/components/button-old.tsx": "export const Button = 1;\n",
  "src/components/select-v2.tsx": "export const Select = 1;\n",
  "src/components/modal-legacy.tsx": "export const Modal = 1;\n",
  "src/components/card.tsx": "export const Card = 1;\n",
  "src/components/select.tsx": "export const Select = 1;\n",
  "src/utils/format.ts": "export const f = 1;\n",
  "src/features/Card.tsx": "export const Card = 2;\n",
  "src/utils/format-copy.ts": "export const f = 1;\n",
  "src/hacks.ts": lines(50, "// HACK: works around it\n// @ts-ignore\nconst x = 1;"),
  ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`src/big/god-${i}.ts`, lines(900, "const a =")])),
  "src/app.tsx.bak": "x", "notes.orig": "x", "src/x.old": "x", "src/y.tmp": "x",
  ".claude/settings.json": JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Edit", hooks: [{ type: "command", command: "node .claude/hooks/ux-gate.mjs" }] }] } }),
  ".claude/hooks/ux-gate.mjs": "if (!state.read.includes('docs/ui-standard.md')) { console.error('You must read docs/ui-standard.md first'); process.exit(2); }\n",
};

const roots = [];
const make = (f) => { const r = repo(f); roots.push(r); return r; };
after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

test("every check passes on the healthy repo", () => {
  const rep = audit(make(HEALTHY));
  for (const x of rep.results) assert.equal(x.status, "pass", `${x.id} ${x.title}: ${x.detail}`);
  assert.equal(rep.level.n, 4);
});

test("every check flags the messy repo", () => {
  const rep = audit(make(MESSY));
  const by = Object.fromEntries(rep.results.map((x) => [x.id, x.status]));
  const expected = {
    P1: "fail", P2: "fail", P3: "fail", P4: "fail", P5: "warn",
    A1: "fail", A2: "fail", A3: "fail", A4: "fail",
    C1: "fail", C2: "warn", C3: "warn", C4: "fail", C5: "warn", C6: "warn",
    V1: "fail", V2: "warn", V3: "warn", V4: "warn",
    W1: "warn", W2: "warn", W5: "warn", W3: "warn", W4: "warn",
  };
  assert.deepEqual(by, expected);
  assert.equal(rep.level.n, 1);
});

test("every check is covered by the two fixtures", () => {
  assert.equal(CHECKS.length, 24);
});

test("level 2 when only the checks layer is missing", () => {
  const f = { ...HEALTHY };
  f["eslint.config.js"] = undefined;
  f[".github/workflows/ci.yml"] = undefined;
  assert.equal(audit(make(f)).level.n, 2);
});

test("level 3 when checks exist but nothing drives the real app", () => {
  const f = { ...HEALTHY, "package.json": JSON.stringify({ scripts: { test: "node --test" } }) };
  f[".claude/skills/verify-app/SKILL.md"] = undefined;
  f[".claude/skills/verify-app/features/checkout.md"] = undefined;
  assert.equal(audit(make(f)).level.n, 3);
});

test("a long feature map is flagged", () => {
  const f = { ...HEALTHY, ".claude/skills/verify-app/features/checkout.md": lines(80) };
  const v3 = audit(make(f)).results.find((x) => x.id === "V3");
  assert.equal(v3.status, "warn");
});

test("a Stop hook that blocks for paperwork is flagged", () => {
  const f = {
    ...HEALTHY,
    ".claude/settings.json": JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "node .claude/hooks/doc-guard.mjs" }] }] } }),
    ".claude/hooks/doc-guard.mjs": "console.log(JSON.stringify({ decision: 'block', reason: 'update the docs page' }));\n",
  };
  assert.equal(audit(make(f)).results.find((x) => x.id === "W2").status, "warn");
});

test("templates and fixtures are not counted as the repo's own code", () => {
  const f = { ...HEALTHY, "templates/worker.md": "x", "test/fixtures/button-old.tsx": "x" };
  const rep = audit(make(f));
  assert.equal(rep.results.find((x) => x.id === "A1").status, "pass");
});

test("ordinary names are not flagged as legacy, backups or rival standards", () => {
  const f = { ...HEALTHY };
  for (const n of ["oauth2", "vec2", "http2", "copy-button", "use-copy", "api-v1", "new-post", "md5"]) f[`src/lib/${n}.ts`] = "export {};\n";
  for (const n of ["video-copy", "linux", "redux", "flux"]) f[`docs/${n}.md`] = "x\n";
  const by = Object.fromEntries(audit(make(f)).results.map((x) => [x.id, x.status]));
  assert.equal(by.A1, "pass");
  assert.equal(by.A3, "pass");
  assert.equal(by.P4, "pass");
});

test("real copies are flagged", () => {
  const f = { ...HEALTHY, "src/components/button-v2.tsx": "x", "src/components/button copy.tsx": "x", "notes (1).md": "x" };
  const by = Object.fromEntries(audit(make(f)).results.map((x) => [x.id, x.status]));
  assert.equal(by.A1, "warn");
  assert.equal(by.A3, "warn");
});

test("inline rule fixtures count as check fixtures", () => {
  const f = { ...HEALTHY, "scripts/check/rules.mjs": "export default [{ id: 'x', fixtures: { bad: 'a', good: 'b' } }];\n" };
  f["lint/fixtures/good-select.tsx"] = undefined;
  f["lint/fixtures/bad-select.tsx"] = undefined;
  assert.equal(audit(make(f)).results.find((x) => x.id === "C5").status, "pass");
});
