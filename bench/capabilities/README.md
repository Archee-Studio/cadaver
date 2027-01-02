# Capability benchmarks

Six pure-Blood benchmarks covering capabilities added after the 51-metric head-to-head sweep against `acadrust`:

| # | Mode | Workload | Verification |
| --- | --- | --- | --- |
| 52 | `lisp-std <dwg> <lsp>` | AutoLISP `ssget` + `entmod` batch standardization (200 entities) | entity count and modified count |
| 53 | `lisp-gen <lsp>` | AutoLISP `entmake` parametric generation (500 entities) | entity count and created count |
| 54 | `constraint 125` | Pure-Blood 2D constraint solver (125 rectangles, 500 entities, damped LM + QR DOF) | converged, DOF = 0, rank = 2000 |
| 55 | `geom2d 100` | Pure-Blood 2D geometry kernel (100x union + intersection + hole difference + offset + fillet) | 500 ops, area/radius checksum |
| 56 | `plot-svg` / `plot-png <dwg>` | Headless AEC and Civil 3D 1280x720 SVG and PNG plot | output byte counts and entity count |
| 57 | `step-read` / `step-export` / `step-both <step>` | Analytic AP242 STEP B-Rep read and curved flange export | mesh/triangle count and AP242 byte count |

## Run

Build in release mode from the repository root:

```sh
blood build bench/capabilities --release -o /tmp/capabilities
/tmp/capabilities constraint 125
/tmp/capabilities geom2d 100
/tmp/capabilities lisp-std input_200.dwg b1_standardize.lsp
/tmp/capabilities lisp-gen b3_parametric.lsp
/tmp/capabilities plot-svg AecObjects.dwg
/tmp/capabilities plot-png AecObjects.dwg
/tmp/capabilities step-both flange_ocp.step
```

Each invocation loads its input files before calling `std.perf.now_ns()` and prints `mode,elapsed_ns,metric_a,metric_b`.
