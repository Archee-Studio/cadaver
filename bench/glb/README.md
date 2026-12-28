# 3D mesh scene to binary GLB export on Linux

Constructs `N` multi-material 3D boxes (12 triangles / 24 welded vertices each, across 8 opaque materials) in memory and times exporting the scene to an indexed binary `.glb` buffer (unit scaling, Z-up to Y-up transform, normals, UV box projection, vertex welding, material grouping, and GLB framing). Every pair matches byte-for-byte on the BIN chunk FNV-1a checksum.

Medians across 8 alternating fresh processes pinned to logical CPU 2 on a 4-vCPU AMD EPYC Linux VM (Blood 0.0.24 vs `acadrust` 0.6.9 `198c1e27`, `rustc 1.100.1`). Raw samples are in [linux.csv](linux.csv) and hardware `perf stat` counters in [perf.csv](perf.csv).

| Case | Size | Rust ms | Blood ms | Speedup | Rust RSS | Blood RSS | Rust insns | Blood insns | Rust LLC misses | Blood LLC misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `scene` | 64 | 0.32 | 0.25 | 1.28× | 3.2 MiB | 2.4 MiB | 3.71M | 3.19M | 12.2K | 12.2K |
| `scene` | 256 | 0.86 | 0.70 | 1.23× | 4.3 MiB | 3.5 MiB | 10.52M | 10.01M | 17.1K | 18.3K |
| `scene` | 1,024 | 3.03 | 2.53 | 1.20× | 8.9 MiB | 7.8 MiB | 37.58M | 36.91M | 65.7K | 58.1K |
| `scene` | 4,096 | 13.94 | 11.53 | 1.21× | 26.5 MiB | 24.4 MiB | 145.64M | 144.07M | 301.2K | 260.4K |

## Reproduce

```sh
blood build bench/glb --release -o /tmp/glb
/tmp/glb scene 4096
```
