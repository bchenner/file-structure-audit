#!/usr/bin/env node
// SessionStart hook: inject a paths-only index of agent-facing docs. No content, no summaries:
// the agent opens a leaf file only when its change touches that area. Built live from the tree,
// so it can never go stale and needs no auto-index hook.
import { execFileSync } from "node:child_process";

const DIRS = /^(docs|\.claude\/skills|\.agents\/skills|\.cursor\/skills|vault|wiki)\//;
const MAX = 150;

let files = [];
try {
  files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "*.md"], { encoding: "utf8" })
    .split("\n").filter((f) => DIRS.test(f));
} catch { process.exit(0); }
if (!files.length) process.exit(0);

const groups = new Map();
for (const f of files.slice(0, MAX)) {
  const dir = f.slice(0, f.lastIndexOf("/"));
  if (!groups.has(dir)) groups.set(dir, []);
  groups.get(dir).push(f.slice(dir.length + 1));
}
const lines = ["Docs index (paths only). Open a file only when your change touches its area; feature maps sit under verify-*/features/."];
for (const [dir, names] of groups) lines.push(`${dir}/: ${names.join(" · ")}`);
if (files.length > MAX) lines.push(`(+${files.length - MAX} more; run: git ls-files '*.md')`);
console.log(lines.join("\n"));
