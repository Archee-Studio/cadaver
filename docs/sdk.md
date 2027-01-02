# Blood SDK

Cadaver ships its core orchestration as `pkg/sdk`, a zero-capability Blood package (`caps: []`). It takes bytes and returns bytes, so an untrusted or damaged drawing cannot touch the filesystem, environment, network, or standard I/O.

## Zero-capability guarantee

`pkg/sdk/package.blood` declares `caps: []`, and every package it depends on also declares `caps: []`. File reads, writes, CLI flags, and font or image directory scans stay in [`app/`](../app/package.blood).

| Package | Role | `caps` |
| --- | --- | --- |
| [`pkg/sdk`](../pkg/sdk/package.blood) | High-level drawing facade (`Drawing`, `edit`, `recover_bytes`, plot and GLB export) | `[]` |
| [`pkg/bits`](../pkg/bits/package.blood) | Bit streams, checksums, compression, DWG version tags | `[]` |
| [`pkg/model`](../pkg/model/package.blood) | In-memory `CadDocument`, entities, tables, extended data, BVH | `[]` |
| [`pkg/dwg`](../pkg/dwg/package.blood) | DWG reader, writer, delta patcher, security unlock, repair | `[]` |
| [`pkg/dxf`](../pkg/dxf/package.blood) | ASCII and binary DXF reader, writer, R12 writer, repair | `[]` |
| [`pkg/solid`](../pkg/solid/package.blood) | Solid/ACIS handling, mesh extraction, glTF/GLB export | `[]` |
| [`pkg/edit`](../pkg/edit/package.blood) | Audit, diff, spatial transforms, explode, hatch, splice, CTB | `[]` |
| [`pkg/plot`](../pkg/plot/package.blood) | Scene compilation, layout viewports, SVG/PDF/PNG rendering, fonts, underlays | `[]` |
| [`pkg/civil`](../pkg/civil/package.blood) | Civil 3D records (alignments, surfaces, parcels, pipes, corridors) | `[]` |
| [`pkg/arch`](../pkg/arch/package.blood) | Architectural records (walls, openings, styles, cached figures) | `[]` |

Use `pkg/sdk` for the common open-audit-edit-save-plot flow. Drop down to `pkg/model`, `pkg/dwg`, `pkg/dxf`, `pkg/edit`, `pkg/plot`, `pkg/solid`, `pkg/civil`, or `pkg/arch` when you need record-level control.

## Dependency setup

Add `sdk` with empty capabilities to your package manifest:

```blood
Package {
    name: "my-tool"
    caps: []
    deps: [
        Dep { name: "sdk", caps: [] },
    ]
}
```

## Public API overview

### Core lifecycle (`namespace sdk`)

- `Error { msg: str }`, `Format` (`.Dxf`, `.Dwg`, `.BinaryDxf`), `Drawing`, `Recovered`, `Inventory`, `Written`
- `dwg_signature(data: [u8]) -> bool`
- `unlock(move raw: Vec<u8>, password: str) -> Vec<u8> fails { Error }`
- `Drawing.new() -> Drawing`
- `Drawing.from_import(move model: solid.drawing.Import) -> Drawing`
- `Drawing.open_bytes(data: [u8]) -> Drawing fails { Error }`
- `Drawing.open_vec(move raw: Vec<u8>) -> Drawing fails { Error }`
- `Drawing.open_source(move raw: Vec<u8>, budget: Option<dwg.extended.MeshBudget>) -> Drawing fails { Error }`
- `Drawing.open_plot(move raw: Vec<u8>) -> Drawing fails { Error }`
- `Drawing.open_plot_with_budget(move raw: Vec<u8>, budget: dwg.extended.MeshBudget) -> Drawing fails { Error }`
- `Drawing.recover_bytes(raw: [u8]) -> Recovered fails { Error }`

### Inspection, saving and conversion (`namespace sdk`)

Before saving to R12, call `drw.lower("dwg-r12")` or `drw.lower("dxf-r12")` on the drawing you want to export. This changes the drawing in place and reports conversions and losses. It converts ellipses to polylines and clips rays and construction lines to the drawing. The CLI and native bindings already do this.

- `Drawing.audit(mut drw) -> edit.audit.Report` (loads the attached object map automatically when needed)
- `Drawing.diff(a, b, tol: f64) -> edit.diff.Diff`
- `Drawing.query_bbox(mut drw, q: model.types.BBox3) -> u64` caches a spatial index for repeated searches and checks the remaining entity types separately.
- `Drawing.query_bbox_filtered(mut drw, q: model.types.BBox3, kinds: [str], layers: [str]) -> u64` counts matches without building an index. Empty lists accept all kinds and layers. Both calls use estimated text bounds for TEXT and the origin for RAY and XLINE. Empty lightweight polylines have no bounds.
- `Drawing.translate(mut drw, ord: u64, dx: f64, dy: f64, dz: f64)`
- `Drawing.save_dxf_full(drw)`, `save_dxf_delta(drw)`, `save_dxf_binary(drw)`, `save_dxf_r12(drw)`
- `Drawing.save_dwg(drw, fmt: str)` (`"dwg-ac32"`, `"dwg-ac21"`, `"dwg-ac18"`, `"dwg-ac15"`), `save_dwg_r12(drw)`
- `Drawing.convert_dxf(move drw, binary: bool) -> Vec<u8> fails { Error }`
- `Drawing.inventory()`, `unheld(fmt)`, `unlisted()`, `kept()`, `needs_proof()`, `lower(fmt)`, `read_written(...)`, `dxf_objects()`, `dxf_objects_missing(...)`, `annotation_copies()`
- `Drawing.keep_layouts()`, `read_layouts(data)`, `keep_styles()`, `keep_attached()`, `keep_objects()`, `fold_solid_history()`, `has_layer_data()`, `recomposed_annotations()`, `source_attributes()`, `source_data_store()`

### Plotting, assets and 3D export (`namespace sdk`)

- `Drawing.plot_svg(drw, w: u64, h: u64) -> Vec<u8>`
- `Drawing.plot_pdf(drw, w: f64, h: f64) -> Vec<u8>`
- `Drawing.plot_png(drw, w: u32, h: u32, bg_rgba: u32) -> Vec<u8>`
- `Drawing.export_glb(drw) -> Vec<u8>`
- `Drawing.export_model(drw) -> solid.gltf.Export fails { Error }`
- `Drawing.export_model_parts(drw) -> Vec<plot.glb.PartExport> fails { Error }`
- `Drawing.picture(drw, width, height, styled)`, `compile_into(drw, tol, mut scene)`, `sheet_picture(drw, block, width, height)`, `ctb_scene(drw, index, data)`
- `Drawing.layout_names()`, `layout_block(name)`, `layout_window(block)`, `layout_scene(index)`
- `Drawing.bind_shx(file, bytes)`, `shape_files()`, `bind_shape_style(index, bytes)`, `number_shapes()`
- `Drawing.bind_underlay(path, data)`, `bind_dwf(path, data)`

Attach external references, fonts, linked images, or highlights through the `Drawing` fields `xref_files`, `fonts`, `image_files`, and `selection` before plotting.

### Byte-level editing (`namespace sdk.edit`)

- `Operation` (`.Move`, `.Copy`, `.Rotate`, `.Rotate3d`, `.Mirror`, `.Scale`, `.Explode`, `.Delete`)
- `Request`, `Target`, `Outcome`, `USAGE`
- `sdk.edit.parse(args: [str]) -> Request fails { sdk.Error }`
- `sdk.edit.run(raw: [u8], request: Request, target: Target) -> Outcome fails { sdk.Error }`

## Quickstart

This pure function opens a drawing from memory, audits it, moves layer `WALL` by `+10` on X, checks the diff, saves a DWG copy, and renders an SVG preview.

```blood
fn process_drawing(raw: [u8]) -> (Vec<u8>, Vec<u8>, u64) fails { sdk.Error } {
    let opened = sdk.Drawing.open_source(raw.to_vec(), .None)?
    let audit = opened.audit()
    let errors = audit.error_count()

    let req = sdk.edit.parse(["move", "10", "0", "--layer", "WALL"])?
    let edited = sdk.edit.run(
        raw,
        req,
        sdk.edit.Target { path: "moved.dxf", dwg: false },
    )?

    let after = sdk.Drawing.open_bytes(edited.data.view_of())?
    let _diff = sdk.Drawing.diff(opened, after, 0.0001)

    let dwg_out = after.save_dwg("dwg-ac32")?
    let svg_out = after.plot_svg(1024u64, 768u64)
    (move dwg_out, move svg_out, errors)
}
```

## Further reading

- [Drawing formats and CLI editing](files.md)
- [Plotting and layout projection](plot.md)
- [Release notes and known limits](release.md)

### GPU rendering

The existing `Drawing.plot_png` stays CPU-only. For automatic fallback, use `drawing.render_png(sdk.RasterOptions { width: 1600u32, height: 1200u32 })`. It needs `sdk.Accelerator` and can fail with `sdk.Error`. The options also take `background` (RGBA), `margin` in pixels and `renderer` (`.Auto`, `.Cpu` or `.Gpu`). For a compiled scene, `drawing.raster(scene, options)` returns the framebuffer in `frame` and the renderer name in `backend`.

Provide `sdk.Accelerator.Offline` in an application without graphics libraries. A graphics host depends on `gpu` with `allow_ffi: true`. Follow the [Metal entry](../examples/gpu-plot/cli.blood) or [wgpu entry](../examples/wgpu-plot/cli.blood) and the [wgpu link settings](../examples/wgpu-plot/package.blood). The C, Rust and Python interfaces still use their existing CPU path.

For repeated frames, provide `gpu.Device.Metal` or `gpu.Device.Wgpu` inside the corresponding native services. Create one `gpu.Renderer`, defer `gpu.Renderer.close(move renderer)` and call `renderer.prepare(drawing.doc, scene)` once. Call `renderer.render(target, view)` for a device texture or `renderer.image(view, width, height)` for CPU pixels. A camera change reuses the geometry. Equal image dimensions also reuse the depth and multisample textures.

For edits that keep the same counts, `renderer.patch_geometry(first_stroke, first_vertex, first_surface, patch, bounds)` replaces only the ranges supplied in a `gpu.Batch`. Indices start at zero and count stroke instances, fill vertices and surface instances. Pass the updated bounds of the whole drawing. Out-of-range edits fail before writing any buffer. Reload with `prepare` or `load` when counts change or when updating glyphs or pictures.
