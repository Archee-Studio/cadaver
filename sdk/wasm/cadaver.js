const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function cadaver(bytes, { maxInput = 0xffffffff, maxPixels = 0xffffffff, maxDrawings = 0xffffffff } = {}) {
  if (![maxInput, maxPixels, maxDrawings].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError("Invalid budget");
  const loaded = await WebAssembly.instantiate(bytes, {});
  let api = (loaded.instance ?? loaded).exports;
  api.__wasm_call_ctors?.();
  const ctx = api.cadaver_ctx_new();
  if (!ctx) throw new Error("Cannot create a Cadaver context");
  const live = new Set();

  function release() {
    live.clear();
    api = null;
  }

  function close() {
    if (!api) return;
    try {
      for (const doc of live) api.cadaver_doc_free(doc);
      api.cadaver_ctx_free(ctx);
    } finally {
      release();
    }
  }

  function run(task) {
    if (!api) throw new Error("Cadaver is closed");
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
      if (error instanceof WebAssembly.RuntimeError) release();
      throw error;
    } finally {
      if (api) for (const [p, n] of buffers.reverse()) api.blood_free(p, n);
    }
  }

  function open(data) {
    if (live.size >= maxDrawings) throw new RangeError("Drawing budget exceeded");
    if (!(data instanceof ArrayBuffer || data instanceof Uint8Array)) throw new TypeError("Expected drawing bytes");
    if (data.byteLength > maxInput) throw new RangeError("Input budget exceeded");
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const doc = run(({ input, slot, read, check }) => {
      const handle = slot();
      check(api.cadaver_open_bytes(ctx, ...input(bytes), 0, 0, handle));
      return read(handle);
    });
    return bind(doc);
  }

  function draft(spec) {
    if (live.size >= maxDrawings) throw new RangeError("Drawing budget exceeded");
    if (!Array.isArray(spec)) throw new TypeError("Expected draft spec array");
    const encoded = encoder.encode(JSON.stringify(spec));
    if (encoded.length > maxInput) throw new RangeError("Input budget exceeded");
    const { handle, handles } = run(({ alloc, input, slot, read, check }) => {
      const outDoc = slot();
      const n = slot();
      const specArg = input(encoded);
      const rc = api.cadaver_build_draft_json(ctx, ...specArg, outDoc, 0, 0, n);
      if (rc !== 1) check(rc);
      const count = Number(read(n));
      const p = alloc(count);
      if (rc) check(api.cadaver_build_draft_json(ctx, ...specArg, outDoc, p, count, n));
      const used = Number(read(n));
      const docHandle = read(outDoc);
      if (used > count) {
        if (docHandle) api.cadaver_doc_free(docHandle);
        throw new RangeError("Output changed size");
      }
      try {
        const parsed = JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer, p, used)));
        return { handle: docHandle, handles: parsed.handles };
      } catch (error) {
        if (docHandle) api.cadaver_doc_free(docHandle);
        throw error;
      }
    });
    return { doc: bind(handle), handles };
  }

  function geom2d(request) {
    if (!request || typeof request !== "object" || Array.isArray(request) || typeof request.op !== "string" || !request.op) {
      throw new TypeError("Expected geom2d request object");
    }
    const encoded = encoder.encode(JSON.stringify(request));
    if (encoded.length > maxInput) throw new RangeError("Input budget exceeded");
    return run(({ alloc, input, slot, read, check }) => {
      const n = slot();
      const reqArg = input(encoded);
      const rc = api.cadaver_geom2d_json(ctx, ...reqArg, 0, 0, n);
      if (rc !== 1) check(rc);
      const count = Number(read(n));
      const p = alloc(count);
      if (rc) check(api.cadaver_geom2d_json(ctx, ...reqArg, p, count, n));
      const used = Number(read(n));
      if (used > count) throw new RangeError("Output changed size");
      return JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer, p, used)));
    });
  }

  function runLisp(code, { data = null, mode = "lisp", dryRun = false, format = "", name = "" } = {}) {
    if (typeof code !== "string") throw new TypeError("Expected AutoLISP code string");
    if (mode !== "lisp" && mode !== "script" && mode !== "scr") throw new TypeError("Expected mode 'lisp' or 'script'");
    if (!dryRun && live.size >= maxDrawings) throw new RangeError("Drawing budget exceeded");
    let rawBytes = new Uint8Array(0);
    if (data !== null && data !== undefined) {
      if (!(data instanceof ArrayBuffer || data instanceof Uint8Array)) throw new TypeError("Expected drawing bytes");
      if (data.byteLength > maxInput) throw new RangeError("Input budget exceeded");
      rawBytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    }
    const encoded = encoder.encode(JSON.stringify({ code, mode, dry_run: Boolean(dryRun), format, name }));
    if (encoded.length > maxInput) throw new RangeError("Input budget exceeded");
    const { handle, report } = run(({ alloc, input, slot, read, check }) => {
      const outDoc = slot();
      const n = slot();
      const dataArg = input(rawBytes);
      const reqArg = input(encoded);
      const capacity = Math.min(65536, 512 + 4 * code.length);
      const first = alloc(capacity);
      const rc = api.cadaver_run_lisp_json(ctx, ...dataArg, ...reqArg, outDoc, first, capacity, n);
      if (rc !== 1) check(rc);
      const count = Number(read(n));
      const p = rc ? alloc(count) : first;
      if (!rc && count > capacity) throw new RangeError("Output exceeded capacity");
      if (rc) check(api.cadaver_run_lisp_json(ctx, ...dataArg, ...reqArg, outDoc, p, count, n));
      const used = Number(read(n));
      const docHandle = read(outDoc);
      if (used > count) {
        if (docHandle) api.cadaver_doc_free(docHandle);
        throw new RangeError("Output changed size");
      }
      try {
        const parsed = JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer, p, used)));
        return { handle: docHandle, report: parsed };
      } catch (error) {
        if (docHandle) api.cadaver_doc_free(docHandle);
        throw error;
      }
    });
    return { doc: handle ? bind(handle) : null, ...report };
  }

  function runScript(script, options = {}) {
    return runLisp(script, { ...options, mode: "script" });
  }

  function diffDocs(docA, docB, tolerance = 1e-6) {
    if (!Number.isFinite(tolerance) || tolerance < 0) throw new RangeError("Invalid tolerance");
    return run(({ alloc, slot, read, check }) => {
      const n = slot();
      const rc = api.cadaver_doc_diff_json(ctx, docA, docB, tolerance, 0, 0, n);
      if (rc !== 1) check(rc);
      const count = Number(read(n));
      const p = alloc(count);
      if (rc) check(api.cadaver_doc_diff_json(ctx, docA, docB, tolerance, p, count, n));
      const used = Number(read(n));
      if (used > count) throw new RangeError("Output changed size");
      return JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer, p, used)));
    });
  }

  function extentsDelta(before, after) {
    if (!before || !after) return null;
    return {
      min: after.min.map((v, i) => v - before.min[i]),
      max: after.max.map((v, i) => v - before.max[i]),
    };
  }

  function bind(doc) {
    live.add(doc);
    let disposed = false;

    function call(name, ...args) {
      if (disposed || !live.has(doc)) throw new Error("Drawing is closed");
      return run(({ alloc, input, slot, read, check }) => {
        const fn = api["cadaver_doc_" + name];
        const values = args.flatMap(v => typeof v === "string" ? input(encoder.encode(v)) : [v]);
        const n = slot();
        const query = name === "query_bbox";
        const capacity = (name === "apply_edit" || name === "run_lisp") ? Math.min(65536, 512 + 16 * args[0].length) : 0;
        const first = alloc(capacity);
        const rc = fn(ctx, doc, ...values, first, capacity, n);
        if (rc !== 1) check(rc);
        const count = Number(read(n));
        const p = rc ? alloc(count * (query ? 8 : 1)) : first;
        if (!rc && count > capacity) throw new RangeError("Output exceeded capacity");
        if (rc) check(fn(ctx, doc, ...values, p, count, n));
        const used = Number(read(n));
        if (used > count) throw new RangeError("Output changed size");
        return query ? new BigUint64Array(api.memory.buffer, p, used).slice()
          : new Uint8Array(api.memory.buffer, p, used).slice();
      });
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (live.delete(doc)) api.cadaver_doc_free(doc);
    }

    const json = (...args) => JSON.parse(decoder.decode(call(...args)));
    return {
      summary: () => json("summary_json"),
      tables: () => json("tables_json"),
      entities(kind = "", layer = "", offset = 0, limit = 256) {
        if (typeof kind !== "string" || typeof layer !== "string") throw new TypeError("Invalid filter");
        if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1) throw new RangeError("Invalid page");
        return json("entities_json", kind, layer, BigInt(offset), BigInt(limit));
      },
      audit: () => json("audit_json", 0),
      edit: op => json("apply_edit", JSON.stringify(op)),
      runLisp(code, { mode = "lisp", dryRun = false, format = "", name = "" } = {}) {
        if (typeof code !== "string") throw new TypeError("Expected AutoLISP code string");
        if (mode !== "lisp" && mode !== "script" && mode !== "scr") throw new TypeError("Expected mode 'lisp' or 'script'");
        return json("run_lisp", JSON.stringify({ code, mode, dry_run: Boolean(dryRun), format, name }));
      },
      runScript(script, options = {}) {
        if (typeof script !== "string") throw new TypeError("Expected script string");
        return json("run_lisp", JSON.stringify({ code: script, mode: "script", dry_run: Boolean(options.dryRun), format: options.format ?? "", name: options.name ?? "" }));
      },
      previewLisp(code, { mode = "lisp", diff = false, tolerance = 1e-6, format = "", name = "" } = {}) {
        if (disposed || !live.has(doc)) throw new Error("Drawing is closed");
        if (typeof code !== "string") throw new TypeError("Expected AutoLISP code string");
        if (mode !== "lisp" && mode !== "script" && mode !== "scr") throw new TypeError("Expected mode 'lisp' or 'script'");
        if (diff && (!Number.isFinite(tolerance) || tolerance < 0)) throw new RangeError("Invalid tolerance");
        if (!diff) {
          return json("run_lisp", JSON.stringify({ code, mode, dry_run: true, format, name }));
        }
        if (live.size >= maxDrawings) throw new RangeError("Drawing budget exceeded");
        const copyHandle = run(({ slot, check, read }) => {
          const handle = slot();
          check(api.cadaver_doc_clone(ctx, doc, handle));
          return read(handle);
        });
        const copy = bind(copyHandle);
        try {
          const beforeExtents = json("summary_json").extents;
          const report = copy.runLisp(code, { mode, dryRun: false, format, name });
          const { checked_entities, errors: audit_errors, warnings: audit_warnings } = copy.audit();
          const afterExtents = copy.summary().extents;
          const fullDiff = diffDocs(doc, copyHandle, tolerance);
          let max_delta = 0;
          for (const entry of fullDiff.entries) {
            if (entry.max_delta > max_delta) max_delta = entry.max_delta;
          }
          return {
            ...report,
            checked_entities,
            audit_errors: report.audit_ran ? report.audit_errors : audit_errors,
            audit_warnings: report.audit_ran ? report.audit_warnings : audit_warnings,
            before_extents: beforeExtents,
            after_extents: afterExtents,
            extents_delta: extentsDelta(beforeExtents, afterExtents),
            diff: {
              added: fullDiff.added,
              removed: fullDiff.removed,
              modified: fullDiff.modified,
              unchanged: fullDiff.unchanged,
              max_delta,
            },
          };
        } finally {
          copy.close();
        }
      },
      preview(op, { diff = false, tolerance = 1e-6 } = {}) {
        if (disposed || !live.has(doc)) throw new Error("Drawing is closed");
        if (diff && (!Number.isFinite(tolerance) || tolerance < 0)) throw new RangeError("Invalid tolerance");
        if (live.size >= maxDrawings) throw new RangeError("Drawing budget exceeded");
        const copyHandle = run(({ slot, check, read }) => {
          const handle = slot();
          check(api.cadaver_doc_clone(ctx, doc, handle));
          return read(handle);
        });
        const copy = bind(copyHandle);
        try {
          const beforeExtents = diff ? json("summary_json").extents : null;
          const report = copy.edit(op);
          const { checked_entities, errors, warnings } = copy.audit();
          if (!diff) return { ...report, checked_entities, errors, warnings };
          const afterExtents = copy.summary().extents;
          const fullDiff = diffDocs(doc, copyHandle, tolerance);
          let max_delta = 0;
          for (const entry of fullDiff.entries) {
            if (entry.max_delta > max_delta) max_delta = entry.max_delta;
          }
          return {
            ...report,
            checked_entities,
            errors,
            warnings,
            before_extents: beforeExtents,
            after_extents: afterExtents,
            extents_delta: extentsDelta(beforeExtents, afterExtents),
            diff: {
              added: fullDiff.added,
              removed: fullDiff.removed,
              modified: fullDiff.modified,
              unchanged: fullDiff.unchanged,
              max_delta,
            },
          };
        } finally {
          copy.close();
        }
      },
      solve: joints => json("solve", JSON.stringify(joints)),
      solveConstraints: request => json("solve_constraints", JSON.stringify(request)),
      query(min, max) {
        if (min.length !== 3 || max.length !== 3 || ![...min, ...max].every(Number.isFinite) || min.some((v, i) => v > max[i])) {
          throw new TypeError("Expected two XYZ points");
        }
        return call("query_bbox", ...min, ...max);
      },
      bytes: () => call("bytes"),
      save(format) {
        if (typeof format !== "string" || !format) throw new TypeError("Expected an output format");
        return call("save_bytes", format);
      },
      glb: () => call("export_glb"),
      svg(w, h) {
        if (![w,h].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError("Invalid SVG size");
        return decoder.decode(call("render_svg", BigInt(w), BigInt(h)));
      },
      pdf: (w, h) => call("render_pdf", w, h),
      png(w, h, color = 0xffffffff) {
        if (![w,h].every(n => Number.isInteger(n) && n > 0 && n <= 65535)) throw new RangeError("Invalid PNG size");
        if (w * h > maxPixels) throw new RangeError("Pixel budget exceeded");
        return call("render_png", w, h, color);
      },
      close: dispose,
      [Symbol.dispose]: dispose,
    };
  }
  return {
    open,
    draft,
    geom2d,
    runLisp,
    runScript,
    stats() {
      if (!api) throw new Error("Cadaver is closed");
      return { bytes: api.memory.buffer.byteLength, drawings: live.size };
    },
    close,
    [Symbol.dispose]: close,
  };
}

export async function worker(bytes, options) {
  const thread = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  const pending = new Map();
  let next = 0;
  let closed = false;

  function stop(error) {
    if (closed) return;
    closed = true;
    thread.terminate();
    for (const task of pending.values()) task.reject(error);
    pending.clear();
  }

  function send(doc, name, ...args) {
    return new Promise((resolve, reject) => {
      if (closed) throw new Error("Cadaver is closed");
      const id = ++next;
      thread.postMessage({ id, doc, name, args });
      pending.set(id, { resolve, reject });
    });
  }

  thread.onerror = e => stop(new Error(e.message || "Worker failed"));
  thread.onmessageerror = () => stop(new Error("Invalid worker response"));
  thread.onmessage = ({ data: { id, value, error, fatal } }) => {
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    if (error) {
      const reason = new Error(error);
      task.reject(reason);
      if (fatal) stop(reason);
    } else task.resolve(value);
  };

  try {
    await send(0, "start", bytes, options);
  } catch (error) {
    stop(error);
    throw error;
  }

  function wrapDoc(doc, names) {
    let closing;
    function dispose() {
      return closing ??= closed ? Promise.resolve() : send(doc, "close");
    }
    const drawing = { close: dispose, [Symbol.asyncDispose]: dispose };
    for (const name of names) {
      if (name === "close") continue;
      drawing[name] = (...args) => send(doc, name, ...args);
    }
    return drawing;
  }

  async function open(data) {
    const { doc, names } = await send(0, "open", data);
    return wrapDoc(doc, names);
  }

  async function draft(spec) {
    const { doc, names, handles } = await send(0, "draft", spec);
    return { doc: wrapDoc(doc, names), handles };
  }

  async function runLisp(code, options) {
    const { doc, names, ...report } = await send(0, "runLisp", code, options);
    return { doc: doc ? wrapDoc(doc, names) : null, ...report };
  }

  async function runScript(script, options) {
    return runLisp(script, { ...options, mode: "script" });
  }

  async function close() {
    stop(new Error("Cadaver is closed"));
  }

  return { open, draft, geom2d: request => send(0, "geom2d", request), runLisp, runScript, get closed() { return closed; }, stats: () => send(0, "stats"), close, [Symbol.asyncDispose]: close };
}

export async function pool(bytes, { size = 2, maxInput = 64 << 20, maxPixels = 16 << 20 } = {}) {
  if (!Number.isInteger(size) || size < 1 || size > 16) throw new RangeError("Invalid pool size");
  if (![maxInput, maxPixels].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError("Invalid budget");
  const module = bytes instanceof WebAssembly.Module ? bytes : await WebAssembly.compile(bytes);
  const slots = Array.from({ length: size }, () => ({ busy: false, engine: null }));
  let closed = false;

  async function open(data) {
    if (closed) throw new Error("Pool is closed");
    if (data.byteLength > maxInput) throw new RangeError("Input budget exceeded");
    const slot = slots.find(s => !s.busy);
    if (!slot) throw new Error("Pool is busy");
    slot.busy = true;
    try {
      if (!slot.engine || slot.engine.closed) {
        slot.engine = await worker(module, { maxInput, maxPixels, maxDrawings: 1 });
        if (closed) {
          await slot.engine.close();
          throw new Error("Pool is closed");
        }
      }
      const doc = await slot.engine.open(data);
      let closing;
      function dispose() {
        return closing ??= doc.close().finally(() => { slot.busy = false; });
      }
      return { ...doc, close: dispose, [Symbol.asyncDispose]: dispose };
    } catch (error) {
      slot.busy = false;
      throw error;
    }
  }

  async function close() {
    closed = true;
    await Promise.all(slots.map(s => s.engine?.close()));
  }

  return { open, close, [Symbol.asyncDispose]: close };
}
