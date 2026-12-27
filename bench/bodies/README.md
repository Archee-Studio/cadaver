# Split interleaved 3D bodies on Linux

Each axis-aligned box has 85 records. The input stores all body roots together, then the second record of each box, and so on. The boxes sit four units apart so that copying a neighbor's geometry changes the output. The timer starts with a parsed SAB model in memory and stops when the individual models are ready.

| Bodies | Input records | Rust µs | Blood µs | Speedup |
| ---: | ---: | ---: | ---: | ---: |
| 2 | 170 | 40.88 | 20.78 | 1.97× |
| 8 | 680 | 135.19 | 55.86 | 2.42× |
| 32 | 2,720 | 631.91 | 196.44 | 3.22× |
| 128 | 10,880 | 4,801.55 | 875.32 | 5.49× |
| 512 | 43,520 | 52,588.56 | 9,578.63 | 5.49× |
| 1,024 | 87,040 | 184,758.07 | 26,886.92 | 6.87× |

[All 96 timings](linux.csv) are in nanoseconds. Each row above shows the median of eight fresh processes per implementation on the [same Linux VM and toolchains](../README.md). The run order alternated. After timing, each process serialized the individual models to SAB in body order. All 48 pairs of concatenated outputs matched byte for byte. The largest output was 5,395,456 bytes.

## Reproduce

From the repository root run the following commands.

```sh
blood pkg fetch
blood build bench/bodies --release -o /tmp/bodies
/tmp/bodies 1024 input.sab blood.sab
```

The program reports body count, input record count, output byte count and elapsed nanoseconds. For the Rust comparison, load `input.sab` with `SabReader::read`, time `SatDocument::split_bodies` and concatenate `SabWriter::write` on the returned documents. Compare the result with `blood.sab`. The two output paths are optional.

## Why the gap grows

The reference splitter scans the input for each body to recover record order. Cadaver visits each reachable record once per owning body. A list on each source record stores which bodies reached it. Scanning those lists in source order fills a contiguous slice for each body. This uses the same change of indexing as a [sparse graph transpose](https://arxiv.org/abs/2012.06012). One temporary array translates references into local record numbers.

With dense IDs, time is linear in input records plus the total size of the models produced. Sparse IDs add hash lookups with expected constant cost. Shared records count once for every body that needs them. Temporary space grows with input records and body memberships. These measurements cover independent boxes. A model that shares most of its geometry across bodies can require far more copying.
