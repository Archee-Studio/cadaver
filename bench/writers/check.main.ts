import { deepStrictEqual, equal } from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [cli = "cadaver", reader = "dwgread"] = Bun.argv.slice(2);
for (const tool of [cli, reader]) {
  if (!Bun.which(tool)) {
    console.log(JSON.stringify({ error: "Executable not found", tool }));
    process.exit(2);
  }
}

const versions = {
  r10: "AC1006", r11: "AC1009", r12: "AC1009", r13: "AC1012", r14: "AC1014",
  ac15: "AC1015", ac18: "AC1018", ac21: "AC1021", ac24: "AC1024", ac27: "AC1027", ac32: "AC1032",
};
const variables = new Map([["r10", 158], ["r11", 204], ["r12", 205]]);
const source = [
  0, "SECTION", 2, "ENTITIES",
  0, "LINE", 5, "100", 8, 0, 10, 1, 20, 2, 11, 3, 21, 4,
  0, "CIRCLE", 5, "101", 8, 0, 10, 5, 20, 5, 40, 2,
  0, "SOLID", 5, "102", 8, 0, 10, 0, 20, 0, 11, 3, 21, 0, 12, 0, 22, 2, 13, 3, 23, 2,
  0, "ENDSEC", 0, "EOF", "",
].join("\n");
const line = [1, 2, 0, 3, 4, 0];
const cases: Record<string, number[][]> = {
  convert: [line],
  "move 5 0": [[6, 2, 0, 8, 4, 0]],
  "copy 10 0": [line, [11, 2, 0, 13, 4, 0]],
  "rotate 0 0 90": [[-2, 1, 0, -4, 3, 0]],
  "rotate3d 0 0 0 0 1 0 90": [[0, 2, -1, 0, 4, -3]],
  "mirror 0 0 1 1": [[2, 1, 0, 4, 3, 0]],
  "scale 0 0 2": [[2, 4, 0, 6, 8, 0]],
  delete: [],
  explode: [line, [0, 0, 0, 3, 0, 0], [3, 0, 0, 3, 2, 0], [3, 2, 0, 0, 2, 0], [0, 2, 0, 0, 0, 0]],
};

function run(...args: string[]) {
  const result = Bun.spawnSync(args, { timeout: 15000 });
  if (!result.success) throw new Error(result.stderr.toString().trim() || String(result.signalCode ?? result.exitCode));
  return JSON.parse(result.stdout.toString());
}

function geometry(file: string, version: string, lines: number[][], handles: string[], solid: boolean) {
  const drawing = run(reader, "-O", "minJSON", file);
  equal(drawing.FILEHEADER.version, version);
  const actual = new Map<string, number[]>();
  let circles = 0, solids = 0;
  for (const item of drawing.OBJECTS) {
    switch (item.entity) {
      case undefined: case "BLOCK": case "ENDBLK": break;
      case "LINE": {
        const handle = item.handle[2].toString(16).toUpperCase();
        equal(actual.has(handle), false, `Duplicate line ${handle}`);
        actual.set(handle, [...item.start, ...item.end].map(n => Math.abs(n) < 1e-8 ? 0 : Number(n.toFixed(8))));
        break;
      }
      case "CIRCLE":
        circles++;
        equal(item.handle[2], 0x101);
        deepStrictEqual(item.center, item.center.length === 2 ? [5, 5] : [5, 5, 0]);
        equal(item.radius, 2);
        break;
      case "SOLID":
        solids++;
        equal(item.handle[2], 0x102);
        deepStrictEqual([item.corner1, item.corner2, item.corner3, item.corner4], [[0, 0], [3, 0], [0, 2], [3, 2]]);
        break;
      default: throw new Error(`Unexpected entity ${item.entity}`);
    }
  }
  equal(handles.length, lines.length);
  deepStrictEqual(actual, new Map(handles.map((h, i) => [h, lines[i]])));
  equal(circles, 1);
  equal(solids, Number(solid));
}

const dir = mkdtempSync(join(tmpdir(), "cadaver-"));
const dxf = join(dir, "plan.dxf");
const failures = [];
let passed = 0;
try {
  writeFileSync(dxf, source);
  for (const [format, version] of Object.entries(versions)) {
    const input = join(dir, `${format}.dwg`);
    for (const [command, lines] of Object.entries(cases)) {
      const [op, ...args] = command.split(" ");
      const solid = op !== "explode";
      const count = lines.length + 1 + Number(solid);
      const file = op === "convert" ? input : join(dir, `${format}-${op}.dwg`);
      let handles = ["100"];
      let stage = op;
      try {
        if (op === "convert") {
          run(cli, "convert", dxf, input, "dwg-" + format);
        } else {
          const edit = run(cli, "edit", input, file, op, ...args, "--kind", solid ? "LINE" : "SOLID");
          equal(edit.selected, 1);
          equal(edit.changes.length, 1);
          const [change] = edit.changes;
          equal(change.handle, solid ? "100" : "102");
          if (op === "copy" || op === "explode") handles.push(...change.new_handles);
          else if (op === "delete") {
            deepStrictEqual(change.new_handles, []);
            handles = [];
          }
          else deepStrictEqual(change.new_handles, handles);
        }
        const header = readFileSync(file);
        equal(header.toString("ascii", 0, 6), version);
        if (variables.has(format)) equal(header.readUInt16LE(17), variables.get(format));
        stage = "query";
        const selection = run(cli, stage, file, "-100", "-100", "100", "100", "--kind", "LINE", "--handles");
        deepStrictEqual(selection.handles.sort(), [...handles].sort());
        equal(selection.hits, handles.length);
        equal(selection.revision.split("-")[0], String(header.length));
        stage = "parity";
        const draw = run(cli, stage, file);
        equal(draw.version, version);
        equal(draw.entity_count, count);
        equal(draw.by_kind.LINE ?? 0, lines.length);
        equal(draw.by_kind.CIRCLE, 1);
        equal(draw.by_kind.SOLID ?? 0, Number(solid));
        equal(draw.line_coord_sum, lines.flat().reduce((sum, n) => sum + n, 0));
        equal(draw.circle_sum, 12);
        stage = "audit";
        const audit = run(cli, stage, file);
        equal(audit.checked_entities, count);
        equal(audit.clean, true);
        equal(audit.errors, 0);
        equal(audit.warnings, 0);
        stage = "dwgread";
        geometry(file, version, lines, handles, solid);
        passed++;
      } catch (error) {
        failures.push({ format, command, stage, error: String(error).slice(0, 500) });
      }
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify({ passed, failed: failures.length, failures }));
if (failures.length) process.exitCode = 1;
