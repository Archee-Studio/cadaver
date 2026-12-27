# Closed cubic fit on Linux

The input is a closed 3D spline with uniform knot spacing, no prescribed endpoint tangents and one fit point for each integer from zero to the requested count minus one. The solver repeats the first point to close the loop and enforces first and second derivative continuity there.

| Fit points | Rust ms | Blood ms | Rust time / Blood time |
| ---: | ---: | ---: | ---: |
| 64 | 0.1481 | 0.0170 | 8.70× |
| 512 | 8.1800 | 0.0490 | 166.94× |
| 2,048 | 138.3727 | 0.1347 | 1,027.38× |
| 4,096 | 533.3791 | 0.2344 | 2,275.26× |
| 100,000 | — | 4.6139 | — |

These are medians across eight fresh processes per row and solver on one core of a four-vCPU AMD EPYC Linux VM. The order alternated each round. [The 72 samples](linux.csv) contain elapsed nanoseconds, control point counts and checksums. Every paired count and checksum matched. The timer starts after construction and stops before the checksum or destruction of the result. The checksum adds the knots and the rounded weighted coordinate sum of each control point.

The comparison uses acadrust 0.6.9's cubic interpolation routine in an optimized Rust build and Blood 0.0.24 in release mode. The Rust routine materializes a dense matrix. At 100,000 fit points, the coefficients alone exceed 80 GB, so the 8 GB VM ran that input only in Blood. The speedup measures the difference between the two algorithms on this workload.

Blood solves the tridiagonal system for second derivatives along the open chain. For a periodic curve it also solves for the response to an unknown common endpoint second derivative. One remaining seam equation fixes that derivative. Each interior control then depends on local knot intervals, a fit point and the derivatives. Work and storage are linear in the number of fit points.

Run from the repository root.

```sh
blood pkg fetch
blood build splines --release -o /tmp/cadaver-splines
/tmp/cadaver-splines 100000
```
