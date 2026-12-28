# Cadaver Python SDK

`cadaver` provides native Python 3.14 bindings over `sdk/rust/cadaver-rs` using PyO3 and `maturin`. Every CAD operation runs in-process and releases the Python GIL (`py.detach`), so `concurrent.futures.ThreadPoolExecutor` scales across CPU cores without spawning CLI subprocesses.

## Requirements

- Python 3.14+
- Rust toolchain (Cargo)
- `maturin` and `uv` (or `pip`)
- Either a prebuilt `libcadaver.a` via `CADAVER_LIB_DIR` or Blood installed to build `pkg/ffi`

## Building and installing locally

With a prebuilt staticlib directory containing `libcadaver.a`:

```sh
uv venv --python 3.14 .venv
uv pip install --python .venv/bin/python maturin pytest
CADAVER_LIB_DIR=/path/to/prebuilt-lib \
CARGO_TARGET_DIR=/tmp/cadaver-py-target \
  .venv/bin/maturin develop --release --manifest-path sdk/python/Cargo.toml
```

Run the test suite:

```sh
.venv/bin/pytest -v sdk/python/tests/test_cadaver.py
```

Leave `CADAVER_LIB_DIR` unset if Blood is installed and you want `cadaver-sys` to compile `pkg/ffi` automatically.

## Quickstart

```python
from pathlib import Path
import cadaver

print(cadaver.version())

doc = cadaver.open(Path("plan.dxf"))
summary = doc.summary()
audit = doc.audit(fix=False)
tables = doc.tables()
lines = doc.entities(kind="LINE", layer="0")
hits = doc.query_bbox(0.0, 0.0, 100.0, 100.0)

edited = doc.clone()
edited.edit_move(10.0, 5.0, handles=["20"])
diff = doc.diff(edited, tol=1e-6)

dwg_2018 = edited.save_dwg("dwg-ac32")
dwg_2013 = edited.save_dwg("dwg-ac27")
dwg_2010 = edited.save_dwg("dwg-ac24")
dxf_bin = edited.save_dxf("dxf-binary")

svg = edited.render_svg(1280, 720)
pdf = edited.render_pdf(612.0, 792.0)
png = edited.render_png(1024, 768)
glb = edited.export_glb()
```

## Thread safety and parallelism

Each `CadDocument` wraps its isolated `cadaver_rs::CadDocument` handle in a per-document `Mutex`. All FFI calls release the GIL via `py.detach`, and `diff` locks distinct handles in pointer order (locking once for self-comparison) to prevent deadlocks.

For maximum throughput across cores, open or convert independent drawings inside a `ThreadPoolExecutor`:

```python
from concurrent.futures import ThreadPoolExecutor
import cadaver

with ThreadPoolExecutor(max_workers=8) as pool:
    counts = list(pool.map(lambda b: cadaver.open_bytes(b).entity_count, inputs))
```

## API reference

### Module functions

- `version() -> str` — Cadaver library version string.
- `open(path, password=None) -> CadDocument` — Read a DWG or DXF file from disk (GIL released during I/O and parse).
- `open_bytes(data, password=None) -> CadDocument` — Open a DWG or DXF drawing from raw bytes.
- `recover_bytes(data, password=None) -> tuple[CadDocument, dict]` — Attempt recovery on damaged bytes, returning the repaired document and JSON report.
- `convert_bytes(data, target_format, password=None) -> tuple[bytes, dict]` — Convert drawing bytes directly to `target_format`, returning output bytes and conversion metadata.
- `patch_dwg_move(data, dx, dy, dz=0.0, handles=None, kind=None, layer=None, password=None) -> bytes` — Apply an in-place move delta patch to a DWG buffer.
- `thumbnail_bytes(data) -> bytes | None` — Extract embedded DWG preview bytes, or return `None` if no readable preview exists.

### `CadDocument`

- Properties: `format -> str`, `entity_count -> int`.
- Lifecycle: `open_bytes`, `open`, `recover_bytes`, `clone()`, `raw_bytes() -> bytes`.
- Inspection: `summary() -> dict`, `audit(fix=False) -> dict`, `tables() -> dict`, `entities(kind=None, layer=None, offset=0, limit=1000) -> dict`, `query_bbox(min_x, min_y, max_x, max_y, min_z=-1e300, max_z=1e300) -> list[int]`, `diff(other, tol=1e-6) -> dict`.
- Editing: `edit_move`, `edit_copy`, `edit_scale`, `edit_rotate`, `edit_mirror`, `edit_explode`, `edit_delete`. Each accepts optional `handles`, `kind`, and `layer` selection arguments and returns an edit report dict.
- Saving: `save_dwg(version="dwg-ac32")`, `save_dxf(format="dxf")`, `save_as(format)`.
  - Supported DWG versions: `dwg-r12`, `dwg-ac15`, `dwg-ac18`, `dwg-ac21`, `dwg-ac24`, `dwg-ac27`, `dwg-ac32`.
  - Supported DXF formats: `dxf`, `dxf-binary`, `dxf-r12`.
- Rendering and export: `render_svg(width=1024, height=768) -> bytes`, `render_pdf(width=1024.0, height=768.0) -> bytes`, `render_png(width=1024, height=768, bg_rgba=0xFFFFFFFF) -> bytes`, `export_glb() -> bytes`.

### Exceptions

- `CadaverError(RuntimeError)` — Raised on parse errors, invalid arguments, unsupported operations, lock failures, or runtime traps.
