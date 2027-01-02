# cadaver

The headless AutoCAD agents love, written in Blood. It opens a DWG or DXF drawing, reads it, changes it, plots it and saves it, with no window.

We build the agents that build the machines that build the world, so that more people get to build and more places get the pump. Its part: the drawings of the world we live in stay readable, by any person and any agent, for as long as the bridge stands.

Change the documentation in the same pull request when a decision changes.

## Where things are

| Path | Holds |
| --- | --- |
| `app` | `cadaver`, the CPU entry and shared commands in `app/command` |
| `pkg/bits` | bits, checksums and compression |
| `pkg/model` | the drawing in memory |
| `pkg/dwg`, `pkg/dxf` | the two file formats, read and written |
| `pkg/civil` | the roads, terrain, parcels and pipes stored inside a DWG |
| `pkg/arch` | the walls, doors and windows stored inside a DWG |
| `pkg/solid` | the solids stored inside a drawing |
| `pkg/edit` | every change a person can make to a drawing |
| `pkg/plot` | the drawing as it prints |
| `pkg/gpu` | the drawing on the graphics card, optional |
| `pkg/sdk` | the high-level capability-free Blood SDK facade (`caps: []`) |
| `pkg/ffi` | the C-ABI staticlib export layer (`--emit staticlib --rt-prefix cadaver_rt`), pure Blood |
| `sdk/rust` | thin safe Rust wrapper crates (`cadaver-sys`, `cadaver-rs`) linking `libcadaver.a` in-process |
| `sdk/python` | native Python 3.14 extension (`PyO3` + `maturin`) wrapping `cadaver-rs` with GIL release |
| `pkg/aec` | Civil 3D and AEC static catalog tables shared by `dwg` and `civil` |
| `plugin` | the plugin for six coding agents. `skills/cadaver/SKILL.md` is its only instruction text, and the two catalogs in `.claude-plugin` and `.agents/plugins` point to it |
| `web` | [cadaver.archee.studio](https://cadaver.archee.studio), the page that opens a drawing in the browser. [docs/web.md](docs/web.md) says how it works |
| `bench` | Linux reader measurements, raw samples and reproduction steps |
| `examples/headless-pipeline` | 100k-entity headless open, query, binary delta patch, diff, and plot showcase |
| `examples/entity-atlas` | full CAD entity gallery matching acadrust's entity atlas |
| `examples/gpu-plot` | the Metal CLI entry and offscreen PNG example for macOS |
| `examples/wgpu-plot` | the wgpu CLI entry and example, the only package that links wgpu-native |
| `docs` | how each part works |

## Read before you change

| Changing | Read |
| --- | --- |
| how a file is read or written | [docs/io/files.md](docs/io/files.md) |
| how a drawing plots | [docs/io/plot.md](docs/io/plot.md) |
| what a record keeps | [docs/model/entities.md](docs/model/entities.md), [docs/model/solids.md](docs/model/solids.md) |
| a record | [docs/model/records.md](docs/model/records.md) |
| Civil 3D, Architecture or subassemblies | [docs/aec/civil.md](docs/aec/civil.md), [docs/aec/architecture.md](docs/aec/architecture.md), [docs/aec/subassembly.md](docs/aec/subassembly.md) |
| anything ported from acadrust | [docs/port.md](docs/port.md), and run `just progress` |
| a version or a release | [docs/release.md](docs/release.md) |

## Around it

| Repository | How it connects |
| --- | --- |
| arc | describes machines in text and calls the Cadaver CLI |
| [archee-studio](https://github.com/Archee-Studio/archee-studio) | the app, which will open drawings with it |
| [homebrew-tap](https://github.com/Archee-Studio/homebrew-tap) | installs the CLI |
| [linesman](https://github.com/Archee-Studio/linesman) | tests whether agents can draw proper mechanical work |

## Rules

- All CAD core packages (`app`, `pkg/*`, `bench/*`, `examples/*`) are 100% pure Blood — zero C files, zero Rust in `pkg/`. Only `pkg/gpu` (system graphics library), `examples/wgpu-plot` (links wgpu-native) and `pkg/ffi` (C-ABI staticlib export surface) declare `ffi`, and `app` does not depend on any of them. `sdk/rust` and `sdk/python` hold optional thin host bindings over `pkg/ffi`.
- Only `app` can touch files in production. The benchmark reads its input before timing. Every package in `pkg` works on bytes it is given, so a bad drawing can do nothing else.
- A drawing is untrusted. It can be wrong, huge or hostile, and it must never crash Cadaver.
- What Cadaver does not understand, it keeps and writes back unchanged.
- Tests sit beside the code they test, in `name_tests.blood`.
- No comments in code. The reason for something goes in `docs`.
- A `.gitkeep` leaves with the first real file in its folder.
- Commits and pull request titles read `type(scope): what changed`, for example `fix(dwg): keep the handle of a deleted layer`.
- Commits, pull requests and issues credit people only.

## Progress

`just progress` is the only source for how far the port is. A pull request that changes a file's state changes its row in `docs/port.tsv`. Do not prove a `done` row again.

## Check

`just check` needs [just](https://just.systems) and [Bun](https://bun.sh). Install Blood 0.0.30 and run `blood pkg fetch` first. The check covers layout, links, source comments, compilation, lint and release tests. Linux and Windows CI run the suite. Windows also tests an unpacked CLI archive. GitHub runs it after the merge, and before that only for a pull request from a fork, once one of us starts it.
