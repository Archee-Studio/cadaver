#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { cadaver } from "./cadaver.js";

const file = process.argv[2];
if (!file || process.argv.length !== 3) throw new Error("Usage: cadaver-mcp drawing.dwg");
const load = path => readFile(new URL(path, import.meta.url));
const { version } = JSON.parse(await load("package.json"));
const engine = await cadaver(await load("cadaver.wasm"), { maxDrawings: 1, maxPixels: 2048 ** 2 });
const doc = engine.open(await readFile(file));
const point = { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 };
const dimension = { type: "integer", minimum: 1, maximum: 2048 };
function tool(name, description, properties = {}, required = []) {
  return { name, description, inputSchema: { type: "object", properties, required, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false } };
}
const tools = [
  tool("summary", "Drawing version, extents and entity counts"),
  tool("audit", "Check the drawing for inconsistencies"),
  tool("entities", "Page through entities with hexadecimal handles", {
    kind: { type: "string" }, layer: { type: "string" }, offset: { type: "integer", minimum: 0 },
    limit: { type: "integer", minimum: 1, maximum: 256 },
  }),
  tool("query", "Hexadecimal handles in a 3D bounding box", { min: point, max: point }, ["min", "max"]),
  tool("png", "Plot the drawing", { width: dimension, height: dimension }),
];

function invoke(name, args = {}) {
  const schema = tools.find(t => t.name === name)?.inputSchema;
  if (!schema || !args || typeof args !== "object" || Array.isArray(args) ||
      Object.keys(args).some(k => !Object.hasOwn(schema.properties, k)) ||
      schema.required.some(k => !Object.hasOwn(args, k))) throw new Error("Invalid tool arguments");
  for (const [key, value] of Object.entries(args)) {
    const { type, minimum, maximum } = schema.properties[key];
    if (type === "integer" ? !Number.isSafeInteger(value) || value < minimum || value > maximum :
        type === "array" ? !Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite) :
        typeof value !== type) throw new Error("Invalid " + key);
  }
  if (name === "png") {
    const png = doc.png(args.width ?? 800, args.height ?? 600);
    return { content: [{ type: "image", data: Buffer.from(png).toString("base64"), mimeType: "image/png" }] };
  }
  const output = name === "query" ? Array.from(doc.query(args.min, args.max), h => h.toString(16).toUpperCase())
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
