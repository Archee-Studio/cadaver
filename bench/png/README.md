# PNG scanline filters on Linux

The same deterministic byte stream supplies the filtered samples for five 1,024 × 512 RGBA images. Only the filter bytes change before compression. Decoded pictures differ across filters. Each Rust and Blood pair reads the same PNG and produces exactly the same two MiB of RGBA pixels.

| Filter | Rust µs | Blood µs | Rust time / Blood time |
| --- | ---: | ---: | ---: |
| 0 · None | 595.29 | 624.19 | 0.95× |
| 1 · Sub | 804.06 | 932.76 | 0.86× |
| 2 · Up | 676.06 | 685.16 | 0.99× |
| 3 · Average | 1,575.58 | 1,863.63 | 0.85× |
| 4 · Paeth | 2,969.40 | 2,748.80 | 1.08× |

Each row shows the median of eight fresh processes per implementation on the [Linux benchmark VM](../README.md). The first filter rotated each trial and the process order alternated. [All 80 timings](linux.csv) include decoding, checksums and pixel allocation. They exclude file access and output comparison. All 40 pairs matched. Rust had the lower median on four filters. Blood had the lower median on Paeth. These incompressible inputs stress row reconstruction. Drawings with small, compressible icons can behave differently.

## Reproduce

From the repository root build the driver. A single digit selects the filter for generating a fixture. A filename selects decoding and reports elapsed nanoseconds.

```sh
blood pkg fetch
blood build bench/png --release -o /tmp/png
for filter in 0 1 2 3 4
do
    /tmp/png "$filter" "/tmp/f$filter.png"
    /tmp/png "/tmp/f$filter.png" "/tmp/f$filter.rgba"
done
```

The Rust driver used [acadrust bitmap decoding](https://github.com/hakanaktt/acadrust/blob/198c1e27/src/render/bitmap.rs) with the image crate 0.25.10, default features disabled, and the jpeg, png, gif, tiff and bmp features enabled. Build with Cargo in release mode. Read the PNG first, time `bitmap::decode` with `std::time::Instant`, then compare the returned pixels with the corresponding RGBA file.
