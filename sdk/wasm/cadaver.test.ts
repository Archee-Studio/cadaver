import { expect, test } from "bun:test";
import { cadaver, worker } from "./cadaver.js";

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
