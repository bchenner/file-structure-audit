// Example rules. Replace them with your repo's repeated mistakes: one rule per mistake class
// that happened at least twice, with the real bad code as the bad fixture.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const retired = JSON.parse(readFileSync(join(here, "retired.json"), "utf8"));
const UI = /\.(jsx|tsx|vue|svelte|html)$/;

export default [
  {
    id: "no-native-select",
    include: UI,
    exclude: /components\/ui\//,
    pattern: /<select[\s>]/,
    message: "Use <FilterMenu> (src/components/ui/filter-menu.tsx) for toolbar filters, <Select> (src/components/ui/select.tsx) in forms.",
    fixtures: {
      bad: "<select value={brand} onChange={setBrand}>{opts}</select>",
      good: `<FilterMenu label="Brand" options={opts} value={brand} onChange={setBrand} />`,
    },
  },
  {
    id: "no-sort-dropdown",
    include: UI,
    test: (text) => text.split(/\r?\n/).flatMap((l, i) => (/<(Select|FilterMenu)\b[^>]*(label|aria-label)="(Sort|Sort by|Order|Order by)"/.test(l) ? [{ line: i + 1, text: l }] : [])),
    message: "Make it a <Table> and sort by clicking headers (TableHead onSort); don't add a separate sort control.",
    fixtures: {
      bad: `<Select label="Sort by" options={["Newest", "Amount"]} />`,
      good: `<TableHead onSort={() => setSort("amount")}>Amount</TableHead>`,
    },
  },
  {
    id: "retired-terms",
    pattern: new RegExp(`\\b(${retired.map((t) => t.term).join("|")})\\b`, "i"),
    exclude: /(^|\/)(retired\.json|rules\.mjs|CHANGELOG\.md)$/,
    message: `Retired term. Use: ${retired.map((t) => `${t.term} → ${t.use}`).join("; ")} (templates/checks/retired.json).`,
    fixtures: { file: "page.tsx", bad: "<h2>IP whitelist</h2>", good: "<h2>IP allowlist</h2>" },
  },
  {
    id: "no-workaround-comment",
    include: /\.([cm]?[jt]sx?|py|go|rs)$/,
    pattern: /(\/\/|#)\s*(HACK|WORKAROUND|KLUDGE)\b/,
    message: "A workaround comment is a permission slip to repeat it. Fix the root cause, or add `check-allow: no-workaround-comment <reason> <expires>`.",
    fixtures: { file: "a.ts", bad: "// HACK: retry twice because the cache is stale", good: "await cache.refresh();" },
  },
];
