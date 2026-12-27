# Copying nested blocks on Linux

A plan contains N references to the same valve. Each valve contributes one line. Another N unrelated lines live in model space. For 8,192 references, flattening the plan took 14.82 ms in acadrust and 2.39 ms in Cadaver.

| Inserts | Rust µs | Blood µs | Rust time / Blood time |
| ---: | ---: | ---: | ---: |
| 8 | 24.85 | 23.55 | 1.05× |
| 128 | 210.87 | 59.83 | 3.52× |
| 1,024 | 1,621.59 | 313.06 | 5.18× |
| 4,096 | 6,786.23 | 1,219.60 | 5.56× |
| 8,192 | 14,820.11 | 2,391.22 | 6.20× |

[All 80 samples](linux.csv) are from a four-vCPU AMD EPYC Linux VM. Each row in the table gives the median of eight fresh processes per implementation. The first implementation alternates by trial. Drawing setup, input and output, and checking the results are outside the timer.

Both timers start with an in-memory document and end with N transformed lines. Rust calls the document’s `explode_entity` on the plan insert, then on each resulting valve insert, collecting the lines in a vector. This allocates intermediate insert entities with fresh handles. Blood takes the plan name and identity transform, builds its owner index and copies leaves directly into a drawing. The operations differ in intermediate object creation and metadata handling. The comparison covers geometry. Every run checks the count, order and line endpoints. The fixture uses translation only, with no attached object dictionaries or external references.

```sh
blood pkg fetch
blood build bench/nested --release -o /tmp/nested
for count in 8 128 1024 4096 8192
do
    /tmp/nested "$count"
done
```

The executable prints the insert count and elapsed nanoseconds. It exits with an error if any check fails.
