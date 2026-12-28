# Research Preview

Cadaver reads and writes DWG and DXF in Blood. This preview is for experiments with drawing inspection, conversion, editing and plotting. Bugs are expected. Keep the original drawing, use a different output path and inspect any output in a second reader.

## Known limits

These describe 0.0.2 (463 done, 12 partial, 13 skipped in [port.tsv](port.tsv)). The 0.0.1 download is older; its release notes list what was checked then.

Only early output files were ever audited, in AutoCAD 2027 before the 0.0.1 release. AutoCAD rejected modern text DXF then; it was repaired later, and nothing written since has been opened in AutoCAD.

**Saving**

- `convert` writes DWG as R2018, R2007, R2004, R2000 or R12, not as R2010, R2013, R13 or R14. R10 and R11 are read only. `edit` can also change an R2010 or R2013 DWG in place.
- `not_written` in the JSON of `convert` counts, by type, what the output has no place for. It is also printed as a warning. The output is still written and the exit code is 0.
- `converted` counts what was written as another kind, such as `MTEXT to TEXT`.
- DWG output can leave out table styles, visual styles, multileader styles, section and detail view styles, and some extended data, records and fields of the source. They are counted.
- R2000 to R2007 DWG output also leaves out tables, solids, OLE objects, lights, underlays, point clouds, proxies and other records that only the R2018 writer encodes.
- R12 has no true colour, lineweight, transparency or linetype scale and only one paper layout. Newer entities become simpler ones or are lost. [Drawing formats](files.md#saving-and-converting) lists each. R12 `SHAPE`, `VX` table records, active `VPORT` and legacy header variables are encoded and decoded.
- ASCII DXF to DXF keeps extended data, extension dictionaries, `TABLECONTENT` extra vendor tags and named layer states (`ACAD_LAYERSTATES` / `$$CLAYER`; see [layer states](layer-states.md)). DWG to DXF carries visual, table, multiline, multileader and detail-view styles, while dynamic, associative, context, `SORTENTSTABLE` and `MATERIAL` extension `XRECORD` records can still be dropped.

**Reading and editing**

- A cut-off DXF can open with what could be read and no warning. A damaged DWG can be refused. [`recover`](files.md#damaged-drawings) reports what it lost, and is newer than the 0.0.1 download.
- `audit` on an opened DWG loads reachable attached objects (`read_attached(true)`), matching `acadrust` clean status on 31/37 public drawings; unreferenced records remain outside the reachable walk.
- An entity type Cadaver does not read survives DXF to DXF. DWG and R12 output from that DXF leave it out and count it. Proxy and custom entities from a DWG can be left out too.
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
- `pkg/gpu` wires the `wgpu-native` v29 backend in pure Blood (`dlopen`/`@indirect`), but Linux/Windows hardware pixel tests against a live `libwgpu_native` library have not yet been executed.

See [drawing formats](files.md), [plotting](plot.md), [layer states](layer-states.md), [dynamic blocks](dynamic-blocks.md), [Civil objects](civil.md), [Architecture](architecture.md) and [port progress](port.md). The port is in progress.

## Packaging

`VERSION` supplies the version number. Research preview tags are prereleases.

1. Run `just version 0.0.2` with the intended version. Include `VERSION` and `pkg/model/release.blood` in the pull request. The latter supplies the product version embedded in DWG files. `just check` verifies they agree.
2. After it merges, tag that commit `v` and the version, for example `v0.0.2`.
3. The release workflow checks the tag against `VERSION`, builds on `ubuntu-22.04` (glibc 2.35) with Clang 18 and lld 18, and drafts the release.
4. Review the draft, test the downloaded archive and publish it as a GitHub prerelease titled `Cadaver <version> Research Preview`.

The 0.0.1 Linux archive was built on `ubuntu-latest` and required a newer glibc than Ubuntu 22.04, Ubuntu 24.04 or Debian 13 ship. Building on `ubuntu-22.04` keeps the archive at glibc 2.35 or older, and `.github/package-linux.sh` enforces that ceiling.

The draft includes the Linux x86-64 CLI archive and a SHA-256 file. The archive contains the executable, version, licence and third-party notices. The smoke test unpacks a clean copy, checks the version and glibc ceiling, converts a one-line DXF into an R2018 DWG and reopens it. Check the version, glibc ceiling and both attachments before publishing.

To reproduce the package from a checkout on Linux with Blood installed, run the following commands from the repository root.

```sh
blood pkg fetch
out=$(mktemp -d)
bash .github/package-linux.sh "$out"
(cd "$out" && sha256sum -c *.sha256)
```
