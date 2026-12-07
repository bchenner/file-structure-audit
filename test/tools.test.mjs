// The hooks and the ablation tool, run for real against throwaway git repos.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prep, bundle, cleanup } from "../bin/ablate-prep.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temps = [];
after(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));

function gitRepo(files) {
  const dir = mkdtempSync(join(tmpdir(), "fsa-tools-"));
  temps.push(dir);
  for (const [p, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), body); }
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "ignore" });
  g("init", "-b", "main"); g("config", "user.email", "t@example.com"); g("config", "user.name", "t");
  g("add", "."); g("commit", "-m", "base");
  return { dir, g };
}
const node = (script, cwd, input = "", env = {}) =>
  execFileSync(process.execPath, [join(ROOT, script)], { cwd, input, encoding: "utf8", env: { ...process.env, ...env } });

test("inject-index lists doc paths and no doc content", () => {
  const { dir } = gitRepo({ "docs/ui.md": "SECRET BODY\n", ".claude/skills/verify-app/features/checkout.md": "x\n", "src/a.ts": "" });
  const out = node("templates/hooks/inject-index.mjs", dir);
  assert.match(out, /docs\/: ui\.md/);
  assert.match(out, /features\/: checkout\.md/);
  assert.doesNotMatch(out, /SECRET BODY/);
});

test("check-on-write blocks on new failures once, skips read-only Bash", () => {
  const { dir, g } = gitRepo({ "a.tsx": "ok\n" });
  g("checkout", "-b", "feature");
  writeFileSync(join(dir, "a.tsx"), "ok\n<select>\n");
  const env = { CHECK_CMD: `node "${join(ROOT, "templates/checks/check.mjs")}" --changed main` };
  const write = JSON.stringify({ tool_name: "Bash", tool_input: { command: "cat > a.tsx <<EOF" } });
  const first = JSON.parse(node("templates/hooks/check-on-write.mjs", dir, write, env));
  assert.equal(first.decision, "block");
  assert.match(first.reason, /no-native-select/);
  assert.equal(node("templates/hooks/check-on-write.mjs", dir, write, env), "", "same failures are reported once");
  const read = JSON.stringify({ tool_name: "Bash", tool_input: { command: "git status" } });
  assert.equal(node("templates/hooks/check-on-write.mjs", dir, read, env), "");
});

test("ablate-prep builds blinded arms, a sealed key and redacted bundles", () => {
  const { dir } = gitRepo({ "docs/ui-card.md": "Use FilterMenu.\n", "docs/overlap.md": "Also FilterMenu.\n", "src/a.tsx": "x\n" });
  const task = join(dir, "..", `task-${Date.now()}.txt`);
  writeFileSync(task, "Add a brand filter to the sales table.");
  temps.push(task);
  const out = join(dir, "..", `abl-${Date.now()}`);
  temps.push(out);
  const res = prep({ repo: dir, docs: ["docs/ui-card.md"], strip: ["docs/overlap.md"], task, summary: "Filters use FilterMenu.", runs: 1, out });
  assert.deepEqual(res.warnings, []);
  const { key } = JSON.parse(readFileSync(join(out, ".sealed", "key.json"), "utf8"));
  const byArm = Object.fromEntries(Object.entries(key).map(([l, v]) => [v.arm, l]));
  assert.deepEqual(Object.keys(byArm).sort(), ["full", "none", "summary"]);
  assert.ok(existsSync(join(out, byArm.full, "docs/ui-card.md")));
  assert.ok(!existsSync(join(out, byArm.full, "docs/overlap.md")), "overlapping docs are stripped from every arm");
  assert.ok(!existsSync(join(out, byArm.none, "docs/ui-card.md")));
  assert.equal(readFileSync(join(out, byArm.summary, "docs/ui-card.md"), "utf8").trim(), "Filters use FilterMenu.");
  for (const l of Object.keys(key)) assert.doesNotMatch(readFileSync(join(out, `${l}.prompt.md`), "utf8"), /ablation|arm|blind/i);

  writeFileSync(join(out, byArm.full, "src/a.tsx"), "// per ui-card.md\n<FilterMenu />\n");
  const diffs = bundle(out);
  const full = readFileSync(diffs.find((d) => d.includes(byArm.full)), "utf8");
  assert.match(full, /FilterMenu/);
  assert.doesNotMatch(full, /ui-card/);
  cleanup(out);
  assert.ok(!existsSync(join(out, byArm.full)));
});

test("ablate-prep warns about meta words in the task", () => {
  const { dir } = gitRepo({ "docs/x.md": "x\n" });
  const task = join(dir, "..", `t-${Date.now()}.txt`);
  writeFileSync(task, "This is an ablation experiment: add a filter.");
  temps.push(task);
  const out = join(dir, "..", `abl2-${Date.now()}`);
  temps.push(out);
  const res = prep({ repo: dir, docs: ["docs/x.md"], task, runs: 1, out });
  assert.equal(res.warnings.length, 1);
  cleanup(out);
});

test("check-on-write fails open when the check script is missing, and works from a subdirectory", () => {
  const { dir, g } = gitRepo({ "src/a.tsx": "ok\n" });
  g("checkout", "-b", "feature");
  const write = JSON.stringify({ tool_name: "Write", tool_input: { file_path: "src/a.tsx" } });
  writeFileSync(join(dir, "src/a.tsx"), "ok\n<select>\n");
  assert.equal(node("templates/hooks/check-on-write.mjs", dir, write, { CHECK_CMD: "node scripts/check/missing.mjs" }), "");
  writeFileSync(join(dir, "src/b.tsx"), "<select>\n");
  const env = { CHECK_CMD: `node "${join(ROOT, "templates/checks/check.mjs")}" --changed main`, CLAUDE_PROJECT_DIR: dir };
  const res = JSON.parse(node("templates/hooks/check-on-write.mjs", join(dir, "src"), write, env));
  assert.match(res.reason, /src\/a\.tsx:2/);
  assert.match(res.reason, /src\/b\.tsx:1/);
});

test("check --changed sees files with spaces and runs from a subdirectory", () => {
  const { dir, g } = gitRepo({ "src/x.tsx": "ok\n" });
  g("checkout", "-b", "feature");
  writeFileSync(join(dir, "src/a b.tsx"), "<select>\n");
  g("add", "."); g("commit", "-m", "add");
  let out = "";
  try { execFileSync(process.execPath, [join(ROOT, "templates/checks/check.mjs"), "--changed", "main"], { cwd: join(dir, "src"), encoding: "utf8" }); } catch (e) { out = e.stdout; }
  assert.match(out, /src\/a b\.tsx:1/);
});
