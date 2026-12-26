# Benchmarks

Measured on 100,000-entity stress drawings (10-iteration median) on Apple Silicon. Both `Vellum` (Blood, `--opt 3 --lto thin`) and `acadrust` (Rust, `--release`) run on the same drawings with matching handles, entity counts, and bounding boxes.

## Results

| Workload | Metric | Vellum (Blood) | acadrust (Rust) | AutoCAD 2027 |
| --- | --- | ---: | ---: | ---: |
| 100k DXF (24.11 MB) | Open (single-thread) | 21.95 ms (217 allocs, 13.1 MB) | 207.07 ms | 3,236–6,261 ms* |
| 100k DXF (24.11 MB) | Open (parallel) | 9.75 ms | — | — |
| 100k DXF (24.11 MB) | Peak RSS | 82.6 MB | 210.6–213.6 MB | — |
| 100k DXF (24.11 MB) | Edit 1 + delta / full save | 0.43 ms / 9.57 ms | 126.49 ms (full) | — |
| 100k DXF (24.11 MB) | Linear bbox + layer query | 67.17 µs | 4,183.9 µs | — |
| 100k DXF (24.11 MB) | Morton BVH spatial query | 0.24–8.0 µs | — | — |
| 100k R2018 DWG (5.67 MB) | Open (single-thread) | 21.46 ms | 75.71 ms | 3,385–6,583 ms* |
| 100k R2018 DWG (5.67 MB) | Open (parallel) | 11.89 ms | 75.71 ms | — |
| 100k R2018 DWG (5.67 MB) | Lazy open / handle lookup | 11.65 ms / 1.54 µs | — | — |
| 100k R2018 DWG (5.67 MB) | Peak RSS | 48.0 MB | 224.5 MB | — |
| 100k R2018 DWG (5.67 MB) | Linear bbox + layer query | 125.3 µs | 5,659.3 µs | — |
| 100k R2018 DWG (5.67 MB) | Binary DWG delta patch | 2.47–3.03 ms | — | — |
| 100k drawing | Render compile (steady) | 2.30 ms (0 allocs) | — | — |
| Size | Native binary | 762–811 KB | 8.5 MB | — |
| Size | WebAssembly (0 imports) | 62.9 KiB gz (DXF) / 203.9 KiB gz (full) | — | — |

*\*`AcCoreConsole` wall-clock time includes process and Qt startup.*

## AutoCAD check

Writer outputs pass `AcCoreConsole _.AUDIT _N` with `0 errors / 0 fixed / 0 erased`: `AC1032` DWG, `AC1018` DWG, `AC1009` DWG, R12 DXF, delta DXF, and binary delta DWG.

## Reproduce

```sh
blood test pkg/bits --release
vellum bench path/to/drawing.dxf
vellum bench path/to/drawing.dwg
```

## Million-entity stress test

Build with Blood 0.0.24 and run on a machine with enough memory for the original drawing, two decodes, the edited drawing and the display list.

```sh
blood build examples/headless-pipeline --release -o /tmp/headless-pipeline
/tmp/headless-pipeline --stress --out /tmp/network
```

This preset generates one million entities and translates 1,024 circles distributed across the network. It fails if the open counts or spatial counts disagree, the handle lookup misses, the patch falls back to a full rewrite, the semantic diff deviates from 1,024 changes and 998,976 unchanged entities, or the internal audit reports a problem. AutoCAD 2027 for Mac counted one million entities on both files and found zero errors and zero erasures on copies.
