import { expect, test } from "bun:test";
import { cadaver, worker, pool } from "./cadaver.js";

const bytes = new TextEncoder().encode("0\nSECTION\n2\nENTITIES\n0\nLINE\n5\n20\n8\n0\n10\n1\n20\n2\n11\n4\n21\n6\n0\nENDSEC\n0\nEOF\n");
const failure = (task: Promise<unknown>) => task.then(() => "", error => error.message);
const wasm = () => Bun.file(process.env.CADAVER_WASM ?? "dist/cadaver.wasm").arrayBuffer();

test("draw, query, edit and reopen without host imports", async () => {
  const module = await wasm();
  expect(WebAssembly.Module.imports(await WebAssembly.compile(module))).toEqual([]);
  const engine = await cadaver(module);
  expect(() => engine.open(new Uint8Array())).toThrow();
  const doc = engine.open(bytes);
  expect(doc.bytes()).toEqual(bytes);
  expect(doc.summary().entity_count).toBe(1);
  expect([...doc.query([0,0,-1], [5,8,1])]).toEqual([32n]);
  expect(doc.edit({op:"move", args:[10,0], handles:["20"]}).selected).toBe(1);
  expect(doc.query([0,0,-1], [5,8,1]).length).toBe(0);
  const dwg = engine.open(doc.save("dwg-ac32"));
  expect(dwg.summary().extents.min[0]).toBe(11);
  expect(dwg.audit().checked_entities).toBe(1);
  expect(() => dwg.svg(-1, 100)).toThrow();
  expect(() => dwg.png(1.5, 100)).toThrow();
  expect(() => dwg.pdf(10, NaN)).toThrow();
  const copy = engine.open(dwg.save("json"));
  expect(copy.bytes()).toEqual(dwg.bytes());
  copy.close();
  expect(dwg.svg(256, 192)).toContain("<svg");
  expect(dwg.pdf(256, 192)[0]).toBe(37);
  expect([...dwg.png(256, 192).slice(0,4)]).toEqual([137,80,78,71]);
  doc.close();
  doc.close();
  expect(() => doc.summary()).toThrow();
  engine.close();
  expect(() => dwg.summary()).toThrow();
  expect(() => engine.open(bytes)).toThrow();
});

test("disposal releases each drawing once and invalidates old handles", async () => {
  using engine = await cadaver(await WebAssembly.compile(await wasm()));
  const a = engine.open(bytes);
  a[Symbol.dispose]();
  using b = engine.open(bytes);
  expect(() => a.summary()).toThrow("closed");
  a.close();
  expect(engine.stats().drawings).toBe(1);
  expect(b.bytes()).toEqual(bytes);
  engine.close();
  expect(() => engine.stats()).toThrow("closed");
});

test("worker reuses linear memory across 100 plots and transfers independent buffers", async () => {
  await using engine = await worker(await wasm());
  expect(await failure(engine.open(new Uint8Array()))).toBeTruthy();
  const start = await engine.stats();
  let warm = 0;
  let first: Uint8Array;
  for (let i = 0; i < 100; i++) {
    await using doc = await engine.open(bytes);
    const png = await doc.png(256, 192, 0x181a1fff);
    if (!i) first = png;
    if (i === 9) warm = (await engine.stats()).bytes;
    if (i === 99) expect(png).toEqual(first!);
  }
  expect(warm).toBeGreaterThanOrEqual(start.bytes);
  expect(await engine.stats()).toEqual({ bytes: warm, drawings: 0 });
  expect([...first!.slice(0, 4)]).toEqual([137, 80, 78, 71]);
});

test("worker isolates drawings, orders edits and rejects outstanding requests on shutdown", async () => {
  await using engine = await worker(await wasm());
  const [a, b] = await Promise.all([engine.open(bytes), engine.open(bytes)]);
  const edit = a.edit({ op: "move", args: [10, 0], handles: ["20"] });
  const hits = a.query([10, 0, -1], [15, 8, 1]);
  expect((await edit).selected).toBe(1);
  expect([...(await hits)]).toEqual([32n]);
  expect(await b.bytes()).toEqual(bytes);
  await a.close();
  await a.close();
  expect(await failure(a.summary())).toContain("closed");
  expect(await failure(b.png(-1, 1))).toContain("size");
  expect((await b.summary()).entity_count).toBe(1);
  const pending = b.save("dwg-ac32");
  const stopped = engine.close();
  expect(await failure(pending)).toContain("closed");
  await stopped;
  expect(await failure(b.bytes())).toContain("closed");
  expect(await failure(engine.open(bytes))).toContain("closed");
  await b.close();
});

test("restarting a worker reuses the compiled module with fresh memory", async () => {
  expect(await failure(worker(new Uint8Array()))).toBeTruthy();
  const module = await WebAssembly.compile(await wasm());
  await using first = await worker(module);
  const initial = await first.stats();
  const doc = await first.open(bytes);
  const plot = await doc.png(480, 360, 0x181a1fff);
  expect((await first.stats()).drawings).toBe(1);
  await first.close();
  await using second = await worker(module);
  expect(await second.stats()).toEqual(initial);
  await using next = await second.open(bytes);
  expect(await next.png(480, 360, 0x181a1fff)).toEqual(plot);
});

test("bounded pool isolates edits and returns slots on failure and double disposal", async () => {
  await using engine = await pool(await wasm(), { size: 2, maxInput: bytes.length, maxPixels: 1024 });
  expect(await failure(engine.open(new Uint8Array(bytes.length + 1)))).toContain("budget");
  expect(await failure(engine.open(new Uint8Array()))).toBeTruthy();
  const [a, b] = await Promise.all([engine.open(bytes), engine.open(bytes)]);
  expect(await failure(engine.open(bytes))).toContain("busy");
  expect(await failure(a.png(33, 32))).toContain("budget");
  expect(await failure(b.query([2, 0, 0], [1, 0, 0]))).toContain("XYZ");
  expect(await failure(b.entities("", "", -1))).toContain("page");
  await a.edit({ op: "move", args: [1, 2], handles: ["20"] });
  expect((await a.entities("LINE")).entities[0].start).toEqual([2, 4, 0]);
  expect((await b.entities("", "0")).entities[0].start).toEqual([1, 2, 0]);
  await a.close();
  await using c = await engine.open(bytes);
  await a.close();
  expect(await failure(engine.open(bytes))).toContain("busy");
  expect((await c.entities("LINE", "", 1)).returned).toBe(0);
  await b.close();
});

import { view } from "./view.js";

test("line views pick the segment, cull by bounds and retain a snapshot", async () => {
  using engine = await cadaver(await wasm());
  using doc = engine.open(bytes);
  using snapshot = await view(doc);
  expect(snapshot.backend).toBe("cpu");
  doc.edit({ op: "move", args: [10, 0], handles: ["20"] });
  using moved = await view(doc);
  expect(await snapshot.query(1, 6, 1, 6)).toEqual(["20"]);
  expect(await snapshot.pick(1, 6, 1)).toBeNull();
  expect(await snapshot.pick(2.5, 4, 0)).toBe("20");
  expect(await moved.pick(2.5, 4, 0)).toBeNull();
  expect(await moved.pick(12.5, 4, 0)).toBe("20");
  snapshot.close();
  expect(await failure(snapshot.pick(0, 0, 1))).toContain("closed");
});

test("stdio discovery returns handles and an image, without a file tool", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "cadaver-"));
  const file = join(dir, "line one.dxf");
  try {
    await Bun.write(file, bytes);
    const frames = [
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
      { method: "notifications/initialized" },
      { id: 2, method: "tools/list" },
      ...["summary", "entities", "query", "audit", "png", "open", "png"].map((name, i) => ({
        id: i + 3, method: "tools/call", params: { name, arguments:
          name === "query" ? { min: [0, 0, -1], max: [10, 10, 1] } : i === 6 ? { width: 3000 } : {} },
      })),
      ...[
        ["preview", { op: "delete", handles: ["20"] }],
        ["preview", { op: "delete", handles: ["0"] }],
        ["preview", { op: "move", handles: ["20"], args: [1, 2], path: file }],
        ["preview", { op: "move", handles: ["20"], args: ["1", 2] }],
        ["query", { min: [0, 0, -1], max: [10, 10, 1], limit: 1 }],
        ["query", { min: [0, 0, -1], max: [10, 10, 1], offset: 1 }],
        ["summary", {}],
        ["preview", { op: "delete", handles: ["20"], revision: "stale" }],
      ].map(([name, args], i) => ({ id: 10 + i, method: "tools/call", params: { name, arguments: args } })),
    ];
    const script = join(dirname(process.env.CADAVER_WASM ?? "dist/cadaver.wasm"), "mcp.js");
    const run = Bun.spawnSync(["node", script, file], {
      stdin: Buffer.from(frames.map(frame => JSON.stringify({ jsonrpc: "2.0", ...frame })).join("\n") + "\n"),
    });
    expect(run.exitCode).toBe(0);
    const replies = run.stdout.toString().trim().split("\n").map(s => JSON.parse(s));
    expect(replies.map(r => r.id)).toEqual(Array.from({length: 17}, (_, i) => i + 1));
    expect(replies[1].result.tools.map(t => t.name)).toEqual([
      "summary", "audit", "entities", "query", "preview", "png", "solve_constraints", "draft_preview", "geom2d", "run_lisp",
    ]);
    const value = i => JSON.parse(replies[i].result.content[0].text);
    expect(value(2).entity_count).toBe(1);
    expect(value(3).entities[0].handle).toBe("20");
    expect(value(4)).toEqual(["20"]);
    expect(value(5).checked_entities).toBe(1);
    expect(replies[6].result.content[0].data).toStartWith("iVBOR");
    expect(replies[7].error.code).toBe(-32602);
    expect(replies[8].result.isError).toBe(true);
    expect(value(9)).toMatchObject({ selected: 1, checked_entities: 0, errors: 0 });
    for (const i of [10, 11, 12]) expect(replies[i].result.isError).toBe(true);
    const revision = value(9).revision;
    expect(revision).toMatch(/^\d+-\d+$/);
    expect(replies[16].result.isError).toBe(true);
    expect(value(13)).toEqual({ revision, total: 1, handles: ["20"], next: null });
    expect(value(14)).toEqual({ revision, total: 1, handles: [], next: null });
    expect(value(15).entity_count).toBe(1);
    expect(new Uint8Array(await Bun.file(file).arrayBuffer())).toEqual(bytes);
  } finally { rmSync(dir, { recursive: true }); }
});

test("endpoint solver projects selected axes without editing and refreshes after a move", async () => {
  await using engine = await worker(await wasm());
  await using doc = await engine.open(bytes);
  const tie = { a: "20", b: "20", axis: "x" };
  const result = await doc.solve([tie, tie]);
  expect(result.map(p => [p.end, p.x, p.y])).toEqual([[1, 2.5, 6], [0, 2.5, 2]]);
  expect(await doc.bytes()).toEqual(bytes);
  expect((await doc.solve([{...tie, axis: "yz"}])).map(p => [p.x, p.y])).toEqual([[4, 4], [1, 4]]);
  expect(await failure(doc.solve([{...tie, first: 2}]))).toContain("endpoint");
  await doc.edit({ op: "move", args: [10, 0], handles: ["20"] });
  expect((await doc.solve([tie, tie]))[0].x).toBe(12.5);
});

test("a rejected GPU pipeline leaves the snapshot usable", async () => {
  using engine = await cadaver(await wasm());
  using doc = engine.open(bytes);
  const device = {
    limits: { maxComputeWorkgroupsPerDimension: 1, maxStorageBufferBindingSize: 1024 },
    createShaderModule() { throw new Error("Unavailable"); },
  };
  using snapshot = await view(doc, device);
  expect(snapshot.backend).toBe("cpu");
  expect(await snapshot.pick(2.5, 4, 0)).toBe("20");
});

test("a preview releases its copy even on failure and respects the drawing budget", async () => {
  using engine = await cadaver(await wasm(), { maxDrawings: 2 });
  using source = engine.open(bytes);
  const op = { op: "copy", args: [3, 0], handles: ["20"] };
  for (const format of ["dwg-ac32", "dxf"]) {
    const data = source.save(format);
    const other = engine.open(data);
    expect(() => source.preview(op)).toThrow("budget");
    other.close();
    await using isolated = await worker(await wasm(), { maxDrawings: 2 });
    const doc = await isolated.open(data);
    try {
      expect(await failure(doc.preview({ ...op, args: [] }))).toBeTruthy();
      expect((await doc.preview(op)).checked_entities).toBe(2);
      expect((await isolated.stats()).drawings).toBe(1);
      expect(await doc.bytes()).toEqual(data);
    } finally {
      await doc.close();
    }
  }
});

test("a large report retries without applying an edit twice", async () => {
  using engine = await cadaver(await wasm());
  const lines = Array.from({ length: 1600 }, (_, i) =>
    `0\nLINE\n5\n${(i + 256).toString(16)}\n8\n0\n10\n1\n20\n2\n11\n4\n21\n6\n`);
  const input = new TextEncoder().encode("0\nSECTION\n2\nENTITIES\n" + lines.join("") + "0\nENDSEC\n0\nEOF\n");
  using doc = engine.open(input);
  const result = doc.edit({ op: "move", kinds: ["LINE"], args: [3, 0] });
  expect(JSON.stringify(result).length).toBeGreaterThan(65536);
  expect(result.selected).toBe(1600);
  expect(doc.summary().extents.min[0]).toBe(4);
  expect(doc.summary().extents.max[0]).toBe(7);
});

test("general 2D constraint solver handles triangles, rectangles, tangency, concentric circles and conflicts", async () => {
  using engine = await cadaver(await wasm());
  const dxf = new TextEncoder().encode([
    "0\nSECTION\n2\nENTITIES",
    "0\nLINE\n5\n1\n8\n0\n10\n0.2\n20\n-0.3\n11\n2.5\n21\n0.4",
    "0\nLINE\n5\n2\n8\n0\n10\n2.8\n20\n0.7\n11\n3.3\n21\n3.5",
    "0\nLINE\n5\n3\n8\n0\n10\n2.9\n20\n3.7\n11\n0.1\n21\n0.2",
    "0\nCIRCLE\n5\n10\n8\n0\n10\n0\n20\n0\n40\n5",
    "0\nCIRCLE\n5\n11\n8\n0\n10\n7\n20\n8\n40\n2",
    "0\nLINE\n5\n12\n8\n0\n10\n0\n20\n8\n11\n10\n21\n8",
    "0\nLINE\n5\n20\n8\n0\n10\n0.1\n20\n-0.2\n11\n9\n21\n0.6",
    "0\nLINE\n5\n21\n8\n0\n10\n9.5\n20\n0.3\n11\n10.6\n21\n4.4",
    "0\nLINE\n5\n22\n8\n0\n10\n10.2\n20\n4.8\n11\n0.5\n21\n5.5",
    "0\nLINE\n5\n23\n8\n0\n10\n-0.4\n20\n5.1\n11\n0.2\n21\n0.3",
    "0\nENDSEC\n0\nEOF\n",
  ].join("\n") + "\n");
  using doc = engine.open(dxf);
  const byHandle = (res: any) => new Map(res.entities.map((e: any) => [e.handle, e]));

  const tri = doc.solveConstraints([
    { kind: "fixed", a: "1", first: 0, value: 0, value2: 0 },
    { kind: "horizontal", a: "1" },
    { kind: "distance", a: "1", value: 3 },
    { kind: "coincident", a: "1", first: 1, b: "2", second: 0 },
    { kind: "perpendicular", a: "1", b: "2" },
    { kind: "distance", a: "2", value: 4 },
    { kind: "coincident", a: "2", first: 1, b: "3", second: 0 },
    { kind: "coincident", a: "3", first: 1, b: "1", second: 0 },
  ]);
  expect(tri.converged).toBe(true);
  expect(tri.max_residual).toBeLessThan(1e-9);
  expect(tri.dof).toBe(0);
  expect(tri.over_constrained).toBe(false);
  const te = byHandle(tri);
  const hyp = te.get("3");
  expect(Math.hypot(hyp.x2 - hyp.x1, hyp.y2 - hyp.y1)).toBeCloseTo(5, 9);

  const rect = doc.solveConstraints({
    constraints: [
      { kind: "fixed", a: "20", first: 0, value: 0, value2: 0 },
      { kind: "horizontal", a: "20" },
      { kind: "distance", a: "20", value: 10 },
      { kind: "coincident", a: "20", first: 1, b: "21", second: 0 },
      { kind: "perpendicular", a: "20", b: "21" },
      { kind: "distance", a: "21", value: 5 },
      { kind: "coincident", a: "21", first: 1, b: "22", second: 0 },
      { kind: "parallel", a: "20", b: "22" },
      { kind: "coincident", a: "22", first: 1, b: "23", second: 0 },
      { kind: "parallel", a: "21", b: "23" },
      { kind: "coincident", a: "23", first: 1, b: "20", second: 0 },
    ],
    max_iterations: 100,
    tolerance: 1e-10,
  });
  expect(rect.converged).toBe(true);
  expect(rect.dof).toBe(0);
  expect(rect.max_residual).toBeLessThan(1e-10);
  const top = byHandle(rect).get("22");
  expect(top.y1).toBeCloseTo(5, 9);
  expect(top.y2).toBeCloseTo(5, 9);

  const tc = doc.solveConstraints([
    { kind: "fixed", a: "10", value: 0, value2: 0 },
    { kind: "radius", a: "10", value: 5 },
    { kind: "concentric", a: "10", b: "11" },
    { kind: "radius", a: "11", value: 9 },
    { kind: "fixed", a: "12", first: 0, value: 0, value2: 10 },
    { kind: "tangent", a: "12", b: "10" },
  ]);
  expect(tc.converged).toBe(true);
  expect(tc.max_residual).toBeLessThan(1e-9);
  const tce = byHandle(tc);
  expect(tce.get("11").cx).toBeCloseTo(0, 9);
  expect(tce.get("11").cy).toBeCloseTo(0, 9);
  expect(tce.get("11").radius).toBeCloseTo(9, 9);
  const tl = tce.get("12");
  const tlen = Math.hypot(tl.x2 - tl.x1, tl.y2 - tl.y1);
  expect(Math.abs((0 - tl.x1) * (tl.y2 - tl.y1) - (0 - tl.y1) * (tl.x2 - tl.x1)) / tlen).toBeCloseTo(5, 9);

  const conflict = doc.solveConstraints([
    { kind: "fixed", a: "1", first: 0, value: 0, value2: 0 },
    { kind: "fixed", a: "1", first: 1, value: 10, value2: 0 },
    { kind: "distance", a: "1", value: 5 },
  ]);
  expect(conflict.converged).toBe(false);
  expect(conflict.over_constrained).toBe(true);
  expect(conflict.status).toBe("conflicting");
  expect(doc.bytes()).toEqual(dxf);
});

test("constraint solver scales linearly on 500 disconnected entities with bounded Wasm memory", async () => {
  await using engine = await worker(await wasm());
  const makeSketch = (pairs: number) => {
    const ents: string[] = [];
    const cons: any[] = [];
    for (let i = 0; i < pairs; i++) {
      const ha = (0x1000 + i * 2).toString(16);
      const hb = (0x1001 + i * 2).toString(16);
      const ox = i * 20;
      ents.push(`0\nLINE\n5\n${ha}\n8\n0\n10\n${ox}\n20\n0\n11\n${ox + 3.5}\n21\n0.4`);
      ents.push(`0\nLINE\n5\n${hb}\n8\n0\n10\n${ox + 3.8}\n20\n0.6\n11\n${ox + 4.1}\n21\n4.5`);
      cons.push(
        { kind: "fixed", a: ha, first: 0, value: ox, value2: 0 },
        { kind: "horizontal", a: ha },
        { kind: "distance", a: ha, value: 3 },
        { kind: "coincident", a: ha, first: 1, b: hb, second: 0 },
        { kind: "perpendicular", a: ha, b: hb },
        { kind: "distance", a: hb, value: 4 },
      );
    }
    const dxf = new TextEncoder().encode("0\nSECTION\n2\nENTITIES\n" + ents.join("\n") + "\n0\nENDSEC\n0\nEOF\n");
    return { dxf, cons };
  };

  const small = makeSketch(50);
  await using sdoc = await engine.open(small.dxf);
  const t0 = performance.now();
  const sres = await sdoc.solveConstraints(small.cons);
  const tSmall = performance.now() - t0;
  expect(sres.converged).toBe(true);
  expect(sres.components).toBe(50);

  const memBefore = (await engine.stats()).bytes;
  const large = makeSketch(250);
  await using ldoc = await engine.open(large.dxf);
  const t1 = performance.now();
  const lres = await ldoc.solveConstraints(large.cons);
  const tLarge = performance.now() - t1;
  const memAfter = (await engine.stats()).bytes;

  expect(lres.converged).toBe(true);
  expect(lres.components).toBe(250);
  expect(lres.entities.length).toBe(500);
  expect(lres.variables).toBe(2000);
  expect(lres.equations).toBe(2000);
  expect(lres.rank).toBe(2000);
  expect(lres.dof).toBe(0);
  expect(lres.max_residual).toBeLessThan(1e-9);
  const memGrowth = memAfter - memBefore;
  expect(memGrowth).toBeLessThan(16 * 1024 * 1024);

  const t2 = performance.now();
  const lres2 = await ldoc.solveConstraints(large.cons);
  const tCached = performance.now() - t2;
  const memRepeat = (await engine.stats()).bytes;
  expect(lres2.converged).toBe(true);
  expect(memRepeat).toBe(memAfter);
  console.log(`constraint-bench: 100-ent=${tSmall.toFixed(1)}ms 500-ent=${tLarge.toFixed(1)}ms cached=${tCached.toFixed(1)}ms ratio=${(tLarge / Math.max(tSmall, 0.1)).toFixed(2)}x memGrowth=${memGrowth}B`);
});

const richDraftSpec = [
  { op: "units", insunits: 4 },
  { op: "paper_limits", width: 420, height: 297 },
  { op: "linetype", name: "DASHED", description: "Dashed", dashes: [5, -2.5] },
  { op: "layer", name: "OUTLINE", color_aci: 7, color_rgb: 0x102030, line_type: "DASHED", line_weight: 35, plottable: true },
  { op: "style", name: "LABEL", font: "txt", height: 0, width_factor: 0.9 },
  { op: "line", layer: "OUTLINE", p1: [0, 0, 0], p2: [40, 0, 0] },
  { op: "circle", layer: "OUTLINE", p1: [20, 15, 0], radius: 8 },
  { op: "lwpolyline", layer: "OUTLINE", closed: true, width: 0.4, vertices: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 0, y: 30 }] },
  { op: "hatch", layer: "OUTLINE", name: "SOLID", is_solid: true, loops: [[{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 8 }, { x: 2, y: 8 }]] },
  { op: "mtext", layer: "OUTLINE", style: "LABEL", p1: [2, 26, 0], height: 2.5, width: 25, text: "PART A" },
  { op: "dimension", layer: "OUTLINE", dim_kind: "linear", p1: [0, 0, 0], p2: [40, 0, 0], p3: [20, -6, 0], style: "Standard" },
  { op: "leader", layer: "OUTLINE", points: [[28, 15, 0], [38, 22, 0]], text: "BORE", height: 2.5 },
];

test("engine.draft builds rich drawings in memory, enforces budget, and works in worker", async () => {
  using engine = await cadaver(await wasm(), { maxDrawings: 1, maxPixels: 512 * 512 });
  expect(() => engine.draft("not-an-array" as any)).toThrow();
  expect(() => engine.draft([{ op: "unknown_op" }])).toThrow();
  expect(engine.stats().drawings).toBe(0);
  const { doc, handles } = engine.draft(richDraftSpec);
  try {
    expect(handles.length).toBe(richDraftSpec.length);
    const sum = doc.summary();
    expect(sum.insunits).toBe(4);
    expect(sum.plimmax).toEqual([420, 297]);
    expect(sum.entity_count).toBeGreaterThanOrEqual(7);
    expect(doc.audit().errors).toBe(0);
    expect([...doc.png(160, 120).slice(0, 4)]).toEqual([137, 80, 78, 71]);
    expect(() => engine.draft([{ op: "line", p1: [0, 0, 0], p2: [1, 1, 0] }])).toThrow("budget");
  } finally {
    doc.close();
  }
  expect(engine.stats().drawings).toBe(0);

  await using w = await worker(await wasm(), { maxDrawings: 1 });
  const built = await w.draft([{ op: "line", p1: [0, 0, 0], p2: [10, 0, 0] }, { op: "circle", p1: [5, 5, 0], radius: 3 }]);
  try {
    expect(built.handles.length).toBe(2);
    expect((await built.doc.summary()).entity_count).toBe(2);
    expect((await w.stats()).drawings).toBe(1);
  } finally {
    await built.doc.close();
  }
  expect((await w.stats()).drawings).toBe(0);
});

test("preview diff reports extents delta and change counts without altering source", async () => {
  using engine = await cadaver(await wasm(), { maxDrawings: 2 });
  const dxf = new TextEncoder().encode([
    "0\nSECTION\n2\nENTITIES",
    "0\nLINE\n5\n20\n8\n0\n10\n0\n20\n0\n11\n10\n21\n0",
    "0\nLINE\n5\n21\n8\n0\n10\n0\n20\n5\n11\n10\n21\n5",
    "0\nENDSEC\n0\nEOF",
  ].join("\n") + "\n");
  using doc = engine.open(dxf);
  const legacy = doc.preview({ op: "move", handles: ["20"], args: [5, 2] });
  expect(legacy.diff).toBeUndefined();
  expect(() => doc.preview({ op: "move", handles: ["20"], args: [5, 2] }, { diff: true, tolerance: -1 })).toThrow("tolerance");
  expect(engine.stats().drawings).toBe(1);

  const moved = doc.preview({ op: "move", handles: ["20"], args: [5, 2] }, { diff: true });
  expect(moved.before_extents).toEqual({ min: [0, 0, 0], max: [10, 5, 0] });
  expect(moved.after_extents).toEqual({ min: [0, 2, 0], max: [15, 5, 0] });
  expect(moved.extents_delta).toEqual({ min: [0, 2, 0], max: [5, 0, 0] });
  expect(moved.diff).toEqual({ added: 0, removed: 0, modified: 1, unchanged: 1, max_delta: 5 });

  const copied = doc.preview({ op: "copy", handles: ["20"], args: [0, 10] }, { diff: true });
  expect(copied.diff.added).toBe(1);
  expect(copied.diff.removed).toBe(0);

  const deleted = doc.preview({ op: "delete", handles: ["21"] }, { diff: true });
  expect(deleted.diff.removed).toBe(1);
  expect(deleted.diff.unchanged).toBe(1);
  expect(doc.bytes()).toEqual(dxf);
  expect(engine.stats().drawings).toBe(1);
});

test("multi-step blind agent trial over MCP stdio achieves compact token budgets safely", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "cadaver-mcp-trial-"));
  const file = join(dir, "plant sketch.dxf");
  const ents: string[] = [
    "0\nLINE\n5\n1\n8\nSKETCH\n10\n0\n20\n0\n11\n3\n21\n0",
    "0\nLINE\n5\n2\n8\nSKETCH\n10\n2.8\n20\n0.5\n11\n3.2\n21\n3.6",
    "0\nLINE\n5\n3\n8\nSKETCH\n10\n2.9\n20\n3.8\n11\n0.1\n21\n0.2",
  ];
  const moveHandles: string[] = [];
  for (let i = 0; i < 197; i++) {
    const h = (0x100 + i).toString(16).toUpperCase();
    moveHandles.push(h);
    const x = (i % 20) * 10;
    const y = Math.floor(i / 20) * 10;
    ents.push(`0\nLINE\n5\n${h}\n8\nMOVE\n10\n${x}\n20\n${y}\n11\n${x + 4}\n21\n${y + 2}`);
  }
  for (let i = 0; i < 100; i++) {
    const h = (0x300 + i).toString(16).toUpperCase();
    const x = (i % 20) * 10;
    const y = Math.floor(i / 20) * 10;
    ents.push(`0\nCIRCLE\n5\n${h}\n8\nKEEP\n10\n${x}\n20\n${y}\n40\n1.5`);
  }
  const drawing = new TextEncoder().encode("0\nSECTION\n2\nENTITIES\n" + ents.join("\n") + "\n0\nENDSEC\n0\nEOF\n");
  try {
    await Bun.write(file, drawing);
    const script = join(dirname(process.env.CADAVER_WASM ?? "dist/cadaver.wasm"), "mcp.js");
    const call = (id: number, name: string, args: unknown) => ({ id, method: "tools/call", params: { name, arguments: args } });
    const baseFrames = [
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "agent", version: "1" } } },
      { method: "notifications/initialized" },
      { id: 2, method: "tools/list" },
      call(3, "summary", {}),
      call(4, "entities", { limit: 200 }),
      call(5, "entities", { limit: 200, compact: true }),
      call(6, "entities", { limit: 200, fields: ["handle", "type", "bounds"] }),
      call(7, "query", { min: [-5, -5, -1], max: [250, 150, 1] }),
      call(8, "query", { min: [-5, -5, -1], max: [250, 150, 1], compact: true }),
      call(9, "query", { min: [-5, -5, -1], max: [250, 150, 1], count_only: true }),
      call(10, "solve_constraints", {
        constraints: [
          { kind: "fixed", a: "1", first: 0, value: 0, value2: 0 },
          { kind: "horizontal", a: "1" },
          { kind: "distance", a: "1", value: 3 },
          { kind: "coincident", a: "1", first: 1, b: "2", second: 0 },
          { kind: "perpendicular", a: "1", b: "2" },
          { kind: "distance", a: "2", value: 4 },
          { kind: "coincident", a: "2", first: 1, b: "3", second: 0 },
          { kind: "coincident", a: "3", first: 1, b: "1", second: 0 },
        ],
      }),
      call(11, "solve_constraints", {
        changed_only: false,
        constraints: [
          { kind: "fixed", a: "1", first: 0, value: 0, value2: 0 },
          { kind: "horizontal", a: "1" },
          { kind: "distance", a: "1", value: 3 },
          { kind: "coincident", a: "1", first: 1, b: "2", second: 0 },
          { kind: "perpendicular", a: "1", b: "2" },
          { kind: "distance", a: "2", value: 4 },
          { kind: "coincident", a: "2", first: 1, b: "3", second: 0 },
          { kind: "coincident", a: "3", first: 1, b: "1", second: 0 },
        ],
      }),
      call(12, "solve_constraints", {
        constraints: [
          { kind: "fixed", a: "1", first: 0, value: 0, value2: 0 },
          { kind: "fixed", a: "1", first: 1, value: 10, value2: 0 },
          { kind: "distance", a: "1", value: 5 },
        ],
      }),
    ];
    const run1 = Bun.spawnSync(["node", script, file], {
      stdin: Buffer.from(baseFrames.map(f => JSON.stringify({ jsonrpc: "2.0", ...f })).join("\n") + "\n"),
    });
    expect(run1.exitCode).toBe(0);
    const replies1 = run1.stdout.toString().trim().split("\n").map(s => JSON.parse(s));
    const textOf = (list: any[], id: number) => list.find(r => r.id === id).result.content[0].text;
    const jsonOf = (list: any[], id: number) => JSON.parse(textOf(list, id));

    const toolList = replies1.find(r => r.id === 2).result.tools;
    for (const t of toolList) {
      if (t.name === "run_lisp") {
        expect(t.annotations).toEqual({ readOnlyHint: false, destructiveHint: true, openWorldHint: false });
      } else {
        expect(t.annotations).toEqual({ readOnlyHint: true, openWorldHint: false });
      }
      expect(t.inputSchema.additionalProperties).toBe(false);
    }
    expect(jsonOf(replies1, 3).entity_count).toBe(300);

    const entFullBytes = textOf(replies1, 4).length;
    const entCompactBytes = textOf(replies1, 5).length;
    const entFieldsBytes = textOf(replies1, 6).length;
    expect(entCompactBytes).toBeLessThan(entFullBytes);
    expect(entFieldsBytes).toBeLessThan(entCompactBytes);
    expect(Object.keys(jsonOf(replies1, 5).entities[0]).sort()).toEqual(["bounds", "handle", "layer", "type"]);
    expect(Object.keys(jsonOf(replies1, 6).entities[0]).sort()).toEqual(["bounds", "handle", "type"]);

    const qFullBytes = textOf(replies1, 7).length;
    const qCompactBytes = textOf(replies1, 8).length;
    const qCountBytes = textOf(replies1, 9).length;
    expect(jsonOf(replies1, 7).length).toBe(300);
    expect(jsonOf(replies1, 8)).toMatchObject({ total: 300, next: 16 });
    expect(jsonOf(replies1, 8).handles.length).toBe(16);
    expect(jsonOf(replies1, 9).total).toBe(300);
    expect(qCompactBytes).toBeLessThan(qFullBytes);
    expect(qCountBytes).toBeLessThan(qCompactBytes);

    const solvedChanged = jsonOf(replies1, 10);
    const solvedAll = jsonOf(replies1, 11);
    const revision = solvedChanged.revision;
    expect(solvedChanged.converged).toBe(true);
    expect(solvedChanged.dof).toBe(0);
    expect(solvedChanged.over_constrained).toBe(false);
    expect(solvedChanged.entity_count).toBe(3);
    expect(solvedChanged.changed_count).toBe(2);
    expect(solvedChanged.entities.map((e: any) => e.handle)).toEqual(["2", "3"]);
    expect(solvedAll.changed_count).toBe(3);
    expect(textOf(replies1, 10).length).toBeLessThan(textOf(replies1, 11).length);

    const conflict = jsonOf(replies1, 12);
    expect(conflict.status).toBe("conflicting");
    expect(conflict.over_constrained).toBe(true);
    expect(conflict.converged).toBe(false);

    const step2Frames = [
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "agent", version: "1" } } },
      call(2, "preview", { revision, op: "move", handles: moveHandles, args: [10, 0] }),
      call(3, "preview", { revision, op: "move", handles: moveHandles, args: [10, 0], diff: true }),
      call(4, "preview", { revision, op: "move", handles: moveHandles, args: [10, 0], compact: true }),
      call(5, "preview", { revision: "0-0", op: "move", handles: ["1"], args: [10, 0], compact: true }),
      call(6, "draft_preview", { spec: richDraftSpec, png: true, width: 200, height: 150 }),
      call(7, "draft_preview", { spec: [{ op: "line", p1: [0, 0, 0], p2: [1, 1, 0] }] }),
      call(8, "draft_preview", { spec: [{ op: "bad_op" }] }),
      call(9, "draft_preview", { spec: [{ op: "circle", p1: [0, 0, 0], radius: 5 }] }),
    ];
    const run2 = Bun.spawnSync(["node", script, file], {
      stdin: Buffer.from(step2Frames.map(f => JSON.stringify({ jsonrpc: "2.0", ...f })).join("\n") + "\n"),
    });
    expect(run2.exitCode).toBe(0);
    const replies2 = run2.stdout.toString().trim().split("\n").map(s => JSON.parse(s));
    const prevFullBytes = textOf(replies2, 2).length;
    const prevDiff = jsonOf(replies2, 3);
    const prevCompact = jsonOf(replies2, 4);
    const prevCompactBytes = textOf(replies2, 4).length;
    expect(prevDiff.diff).toEqual({ added: 0, removed: 0, modified: 197, unchanged: 103, max_delta: 10 });
    expect(prevCompact.changes).toBeUndefined();
    expect(prevCompact.diff).toEqual(prevDiff.diff);
    expect(prevCompact.extents_delta).toEqual({ min: [0, 0, 0], max: [10, 0, 0] });
    expect(prevCompactBytes).toBeLessThan(prevFullBytes / 20);
    expect(replies2.find(r => r.id === 5).result.isError).toBe(true);

    const draftRes = replies2.find(r => r.id === 6).result;
    const draftJson = JSON.parse(draftRes.content[0].text);
    expect(draftJson.audit.clean).toBe(true);
    expect(draftJson.audit.errors).toBe(0);
    expect(draftJson.handles.length).toBe(richDraftSpec.length);
    expect(draftJson.summary.insunits).toBe(4);
    expect(draftRes.content[1].type).toBe("image");
    expect(draftRes.content[1].data).toStartWith("iVBOR");

    expect(jsonOf(replies2, 7).summary.entity_count).toBe(1);
    expect(replies2.find(r => r.id === 8).result.isError).toBe(true);
    expect(jsonOf(replies2, 9).summary.entity_count).toBe(1);

    expect(new Uint8Array(await Bun.file(file).arrayBuffer())).toEqual(drawing);
    const pct = (a: number, b: number) => `${((1 - b / a) * 100).toFixed(1)}%`;
    console.log(
      `mcp-budget: entities full=${entFullBytes}B compact=${entCompactBytes}B (${pct(entFullBytes, entCompactBytes)}) fields=${entFieldsBytes}B (${pct(entFullBytes, entFieldsBytes)}) | ` +
      `query full=${qFullBytes}B compact=${qCompactBytes}B (${pct(qFullBytes, qCompactBytes)}) count=${qCountBytes}B (${pct(qFullBytes, qCountBytes)}) | ` +
      `preview full=${prevFullBytes}B compact=${prevCompactBytes}B (${pct(prevFullBytes, prevCompactBytes)}) | ` +
      `solve all=${textOf(replies1, 11).length}B changed_only=${textOf(replies1, 10).length}B (${pct(textOf(replies1, 11).length, textOf(replies1, 10).length)})`,
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("engine.geom2d evaluates booleans, fillet, chamfer, offset, trim, extend, break, arrays and NURBS in main thread and worker", async () => {
  const rect = (x: number, y: number, w: number, h: number) => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  const quarterArc = {
    degree: 2,
    knots: [0, 0, 0, 1, 1, 1],
    controls: [
      { x: 1, y: 0, z: 0, w: 1 },
      { x: 1, y: 1, z: 0, w: Math.SQRT1_2 },
      { x: 0, y: 1, z: 0, w: 1 },
    ],
  };
  const diagLine = {
    degree: 1,
    knots: [0, 0, 1, 1],
    controls: [
      { x: 0, y: 0, z: 0, w: 1 },
      { x: 1, y: 1, z: 0, w: 1 },
    ],
  };

  using engine = await cadaver(await wasm(), { maxDrawings: 1 });
  expect(() => engine.geom2d(null as any)).toThrow();
  expect(() => engine.geom2d({ op: "unknown_op" })).toThrow();

  const a = rect(0, 0, 4, 4);
  const b = rect(2, 0, 4, 4);
  const u = engine.geom2d({ op: "union", a, b });
  const inter = engine.geom2d({ op: "intersection", a, b });
  const diff = engine.geom2d({ op: "difference", a, b });
  expect(u.area).toBeCloseTo(24, 12);
  expect(u.vertex_count).toBe(8);
  expect(inter.area).toBeCloseTo(8, 12);
  expect(diff.area).toBeCloseTo(8, 12);

  const l1 = { x1: 0, y1: 0, x2: 50, y2: 0 };
  const l2 = { x1: 0, y1: 0, x2: 0, y2: 50 };
  const f = engine.geom2d({ op: "fillet", line1: l1, line2: l2, radius: 10 });
  expect(f.has_arc).toBe(true);
  expect(f.arc.cx).toBeCloseTo(10, 9);
  expect(f.arc.cy).toBeCloseTo(10, 9);
  expect(f.arc.r).toBeCloseTo(10, 9);
  expect(Math.hypot(f.line1.x1 - f.arc.cx, f.line1.y1 - f.arc.cy)).toBeCloseTo(10, 9);
  expect(Math.hypot(f.line2.x1 - f.arc.cx, f.line2.y1 - f.arc.cy)).toBeCloseTo(10, 9);

  const ch = engine.geom2d({ op: "chamfer", line1: l1, line2: l2, dist1: 5, dist2: 12 });
  expect(Math.hypot(ch.bevel.x2 - ch.bevel.x1, ch.bevel.y2 - ch.bevel.y1)).toBeCloseTo(13, 9);

  const sq = rect(0, 0, 10, 10);
  const inward = engine.geom2d({ op: "offset", points: sq, distance: 1, closed: true, miter_limit: 4 });
  const outward = engine.geom2d({ op: "offset", points: sq, distance: -2, closed: true, miter_limit: 4 });
  expect(inward.closed).toBe(true);
  expect(inward.area).toBeCloseTo(64, 9);
  expect(outward.area).toBeCloseTo(196, 9);

  const base = { x1: 0, y1: 0, x2: 10, y2: 0 };
  const trimmed = engine.geom2d({
    op: "trim",
    line: base,
    pick: { x: 5, y: 0 },
    cutter_lines: [
      { x1: 3, y1: -5, x2: 3, y2: 5 },
      { x1: 7, y1: -5, x2: 7, y2: 5 },
    ],
    cutter_circles: [],
  });
  expect(trimmed.segments.length).toBe(2);
  expect(trimmed.segments[0].x2).toBeCloseTo(3, 9);
  expect(trimmed.segments[1].x1).toBeCloseTo(7, 9);

  const ext = engine.geom2d({
    op: "extend",
    line: { x1: 0, y1: 0, x2: 5, y2: 0 },
    extend_end: true,
    cutter_lines: [],
    cutter_circles: [{ cx: 15, cy: 0, r: 3 }],
  });
  expect(ext.segment.x2).toBeCloseTo(12, 9);

  const broken = engine.geom2d({
    op: "break_line",
    line: base,
    p1: { x: 2, y: 0 },
    p2: { x: 6, y: 0 },
  });
  expect(broken.segments.length).toBe(2);
  expect(broken.segments[0].x2).toBeCloseTo(2, 9);
  expect(broken.segments[1].x1).toBeCloseTo(6, 9);

  const rectArr = engine.geom2d({
    op: "array_rect",
    segments: [{ x1: 0, y1: 0, x2: 2, y2: 0 }],
    rows: 3,
    cols: 4,
    row_spacing: 10,
    col_spacing: 20,
  });
  expect(rectArr.segments.length).toBe(11);
  expect(rectArr.segments[10].x1).toBeCloseTo(60, 9);

  const polarArr = engine.geom2d({
    op: "array_polar",
    segments: [{ x1: 10, y1: 0, x2: 12, y2: 0 }],
    center: { x: 0, y: 0 },
    count: 6,
    total_angle_deg: 360,
    rotate_items: true,
  });
  expect(polarArr.segments.length).toBe(5);
  expect(polarArr.segments[2].x1).toBeCloseTo(-10, 9);

  const mid = engine.geom2d({ op: "nurbs_eval", curve: quarterArc, u: 0.5 });
  expect(mid.x).toBeCloseTo(Math.SQRT1_2, 12);
  expect(mid.y).toBeCloseTo(Math.SQRT1_2, 12);

  const split = engine.geom2d({ op: "nurbs_split", curve: quarterArc, u: 0.375 });
  expect(split.left.knots.length).toBe(6);
  expect(split.right.knots.length).toBe(6);
  const orig = engine.geom2d({ op: "nurbs_eval", curve: quarterArc, u: 0.25 });
  const left = engine.geom2d({ op: "nurbs_eval", curve: split.left, u: 0.25 });
  expect(left.x).toBeCloseTo(orig.x, 12);
  expect(left.y).toBeCloseTo(orig.y, 12);

  const hits = engine.geom2d({ op: "nurbs_intersect", curve: quarterArc, curve_b: diagLine, tolerance: 1e-7 });
  expect(hits.points.length).toBe(1);
  expect(hits.points[0].x).toBeCloseTo(Math.SQRT1_2, 7);
  expect(hits.points[0].y).toBeCloseTo(Math.SQRT1_2, 7);
  expect(engine.stats().drawings).toBe(0);

  await using w = await worker(await wasm(), { maxDrawings: 1 });
  const wu = await w.geom2d({ op: "union", a, b });
  expect(wu.area).toBeCloseTo(24, 12);
  expect((await w.stats()).drawings).toBe(0);
});

test("MCP stdio geom2d evaluates booleans, fillet, offset and NURBS split without modifying the drawing", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "cadaver-mcp-geom2d-"));
  const file = join(dir, "drawing.dxf");
  const rect = (x: number, y: number, w: number, h: number) => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  const quarterArc = {
    degree: 2,
    knots: [0, 0, 0, 1, 1, 1],
    controls: [
      { x: 1, y: 0, z: 0, w: 1 },
      { x: 1, y: 1, z: 0, w: Math.SQRT1_2 },
      { x: 0, y: 1, z: 0, w: 1 },
    ],
  };
  try {
    await Bun.write(file, bytes);
    const script = join(dirname(process.env.CADAVER_WASM ?? "dist/cadaver.wasm"), "mcp.js");
    const call = (id: number, name: string, args: unknown) => ({ id, method: "tools/call", params: { name, arguments: args } });
    const frames = [
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
      { id: 2, method: "tools/list" },
      call(3, "geom2d", { op: "union", a: rect(0, 0, 4, 4), b: rect(2, 0, 4, 4) }),
      call(4, "geom2d", { op: "difference", a: rect(0, 0, 4, 4), b: rect(2, 0, 4, 4) }),
      call(5, "geom2d", { op: "fillet", line1: { x1: 0, y1: 0, x2: 50, y2: 0 }, line2: { x1: 0, y1: 0, x2: 0, y2: 50 }, radius: 10 }),
      call(6, "geom2d", { op: "offset", points: rect(0, 0, 10, 10), distance: 1, closed: true }),
      call(7, "geom2d", { op: "nurbs_split", curve: quarterArc, u: 0.375 }),
      call(8, "geom2d", { op: "nurbs_eval", curve: quarterArc, u: 0.25 }),
      call(9, "geom2d", { op: "bad_op" }),
      call(10, "geom2d", { op: "union", a: rect(0, 0, 4, 4), b: rect(2, 0, 4, 4), extra: 1 }),
    ];
    const run = Bun.spawnSync(["node", script, file], {
      stdin: Buffer.from(frames.map(f => JSON.stringify({ jsonrpc: "2.0", ...f })).join("\n") + "\n"),
    });
    expect(run.exitCode).toBe(0);
    const replies = run.stdout.toString().trim().split("\n").map(s => JSON.parse(s));
    const jsonOf = (id: number) => JSON.parse(replies.find(r => r.id === id).result.content[0].text);

    const toolList = replies.find(r => r.id === 2).result.tools;
    expect(toolList.length).toBe(10);
    const geomTool = toolList.find((t: any) => t.name === "geom2d");
    expect(geomTool.annotations).toEqual({ readOnlyHint: true, openWorldHint: false });
    expect(geomTool.inputSchema.additionalProperties).toBe(false);

    expect(jsonOf(3).area).toBeCloseTo(24, 12);
    expect(jsonOf(4).area).toBeCloseTo(8, 12);
    const f = jsonOf(5);
    expect(f.has_arc).toBe(true);
    expect(Math.hypot(f.line1.x1 - f.arc.cx, f.line1.y1 - f.arc.cy)).toBeCloseTo(10, 9);
    expect(Math.hypot(f.line2.x1 - f.arc.cx, f.line2.y1 - f.arc.cy)).toBeCloseTo(10, 9);
    expect(jsonOf(6).area).toBeCloseTo(64, 9);
    const split = jsonOf(7);
    expect(split.left.knots.length).toBe(6);
    expect(split.right.knots.length).toBe(6);
    const origPt = jsonOf(8);
    expect(origPt.x * origPt.x + origPt.y * origPt.y).toBeCloseTo(1, 12);
    expect(replies.find(r => r.id === 9).result.isError).toBe(true);
    expect(replies.find(r => r.id === 10).result.isError).toBe(true);
    expect(new Uint8Array(await Bun.file(file).arrayBuffer())).toEqual(bytes);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("Wasm and worker runLisp/runScript execute AutoLISP and .scr scripts", async () => {
  await using engine = await cadaver(await wasm(), { maxDrawings: 2 });
  const code = `(princ "wasm-ok") (entmake '((0 . "LAYER") (2 . "WALLS") (62 . 3))) (entmake '((0 . "LINE") (8 . "WALLS") (62 . 7) (10 0.0 0.0 0.0) (11 10.0 0.0 0.0))) (setq ss (ssget "X" '((0 . "LINE")))) (setq en (ssname ss 0)) (setq ed (entget en)) (entmod (subst (cons 62 1) (assoc 62 ed) ed)) (cdr (assoc 62 (entget en)))`;
  const created = engine.runLisp(code);
  expect(created.doc).not.toBeNull();
  expect(created.result).toBe("1");
  expect(created.output).toBe("wasm-ok");
  expect(created.entities).toBe(1);
  expect(created.layers).toBe(2);
  expect(created.created).toBe(1);
  expect(created.modified).toBe(1);
  expect(created.dirty).toBe(true);

  const preview = created.doc.previewLisp(`(entmake '((0 . "CIRCLE") (8 . "WALLS") (10 2 2 0) (40 . 1)))`, { diff: true });
  expect(preview.entities).toBe(2);
  expect(preview.diff.added).toBe(1);
  expect(created.doc.summary().entity_count).toBe(1);

  const scr = "; batch\n-LAYER M STEEL C 4 STEEL \n(entmake '((0 . \"LINE\") (8 . \"STEEL\") (10 0 0 0) (11 5 0 0)))\nMOVE ALL  0,0 2,3\n";
  const sres = created.doc.runScript(scr);
  expect(sres.entities).toBe(2);
  expect(created.doc.summary().entity_count).toBe(2);
  created.doc.close();

  await using w = await worker(await wasm(), { maxDrawings: 2 });
  const wr = await w.runLisp(`(princ "w") (+ 20 22)`);
  expect(wr.result).toBe("42");
  expect(wr.output).toBe("w");
  expect(wr.doc).not.toBeNull();
  const dry = await w.runScript(`(entmake '((0 . "POINT") (10 1 2 0)))`, { dryRun: true });
  expect(dry.doc).toBeNull();
  expect(dry.entities).toBe(1);
  await wr.doc.close();
});

test("MCP stdio run_lisp supports dry_run preview, diff and revision-checked writes", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "cadaver-mcp-lisp-"));
  const file = join(dir, "drawing.dxf");
  const outCopy = join(dir, "out.dxf");
  try {
    await Bun.write(file, bytes);
    const script = join(dirname(process.env.CADAVER_WASM ?? "dist/cadaver.wasm"), "mcp.js");
    const call = (id: number, name: string, args: unknown) => ({ id, method: "tools/call", params: { name, arguments: args } });
    const runFrames = (frames: unknown[]) => {
      const run = Bun.spawnSync(["node", script, file], {
        stdin: Buffer.from(frames.map(f => JSON.stringify({ jsonrpc: "2.0", ...f })).join("\n") + "\n"),
      });
      expect(run.exitCode).toBe(0);
      return run.stdout.toString().trim().split("\n").map(s => JSON.parse(s));
    };

    const r1 = runFrames([
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
      call(2, "run_lisp", { code: `(princ "preview") (entmake '((0 . "CIRCLE") (8 . "0") (10 2 2 0) (40 . 1)))`, diff: true }),
      call(3, "run_lisp", { code: `(entmake '((0 . "POINT") (10 1 2 0)))`, dry_run: true, output_path: outCopy }),
      call(4, "run_lisp", { code: `(entmake '((0 . "POINT") (10 1 2 0)))`, dry_run: false, revision: "stale", output_path: outCopy }),
      call(5, "run_lisp", { code: `(entmake '((0 . "POINT") (10 1 2 0)))`, dry_run: false, output_path: outCopy }),
    ]);
    const p1 = JSON.parse(r1.find(r => r.id === 2).result.content[0].text);
    expect(p1.dry_run).toBe(true);
    expect(p1.output).toBe("preview");
    expect(p1.entities).toBe(2);
    expect(p1.diff.added).toBe(1);
    expect(r1.find(r => r.id === 3).result.isError).toBe(true);
    expect(r1.find(r => r.id === 4).result.isError).toBe(true);
    expect(r1.find(r => r.id === 5).result.isError).toBe(true);
    expect(new Uint8Array(await Bun.file(file).arrayBuffer())).toEqual(bytes);

    const rev = p1.revision;
    const r2 = runFrames([
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
      call(2, "run_lisp", { code: `; script\n(entmake '((0 . "CIRCLE") (8 . "0") (10 5 5 0) (40 . 2)))`, mode: "script", dry_run: false, revision: rev, output_path: outCopy }),
      call(3, "summary", {}),
    ]);
    const wOut = JSON.parse(r2.find(r => r.id === 2).result.content[0].text);
    expect(wOut.saved).toBe(true);
    expect(wOut.output_path).toBe(outCopy);
    expect(wOut.entities).toBe(2);
    expect(JSON.parse(r2.find(r => r.id === 3).result.content[0].text).entity_count).toBe(1);
    expect(new Uint8Array(await Bun.file(file).arrayBuffer())).toEqual(bytes);

    await using eng = await cadaver(await wasm(), { maxDrawings: 1 });
    const outDoc = eng.open(new Uint8Array(await Bun.file(outCopy).arrayBuffer()));
    expect(outDoc.summary().entity_count).toBe(2);
    outDoc.close();

    const r3 = runFrames([
      { id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
      call(2, "run_lisp", { code: `(entmake '((0 . "CIRCLE") (8 . "0") (10 5 5 0) (40 . 2)))`, dry_run: false, revision: rev, in_place: true }),
      call(3, "summary", {}),
      call(4, "run_lisp", { code: `(entmake '((0 . "POINT") (10 1 1 0)))`, dry_run: false, revision: rev, in_place: true }),
    ]);
    const ip = JSON.parse(r3.find(r => r.id === 2).result.content[0].text);
    expect(ip.saved).toBe(true);
    expect(ip.revision).not.toBe(rev);
    expect(JSON.parse(r3.find(r => r.id === 3).result.content[0].text).entity_count).toBe(2);
    expect(r3.find(r => r.id === 4).result.isError).toBe(true);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("reusable scratch buffers show zero linear memory drift across 100 mixed cycles", async () => {
  using engine = await cadaver(await wasm());
  const dxf = new TextEncoder().encode(
    "0\nSECTION\n2\nENTITIES\n" +
    "0\nLINE\n5\n10\n8\n0\n10\n0\n20\n0\n11\n10\n21\n0\n" +
    "0\nCIRCLE\n5\n11\n8\n0\n10\n5\n20\n4\n40\n2\n" +
    "0\nENDSEC\n0\nEOF\n",
  );
  let settled = 0;
  for (let i = 0; i < 100; i++) {
    using doc = engine.open(dxf);
    expect(doc.summary().entity_count).toBe(2);
    expect(doc.tables().layers.length).toBeGreaterThanOrEqual(1);
    expect(doc.entities("", "", 0, 16).returned).toBe(2);
    expect(doc.audit().errors).toBe(0);
    expect(doc.query([-1, -1, -1], [20, 20, 1]).length).toBe(2);
    expect(doc.edit({ op: "move", args: [1, 2], handles: ["10"] }).selected).toBe(1);
    expect(doc.runLisp(`(entmake '((0 . "POINT") (10 1 2 0)))`).entities).toBe(3);
    expect(doc.solveConstraints([
      { kind: "fixed", a: "10", first: 0, value: 0, value2: 0 },
      { kind: "horizontal", a: "10" },
      { kind: "distance", a: "10", value: 10 },
    ]).converged).toBe(true);
    expect(doc.svg(160, 120)).toContain("<svg");
    expect([...doc.png(160, 120, 0x181a1fff).slice(0, 4)]).toEqual([137, 80, 78, 71]);
    expect(engine.geom2d({
      op: "union",
      a: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }],
      b: [{ x: 2, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 2, y: 4 }],
    }).area).toBeCloseTo(24, 12);
    if (i === 5) settled = engine.stats().bytes;
  }
  expect(settled).toBeGreaterThan(0);
  expect(engine.stats()).toEqual({ bytes: settled, drawings: 0 });
});

test("worker supports optional zero-copy ArrayBuffer transfer on open and runLisp", async () => {
  await using w = await worker(await wasm(), { maxDrawings: 2 });
  const copy1 = bytes.slice();
  const doc = await w.open(copy1, { transfer: true });
  expect(copy1.byteLength).toBe(0);
  expect((await doc.summary()).entity_count).toBe(1);
  await doc.close();

  const copy2 = bytes.slice();
  const res = await w.runLisp(`(entmake '((0 . "POINT") (10 1 2 0)))`, { data: copy2, transfer: true });
  expect(copy2.byteLength).toBe(0);
  expect(res.entities).toBe(2);
  await res.doc.close();
});

test("pool queues work, runs bounded maps, reports stats and rejects waiters on close", async () => {
  await using p = await pool(await wasm(), { size: 2, maxInput: bytes.length * 4, maxPixels: 65536, queue: true });
  expect(p.stats()).toEqual({ size: 2, active: 0, busy: 0, queued: 0 });

  const docs = await Promise.all([
    p.open(bytes),
    p.open(bytes),
  ]);
  expect(p.stats()).toEqual({ size: 2, active: 2, busy: 2, queued: 0 });

  const queuedDoc = p.open(bytes);
  expect(p.stats().queued).toBe(1);
  await docs[0].close();
  const doc3 = await queuedDoc;
  expect((await doc3.summary()).entity_count).toBe(1);
  await docs[1].close();
  await doc3.close();
  expect(p.stats().busy).toBe(0);
  expect(p.stats().queued).toBe(0);

  const items = Array.from({ length: 8 }, (_, i) => i + 1);
  const results = await p.map(items, async (eng, n) => {
    await using d = await eng.open(bytes);
    await d.edit({ op: "move", args: [n, 0], handles: ["20"] });
    return (await d.entities("LINE")).entities[0].start[0];
  });
  expect(results).toEqual(items.map(n => 1 + n));

  const held = await Promise.all([p.open(bytes), p.open(bytes)]);
  const pending = p.open(bytes);
  expect(p.stats().queued).toBe(1);
  const closing = p.close();
  expect(await failure(pending)).toContain("closed");
  await closing;
  await Promise.all(held.map(d => d.close()));
});
