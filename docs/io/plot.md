# Plotting

`render-png`, `convert` to SVG, PDF or PNG, and `Drawing.open_plot` decode extended records. CPU plots use flat projections. Sheet viewports can remove hidden lines. See [known limits](../dev/release.md#known-limits).

## PNG and PDF export

`Framebuffer.into_png(move fb)` reuses the pixel buffer. It moves rows from the bottom up to make room for a filter byte at the start of each row. Use `fb.encode_png()` when you still need the pixels. The two calls write identical PNGs.

PDF export measures the finished page commands, then makes room for the header in the same buffer. Image objects and the cross-reference table follow the page stream.

## What is drawn

A plot shows model space. When model space is empty it shows the first paper layout that holds something, and `cadaver render-png` names that layout in a note and as `layout` in its JSON. Paper content is never drawn over model space. Invisible entities, layers that are off, frozen or marked not to plot, and the constraint dimensions of dynamic blocks are left out.

A DIMENSION that references a populated block uses its stored lines, arrowheads and labels at the group 12 offset; others get approximate geometry. [DXF](dxf.md#tables) and [DWG tables](../model/objects.md#table-entities) use their saved row heights, column widths and merged borders. Unsupported hatch edges and large solid fills can appear as outlines. A SECTIONOBJECT draws its two plan traces independently.

A visible ATTRIB is drawn once at its stored position, even for an array. A standalone ATTDEF shows its tag; in a block the attached values replace the definitions. Text and attribute labels respect alignment, fit, mirror flags, width, oblique angle and extrusion; text justified to its middle or bottom stands on the baseline its insertion point saved. ARCALIGNEDTEXT follows its plane and spacing in built-in strokes. RTEXT is left out. Cadaver never opens a file named by a label or evaluates a DIESEL expression.

## Blocks and clipping

Plots expand nested INSERT and MINSERT references. Each array cell starts at the block base point, rotation applies to the row and column spacing, and scale to the block geometry. A member on layer `0` takes the insert's layer, and ByBlock colour, lineweight and linetype follow the insert. A linetype a member takes from the insert also cuts its wide band. Members are tessellated in local XY before placement, so the result is a top view without the depth of single vertices.

`Scene.skipped_inserts` counts missing targets, cycles, empty arrays and arrays over one million cells. A scene stops expanding after eight million work units (traversal steps, source ranges, segments and triangle indices) and counts that too. With `Scene.collect_sources`, `SourceRange.handle` names the outer reference and `member` the original geometry.

A SPATIAL_FILTER linked through ACAD_FILTER clips every cell to its boundary: two corners make a rectangle, more points a polygon, concave included. Nested references inherit it. Front and back clip distances are kept but do not cull by depth. An inverted XCLIP removes the region from strokes and filled triangles when its comparison points still match; a stale comparison leaves the stored polygon in force. Both DXF forms and R2018 DWG keep these filters, unrelated entries of the same record, and the path, flags, insertion point and unloaded state of an external block. An external block cannot own local entities.

## Layouts and viewports

```sh
cadaver render-png plan.dwg sheet.png --layout "Ground floor"
cadaver convert plan.dxf sheet.pdf pdf --viewport 0
```

`--layout` takes a layout name in any case on `render-png` and `convert` to SVG, PDF or PNG, and draws the sheet with all its viewports. `Model` draws model space, and an unknown name fails and lists the layouts in tab order. R12 drawings store no layouts.

`--viewport` takes a zero-based viewport index and selects its whole layout; it also works with SVG and PNG. The sheet clips each window and draws the paper geometry once. A missing clip boundary suppresses that window, and layouts without owner handles cannot be told apart. `plot.viewport.project` plots a single viewport.

Viewports are numbered per layout. The first in the layout list owns the paper boundary, the active viewport being the fallback. On R2004 and newer layouts with neither link, authored windows begin at 2, and IDs above 32767 stay unassigned. DXF group 68 keeps stacking order with group 90, and sheets skip zero and negative display states. Converting to DWG, a zero state without the always-enabled flag turns the viewport off.

Each orthographic window projects along its view direction and places the result by target, display center, view height and twist. Set `scene.collect_representations` before compiling your own model for a sheet, which keeps elevations; the sheet compiler does so itself. Clipped inserts, image stamps and flat symbol overlays still use the plan view. Solid faces and wires stay in world coordinates until the window: front faces are selected, edges that project to a point are dropped and coincident edges are drawn once per body. Outlines of untrimmed spheres and tori use the plan direction.

A layout uses each viewport's saved render mode. Wireframe modes draw solid edges, Flat and Gouraud fill front faces (with edges for modes 5 and 6), and Hidden uses background fills and edges. In a Hidden or shaded viewport, lines behind the faces of solids, meshes and 3D faces are cut away and faces are painted from far to near. A mixed sheet compiles one model and selects geometry per window. There is no per-pixel lighting. Saved visual style handles win over render modes when the display settings are available; the extended reader indexes them in `visual_styles` and DXF keeps the source VISUALSTYLE record. `plot.sheet.VisualPreset.from_name` knows the 14 standard styles and their spellings, `VisualConfig.from_preset` and `from_fields` resolve them, and export formats support different subsets. Model-space SVG, PNG and PDF use the active VPORT; set `scene.use_active_style` for the same with `Drawing.compile_into`.

## Wipeouts

In PNG, SVG and PDF, a wipeout hides earlier strokes, fills and images. Off or frozen layers hide nothing. Cadaver uses handle order unless a sort table sets the order, including inside blocks. A higher handle wins where strokes of the same kind overlap, even if the DXF lists them in reverse.

A frame follows the clip, including both outlines of an inverted clip. Cadaver uses the first valid mode in `FRAME`, `WIPEOUTFRAME`, then `ACAD_WIPEOUT_VARS`. Mode 1 plots the frame by default. Modes 0 (hidden) and 2 (screen only) omit it.

On paper, a wipeout can cover a viewport drawn before it. Plotting paper space last puts every viewport first.

A rectangular viewport's frame is plotted after its content unless the viewport is invisible or its layer does not plot. A clipped viewport shows its clip object instead.

## Referenced images

```sh
cadaver render-png site.dwg site.png --image-dir photos
```

`--image-dir` repeats on `render-png` and `convert` to SVG, PDF or PNG. Only the named folders are read, not their subfolders, and files match the image definition by name without regard to case or the folder stored in the drawing. An image that is absent or unreadable keeps its frame and is listed under `missing_images` in the JSON. GIF, PNG, TIFF, BMP and JPEG are read. Clip boundary, rotation, brightness, contrast, fade and the transparency flag apply. Images lie beneath all lines and fills. Without `--image-dir` neither image nor frame is drawn. In Blood set `Drawing.image_files` to name and byte pairs, with lower case file names.

## Annotation scales

Each layout viewport can select its own TEXT and MTEXT positions, rotations and sizes. A sheet hides labels without the viewport's scale unless the layout asks for all annotations. Labels marked to stay horizontal compensate for viewport twist and insert rotations. A clipped insert can keep its stored label geometry.

A LEADER draws the arrowhead block its dimension style names in DIMLDRBLK, and a MULTILEADER the block it or one of its lines names, sized and turned along the first segment. The default arrowhead is the closed filled triangle `edit explode` writes for a MULTILEADER; a MULTILEADER segment shorter than it has none. Annotation-scale pictures of leaders keep the default triangle.

A scaled LEADER uses its selected vertices and the style's paper arrow size, including a DIMASZ override, with the annotation scale in place of DIMSCALE; a first segment shorter than two arrows has no arrow. A scaled HATCH uses the selected pattern lines, and a tolerance the selected position and direction. A dimension uses the block saved for the scale, or keeps the stored picture or measured lines. A MULTILEADER can switch text, branches, landing points and block placement; source edits to the context update scale, base, height, arrow size and gap.

Set `scene.collect_sources` and `scene.collect_representations` before precompiling a layout; a plain model plot draws only the stored picture. `ext.annotations.resolve(viewport, entity)` shows the selection, and `doc.refresh_annotations()` rebuilds the index after you edit scale records.

## Linetypes

Lines, circles, arcs, ellipses, splines, helixes and 2D and 3D polylines are cut to their linetype, from DWG, text DXF or binary DXF. The pattern runs across polyline vertices, is scaled by `$LTSCALE`, and takes per-entity linetype and scale. With `PSLTSCALE` on, each viewport dashes model space so the pattern keeps its length on paper; one sheet compiles up to 16 viewport scales and further viewports use the model pattern.

A stored pattern wins over a built-in one of the same name. Layer patterns on LINE entities fit a whole number of repeats to the 3D length before projection. Text and shapes inside a linetype are placed along lines and curves, text in the built-in font; a numbered shape needs its shape file, from `--shx` or `--font-dir`. Marks are centered on their fitted element, then offset along and across the line; relative rotations follow the tangent and absolute ones stay in drawing coordinates.

A lightweight or 2D polyline with width is filled as a band, tapers and dashes included, unless FILLMODE is off. Its centerline is stroked too, so a band narrower than the pen stays visible. A linetype inherited from a block reference dashes the centerline and leaves the band solid.

`plot.dash.pattern_runs` clips a pattern to an interval at a phase. `plot.dash.fit_path` splits fitted runs at 3D vertices. Zero-length elements are dots, and fitting falls back to a continuous stroke above 50,000 repeats or 1,048,576 pattern steps.

The DWG readers resolve layer linetypes after the tables. R2000 to R2007 and R2018 output remap the pattern's text styles and definitions; the limit is 255 elements and 256 units of text including terminators, stored as bytes with Unicode escapes in R2000 and R2004 and as UTF-16 later. DXF elements keep lengths, flags, style handles, offsets, scale and rotation in degrees. R12 keeps lengths only.

## Color tables

In a DWG, Architecture walls, doors, windows, openings, stairs, railings, curtain walls and grids are drawn as symbols from their own data, and a multi-view block from the block it places. Other AEC and Civil 3D objects, and any that cannot be read, are drawn from their whole cached graphics, where acadrust keeps only the polylines.

Without a pen table, a wireframe plot of a drawing with `LWDISPLAY` on draws each line at its object lineweight: ByLayer takes the layer's, and the default is 0.25 mm. With `LWDISPLAY` off, lines are hairlines.

`cadaver convert plan.dwg sheet.pdf pdf --ctb office.ctb` plots a white sheet; combine with `--viewport` for a layout. The pens work with DXF input and SVG and PNG output too. Indexed colors follow the table's color overrides, grayscale, screening and scaled widths. True colors keep their RGB and object width. PDF uses points, screen formats 96 pixels per inch, zero width is a hairline and raster strokes have round caps. In Blood, `plot.viewport.StyleTable.from_stb` resolves named styles (`.stb`) case-insensitively with a `Normal` fallback from entity and layer plot style names, preserving color overrides, grayscale, screening, scaled widths, line end styles (`Butt`, `Square`, `Round`, `Diamond`) and line join styles (`Miter`, `Bevel`, `Round`, `Diamond`). Both `from_ctb` and `from_stb` emit `stroke-linecap`/`stroke-linejoin` in SVG and `J`/`j` operators in PDF when custom end or join styles are set; `Diamond` maps to `round` cap and `bevel` join in SVG and PDF. Fill overrides are not applied.

## Highlight by handle

```sh
cadaver convert network.dwg valves.svg svg --highlight C38A --highlight 0x91
```

Repeated nonzero hexadecimal handles color visible strokes and fills cyan in SVG, PDF and PNG, respecting clipping, frozen layers and pen widths. An outer INSERT includes its nested geometry and every array cell; other instances keep their colors. Missing handles do nothing, and the drawing and embedded pictures do not change. In Blood use `drawing.selection.set`, `contains` and `clear`, or `selection.highlight(mut scene, 0u64)` on a scene compiled with `collect_sources`.

## Text and fonts

A plot uses the built-in stroke font unless you name font folders with `--font-dir PATH`, repeatable, on `render-png` or `convert` to SVG, PDF or PNG. Only those folders are read, not their subfolders and never the system on its own. The usual ones are `/System/Library/Fonts`, `/System/Library/Fonts/Supplemental`, `/Library/Fonts` and `~/Library/Fonts` on macOS; `C:\Windows\Fonts` and the `Fonts` folder of an installed CAD program on Windows; the folders under `/usr/share/fonts/truetype` and `~/.local/share/fonts` on Linux.

Names from the style's font file, typeface and the `\f` and `\F` MTEXT codes match without regard to case; `Arial` matches `arial.ttf`, `Arial Bold.ttf`, `arialbd.ttf` and italics. A name ending in `.shx` matches that file or its `.shp` source. An unmatched name is drawn in the built-in font and listed once under `missing_fonts` in the JSON. TrueType `.ttf` files and compiled or source shape fonts are read; the first face of a font collection and OpenType with PostScript outlines are read too. TrueType is filled and sized so a capital H is as tall as the text height, very small text also gets its outline, and a big font supplies characters the primary shape font lacks. In Blood, fill `Drawing.fonts` with `plot.fonts.File` values. Text in attached external drawings and multiline attributes still use the built-in font, and `edit` does not read fonts.

A STYLE record carries the primary and big font names, generation flags, fixed and last-used height, width factor and oblique angle (degrees in memory). R2018 output remaps the style references of TEXT, MTEXT, ATTRIB, ATTDEF, MULTILEADER and DIMSTYLE and keeps unnamed shape files distinct. Reading a drawing loads no fonts.

MTEXT wraps with the advances of the font in use and honors width, tracking, oblique angle, inline color, stacked fractions and line spacing. An italic run without an angle slants 12 degrees. Lines follow the attachment side unless the paragraph sets alignment. Columns break at `\N` or at the column height. Font family and bold apply when a folder holds the face; with fonts, a paragraph without its own codes keeps the previous indents, margins and tabs, and tabs measure from the box edge. Left, centered, right and decimal tab stops use the following field's advances; past the last stop the next tab is a multiple of four text heights. `\px` measures indents, margins and tabs in text heights. `Paragraph.line_pitch` (default five thirds of the height times the spacing factor) and `Paragraph.baseline_offset` take drawing units; exact spacing moves the first baseline too, and paragraph spacing uses multiples of the entity height.

`plot.mtext.decode_line` returns TEXT or attribute content with underline and overline ranges in Unicode character indices. It reads `%%d`, `%%c`, `%%p`, literal percent signs, one to three digit codes and the `%%u` and `%%o` toggles; unknown codes stay visible. `plot.mtext.explode(document, row, limit)` turns one MTEXT into TEXT and LINE entities with the plot's layout, a TEXT per line and per format change, and LINEs for underlines, overlines, strike-throughs and fraction bars. It drops letter tracking, uses built-in font widths, returns `.None` for a bad row or too many entities, and writes font names as text style names, so add missing styles before saving.

The built-in font is Acadrust Stroke: cap height 72, descender 20, 202 glyphs over 277 paths, equal digit advances. `plot.shx.builtin_shx()` returns it compiled and `builtin_shp()` as source. See the [lettering benchmark](../../bench/lettering/README.md).

## Shape files

DWG identifies a SHAPE by number and STYLE handle, DXF by name. Supply the SHX file that pairs them when converting or plotting.

```sh
cadaver convert drawing.dwg drawing.dxf dxf --shx panel.shx
cadaver convert drawing.dxf drawing.dwg dwg-ac32 --shx panel.shx
cadaver convert drawing.dxf view.svg svg --shx panel.shx
```

`--shx` repeats and also takes UTF-8 shape source; `panel.shp` serves a style naming `panel.shx`. Files are matched to the STYLE by name and only named files are opened; if a DXF omits the STYLE, the first font holding the name wins. For svg, pdf and png, `--font-dir` also finds the shape files that STYLE records name. Without that file DXF output writes the number as the name, which reads back as the number. DWG output leaves out a shape whose name gives no number and counts it as not written, and a plot skips unresolved shapes. Files are limited to 8 MiB, numbers and record lengths to 16 bits. `plot.shx.load_font(bytes)` and `plot.shx.compile_shp(bytes)` (shapes 1.0, leading zero means hexadecimal, signed arc direction kept) load fonts, and `plot.render.bind_shapes(mut ext, style, font)` binds a parsed `plot.shx.Font` before plotting or saving. The low-level R2018 writer expects resolved numbers.

## External drawings

`cadaver convert host.dwg plan.svg svg --xref site.dwg --xref details.dxf` draws the supplied references. The library takes the same name and byte pairs in `Drawing.xref_files`. No path found inside a drawing is opened. Names compare without ASCII case or slash direction; an exact path wins over the first matching file name, and each file is read once. Inserts use the reference's insertion base, host layer overrides apply when `VISRETAIN` is set, the host's line type scale, fill, point and quick text settings govern the reference, nested overlays, cycles and unreadable attachments are skipped, and the limits are 16 levels and 256 attachments.

## Underlays

`cadaver convert drawing.dwg plan.svg svg --underlay survey.dwf --underlay sheet.pdf` plots ASCII DWF line records and PDF paths with placement, visibility, clipping, monochrome and fade; SVG, PDF and PNG only. In Blood call `Drawing.bind_underlay(path, bytes)` after `Drawing.open_plot`. An exact normalized path wins over a matching file name, unloaded definitions stay unloaded, and each file is decoded once with at most eight million line or clip edge operations.

The DWF reader takes finite `(Line x,y x,y)` records and skips other opcodes. DWFx packages and files without supported lines are errors. DWF sheet selection, contrast adjustment and DGN content are unsupported. A PDF page is chosen one-based in object number order (missing or nonnumeric names mean the first). It reads ordinary indirect page objects with raw or Flate streams, uses the local MediaBox origin, draws the page frame and handles graphics state transforms, lines, cubic curves in eight steps, rectangles and simple fan fills, within 64 MiB of streams and two million path points per file. Text, images, complex fill rules, inherited page boxes and object streams are unsupported.

## Embedded pictures

An OLE2FRAME or OLEFRAME is drawn as its frame plus what it holds: WMF and EMF rectangles, polylines and filled polygons (unknown records skipped, stopping at the first bad boundary or after 100,000), and GIF, PNG, TIFF, JPEG and BMP pictures up to 32 million pixels, or a headerless uncompressed 8, 24 or 32-bit bitmap up to eight million. SVG and PDF embed each image once; PNG samples it at output resolution. A row of zero alpha in an uncompressed 32-bit DIB is opaque. Clipping only hides pixels: the SVG and PDF still hold the whole image. Unsupported formats show the frame alone. The object never runs and links are not followed.

GIF uses the first image with either palette layout, transparency, interlacing and offsets. PNG covers grayscale, indexed, truecolor and alpha at all bit depths with Adam7 and transparency keys, checks CRCs, bounds decompression and takes only the default image of an animation. TIFF uses the first image: both byte orders, strips or tiles, interleaved or separate planes, unsigned grayscale, palette, RGB and CMYK samples and 32-bit float RGB, horizontal prediction, raw, PackBits, LZW, Deflate, Group 4 fax and JPEG. Group 3 fax and YCbCr samples are unsupported. BMP covers every header size, 1 to 32 bits, run-length encoding and channel masks.

JPEG covers baseline, extended and progressive Huffman files with 8 bits in grayscale, YCbCr, RGB, CMYK and YCCK, up to 32 million pixels. Pixels match libjpeg. Arithmetic, lossless and 12-bit files are unsupported, and EXIF orientation is not applied. `solid.ole.extract_presentation` returns the native image, DIB or metafile of a frame.

## Proxy graphics

The plotter draws cached proxy polylines, filled polygons, center-defined circles and arcs, UTF-8 and Unicode labels, indexed colors and nested transforms, following bulges and closing edges along the centerline. Other records stay in the drawing. See [proxy records](../model/entities.md#proxy-entities-and-objects).

## Fills and solids

`Drawing.open_plot` loads inline SAT and binary bodies. The top view follows face boundaries, removes repeated projected segments within a body and skips unreadable bodies; spheres and tori without trim loops get analytic rings. Curves use the drawing chord tolerance, at most 128 segments per ring. Set `scene.visual_style` before `Drawing.compile_into` to request fills; the shaded view uses front-facing mesh triangles and falls back to outlines when none project. These projections do not resolve occlusion between bodies, and tilted tori use approximate rings. See [solids](../model/solids.md#tessellation).

## On the graphics card

Both `render-png` and `convert ... png` accept `--renderer auto|cpu|gpu`. With `auto` (the default), a GPU build tries its graphics backend and falls back to the CPU if the device, allocation or draw fails. Use `cpu` for the original pixels. Use `gpu` to fail before writing output if the backend cannot draw. The JSON from `render-png` reports `metal`, `wgpu` or `cpu`. A software Vulkan adapter also reports `wgpu`.

```sh
blood pkg fetch
just build
./cadaver render-png plan.dwg plan.png 1600 1200
./cadaver convert plan.dxf plan.png png --renderer cpu
```

On macOS, `just build` uses Metal. Elsewhere it builds the CPU command. `just build cadaver cpu` and `blood build app --release -o cadaver` need no graphics library on any platform. All three entry points use the same commands in `app/command`. Only the GPU entry points depend on `pkg/gpu`.

For wgpu, download [wgpu-native v29.0.1.1](https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1) for your machine, check its SHA-256 against the release and extract its `lib` folder into `app/wgpu`. The shared library must be available when the process starts, even for CPU mode. Linux also needs a Vulkan driver for graphics. On macOS use `DYLD_LIBRARY_PATH` in place of `LD_LIBRARY_PATH`.

```sh
just build cadaver wgpu
LD_LIBRARY_PATH=app/wgpu/lib ./cadaver render-png plan.dwg plan.png 1600 1200 --renderer gpu
```

PNG exports through the CLI and `Drawing.raster` accept 1 to 65,535 pixels per side and at most 268,435,456 pixels total. GPU exports upload the drawing once and draw tiles up to 4,096 pixels per side. Large embedded pictures use tiles with a one-pixel filtering border. Direct device textures still have a 16,384-pixel side limit. The host holds the full image.

GPU plots use a depth buffer and four samples per pixel. XY coordinates become 32-bit after centering the view. Stroke coverage, antialiasing and blending can differ from the CPU. For one export, device setup and pixel transfer can make the CPU faster.

The CPU tessellates scene curves and text. A [Blood caller](../sdk/blood.md#gpu-rendering) can supply arcs, NURBS, glyphs, spheres and tori directly through `Batch`. For each sphere or torus, the GPU projects its bounding sphere and clips the rectangle to the tile. Only those pixels need a ray test. Picking and spatial queries still run on the CPU.

### Check a card

The standalone examples compare every pixel of front, plan and tiled views against a CPU calculation. Run the one for your backend.

```sh
blood build gpu_plot.main --release -o probe
./probe --check
```

```sh
blood build wgpu_plot.main --release -o probe
LD_LIBRARY_PATH=app/wgpu/lib ./probe --check
```

Exit code zero means the pixels matched. Record the adapter name printed by `gpu.Device.adapter()`. A wgpu result of `software` or `unknown adapter` leaves physical GPU support unverified. On Windows, put the wgpu DLL beside `probe.exe` and run `.\probe.exe --check`.
