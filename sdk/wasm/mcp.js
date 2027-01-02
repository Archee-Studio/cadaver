#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import zlib from "node:zlib";
import { cadaver } from "./cadaver.js";

const file = process.argv[2];
if (!file || process.argv.length !== 3) throw new Error("Usage: cadaver-mcp drawing.dwg");
const load = path => readFile(new URL(path, import.meta.url));
const { version } = JSON.parse(await load("package.json"));
const engine = await cadaver(await load("cadaver.wasm"), { maxDrawings: 2, maxPixels: 2048 ** 2 });
const { doc, revision } = await readFile(file).then(bytes => ({
  doc: engine.open(bytes),
  revision: zlib.crc32 && `${bytes.length}-${zlib.crc32(bytes)}`,
}));
const numbers = (minItems, maxItems) => ({ type: "array", items: { type: "number" }, minItems, maxItems });
const point = numbers(3, 3);
const page = { offset: { type: "integer", minimum: 0 }, limit: { type: "integer", minimum: 1, maximum: 256 } };
const dimension = { type: "integer", minimum: 1, maximum: 2048 };
function tool(name, description, properties = {}, required = []) {
  return { name, description, inputSchema: { type: "object", properties, required, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false } };
}
const tools = [
  tool("summary", "Drawing version, extents and entity counts"),
  tool("audit", "Check the drawing for inconsistencies"),
  tool("entities", "Page through entities with hexadecimal handles", {
    kind: { type: "string" }, layer: { type: "string" }, ...page,
  }),
  tool("query", "Hex handles in an XYZ box. Set limit for a page with total and next offset.", { min: point, max: point, ...page }, ["min", "max"]),
  tool("preview", "Test one edit without saving. Return changes, audit counts and the input revision for CLI edit.", {
    revision: { type: "string" },
    op: { type: "string", enum: ["move", "copy", "rotate", "rotate3d", "mirror", "scale", "explode", "delete"] },
    handles: { type: "array", items: { type: "string", pattern: "^[a-fA-F0-9]{1,16}$" }, minItems: 1, maxItems: 256 },
    args: { ...numbers(0, 7), description: "move/copy dx dy [dz], rotate cx cy degrees, rotate3d x1 y1 z1 x2 y2 z2 degrees, mirror x1 y1 x2 y2, scale cx cy [cz] factor" },
  }, ["op", "handles"]),
  tool("png", "Plot the drawing", { width: dimension, height: dimension }),
];

function valid(rule, value) {
  if (rule.type === "integer") return Number.isSafeInteger(value) && value >= rule.minimum && value <= (rule.maximum ?? Number.MAX_SAFE_INTEGER);
  if (rule.type === "number") return Number.isFinite(value);
  if (rule.type === "array") return Array.isArray(value) && value.length >= rule.minItems && value.length <= rule.maxItems &&
    value.every(item => valid(rule.items, item));
  return typeof value === "string" && (!rule.enum || rule.enum.includes(value)) && (!rule.pattern || new RegExp(rule.pattern).test(value));
}

function query({ min, max, offset, limit }) {
  const hits = doc.query(min, max);
  const hex = h => h.toString(16).toUpperCase();
  if (offset === undefined && limit === undefined) return Array.from(hits, hex);
  const start = offset ?? 0;
  const end = start + (limit ?? 32);
  const handles = Array.from(hits.subarray(start, end), hex);
  return { revision, total: hits.length, handles, next: end < hits.length ? end : null };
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
  const output = name === "query" ? query(args)
    : name === "preview" ? { ...doc.preview(args), revision }
    : name === "entities" ? doc.entities(args.kind, args.layer, args.offset, args.limit ?? 32) : doc[name]();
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
