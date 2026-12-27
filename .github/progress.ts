import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const total = 488;
const header = "rust\tlines\tstate\tblood\tproof\topen";
const meaning = {
  done: "compared with acadrust, nothing known to be open",
  partial: "compared in part, the open part is named",
  built: "written in Blood, no comparison on record",
  missing: "not written",
  skipped: "nothing to port",
};
type State = keyof typeof meaning;
type Row = { rust: string; lines: number; state: State; blood: string[]; proof: string; open: string };

function parse() {
  const [first, ...body] = readFileSync(join(root, "docs/port.tsv"), "utf8").trimEnd().split("\n");
  const problems: string[] = [];
  if (first !== header) problems.push("docs/port.tsv has the wrong header");
  const rows: Row[] = [];
  for (const text of body) {
    const [rust = "", lines = "", state = "", blood = "", proof = "", open = "", ...rest] = text.split("\t");
    const row = { rust, lines: Number(lines), state: state as State, blood: blood.split(" ").filter(Boolean), proof, open };
    const bad = (why: string) => problems.push(`docs/port.tsv: ${rust || "a row"} ${why}`);
    if (rest.length > 0 || !/^\d+$/.test(lines)) bad("needs six columns, with a line count in the second");
    if (!Object.hasOwn(meaning, state)) bad(`has the unknown state ${state}`);
    const last = rows.at(-1);
    if (last && last.rust >= rust) bad("is out of order or listed twice");
    for (const name of row.blood) {
      const [pkg, file] = name.split("/");
      if (!existsSync(join(root, pkg === "app" ? "app" : `pkg/${pkg}`, `${file}.blood`))) bad(`names ${name}, which does not exist`);
    }
    if (["done", "partial", "built"].includes(state) && row.blood.length === 0) bad("needs its Blood modules");
    if (["done", "partial"].includes(state) && !proof) bad("needs the comparison that proves it");
    if (state === "done" && open) bad("is done but still names something open");
    if (state !== "done" && !open) bad("needs to say what is open");
    rows.push(row);
  }
  if (rows.length !== total) problems.push(`docs/port.tsv has ${rows.length} rows for ${total} Rust files`);
  return { rows, problems };
}

export const problems = () => parse().problems;

const area = ({ rust }: Row) => {
  if (rust.startsWith("classes/aec/")) return "civil and architecture";
  if (rust.startsWith("io/dwg/")) return "dwg";
  if (rust.startsWith("io/dxf/")) return "dxf";
  if (rust.startsWith("render/")) return "plot";
  if (rust.startsWith("entities/")) return "entities";
  return "everything else";
};

function table(title: string, groups: [string, Row[]][]) {
  console.log(`${title.padEnd(24)}${Object.keys(meaning).map((state) => state.padStart(9)).join("")}   done`);
  for (const [name, rows] of groups) {
    const counts = Object.keys(meaning).map((state) => rows.filter((row) => row.state === state).length);
    const needed = rows.filter((row) => row.state !== "skipped");
    const share = needed.length === 0 ? 0 : Math.round((100 * needed.filter((row) => row.state === "done").length) / needed.length);
    console.log(`${name.padEnd(24)}${counts.map((count) => String(count).padStart(9)).join("")}${`${share}%`.padStart(7)}`);
  }
}

if (import.meta.main) {
  const { rows, problems: found } = parse();
  if (found.length > 0) {
    console.error(found.join("\n"));
    process.exit(1);
  }
  const word = process.argv[2] ?? "";
  if (word) {
    const hits = rows.filter((row) => row.state === word || (!Object.hasOwn(meaning, word) && row.rust.includes(word)));
    for (const row of hits.sort((a, b) => b.lines - a.lines)) {
      console.log(`${row.state.padEnd(8)}${String(row.lines).padStart(6)}  ${row.rust}`);
      if (row.blood.length > 0) console.log(`${" ".repeat(16)}blood  ${row.blood.join(" ")}`);
      if (row.proof) console.log(`${" ".repeat(16)}proof  ${row.proof}`);
      if (row.open) console.log(`${" ".repeat(16)}open   ${row.open}`);
    }
    console.log(`${hits.length} files`);
  } else {
    const groups = new Map<string, Row[]>();
    for (const row of rows) groups.set(area(row), [...(groups.get(area(row)) ?? []), row]);
    table("acadrust files", [["all", rows], ...[...groups].sort((a, b) => b[1].length - a[1].length)]);
    console.log();
    for (const [state, text] of Object.entries(meaning)) console.log(`${state.padEnd(9)}${text}`);
  }
}
