# Dimension pictures on Linux

Each horizontal dimension produces four lines, two arrowhead solids, one MTEXT label and three definition points in an anonymous block. The largest batch creates 163,840 entities.

| Pictures | Rust ms | Blood ms | Rust time / Blood time | Rust MiB | Blood MiB |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 256 | 1.4391 | 0.4775 | 3.01× | 5.35 | 3.44 |
| 1,024 | 7.0676 | 1.8652 | 3.79× | 12.35 | 6.37 |
| 4,096 | 63.4670 | 8.0874 | 7.85× | 40.63 | 18.26 |
| 16,384 | 1,566.8897 | 38.1150 | 41.11× | 153.50 | 65.64 |

[All 64 samples](linux.csv) come from eight rounds per size on a four-vCPU AMD EPYC Linux VM. Each process ran on CPU 2. The order reversed every round. Times are medians for picture construction, excluding input creation, verification and destruction. Memory is median peak RSS for the whole process from GNU time.

## Reproduce

Run from the root with Blood 0.0.24 on Linux.

```sh
blood pkg fetch
blood build bench/dimensions --release -o /tmp/pictures
for n in 256 1024 4096 16384
do
    taskset -c 2 /usr/bin/time -f '%M' /tmp/pictures "$n"
done
```

The [acadrust 0.6.9 reference](https://github.com/hakanaktt/acadrust/tree/198c1e27) used rustc 1.100.1, default features and Cargo release settings. Construct a fresh document and a Plant dimension style with DIMTXT 1.6, DIMDEC 2, DIMEXO and DIMGAP 0.25, DIMEXE 0.5 and DIMASZ 0.75. Use unit scale and length factor, horizontal text on the line and no zero suppression. For each zero-based index i, add a horizontal dimension at y = 10i from x = 0 to x = 24 + (i mod 77). Put its definition point at (0, y + 5). Time one `build_dimension_block` call per handle, in order. Blood uses one `edit.dimensions.build_blocks` call for the same handles.

Both paths produced identical counts and label checksums at every size. Sum twice each label's x coordinate, three times its y coordinate and seven times its UTF-8 byte length. This checks placement and length on this workload. It does not establish general drawing fidelity.

The Rust path searches existing block names each time it creates a picture. The batch computes the maximum suffix once, validates the requested handles, counts the output by entity type and reserves the columns before appending. With fixed-size labels, bounded parts per picture and expected constant-time hash lookups, work on this input grows linearly with the number of pictures. The timings include the different document layouts and APIs.
