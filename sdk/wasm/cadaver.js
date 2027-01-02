const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function cadaver(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const api = instance.exports;
  api.__wasm_call_ctors?.();
  const ctx = api.cadaver_ctx_new();
  if (!ctx) throw new Error("Cannot create a Cadaver context");
  const live = new Set();
  let closed = false;

  function run(task) {
    if (closed) throw new Error("Cadaver is closed");
    const buffers = [];
    function alloc(n) {
      if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) throw new RangeError("Invalid buffer length");
      if (!n) return 0;
      const p = api.blood_alloc(n, 16) >>> 0;
      if (!p) throw new RangeError("Wasm allocation failed");
      buffers.push([p, n]);
      return p;
    }
    function input(data) {
      const p = alloc(data.length);
      new Uint8Array(api.memory.buffer, p, data.length).set(data);
      return [p, data.length];
    }
    const slot = () => alloc(8);
    const read = p => new DataView(api.memory.buffer).getBigUint64(p, true);
    function check(rc) {
      if (!rc) return;
      const n = slot();
      if (api.cadaver_ctx_last_error(ctx, 0, 0, n) === 1) {
        const size = Number(read(n));
        const p = alloc(size);
        if (!api.cadaver_ctx_last_error(ctx, p, size, n)) {
          throw new Error(decoder.decode(new Uint8Array(api.memory.buffer, p, size)));
        }
      }
      throw new Error(`Cadaver error ${rc}`);
    }
    try {
      return task({ alloc, input, slot, read, check });
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) closed = true;
      throw error;
    } finally {
      if (!closed) for (const [p, n] of buffers.reverse()) api.blood_free(p, n);
    }
  }

  function open(data) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const doc = run(({ input, slot, read, check }) => {
      const handle = slot();
      check(api.cadaver_open_bytes(ctx, ...input(bytes), 0, 0, handle));
      return read(handle);
    });
    live.add(doc);

    function call(name, ...args) {
      if (!live.has(doc)) throw new Error("Drawing is closed");
      return run(({ alloc, input, slot, read, check }) => {
        const fn = api["cadaver_doc_" + name];
        const values = args.flatMap(v => typeof v === "string" ? input(encoder.encode(v)) : [v]);
        const n = slot();
        const query = name === "query_bbox";
        const rc = fn(ctx, doc, ...values, 0, 0, n);
        if (rc !== 1) check(rc);
        const count = Number(read(n));
        const p = alloc(count * (query ? 8 : 1));
        if (rc) check(fn(ctx, doc, ...values, p, count, n));
        const used = Number(read(n));
        if (used > count) throw new RangeError("Output changed size");
        return query ? new BigUint64Array(api.memory.buffer, p, used).slice()
          : new Uint8Array(api.memory.buffer, p, used).slice();
      });
    }
    const json = (...args) => JSON.parse(decoder.decode(call(...args)));
    return {
      summary: () => json("summary_json"),
      tables: () => json("tables_json"),
      audit: () => json("audit_json", 0),
      edit: op => json("apply_edit", JSON.stringify(op)),
      query(min, max) {
        if (min.length !== 3 || max.length !== 3 || ![...min, ...max].every(Number.isFinite)) {
          throw new TypeError("Expected two XYZ points");
        }
        return call("query_bbox", ...min, ...max);
      },
      bytes: () => call("bytes"),
      save: format => call("save_bytes", format),
      glb: () => call("export_glb"),
      svg(w, h) {
        if (![w,h].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError("Invalid SVG size");
        return decoder.decode(call("render_svg", BigInt(w), BigInt(h)));
      },
      pdf: (w, h) => call("render_pdf", w, h),
      png(w, h, color = 0xffffffff) {
        if (![w,h].every(n => Number.isInteger(n) && n > 0 && n <= 65535)) throw new RangeError("Invalid PNG size");
        return call("render_png", w, h, color);
      },
      close() {
        if (!closed && live.delete(doc)) api.cadaver_doc_free(doc);
      },
    };
  }
  return {
    open,
    close() {
      if (closed) return;
      for (const doc of live) api.cadaver_doc_free(doc);
      live.clear();
      api.cadaver_ctx_free(ctx);
      closed = true;
    },
  };
}
