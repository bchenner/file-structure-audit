#!/usr/bin/env node
// PostToolUse hook for Edit|Write|MultiEdit|Bash: run the repo's checks on what this branch adds
// and hand failures straight back to the agent. Matches Bash too: agents write files with
// heredocs, sed and cp, and an Edit/Write-only hook never sees those.
// Runs only when the working tree changed since the last run, reports a given set of failures
// once, and fails open: only exit code 1 from the check counts as a failure.
import { execSync, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const CMD = process.env.CHECK_CMD || "node scripts/check/check.mjs --changed";
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { /* no stdin */ }
const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();

const cmd = input.tool_input?.command || "";
const readOnly = /^\s*(git (status|log|diff|show)|ls|cat|head|tail|grep|rg|find|pwd|echo)\b/.test(cmd) && !/>|\btee\b|\bsed\s+-i|\b(mv|cp|rm)\b|-exec|--fix/.test(cmd);
if (input.tool_name === "Bash" && readOnly) process.exit(0);

const sha = (s) => createHash("sha1").update(s).digest("hex");
const gitOut = (...a) => execFileSync("git", a, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
let stamp = null;
let tree = "";
try {
  stamp = join(cwd, gitOut("rev-parse", "--git-dir").trim(), "check-on-write.json");
  tree = sha(gitOut("status", "--porcelain=v1", "-uall") + gitOut("diff", "HEAD"));
} catch { process.exit(0); } // not a git repo
let last = {};
try { if (existsSync(stamp)) last = JSON.parse(readFileSync(stamp, "utf8")); } catch { /* corrupt stamp */ }
if (last.tree === tree) process.exit(0);

let out = "";
try {
  execSync(CMD, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
} catch (e) {
  if (e.status !== 1) { writeFileSync(stamp, JSON.stringify({ tree, out: last.out })); process.exit(0); } // crash, timeout, missing script
  out = `${e.stdout || ""}`.trim();
}
const reported = sha(out);
writeFileSync(stamp, JSON.stringify({ tree, out: reported }));
if (!out || last.out === reported) process.exit(0);

console.log(JSON.stringify({ decision: "block", reason: `Checks failed on what this branch adds:\n${out.slice(0, 4000)}` }));
