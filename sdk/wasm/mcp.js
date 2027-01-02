#!/usr/bin/env node
import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import zlib from "node:zlib";
import { cadaver } from "./cadaver.js";

const file = process.argv[2];
if (!file || process.argv.length !== 3) throw new Error("Usage: cadaver-mcp drawing.dwg");
const load = path => readFile(new URL(path, import.meta.url));
const { version } = JSON.parse(await load("package.json"));
const engine = await cadaver(await load("cadaver.wasm"), { maxDrawings: 2, maxPixels: 2048 ** 2 });
const revisionOf = bytes => zlib.crc32 && `${bytes.length}-${zlib.crc32(bytes)}`;
let { doc, revision } = await readFile(file).then(bytes => ({
  doc: engine.open(bytes),
  revision: revisionOf(bytes),
}));
const numbers = (minItems, maxItems) => ({ type: "array", items: { type: "number" }, minItems, maxItems });
const point = numbers(3, 3);
const page = { offset: { type: "integer", minimum: 0 }, limit: { type: "integer", minimum: 1, maximum: 256 } };
const dimension = { type: "integer", minimum: 1, maximum: 2048 };
const hexHandle = { type: "string", pattern: "^[a-fA-F0-9]{1,16}$" };
const ENTITY_FIELDS = [
  "handle", "type", "layer", "owner_handle", "color_aci", "linetype", "invisible", "bounds",
  "start", "end", "center", "radius", "start_angle", "end_angle", "location",
  "closed", "const_width", "vertices", "insert", "align", "height", "width", "rotation",
  "halign", "valign", "attachment", "drawing_dir", "style", "value", "block", "scale",
  "major", "ratio", "start_param", "end_param", "c1", "c2", "c3", "c4", "base", "dir",
];
const COMPACT_FIELDS = ["handle", "type", "layer", "bounds"];
const CONSTRAINT_KINDS = [
  "coincident", "fixed", "horizontal", "vertical", "distance", "parallel",
  "perpendicular", "equal_length", "angle", "point_on_line", "point_on_circle",
  "concentric", "radius", "equal_radius", "tangent",
];
const CONSTRAINT_MODES = ["", "current", "x", "y", "deg", "external", "internal"];
const DRAFT_OPS = [
  "units", "paper_limits", "linetype", "layer", "style", "block", "end_block",
  "point", "line", "circle", "arc", "text", "lwpolyline", "ellipse", "mtext",
  "solid", "hatch", "dimension", "leader", "insert", "xdata",
];
const GEOM2D_OPS = [
  "union", "intersection", "difference", "fillet", "chamfer", "offset", "trim",
  "extend", "break_line", "array_rect", "array_polar", "nurbs_eval",
  "nurbs_split", "nurbs_intersect",
];
const obj = (properties, required = []) => ({
  type: "object", properties, required, additionalProperties: false,
});
const point2Schema = obj({ x: { type: "number" }, y: { type: "number" } }, ["x", "y"]);
const segment2Schema = obj({
  x1: { type: "number" },
  y1: { type: "number" },
  x2: { type: "number" },
  y2: { type: "number" },
}, ["x1", "y1", "x2", "y2"]);
const circle2Schema = obj({
  cx: { type: "number" },
  cy: { type: "number" },
  r: { type: "number", exclusiveMinimum: 0 },
}, ["cx", "cy", "r"]);
const nurbsControlSchema = obj({
  x: { type: "number" },
  y: { type: "number" },
  z: { type: "number" },
  w: { type: "number", exclusiveMinimum: 0 },
}, ["x", "y"]);
const nurbsCurveSchema = obj({
  degree: { type: "integer", minimum: 1, maximum: 64 },
  knots: { type: "array", items: { type: "number" }, minItems: 3, maxItems: 8192 },
  controls: { type: "array", items: nurbsControlSchema, minItems: 2, maxItems: 4096 },
}, ["degree", "knots", "controls"]);
const constraintSchema = obj({
  kind: { type: "string", enum: CONSTRAINT_KINDS },
  a: hexHandle,
  b: hexHandle,
  first: { type: "integer", minimum: 0, maximum: 1 },
  second: { type: "integer", minimum: 0, maximum: 1 },
  value: { type: "number" },
  value2: { type: "number" },
  signed: { type: "boolean" },
  mode: { type: "string", enum: CONSTRAINT_MODES },
}, ["kind", "a"]);
const vertexSchema = obj({
  x: { type: "number" },
  y: { type: "number" },
  bulge: { type: "number" },
}, ["x", "y"]);
const tagSchema = obj({
  kind: { type: "string" },
  text: { type: "string" },
  real: { type: "number" },
  int_val: { type: "integer" },
}, ["kind"]);
const draftOpSchema = obj({
  op: { type: "string", enum: DRAFT_OPS },
  name: { type: "string" },
  description: { type: "string" },
  text: { type: "string" },
  style: { type: "string" },
  font: { type: "string" },
  layer: { type: "string" },
  line_type: { type: "string" },
  color_aci: { type: "integer" },
  color_rgb: { type: "integer" },
  line_weight: { type: "integer" },
  plottable: { type: "boolean" },
  invisible: { type: "boolean" },
  owner: { type: "string" },
  closed: { type: "boolean" },
  is_solid: { type: "boolean" },
  p1: numbers(0, 3),
  p2: numbers(0, 3),
  p3: numbers(0, 3),
  p4: numbers(0, 3),
  has_text_pos: { type: "boolean" },
  radius: { type: "number" },
  ratio: { type: "number" },
  start: { type: "number" },
  end: { type: "number" },
  height: { type: "number" },
  width: { type: "number" },
  width_factor: { type: "number" },
  scale: { type: "number" },
  rotation: { type: "number" },
  halign: { type: "integer" },
  valign: { type: "integer" },
  attachment: { type: "integer" },
  drawing_dir: { type: "integer" },
  insunits: { type: "integer" },
  dim_kind: { type: "string", enum: ["linear", "rotated", "aligned", "diameter", "diametric", "radius", "radial", "angular"] },
  vertices: { type: "array", items: vertexSchema, minItems: 0, maxItems: 1024 },
  loops: { type: "array", items: { type: "array", items: vertexSchema, minItems: 0, maxItems: 1024 }, minItems: 0, maxItems: 64 },
  points: { type: "array", items: numbers(2, 3), minItems: 0, maxItems: 1024 },
  dashes: { type: "array", items: { type: "number" }, minItems: 0, maxItems: 64 },
  tags: { type: "array", items: tagSchema, minItems: 0, maxItems: 64 },
  target_index: { type: "integer", minimum: -1 },
  target_handle: { type: "string" },
}, ["op"]);
const SAVE_FORMATS = [
  "dxf", "dxf-binary", "dwg-ac15", "dwg-ac18", "dwg-ac21", "dwg-ac24", "dwg-ac27", "dwg-ac32",
];
function writeTool(name, description, properties = {}, required = []) {
  return { name, description, inputSchema: obj(properties, required),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false } };
}
function tool(name, description, properties = {}, required = []) {
  return { name, description, inputSchema: obj(properties, required),
    annotations: { readOnlyHint: true, openWorldHint: false } };
}
const tools = [
  tool("summary", "Drawing version, extents and entity counts"),
  tool("audit", "Check the drawing for inconsistencies"),
  tool("entities", "Page through entities with hexadecimal handles. Use fields or compact for smaller output.", {
    kind: { type: "string" },
    layer: { type: "string" },
    fields: { type: "array", items: { type: "string", enum: ENTITY_FIELDS }, minItems: 1, maxItems: ENTITY_FIELDS.length },
    compact: { type: "boolean" },
    ...page,
  }),
  tool("query", "Hex handles in an XYZ box. Set limit, compact or count_only for smaller responses.", {
    min: point,
    max: point,
    compact: { type: "boolean" },
    count_only: { type: "boolean" },
    ...page,
  }, ["min", "max"]),
  tool("preview", "Test one edit without saving. Use diff or compact for bbox delta and change counts.", {
    revision: { type: "string" },
    op: { type: "string", enum: ["move", "copy", "rotate", "rotate3d", "mirror", "scale", "explode", "delete"] },
    handles: { type: "array", items: hexHandle, minItems: 1, maxItems: 256 },
    args: { ...numbers(0, 7), description: "move/copy dx dy [dz], rotate cx cy degrees, rotate3d x1 y1 z1 x2 y2 z2 degrees, mirror x1 y1 x2 y2, scale cx cy [cz] factor" },
    diff: { type: "boolean" },
    compact: { type: "boolean" },
    tolerance: { type: "number", minimum: 0 },
  }, ["op", "handles"]),
  tool("png", "Plot the drawing", { width: dimension, height: dimension }),
  tool("solve_constraints", "Solve 2D geometric constraints without modifying the drawing. Returns convergence, DOF, residual and proposed coordinates.", {
    constraints: { type: "array", items: constraintSchema, minItems: 1, maxItems: 512 },
    max_iterations: { type: "integer", minimum: 1, maximum: 1000 },
    tolerance: { type: "number", exclusiveMinimum: 0 },
    changed_only: { type: "boolean" },
  }, ["constraints"]),
  tool("draft_preview", "Build a drawing spec in memory, inspect summary/audit and optionally render a PNG preview without writing files.", {
    spec: { type: "array", items: draftOpSchema, minItems: 1, maxItems: 512 },
    png: { type: "boolean" },
    width: dimension,
    height: dimension,
    include_handles: { type: "boolean" },
    include_audit_issues: { type: "boolean" },
  }, ["spec"]),
  tool("geom2d", "Evaluate stateless 2D CAD geometry operations (booleans, fillet, chamfer, offset, trim, extend, break_line, array_rect, array_polar, nurbs_eval, nurbs_split, nurbs_intersect).", {
    op: { type: "string", enum: GEOM2D_OPS },
    a: { type: "array", items: point2Schema, minItems: 0, maxItems: 4096 },
    b: { type: "array", items: point2Schema, minItems: 0, maxItems: 4096 },
    line1: segment2Schema,
    line2: segment2Schema,
    line: segment2Schema,
    radius: { type: "number", minimum: 0 },
    dist1: { type: "number", minimum: 0 },
    dist2: { type: "number", minimum: 0 },
    points: { type: "array", items: point2Schema, minItems: 0, maxItems: 4096 },
    distance: { type: "number" },
    closed: { type: "boolean" },
    miter_limit: { type: "number", exclusiveMinimum: 0 },
    pick: point2Schema,
    extend_end: { type: "boolean" },
    cutter_lines: { type: "array", items: segment2Schema, minItems: 0, maxItems: 4096 },
    cutter_circles: { type: "array", items: circle2Schema, minItems: 0, maxItems: 4096 },
    p1: point2Schema,
    p2: point2Schema,
    segments: { type: "array", items: segment2Schema, minItems: 0, maxItems: 4096 },
    rows: { type: "integer", minimum: 1, maximum: 16384 },
    cols: { type: "integer", minimum: 1, maximum: 16384 },
    row_spacing: { type: "number" },
    col_spacing: { type: "number" },
    center: point2Schema,
    count: { type: "integer", minimum: 1, maximum: 16384 },
    total_angle_deg: { type: "number" },
    rotate_items: { type: "boolean" },
    curve: nurbsCurveSchema,
    curve_b: nurbsCurveSchema,
    u: { type: "number" },
    tolerance: { type: "number", exclusiveMinimum: 0 },
  }, ["op"]),
  writeTool("run_lisp", "Execute AutoLISP or .scr script on the drawing. Defaults to dry_run: true (in-memory preview with optional diff). Set dry_run: false with matching revision and output_path or in_place: true to write atomically.", {
    code: { type: "string" },
    mode: { type: "string", enum: ["lisp", "script", "scr"] },
    dry_run: { type: "boolean" },
    diff: { type: "boolean" },
    tolerance: { type: "number", minimum: 0 },
    revision: { type: "string" },
    output_path: { type: "string" },
    in_place: { type: "boolean" },
    format: { type: "string", enum: SAVE_FORMATS },
  }, ["code"]),
];

function valid(rule, value) {
  if (rule.type === "boolean") return typeof value === "boolean";
  if (rule.type === "integer") return Number.isSafeInteger(value) && value >= (rule.minimum ?? Number.MIN_SAFE_INTEGER) && value <= (rule.maximum ?? Number.MAX_SAFE_INTEGER);
  if (rule.type === "number") return typeof value === "number" && Number.isFinite(value) &&
    (rule.minimum === undefined || value >= rule.minimum) &&
    (rule.exclusiveMinimum === undefined || value > rule.exclusiveMinimum) &&
    (rule.maximum === undefined || value <= rule.maximum);
  if (rule.type === "array") return Array.isArray(value) &&
    value.length >= (rule.minItems ?? 0) &&
    value.length <= (rule.maxItems ?? Number.MAX_SAFE_INTEGER) &&
    value.every(item => valid(rule.items, item));
  if (rule.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const keys = Object.keys(value);
    if (rule.additionalProperties === false && keys.some(k => !Object.hasOwn(rule.properties, k))) return false;
    if ((rule.required ?? []).some(k => !Object.hasOwn(value, k))) return false;
    return keys.every(k => !Object.hasOwn(rule.properties, k) || valid(rule.properties[k], value[k]));
  }
  return typeof value === "string" && (!rule.enum || rule.enum.includes(value)) && (!rule.pattern || new RegExp(rule.pattern).test(value));
}

function boundsOf(pts) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const p of pts) {
    const x = p[0] ?? 0, y = p[1] ?? 0, z = p[2] ?? 0;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return Number.isFinite(minX) ? [minX, minY, minZ, maxX, maxY, maxZ] : null;
}

function entityBounds(e) {
  if (e.start && e.end) return boundsOf([e.start, e.end]);
  if (e.center && typeof e.radius === "number") {
    const [cx, cy, cz] = e.center;
    const r = Math.abs(e.radius);
    return [cx - r, cy - r, cz, cx + r, cy + r, cz];
  }
  if (e.center && e.major) {
    const [cx, cy, cz] = e.center;
    const [mx, my, mz] = e.major;
    const r = Math.abs(e.ratio ?? 1);
    const dx = Math.hypot(mx, my * r);
    const dy = Math.hypot(my, mx * r);
    const dz = Math.abs(mz);
    return [cx - dx, cy - dy, cz - dz, cx + dx, cy + dy, cz + dz];
  }
  if (e.location) return boundsOf([e.location]);
  if (Array.isArray(e.vertices) && e.vertices.length) return boundsOf(e.vertices.map(v => [v[0], v[1], 0]));
  if (e.c1 && e.c2 && e.c3 && e.c4) return boundsOf([e.c1, e.c2, e.c3, e.c4]);
  if (e.insert) return boundsOf([e.insert]);
  if (e.base) return boundsOf([e.base]);
  return null;
}

function projectEntity(entity, fields) {
  const out = {};
  for (const field of fields) {
    if (field === "bounds") out.bounds = entityBounds(entity);
    else if (Object.hasOwn(entity, field)) out[field] = entity[field];
  }
  return out;
}

function entities({ kind, layer, offset, limit, fields, compact }) {
  const result = doc.entities(kind, layer, offset, limit ?? 32);
  const selected = fields ?? (compact ? COMPACT_FIELDS : null);
  if (!selected) return result;
  return { ...result, entities: result.entities.map(e => projectEntity(e, selected)) };
}

function query({ min, max, offset, limit, compact, count_only }) {
  const hits = doc.query(min, max);
  if (count_only) return { revision, total: hits.length };
  const hex = h => h.toString(16).toUpperCase();
  if (offset === undefined && limit === undefined && !compact) return Array.from(hits, hex);
  const start = offset ?? 0;
  const pageSize = limit ?? (compact ? 16 : 32);
  const end = start + pageSize;
  const handles = Array.from(hits.subarray(start, end), hex);
  return { revision, total: hits.length, handles, next: end < hits.length ? end : null };
}

function preview({ diff, compact, tolerance, ...op }) {
  const withDiff = Boolean(diff || compact);
  const report = doc.preview(op, withDiff ? { diff: true, tolerance } : undefined);
  if (!compact) return { ...report, revision };
  return {
    revision,
    format: report.format,
    operation: report.operation,
    selected: report.selected,
    checked_entities: report.checked_entities,
    errors: report.errors,
    warnings: report.warnings,
    before_extents: report.before_extents,
    after_extents: report.after_extents,
    extents_delta: report.extents_delta,
    diff: report.diff,
  };
}

let baseline = null;
const loadedKinds = new Set();
function baselineEntity(handle, kind) {
  if (!baseline) baseline = new Map();
  if (!loadedKinds.has(kind)) {
    loadedKinds.add(kind);
    const limit = 256;
    for (let offset = 0; ; offset += limit) {
      const batch = doc.entities(kind, "", offset, limit);
      for (const e of batch.entities) baseline.set(e.handle.toUpperCase(), e);
      if (batch.returned < limit || offset + batch.returned >= batch.total_matched) break;
    }
  }
  return baseline.get(handle.toUpperCase()) ?? null;
}

function differs(a, b, eps) {
  return Math.abs((a ?? 0) - (b ?? 0)) > eps;
}

function entityChanged(orig, solved, eps) {
  if (!orig) return true;
  if (solved.kind === "LINE") {
    return differs(orig.start?.[0], solved.x1, eps) || differs(orig.start?.[1], solved.y1, eps) ||
      differs(orig.start?.[2], solved.z1, eps) || differs(orig.end?.[0], solved.x2, eps) ||
      differs(orig.end?.[1], solved.y2, eps) || differs(orig.end?.[2], solved.z2, eps);
  }
  if (solved.kind === "CIRCLE" || solved.kind === "ARC") {
    return differs(orig.center?.[0], solved.cx, eps) || differs(orig.center?.[1], solved.cy, eps) ||
      differs(orig.center?.[2], solved.cz, eps) || differs(orig.radius, solved.radius, eps);
  }
  if (solved.kind === "POINT") {
    return differs(orig.location?.[0], solved.x1, eps) || differs(orig.location?.[1], solved.y1, eps) ||
      differs(orig.location?.[2], solved.z1, eps);
  }
  return true;
}

function compactSolvedEntity(ent) {
  if (ent.kind === "LINE") {
    const out = { handle: ent.handle, kind: ent.kind, x1: ent.x1, y1: ent.y1, x2: ent.x2, y2: ent.y2 };
    if (ent.z1) out.z1 = ent.z1;
    if (ent.z2) out.z2 = ent.z2;
    return out;
  }
  if (ent.kind === "CIRCLE" || ent.kind === "ARC") {
    const out = { handle: ent.handle, kind: ent.kind, cx: ent.cx, cy: ent.cy, radius: ent.radius };
    if (ent.cz) out.cz = ent.cz;
    return out;
  }
  if (ent.kind === "POINT") {
    const out = { handle: ent.handle, kind: ent.kind, x1: ent.x1, y1: ent.y1 };
    if (ent.z1) out.z1 = ent.z1;
    return out;
  }
  return ent;
}

function solveConstraints({ constraints, max_iterations, tolerance, changed_only = true }) {
  const request = { constraints };
  if (max_iterations !== undefined) request.max_iterations = max_iterations;
  if (tolerance !== undefined) request.tolerance = tolerance;
  const res = doc.solveConstraints(request);
  const eps = Math.max(tolerance ?? 1e-10, 1e-12);
  const selected = changed_only
    ? res.entities.filter(e => entityChanged(baselineEntity(e.handle, e.kind), e, eps))
    : res.entities;
  return {
    revision,
    status: res.status,
    converged: res.converged,
    iterations: res.iterations,
    max_residual: res.max_residual,
    variables: res.variables,
    equations: res.equations,
    rank: res.rank,
    dof: res.dof,
    components: res.components,
    over_constrained: res.over_constrained,
    entity_count: res.entities.length,
    changed_count: selected.length,
    entities: selected.map(compactSolvedEntity),
  };
}

function draftPreview({ spec, png = false, width = 800, height = 600, include_handles = true, include_audit_issues = false }) {
  const { doc: draft, handles } = engine.draft(spec);
  try {
    const summary = draft.summary();
    const rawAudit = draft.audit();
    const report = {
      summary: {
        entity_count: summary.entity_count,
        layer_count: summary.layer_count,
        block_count: summary.block_count,
        counts: summary.counts,
        extents: summary.extents,
        insunits: summary.insunits,
        plimmax: summary.plimmax,
      },
      audit: include_audit_issues
        ? rawAudit
        : {
            checked_entities: rawAudit.checked_entities,
            errors: rawAudit.errors,
            warnings: rawAudit.warnings,
            clean: rawAudit.clean,
          },
    };
    if (include_handles) report.handles = handles;
    const content = [{ type: "text", text: JSON.stringify(report) }];
    if (png) {
      const image = draft.png(width, height);
      content.push({ type: "image", data: Buffer.from(image).toString("base64"), mimeType: "image/png" });
    }
    return { content };
  } finally {
    draft.close();
  }
}

function atomicWrite(dest, bytes) {
  const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, bytes);
  try {
    renameSync(tmp, dest);
  } catch (error) {
    try { unlinkSync(tmp); } catch {}
    throw error;
  }
}

function runLispTool({ code, mode = "lisp", dry_run = true, diff = false, tolerance = 1e-6, revision: expectedRev, output_path, in_place = false, format = "" }) {
  if (dry_run) {
    if (output_path !== undefined || in_place) {
      throw new Error("output_path and in_place require dry_run: false");
    }
    const report = doc.previewLisp(code, { mode, diff, tolerance, format });
    return { revision, dry_run: true, ...report };
  }
  if (!expectedRev || expectedRev !== revision) {
    throw new Error("Revision mismatch; pass the current revision before writing");
  }
  if (in_place && output_path !== undefined) {
    throw new Error("Specify either output_path or in_place, not both");
  }
  if (!in_place && output_path === undefined) {
    throw new Error("Specify output_path or in_place: true when dry_run is false");
  }
  if (output_path !== undefined && (!output_path || output_path.includes("\0"))) {
    throw new Error("Invalid output_path");
  }
  if (in_place) {
    const diskBytes = readFileSync(file);
    if (revisionOf(diskBytes) !== expectedRev) {
      throw new Error("Drawing changed on disk since startup");
    }
  }
  const dest = in_place ? file : output_path;
  const { doc: copy, ...report } = engine.runLisp(code, { data: doc.bytes(), mode, dryRun: false, format });
  let keepCopy = false;
  try {
    let targetFmt = format;
    if (!targetFmt) {
      const lower = dest.toLowerCase();
      if (lower.endsWith(".dwg") && !report.format.startsWith("dwg")) targetFmt = "dwg-ac32";
      else if (lower.endsWith(".dxf") && report.format.startsWith("dwg")) targetFmt = "dxf";
    }
    const savedBytes = targetFmt ? copy.save(targetFmt) : copy.bytes();
    atomicWrite(dest, savedBytes);
    const outRevision = revisionOf(savedBytes);
    if (in_place) {
      doc.close();
      doc = copy;
      revision = outRevision;
      baseline = null;
      loadedKinds.clear();
      keepCopy = true;
    }
    return {
      revision: in_place ? outRevision : revision,
      output_revision: outRevision,
      dry_run: false,
      saved: true,
      output_path: dest,
      bytes_written: savedBytes.length,
      ...report,
    };
  } finally {
    if (!keepCopy) copy.close();
  }
}

function invoke(name, args = {}) {
  const schema = tools.find(t => t.name === name)?.inputSchema;
  if (!schema || !args || typeof args !== "object" || Array.isArray(args) ||
      Object.keys(args).some(k => !Object.hasOwn(schema.properties, k)) ||
      schema.required.some(k => !Object.hasOwn(args, k))) throw new Error("Invalid tool arguments");
  for (const [key, value] of Object.entries(args)) {
    if (!valid(schema.properties[key], value)) throw new Error("Invalid " + key);
  }
  if (name === "png") {
    const png = doc.png(args.width ?? 800, args.height ?? 600);
    return { content: [{ type: "image", data: Buffer.from(png).toString("base64"), mimeType: "image/png" }] };
  }
  if (name === "draft_preview") return draftPreview(args);
  if (name === "geom2d") return { content: [{ type: "text", text: JSON.stringify(engine.geom2d(args)) }] };
  const output = name === "query" ? query(args)
    : name === "preview" ? preview(args)
    : name === "entities" ? entities(args)
    : name === "solve_constraints" ? solveConstraints(args)
    : name === "run_lisp" ? runLispTool(args)
    : doc[name]();
  return { content: [{ type: "text", text: JSON.stringify(output) }] };
}

let initialized = false;
function respond(message) {
  const { id, method, params } = message ?? {};
  const fail = (code, message) => ({ id: id ?? null, error: { code, message } });
  if (message?.jsonrpc !== "2.0" || typeof method !== "string") return fail(-32600, "Invalid request");
  if (id === undefined) return;
  if (method === "initialize") {
    initialized = true;
    return { id, result: { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "cadaver", version } } };
  }
  if (method === "ping") return { id, result: {} };
  if (!initialized) return fail(-32600, "Initialize first");
  if (method === "tools/list") return { id, result: { tools } };
  if (method !== "tools/call") return fail(-32601, "Unknown method");
  if (!tools.some(t => t.name === params?.name)) return fail(-32602, "Unknown tool");
  try { return { id, result: invoke(params.name, params.arguments) }; }
  catch (error) { return { id, result: { isError: true, content: [{ type: "text", text: error.message }] } }; }
}

try {
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    let response;
    try { response = respond(JSON.parse(line)); }
    catch { response = { id: null, error: { code: -32700, message: "Parse error" } }; }
    if (response) process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...response }) + "\n");
  }
} finally {
  engine.close();
}
