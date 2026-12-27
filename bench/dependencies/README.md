# DWG file dependency lists on Linux

The writer records the feature names first, in order of first use. Each file then refers to a name by index. This benchmark varies the number of files and distinct feature names independently. A drawing can have thousands of references to a handful of features. A different feature per file is a synthetic stress case.

| Files | Features | Rust ms | Blood ms | Rust time / Blood time |
| ---: | ---: | ---: | ---: | ---: |
| 256 | 4 | 0.0623 | 0.0416 | 1.50× |
| 4,096 | 4 | 0.9886 | 0.4040 | 2.45× |
| 4,096 | 256 | 1.8047 | 0.4210 | 4.29× |
| 4,096 | 4,096 | 16.8310 | 0.6375 | 26.40× |
| 16,384 | 4 | 3.8305 | 1.4983 | 2.56× |
| 16,384 | 16,384 | 206.3482 | 2.6884 | 76.75× |

The [48 paired trials](linux.csv) ran on the [Linux benchmark VM](../README.md) in fresh processes with randomized order. Each row above shows the median of eight trials per implementation. The timer covers the R2018 dependency section encoder, including output allocation and Unicode conversion. Input construction, disk I/O and comparison are outside the timer. All pairs produced identical bytes. These measurements cover only the section, not a whole DWG save.

The [Rust writer](https://github.com/hakanaktt/acadrust/blob/198c1e27/src/io/dwg/file_dependencies.rs) scans the feature list during collection and again during lookup. Cadaver indexes names as it encounters them. For fixed length names and F features among N files this changes up to O(NF) comparisons into expected O(N) dictionary operations with O(F) extra entries. Writing the output still takes time proportional to its byte count.

## Reproduce

Run each size in the table with the file count, distinct feature count and output path. The driver reports nanoseconds.

```sh
blood pkg fetch
blood build bench/dependencies --release -o /tmp/dependencies
/tmp/dependencies 16384 4 /tmp/shared.bin
/tmp/dependencies 16384 16384 /tmp/distinct.bin
```

For the Rust comparison, build the linked section writer with `rustc --edition 2021 -O`. For each zero-based file index `i`, set `j = i % features`. Use `feature-{j}`, `sheet-{i}.dwg`, `refs/zone-{j}`, file size `i`, reference count one, graphics enabled, timestamp zero and absent identifiers. Time `write` with version AC1032 and compare the entire output before recording a pair.
