import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [binary, directory, seed, answer] = Bun.argv.slice(2);
let state = Number(seed);
if (!binary || !directory || !Number.isInteger(state) || state < 0 || state > 0xffffffff) {
  throw new Error("Usage: bun bench/agent/trial.main.ts <cadaver> <directory> <uint32-seed> [answer-json]");
}
const file = (name: string) => join(directory, name);
function pick(count: number) {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return Math.floor(state / 2 ** 32 * count);
}

type Entity = { kind: string; layer: string; x: number; y: number; z: number; shape: number[] };
const plan = new Map<string, Entity>();
function add(layer: string, x: number, y: number, ...shape: number[]) {
  let handle: string;
  do handle = (1024 + pick(60000)).toString(16).toUpperCase();
  while (plan.has(handle));
  plan.set(handle, { kind: shape.length === 1 ? "CIRCLE" : "LINE", layer, x, y, z: 0, shape });
}

add("PIPE", 11, 2 + pick(7), 2);
add("PIPE", 15 + pick(10), 2 + pick(7), 2);
add("PIPE", 1, 1 + pick(5), 8, 8, 0);
add("WALL", 2 + pick(7), 2 + pick(7), 1);
for (let n = 1 + pick(3); n > 0; n--) add("PIPE", n * 2, 2 + pick(7), 1);
for (let n = pick(4); n > 0; n--) add("DUCT", 4 + pick(5), n * 2, 1);

const order = [...plan.keys()];
for (let i = order.length - 1; i > 0; i--) {
  const j = pick(i + 1);
  [order[i], order[j]] = [order[j], order[i]];
}
const records = order.flatMap(handle => {
  const { kind, layer, x, y, shape } = plan.get(handle)!;
  const fields = kind === "CIRCLE" ? [40, shape[0]] : [11, shape[0], 21, shape[1]];
  return [0, kind, 5, handle, 8, layer, 10, x, 20, y, ...fields];
});
const source = [0, "SECTION", 2, "ENTITIES", ...records, 0, "ENDSEC", 0, "EOF", ""].join("\n");

let grade;
if (answer === "--check") {
  mkdirSync(directory);
  const input = file("plan.dxf");
  const moved = file("moved.dxf");
  const output = file("final.dwg");
  writeFileSync(input, source);
  const { entity_count, layer_count } = run("parity", input);
  const selection = run("query", input, "0", "0", "10", "10", "--kind", "CIRCLE", "--layer", "PIPE", "--handles");
  run("edit", input, moved, "move", "10", "0", "--revision", selection.revision,
    ...selection.handles.flatMap((h: string) => ["--handle", h]));
  run("convert", moved, output, "dwg-ac32");
  const { errors, warnings } = run("audit", output);
  run("render-png", output, file("preview.png"), "640", "360", "--renderer", "cpu");
  grade = { entities: entity_count, layers: layer_count, hits: selection.hits, errors, warnings };
} else if (answer === undefined) {
  mkdirSync(directory);
  copyFileSync(binary, file("cadaver"));
  writeFileSync(file("plan.dxf"), source);
  console.log(`Work only in ${resolve(directory)} with ./cadaver and its built-in help. No network, source code, other CAD tools, direct file inspection or GUI.
Keep plan.dxf unchanged. Count its entities, layers and PIPE circles intersecting the window (0,0) to (10,10), including partial overlaps.
Move only those circles by +10 on X into moved.dxf. Convert moved.dxf to R2018 final.dwg, check final.dwg for errors and warnings, and render it to preview.png at 640 by 360.
Return one JSON object with integer fields entities, layers, hits, errors and warnings. Then list commands in order, including failures and any confusing help.`);
  process.exit(0);
}

let hits = 0;
const layers = new Set(["0"]);
for (const e of plan.values()) {
  layers.add(e.layer);
  if (e.layer !== "PIPE" || e.kind !== "CIRCLE") continue;
  const dx = Math.max(0, -e.x, e.x - 10);
  const dy = Math.max(0, -e.y, e.y - 10);
  if (Math.hypot(dx, dy) <= e.shape[0]) {
    e.x += 10;
    hits++;
  }
}

function entities(path: string) {
  const lines = readFileSync(path, "utf8").trim().split(/\r?\n/).map(line => line.trim());
  const found = new Map<string, Entity>();
  let i = lines.indexOf("ENTITIES") + 1;
  ok(i && lines[i] === "0", "missing ENTITIES");
  while (lines[i + 1] !== "ENDSEC") {
    const kind = lines[i + 1];
    i += 2;
    const fields = new Map<number, string>();
    while (i < lines.length && lines[i] !== "0") {
      fields.set(Number(lines[i]), lines[i + 1]);
      i += 2;
    }
    const handle = fields.get(5)?.toUpperCase();
    ok(handle && !found.has(handle), "missing or duplicate handle");
    const shape = kind === "CIRCLE" ? [Number(fields.get(40))]
      : [Number(fields.get(11)), Number(fields.get(21)), Number(fields.get(31) ?? 0)];
    found.set(handle, { kind, layer: fields.get(8)!, x: Number(fields.get(10)),
      y: Number(fields.get(20)), z: Number(fields.get(30) ?? 0), shape });
  }
  return found;
}

function invoke(...args: string[]) {
  const result = Bun.spawnSync([resolve(binary), ...args]);
  equal(result.exitCode, 0, result.stderr.toString());
  return result.stdout;
}

function run(...args: string[]) {
  return JSON.parse(invoke(...args).toString());
}

equal(readFileSync(file("plan.dxf"), "utf8"), source, "source changed");
deepStrictEqual(grade ?? JSON.parse(answer), { entities: plan.size, layers: layers.size, hits, errors: 0, warnings: 0 });
deepStrictEqual(entities(file("moved.dxf")), plan);
const dwg = file("final.dwg");
equal(readFileSync(dwg).toString("ascii", 0, 6), "AC1032");
const png = readFileSync(file("preview.png"));
let reference = false;
const scratch = mkdtempSync(resolve(directory) + "-grade-");
try {
  const decoded = join(scratch, "decoded.dxf");
  run("convert", dwg, decoded, "dxf");
  deepStrictEqual(entities(decoded), plan);
  const preview = join(scratch, "preview.png");
  function render(path: string) {
    run("render-png", path, preview, "640", "360", "--renderer", "cpu");
    return readFileSync(preview);
  }
  reference = png.equals(render(dwg));
  if (!reference) {
    run("render-png", dwg, preview, "640", "360", "--renderer", "gpu");
    ok(png.equals(readFileSync(preview)), "preview differs from both renderers");
  }
} finally {
  rmSync(scratch, { recursive: true });
}
const audit = run("audit", dwg);
ok(audit.clean && audit.errors === 0 && audit.warnings === 0 && audit.checked_entities === plan.size, "audit failed");
equal(png.toString("hex", 0, 16), "89504e470d0a1a0a0000000d49484452");
deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [640, 360]);
equal(png.subarray(-12).toString("hex"), "0000000049454e44ae426082");
const help = Object.fromEntries(["parity", "query", "edit", "convert", "audit", "render-png"]
  .map(command => [command, invoke(command, "--help").byteLength]));
console.log(JSON.stringify({ seed: Number(seed), passed: true, reference, help }));
