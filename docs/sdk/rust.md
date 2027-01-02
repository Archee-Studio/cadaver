# Rust and C

For Rust, point Cargo at a local checkout. [`cadaver-rs`](../../sdk/rust/cadaver-rs) wraps the C functions in [`cadaver-sys`](../../sdk/rust/cadaver-sys). Both run in your process. `DwgReader::from_stream(reader).read()?` and `DxfReader::from_reader(reader)?.read()?` accept Rust readers. Both buffer the full file. This covers common acadrust read calls. The document, entity collections, writers and errors differ. Renaming the crate alone will not port code that uses those types.

```toml
[dependencies]
cadaver-rs = { path = "../cadaver/sdk/rust/cadaver-rs" }
```

Run `blood pkg fetch` in the Cadaver checkout. Cargo finds Blood through `BLOOD_BIN`, the installed 0.0.30 toolchain or `PATH`. To skip compilation, set `CADAVER_LIB_DIR` to a directory holding the matching `libcadaver.a` or `cadaver.lib`.

## Quickstart

```rust
use cadaver_rs::{open, EditOp, EditSelection};

let mut doc = open(&dxf_bytes)?;
let hits = doc.query([0.0, 0.0, -1.0], [100.0, 100.0, 1.0])?;
doc.edit(
    &EditOp::Move { dx: 10.0, dy: 5.0, dz: 0.0 },
    &EditSelection::Handles(vec!["20".into()]),
)?;
let dwg = doc.save("dwg-ac32")?;
let svg = doc.svg(1280, 720)?;
```

For a new drawing, start with `let mut draft = cadaver_rs::Draft::new();`. Use `draft.line([0.; 3], [40., 0., 0.])?`, `draft.circle([0.; 3], 10.)?`, `draft.lwpolyline(...)`, `draft.ellipse(...)`, `draft.mtext(...)`, `draft.solid(...)`, `draft.hatch(...)`, `draft.dimension(...)`, `draft.leader(...)`, `draft.begin_block(...)`/`end_block()`, `draft.insert(...)`, `draft.layer(...)`, `draft.linetype(...)`, `draft.style(...)`, `draft.xdata(...)`, `draft.units(...)`, and `draft.paper_limits(...)`, then `draft.finish()?` or `draft.finish_with_handles()?`. The Rust builder delegates to `cadaver_build_draft_json` in pure Blood. `Summary` and `Tables` expose `insunits`, `plimmax`, layer RGB/lineweight/plottable, linetype dashes, and text style width factor. Entity JSON readback includes `linetype`, `invisible`, `owner_handle`, `TEXT` alignment/style, `MTEXT` width/attachment/direction/style, `LWPOLYLINE` constant width, and `ELLIPSE` parameters.

`Drawing` implements Serde through the [file snapshot](../io/files.md#json). For the API reference, run `cargo doc --manifest-path sdk/rust/Cargo.toml --no-deps`.

## 2D geometry

`cadaver_rs::geom2d` wraps the stateless `cadaver_geom2d_json` C export with typed structs (`Point2`, `Point3`, `Segment2`, `Arc2`, `Circle2`, `BooleanOp`, `NurbsControl`, `NurbsCurve`):

- Booleans: `geom2d::boolean(&a, &b, BooleanOp::Union | Intersection | Difference)?`
- Modify ops: `geom2d::fillet`, `geom2d::chamfer`, `geom2d::offset`, `geom2d::trim`, `geom2d::extend`, `geom2d::break_line`, `geom2d::array_rect` and `geom2d::array_polar`
- NURBS: `geom2d::nurbs_eval`, `geom2d::nurbs_split` and `geom2d::nurbs_intersect_2d`
- Raw JSON: `geom2d::call_json_raw(request_json)?`

## AutoLISP and scripts

`run_lisp`, `run_script`, `run_lisp_with` and `run_lisp_json` run AutoLISP (`.lsp`) and AutoCAD scripts (`.scr`) headlessly in pure Blood from optional input bytes (pass `None` to start from a blank drawing). On an open `CadDocument`, use `run_lisp`, `run_script`, `preview_lisp`, `preview_script` or `run_lisp_with` (with `LispOptions { mode, name, dry_run, format }`).

## PNG

`doc.png(width, height, rgba)` uses the CPU. On macOS, `doc.gpu(width, height, rgba)` requests Metal and returns PNG bytes. Handle `CadaverError::Unsupported` to fall back explicitly. The C function is `cadaver_doc_gpu`. Both paths use [the same size limits](../io/plot.md#on-the-graphics-card). Build the library and bindings from the same revision. The 0.0.4 archive predates this call.

## C

```sh
blood pkg fetch
mkdir -p out
blood build pkg/ffi --release --emit staticlib --rt-prefix cadaver_rt \
  --emit-header out/cadaver.h -o out/libcadaver.a
```

Link macOS callers with `-lobjc -framework Foundation -framework Metal`. The generated header gives the signatures. The library uses a scheduler and takes drawing data in memory.

Register each calling thread with `cadaver_rt_thread_enter()` and leave with `cadaver_rt_thread_leave()`. Check `cadaver_rt_last_trap_code()` immediately after each operation. Rust handles registration and translates traps to `CadaverError::Trap`.

Create a context with `cadaver_ctx_new` for error text, or pass zero to discard it. Use `cadaver_ctx_last_error` before the next call clears the message. Release document and context handles with `cadaver_doc_free` and `cadaver_ctx_free`.

For variable output, pass `NULL, 0, &needed`. Status 1 means allocate that many elements and call again. Status 0 means success, including empty output. Window queries count 64-bit handles. Other buffers count bytes. Each document caches up to eight results of at most 16 MiB each. An edit clears them.

Rust documents are `Send`. Give each worker its own handle with `try_clone()` or open another drawing. Sharing one handle across concurrent C calls can return status 5 if it stays busy.

## Running the tests

```sh
cargo test --manifest-path sdk/rust/Cargo.toml --target-dir /tmp/cadaver-rust-target --release
```
