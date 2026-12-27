# Rust → Blood on Linux

One million network entities, eight fresh processes per reader and format. Each process loads the file once, then times the decode from memory. Median elapsed time and peak resident memory on one four-vCPU AMD EPYC VM.

| Input | acadrust (Rust) | Vellum (Blood) | Speedup | Vellum worker pool | Speedup vs Rust |
| --- | ---: | ---: | ---: | ---: | ---: |
| R2018 DWG, 18,293,383 bytes | 1,272.84 ms | 304.79 ms | 4.18× | 182.24 ms | 6.98× |
| Text DXF, 123,256,838 bytes | 2,351.99 ms | 211.07 ms | 11.14× | 225.49 ms | 10.43× |
| DWG peak RSS | 1,017.22 MiB | 203.29 MiB | | 264.45 MiB | |
| DXF peak RSS | 894.56 MiB | 249.02 MiB | | 332.14 MiB | |

The pool helped on DWG. The single-thread SIMD reader was faster on this DXF and used less memory. Drawings with different mixes of objects, curves and text can behave differently.

[All 48 measurements](linux.csv) include alternating forward and reverse order. Both speedups divide the Rust median by the Blood median. GNU time measured the entire process for RSS. The timer excludes disk I/O, checksum calculation and destruction of the result.

The Rust reference was [acadrust 0.6.9](https://github.com/hakanaktt/acadrust/tree/198c1e27) with default features, rustc 1.100.1 and Cargo release settings. For each file start an Instant after reading into a byte vector, then time `DwgReader::from_stream(Cursor::new(bytes)).read()` or `DxfReader::from_reader(Cursor::new(bytes)).unwrap().read()` through the return of the document. Vellum used the readers from `344d85ba` with Blood 0.0.24 in release mode. The two libraries materialize different document structures.

All runs returned 1,000,000 entities. The FNV-1a hash over ordered little-endian 64-bit handles was `E0830E09EB414FED`. At six decimal places the line endpoint coordinates summed to 7576005600.000000 and the circle centers and radii summed to 757930559.999561. These are quick checks. See [field comparisons, edits, queries, rendering and earlier runs](../docs/benchmarks.md) for the scope of the deeper checks.

## Run it

From the repository root on Linux with Blood 0.0.24 installed, use a fresh directory for the drawings.

```sh
blood pkg fetch
blood build app --release -o /tmp/vellum
blood build examples/headless-pipeline --release -o /tmp/network
blood build bench --release -o /tmp/measure
dir=$(mktemp -d)
/tmp/network --stress --out "$dir"
/tmp/vellum convert "$dir/original.dwg" "$dir/original.dxf" dxf
sha256sum "$dir"/original.*
for mode in dwg dwg-par dxf dxf-par
do
    /usr/bin/time -f '%M KiB' /tmp/measure "$mode" "$dir/original.${mode%-par}"
done
```

The runner prints one CSV record with the mode, input bytes, elapsed nanoseconds, entity count, handle hash, line sum and circle sum. Match file hashes before comparing times across revisions.

| File | SHA-256 |
| --- | --- |
| original.dwg | `2fc5f37d6cfd036d1c751777031167bc2b1a57efd7db67c34d7a64f3612f10d2` |
| original.dxf | `5e2ac1525f2703872fc57fed4617766513f35850ed659f17b6268e9e0e9660c1` |

These are the files of the run above. Later writer changes give different sizes, file hashes and handle hash, with the same entity counts and sums.

For CPU profiling, build the benchmark with `--symbols` and run `perf record -e cycles:u -F 400 -- /tmp/measure dwg "$dir/original.dwg"` followed by `perf report --no-children`. Samples cover the whole process.

## In-memory operations

Each row links to its method. The measured builds were not recorded unless the linked page says so.

| Operation | Size | Rust | Blood | Speedup |
| --- | ---: | ---: | ---: | ---: |
| [Join shuffled walls](walls/README.md) | 20,000 walls | 688.67 ms | 2.71 ms | 254.5× |
| [Resolve shuffled labels](fields/README.md) | 24,576 fields | 2,417.72 ms | 8.41 ms | 287.47× |
| [Copy nested blocks](nested/README.md) | 8,192 inserts | 14.82 ms | 2.39 ms | 6.20× |
| [Mirror a selection](batch/README.md) | 65,536 lines | 23.49 ms | 5.57 ms | 4.22× |
| [Bridge mesh seams](gaps/README.md) | 2,048 pairs | 754.57 ms | 24.04 ms | 31.39× |
| [Resolve nested placements](hierarchy/README.md) | 8,192 nodes | 408.623 ms | 0.30627 ms | 1,334.19× |
| [Clip a patterned hatch](hatches/README.md) | 16,384 holes | 4,576.47 ms | 101.73 ms | 44.99× |
| [Build dimension pictures](dimensions/README.md) | 16,384 pictures | 1,566.89 ms | 38.11 ms | 41.11× |
| [Draw stroke labels](lettering/README.md) | 100,000 labels | 1,380.84 ms | 162.49 ms | 8.50× |
| [Convert SAT to SAB](sab/README.md) | 131,072 records | 96.90 ms | 33.15 ms | 2.92× |
| [Split interleaved 3D bodies](bodies/README.md) | 1,024 boxes | 184.76 ms | 26.89 ms | 6.87× |
| [Decode a DIB with zero alpha](bitmap/README.md) | 4,096 × 64 | 246.73 ms | 0.337 ms | 733.07× |
| [Decode a DIB with alpha 255](bitmap/README.md) | 4,096 × 64 | 0.417 ms | 0.206 ms | 2.02× |

The [DWG dependency list](dependencies/README.md) benchmark covers six name distributions. At 16,384 files, Blood was 2.56× faster for four shared feature names and 76.75× faster in the synthetic all-distinct case.

Rust was faster on the two smallest wall chains. The [PNG filter comparison](png/README.md) includes all five filters. Blood led on Paeth at 1.08× and Rust led on the other four.
