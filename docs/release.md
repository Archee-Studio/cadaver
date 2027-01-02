# Research preview

## Install

Choose a [published preview](https://github.com/Archee-Studio/cadaver/releases). Check its archive against `checksums.txt`. Extract the CLI and run `cadaver --version` before opening a copy of your drawing.

| Platform | Install from the 0.0.5 release |
| --- | --- |
| Apple silicon, Linux x86-64 or arm64 | `brew install archee-studio/tap/cadaver` or unpack the CLI tarball |
| Debian or Ubuntu | `sudo apt install ./archee-cadaver_0.0.5_amd64.deb` (replace `amd64` with `arm64` on Arm) |
| Fedora | Import the key below, then run `sudo dnf install ./archee-cadaver-0.0.5-1.x86_64.rpm` (use `aarch64` on Arm) |
| Windows x64 | Unpack the ZIP or use `scoop bucket add archee https://github.com/Archee-Studio/scoop-bucket`, then `scoop install archee/cadaver` |
| Python 3.14 | Run `python -m pip install` with the matching wheel path |
| Browser or agent | Unpack the [Wasm bundle](sdk/blood.md#wasm) or run `npm install ./archee-studio-cadaver-0.0.5.tgz` |

Each Fedora build has its own signing key. Download the matching `.asc` and RPM from the same release. Verify both against the release checksums before importing the key.

```sh
key=archee-cadaver-0.0.5-$(uname -m).asc
sudo rpmkeys --import "$key"
rpmkeys --checksig archee-cadaver-0.0.5-1.$(uname -m).rpm
```

The Linux packages conflict with the WebDAV client named `cadaver`. Use the tarball in a separate folder if you need both. The WinGet manifest is for local installation.

## Agents

[Install Cadaver](#install) first. Run `cadaver parity --help` to check that your agent will find the CAD tool. The [skill](../plugin/skills/cadaver/SKILL.md) teaches it to select handles, edit a copy and report what changed.

| Agent | Install |
| --- | --- |
| Claude Code | `claude plugin install cadaver --marketplace Archee-Studio/cadaver` |
| Codex | `codex plugin marketplace add Archee-Studio/cadaver && codex plugin add cadaver@cadaver` |
| OpenCode | `opencode plugin add 'github:Archee-Studio/cadaver#main::path:plugin'` |
| Antigravity | `agy plugin install https://github.com/Archee-Studio/cadaver/tree/main/plugin` |
| Muse Code | `muse plugins marketplace add cadaver https://github.com/Archee-Studio/cadaver && muse plugins install cadaver@cadaver` |
| Grok Build | `grok plugin install Archee-Studio/cadaver#plugin --trust` |

Try asking your agent to count the circles in `plan.dwg` and save a preview as `preview.png`. For read-only access, use the [MCP server](sdk/blood.md#mcp).

## Known limits

Keep the original. Use another reader to check the copy. The last AutoCAD audit covered early outputs before 0.0.1. AutoCAD rejected modern text DXF then. The writer changed afterwards and needs another check.

**Saving**

- DWG conversion and editing cover [R10 through 2018](io/files.md). Older formats lose data. R13 and R14 can lose layouts, XDATA, XRecords, proxies and newer styles. An unsupported edit stops before writing.
- `not_written` in the JSON of `convert` counts, by type, what the output has no place for. It is also printed as a warning. The output is still written and the exit code is 0.
- `converted` counts what was written as another kind, such as `MTEXT to TEXT`.
- DWG output can leave out table styles, visual styles, multileader styles, section and detail view styles, and some extended data, records and fields of the source. They are counted.
- R2000 to R2007 DWG can keep OLE objects and supported solids. Tables, lights, underlays and point clouds can be lost. See [conversion rules](io/files.md#saving-and-converting).
- R12 has no true colour, lineweight, transparency or linetype scale and only one paper layout. Newer entities become simpler ones or are lost. [Drawing formats](io/files.md#saving-and-converting) lists each. R12 `SHAPE`, `VX` table records, active `VPORT` and legacy header variables are encoded and decoded.
- ASCII DXF to DXF keeps extended data, extension dictionaries, `TABLECONTENT` extra vendor tags and named layer states (`ACAD_LAYERSTATES` / `$$CLAYER`; see [layer states](model/layers.md)). DWG to DXF carries visual, table, multiline, multileader and detail-view styles, while dynamic, associative, context, `SORTENTSTABLE` and `MATERIAL` extension `XRECORD` records can still be dropped.

**Reading and editing**

- A cut-off DXF can open with what could be read and no warning. A damaged DWG can be refused. [`recover`](io/files.md#damaged-drawings) reports what it lost.
- `audit` on an opened DWG loads reachable attached objects (`read_attached(true)`), matching `acadrust` clean status on 31/37 public drawings; unreferenced records remain outside the reachable walk.
- An entity type Cadaver does not read survives DXF to DXF. DWG and R12 output from that DXF leave it out and count it. A custom entity from a DWG, such as an AutoCAD Mechanical callout, is written to DXF as a proxy with its stored picture and data. It has not been opened in AutoCAD yet.
- Edits do not evaluate stored constraints or dynamic block actions. The [endpoint solver](sdk/blood.md#constraints) takes explicit ties and returns proposed positions. A DWG conversion can leave constraint groups and dynamic block data out, and counts them.
- Extended block explode (`Explosion.insert_extended`) and dimension, hatch, leader, mesh, helix and table explosions work in DXF output. In-place DWG `explode` supports inserts, lightweight polylines, solids and 3D faces where the release can encode their parts.
- Password protected R2004, R2010, R2013 and R2018 DWGs can be opened with `--password-file` (tested only with files Cadaver encrypted itself). Password protected R2007 drawings cannot be opened, and nothing is saved with a password.
- Civil 3D and Architecture support varies by object and version. Connected grading edits, changes to existing sites, some style trees and rare fixtures remain partial (`just progress partial`).
- An audit checks the records Cadaver understands. It cannot show that every record survived a conversion.

**Plots**

- Lines are hidden behind solids, meshes and 3D faces in Hidden and shaded sheet viewports. Views of model space hide nothing.
- Referenced raster images are drawn only from folders you name with `--image-dir`, beneath lines and fills.
- Wipeouts mask lines, fills, referenced images and paper-space viewports drawn before them in PNG, SVG and PDF, but do not mask in a plot with `--xref`.
- Without `--font-dir`, text is drawn in the built-in stroke font. With `--font-dir`, TrueType and OpenType fonts including CFF2 variable fonts (at default variation coordinates) are supported. Arrowhead blocks of approximated dimensions and annotation-scale leaders, complex annotation, clipped references and modeler surfaces can differ from the program that made the drawing.
- The wgpu layer of `pkg/gpu` is tested with wgpu-native v29.0.1.1 on macOS and on x86_64 Linux with a software Vulkan driver and on an AMD Radeon 780M. It has not run on Windows or on other Linux graphics cards.

See [drawing formats](io/files.md), [plotting](io/plot.md), [layer states](model/layers.md), [dynamic blocks](model/blocks.md), [Civil objects](aec/civil.md), [Architecture](aec/architecture.md) and [port progress](port.md).

## Packaging

Run `just version X.Y.Z` and include all version changes. `just check` verifies the Blood packages and embedded DWG version. After merge, a matching `vX.Y.Z` tag starts the [draft workflow](../.github/workflows/release.yml).

The workflow packages the CLI and C library separately. macOS uses Metal with CPU fallback. Linux uses the CPU so the executable starts without graphics libraries. [wgpu](io/plot.md#on-the-graphics-card) is optional. The packaging check rejects glibc requirements above 2.35. The workflow tests the unpacked CLI in Debian, Ubuntu and Fedora containers. Windows CI builds a ZIP and tests the unpacked executable. Check the run before announcing Windows support.

Verify the draft against `checksums.txt` and check every platform job before publishing. Then run `update` in the Homebrew tap and Scoop bucket. The [packages workflow](../.github/workflows/packages.yml) is a separate manual step on a published tag. Configure trusted publishers for `pypi`, `crates` and `npm`. Bootstrap new names where required. Choose a registry or `all`. Wheels come from the release. Rust packages include the Blood source staged by [crates.ts](../.github/crates.ts).

To test the host archives locally, run

```sh
blood pkg fetch
out=$(mktemp -d)
bash .github/package.sh "$out"
```

The script checks hashes, unpacks both archives, converts and edits a drawing, tests PNG output and runs Rust tests when Cargo is installed. Review the draft archives, checksums and Homebrew formula before publishing a prerelease.
