<img alt="The headless AutoCAD agents love. A Space Shuttle main engine, half drawn in lines and half real." src=".github/assets/banner.png">

## Why do you need a window to open a drawing?

**[Cadaver 0.0.2 Research Preview](https://github.com/Archee-Studio/cadaver/releases/tag/v0.0.2)** is out. Expect bugs. Work on copies and check the result in a second reader before relying on it (463/475 ported files verified against acadrust, `edit`, `recover`, and glibc 2.35 Linux builds).

Build it with Blood 0.0.24 from the repository root:

```sh
blood pkg fetch
blood build app --release -o cadaver
./cadaver parity ../drawing.dwg
./cadaver audit ../drawing.dwg
./cadaver render-png ../drawing.dwg preview.png
./cadaver convert ../drawing.dwg drawing.dxf dxf
./cadaver edit ../drawing.dwg moved.dwg move 10 0 --kind LINE
```

The last line moves every line 10 units in X and writes a new drawing. It needs an R2004, R2010, R2013 or R2018 DWG; for any other drawing, name the output `.dxf`.

[Known limits](docs/release.md) · [Drawing formats](docs/files.md) · [Edit from the command line](docs/files.md#editing-from-the-command-line) · [Blood SDK](docs/sdk.md) · [Rust SDK](docs/rust-sdk.md) · [Rust → Blood benchmarks](bench/README.md)

## Somebody has to open it.

For more than a thousand years, doctors learned the human body from Galen, who had mostly cut up animals. Then Vesalius opened cadavers himself, looked, and drew what was there. His book came out in 1543, and medicine stopped guessing.

Now think about the drawing of the bridge you crossed today. It says how thick the steel is, where the bolts go, and what was changed the week before it opened. Someone will need it in fifty years, when the bridge is tired and everyone who built it is gone. There's a good chance it's a DWG file. To read it properly you need the right program, the right version and a licence, and someone sitting in front of the window.

That's a strange way to keep the plans of the world we live in. Water mains, hospitals, turbines and ships are all in there. A town should be able to read its own pipes.

So Cadaver has no window. It opens the drawing, reads it, changes what you ask, and writes a separate drawing when you give it a new path. A person can use it, and so can an agent working through forty years of drawings overnight, looking for the one valve that keeps failing.

Medicine moved when people were allowed to look inside. Drawings deserve the same.

<sub>Photo: [NASA](https://images.nasa.gov/details/KSC-2010-3891). AutoCAD and DWG are trademarks of Autodesk, which has no part in Cadaver.</sub>
