# DWG and DXF writers on Linux

Each trial constructs an identical deterministic multi-layer drawing in memory (`LINE`, `CIRCLE`, `ARC`, `LWPOLYLINE`, `TEXT` across 4 layers) before starting the timer, then times serialization to `R2018 DWG` (`AC1032`), `R12 DWG` (`AC1009`), or `Text DXF` and verifies the output by reopening and checking exact entity counts.

Medians across 8 alternating fresh processes pinned to logical CPU 2 on a 4-vCPU AMD EPYC Linux VM (Blood 0.0.24 vs `acadrust` 0.6.9 `198c1e27`, `rustc 1.100.1`). Raw samples are in [linux.csv](linux.csv) and hardware `perf stat` counters in [perf.csv](perf.csv).

| Case | Size | Rust ms | Blood ms | Speedup | Rust RSS | Blood RSS | Rust insns | Blood insns | Rust LLC misses | Blood LLC misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `dwg-ac32` | 1,000 | 2.73 | 1.52 | 1.80× | 11.0 MiB | 7.1 MiB | 46.89M | 24.93M | 81.7K | 39.0K |
| `dwg-ac32` | 10,000 | 13.37 | 8.74 | 1.53× | 27.1 MiB | 10.6 MiB | 290.42M | 208.10M | 851.7K | 101.3K |
| `dwg-ac32` | 50,000 | 77.18 | 44.76 | 1.72× | 97.4 MiB | 31.3 MiB | 1.38B | 1.02B | 5.37M | 585.4K |
| `dwg-ac32` | 100,000 | 179.82 | 88.63 | 2.03× | 184.8 MiB | 55.9 MiB | 2.76B | 2.07B | 11.40M | 1.14M |
| `dwg-r12` | 1,000 | 3.76 | 0.53 | 7.06× | 12.1 MiB | 6.4 MiB | 128.25M | 12.20M | 136.4K | 23.9K |
| `dwg-r12` | 10,000 | 39.76 | 4.03 | 9.86× | 43.0 MiB | 11.4 MiB | 1.23B | 108.25M | 1.56M | 92.5K |
| `dwg-r12` | 50,000 | 207.30 | 21.55 | 9.62× | 177.2 MiB | 39.5 MiB | 6.15B | 538.18M | 8.95M | 711.9K |
| `dxf` | 1,000 | 1.11 | 0.36 | 3.08× | 10.5 MiB | 6.7 MiB | 53.49M | 7.96M | 59.1K | 23.9K |
| `dxf` | 10,000 | 9.24 | 2.00 | 4.63× | 25.7 MiB | 9.7 MiB | 437.55M | 67.21M | 878.6K | 74.2K |
| `dxf` | 50,000 | 57.63 | 11.21 | 5.14× | 91.7 MiB | 26.7 MiB | 2.14B | 331.78M | 5.45M | 407.0K |
| `dxf` | 100,000 | 147.31 | 25.15 | 5.86× | 174.8 MiB | 48.0 MiB | 4.27B | 666.18M | 11.65M | 793.3K |

## Check a build

Run `bun bench/writers/check.main.ts ./cadaver` with LibreDWG’s `dwgread` on PATH. It checks one drawing and eight edits for each of the eleven DWG targets. Exit codes 1 and 2 mean a failed check and a missing tool respectively.

## Reproduce

```sh
blood build bench/writers --release -o /tmp/writers
/tmp/writers dwg-ac32 100000
/tmp/writers dwg-r12 50000
/tmp/writers dxf 100000
```
