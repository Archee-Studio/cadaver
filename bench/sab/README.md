# SAT to SAB on Linux

Each input cycles through points, straight lines, planes and spheres. Coordinates vary by record. Both implementations start with SAT in memory and stop when the SAB bytes are ready.

| Records | SAB bytes | Rust µs | Blood µs | Rust time / Blood time |
| ---: | ---: | ---: | ---: | ---: |
| 32 | 3,056 | 41.78 | 14.79 | 2.82× |
| 256 | 23,608 | 179.66 | 69.64 | 2.58× |
| 2,048 | 188,024 | 1,294.20 | 516.97 | 2.50× |
| 16,384 | 1,503,352 | 11,637.61 | 4,043.94 | 2.88× |
| 65,536 | 6,013,048 | 48,454.67 | 16,253.53 | 2.98× |
| 131,072 | 12,025,976 | 96,900.27 | 33,152.16 | 2.92× |

[All 96 timings](linux.csv) come from eight trials per size on a four-vCPU AMD EPYC Linux VM. Each trial used fresh processes with alternating order. The table gives medians. After each conversion both readers checked their record counts, then `cmp` compared the complete outputs. All 48 pairs matched.

Rust used `SatParser::parse` followed by `SabWriter::write`. Blood used `solid.acis_brep.sat_to_sab`. The latter retains the flattened input and output buffers plus one decoded record. This measures the complete conversion. Encoding an already parsed model is a separate operation.

## Reproduce

```sh
blood build bench/sab --release -o /tmp/sab
for n in 32 256 2048 16384 65536 131072
do
    /tmp/sab "$n" "/tmp/$n.sab"
done
```

The program prints the record count, byte count and elapsed nanoseconds. Omit the output path to skip saving the binary.
