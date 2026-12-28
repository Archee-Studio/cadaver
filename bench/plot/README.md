# Headless plot pipeline on Linux

Each trial constructs an identical deterministic multi-layer engineering drawing in memory, then times headless scene compilation (`compile`) and full `1920x1080` export to `SVG`, `PDF`, and antialiased `PNG` (`flate2` zlib vs Cadaver's built-in rasterizer and PNG encoder). Both implementations emit identical segment counts at every scale (up to 800,000 segments at 20,000 entities). Because `acadrust` ships `render::compile` without built-in CPU SVG/PDF/PNG writers, the Rust side pairs `acadrust::render::compile` with matching thin CPU writers.

Medians across 8 alternating fresh processes pinned to logical CPU 2 on a 4-vCPU AMD EPYC Linux VM (Blood 0.0.24 vs `acadrust` 0.6.9 `198c1e27`, `rustc 1.100.1`). Raw samples are in [linux.csv](linux.csv) and hardware `perf stat` counters in [perf.csv](perf.csv).

| Case | Size | Rust ms | Blood ms | Speedup | Rust RSS | Blood RSS | Rust insns | Blood insns | Rust LLC misses | Blood LLC misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `compile` | 1,000 | 2.37 | 0.61 | 3.88× | 8.2 MiB | 4.9 MiB | 31.68M | 7.02M | 34.9K | 18.7K |
| `compile` | 5,000 | 10.20 | 2.79 | 3.66× | 16.2 MiB | 9.8 MiB | 139.90M | 31.07M | 100.3K | 38.7K |
| `compile` | 20,000 | 40.14 | 11.86 | 3.39× | 45.8 MiB | 28.8 MiB | 542.48M | 120.79M | 435.3K | 167.0K |
| `svg` | 1,000 | 15.71 | 5.67 | 2.77× | 12.3 MiB | 9.0 MiB | 271.25M | 101.99M | 45.2K | 21.4K |
| `svg` | 5,000 | 79.74 | 35.63 | 2.24× | 36.8 MiB | 48.7 MiB | 1.34B | 503.87M | 152.8K | 167.2K |
| `svg` | 20,000 | 325.42 | 121.79 | 2.67× | 129.7 MiB | 112.8 MiB | 5.39B | 2.02B | 622.4K | 225.4K |
| `pdf` | 1,000 | 13.52 | 5.16 | 2.62× | 10.9 MiB | 7.5 MiB | 184.38M | 79.86M | 56.1K | 23.9K |
| `pdf` | 5,000 | 64.02 | 25.26 | 2.53× | 29.4 MiB | 23.0 MiB | 903.86M | 395.39M | 195.5K | 55.9K |
| `pdf` | 20,000 | 261.59 | 104.81 | 2.50× | 98.8 MiB | 81.8 MiB | 3.60B | 1.58B | 779.2K | 227.7K |
| `png` | 1,000 | 50.96 | 29.78 | 1.71× | 24.8 MiB | 21.2 MiB | 638.55M | 434.55M | 157.2K | 137.5K |
| `png` | 5,000 | 104.05 | 52.08 | 2.00× | 33.5 MiB | 25.7 MiB | 1.19B | 726.35M | 273.9K | 217.8K |
| `png` | 20,000 | 218.46 | 114.00 | 1.92× | 64.5 MiB | 38.3 MiB | 2.52B | 1.54B | 682.1K | 408.6K |

## Reproduce

```sh
blood build bench/plot --release -o /tmp/plot
/tmp/plot compile 20000
/tmp/plot svg 20000
/tmp/plot pdf 20000
/tmp/plot png 20000
```
