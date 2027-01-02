<img alt="The headless AutoCAD agents love. A Space Shuttle main engine, half drawn in lines and half real." src=".github/assets/banner.png">

[![Awesome Blood](https://img.shields.io/badge/Awesome-Blood-7a1f2b)](https://ngmisl.github.io/awesome-blood/)
[![Mentioned in Awesome Blood](https://awesome.re/mentioned-badge.svg)](https://github.com/devswha/awesome-blood)
[![Blood check](https://raw.githubusercontent.com/conorbronsdon/awesome-blood/main/badges/Archee-Studio/cadaver.svg)](https://exploreblood.com/projects/Archee-Studio/cadaver/)
[![Written in Blood](https://awesome-blood.com/badges/written-in-blood.svg)](https://awesome-blood.com/written-in-blood/Archee-Studio/cadaver/)
[![Listed on Built with Blood](https://builtwithblood.com/badge/Archee-Studio/cadaver)](https://builtwithblood.com/p/Archee-Studio/cadaver)

## Why do you need a window to open a drawing?

```sh
brew install archee-studio/tap/cadaver
cadaver parity drawing.dwg
cadaver render-png drawing.dwg preview.png
cadaver edit drawing.dwg moved.dwg move 10 0 --kind LINE
```

**[Cadaver 0.0.4 Research Preview](https://github.com/Archee-Studio/cadaver/releases/tag/v0.0.4)** is out for macOS and Linux. Expect bugs — work on copies and check outputs in a second reader. Or build from source with Blood 0.0.30 and just (`blood pkg fetch && just build`). See [GPU rendering](docs/plot.md#on-the-graphics-card) for Metal, wgpu and CPU fallback.

[Known limits](docs/release.md) · [Drawing formats](docs/files.md) · [Editing](docs/files.md#editing-from-the-command-line) · [Blood SDK](docs/sdk.md) · [Rust SDK](docs/rust-sdk.md) · [Python SDK](docs/python-sdk.md) · [Benchmarks](bench/README.md)

## Somebody has to open it.

For more than a thousand years, doctors learned the human body from Galen, who had mostly cut up animals. Then Vesalius opened cadavers himself, looked, and drew what was there. His book came out in 1543, and medicine stopped guessing.

Now think about the drawing of the bridge you crossed today. It says how thick the steel is, where the bolts go, and what was changed the week before it opened. Someone will need it in fifty years, when the bridge is tired and everyone who built it is gone. There's a good chance it's a DWG file. To read it properly you need the right program, the right version and a licence, and someone sitting in front of the window.

That's a strange way to keep the plans of the world we live in. Water mains, hospitals, turbines and ships are all in there. A town should be able to read its own pipes.

So Cadaver has no window. It opens the drawing, reads it, changes what you ask, and writes a separate drawing when you give it a new path. A person can use it, and so can an agent working through forty years of drawings overnight, looking for the one valve that keeps failing.

Medicine moved when people were allowed to look inside. Drawings deserve the same.

<sub>Photo: [NASA](https://images.nasa.gov/details/KSC-2010-3891). AutoCAD and DWG are trademarks of Autodesk, which has no part in Cadaver.</sub>
