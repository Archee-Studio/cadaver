# Civil 3D planar arrangement and TIN surfaces on Linux

Benchmarks two Civil 3D geometry workloads with bit-exact parity: `arrangement <N>` decodes a stored R2018 site with `N-1` horizontal and `N-1` vertical lot lines and extracts all `N^2` bounded parcel faces and areas; `tin <M>` decodes a bare R2018 drawing, builds an `M x M` TIN surface with an interior hole and corner fill (up to 181,204 triangles at `M=300`), and encodes the resulting DWG.

Medians across 8 alternating fresh processes pinned to logical CPU 2 on a 4-vCPU AMD EPYC Linux VM (Blood 0.0.24 vs `acadrust` 0.6.9 `198c1e27`, `rustc 1.100.1`). Raw samples are in [linux.csv](linux.csv) and hardware `perf stat` counters in [perf.csv](perf.csv).

| Case | Size | Rust ms | Blood ms | Speedup | Rust RSS | Blood RSS | Rust insns | Blood insns | Rust LLC misses | Blood LLC misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `arrangement` | 4 | 6.51 | 0.60 | 10.91× | 9.7 MiB | 6.4 MiB | 507.74M | 187.59M | 97.1K | 153.0K |
| `arrangement` | 8 | 22.08 | 5.80 | 3.81× | 10.3 MiB | 6.9 MiB | 3.32B | 1.03B | 182.3K | 337.1K |
| `arrangement` | 12 | 55.04 | 27.20 | 2.02× | 11.5 MiB | 7.5 MiB | 11.49B | 4.56B | 432.2K | 615.1K |
| `arrangement` | 16 | 121.59 | 83.37 | 1.46× | 13.3 MiB | 8.2 MiB | 31.18B | 15.38B | 909.9K | 1.13M |
| `tin` | 32 | 7.88 | 4.30 | 1.83× | 10.1 MiB | 7.5 MiB | 141.19M | 90.25M | 120.9K | 59.8K |
| `tin` | 64 | 23.33 | 8.83 | 2.64× | 13.9 MiB | 11.1 MiB | 403.27M | 196.79M | 220.2K | 128.9K |
| `tin` | 100 | 57.99 | 17.77 | 3.26× | 21.5 MiB | 17.1 MiB | 950.53M | 400.64M | 612.7K | 219.9K |
| `tin` | 200 | 290.65 | 70.18 | 4.14× | 59.8 MiB | 51.0 MiB | 3.63B | 1.45B | 3.40M | 1.92M |
| `tin` | 300 | 713.42 | 167.63 | 4.26× | 158.1 MiB | 116.9 MiB | 7.97B | 3.17B | 10.87M | 5.97M |

On `arrangement` at `16`, Blood finishes 1.46× faster with lower RSS (`8.2` vs `13.3 MiB`) and half the instructions (`15.38B` vs `31.18B`), while recording higher LLC misses (`1.13M` vs `909.9K`) and lower IPC (`3.98` vs `4.60`).

## Reproduce

```sh
blood build bench/civil --release -o /tmp/civil
/tmp/civil arrangement 16
/tmp/civil tin 300
```
