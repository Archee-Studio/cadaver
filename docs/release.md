# Research preview

[Download 0.0.4](https://github.com/Archee-Studio/cadaver/releases/tag/v0.0.4) for Apple silicon or Linux x86-64 and arm64. The limits below describe this checkout. Build this branch for the changes below.

## Known limits

Keep the original. Use another reader to check the copy. The last AutoCAD audit covered early outputs before 0.0.1. AutoCAD rejected modern text DXF then. The writer changed afterwards and needs another check.

**Saving**

- `convert` writes R12, R13, R14 and every DWG format from R2000 through R2018. R13 and R14 can lose layout data, XDATA, XRecords, proxies and newer styles. R10 and R11 are read only. `edit` changes R2004, R2010, R2013 and R2018 DWGs in place.
- `not_written` in the JSON of `convert` counts, by type, what the output has no place for. It is also printed as a warning. The output is still written and the exit code is 0.
- `converted` counts what was written as another kind, such as `MTEXT to TEXT`.
- DWG output can leave out table styles, visual styles, multileader styles, section and detail view styles, and some extended data, records and fields of the source. They are counted.
- R2000 to R2007 DWG can keep OLE objects and supported solids. Tables, lights, underlays and point clouds can be lost. See [conversion rules](files.md#saving-and-converting).
- R12 has no true colour, lineweight, transparency or linetype scale and only one paper layout. Newer entities become simpler ones or are lost. [Drawing formats](files.md#saving-and-converting) lists each. R12 `SHAPE`, `VX` table records, active `VPORT` and legacy header variables are encoded and decoded.
- ASCII DXF to DXF keeps extended data, extension dictionaries, `TABLECONTENT` extra vendor tags and named layer states (`ACAD_LAYERSTATES` / `$$CLAYER`; see [layer states](layer-states.md)). DWG to DXF carries visual, table, multiline, multileader and detail-view styles, while dynamic, associative, context, `SORTENTSTABLE` and `MATERIAL` extension `XRECORD` records can still be dropped.

**Reading and editing**

- A cut-off DXF can open with what could be read and no warning. A damaged DWG can be refused. [`recover`](files.md#damaged-drawings) reports what it lost.
- `audit` on an opened DWG loads reachable attached objects (`read_attached(true)`), matching `acadrust` clean status on 31/37 public drawings; unreferenced records remain outside the reachable walk.
- An entity type Cadaver does not read survives DXF to DXF. DWG and R12 output from that DXF leave it out and count it. A custom entity from a DWG, such as an AutoCAD Mechanical callout, is written to DXF as a proxy with its stored picture and data. It has not been opened in AutoCAD yet.
- Constraints are stored data to Cadaver. It does not solve them or run dynamic block actions, so an edit does not move what a constraint ties to it. A DWG conversion can leave constraint groups and dynamic block data out, and counts them.
- Extended block explode (`Explosion.insert_extended`) and dimension, hatch, leader, mesh, helix and table explosions work in DXF output. In-place DWG `explode` supports inserts, lightweight polylines, solids and 3D faces on R2004, R2010, R2013 and R2018.
- Password protected R2004, R2010, R2013 and R2018 DWGs can be opened with `--password-file` (tested only with files Cadaver encrypted itself). Password protected R2007 drawings cannot be opened, and nothing is saved with a password.
- Civil 3D and Architecture support varies by object and version. Connected grading edits, changes to existing sites, some style trees and rare fixtures remain partial (`just progress partial`).
- An audit checks the records Cadaver understands. It cannot show that every record survived a conversion.

**Plots**

- Lines are hidden behind solids, meshes and 3D faces in Hidden and shaded sheet viewports. Views of model space hide nothing.
- Referenced raster images are drawn only from folders you name with `--image-dir`, beneath lines and fills.
- Wipeouts mask lines, fills, referenced images and paper-space viewports drawn before them in PNG, SVG and PDF, but do not mask in a plot with `--xref`.
- Without `--font-dir`, text is drawn in the built-in stroke font. With `--font-dir`, TrueType and OpenType fonts including CFF2 variable fonts (at default variation coordinates) are supported. Arrowhead blocks of approximated dimensions and annotation-scale leaders, complex annotation, clipped references and modeler surfaces can differ from the program that made the drawing.
- The wgpu layer of `pkg/gpu` is tested with wgpu-native v29.0.1.1 on macOS and on x86_64 Linux with a software Vulkan driver and on an AMD Radeon 780M. It has not run on Windows or on other Linux graphics cards.

See [drawing formats](files.md), [plotting](plot.md), [layer states](layer-states.md), [dynamic blocks](dynamic-blocks.md), [Civil objects](civil.md), [Architecture](architecture.md) and [port progress](port.md).

## Packaging

Run `just version X.Y.Z` and include all version changes. `just check` verifies the Blood packages and embedded DWG version. After merge, a matching `vX.Y.Z` tag starts the [draft workflow](../.github/workflows/release.yml).

The workflow packages the CLI and C library separately. macOS uses Metal with CPU fallback. Linux uses the CPU so the executable starts without graphics libraries. [wgpu](plot.md#on-the-graphics-card) is optional. The packaging check rejects glibc requirements above 2.35. The workflow tests the unpacked CLI in Debian, Ubuntu and Fedora containers. Windows CI builds a ZIP and tests the unpacked executable. Check the run before announcing Windows support.

The draft includes Python 3.14 wheels for the three Unix targets, a Wasm bundle, a Homebrew formula and a Scoop manifest. Check `checksums.txt` before publishing. The [packages workflow](../.github/workflows/packages.yml) is a separate manual step on a published tag. Configure trusted publishers for the `pypi` and `crates` environments first. Bootstrap new crates if required. Select one registry or both. Wheels come from the release. Rust packages include the Blood source staged by [crates.ts](../.github/crates.ts).

To test the host archives locally, run

```sh
blood pkg fetch
out=$(mktemp -d)
bash .github/package.sh "$out"
```

The script checks hashes, unpacks both archives, converts and edits a drawing, tests PNG output and runs Rust tests when Cargo is installed. Review the draft archives, checksums and Homebrew formula before publishing a prerelease.
