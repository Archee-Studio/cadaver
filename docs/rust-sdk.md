# Cadaver Rust SDK

Cadaver ships a C-ABI static library (`pkg/ffi`) and a thin, safe Rust wrapper workspace (`sdk/rust/cadaver-sys` + `sdk/rust/cadaver-rs`). Calling Cadaver in-process removes CLI spawn and temp-file overhead while keeping every package in `pkg/ffi` at `caps: []` (zero filesystem, network, clock, or process capability).

## Building the static library (`pkg/ffi`)

From the repository root with Blood 0.0.30 installed:

```sh
blood build pkg/ffi --release \
  --emit staticlib \
  --rt-prefix cadaver_rt \
  --emit-header out/cadaver.h \
  -o out/libcadaver.a
```

`--rt-prefix cadaver_rt` renames and hides internal Blood runtime symbols (`cadaver_rt_thread_enter`, etc.) so `libcadaver.a` can coexist with other Blood static libraries in the same host binary without symbol collisions.

`pkg/ffi` is 100% pure Blood with zero `.c` or `.h` files. It contains no unsafe code. Each opened document handle (`uint64_t`) names a value kept in a `std.hot` box (`pkg/ffi/handles.blood`), so a freed, foreign or made-up handle returns `CADAVER_ERR_INVALID_ARG` instead of touching memory. At most 65,535 handles, contexts included, can be open at once. Errors are stored per thread in an owned context handle (`cadaver_ctx_new`, `cadaver_ctx_free`, `cadaver_ctx_last_error`), passed as the first argument (`ctx: uint64_t`, or `0` to ignore error text). A call holds a handle only while it copies data in or out; a second thread that uses the same handle waits briefly and then gets `CADAVER_ERR_INTERNAL`.

All byte/JSON/handle output functions follow Blood's two-call buffer sizing pattern:

1. Call with `(NULL, 0, &needed)` to receive `CADAVER_ERR_BUFFER_TOO_SMALL (1)` and the required length in `needed` (or `CADAVER_OK (0)` when empty).
2. Allocate `needed` bytes and call again. Document-bound queries, saves, renders, and exports cache their last output inside the handle until the next edit, so the second call copies straight from memory.

## Using `cadaver-rs` in Cargo

Add `cadaver-rs` as a path (or workspace) dependency pointing at `sdk/rust/cadaver-rs`:

```toml
[dependencies]
cadaver-rs = { path = "../cadaver/sdk/rust/cadaver-rs" }
```

`cadaver-sys/build.rs` works in two modes:

- **Prebuilt staticlib**: set `CADAVER_LIB_DIR` to a directory containing `libcadaver.a` (or `cadaver.lib` on Windows). Blood does not need to be installed.
- **Build from source**: leave `CADAVER_LIB_DIR` unset. `build.rs` finds `blood` via `BLOOD_BIN`, `~/.blood/toolchains/v0.0.30/blood`, or `PATH`, and invokes `blood build pkg/ffi --release --emit staticlib --rt-prefix cadaver_rt`.

## Thread safety and Rayon

Blood requires every worker thread that enters a static library to register once with `cadaver_rt_thread_enter()` and leave on exit with `cadaver_rt_thread_leave()`.

`cadaver-rs` handles this automatically with a thread-local `ThreadGuard` initialized on the first FFI call on any Rust thread and dropped on thread exit. It also checks `cadaver_rt_last_trap_code()` immediately after every FFI call and converts any runtime trap into `CadaverError::Trap`.

`CadDocument` implements `Send` (each handle owns its own document) and intentionally does not implement `Sync` because sizing calls change its read cache. Move handles freely across threads or open one per Rayon worker:

```rust
use rayon::prelude::*;
use cadaver_rs::DxfReader;

let counts: Vec<u64> = inputs
    .par_iter()
    .map(|bytes| DxfReader::from_bytes(bytes).unwrap().entity_count())
    .collect();
```

## Quickstart

```rust
use cadaver_rs::{
    DwgVersion, DwgWriter, DxfFormat, DxfReader, DxfWriter, EditOp, EditSelection,
};

let mut doc = DxfReader::from_bytes(&dxf_bytes)?;
let summary = doc.summary()?;
let audit = doc.audit(false)?;
let hits = doc.query_bbox([0.0, 0.0, -1.0], [100.0, 100.0, 1.0])?;

doc.apply_edit(
    &EditOp::Move { dx: 10.0, dy: 5.0, dz: 0.0 },
    &EditSelection::Handles(vec!["20".into()]),
)?;

let dwg = DwgWriter::to_bytes(&doc, DwgVersion::Ac1032)?;
let dxf_bin = DxfWriter::to_bytes(&doc, DxfFormat::Binary)?;
let svg = doc.render_svg(1280, 720)?;
let pdf = doc.render_pdf(612.0, 792.0)?;
let png = doc.render_png(1024, 768, 0xFFFF_FFFF)?;
let glb = doc.export_glb()?;
```

## Running the tests

Pass an external `--target-dir` if you want to keep build artifacts out of the repository:

```sh
cargo test --manifest-path sdk/rust/Cargo.toml --target-dir /tmp/cadaver-rust-target --release
```
