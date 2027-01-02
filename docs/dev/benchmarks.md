# Benchmarks

## Current suite (57 metrics)

On `main`, Cadaver wins 51/51 head-to-head benchmarks against `acadrust 0.7.0` (4.07×–4.44× median speedup, 152×–188× peak, −44% median RSS). Six additional pure-Blood capability benchmarks in [`bench/capabilities`](../../bench/capabilities/README.md) cover AutoLISP standardization and generation, the 2D constraint solver, the 2D geometry kernel, headless AEC and Civil 3D plotting, and analytic AP242 STEP B-Rep round-trips (57 metrics total).

The headless AutoLISP and `.scr` runner (`cadaver run`) measures 569×–1,238× faster than AcCoreConsole. The edge Wasm build starts in 34.5 ms with 3.15 MB initial linear memory, 0 B leaked over 100 full-API cycles, and 5.06× 8-worker scaling (exact bundle sizes are tracked in [release.md](release.md#on-main-next-release)).

## Historical Blood 0.0.24 baseline

[Raw samples and commands](../../bench/README.md) compare Cadaver with [acadrust 0.6.9](https://github.com/hakanaktt/acadrust/tree/198c1e27) on Linux x86-64. These historical results use Blood 0.0.24.

Both release builds ran on one four-vCPU AMD EPYC VM (Blood `a5f2a914`, rustc 1.100.1). Every reported timing and peak RSS is the median of 8 fresh processes; `perf stat` counters come from pinned runs (`instructions`, `IPC`, and LLC `cache-misses`).

## Million-entity readers

One million network entities loaded from memory (disk I/O, checksums, and teardown excluded from the timer). Both readers return 1,000,000 entities; Cadaver's ordered little-endian 64-bit handle FNV-1a checksum is `950D6CCB57D7B98D`.

| Input | Metric | acadrust (Rust) | Cadaver (Blood) | vs Rust | Cadaver worker pool | Pool vs Rust |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| R2018 DWG (18.42 MB) | Elapsed time | 2,030.12 ms | 348.15 ms | 5.83× faster | 250.27 ms | 8.11× faster |
| Text DXF (123.27 MB) | Elapsed time | 2,756.98 ms | 254.11 ms | 10.85× faster | 337.32 ms | 8.17× faster |
| R2018 DWG | Peak RSS | 1,020.56 MiB | 253.09 MiB | 75% lower | 402.11 MiB | 61% lower |
| Text DXF | Peak RSS | 897.52 MiB | 283.03 MiB | 68% lower | 391.66 MiB | 56% lower |
| R2018 DWG | Instructions / IPC / LLC misses | 11.40B / 1.46 / 63.00M | 5.69B / 4.66 / 0.99M | 63.6× fewer misses | 6.57B / 4.09 / 3.07M | 20.5× fewer misses |
| Text DXF | Instructions / IPC / LLC misses | 24.52B / 2.21 / 62.52M | 3.19B / 3.46 / 1.63M | 38.4× fewer misses | 7.62B / 4.12 / 2.42M | 25.9× fewer misses |

The worker pool wins on DWG. The single-thread SIMD reader is faster and leaner on this DXF. Raw samples: [`bench/linux.csv`](../../bench/linux.csv) and [`bench/perf.csv`](../../bench/perf.csv).

## End-to-end pipelines, writers, Civil 3D, GLB, and agent loops

Pinned to logical CPU 2 on the same VM (8 alternating fresh processes per suite and size). Each link holds every tested size, raw `linux.csv`, and `perf.csv`.

| Workload | Size | Rust | Blood | Speedup | Rust RSS | Blood RSS | LLC misses (R → B) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Write R2018 DWG](../../bench/writers/README.md) | 100,000 entities | 179.82 ms | 88.63 ms | 2.03× | 184.8 MiB | 55.9 MiB | 11.40M → 1.14M |
| [Write R12 DWG](../../bench/writers/README.md) | 50,000 entities | 207.30 ms | 21.55 ms | 9.62× | 177.2 MiB | 39.5 MiB | 8.95M → 0.71M |
| [Write Text DXF](../../bench/writers/README.md) | 100,000 entities | 147.31 ms | 25.15 ms | 5.86× | 174.8 MiB | 48.0 MiB | 11.65M → 0.79M |
| [Plot scene compile](../../bench/plot/README.md) | 20,000 entities | 40.14 ms | 11.86 ms | 3.39× | 45.8 MiB | 28.8 MiB | 435K → 167K |
| [Plot SVG / PDF](../../bench/plot/README.md) | 20,000 entities | 325.42 / 261.59 ms | 121.79 / 104.81 ms | 2.67× / 2.50× | 129.7 / 98.8 MiB | 112.8 / 81.8 MiB | 622K / 779K → 225K / 228K |
| [Plot 1080p PNG](../../bench/plot/README.md) | 20,000 entities | 218.46 ms | 114.00 ms | 1.92× | 64.5 MiB | 38.3 MiB | 682K → 409K |
| [Civil planar arrangement](../../bench/civil/README.md) | 256 faces (16×16) | 121.59 ms | 83.37 ms | 1.46× | 13.3 MiB | 8.2 MiB | 910K → 1.13M |
| [Civil TIN + DWG encode](../../bench/civil/README.md) | 181,204 tris (300×300) | 713.42 ms | 167.63 ms | 4.26× | 158.1 MiB | 116.9 MiB | 10.87M → 5.97M |
| [3D mesh scene to GLB](../../bench/glb/README.md) | 4,096 bodies (49k tris) | 13.94 ms | 11.53 ms | 1.21× | 26.5 MiB | 24.4 MiB | 301K → 260K |
| [Agent CLI loop (DWG)](../../bench/agent/README.md) | 100,000 entities | 642.95 ms | 186.08 ms | 3.46× | 207.7 MiB | 68.7 MiB | 22.06M → 2.30M |
| [Agent CLI loop (DXF)](../../bench/agent/README.md) | 100,000 entities | 813.74 ms | 155.16 ms | 5.24× | 174.2 MiB | 78.5 MiB | 21.64M → 2.21M |

## In-memory hot paths

Fifteen standalone Linux suites compare individual geometry, editing, annotation, solid, and image algorithms against `acadrust`. See [`bench/README.md`](../../bench/README.md#in-memory-operations) for the full summary table and per-suite links:

- **Algorithms & editing:** [walls](../../bench/walls/README.md), [fields](../../bench/fields/README.md), [nested](../../bench/nested/README.md), [batch](../../bench/batch/README.md), [splines](../../bench/splines/README.md), [hatches](../../bench/hatches/README.md), [dimensions](../../bench/dimensions/README.md), [lettering](../../bench/lettering/README.md), [dependencies](../../bench/dependencies/README.md)
- **Solids & interchange:** [gaps](../../bench/gaps/README.md), [hierarchy](../../bench/hierarchy/README.md), [sab](../../bench/sab/README.md), [bodies](../../bench/bodies/README.md)
- **Bitmaps & PNG:** [bitmap](../../bench/bitmap/README.md), [png](../../bench/png/README.md)

## Where Rust wins or matches closely

- **Tiny wall chains** ([`bench/walls`](../../bench/walls/README.md)): Rust's linear loop is faster at 16 (`0.68×`) and 32 (`0.84×`) segments; Cadaver's grid index pulls ahead from 64 segments onward (`254.51×` at 20,000).
- **Incompressible PNG filters** ([`bench/png`](../../bench/png/README.md)): Rust leads on 4 of 5 filters (None `0.95×`, Sub `0.86×`, Up `0.99×`, Average `0.85×`); Blood leads on Paeth (`1.08×`).
- **Civil planar arrangement** ([`bench/civil`](../../bench/civil/README.md)): Blood runs `1.46×` faster with less memory (`8.2` vs `13.3 MiB`) at 16×16, while recording more LLC misses (`1.13M` vs `910K`) and lower IPC (`3.98` vs `4.60`).
- **Intermediate SVG plots**: At 5,000 entities, SVG uses higher peak RSS (`48.7` vs `36.8 MiB`) and LLC misses (`167K` vs `153K`), reversing by 20,000 entities (`112.8` vs `129.7 MiB`, `225K` vs `622K`).

## Reproduce

Run quick timings on any drawing via the CLI:

```sh
cadaver bench path/to/drawing.dxf
cadaver bench path/to/drawing.dwg
```

To reproduce the 1,000,000-entity Linux benchmark, generate the stress drawing and run the reader harness in [`bench/README.md`](../../bench/README.md#run-it):

```sh
blood build bench/pipeline --release -o /tmp/pipeline
/tmp/pipeline --stress --out /tmp/network
```

The `--stress` preset generates one million entities, translates 1,024 scattered circles, and fails if entity counts, spatial query counts, handle lookup, delta patching, semantic diff (1,024 changed / 998,976 unchanged), or the internal audit disagree. Each suite states which outputs it checks.
