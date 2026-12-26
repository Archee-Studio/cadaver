# Benchmarks

[Linux Rust → Blood results and raw samples](../bench/README.md) cover the million-entity DWG and DXF.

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

### Linux results

Medians of five consecutive release runs on a four-CPU Linux x86-64 VM with Blood 0.0.24. The original file occupied 18,293,383 bytes. Each reader started with the bytes in memory. The measurements exclude disk I/O.

| Operation | Median |
| --- | ---: |
| Write R2018 | 586.58 ms |
| Open on one thread | 285.94 ms |
| Open with the worker pool | 312.32 ms |
| Build handle index | 69.96 ms |
| Look up one handle | 7.1 µs |
| Build spatial tree | 56.12 ms |
| Count 63,359 hits | 48.0 µs |
| Patch 1,024 circles | 107.25 ms |
| Compute semantic diff | 317.01 ms |

On the same input, acadrust 0.6.9 took a median 1,232.96 ms for `DwgReader::from_stream(...).read()`. Both readers returned a million entities and the ordered handle checksum `e0830e09eb414fed` before and after editing. The line and circle coordinate sums matched to six decimal places. These checks cover aggregate values. The readers materialize different amounts of drawing data.

An independent comparison checked ordered handles, entity kinds, 8.1 million binary64 fields, label bytes, polyline lengths and closure flags in both drawings. The serial and parallel readers on macOS and Linux matched the reference after converting angles to the same units. For labels with default alignment, the comparison used the reference reader’s stored coordinates because its document model omits unused alignment points. Only the X and Y centers of 1,024 circles changed. This check excludes table and drawing metadata.

### Parallel reader and page cache

A follow-up run on the same four-CPU VM alternated the old and new executables five times each. The new reader decodes each catalog shard directly and appends numeric columns in bulk. The patcher addresses edited pages by index. Both original drawings matched byte for byte, as did both patched drawings.

| Operation | Before | After |
| --- | ---: | ---: |
| Single-thread open | 299.69 ms | 291.99 ms |
| Parallel open | 306.65 ms | 159.76 ms |
| Count 63,359 hits | 47.7 µs | 46.9 µs |
| Patch 1,024 circles | 106.07 ms | 92.03 ms |

The single-thread reader and spatial query were unchanged. Their timings show the variation between runs.

### Reverse-order DXF edits

One release executable compared the previous and new ordering routines on macOS. It translated 10,000 lines in reverse file order in a 1,047,035-byte text DXF. After two warmups, 24 paired trials alternated which routine ran first. The median write took 138.93 ms with insertion sorting and 3.03 ms with packed keys. Each pair produced identical 1,047,051-byte output. The machine was shared. This case stresses ordering and does not predict the cost of a single edit.
