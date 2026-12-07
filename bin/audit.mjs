#!/usr/bin/env node
// file-structure-audit: scores a repo on where its rules live (architecture, checks,
// verification, prose, workflow) and recommends an overhaul level. Zero dependencies.
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync, realpathSync } from "node:fs";
import { join, relative, basename, extname, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const IGNORE_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", "coverage",
  "vendor", "target", "__pycache__", ".venv", "venv", "env", ".turbo", ".cache", ".parcel-cache",
  "worktrees", ".worktrees", ".pytest_cache", ".mypy_cache", "bin-debug", "obj",
]);
const CODE_EXT = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".py", ".go", ".rs", ".rb", ".java", ".kt",
  ".swift", ".cs", ".php", ".vue", ".svelte", ".c", ".cc", ".cpp", ".h", ".hpp", ".scala", ".ex", ".exs",
]);
const MAX_FILES = 30000;
const MAX_READ = 1_000_000;

export const LAYERS = {
  architecture: "1 · Architecture & primitives",
  checks: "2 · Types, lints & CI",
  verification: "3 · Runtime verification",
  prose: "4 · Prose (last resort)",
  workflow: "Agent workflow",
};

export const LEVELS = [
  { n: 0, name: "Scan", doc: "docs/levels/0-scan.md", effort: "30 min, read-only" },
  { n: 1, name: "Tidy", doc: "docs/levels/1-tidy.md", effort: "1–3 hours" },
  { n: 2, name: "Encode", doc: "docs/levels/2-encode.md", effort: "1–2 days" },
  { n: 3, name: "Verify", doc: "docs/levels/3-verify.md", effort: "1–2 days" },
  { n: 4, name: "Prove & prune", doc: "docs/levels/4-prove-and-prune.md", effort: "ongoing" },
];

// ---------- repo walk ----------

export function walk(root) {
  const files = [];
  const stack = [root];
  while (stack.length && files.length < MAX_FILES) {
    const dir = stack.pop();
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (!IGNORE_DIRS.has(e.name)) stack.push(full);
      } else if (e.isFile()) {
        files.push(relative(root, full).split(sep).join("/"));
      }
    }
  }
  return files.sort();
}

// Tracked files when the root is a git work tree (respects .gitignore), else a filesystem walk.
export function listFiles(root) {
  try {
    const out = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
    const files = out.split("\0").filter(Boolean).filter((f) => !f.split("/").some((p) => IGNORE_DIRS.has(p)) && existsSync(join(root, f)));
    if (files.length) return files.sort().slice(0, MAX_FILES);
  } catch { /* not a git repo */ }
  return walk(root);
}

const GENERATED = /(^|\/)([^/]*-dist|dist-[^/]*|third[_-]party|vendor(ed)?|generated|__generated__|wasm|\.yarn)\/|\.min\.[cm]?js$|\.bundle\.[cm]?js$|\.d\.ts$|\.pb\.go$|_pb2\.py$/i;

function makeCtx(root) {
  const files = listFiles(root);
  const cache = new Map();
  const read = (rel) => {
    if (cache.has(rel)) return cache.get(rel);
    let text = "";
    try {
      const full = join(root, rel);
      if (statSync(full).size <= MAX_READ) text = readFileSync(full, "utf8");
    } catch { /* unreadable */ }
    cache.set(rel, text);
    return text;
  };
  const lines = (rel) => { const t = read(rel); return t ? t.split(/\r?\n/).length : 0; };
  const has = (rel) => files.includes(rel);
  const find = (re) => files.filter((f) => re.test(f));
  const code = files.filter((f) => CODE_EXT.has(extname(f)) && !isTestOrFixture(f) && !GENERATED.test(f));
  const md = files.filter((f) => extname(f).toLowerCase() === ".md");
  let pkg = null;
  try { pkg = JSON.parse(read("package.json") || "null"); } catch { pkg = null; }
  return { root, files, read, lines, has, find, code, md, pkg };
}

function isTestOrFixture(f) {
  return /(^|\/)(__tests__|tests?|spec|fixtures?|__fixtures__|e2e|examples?|templates?)\//i.test(f) ||
    /\.(test|spec)\.[a-z]+$/i.test(f) || /(^|\/)test_[^/]+\.py$/.test(f) || /_test\.(go|py)$/.test(f);
}

const ROOT_FILES = ["CLAUDE.md", "AGENTS.md", "GEMINI.md", ".cursorrules", ".windsurfrules", ".github/copilot-instructions.md"];
const AGENT_DOC_DIR = /^(docs|doc|\.claude|\.cursor|\.agents|\.github|vault|wiki|brain|notes|guides?|standards?|rules)\//i;
const PASS = "pass";
const WARN = "warn";
const FAIL = "fail";
const r = (status, detail, fix, items = []) => ({ status, detail, fix, items });
const top = (arr, n = 5) => arr.slice(0, n);

// ---------- checks ----------

export const CHECKS = [
  // ---- Layer 4: prose ----
  {
    id: "P1", layer: "prose", title: "Root agent file is thin",
    run(c) {
      const roots = ROOT_FILES.filter(c.has);
      if (!roots.length) return r(WARN, "No CLAUDE.md / AGENTS.md.", "Add a thin root file (≤60 lines): goal, hard gates, rule→enforcement table. See templates/CLAUDE.md.");
      const sizes = roots.map((f) => ({ f, n: c.lines(f) })).sort((a, b) => b.n - a.n);
      const max = sizes[0].n;
      const items = sizes.map((s) => `${s.f}: ${s.n} lines`);
      if (max <= 60) return r(PASS, `Largest root file ${max} lines.`, "", items);
      if (max <= 150) return r(WARN, `${sizes[0].f} is ${max} lines; every line is paid on every turn.`, "Cut to ≤60 lines: move judgement calls to on-demand skills, encode the rest as checks.", items);
      return r(FAIL, `${sizes[0].f} is ${max} lines.`, "Cut to ≤60 lines. Anything a check can enforce becomes a check; anything task-specific becomes an on-demand skill or feature map.", items);
    },
  },
  {
    id: "P2", layer: "prose", title: "Every rule names what enforces it",
    run(c) {
      const roots = ROOT_FILES.filter(c.has);
      if (!roots.length) return r(WARN, "No root agent file to check.", "Add templates/CLAUDE.md with its rule→enforcement table.");
      const text = roots.map(c.read).join("\n");
      const hasTable = /^\|.*enforc/im.test(text);
      const rules = text.split(/\r?\n/).filter((l) => /^\s*([-*]|\d+\.)\s/.test(l) && /\b(never|always|must|do not|don't|only|avoid)\b/i.test(l));
      if (hasTable) return r(PASS, `Rule→enforcement table present (${rules.length} imperative bullets).`, "");
      if (rules.length >= 5) return r(FAIL, `${rules.length} imperative rules, no "Enforced by" table. Nothing fails when an agent skips them.`, "Add a | Rule | Enforced by | table. Promote any rule broken twice to a check; delete the prose once the check exists.", top(rules.map((l) => l.trim()), 8));
      if (rules.length) return r(WARN, `${rules.length} imperative rule(s) with no enforcement table.`, "Add a | Rule | Enforced by | table.", rules.map((l) => l.trim()));
      return r(PASS, "No unenforced imperative rules.", "");
    },
  },
  {
    id: "P3", layer: "prose", title: "Agent-facing docs are short",
    run(c) {
      const heavy = c.md
        .filter((f) => AGENT_DOC_DIR.test(f) && !/(^|\/)(CHANGELOG|LICENSE|CODE_OF_CONDUCT)/i.test(f) && !isTestOrFixture(f))
        .map((f) => ({ f, n: c.lines(f), kb: Math.round(c.read(f).length / 1024) }))
        .filter((d) => d.n > 300 || d.kb > 25)
        .sort((a, b) => b.kb - a.kb);
      const items = top(heavy, 8).map((d) => `${d.f}: ${d.n} lines, ${d.kb} KB`);
      if (!heavy.length) return r(PASS, "No agent-facing doc over 300 lines / 25 KB.", "");
      const fix = "Split into ≤50-line leaf files opened on demand (feature maps, cards), or ablate (Level 4). Agents pay for every token they reread.";
      return r(heavy.length >= 3 ? FAIL : WARN, `${heavy.length} heavy doc(s).`, fix, items);
    },
  },
  {
    id: "P4", layer: "prose", title: "One standard per topic, not rivals",
    run(c) {
      const rivals = c.md.filter((f) => !isTestOrFixture(f) && /(standards?|guidelines?|style.?guides?|conventions?|frameworks?|design.?system|ui.?card|(?<![a-z])ux|best.?practices?|rules?)\b[^/]*\.md$/i.test(basename(f)));
      if (rivals.length <= 2) return r(PASS, `${rivals.length} standards-style doc(s).`, "", rivals);
      const fix = "Rival standards contradict each other and agents pick whichever they opened. Keep one card per topic, delete or archive the rest outside the repo.";
      return r(rivals.length >= 5 ? FAIL : WARN, `${rivals.length} standards-style docs.`, fix, top(rivals, 10));
    },
  },
  {
    id: "P5", layer: "prose", title: "One root instruction source",
    run(c) {
      const roots = ROOT_FILES.filter(c.has).filter((f) => c.lines(f) > 5);
      if (roots.length <= 1) return r(PASS, roots.length ? `Single source: ${roots[0]}.` : "No root files.", "");
      return r(WARN, `${roots.length} substantial root files: ${roots.join(", ")}. They drift apart.`, "Keep one; make the others a one-line pointer (\"See AGENTS.md\") or a symlink.", roots);
    },
  },

  // ---- Layer 1: architecture ----
  {
    id: "A1", layer: "architecture", title: "No legacy lookalikes for agents to copy",
    run(c) {
      const stem = (f) => basename(f, extname(f)).toLowerCase();
      const stems = new Set(c.code.map(stem));
      // A legacy word always counts; a versioned or copied name counts only while the original still exists.
      const legacy = c.code.filter((f) => {
        const s = stem(f);
        if (/(^|[-_. ])(legacy|deprecated|backup|bak|unused|old)([-_. ]|$)/.test(s)) return true;
        const m = s.match(/^(.+?)[-_. ]?(v\d+|\d|new|copy|final)$/);
        return !!m && stems.has(m[1]);
      });
      const generic = /^(index|page|layout|route|main|mod|lib|__init__|types?|utils?|helpers?|constants?|config|styles?|loading|error|not-found|template|default|server|client|app|schema|actions?|hooks?|store|api|setup|README)$/i;
      const byName = new Map();
      for (const f of c.code) {
        const b = basename(f, extname(f));
        if (generic.test(b)) continue;
        const k = b.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!byName.has(k)) byName.set(k, []);
        byName.get(k).push(f);
      }
      const dups = [...byName.values()].filter((v) => v.length > 1);
      const items = [...legacy.map((f) => `legacy name: ${f}`), ...dups.map((v) => `same name: ${v.join(" · ")}`)];
      const n = legacy.length + dups.length;
      const fix = "Agents copy the nearest example. Keep one canonical component per job; migrate callers and delete the old one in the same change.";
      if (!n) return r(PASS, "No legacy-named or same-named code files.", "");
      return r(legacy.length > 3 || dups.length > 10 ? FAIL : WARN, `${legacy.length} legacy-named file(s), ${dups.length} same-name group(s).`, fix, top(items, 10));
    },
  },
  {
    id: "A2", layer: "architecture", title: "Few workaround comments / suppressions",
    run(c) {
      const comment = /(?:^|\s)(?:\/\/|#|\/\*|\*|<!--)(.*)$/;
      const token = /\b(HACK|WORKAROUND|KLUDGE|XXX)\b|@ts-ignore|@ts-expect-error|eslint-disable|type:\s*ignore|\bnoqa\b|\bnolint\b|^\[allow\(/;
      const re = { test: (l) => { const m = l.match(comment); return !!m && token.test(m[1].trim()); } };
      const hits = [];
      let loc = 0;
      for (const f of c.code) {
        const t = c.read(f);
        if (!t) continue;
        const ls = t.split(/\r?\n/);
        loc += ls.length;
        const n = ls.filter((l) => re.test(l)).length;
        if (n) hits.push({ f, n });
      }
      const total = hits.reduce((s, h) => s + h.n, 0);
      const per10k = loc ? (total / loc) * 10000 : 0;
      const items = hits.sort((a, b) => b.n - a.n).slice(0, 8).map((h) => `${h.f}: ${h.n}`);
      const detail = `${total} workaround comment(s)/suppression(s) in ${loc} lines (${per10k.toFixed(1)} per 10k).`;
      const fix = "A comment explaining a workaround is a permission slip to repeat it. Fix the root cause, or put the exception on the line with a reason and an expiry.";
      if (per10k <= 2) return r(PASS, detail, "", items);
      return r(per10k > 10 ? FAIL : WARN, detail, fix, items);
    },
  },
  {
    id: "A3", layer: "architecture", title: "No stray backup files in the tree",
    run(c) {
      const stray = c.files.filter((f) => /\.(bak|orig|old|tmp|swp)$|(^|\/)\.DS_Store$| (- )?copy( \d+)?(\.[a-z0-9]+)?$| \(\d+\)(\.[a-z0-9]+)?$|\.bak-/i.test(f));
      if (!stray.length) return r(PASS, "No backup/stray files.", "");
      return r(stray.length > 3 ? FAIL : WARN, `${stray.length} stray file(s).`, "Delete them; git holds history. Agents read and copy whatever sits in the tree.", top(stray, 10));
    },
  },
  {
    id: "A4", layer: "architecture", title: "No god files",
    run(c) {
      const big = c.code.map((f) => ({ f, n: c.lines(f) })).filter((x) => x.n > 800).sort((a, b) => b.n - a.n);
      if (!big.length) return r(PASS, "No code file over 800 lines.", "");
      return r(big.length > 5 ? FAIL : WARN, `${big.length} code file(s) over 800 lines.`, "Split by owner: one module per piece of state or job. Large files hide which example to copy and cost context to read.", top(big, 8).map((x) => `${x.f}: ${x.n} lines`));
    },
  },

  // ---- Layer 2: checks ----
  {
    id: "C1", layer: "checks", title: "A linter is configured",
    run(c) {
      const found = c.files.filter((f) => /(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?|biome\.jsonc?|oxlintrc\.json|\.oxlintrc\.json|ruff\.toml|\.ruff\.toml|\.golangci\.ya?ml|clippy\.toml|\.rubocop\.yml|\.swiftlint\.yml|detekt\.yml|\.stylelintrc(\.[a-z]+)?|stylelint\.config\.[cm]?js)$/.test(f) && !isTestOrFixture(f));
      const pyproject = c.read("pyproject.toml");
      if (/\[tool\.(ruff|pylint|flake8)/.test(pyproject)) found.push("pyproject.toml");
      if (c.pkg?.eslintConfig) found.push("package.json#eslintConfig");
      if (found.length) return r(PASS, `Lint config: ${top(found, 3).join(", ")}.`, "");
      return r(FAIL, "No linter config found.", "Add a linter. It is the cheapest place to put a rule whose error message names the fix.");
    },
  },
  {
    id: "C2", layer: "checks", title: "Strict type checking",
    run(c) {
      const ts = c.find(/(^|\/)tsconfig(\.[a-z]+)?\.json$/).filter((f) => !isTestOrFixture(f));
      if (ts.length) {
        const strict = ts.some((f) => /"strict"\s*:\s*true/.test(c.read(f)));
        return strict ? r(PASS, "TypeScript strict mode on.", "") : r(WARN, "tsconfig without \"strict\": true.", "Turn on strict so illegal states can't be written.", ts);
      }
      const py = c.code.some((f) => f.endsWith(".py"));
      if (py) {
        const typed = /\[tool\.(mypy|pyright)\]/.test(c.read("pyproject.toml")) || c.files.some((f) => /(^|\/)(mypy\.ini|pyrightconfig\.json|\.mypy\.ini)$/.test(f));
        return typed ? r(PASS, "Python type checker configured.", "") : r(WARN, "Python without mypy/pyright.", "Add a type checker in CI.");
      }
      if (c.code.some((f) => /\.(go|rs|java|kt|swift|cs|scala)$/.test(f))) return r(PASS, "Statically typed language.", "");
      if (c.code.some((f) => /\.(m?js|cjs|jsx)$/.test(f))) return r(WARN, "Plain JavaScript without a type checker.", "Add tsconfig with checkJs + strict, or migrate hot paths to TypeScript.");
      return r(PASS, "No code needing a type checker.", "");
    },
  },
  {
    id: "C3", layer: "checks", title: "Repo-specific rules are encoded",
    run(c) {
      const signals = [];
      for (const f of c.files) {
        if (isTestOrFixture(f)) continue;
        if (/(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?|biome\.jsonc?)$/.test(f) && /no-restricted-(syntax|imports|globals)|noRestrictedImports|plugins\s*:\s*\{[^}]*local/.test(c.read(f))) signals.push(`${f}: restricted patterns`);
        if (/(^|\/)(eslint-plugin[^/]*|lint-rules?|custom-rules?|guardrails?)(\/|\.m?[jt]s$)/i.test(f)) signals.push(f);
        if (/(^|\/)scripts\/(checks?|lint)[-/]?[^/]*\.(m?[jt]s|py|sh)$/i.test(f)) signals.push(f);
        if (f === "pyproject.toml" && /banned-api|flake8-tidy-imports/.test(c.read(f))) signals.push("pyproject.toml: banned-api");
        if (/(^|\/)\.semgrep(\.ya?ml|\/)/.test(f) || /(^|\/)depcruise|\.dependency-cruiser/.test(f)) signals.push(f);
      }
      const uniq = [...new Set(signals)];
      if (uniq.length) return r(PASS, `${uniq.length} repo-specific rule source(s).`, "", top(uniq, 8));
      return r(WARN, "Only generic lint. The mistakes agents repeat in this repo aren't encoded.", "Level 2: turn each mistake made twice into a lint/check whose error message names the fix, with a good and a bad fixture.");
    },
  },
  {
    id: "C4", layer: "checks", title: "CI runs the checks",
    run(c) {
      const ci = c.files.filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$|^\.gitlab-ci\.yml$|^\.circleci\/config\.yml$|^azure-pipelines\.yml$|^bitbucket-pipelines\.yml$|^\.buildkite\//.test(f));
      if (!ci.length) return r(FAIL, "No CI config.", "Run the same lint/type/test command in CI that agents run locally, so nothing merges red.");
      const runs = ci.some((f) => /\b(lint|test|check|tsc|typecheck|vitest|jest|pytest|cargo (test|clippy)|go (test|vet))\b/i.test(c.read(f)));
      return runs ? r(PASS, `CI: ${top(ci, 3).join(", ")}.`, "") : r(WARN, "CI exists but doesn't visibly run lint/tests.", "Add lint, typecheck and tests to CI.", ci);
    },
  },
  {
    id: "C5", layer: "checks", title: "Checks have good + bad fixtures",
    run(c) {
      const fx = c.files.filter((f) => /(^|\/)(fixtures?|__fixtures__|testdata)\//i.test(f) || /(^|\/)(good|bad|valid|invalid|pass|fail)[-_.][^/]+$/i.test(f) || /RuleTester/.test(f));
      const ruleTester = c.files.some((f) => /\.(test|spec)\.[cm]?[jt]s$/.test(f) && /RuleTester|bad fixture|good fixture/i.test(c.read(f))) ||
        c.files.some((f) => /\.([cm]?[jt]s|py)$/.test(f) && !isTestOrFixture(f) && /fixtures\s*:\s*\{/.test(c.read(f))) ||
        /--self-test/.test(JSON.stringify(c.pkg?.scripts || {}));
      if (fx.length || ruleTester) return r(PASS, `${fx.length} fixture file(s)${ruleTester ? ", rule tests found" : ""}.`, "");
      return r(WARN, "No check fixtures found.", "Each custom check needs a bad fixture it fails on (ideally a real past mistake) and a good one it passes. A check never seen failing may not work.");
    },
  },

  {
    id: "C6", layer: "checks", title: "A gate at the irreversible step",
    run(c) {
      const g = c.files.filter((f) => /^(\.githooks|\.husky|githooks|hooks\/git)\/(pre-commit|pre-push)$|^\.pre-commit-config\.ya?ml$|^\.?lefthook\.ya?ml$/.test(f));
      if (c.pkg?.["simple-git-hooks"] || c.pkg?.husky) g.push("package.json");
      if (g.length) return r(PASS, `Local gate: ${top(g, 3).join(", ")}.`, "");
      return r(WARN, "No pre-commit/pre-push gate.", "Run the checks where mistakes become irreversible (pre-push to the deploy branch, pre-release, pre-spend), for agents and humans alike. Count only what the change adds, so an old red baseline doesn't block adoption.");
    },
  },

  // ---- Layer 3: verification ----
  {
    id: "V1", layer: "verification", title: "Behaviour tests exist and run",
    run(c) {
      const tests = c.files.filter((f) => /\.(test|spec)\.[a-z]+$/i.test(f) || /(^|\/)test_[^/]+\.py$/.test(f) || /_test\.(go|py)$/.test(f) || /^tests?\/.+\.(py|rb|rs|[cm]?[jt]s)$/.test(f));
      const script = c.pkg?.scripts?.test && !/no test specified/.test(c.pkg.scripts.test);
      const other = c.has("pyproject.toml") || c.has("go.mod") || c.has("Cargo.toml") || c.has("Makefile");
      if (tests.length && (script || other || !c.pkg)) return r(PASS, `${tests.length} test file(s).`, "");
      if (tests.length) return r(WARN, `${tests.length} test file(s) but no \`test\` script.`, "Add one test command agents and CI both run.");
      return r(FAIL, "No tests.", "Add behaviour tests for the flows users touch. Test what users see, not internals.");
    },
  },
  {
    id: "V2", layer: "verification", title: "Project verification skill",
    run(c) {
      const v = c.files.filter((f) => /^(\.claude|\.cursor|\.agents|\.codex|skills)\/(skills\/)?verify[^/]*\/SKILL\.md$/i.test(f));
      if (v.length) return r(PASS, `Verify skill: ${v.join(", ")}.`, "");
      return r(WARN, "No verify-<repo> skill.", "Level 3: a skill with Launch / Doctor / Drive / Evidence / Cleanup steps so any agent can drive the real app and capture proof. See templates/verify-skill/.");
    },
  },
  {
    id: "V3", layer: "verification", title: "Feature maps, ≤50 lines each",
    run(c) {
      const maps = c.md.filter((f) => /(^|\/)features?\/[^/]+\.md$/i.test(f) && !/(^|\/)templates?\//.test(f));
      if (!maps.length) return r(WARN, "No feature maps.", "One ≤50-line file per feature area: Sub-features · How to get to it · Driving it · Gotchas. Agents open only the file matching their diff.");
      const long = maps.filter((f) => c.lines(f) > 50);
      if (long.length) return r(WARN, `${long.length}/${maps.length} feature map(s) over 50 lines.`, "Trim to the four sections; move history to git.", long.map((f) => `${f}: ${c.lines(f)} lines`));
      return r(PASS, `${maps.length} feature map(s), all ≤50 lines.`, "");
    },
  },
  {
    id: "V4", layer: "verification", title: "A driver for the real thing",
    run(c) {
      const cfg = c.files.filter((f) => /(^|\/)(playwright|cypress|wdio|puppeteer|detox)\.config\.[a-z]+$|(^|\/)control-[^/]+$|(^|\/)scripts\/(verify|drive|smoke|e2e)[^/]*$/i.test(f) && !isTestOrFixture(f));
      const deps = { ...(c.pkg?.dependencies || {}), ...(c.pkg?.devDependencies || {}) };
      const dep = ["@playwright/test", "playwright", "puppeteer", "cypress", "webdriverio", "detox"].filter((d) => deps[d]);
      if (cfg.length || dep.length) return r(PASS, `Driver: ${[...cfg, ...dep].slice(0, 3).join(", ")}.`, "");
      return r(WARN, "No runtime driver (Playwright/CDP/CLI) found.", "Give agents hands and eyes: a small CLI with doctor, snapshot, screenshot, wait-settle. Proof beats a green build.");
    },
  },

  // ---- workflow ----
  {
    id: "W1", layer: "workflow", title: "Worker brief for spawned agents",
    run(c) {
      const w = c.files.filter((f) => /(^|\/)worker\.md$/i.test(f) && !/(^|\/)templates?\//.test(f));
      if (w.length) return r(PASS, `Worker brief: ${w.join(", ")}.`, "");
      return r(WARN, "No worker.md.", "Every spawned agent's first line: \"Read <path>/worker.md first.\" It holds goal + finish condition, branch rules, how to verify, report format. See templates/worker.md.");
    },
  },
  {
    id: "W2", layer: "workflow", title: "Hooks are plumbing, not nagging",
    run(c) {
      const settings = [".claude/settings.json"].filter(c.has);
      if (!settings.length) return r(PASS, "No committed Claude hooks.", "");
      let cfg = {};
      try { cfg = JSON.parse(c.read(settings[0])); } catch { return r(WARN, ".claude/settings.json is not valid JSON.", "Fix the JSON."); }
      const hooks = cfg.hooks || {};
      const cmds = [];
      for (const [event, groups] of Object.entries(hooks)) for (const g of groups || []) for (const h of g.hooks || []) cmds.push({ event, cmd: h.command || "" });
      const nag = [];
      for (const h of cmds) {
        const script = (h.cmd.match(/[\w./\\-]+\.(m?js|cjs|sh|py|ps1|ts)/) || [])[0];
        const rel = script ? script.replace(/^\$CLAUDE_PROJECT_DIR\/?|^"?\.\//, "").replace(/\\/g, "/") : null;
        const body = rel && c.has(rel) ? c.read(rel) : h.cmd;
        const gate = /(must|have to|until).{0,40}\bread\b|\bnot (been )?read\b|read.{0,30}first|read[-_ ]?gate/i.test(body) && /deny|block|exit\s*\(?\s*2|permissionDecision/i.test(body);
        const stopBlock = h.event === "Stop" && /"?decision"?\s*:\s*["']block|exit\s*\(?\s*2/i.test(body);
        if (gate) nag.push(`${h.event}: read-gate (${rel || h.cmd.slice(0, 50)})`);
        else if (stopBlock) nag.push(`Stop: blocks to demand paperwork (${rel || h.cmd.slice(0, 50)})`);
      }
      const items = cmds.map((h) => `${h.event}: ${h.cmd.slice(0, 80)}`);
      if (nag.length) return r(WARN, `${nag.length} gate/nag hook(s). A read-gate proves a file was opened, not that it changed a decision.`, "Keep plumbing (thin index injection, auto-index, run-the-linter-on-edit). Replace read-gates with checks whose error names the fix.", nag);
      if (cmds.length > 5) return r(WARN, `${cmds.length} hooks.`, "Each hook costs latency and context. Keep the few that run deterministic checks or plumbing.", items);
      return r(PASS, `${cmds.length} hook(s), none gate on reading.`, "", items);
    },
  },
  {
    id: "W5", layer: "workflow", title: "Edit hooks also see shell writes",
    run(c) {
      if (!c.has(".claude/settings.json")) return r(PASS, "No committed Claude hooks.", "");
      let cfg = {};
      try { cfg = JSON.parse(c.read(".claude/settings.json")); } catch { return r(PASS, "Unparseable settings (see W2).", ""); }
      const blind = [];
      for (const ev of ["PreToolUse", "PostToolUse"]) {
        for (const g of cfg.hooks?.[ev] || []) {
          const m = g.matcher ?? "";
          if (/Edit|Write/.test(m) && !/Bash|\*/.test(m)) blind.push(`${ev} matcher "${m}"`);
        }
      }
      if (!blind.length) return r(PASS, "Edit-time hooks cover shell writes (or none exist).", "");
      return r(WARN, `${blind.length} hook(s) match Edit/Write only. Agents also write files with Bash (heredoc, sed, cp); one repo's lint hook fired 0 times in 141 such writes.`, "Add Bash to the matcher and check the files the command touched, or move the check to a git hook / CI.", blind);
    },
  },
  {
    id: "W3", layer: "workflow", title: "Decisions are logged where agents find them",
    run(c) {
      const d = c.files.filter((f) => /(^|\/)decisions?\.(tsv|csv|md)$|(^|\/)(adr|adrs|decisions)\/[^/]+\.md$|decision[-_ ]log\.md$/i.test(f) && !/(^|\/)templates?\//.test(f));
      if (d.length) return r(PASS, `Decision record(s): ${top(d, 3).join(", ")}.`, "");
      return r(WARN, "No decision log.", "Short, dated decision records steer agents hard (they found and respected a locked decision 6/6 times in one ablation). Keep them one line each; mark user-locked ones.");
    },
  },
  {
    id: "W4", layer: "workflow", title: "Many docs → one thin index",
    run(c) {
      const docs = c.md.filter((f) => AGENT_DOC_DIR.test(f) && !isTestOrFixture(f));
      if (docs.length <= 12) return r(PASS, `${docs.length} agent-facing doc(s); an index isn't needed yet.`, "");
      const idx = c.files.filter((f) => /(^|\/)(index|_index|map|toc)\.md$/i.test(f) && AGENT_DOC_DIR.test(f));
      if (idx.length) return r(PASS, `${docs.length} docs, index: ${top(idx, 2).join(", ")}.`, "");
      return r(WARN, `${docs.length} agent-facing docs and no index.`, "Inject a bare list of links at session start (no content, no summaries) and regenerate it on change. See templates/hooks/.");
    },
  },
];

// ---------- scoring ----------

export function audit(root) {
  const c = makeCtx(resolve(root));
  const results = CHECKS.map((ch) => {
    let res;
    try { res = ch.run(c); } catch (e) { res = r(WARN, `check crashed: ${e.message}`, ""); }
    return { id: ch.id, layer: ch.layer, title: ch.title, ...res };
  });
  const layers = {};
  for (const key of Object.keys(LAYERS)) {
    const rs = results.filter((x) => x.layer === key);
    const pts = rs.reduce((s, x) => s + (x.status === PASS ? 2 : x.status === WARN ? 1 : 0), 0);
    layers[key] = { label: LAYERS[key], score: rs.length ? Math.round((pts / (rs.length * 2)) * 100) : 100, checks: rs.length };
  }
  const level = recommend(layers, results);
  return { root: c.root, files: c.files.length, results, layers, level };
}

export function recommend(layers, results) {
  const failed = (layer) => results.some((x) => x.layer === layer && x.status === FAIL);
  const reasons = [];
  let n;
  if (failed("prose") || failed("architecture") || layers.prose.score < 60 || layers.architecture.score < 60) {
    n = 1; reasons.push("Prose or structure is the bottleneck: tidy before adding tooling.");
  } else if (failed("checks") || layers.checks.score < 70) {
    n = 2; reasons.push("Rules live in prose more than in checks.");
  } else if (failed("verification") || layers.verification.score < 70 || layers.workflow.score < 60) {
    n = 3; reasons.push("Checks are in place; agents can't yet prove behaviour on the real thing.");
  } else {
    n = 4; reasons.push("Foundations are in place: measure what your docs add, prune the rest, keep the loop running.");
  }
  return { ...LEVELS[n], reasons };
}

// ---------- output ----------

const ICON = { pass: "✓", warn: "!", fail: "✗" };

function bar(score) {
  const n = Math.round(score / 10);
  return "█".repeat(n) + "░".repeat(10 - n);
}

export function toText(rep, { verbose = false } = {}) {
  const out = [];
  out.push(`file-structure-audit · ${rep.root} (${rep.files} files)`, "");
  for (const l of Object.values(rep.layers)) out.push(`  ${bar(l.score)} ${String(l.score).padStart(3)}%  ${l.label}`);
  out.push("");
  for (const x of rep.results) {
    if (x.status === PASS && !verbose) continue;
    out.push(`${ICON[x.status]} ${x.id} ${x.title}: ${x.detail}`);
    if (x.fix) out.push(`    fix: ${x.fix}`);
    for (const it of x.items.slice(0, 10)) out.push(`    - ${it}`);
  }
  const passed = rep.results.filter((x) => x.status === PASS).length;
  out.push("", `${passed}/${rep.results.length} checks pass.`);
  out.push(`Recommended: Level ${rep.level.n} · ${rep.level.name} (${rep.level.effort}) → ${rep.level.doc}`);
  for (const why of rep.level.reasons) out.push(`  ${why}`);
  return out.join("\n");
}

export function toMarkdown(rep) {
  const out = ["# File structure audit", "", `Repo: \`${rep.root}\` · ${rep.files} files`, "", "| Layer | Score |", "|---|---|"];
  for (const l of Object.values(rep.layers)) out.push(`| ${l.label} | ${l.score}% |`);
  out.push("", `**Recommended: Level ${rep.level.n} · ${rep.level.name}** (${rep.level.effort}). ${rep.level.reasons.join(" ")} See \`${rep.level.doc}\`.`, "");
  out.push("| | Check | Finding | Fix |", "|---|---|---|---|");
  for (const x of rep.results) out.push(`| ${ICON[x.status]} | ${x.id} ${x.title} | ${x.detail.replace(/\|/g, "\\|")} | ${(x.fix || "").replace(/\|/g, "\\|")} |`);
  const withItems = rep.results.filter((x) => x.status !== PASS && x.items.length);
  if (withItems.length) {
    out.push("", "## Evidence");
    for (const x of withItems) {
      out.push("", `**${x.id} ${x.title}**`, "");
      for (const it of x.items.slice(0, 15)) out.push(`- \`${it}\``);
    }
  }
  return out.join("\n") + "\n";
}

// ---------- CLI ----------

function main(argv) {
  const args = argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    console.log(`Usage: file-structure-audit [path] [--json] [--md <file>] [--verbose] [--strict]

  path        repo to audit (default: current directory)
  --json      print the full report as JSON
  --md FILE   also write a markdown report to FILE
  --verbose   list passing checks too
  --strict    exit 1 if any check fails`);
    return 0;
  }
  const mdIdx = args.indexOf("--md");
  const mdFile = mdIdx >= 0 ? args[mdIdx + 1] : null;
  const path = args.find((a, i) => !a.startsWith("--") && (mdIdx < 0 || i !== mdIdx + 1)) || ".";
  if (!existsSync(path)) { console.error(`No such path: ${path}`); return 2; }
  const rep = audit(path);
  if (args.includes("--json")) console.log(JSON.stringify(rep, null, 2));
  else console.log(toText(rep, { verbose: args.includes("--verbose") }));
  if (mdFile) writeFileSync(mdFile, toMarkdown(rep));
  if (args.includes("--strict") && rep.results.some((x) => x.status === FAIL)) return 1;
  return 0;
}

let invoked = "";
try { invoked = process.argv[1] ? realpathSync(process.argv[1]) : ""; } catch { /* not a file */ }
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv);
