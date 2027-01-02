# Blood SDK

Add `Dep { name: "sdk", caps: [] }` to your package. The host reads files and supplies fonts, images and references. The [drawing API](../../pkg/api/package.blood) works in memory. The package name stays `sdk`. Both `api.open` and `sdk.open` return `sdk.Drawing`.

## Quickstart

```blood
fn preview(move bytes: Vec<u8>) -> Vec<u8> fails { sdk.Error } {
    let drawing = api.plot.open(move bytes)?
    drawing.svg(1024u64, 768u64)
}
```

| Task | Call |
| --- | --- |
| Open a buffer | `sdk.open(move bytes)?` takes ownership. `sdk.read(slice)?` leaves the input with you. |
| Recover a damaged file | `sdk.recover(slice)?` returns the drawing and a loss report. |
| Inspect | `drawing.audit()`, `drawing.inventory()`, `drawing.layout_names()` |
| Count or select | `drawing.count(box)` builds an index once. `drawing.query(box, kinds, layers)` scans for handles. Empty filters accept everything. |
| Inspect geometry | `drawing.near(handle, limit)?` ranks lines by endpoint gap. `drawing.tangent(line, circle)` returns a signed radial gap when the perpendicular foot lies on the segment in the same XY plane. |
| Edit | [`sdk.edit.run`](../../pkg/api/edit.blood) applies a request to bytes. Compare the result with `sdk.Drawing.diff(before, after, tolerance)`. |
| Save | `drawing.save("dwg-ac32")?` needs `std.tasks.Tasks`. Check [version limits](../io/files.md) before converting. |
| Plot | Open with `sdk.plot.open(move bytes)?` for styles and geometry. Use `drawing.svg(w, h)`, `drawing.pdf(w, h)` or `drawing.png(w, h, rgba)`. |
| Export | `drawing.glb()?` writes a 3D model. `drawing.model(w, h)` prepares a scene for the renderer. |
| Snapshot | `sdk.archive(slice)?` and `sdk.restore(json)?` preserve the [source bytes](../io/files.md#json). |
| Build | `sdk.Draft.new()` constructs sheets in memory with layers, linetypes, text styles, blocks, inserts, points, lines, circles, arcs, lwpolylines, ellipses, solids, texts, mtexts, hatches, dimensions with picture blocks, leaders, xdata, units and paper limits. `sdk.build_draft_json(spec)?` builds from ordered JSON operations. |

Use `blood show sdk.Drawing` for fields and signatures. Constants belong to the module that defines their meaning. Use `model.kind.LINE` for a kind ID and `aec.gravity.WORDS` for that catalog. Keep implementation limits private. Keep units in names when a number could mean bytes, records or pixels.

## Constraints

`drawing.solve(joints)?` proposes line endpoints using fast axis-aligned Union-Find averaging. Each `sdk.Joint { a: "A1", b: "B2" }` ties the end of A1 to the start of B2 under the same owner. Set `first` and `second` to 0 for start or 1 for end. Choose `axis` from `x`, `y`, `z`, `xy`, `xz`, `yz` or the default `xyz`. The result minimizes squared displacement along the chosen axes. A single solve scans the drawing once and stores only referenced lines. For incremental work keep `drawing.sketch()`, call `sketch.add(joint)?` and read `sketch.solve()`. Rebuild after editing the drawing.

`drawing.solve_constraints(constraints, options)?` solves general 2D geometric constraints with damped Levenberg-Marquardt, analytical Jacobians, sparse row accumulation and connected-component decomposition so disconnected sub-sketches solve independently. Supported kinds on lines, circles, arcs and points are `coincident`, `fixed` (default target `(value, value2)`, or `mode`: `"current"`, `"x"`, `"y"`), `horizontal`, `vertical`, `distance` (line length or point-point), `parallel`, `perpendicular`, `equal_length`, `angle` (radians or `mode: "deg"`, `signed` true/false), `point_on_line`, `point_on_circle`, `concentric`, `radius`, `equal_radius` and `tangent` (line-circle or circle-circle with `mode`: `"external"`, `"internal"`, or auto). It returns convergence status, iteration count, `max_residual`, `variables`, `equations`, `rank`, `dof`, `components`, `over_constrained` and proposed `entities` without modifying the drawing. Over Wasm, call `drawing.solveConstraints(request)` with either a constraint array or `{ constraints, max_iterations, tolerance }`.

## 2D geometry

[`pkg/api/geom2d.blood`](../../pkg/api/geom2d.blood) exposes the pure-Blood 2D CAD geometry kernel without duplicating math from `edit.region`, `edit.modify`, `edit.nurbs` or `edit.geom`:

- Polygon booleans: `sdk.boolean_2d(a, b, op)` (`.Union`, `.Intersection`, `.Difference`) and `sdk.boolean_2d_json(request)` return rings, signed area and vertex count.
- Modify ops: `sdk.fillet_2d`, `sdk.chamfer_2d`, `sdk.offset_2d`, `sdk.trim_2d`, `sdk.extend_2d`, `sdk.break_line_2d`, `sdk.array_rect_2d` and `sdk.array_polar_2d`. Arrays return only the generated copies, excluding the source items.
- Drawing helpers: `drawing.offset_polyline(handle, distance, miter_limit)`, `drawing.fillet_lines(h1, h2, radius)` and `drawing.chamfer_lines(h1, h2, dist1, dist2)` propose new 2D geometry without modifying the drawing.
- NURBS curves: `sdk.nurbs_eval(curve, u)`, `sdk.nurbs_split(curve, u)` and `sdk.nurbs_intersect_2d(a, b, tolerance)` evaluate, subdivide and intersect clamped rational B-splines.
- JSON dispatch: `sdk.geom2d_json(request)` accepts `{ "op": "..." }` for `union`, `intersection`, `difference`, `fillet`, `chamfer`, `offset`, `trim`, `extend`, `break_line`, `array_rect`, `array_polar`, `nurbs_eval`, `nurbs_split` and `nurbs_intersect`.

## Wasm

Run `just wasm dist` with Blood 0.0.30, a Wasm linker and Bun. Serve the Wasm file with `cadaver.js`, `worker.js` and `view.js`. The [JavaScript wrapper](../../sdk/wasm/cadaver.js) accepts buffers.

```js
import { worker } from "./cadaver.js";

const engine = await worker(await (await fetch("./cadaver.wasm")).arrayBuffer());
try {
  const drawing = await engine.open(await file.arrayBuffer());
  console.log(await drawing.summary());
  const png = await drawing.png(640, 480);
  await drawing.close();
} finally {
  await engine.close();
}
```

Here `file` is a browser File. Use `await engine.stats()` to check open drawings and memory. Closing the worker frees its Wasm memory. For synchronous drawing calls on the current thread, import `cadaver` instead. Both render on the CPU. Try `await drawing.entities("LINE", "", 0, 10)`, `await drawing.solve([{a: "A1", b: "B2"}])`, `await drawing.runLisp("(entmake ...)")`, `await engine.runScript("...")`, or `await engine.draft([{op: "line", p1: [0, 0, 0], p2: [10, 0, 0]}])` (which returns `{ doc, handles }` in memory and respects `maxDrawings`).

`await pool(bytes, {size: 2})` shares one compiled module. Each open drawing reserves one worker until closed. Pass `queue: true` to wait for a free worker; by default a full pool rejects further opens. Defaults limit each input to 64 MiB and each PNG to 16,777,216 pixels. These limits do not cap total memory.

Import `view` from `view.js`. `await view(drawing, device)` snapshots model XY lines. WebGPU culls bounds and rejects lines outside the pick radius before the CPU checks exact distances. Omit it for CPU selection. `await snapshot.query(left, bottom, right, top)` returns hex handles. `await snapshot.pick(x, y, radius)` returns the nearest line or null. Close and rebuild after edits. See [tests](../../sdk/wasm/cadaver.test.ts).

## MCP

Run `node dist/mcp.js drawing.dwg` or the installed `cadaver-mcp drawing.dwg` over stdio. The server reads one file at startup and keeps tools read-only (`readOnlyHint: true`, `openWorldHint: false`) except `run_lisp`, which defaults to `dry_run: true` and writes atomically only when `dry_run: false` with a matching `revision`:

- `summary` and `audit` inspect version, extents, entity counts and consistency.
- `entities` pages through entities with hex handles. Pass `compact: true` for `handle`, `type`, `layer` and `bounds`, or `fields: [...]` to project specific fields.
- `query` returns hex handles in an XYZ box. Pass `count_only: true` for just the total, `compact: true` for a 16-handle page, or `limit` (1–256) and `offset` using `next` until null. Without those options it returns the original handle array.
- `preview` tests one edit on a temporary copy (`doc.preview(op)`), checks `revision`, returns changed handles and audit counts, then closes the copy. Pass `diff: true` for `before_extents`, `after_extents`, `extents_delta` and `diff` counts (`added`, `removed`, `modified`, `unchanged`, `max_delta`), or `compact: true` to also omit the `changes` array.
- `solve_constraints` exposes the 2D damped LM constraint solver without modifying the drawing. It returns `status`, `converged`, `iterations`, `max_residual`, `variables`, `equations`, `rank`, `dof`, `components`, `over_constrained` and proposed coordinates (default `changed_only: true`; pass `changed_only: false` for all referenced entities).
- `draft_preview` builds a drawing spec array via `engine.draft(spec)` in memory, returns summary and audit status (plus optional `include_handles` and `include_audit_issues`), optionally renders a PNG preview (`png: true`, `width`, `height`), and closes the draft immediately.
- `run_lisp` executes AutoLISP or `.scr` scripts (`mode: "lisp" | "script"`). Defaults to `dry_run: true` (optional `diff: true`) and returns `result`, `output`, `entities`, `layers`, `created`, `modified`, `deleted` and `dirty`. Passing `dry_run: false` with the current `revision` and either `output_path` or `in_place: true` writes atomically.
- `png` plots the open drawing.

Allow two drawings in the Wasm budget (`maxDrawings: 2`) for `preview` and `draft_preview`. Use the [CLI](../io/files.md) to write a copy to disk.

## GPU rendering

`drawing.png` uses the CPU. For automatic fallback, use `drawing.render_png(sdk.RasterOptions { width: 1600u32, height: 1200u32 })`. It needs `sdk.Accelerator` and can fail with `sdk.Error`. The options also take `background` (RGBA), `margin` in pixels and `renderer` (`.Auto`, `.Cpu` or `.Gpu`). For a compiled scene, `drawing.raster(scene, options)` returns the framebuffer in `frame` and the renderer name in `backend`.

Provide `sdk.Accelerator.Offline` in an application without graphics libraries. A graphics host depends on `gpu` with `allow_ffi: true`. Follow the [Metal entry](../../app/metal/cli.blood) or [wgpu entry](../../app/wgpu/cli.blood) and the [wgpu link settings](../../app/wgpu/package.blood). Metal hosts link Objective-C, Foundation and Metal as in the [example manifest](../../app/metal/package.blood). The [host SDKs](rust.md) expose Metal separately on macOS.

For repeated frames, provide `gpu.Device.Metal` or `gpu.Device.Wgpu` inside the corresponding services. Create one `gpu.Renderer`, defer `gpu.Renderer.close(move renderer)` and call `renderer.prepare(drawing.doc, scene)` once. Call `renderer.render(target, view)` for a device texture or `renderer.image(view, width, height)` for CPU pixels. A camera change reuses the geometry. Equal image dimensions also reuse the depth and multisample textures.

For edits that keep the same counts, `renderer.patch_geometry(first_stroke, first_vertex, first_surface, patch, bounds)` replaces only the ranges supplied in a `gpu.Batch`. Indices start at zero and count stroke instances, fill vertices and surface instances. Pass the updated bounds of the whole drawing. Out-of-range edits fail before writing any buffer. Reload with `prepare` or `load` when counts change or when updating glyphs or pictures.
