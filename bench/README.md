# Rust → Blood on Linux

One million network entities, eight fresh processes per reader and format. Each process loads the file once, then times the decode from memory. Median elapsed time, peak resident memory, and hardware `perf stat` counters on one four-vCPU AMD EPYC VM.

| Input | acadrust (Rust) | Cadaver (Blood) | Speedup | Cadaver worker pool | Speedup vs Rust |
| --- | ---: | ---: | ---: | ---: | ---: |
| R2018 DWG, 18,420,503 bytes | 2,030.12 ms | 348.15 ms | 5.83× | 250.27 ms | 8.11× |
| Text DXF, 123,273,360 bytes | 2,756.98 ms | 254.11 ms | 10.85× | 337.32 ms | 8.17× |
| DWG peak RSS | 1,020.56 MiB | 253.09 MiB | 75% lower | 402.11 MiB | 61% lower |
| DXF peak RSS | 897.52 MiB | 283.03 MiB | 68% lower | 391.66 MiB | 56% lower |
| DWG instructions / IPC / LLC misses | 11.40B / 1.46 / 63.00M | 5.69B / 4.66 / 0.99M | 63.6× fewer misses | 6.57B / 4.09 / 3.07M | 20.5× fewer misses |
| DXF instructions / IPC / LLC misses | 24.52B / 2.21 / 62.52M | 3.19B / 3.46 / 1.63M | 38.4× fewer misses | 7.62B / 4.12 / 2.42M | 25.9× fewer misses |

The pool helped on DWG. The single-thread SIMD reader was faster on this DXF and used less memory. Drawings with different mixes of objects, curves and text can behave differently.

[All 48 measurements](linux.csv) include alternating forward and reverse order, and [perf.csv](perf.csv) records hardware `perf stat` counters from a separate pinned run. Both speedups divide the Rust median by the Blood median. GNU time measured the entire process for RSS. The timer excludes disk I/O, checksum calculation and destruction of the result.

The Rust reference was [acadrust 0.6.9](https://github.com/hakanaktt/acadrust/tree/198c1e27) with default features, rustc 1.100.1 and Cargo release settings. For each file start an Instant after reading into a byte vector, then time `DwgReader::from_stream(Cursor::new(bytes)).read()` or `DxfReader::from_reader(Cursor::new(bytes)).unwrap().read()` through the return of the document. Cadaver used `a5f2a914` with Blood 0.0.24 in release mode. The two libraries materialize different document structures.

All runs returned 1,000,000 entities. In the Cadaver runs the FNV-1a hash over ordered little-endian 64-bit handles was `950D6CCB57D7B98D`, and at six decimal places the line endpoint coordinates summed to 7576005600.000000 and the circle centers and radii summed to 757930559.999561. See the [benchmarks overview](../docs/dev/benchmarks.md) for a concise summary, caveats, and CLI reproduction.

## Layer costs

For a text DXF with undeclared layers, vary both the number of entities and the number of distinct names. The [reader](../pkg/dxf/simd.blood) checks up to eight slots and indexes misses by name within each shard. For bounded names, resolving n references to k names takes expected O(n) time and O(k) extra space per shard. A full read must inspect Ω(n) references. Hash collisions can increase lookup time.

The first shard transfers its columns. Later shards append in file order and only revisit layer IDs when the mapping changes. The parallel reader caps shards at the pool width and 12, targeting one per MiB with a floor of four when available. Set `BLOOD_THREADS` to compare 2, 4 and 8 workers. Small inputs and older encodings can take a serial path.

## Run it

From the repository root on Linux with Blood 0.0.24 installed, use a fresh directory for the drawings.

```sh
blood pkg fetch
blood build app --release -o /tmp/cadaver
blood build bench/pipeline --release -o /tmp/network
blood build bench --release -o /tmp/measure
dir=$(mktemp -d)
/tmp/network --stress --out "$dir"
/tmp/cadaver convert "$dir/original.dwg" "$dir/original.dxf" dxf
sha256sum "$dir"/original.*
for mode in dwg dwg-par dxf dxf-par
do
    /usr/bin/time -f '%M KiB' /tmp/measure "$mode" "$dir/original.${mode%-par}"
done
```

The runner prints one CSV record with the mode, input bytes, elapsed nanoseconds, entity count, handle hash, line sum and circle sum. Match file hashes before comparing times across revisions.

| File | SHA-256 |
| --- | --- |
| original.dwg | `01a63f27995a2cdfa8714d96156c7c0e94311f456dae41ff299b92073b4c2986` |
| original.dxf | `239829aaa1e6ac3c3f825650e7ab752bdd1af4e0ecb0c0bb3d4f811880c3da5a` |

These are the files of the run above. Later writer changes can give different sizes, file hashes and handle hash.

For CPU profiling, build the benchmark with `--symbols` and run `perf record -e cycles:u -F 400 -- /tmp/measure dwg "$dir/original.dwg"` followed by `perf report --no-children`. Samples cover the whole process.

## End-to-end pipelines, writers, Civil 3D, GLB, and agent loops

Measured on `a5f2a914` with Blood 0.0.24 vs `acadrust` 0.6.9 (`198c1e27`), 8 alternating fresh processes pinned to logical CPU 2 on the same four-vCPU AMD EPYC VM. Each link holds all sizes, raw `linux.csv`, and `perf.csv`.

| Workload | Size | Rust | Blood | Speedup | Rust RSS | Blood RSS | LLC misses (R → B) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Write R2018 DWG](writers/README.md) | 100,000 entities | 179.82 ms | 88.63 ms | 2.03× | 184.8 MiB | 55.9 MiB | 11.40M → 1.14M |
| [Write R12 DWG](writers/README.md) | 50,000 entities | 207.30 ms | 21.55 ms | 9.62× | 177.2 MiB | 39.5 MiB | 8.95M → 0.71M |
| [Write Text DXF](writers/README.md) | 100,000 entities | 147.31 ms | 25.15 ms | 5.86× | 174.8 MiB | 48.0 MiB | 11.65M → 0.79M |
| [Plot scene compile](plot/README.md) | 20,000 entities | 40.14 ms | 11.86 ms | 3.39× | 45.8 MiB | 28.8 MiB | 435K → 167K |
| [Plot SVG / PDF](plot/README.md) | 20,000 entities | 325.42 / 261.59 ms | 121.79 / 104.81 ms | 2.67× / 2.50× | 129.7 / 98.8 MiB | 112.8 / 81.8 MiB | 622K / 779K → 225K / 228K |
| [Plot 1080p PNG](plot/README.md) | 20,000 entities | 218.46 ms | 114.00 ms | 1.92× | 64.5 MiB | 38.3 MiB | 682K → 409K |
| [Civil planar arrangement](civil/README.md) | 256 faces (16×16) | 121.59 ms | 83.37 ms | 1.46× | 13.3 MiB | 8.2 MiB | 910K → 1.13M |
| [Civil TIN + DWG encode](civil/README.md) | 181,204 tris (300×300) | 713.42 ms | 167.63 ms | 4.26× | 158.1 MiB | 116.9 MiB | 10.87M → 5.97M |
| [3D mesh scene to GLB](glb/README.md) | 4,096 bodies (49k tris) | 13.94 ms | 11.53 ms | 1.21× | 26.5 MiB | 24.4 MiB | 301K → 260K |
| [Agent CLI loop (DWG)](agent/README.md) | 100,000 entities | 642.95 ms | 186.08 ms | 3.46× | 207.7 MiB | 68.7 MiB | 22.06M → 2.30M |
| [Agent CLI loop (DXF)](agent/README.md) | 100,000 entities | 813.74 ms | 155.16 ms | 5.24× | 174.2 MiB | 78.5 MiB | 21.64M → 2.21M |

On the 16×16 civil arrangement, Blood runs 1.46× faster with lower RSS, though with higher LLC misses (1.13M vs 910K) and lower IPC (3.98 vs 4.60). On 5,000-entity SVG export, Blood uses higher RSS (48.7 vs 36.8 MiB) and LLC misses (167K vs 153K), reversing by 20,000 entities.

## In-memory operations

Fifteen standalone Linux suites compare individual algorithms against `acadrust` 0.6.9 (`198c1e27`) in alternating fresh processes. Each link holds all sizes, methodology, parity checks, and raw `linux.csv`.

| Operation | Size | Rust | Blood | Speedup |
| --- | ---: | ---: | ---: | ---: |
| [Join shuffled walls](walls/README.md) | 20,000 walls | 688.67 ms | 2.71 ms | 254.51× |
| [Resolve shuffled labels](fields/README.md) | 24,576 fields | 2,417.72 ms | 8.41 ms | 287.47× |
| [Copy nested blocks](nested/README.md) | 8,192 inserts | 14.82 ms | 2.39 ms | 6.20× |
| [Mirror a selection](batch/README.md) | 65,536 lines | 23.49 ms | 5.57 ms | 4.22× |
| [Bridge mesh seams](gaps/README.md) | 2,048 pairs | 754.57 ms | 24.04 ms | 31.39× |
| [Resolve nested placements](hierarchy/README.md) | 8,192 nodes | 408.623 ms | 0.30627 ms | 1,334.19× |
| [Clip a patterned hatch](hatches/README.md) | 16,384 holes | 4,576.47 ms | 101.73 ms | 44.99× |
| [Build dimension pictures](dimensions/README.md) | 16,384 pictures | 1,566.89 ms | 38.11 ms | 41.11× |
| [Draw stroke labels](lettering/README.md) | 100,000 labels | 1,380.84 ms | 162.49 ms | 8.50× |
| [Close a cubic spline fit](splines/README.md) | 4,096 fit points | 533.38 ms | 0.23 ms | 2,275.26× |
| [Convert SAT to SAB](sab/README.md) | 131,072 records | 96.90 ms | 33.15 ms | 2.92× |
| [Split interleaved 3D bodies](bodies/README.md) | 1,024 boxes | 184.76 ms | 26.89 ms | 6.87× |
| [Decode a DIB with zero alpha](bitmap/README.md) | 4,096 × 64 | 246.73 ms | 0.337 ms | 733.07× |
| [Decode a DIB with alpha 255](bitmap/README.md) | 4,096 × 64 | 0.417 ms | 0.206 ms | 2.02× |

At 100,000 fit points, the closed cubic spline fit completed in 4.61 ms in Blood (Rust's dense matrix exceeds 80 GB). At 1,000,000 hierarchy nodes, Blood finished in 88.47 ms.

The [DWG dependency list](dependencies/README.md) benchmark covers six name distributions. At 16,384 files, Blood was 2.56× faster for four shared feature names and 76.75× faster in the synthetic all-distinct case.

Rust was faster on the two smallest wall chains. The [PNG filter comparison](png/README.md) includes all five filters. Blood led on Paeth at 1.08× and Rust led on the other four.
