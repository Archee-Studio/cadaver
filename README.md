<img alt="The headless AutoCAD agents love. A Space Shuttle main engine, half drawn in lines and half real." src=".github/assets/banner.png">

[![Awesome Blood](https://img.shields.io/badge/Awesome-Blood-7a1f2b)](https://ngmisl.github.io/awesome-blood/)
[![Mentioned in Awesome Blood](https://awesome.re/mentioned-badge.svg)](https://github.com/devswha/awesome-blood)
[![Blood check](https://raw.githubusercontent.com/conorbronsdon/awesome-blood/main/badges/Archee-Studio/cadaver.svg)](https://exploreblood.com/projects/Archee-Studio/cadaver/)
[![Written in Blood](https://awesome-blood.com/badges/written-in-blood.svg)](https://awesome-blood.com/written-in-blood/Archee-Studio/cadaver/)
[![Listed on Built with Blood](https://builtwithblood.com/badge/Archee-Studio/cadaver)](https://builtwithblood.com/p/Archee-Studio/cadaver)

## Why do you need a window to open a drawing?

Cadaver reads, edits and plots DWG and DXF files from the command line. On macOS or Linux with Homebrew, put a copy of a drawing in the current folder and replace `drawing.dwg` with its name.

```sh
brew install archee-studio/tap/cadaver
cadaver parity drawing.dwg
cadaver render-png drawing.dwg preview.png
```

Check the drawing version and entity count in the JSON, then open `preview.png`. To move every LINE ten drawing units to the right, write a new file.

```sh
cadaver edit drawing.dwg moved.dxf move 10 0 --kind LINE
cadaver audit moved.dxf
```

Or [open a drawing in your browser](https://cadaver.archee.studio). It is not uploaded.

[Downloads](https://github.com/Archee-Studio/cadaver/releases) include the CLI and SDKs. See [installation](docs/release.md#install) for each platform. This is a research preview. Keep the original and check the copy in a second reader. A successful conversion can still list omissions under `not_written`.

To build this branch, install Blood 0.0.30 and just, then run `blood pkg fetch && just build` and use `./cadaver`. [GPU options](docs/io/plot.md#on-the-graphics-card) apply to the source build.

[Limits](docs/release.md) · [Read and write by version](docs/io/files.md) · [Editing](docs/io/files.md#editing-from-the-command-line) · [Layouts and viewports](docs/io/plot.md#layouts-and-viewports) · [Blood](docs/sdk/blood.md) · [Wasm and MCP](docs/sdk/blood.md#wasm) · [Rust and C](docs/sdk/rust.md) · [Python](docs/sdk/python.md) · [Benchmarks](docs/dev/benchmarks.md)

## For agents

Install [Cadaver](docs/release.md#install) first. The [skill](plugin/skills/cadaver/SKILL.md) shows your agent how to select handles, edit a copy, check the result and report losses.

| Agent | Install |
| --- | --- |
| Claude Code | `claude plugin install cadaver --marketplace Archee-Studio/cadaver` |
| Codex | `codex plugin marketplace add Archee-Studio/cadaver && codex plugin add cadaver@cadaver` |
| OpenCode | `opencode plugin add 'github:Archee-Studio/cadaver#main::path:plugin'` |
| Antigravity | `agy plugin install https://github.com/Archee-Studio/cadaver/tree/main/plugin` |
| Muse Code | `muse plugins marketplace add cadaver https://github.com/Archee-Studio/cadaver && muse plugins install cadaver@cadaver` |
| Grok Build | `grok plugin install Archee-Studio/cadaver#plugin --trust` |

## Somebody has to open it.

For more than a thousand years, doctors learned the human body from Galen, who had mostly cut up animals. Then Vesalius opened cadavers himself, looked, and drew what was there. His book came out in 1543, and medicine stopped guessing.

The drawing of the bridge you crossed today says how thick the steel is, where the bolts go, and what was changed the week before it opened. Someone will need it in fifty years, when the bridge is tired and everyone who built it is gone. There's a good chance it's a DWG file. What happens when the program that wrote it is gone?

That's a strange way to keep the plans of the world we live in. Water mains, hospitals, turbines and ships are all in there. A town should be able to read its own pipes.

An agent can search forty years of drawings overnight for the one valve that keeps failing. The town can keep the drawings and the program that reads them.

<sub>Photo: [NASA](https://images.nasa.gov/details/KSC-2010-3891). AutoCAD and DWG are trademarks of Autodesk, which has no part in Cadaver.</sub>
