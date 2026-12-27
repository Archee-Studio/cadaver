<img alt="The headless AutoCAD agents love. A Space Shuttle main engine, half drawn in lines and half real." src=".github/assets/banner.png">

## Why do you need a window to open a drawing?

**[Vellum 0.0.1 Research Preview](https://github.com/Archee-Studio/vellum/releases/tag/v0.0.1)** is available for Linux x86-64. Expect bugs. Work on copies and check the result in a second reader before relying on it.

Download both files from the release into one directory.

```sh
sha256sum -c vellum-0.0.1-linux-x86_64.tar.gz.sha256
tar -xzf vellum-0.0.1-linux-x86_64.tar.gz
cd vellum-0.0.1-linux-x86_64
./vellum --version
./vellum parity ../drawing.dwg
./vellum audit ../drawing.dwg
./vellum render-png ../drawing.dwg preview.png
./vellum convert ../drawing.dwg drawing.dxf dxf
```

`edit` came after 0.0.1 and needs a build from source. With Blood 0.0.24, from the repository root:

```sh
blood pkg fetch
blood build app --release -o vellum
./vellum --help
./vellum edit ../drawing.dwg moved.dwg move 10 0 --kind LINE
```

This moves every line 10 units in X and writes a new drawing. It needs an R2004, R2010, R2013 or R2018 DWG; for any other drawing, name the output `.dxf`.

[Known limits](docs/release.md) · [Drawing formats](docs/files.md) · [Edit from the command line](docs/files.md#editing-from-the-command-line) · [Rust → Blood benchmarks](bench/README.md)

## Vellum lasts.

Vellum is calfskin, scraped thin enough to write on. The Book of Kells was written on it more than a thousand years ago. You can still open it, and you can still read it.

Now think about the drawing of the bridge you crossed today. It says how thick the steel is, where the bolts go, and what was changed the week before it opened. Someone will need it in fifty years, when the bridge is tired and everyone who built it is gone. There's a good chance it's a DWG file. To read it properly you need the right program, the right version and a licence, and someone sitting in front of the window.

That's a strange way to keep the plans of the world we live in. Water mains, hospitals, turbines and ships are all in there. A town should be able to read its own pipes.

So Vellum has no window. It opens the drawing, reads it, changes what you ask, and writes a separate drawing when you give it a new path. A person can use it, and so can an agent working through forty years of drawings overnight, looking for the one valve that keeps failing.

Skin and ink lasted a thousand years because nobody needed permission to read them. Drawings deserve the same.

<sub>Photo: [NASA](https://images.nasa.gov/details/KSC-2010-3891). AutoCAD and DWG are trademarks of Autodesk, which has no part in Vellum.</sub>
