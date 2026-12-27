# Patterned hatches on Linux

A single hatch covers a square panel with a grid of square holes. One horizontal family draws continuous lines. A vertical family adds dashes and dots. The largest case clips both families against 16,385 boundaries and emits 459,776 lines and 393,216 points.

| Holes | Parts | Rust ms | Blood ms | Rust time / Blood time | Rust MiB | Blood MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 | 3,392 | 0.7666 | 0.3250 | 2.36× | 4.88 | 2.93 |
| 256 | 13,440 | 3.8751 | 1.1225 | 3.45× | 11.00 | 4.37 |
| 1,024 | 53,504 | 31.0381 | 4.8046 | 6.46× | 35.29 | 10.41 |
| 4,096 | 213,504 | 327.5857 | 22.4277 | 14.61× | 133.14 | 34.87 |
| 16,384 | 852,992 | 4,576.4729 | 101.7298 | 44.99× | 523.59 | 127.74 |

[All 80 samples](linux.csv) include eight fresh processes per implementation and size on a four-vCPU AMD EPYC Linux VM. The order reversed each round. Times are medians for explosion alone, with input setup, output inspection and destruction outside the timer. Memory is median peak resident size for the whole process.

## Reproduce

Run from the repository root with Blood 0.0.24.

```sh
blood pkg fetch
blood build bench/hatches --release -o /tmp/hatches
for side in 8 16 32 64 128
do
    taskset -c 2 /usr/bin/time -f '%M' /tmp/hatches "$side"
done
```

The [acadrust 0.6.9 reference](https://github.com/hakanaktt/acadrust/tree/198c1e27) used rustc 1.100.1 with default features in release mode. For side n, create a closed square polyline of side 8n at the origin. Add n² closed squares of side four, each inset two units from its grid cell. Use normal island detection. Set both pattern bases to (0.375, 0.625). Use horizontal lines spaced by (0, 1) and vertical lines spaced by (1, 0) with dash sequence [1, −0.5, 0, −0.5]. Time one `EntityType::explode` call. Blood calls `edit.hatch.explode` with a one-million-part budget.

All runs agree on line and point counts and a checksum. Round each coordinate to eighths. Weight the start and end coordinates of a line by 1, 3, 5 and 7, and each point by 11 and 13. Sum the results. This checks the fixture, including the dash positions.

## Why this case scales

For more than eight rings, Cadaver sorts their centers in Morton order and stores a balanced tree of bounding boxes. A scan line can skip whole groups of straight boundaries. A midpoint test visits only boxes that could contain the point. The exact containment rule still decides which intervals to draw. Analytic arcs stay eligible for line intersections even when a sampled box misses an extremum.

The index needs linear space. Visits depend on box overlap. With many coincident boundaries a query can still visit every ring. For background on spatial filtering of polygon queries, see [HiVision](https://arxiv.org/abs/2005.12489).
