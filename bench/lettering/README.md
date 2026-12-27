# Stroke text on Linux

One label reads `P-0150 Ø25.4 ±0.2 mm`. At cap height 72, unit width factor and zero rotation, it has 706 visible segments and advances 934 font units. These measurements isolate horizontal lettering. They exclude file parsing, layout, rasterization and the cost of loading the font.

| Labels | Segments | Rust ms | Blood ms | Rust time / Blood time |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 | 706,000 | 13.99 | 1.64 | 8.54× |
| 10,000 | 7,060,000 | 137.63 | 16.11 | 8.54× |
| 100,000 | 70,600,000 | 1,380.84 | 162.49 | 8.50× |

Each median covers eight fresh release processes pinned to one core on a four-vCPU AMD EPYC Linux VM. Execution order alternated. [All paired samples](linux.csv) include the segment count, total advance and a checksum of the last label. Every pair agreed. The checksum sums `(i + 1) * (x0 + 3*y0 + 5*x1 + 7*y1)` over zero-based segments.

Both paths clear and reuse a buffer with capacity for 1,024 segments for each label. Both compute bounds and store four float coordinate arrays and one color array. The Rust harness calls acadrust 0.6.9's unmodified `ShxFont::strokes(code, false)` on the compiled font for each character. It emits the pen-down segments at the current cursor and advances by the returned end position. Blood 0.0.24 uses precomputed integer paths and glyph bounds for this built-in font. Work still grows with the number of segments written. The result applies to the built-in font, which needs no external font file.

Run from the repository root.

```sh
blood pkg fetch
blood build bench/lettering --release -o /tmp/lettering
for labels in 1000 10000 100000
do
    taskset -c 2 /tmp/lettering "$labels"
done
```

Each line contains the label count, elapsed nanoseconds, segment count, total advance and checksum.
