# Resolving shuffled text fields on Linux

Each host owns one text template and two arithmetic fields. At 8,192 hosts that is 24,576 FIELD records. The median time to resolve all labels was 2,417.72 ms in acadrust and 8.41 ms in Cadaver. A batch of eight labels took about 20 µs in either implementation.

| Hosts | Rust µs | Blood µs | Rust time / Blood time |
| ---: | ---: | ---: | ---: |
| 8 | 21.78 | 20.21 | 1.08× |
| 32 | 66.42 | 44.81 | 1.48× |
| 128 | 469.92 | 129.42 | 3.63× |
| 512 | 5,638.79 | 474.75 | 11.88× |
| 2,048 | 96,836.55 | 1,909.87 | 50.70× |
| 4,096 | 446,743.38 | 3,910.90 | 114.23× |
| 8,192 | 2,417,722.39 | 8,410.21 | 287.47× |

[All 112 samples](linux.csv) cover eight fresh processes per implementation and size. Execution order alternated by trial. The machine was a four-vCPU AMD EPYC Linux VM. The timer starts after constructing the document and registering the fields. It includes building the Blood graph, allocating the result vector and evaluating every label. In the CSV, `build_ns` measures time through index construction within `total_ns`. Rust has no separate build in this measurement. The timer stops before checking every result byte for byte. No file I/O, drawing generation or plotting is timed.

The difference at scale comes from the lookup strategy. The [stock Rust resolver](https://github.com/hakanaktt/acadrust/blob/198c1e27/src/fields.rs) searches fields by host, looks for children and checks for a host table. Cadaver builds host and child indexes once and indexes the handles that require MTEXT escaping. For this fixture each host has a fixed amount of work after indexing apart from the length of the output string. These results do not predict speedups on table formulas or a single lookup.

## Reproduce

Build with Blood 0.0.24 in release mode.

```sh
blood pkg fetch
blood build bench/fields --release -o /tmp/fields
for n in 8 32 128 512 2048 4096 8192
do
    /tmp/fields "$n"
done
```

Each row gives the host count, build time and total time in nanoseconds. The process fails on an unresolved or incorrect label.

For the reference use acadrust 0.6.9 at `198c1e27`, rustc 1.100.1, Cargo release defaults. For zero-based index `i`, add MTEXT for even indices and TEXT for odd indices. Register an `_text` field at `1000000 + 3*i` owned by the entity. Its template is the decimal index followed by ` count %<\_FldIdx 0>% area %<\_FldIdx 1>%`. Give the next two handles to AcExpr children in template order. Register both children before the parent. The codes are `\AcExpr 3+4 \f "%pr0"` and `\AcExpr 2*(4+5) \f "%pr2"`. Call `fields::resolve` for host index `(i * 7919) % n` and keep the strings in a preallocated vector. Each string must contain its host index followed by ` count 7 area 18.00`.
