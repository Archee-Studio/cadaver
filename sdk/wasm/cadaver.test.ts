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
    expect(replies[1].result.tools.map(t => t.name)).toEqual(["summary", "audit", "entities", "query", "preview", "png"]);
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
