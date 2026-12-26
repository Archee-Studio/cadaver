# Joining a shuffled wall chain

The Rust loop was faster at 16 and 32 segments. The Blood index was faster from 64 segments onward in this sample. At 20,000 walls the median fell from 688.67 ms to 2.71 ms. This measures one in-memory operation on a simple chain. Opening a drawing, decoding native entities and writing edits take additional time.

| Segments | Rust μs | Blood μs | Rust time / Blood time |
| ---: | ---: | ---: | ---: |
| 16 | 0.892 | 1.316 | 0.68× |
| 32 | 2.157 | 2.559 | 0.84× |
| 64 | 7.319 | 4.936 | 1.48× |
| 128 | 27.986 | 10.117 | 2.77× |
| 256 | 113.928 | 20.895 | 5.45× |
| 512 | 433.268 | 40.672 | 10.65× |
| 1,000 | 1,735.398 | 82.039 | 21.15× |
| 10,000 | 170,671.750 | 1,322.607 | 129.04× |
| 20,000 | 688,668.356 | 2,705.829 | 254.51× |

[All 144 samples](linux.csv) came from a four-vCPU AMD EPYC virtual machine running Linux 6.18.60 on x86-64. Both executables used one thread pinned to logical CPU 2. Each size has eight pairs of fresh processes. Odd pairs started with Rust, even pairs with Blood. Each row gives the sum of timed calls in nanoseconds. The table takes the median of the eight per-process averages, then divides the two unrounded medians for the final column.

## Workload

For a size `n`, visit `i` from zero through `n - 1`. Let `k = (7919 * i) % n`. Store handle `k + 1` and a straight wall along the X axis between `k` and `k + 1`. Reverse the endpoints for odd `i`. Every wall is centered with width 0.2 and height 3. Every endpoint has zero Y and Z.

The timed interval starts with the segments in memory and ends when the chain is returned. Each call builds its own temporary data structures. After timing, both programs check for exactly one chain, its dimensions, every point and every ordered handle. The checksum is the sum of each handle times its one-based position. All runs passed.

The Rust reference used the joining loop from `src/classes/aec/arch/continuous.rs` in acadrust 0.6.9 at `198c1e27763f089f3d9f2884ed02c6fd0c601ff2`. A standalone harness supplied the prepared handle and geometry vector, the original joining and tolerance functions, and basic Cartesian point operations. It compiled with `rustc 1.100.1 --edition 2021 -O`. The Blood harness called `Store.continuous_walls` from `4b8348a5` with Blood 0.0.24 in release mode. The implementation is also in `a51d043d`.

The Rust loop scans candidates in drawing order for each extension. Blood indexes the two endpoints per segment in square cells and checks nearby cells, then uses the same order to break ties. The index costs time on tiny inputs. These walls have at most two segments at any joint. Many overlapping endpoints or dissimilar widths in the same cell can increase the work per lookup.

## Repeat the Blood measurements

Run from the repository root on Linux. Choose an available logical CPU for the process.

```sh
blood pkg fetch
blood build bench/walls --release -o /tmp/walls
for size in 16 32 64 128 256 512 1000 10000 20000; do
    for trial in 1 2 3 4 5 6 7 8; do
        taskset -c 2 /tmp/walls "$size"
    done
done
```

Each process prints the implementation, segment count, repetition count, total timed nanoseconds and checksum. The CSV adds the trial number. The repetition counts are identical for Rust and Blood and are listed in [main.blood](main.blood).
