#!/usr/bin/env node
// Repo-specific rule runner. Each rule's message names the fix; each rule carries a bad
// fixture it must fail on and a good one it must pass. Zero dependencies.
//
//   node check.mjs                     scan every tracked file
//   node check.mjs --changed [base]    only lines this branch adds vs base (default origin/main, then main)
//   node check.mjs --self-test         prove every rule on its fixtures
//   node check.mjs --rules other.mjs   use another rules file
//
// Exceptions go on the offending line: `check-allow: <rule-id> <reason> <expires YYYY-MM-DD>`.
import { readFileSync, existsSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const git = (args) => execFileSync("git", ["-c", "core.quotePath=false", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });

export async function loadRules(path = join(here, "rules.mjs")) {
  const mod = await import(pathToFileURL(resolve(path)).href);
  return mod.default ?? mod.rules;
}

// Returns [{ line, text }] for every hit of `rule` in `text`.
export function hits(rule, text, file = "") {
  if (rule.include && !rule.include.test(file)) return [];
  if (rule.exclude?.test(file)) return [];
  const out = [];
  if (rule.test) {
    for (const h of rule.test(text, file) || []) out.push(h);
  } else {
    text.split(/\r?\n/).forEach((l, i) => { if (rule.pattern.test(l)) out.push({ line: i + 1, text: l }); });
  }
  const lines = text.split(/\r?\n/);
  return out.filter((h) => !new RegExp(`check-allow:\\s*${rule.id}\\b`).test(lines[h.line - 1] || ""));
}

export function selfTest(rules) {
  const problems = [];
  for (const r of rules) {
    if (!r.id || !r.message) { problems.push(`${r.id || "?"}: needs an id and a message that names the fix`); continue; }
    if (!r.pattern && !r.test) { problems.push(`${r.id}: needs a pattern or test()`); continue; }
    const fx = r.fixtures || {};
    if (fx.bad == null || fx.good == null) { problems.push(`${r.id}: needs fixtures.bad (ideally a real past mistake) and fixtures.good`); continue; }
    const file = fx.file || "fixture.tsx";
    if (!hits(r, fx.bad, file).length) problems.push(`${r.id}: does not fail on its bad fixture`);
    if (hits(r, fx.good, file).length) problems.push(`${r.id}: fails on its good fixture`);
  }
  return problems;
}

function defaultBase() {
  for (const b of ["origin/main", "origin/master", "main", "master"]) {
    try { git(["rev-parse", "--verify", "--quiet", b]); return b; } catch { /* try next */ }
  }
  return null;
}

// Map of file -> Set(added line numbers) for HEAD + working tree vs merge-base with `base`.
export function addedLines(base) {
  const mb = git(["merge-base", base, "HEAD"]).trim();
  const diff = git(["diff", "--unified=0", "--no-color", "--no-renames", mb, "--"]);
  const added = new Map();
  let file = null;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+++ ")) { file = l.slice(4).replace(/\t$/, "").replace(/^b\//, ""); if (file === "/dev/null") file = null; continue; }
    const m = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (m && file) {
      const start = +m[1];
      const n = m[2] === undefined ? 1 : +m[2];
      if (!added.has(file)) added.set(file, new Set());
      for (let i = 0; i < n; i++) added.get(file).add(start + i);
    }
  }
  for (const f of git(["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean)) {
    const n = readFileSync(f, "utf8").split(/\r?\n/).length;
    added.set(f, new Set(Array.from({ length: n }, (_, i) => i + 1)));
  }
  return added;
}

export function scan(rules, files, only = null) {
  const found = [];
  for (const f of files) {
    if (!existsSync(f)) continue;
    let text;
    try { text = readFileSync(f, "utf8"); } catch { continue; }
    if (text.includes("\0")) continue;
    for (const r of rules) {
      for (const h of hits(r, text, f)) {
        if (only && !only.get(f)?.has(h.line)) continue;
        found.push({ file: f, line: h.line, id: r.id, message: r.message, text: h.text.trim() });
      }
    }
  }
  return found;
}

async function main(argv) {
  const args = argv.slice(2);
  const ri = args.indexOf("--rules");
  const rules = await loadRules(ri >= 0 ? args[ri + 1] : undefined);
  if (args.includes("--self-test")) {
    const problems = selfTest(rules);
    for (const p of problems) console.log(`FAIL  ${p}`);
    console.log(problems.length ? `${problems.length} rule(s) unproven` : `all ${rules.length} rules fail on their bad fixture and pass on their good one`);
    return problems.length ? 1 : 0;
  }
  let only = null;
  const ci = args.indexOf("--changed");
  if (ci >= 0) {
    const base = args[ci + 1] && !args[ci + 1].startsWith("--") ? args[ci + 1] : defaultBase();
    if (!base) { console.error("--changed: no base branch found; pass one"); return 2; }
    only = addedLines(base);
  }
  const explicit = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--rules" && args[i - 1] !== "--changed");
  // git paths are relative to the repo root: scan from there whatever the caller's cwd.
  if (!explicit.length) { try { process.chdir(git(["rev-parse", "--show-toplevel"]).trim()); } catch { /* not a git repo */ } }
  const files = explicit.length ? explicit : only ? [...only.keys()] : git(["ls-files"]).split("\n").filter(Boolean);
  const found = scan(rules, files, only);
  for (const h of found) console.log(`${h.file}:${h.line}  [${h.id}] ${h.message}\n    ${h.text}`);
  if (found.length) console.log(`\n${found.length} problem(s). Each message names the fix.`);
  return found.length ? 1 : 0;
}

const real = (p) => { try { return realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(resolve(process.argv[1])) === real(fileURLToPath(import.meta.url))) {
  main(process.argv).then((code) => { process.exitCode = code; });
}
