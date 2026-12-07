import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { loadRules, selfTest, hits, scan, addedLines } from "./check.mjs";

test("every example rule fails on its bad fixture and passes on its good one", async () => {
  assert.deepEqual(selfTest(await loadRules()), []);
});

test("a rule without fixtures or with a fixture it can't catch is rejected", () => {
  const problems = selfTest([
    { id: "no-fixtures", pattern: /x/, message: "use y" },
    { id: "blind", pattern: /never-matches/, message: "use y", fixtures: { bad: "x", good: "y" } },
    { id: "", pattern: /x/, fixtures: { bad: "x", good: "y" } },
  ]);
  assert.equal(problems.length, 3);
});

test("check-allow on the line silences that rule only", () => {
  const rule = { id: "no-x", pattern: /\bx\b/, message: "use y" };
  assert.equal(hits(rule, "let x = 1; // check-allow: no-x legacy API, expires 2027-01-01").length, 0);
  assert.equal(hits(rule, "let x = 1; // check-allow: other-rule").length, 1);
});

test("--changed counts only lines the branch adds (ratchet)", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-"));
  const cwd = process.cwd();
  try {
    const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "ignore" });
    g("init", "-b", "main"); g("config", "user.email", "t@example.com"); g("config", "user.name", "t");
    writeFileSync(join(dir, "old.tsx"), "<select />\n");
    g("add", "."); g("commit", "-m", "base");
    g("checkout", "-b", "feature");
    writeFileSync(join(dir, "old.tsx"), "<select />\nconst ok = 1;\n<select />\n");
    writeFileSync(join(dir, "new.tsx"), "<select>\n");
    process.chdir(dir);
    const rule = { id: "no-native-select", include: /\.tsx$/, pattern: /<select[\s>/]/, message: "use FilterMenu" };
    const found = scan([rule], ["old.tsx", "new.tsx"], addedLines("main"));
    assert.deepEqual(found.map((f) => `${f.file}:${f.line}`).sort(), ["new.tsx:1", "old.tsx:3"]);
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});
