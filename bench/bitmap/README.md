# Decode OLE bitmap rows on Linux

Each 32-bit DIB contains 262,144 pixels. Changing the width keeps the output at 1 MiB and changes the number of alpha values in each row. Each result is the median of eight fresh processes on the [same Linux VM](../README.md). The timer covers decoding from memory into RGBA, including allocation.

| Width × height | Alpha byte | Rust µs | Blood µs | Speedup |
| ---: | ---: | ---: | ---: | ---: |
| 64 × 4,096 | 0 | 4,226.60 | 260.42 | 16.23× |
| 256 × 1,024 | 0 | 21,651.69 | 256.39 | 84.45× |
| 1,024 × 256 | 0 | 67,222.46 | 300.16 | 223.96× |
| 4,096 × 64 | 0 | 246,732.95 | 336.58 | 733.07× |
| 64 × 4,096 | 255 | 461.81 | 205.91 | 2.24× |
| 256 × 1,024 | 255 | 458.96 | 221.03 | 2.08× |
| 1,024 × 256 | 255 | 415.57 | 210.28 | 1.98× |
| 4,096 × 64 | 255 | 417.49 | 206.34 | 2.02× |

[All 128 timings](linux.csv) are in nanoseconds. The process order alternated. Every pair of input and output files matched byte for byte.

## Why the alpha byte matters

For uncompressed 32-bit DIBs, acadrust treats an entire row of zero alpha bytes as opaque. One nonzero alpha byte makes all the alpha values in that row significant. The reference checks this condition at every pixel. With all zeros it reads the whole row each time. With 255 at the first pixel it can stop immediately.

Blood checks once per row and uses a 16-byte shuffle to convert BGRA to RGBA, with scalar code for the tail. For height H and width W, the worst case falls from Θ(HW²) to Θ(HW). Writing all pixels already requires Ω(HW) work. The measurements cover DIB decoding alone. They exclude OLE extraction and plotting.

## Reproduce

From the repository root run the following commands. The arguments are width, alpha byte, input file to generate and output file to write.

```sh
blood pkg fetch
blood build bench/bitmap --release -o /tmp/bitmap
/tmp/bitmap 4096 0 /tmp/row.dib /tmp/row.rgba
/tmp/bitmap 4096 255 /tmp/solid.dib /tmp/solid.rgba
```

The program reports width, height and elapsed nanoseconds. The Rust run used rustc 1.100.1 with `--edition=2021 -O`, compiling the unchanged `RgbaImage` definition and `decode_dib` function from [acadrust at 198c1e27](https://github.com/hakanaktt/acadrust/blob/198c1e27/src/render/bitmap.rs) in a standalone driver. Read the generated DIB before timing. Time `decode_dib(&bytes, None).unwrap()` with `std::time::Instant`, then write the pixel vector and compare it with the Blood output.
