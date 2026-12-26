# Mirroring a selection on Linux

Each drawing has 65,536 lines and a handle index. A request selects K distinct lines in a permutation, then adds one duplicate and one absent handle per eight lines. The operation mirrors each selected line once across the Y axis and returns its handle in first-request order.

| Distinct lines | Rust µs | Blood µs | Rust time / Blood time |
| ---: | ---: | ---: | ---: |
| 8 | 26.03 | 20.43 | 1.27× |
| 128 | 71.63 | 61.46 | 1.17× |
| 1,024 | 392.90 | 151.68 | 2.59× |
| 4,096 | 1,564.13 | 471.40 | 3.32× |
| 16,384 | 5,787.76 | 1,039.40 | 5.57× |
| 65,536 | 23,492.18 | 5,571.69 | 4.22× |

[All 96 samples](linux.csv) come from eight fresh processes per implementation and size on a four-vCPU AMD EPYC Linux VM. The table gives medians. The first implementation alternates per trial. Setup, verification and output are outside the timer. Each run checks handle order and every line endpoint.

## Reproduce

```sh
blood build bench/batch --release -o /tmp/batch
for k in 8 128 1024 4096 16384 65536
do
    /tmp/batch 65536 "$k"
done
```

The output gives line count, distinct selection size and elapsed nanoseconds. For Rust, build acadrust in release mode. Insert line i from (i+1, 1, 0) to (i+2, 2, 0) with the document API and keep the assigned handles. For j from 0 through K−1 select line (7919j+13) modulo 65536. When j is divisible by eight, append that handle again and then handle 1000000000+j. Time construction of a preallocated HashSet and result vector and the loop that calls `CadDocument::mirror_entity` for each first occurrence, recording successes. Blood times `mirror_document_handles` with source replacement enabled. Both use the origin and (0, 1, 0) as the axis.

Absent handles in this workload exceed the largest line handle. The Blood reader can rule them out by scanning packed handle columns. Interleaved gaps, mixed drawings and requests with no misses can have different costs.
