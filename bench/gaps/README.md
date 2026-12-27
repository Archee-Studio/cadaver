# Bridging mesh seams on Linux

Pairs of rectangular sheets sit at five elevations. The gap between each pair is either half the repair limit or twice that limit. The larger gaps must stay open. The largest case starts with 16,384 exposed edges, bridges 3,072 of them and returns 11,264 triangles.

| Pairs | Triangles | Rust ms | Blood ms | Rust time / Blood time | Rust MiB | Blood MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 32 | 176 | 0.8112 | 0.2083 | 3.89× | 2.39 | 2.16 |
| 128 | 704 | 5.3610 | 0.8458 | 6.34× | 3.81 | 2.82 |
| 512 | 2,816 | 58.1271 | 4.4566 | 13.04× | 9.16 | 5.20 |
| 2,048 | 11,264 | 754.5723 | 24.0365 | 31.39× | 30.96 | 14.80 |

[All 64 samples](linux.csv) come from eight fresh processes per size and implementation on a four-vCPU AMD EPYC Linux VM. Order reversed each round. Times are medians for gap repair. Setup, checks and output destruction are outside the timer. Memory is median peak resident size for the process.

## Reproduce

Use Blood 0.0.24 on Linux from the repository root.

```sh
blood pkg fetch
blood build bench/gaps --release -o /tmp/gaps
for n in 32 128 512 2048
do
    taskset -c 2 /usr/bin/time -f '%M' /tmp/gaps "$n"
done
```

The [acadrust 0.6.9 reference](https://github.com/hakanaktt/acadrust/tree/198c1e27) used rustc 1.100.1 with default features and Cargo release settings. Time the original `io/export/gltf/repair.rs` function `close_gaps` with a limit of 0.0625. Use the same input for `solid.split.close_gaps`.

For zero-based pair i, set x to 12(i mod 32), y to 4⌊i/32⌋ and z to 4(i mod 5). The first sheet starts at (x, y, z). Each sheet measures eight units along X and one along Y. The next starts one unit plus the gap farther along Y. Use a 0.125 gap if i is divisible by four and 0.03125 otherwise. Split each sheet along its lower-left to upper-right diagonal with both triangles facing positive Z.

Every run agrees on triangle count, reported edge counts and the checksum. For each output corner, round 32(x + 3y + 7z + 11n_z) to the nearest integer and sum the results.

## Search cost

A long seam can pass right beside a point even when both endpoints are far away. Cadaver groups edges by length and stores their bounding boxes expanded by the repair limit in grids of different resolutions. A query looks in one cell per occupied resolution and projects the point onto candidate segments. Ties use the original edge search order. With bounded cell occupancy and a fixed number of resolutions, candidate work is linear in the number of exposed edges. Heavy overlap can still make it quadratic.
