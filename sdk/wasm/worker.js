import { cadaver } from "./cadaver.js";

let engine;
const drawings = new Map();

self.onmessage = async ({ data: { id, doc, name, args } }) => {
  try {
    let value;
    if (!engine && name === "start") {
      engine = await cadaver(...args);
    } else if (!doc && name === "open") {
      const drawing = engine.open(args[0]);
      drawings.set(id, drawing);
      value = { doc: id, names: Object.keys(drawing) };
    } else if (!doc && name === "draft") {
      const { doc: drawing, handles } = engine.draft(args[0]);
      drawings.set(id, drawing);
      value = { doc: id, names: Object.keys(drawing), handles };
    } else if (!doc && name === "geom2d") {
      value = engine.geom2d(args[0]);
    } else if (!doc && name === "stats") {
      value = engine.stats();
    } else {
      const drawing = drawings.get(doc);
      if (!drawing) throw new Error("Drawing is closed");
      if (!Object.hasOwn(drawing, name)) throw new Error("Unknown drawing method");
      value = drawing[name](...args);
      if (name === "close") drawings.delete(doc);
    }
    self.postMessage({ id, value }, ArrayBuffer.isView(value) ? [value.buffer] : []);
  } catch (error) {
    self.postMessage({ id, error: error.message, fatal: error instanceof WebAssembly.RuntimeError });
  }
};
