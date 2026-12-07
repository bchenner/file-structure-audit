#!/usr/bin/env node
// Blinded doc ablation: does a doc change what an agent builds?
//
//   ablate-prep --doc docs/ui.md [--doc ...] [--strip docs/overlap.md] --task task.md
//               [--summary "one line"] [--runs 3] [--out ../ablation-ui]
//   ablate-prep --bundle ../ablation-ui     collect redacted diffs for a blinded judge
//   ablate-prep --cleanup ../ablation-ui    remove the worktrees
//
// Arms: full (doc present) · none (doc and --strip files removed) · summary (doc replaced by one line).
// Each run is a detached git worktree with a neutral "Start" commit and a random label; the label→arm
// key goes to <out>/.sealed/key.json, which the builder and the judge must never see.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, realpathSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const META = /\b(ablation|ablate|blind(ed)?|arm|control group|experiment|being (tested|evaluated)|benchmark)\b/i;
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function opt(args, name, many = false) {
  const vals = [];
  args.forEach((a, i) => { if (a === name && args[i + 1] !== undefined) vals.push(args[i + 1]); });
  return many ? vals : vals[0];
}

export function prep({ repo = ".", docs, strip = [], task, summary, runs = 3, out }) {
  repo = resolve(repo);
  if (!docs?.length) throw new Error("--doc is required");
  if (!task || !existsSync(task)) throw new Error("--task <file> is required");
  for (const d of [...docs, ...strip]) if (!existsSync(join(repo, d))) throw new Error(`not in repo: ${d}`);
  const taskText = readFileSync(task, "utf8").trim();
  const warnings = [];
  if (META.test(taskText)) warnings.push(`task text contains a meta word (${taskText.match(META)[0]}): agents behave differently when they know they're tested`);
  if (/(^|[\\/])(claude|agents|gemini)\.md$/i.test(task)) warnings.push("task file is named like an agent instruction file; on case-insensitive disks it may load as CLAUDE.md");
  out = resolve(out || join(repo, "..", `ablation-${basename(docs[0], ".md")}`));
  mkdirSync(join(out, ".sealed"), { recursive: true });
  const arms = ["full", "none", ...(summary ? ["summary"] : [])];
  const key = {};
  for (let r = 1; r <= runs; r++) {
    for (const arm of arms) {
      const label = randomBytes(3).toString("hex");
      const dir = join(out, label);
      git(repo, "worktree", "add", "--detach", dir, "HEAD");
      if (arm === "none") for (const d of [...docs, ...strip]) rmSync(join(dir, d), { force: true });
      if (arm === "summary") {
        for (const d of strip) rmSync(join(dir, d), { force: true });
        for (const d of docs) writeFileSync(join(dir, d), `${summary}\n`);
      }
      if (arm === "full") for (const d of strip) rmSync(join(dir, d), { force: true });
      git(dir, "add", "-A");
      git(dir, "-c", "user.name=builder", "-c", "user.email=builder@localhost", "commit", "--allow-empty", "--no-verify", "-q", "-m", "Start");
      writeFileSync(join(out, `${label}.prompt.md`), `${taskText}\n\nWork only inside ${dir}. When done, list the files you opened.\n`);
      key[label] = { arm, run: r };
    }
  }
  writeFileSync(join(out, ".sealed", "key.json"), JSON.stringify({ docs, strip, summary: summary || null, key }, null, 2));
  return { out, labels: Object.keys(key), warnings };
}

export function bundle(out) {
  out = resolve(out);
  const { docs, strip } = JSON.parse(readFileSync(join(out, ".sealed", "key.json"), "utf8"));
  const names = [...docs, ...strip].flatMap((d) => [d, basename(d), basename(d, ".md")]);
  const redact = (s) => names.reduce((t, n) => t.split(n).join("[doc]"), s);
  mkdirSync(join(out, "bundle"), { recursive: true });
  const labels = readdirSync(out).filter((d) => /^[0-9a-f]{6}$/.test(d));
  for (const label of labels) {
    const dir = join(out, label);
    git(dir, "add", "-A", "--intent-to-add");
    const start = git(dir, "rev-list", "--grep=^Start$", "-n", "1", "HEAD").trim();
    const diff = git(dir, "diff", start, "--", ".", ...[...docs, ...strip].map((d) => `:(exclude)${d}`));
    writeFileSync(join(out, "bundle", `${label}.diff`), redact(diff));
  }
  return labels.map((l) => join(out, "bundle", `${l}.diff`));
}

export function cleanup(out) {
  out = resolve(out);
  for (const label of readdirSync(out).filter((d) => /^[0-9a-f]{6}$/.test(d))) {
    const dir = join(out, label);
    try {
      const common = git(dir, "rev-parse", "--git-common-dir").trim();
      git(resolve(dir, common, ".."), "worktree", "remove", "--force", dir);
    } catch { rmSync(dir, { recursive: true, force: true }); }
  }
}

function main(argv) {
  const args = argv.slice(2);
  if (!args.length || args.includes("--help")) { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 12).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); return 0; }
  if (args[0] === "--bundle") { for (const f of bundle(args[1])) console.log(f); console.log("Give the judge these diffs + your checklist only. Not the key, not the prompts."); return 0; }
  if (args[0] === "--cleanup") { cleanup(args[1]); return 0; }
  const res = prep({
    docs: opt(args, "--doc", true), strip: opt(args, "--strip", true), task: opt(args, "--task"),
    summary: opt(args, "--summary"), runs: +(opt(args, "--runs") || 3), out: opt(args, "--out"),
  });
  for (const w of res.warnings) console.log(`warn  ${w}`);
  console.log(`${res.labels.length} runs in ${res.out}`);
  console.log("Next: run each <label>.prompt.md in a FRESH agent whose working directory is <out>/<label>, with no access to the other folders.");
  console.log("Then: ablate-prep --bundle <out>; score with your pre-registered checklist + a blinded judge; open .sealed/key.json last.");
  return 0;
}

const real = (p) => { try { return realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(resolve(process.argv[1])) === real(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv);
