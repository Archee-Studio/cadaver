# Python

Build from a checkout with Python 3.14, Rust, uv and Blood 0.0.30. From the repository root, run

```sh
blood pkg fetch
uv venv --python 3.14 .venv
source .venv/bin/activate
uv pip install maturin pytest
CARGO_TARGET_DIR=/tmp/cadaver-py-target maturin develop --release --manifest-path sdk/python/Cargo.toml
uv run --no-project --active python -m pytest sdk/python/tests
```

To reuse a matching library, set [`CADAVER_LIB_DIR`](rust.md) before building. The 0.0.4 download lacks the new GPU function.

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
hits = doc.query(0.0, 0.0, 100.0, 100.0)

edited = doc.clone()
edited.move(10.0, 5.0, handles=["20"])
diff = doc.diff(edited, tol=1e-6)

dwg_2018 = edited.save("dwg-ac32")
copy = cadaver.read(edited.save("json"))
dxf_bin = edited.save("dxf-binary")

svg = edited.svg(1280, 720)
pdf = edited.pdf(612.0, 792.0)
png = edited.png(1024, 768)
glb = edited.glb()

import json

draft_doc, built = cadaver.build_draft(json.dumps([
    {"op": "line", "p1": [0, 0, 0], "p2": [3, 0, 0]},
]))
solved = draft_doc.solve_constraints(json.dumps({
    "constraints": [
        {"kind": "fixed", "a": built["handles"][0], "first": 0, "value": 0, "value2": 0},
        {"kind": "distance", "a": built["handles"][0], "value": 5},
    ]
}))
union = cadaver.geom2d(json.dumps({
    "op": "union",
    "a": [{"x": 0, "y": 0}, {"x": 4, "y": 0}, {"x": 4, "y": 4}, {"x": 0, "y": 4}],
    "b": [{"x": 2, "y": 0}, {"x": 6, "y": 0}, {"x": 6, "y": 4}, {"x": 2, "y": 4}],
}))
```

## Thread safety and parallelism

Each `CadDocument` wraps its isolated `cadaver_rs::CadDocument` handle in a per-document `Mutex`. All FFI calls release the GIL via `py.detach`, and `diff` locks distinct handles in pointer order (locking once for self-comparison) to prevent deadlocks.

For maximum throughput across cores, open or convert independent drawings inside a `ThreadPoolExecutor`:

```python
from concurrent.futures import ThreadPoolExecutor
import cadaver

with ThreadPoolExecutor(max_workers=8) as pool:
    counts = list(pool.map(lambda b: cadaver.read(b).entity_count, inputs))
```

## Reference

[The type stubs](../../sdk/python/python/cadaver/__init__.pyi) list arguments, defaults and return types. `cadaver.read` accepts bytes directly. `convert_bytes` returns the output and a dictionary with formats and byte counts. For damaged drawings, `recover_bytes` returns a document and recovery report. `build_draft`, `doc.solve_constraints` and `geom2d` accept `str` or `bytes` JSON and release the GIL while running. `cadaver.run_lisp`, `cadaver.run_script`, `doc.run_lisp` and `doc.run_script` execute AutoLISP and `.scr` scripts headlessly (supporting `dry_run=True` for previews) while releasing the GIL.

`render_png` uses the CPU. On macOS, `doc.gpu(1024, 768)` returns PNG bytes from Metal. A missing device or unsupported platform raises `cadaver.CadaverError`. See [plot limits](../io/plot.md#on-the-graphics-card).
