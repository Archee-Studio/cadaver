# Files

| Format | Versions we mean to read and write |
| --- | --- |
| DWG | R10 (read only), R12, and R13 to R2018 |
| DXF | R12 to R2018, text and binary |

- Opening a drawing and saving it changes nothing a person could see.
- A change touches only what was asked.
- A record Vellum does not know is kept as bytes and written back in place.
- Every length and count in a file is checked against the file before it is used.
- A broken drawing is refused by the ordinary commands. `recover` reads as far as it can, with a list of what was lost.
- When a file and its written specification disagree, the file made by the original program wins, and the reason goes in this folder.

## Damaged drawings

`vellum recover IN OUT [FORMAT]` reads what is left of a damaged DWG or DXF and writes a new drawing. The format follows the name of `OUT`: `.dwg` gives R2018 DWG, anything else text DXF, and `FORMAT` takes any name `convert` does. It prints a JSON report with what was damaged, how many objects were read, what was lost by kind and what was rebuilt. A partial result always comes with a warning line. An undamaged drawing goes through the same path as `convert` and the report says it is complete.

Only whole records are kept. In DWG every object carries a checksum, so an object with a wrong one is dropped and never guessed. When the handle map is damaged, objects are found by scanning, and how many were lost cannot be known. For R2004, R2010, R2013 and R2018 the data pages are found by their headers when the page map is gone. A polyline with a lost vertex, a block reference whose block is lost and an entity whose block is lost are left out whole. An entity whose layer is lost moves to layer 0, and lost styles read as their defaults.

Text DXF has no checksums. Records with a broken group code, a number that does not parse or unreadable bytes are dropped, and so is the last record of a cut file. A byte changed into another valid byte cannot be noticed there, nor in R10, so the report says `"checksums":false` for both.

An R2007 drawing whose section map is damaged cannot be recovered, because nothing else says where its data is. R10 has no checksums, so only a cut file is handled there.

## Password protected drawings

`convert`, `render-png`, `query`, `audit` and `edit` open a password protected R2004, R2010, R2013 or R2018 DWG when the password comes from `--password-file PATH`, or from standard input with `--password-file -`. The first line is the password. It is never read from the command line itself, never printed and never written to a file. A wrong password stops the command. There is no recovery and no other way in.

A converted or edited drawing has no password, and `convert` and `edit` say so. `edit` writes such a drawing as DXF only. Password protected R2007 drawings, `patch-dwg` on protected drawings and saving with a password are not supported.

The layout follows acadrust: RC4 on the data of each page marked as encrypted, with a key from the MD5 of the upper case password in UTF-16, checked against the `AcDb:Security` section. It has been tested with drawings that Vellum encrypts in its own tests, not yet with one encrypted by AutoCAD.

## Stored thumbnails

`vellum thumbnail plan.dwg image.bin` reads the header and preview container without decoding any drawing entities. It writes the original payload and reports `dib`, `png` or `wmf` and the byte count. DIB data has no BMP file header. A missing or invalid preview returns a nonzero exit code and leaves the output untouched.

`dwg.preview.read` accepts a complete DWG byte slice. The full reader also exposes `CadDocument.preview`. R2000, R2004, R2007 and R2018 writers preserve this image and update its absolute offset. Editing the drawing does not regenerate the thumbnail. Clear the field to remove a stale image.

## Summary information

`CadDocument.code_page` selects the text encoding for native R2000 and R2004 DWG. Set it before writing, for example to `ANSI_932` for Japanese or `DOS850` for Western European text. The serial and parallel readers apply the stored page to drawing text, symbol names, registered applications and line type labels. R2004 summary and dependency records use the same page. Unrepresentable characters use Unicode escapes. Legacy DWG uses Windows-1252 for the ASCII and UTF-8 indices, matching acadrust. R2007 and newer DWG store Unicode directly.

`CadDocument.summary_info` stores the eight built-in DWG text properties and an ordered list of custom name and value pairs. Repeated names keep their order. R2004 uses the drawing code page and Unicode escapes. R2007 and R2018 use UTF-16. A save writes at most 65,535 nonempty pairs. Each string has a 16-bit length including its terminator. Summary timestamps are not restored.

## File dependencies

The DWG reader exposes `AcDb:FileDepList` as `CadDocument.file_dependencies`. R2004, R2007 and R2018 saves keep the feature name, filename, stored path, identifiers, timestamp in seconds since 1980, byte count, graphics flag and reference count. An empty identifier means the file did not supply one. Paths are metadata. Opening the drawing does not open the files they name.

A malformed dependency section leaves the list empty. Expanded feature names have a 64 MiB budget per drawing. Use `dwg.dependencies.read` on the section bytes to distinguish an invalid list from an empty one.

## Highlight by handle

```sh
vellum convert network.dwg valves.svg svg --highlight C38A --highlight 0x91
```

Repeat `--highlight` with nonzero hexadecimal handles for SVG, PDF or PNG. A selection colors visible strokes and fills cyan. It respects viewport clipping, frozen layers and plot pen widths. Selecting an outer INSERT includes its nested geometry and every cell of that insert array. Other instances of the block keep their own colors. Missing handles have no effect. The drawing and embedded pictures stay unchanged.

Use `drawing.selection.set(handles)` before rendering. `drawing.selection.contains(handle)` tests membership. `drawing.selection.clear()` restores the original colors on the next render. For an existing scene compiled with `collect_sources`, `selection.highlight(mut scene, 0u64)` recolors the scene in place.

## Editing and inspection

The R10 DWG reader accepts AC1006 drawings with 158 or 160 header variables. It follows relocation records and assigns handles when the file omits them. An unknown numeric DWG signature returns an error.

R10 and R12 DWG conversion decodes polylines with their vertices and faces, block attributes and their definitions, dimensions, shapes and paper viewports with their `ACAD/MVIEW` view. `vellum convert` writes these drawings as R2018 DWG or R2000 DXF. R2000 DXF keeps block contents and attributes, which the R12 writer behind `Drawing.save_dxf_full` cannot hold for every one of these records. A shape without a bound SHX file takes its number as its DXF name. Converting an R12 text DXF to text DXF writes the source unchanged.

DWG output from R2000 to R2018 keeps the handle of every entity, table record, block record, layout and named object that has one, when it is valid and no other record holds it. A duplicate or zero handle gets a new one. Records that Vellum adds take handles after the largest one, and `HANDSEED` follows. Where the source uses one of the writer's standard numbers for something else, the standard record moves. Extension dictionaries, and objects that Vellum does not read, do not keep their numbers. R12 output and DXF output number records as before.

A conversion that writes a drawing names what it left out. When a record of the source has no place in the output, `vellum convert` prints a warning with each type and count and adds the same counts to its JSON under `not_written`. The output is still written. DXF and R2018 DWG keep every entity in its model space, paper layout or block, together with the layout names and tab order. The R2000, R2004 and R2007 DWG writers keep the same spaces, layouts, blocks and attributes as R2018. They leave out tables, solids, OLE objects, lights, underlays, point clouds, proxies and the other record types that only the R2018 writer encodes, and count them. R2000 to R2007 output does not carry materials of its own. A conversion from DWG to R2000 or later also counts, under `not_written`, the groups, scales, materials, visual styles, multiline styles, table styles, multileader styles, plot settings, view styles and color book entries that the output has no record of. A DWG written from a DWG or DXF drawing keeps the extended data of entities and table records, their extension dictionaries with the dictionaries and records in them, and the custom entries of the named object dictionary. From a DWG source it also keeps the drawing variables and the scale list. When the source is a DWG of the same version, R2004 or later, other objects under those dictionaries are copied as they were stored, with their class. References follow the handles of the output. A reference to a record that is not written is cleared, and a record that cannot be kept is counted. An entity type that Vellum does not read is counted, not copied. DXF output and DXF input are not counted this way. When the output format has no record for a type, `vellum convert` writes the nearest thing it has and counts it under `converted` in the JSON output, with the old and new kind in the name.

| Source | R2000 to R2007 DWG | R12 DWG and R12 DXF |
| --- | --- | --- |
| Multileader, multiline | block of lines, solids and text | block of lines, solids and text |
| Mesh | polyface mesh, or a block of faces when it is too large | the same |
| Helix | polyline | polyline |
| Lightweight polyline | kept | polyline with its bulges and widths |
| Spline, ellipse | kept | polyline |
| Ray, construction line | kept | line that ends near the drawing extents |
| MTEXT | kept | one TEXT for each line |
| Hatch, wipeout, leader | kept or counted as lost | block of lines and solids |
| Solid, region, body, surface | counted as lost | block of the stored edges |
| Table | counted as lost | its picture block, or lines and text |

R12 holds 2D and 3D polylines, meshes, polyface meshes, dimensions with a picture block, viewports, attributes, attribute definitions and the linetype of an entity. It has no linetype scale, lineweight, transparency or true color. It has one paper space: entities of any other layout move to a block named `LAYOUT_n`, and their viewports are counted as lost. An invisible entity moves to the layer `INVISIBLE`, which is off. Block names that R12 would make equal get a number. A dimension without a picture gets one, and is counted as lost when none can be built. R12 DWG and R12 DXF compare the entity count of the written file with the source and report any shortfall as `ENTITY`.

A table in a drawing older than R2004 is read as an insert of its picture block, with the same handle. Its cells are not read. R2000 layouts do not list their viewports. R13 and R14 DWG paper viewports take their view from the same `ACAD/MVIEW` data. Frozen layers, snap and grid spacing and the circle sides of such a view are not carried.

The current pre-R13 view and drafting settings live in `CadDocument.legacy_header`, independently of named viewports. Snap angles use radians. The R12 writer retains the 204-variable R11 layout or 205-variable R12 layout, the AC1009 or AD1009 marker, the maintenance byte and the declared code page. R10 imports use default user units. Read a unit label with `unit_name(index)` or replace it with `set_unit_name(index, name)`. Slots run from zero through three. The setter rejects embedded NULs and labels longer than 32 encoded bytes without changing the old label.

The `dwg-ac15` and `dwg-ac21` conversion targets select R2000 and R2007 respectively.

An R2018 DWG batch accepts one operation per handle. Combine translation, indexed color, layer handle and supported text or rotation changes in that operation. Text replacement requires R2010 or newer. MTEXT rotation is in the XY plane. Ambiguous framed and background layouts can be refused.

The object reader keeps raw spans alongside decoded evaluation graphs, linear, rotation, flip and visibility parameters, and simple associative actions and networks. Graph ordering rejects cycles, duplicate IDs and missing endpoints. It does not solve geometric constraints. The reader also exposes action values, constraint groups, block actions and grips. These are read-only.

The R2018 named object writer accepts groups, XRecords, scales, plot settings, image definitions, sort order tables and wipeout variables. It can create default table styles, materials with diffuse textures, default visual styles, sun settings, version 2 geodata without a mesh, typed data tables and text table content. Use it for new objects. It cannot yet rebuild every object dictionary.

For new R2018 drawings, `write_dwg_ac32_objects` also accepts shared raster definitions, image reactors and clipping boundaries on inserts. It rejects missing and recursive block references. The plain DWG and ASCII DXF writers create an empty block for an unresolved insert name. Set each member's owner to the block record handle to include its geometry.

R12 DXF can omit handles and block records. Import restores block ownership, assigns missing handles and reserves the next free handle. Larger explicit handle seeds are preserved.

The CLI requires a recognizable drawing header. Text DXF can start with a UTF-8 byte order mark or group 999 comments, followed by a named section or the EOF record.

The CLI reads binary DXF and writes it with the `dxf-binary` conversion target. Extended entity serialization covers the fields in the model. Complex leader contexts, table styles, mesh property overrides and multiline formatting can contain additional data.

## Properties an entity sets for itself

An entity can override its linetype, linetype scale, colour book name and transparency. Few entities do, so `CadDocument.appearance.styles` and `ExtendedEntities.appearance.styles` hold only the exceptions, by handle. An entity without a handle keeps none. Line weight, thickness, colour and visibility stay in the entity rows.

The DWG readers from R2000 on, the R10 to R12 reader for linetypes, and the text and binary DXF readers fill them. DXF output and R2018 DWG output write them back. R2018 DWG output drops colour book names, and reading a book colour from DWG keeps the nearest index colour, not the true colour or the name. R2000 to R2007 DWG output writes the entity's linetype and linetype scale, and R2004 and R2007 also write its transparency. R12 DWG and R12 DXF output write the entity's linetype, with no scale or transparency. Plot style names on single entities are not kept. Edits that copy an entity do not copy these overrides yet.

A plot shows model space. When model space is empty, it shows the first paper layout that holds something, and `vellum render-png` names that layout in a note and as `layout` in its JSON. Content of paper layouts is never drawn over model space.

Plots dash each curve with the entity's linetype and scale. ByBlock content takes the linetype of its insert and keeps its own scale. With `PSLTSCALE` on, each viewport dashes model space so the pattern keeps its length on paper. One sheet compiles up to 16 different viewport scales, and further viewports use the model pattern.

## Attached data in text DXF

A text DXF written from a text DXF keeps the extended data and the extension dictionary of each entity, with the dictionaries and records it owns. The full writer builds its records from the model, so these are copied from the source. A reference that cannot be kept is removed, so no entity names a missing dictionary. Entries of the named object dictionary whose names do not start with `ACAD`, `ACDB` or `AEC` are kept when they hold only dictionaries and records.

## Data store

An R2018 DWG written from an R2018 DWG with no solids keeps the source data store section, `AcDb:AcDsPrototype_1b`, byte for byte. With solids, the section is built from them.

## Imported R12 layouts

A drawing read from R12 or older DWG gets the page defaults for its Model and Layout1 layouts. DXF output and DWG output from R2000 on carry them.

## Text styles

A STYLE record carries the primary and big font filenames, text generation flags, fixed and last-used heights, width factor and oblique angle. The in-memory angle uses degrees. The R2018 writer remaps references from TEXT, MTEXT, ATTRIB, ATTDEF, MULTILEADER and DIMSTYLE to the new style handles. It keeps unnamed shape files as distinct records.

The filenames describe resources referenced by the drawing. Reading a drawing does not load fonts from the filesystem.

## Fonts

A plot uses the built-in stroke font unless you name folders of fonts. Repeat `--font-dir PATH` with `render-png`, or with `convert` to SVG, PDF or PNG. Vellum looks in those folders only, not in their subfolders and never in the system on its own. These folders are the usual ones.

| System | Folders |
| --- | --- |
| macOS | `/System/Library/Fonts`, `/System/Library/Fonts/Supplemental`, `/Library/Fonts`, `~/Library/Fonts` |
| Windows | `C:\Windows\Fonts` and the `Fonts` folder of an installed CAD program |
| Linux | the folders under `/usr/share/fonts/truetype`, and `~/.local/share/fonts` |

Names match without regard to case, from the style's font file, its typeface and the `\f` and `\F` codes of MTEXT. A typeface such as `Arial` matches `arial.ttf`, `Arial Bold.ttf`, `arialbd.ttf` and their italic forms. A name ending in `.shx` matches that file or its `.shp` source. A name that matches no usable file is drawn with the built-in font, and the JSON result lists it once under `missing_fonts`. TrueType outlines in `.ttf` files and compiled or source shape fonts are read. Font collections and OpenType files with PostScript outlines are not.

TrueType text is filled and sized so a capital H is as tall as the text height. Shape fonts are stroked with their own height above the baseline, and a big font supplies the characters the primary font does not have. Very small TrueType text also gets its outline drawn so it stays visible.

From Blood, fill `Drawing.fonts` with `plot.fonts.File` values before plotting. Text in attached external drawings, and attributes holding several lines, still use the built-in font. `edit` does not read fonts.

`plot.mtext.decode_single_line` returns the displayed TEXT or attribute string and its underline and overline ranges. A range starts at a Unicode character index and ends just before the next index outside the stroke. The decoder accepts `%%d`, `%%c`, `%%p`, literal percent signs, one to three decimal digits and toggles `%%u` and `%%o`. Unknown codes stay visible.

MTEXT wraps and draws with the advances of the font in use, the built-in font without `--font-dir`. Width, tracking, oblique angle, inline color, stacked fractions and the entity line spacing factor affect the plot. An italic run without an explicit angle uses a 12 degree slant. Lines follow the side of the attachment point unless the paragraph sets its own alignment. Text in columns moves to the next column at `\N`, or where the next line would pass the column height. Font family and bold weight take effect when a font folder holds that face. With fonts, a paragraph without its own codes keeps the indents, margins and tabs of the one before, and tab positions are measured from the edge of the box.

Paragraph codes keep left, centered, right and decimal tab stops. A tab positions the following field using that field’s glyph advances, even when its style changes. With no later stop, the next tab falls on a multiple of four text heights. The `\px` form measures indents, margins and tab positions in text heights for the rest of the label.

Use `Paragraph.line_pitch` for the baseline interval and `Paragraph.baseline_offset` for the distance from the top of a line to its baseline. Both take drawing units for height. The default pitch is five thirds of the height times the entity spacing factor. Exact spacing changes the first baseline too. Spacing before and after a paragraph always uses multiples of the entity height.

## Express Tools text

`ARCALIGNEDTEXT` keeps the arc link separately from the owner. The DXF reader switches the meaning of group 330 at the `AcDbArcAlignedText` subclass. The DWG writer remaps that link to the new arc handle and stores size, scale, spacing and the three offsets as decimal strings. Use degrees for the arc angles in `ArcTextRow`.

The plotter uses built-in strokes for curved text, following the drawing plane and character spacing. Font selection and bold weight are preserved as data. `RTEXT` keeps the original text, style reference, mode and raw rotation through DXF and DWG. Vellum leaves these labels out of plots. It never opens a file named by a label or evaluates a DIESEL expression.

## Dimension arrows

`doc.arrows` stores names and handles in four slots. Use `model.header.LEADER`, `COMMON`, `FIRST` and `SECOND` for DIMLDRBLK, DIMBLK, DIMBLK1 and DIMBLK2. After changing the block table, call `doc.arrows.resolve(doc.tables)`. A live handle wins. A name looks up the exact spelling ignoring ASCII case, then tries the other spelling with or without the leading underscore. A blank or dot label takes the block name without the first underscore.

Text and binary DXF use the names. The R2018 writer uses the new block handles and writes zero for unresolved references. Earlier DWG writers do not export custom arrow blocks in the header.

## Arc length and jogged dimensions

`ARC_DIMENSION` and `LARGE_RADIAL_DIMENSION` keep their native subclasses through DXF and AC1032. The arc subclass uses groups 70, 71 and 41 again for partial arcs, leaders and the end parameter. The common dimension still carries its type, attachment and line spacing. Arc parameters and the jog angle use radians.

For radial and diameter dimensions, `DimensionRow` uses `d1` for DXF group 10 and `d4` for group 15 in both readers. For old DWG radius rows, move `d1` to `d4` and `d2` to `d1`. For old diameter rows move `d2` to `d4`. The plotter uses the cached dimension block with its insertion scale and rotation when present. Without one it traces the offset arc and optional leader, or draws the jog in plan view. The measurement comes from the source geometry.

## Underlays

PDF, DWF and DGN references use separate dictionaries. Each entry identifies the source file and page, sheet or model. The extended readers link every placement to its definition by handle. The R2018 and DXF writers rebuild these dictionaries and record all placements as reactors. The ACAD `NOLOAD` marker survives conversion.

A placement keeps its insertion point, extrusion direction, three scale factors, rotation, clipping polygon, contrast and fade. Use `clip_inverted` to edit the clipping direction. Angles in the model use degrees. The engine never opens a path from a drawing.

Use `vellum convert drawing.dwg plan.svg svg --underlay survey.dwf --underlay sheet.pdf` to plot ASCII DWF line records and PDF paths. Repeat the option for more files. SVG, PDF and PNG honor placement, visibility, clipping, monochrome and fade. The compiler shares each decoded file between placements and limits expansion to eight million line or clip edge operations.

In Blood, call `Drawing.bind_underlay(path, bytes)` after `Drawing.open_plot`. An exact normalized path takes priority over matching filenames. Unloaded definitions stay unloaded. The reader accepts finite coordinates in `(Line x,y x,y)` records and skips other opcodes. Packaged DWFx files and files without supported lines return an error. DWF sheet selection, contrast adjustment and DGN content remain unsupported.

For PDFs the definition selects a one-based page in object number order. Missing or nonnumeric page names select the first page. The reader accepts ordinary indirect page objects and raw or Flate-compressed content streams. It uses the local MediaBox origin and draws the page frame. Supported operations include graphics state transforms, line paths, cubic curves with eight steps, rectangles and simple fan fills. Pages share a 64 MiB stream budget and two million path points per supplied file. Text, images, complex fill rules, inherited page boxes and object streams remain unsupported.

## Drawing views and section lines

`DRAWINGVIEW` stores a paper rectangle, scale, rotation in radians and an explicit center. The extended readers resolve its active viewport and named scale links. The writer rebuilds the links from the destination handles. The plotter draws the rectangle from the stored corners.

A `SECTIONLINE` stores its cutting path in `section_symbols`. Each vertex carries its own bulge, label, offset and trailing byte. The third group 90 always comes from the current number of vertices. The first two group 90 values stay independent. Save a complete source drawing to keep references to model documentation objects that are absent from a fresh drawing.

`ACDBSECTIONVIEWSTYLE` records in `section_styles` control the cutting path. Set flag 8 to draw the entire plane line or clear it and set flag 32 to draw only the ends. Flag 2 adds directional arrows. The symbol scale applies to the ends, arrows and label height. Custom arrow block links can be saved when the referenced blocks are present. The plotter draws triangular arrows.

## Point cloud references

`ExtendedEntities.clouds` contains both `POINTCLOUD` and `POINTCLOUDEX` placements. An older placement holds either a list of source files or a single scan with its bounds, count and intensity settings. The extended form keeps its crop planes, points, hidden scans and region IDs, plus the active display schemes. `cloud_defs` and `cloud_reactors` retain the linked definitions and reactors. Each definition stores a 64-bit point count.

The older entity uses a 32-bit count in binary DXF group 92. Its box and polygon clips are DWG-only. Use R2018 DWG to keep those fields. Vellum does not load or draw external scan data.

## Coordination models

The extended readers accept both `COORDINATION_MODEL` and `NAVISWORKSMODEL`. Each placement in `coordination_models` stores the 16 transform values in file order, followed by a separate unit factor. Its `definition_handle` selects a shared entry in `coordination_defs`. The definition keeps its path, extents, load status and host visibility. Conversion rebuilds the placement links and keeps the source dictionary name when available. Fresh drawings use `NAVISWORKSMODELDEF` as the default dictionary name. Set `coordination_dictionary` to change it.

The engine stores references without opening or rendering external models.

## Image references and wipeouts

The extended readers keep IMAGE and WIPEOUT geometry, including pixel axes, display settings and clip boundaries. An IMAGE references an IMAGEDEF by handle. Multiple placements can share the same definition, dictionary name and source path. Each placement has its own reactor. R2018 saves rebuild these links and modern DXF exports include the image dictionary. The drawing stores a reference to an external file. Reading it never opens that file.

IMAGE polygons in memory omit a repeated closing point from DXF. The DXF writer closes polygonal boundaries and updates their vertex counts. Two vertices represent opposite corners of a rectangle. DWG versions before R2010 have no clip inversion bit. Wipeouts preserve their own polygon coordinates. This path does not render image pixels or apply wipeout masks.

A captured online map stores RGBA pixels inside the DWG. A nonzero `RasterImageRow.capture` identifies a one-based entry in `ExtendedEntities.captures`. This path reads the entity form of `GEOMAPIMAGE` and writes it to R2018. It needs no network connection. The image dimensions must match four bytes per pixel, top row first.

Use `set_capture_frame` with a zero-based raster row index and the new origin and pixel axes. Saving or plotting recomputes the capture corners and moves the provider mark with the image. An unchanged placement keeps the original corners. Plots use the stored pixels, clip and attribution. Brightness, contrast and fade stay in the DWG. A fresh save clears references to map definition objects it cannot remap. DXF output does not carry the embedded pixels.

## Lights

LIGHT records keep the lamp color separate from the entity color. Hotspot and falloff use degrees in memory and DXF. The DWG reader and writer convert these angles to and from radians.

When a light uses photometry, the R2018 writer sets `LIGHTINGUNITS` to 2 and writes a presence bit for every light. A nonzero `LightRow.photometry` selects a one-based entry in `ExtendedEntities.photometry`. This entry holds the lamp temperature, dimensions, intensity, rotation, five web angles and IES filename. Reading the drawing never opens an IES file.

DXF writes rotation in groups 43, 44 and 45, matching the [LIGHT layout](https://github.com/LibreDWG/libredwg/blob/master/src/dwg2.spec#L2600) and [coordinate group offsets](https://github.com/LibreDWG/libredwg/blob/master/src/out_dxf.c#L871-L876). This keeps the fourth angle in group 53 and allows a fractional Z rotation in binary DXF. The reader also accepts older files that used 43, 53 and 63 for rotation.

## Saved views

`tables.views` holds named VIEW records. The center is in display coordinates, the direction points from the target to the eye and the twist is in degrees. The model uses DXF group 71 bit 16 for `front_clip_at_eye`. DWG stores its inverse. Both formats retain clipping, lighting, the associated coordinate system and camera visibility.

`ext_entities.cameras` refers to these records by handle. Named UCS records in `tables.ucs` retain their origin, axes, elevation and base system. DWG output keeps the handles of views and coordinate systems and the links between them, their cameras and live sections. It keeps other references such as background and visual style handles, which need the original object catalog to resolve. Cameras have no plotted geometry.

A VPORT table entry describes one model-space pane. The entries in `tables.vports` can share a name. The first `*Active` pane gets the active R2018 handle, including when its case differs. A drawing without one gets a default active pane on DWG output. The table stores view twist and snap rotation in radians. DXF groups 51 and 50 use degrees. Paper-space VIEWPORT entities are separate.

## Section objects

`SECTIONOBJECT` keeps the front and back vertex lists, vertical direction, heights, indicator and settings handle in `ext_entities.sections`. The plotter draws the two plan traces independently. The settings handle remains a reference. A fresh geometry write does not copy the separate section settings object or compute a solid cut.

## Dynamic block parameter and grip entities

Read `proxy_entities[i].native` and match `.Marker { index, angular }`. The function `model.entities_ext.marker_class(index)` returns the DXF and C++ class names for the eight parameter and six grip markers and the angular constraint.

When `index == model.entities_ext.ANGULAR_MARKER`, edit `angular_parameters[angular]` to change the expression, property states, ordered connections, dependency, control points, angle or allowed values. DWG stores the range and discrete choices. The value set description in DXF group 307 survives DXF saves only.

## Legacy DXF commands

Use `doc.legacy_at(ordinal)` to inspect `REPEAT`, `ENDREP`, `LOAD` or `JUMP` in drawing order. `doc.set_legacy(ordinal, move value)` accepts an edit of the same kind and marks the original span for delta saving. A filename is stored as text. Vellum never opens it. ASCII, binary and R12 DXF saves keep the commands in sequence with the geometry they surround.

Some readers discard these obsolete records. In particular, ezdxf audits flag all four on R12 input. Keep the original when using a reader that removes them.

## Proxy entities and objects

ASCII DXF, binary DXF and native DWG type 498 expose `proxy_entities` on `model.entities_ext.ExtendedEntities`. Each entry carries cached graphics, opaque object and text streams with independent bit counts, and typed references. Class numbers from 500 index `proxy_classes` in first-use order. Compare class names across files because each save can renumber classes. An unresolved class becomes zero.

R2018 DWG remaps references to known drawing handles. Missing targets become null. Original DXF groups following `70 1` survive DXF saves. Converting these vendor-specific groups to DWG requires the originating application's binary format, so the native writer keeps only the available binary streams. DXF has no slot for the separate DWG subclass string.

The DWG extended reader also collects type 499 objects in `proxy_objects`. DWG to DXF conversion restores each object's class, references, direct dictionary key and one enclosing named dictionary when available. A DXF-origin proxy can store its original groups in several bit streams. Vellum decodes them together, including implicit point axes and separate Unicode values. A malformed stream, missing handle or nonzero padding keeps the binary payload in the DXF. Nested dictionary trees and unrelated extension records still need their original drawing.

For `LAYOUTPRINTCONFIG` and SPDS `Format`, inspect `proxy_entities[i].native`. The layout configuration stores its class version and print flag in DWG. DXF carries only the flag. SPDS data stays opaque. DXF subclass groups survive DXF saves. The R2018 writer needs matching R2018 binary streams to save a `Format` record. It returns an empty buffer for incompatible input and the CLI leaves the destination untouched.

For `ACAD_PROXY_ENTITY_WRAPPER`, `Wall`, `mcsDbObject`, `NOTEPOSITION`, `spdsLevelMark` and `spdsRelationMark`, call `proxy.registered()`. The result exposes ordered subclass properties with typed values and a separate binary payload with its bit count. Use `proxy.set_registered(data)` after changing properties. It returns false for invalid payload widths or unsupported value types and leaves the entity intact. Native class records carry opaque data. Records with properties use a proxy envelope on DWG save.

`model.preview.decode_checked` validates a complete proxy graphics stream. The error reports the byte offset, record index, type and reason when available. Both `decode_checked` and `encode_checked` limit one stream to 1 MiB, 65,536 records and 16 nested transforms. Each record keeps the original payload and padding, including unknown commands. Use `record.command()` to read a recognized command.

For a compressed type 33 polyline, `record.lw_path()` returns a path with optional elevation, normal, thickness, constant width, bulges, vertex IDs and width pairs. An unrecognized payload stays opaque. Use `path.encode()` to replace the record data after editing. The plotter follows bulges and closing edges in the stored plane using the centerline.

The plotter reads cached polylines, filled polygons, center-defined circles and arcs, UTF-8 and Unicode labels, indexed colors and nested matrix transforms. Unrecognized graphics remain in the drawing. Use `model.preview.Cursor.new(bytes)` and `cursor.next(bytes)` to inspect one record at a time. The DXF chunk and list functions remain available in `dxf.cjk`.

## Embedded OLE objects

`OLEFRAME` shares the payload store with `OLE2FRAME`. The `legacy` flag selects the older wire format. Group 70 carries its flag and 71 its mode. Its raw compound file omits the placement header and trailing quality byte. `solid.acis.extract_presentation` accepts both storage layouts.

OLE2FRAME keeps its compound file in `ExtendedEntities.ole_bytes`. Use the row’s `data_start` and `data_len` to pass one frame to `solid.acis.extract_presentation`. It returns the bytes of a native raster image, a DIB bitmap or a Windows or enhanced metafile when present. The reader never runs the object or follows links. The plotter draws the frame and maps WMF and EMF rectangles, polylines and filled polygons into it. It skips unknown records and stops at the first invalid record boundary or after 100,000 records. For GIF, PNG, TIFF and uncompressed 8-bit indexed, 24-bit BGR and 32-bit BGRA bitmaps, SVG and PDF embed the image once per source and reuse it for transformed inserts. PNG samples the same pixels at output resolution. The decoder accepts up to eight million pixels. A row of zero alpha bytes in an uncompressed 32-bit DIB is opaque. Unsupported picture formats show the frame alone. Clipping hides pixels at display time. The SVG and PDF still contain the complete image.

GIF previews use the first image on its logical screen. Both palette layouts, transparent indices, interlacing and frame offsets are supported. Later frames and animation timing are ignored.

The PNG reader supports grayscale, indexed, truecolor and alpha samples at all standard bit depths, including Adam7 interlacing and transparency keys. It checks chunk CRCs and limits decompression to the expected scanline size. Animated files supply only the default image.

TIFF previews use the first image. The reader accepts both byte orders, strips with interleaved unsigned samples, grayscale, palette, RGB and CMYK color, and horizontal prediction. It handles raw, PackBits, LZW and Deflate strips. Tiles, separate planes and JPEG or fax compression are unsupported.

R2018 and DXF writers update the upper left and lower right corners in a recognized 128-byte header. They preserve the two other corners, extension bytes, stored size and compound sector layout. An unknown envelope passes through unchanged. DWG mode 2 becomes model space when crossing DXF because group 72 is a boolean.

## External drawings

`vellum convert host.dwg plan.svg svg --xref site.dwg --xref details.dxf` draws the supplied references in SVG, PDF or PNG. Use one `--xref` per file. The library accepts the same filename and byte pairs in `Drawing.xref_files`. The reader never opens a path found inside the drawing.

Names compare without ASCII case or slash direction. An exact path wins, followed by the first matching filename. One plot reads each matching file once. Inserts use the referenced drawing’s insertion base. Host overrides for dependent layers apply when `VISRETAIN` is set. Nested overlays, cycles and unreadable attachments are skipped. The limits are 16 levels and 256 attachments. Referenced files remain separate from the host.

## Shape files

DWG identifies a SHAPE by its number and STYLE handle. DXF uses the shape name. Supply the SHX file that pairs these values when converting between formats or plotting the strokes.

```sh
vellum convert drawing.dwg drawing.dxf dxf --shx panel.shx
vellum convert drawing.dxf drawing.dwg dwg-ac32 --shx panel.shx
vellum convert drawing.dxf view.svg svg --shx panel.shx
```

The same option accepts UTF-8 shape source. For a style naming `panel.shx`, pass `--shx panel.shp` to compile the source in memory. The library provides `plot.shx.load_font(bytes)` for either input and `plot.shx.compile_shp(bytes)` for a shapes 1.0 byte stream. The compiler recomputes record lengths, reads a leading zero as hexadecimal and preserves signed arc direction. File size is limited to 8 MiB. Shape numbers and compiled record lengths must fit in 16 bits.

Repeat `--shx` for each shape file. The command matches the filename to the shape STYLE and only opens files you specify. When a DXF omits the STYLE, the first supplied font containing the name wins. Conversion to R2018 DWG or modern DXF fails if the destination needs a missing shape number or name. A plot skips unresolved shapes.

Library callers can pass a parsed `plot.shx.Font` and its STYLE to `plot.render.bind_shapes(mut ext, style, font)` before plotting or saving. The low-level R2018 writer expects numbers to be resolved already. Repeated shapes share strokes. Bounds and plots apply size, width, oblique angle and rotation in the extrusion plane.

## Building dimension pictures

Use `edit.dimensions.build_blocks` with the document, extended entities, object store and a slice of linear, aligned, angular, radius or diameter dimension handles. Angular pictures use the selected arc through the supplied point. Radial pictures support horizontal landings and outside leaders. Angular and radial pictures require the XY plane and closed or suppressed arrows. Radial pictures require matching arrows and reject negative center marks, horizontal labels above a landing and diameter lines through the center when DIMTOFL is set outside. Each new anonymous block contains extension and dimension lines, arrowheads, optional MTEXT and points on the nonplotting Defpoints layer. Styles can select closed, suppressed, oblique or architectural arrows. Tick arrows need a block definition and an XY dimension. Text widths use character estimates.

The batch validates all requested dimensions and reserves their handles together. The document must support `edit.audit.reserve_extended`. Repeated handles, existing pictures, unsupported arrows and invalid directions fail before the drawing changes. The operation leaves user-positioned text where it was placed.

## Dimension styles

The DXF readers and the serial and parallel DWG readers store DIMSTYLE entries in `tables.dim_styles`. Each entry carries the scale, arrows, extension lines, text, tolerances, units, precision, alternate measurements and colors. The jog angle uses radians in memory and degrees in DXF.

R2018 output links DIMENSION and LEADER to their named styles and resolves arrow blocks against the new block table. Unknown styles use Standard. R2018 writes preserve text style links and omit custom dimension linetype references. Native true colors and measurement suffixes survive a DWG round trip. DXF output uses indexed colors.

When a picture is absent, the plotter uses the named style for label height, color and numeric formatting. Use `model.dimensions.label` with a length in drawing units or an angle in degrees. It handles rounding, scale factors, precision, zero suppression, decimal commas, prefixes, suffixes and text overrides. A single space hides the label. The first `\X` starts a second line.

The geometry readers retain per-dimension application XDATA in `dimension_xdata`, and the DSTYLE record of each LEADER in `leader_xdata`. A DWG LEADER from R2000 on stores no arrow size, so the plot takes it from the named style and these overrides. Use `model.dimstyle.apply` on a copy of the named style to apply the DSTYLE record. Picture construction and fallback labels use the overrides. DSTYLE stores the jog angle in radians. R2018 output registers application names and remaps handles to known geometry, layers, text styles, linetypes and blocks. An unresolved handle fails the write.

The DWG reader uses block control order to resolve anonymous picture names. A dimension keeps its picture block across conversions. DXF group 70 bit 128 marks user placement of the text. DWG bit zero marks default placement.

## Feature control frames

TOLERANCE records keep their insertion point, direction, plane normal, dimension style and text. DXF uses `^J` for line breaks. The in-memory value contains a newline. R2018 output remaps a leader’s link to the frame when the entity handle changes.

The plotter draws each nonempty `%%v` cell and strokes the geometric tolerance symbols in the frame plane. R13 and R14 DWG files can store the height and gap directly. Later files use the named style’s text height, gap and scale. A viewport can replace the frame position and horizontal direction. Per-entity style overrides remain outside this drawing path.

## Helices

SPLINE and HELIX share the AcDbSpline flags. Group 70 records the method, frame visibility and knot parameterization alongside closure and rational weights. The reader keeps the DWG scenario and original flag word. Native saves mark fit geometry with method and parameter bits, then repeat the first point to close a fit loop. A custom knot method with fit points alone falls back to chord spacing, since a custom DWG record needs control points.

Call `model.spline.clamped(entities, rows, index)` for a cubic fit spline or a periodic cubic with one more knot than control points. It returns clamped knots and weighted controls for plotting, editing and DXF export. The fit solver respects chord, square-root chord and uniform spacing, endpoint tangents and smooth closed seams. Coincident adjacent points leave the original fit list in place. A DXF export with a computed control net keeps chord fits and omits non-chord fits so the receiving editor cannot reinterpret their spacing. See the [linear fit benchmark](../bench/splines/README.md).

A HELIX stores a spline followed by the axis, radius, pitch, turn count, handedness and constraint. Vellum keeps the spline in `helix_splines` and shares the knot, weight and control point arrays with standalone splines. The embedded curve contributes no extra drawing entity. DXF and R2007 through R2018 DWG readers retain it for plotting and R2018 or DXF output.

When a new helix has only parameters, Vellum generates a bounded linear spline around the normalized axis. The plotter draws the projected axis when its endpoints differ. An imported spline takes precedence over parameter-based sampling.

## Primitive extrusion

LINE, POINT, ARC and CIRCLE keep signed thickness in group 39 and the extrusion normal in groups 210, 220 and 230. Line endpoints and point locations are world coordinates. Arc and circle centers are object coordinates. A POINT also stores the orientation of its symbol as `x_axis_angle` in degrees. The DWG encoders convert angles to radians, preserving negative angles and full turns.

## Lightweight polylines

Each `LwPolylineRow` stores an object plane. The vertices live in that plane at `elevation`. Groups 210, 220 and 230 carry the extrusion normal and group 39 carries the signed thickness. The default normal is positive Z. Bit 1 of group 70 closes the path and bit 128 continues its linetype across vertices.

Plotting and explosion use the object plane for arcs and map straight edges into world coordinates. Moving or reflecting a path updates its plane and vertices together. Queries use the world bounds of the vertex rectangle, which can omit a bulge or stroke width extending beyond it.

Each path caches its world bounds. Adding the path through `CadDocument.push_lwpolyline` and using the edit functions keeps the cache current. After a direct edit to vertex coordinates, elevation or normal, call `model.entities.refresh_polyline_bounds(mut doc.lwpolylines, doc.lw_verts, index)` before querying the drawing. The two Z columns cost 16 bytes per path.

All four modern DWG writers share a single vertex encoder. The reader checks that each optional array fits the vertex count and that the record has enough bits before reading any vertices.

### Polyline vertex identifiers

The ASCII, SIMD and binary DXF readers keep LWPOLYLINE vertex identifiers in `LwVertexRow.vertex_id`. R2010 and newer DXF files use group 91. R13 through R2007 use the polyline’s extension dictionary. Its `ACAD_XREC_ROUNDTRIP` record carries a count and signed identifiers in chunks of up to 127 bytes. If any vertex already has a nonzero ID, the reader leaves that polyline’s IDs alone.

Full saves choose the representation for the target version. Use a full save after editing stored IDs in older files. A delta save of geometry keeps the existing dictionary.

## Meshes

DXF and R2010 through R2018 DWG carry the control points, ordered face loops, indexed edges and crease weights of a MESH. Each face starts with a count followed by zero-based vertex indices. The readers discard faces with invalid indices and stop at a truncated loop. The R2018 writer preserves the subdivision level and crease blending flag. Plots trace the control faces, including concave outlines, without subdividing the surface.

A POLYLINE can also hold a polyface mesh or a rectangular polygon mesh. The polyface indices start at one. A negative index hides the edge from that vertex to the next, and a zero fourth index ends a triangle. A polygon mesh uses row-major order and closes its rows and columns independently. The R2018 writer keeps the grid dimensions and smoothing settings alongside the owned vertices, face records and SEQEND. Plots show the control grid.

Use `edit.mesh.explode(geometry, source, mode, limit)` to get a document of parts. Choose `.Mesh(row)` for MESH and `.Polyline(row)` for a polyface or polygon mesh. In `.Native` mode, MESH emits triangles and quads, skipping larger faces. A polyface emits points, lines or faces and honors explicit face colors. A polygon mesh wraps closed rows and columns. In `.Facets` mode, MESH emits a fan of triangles, a polyface emits faces in the parent color, and polygon grids stay open. Both modes skip invalid vertex references. A malformed span, truncated mesh, unsupported source or result over the entity limit returns `.None`.

`edit.explode_path.mline(geometry, row, limit)` returns a document with one line per style element and segment, fill solids when the style has fill on, and square or round end caps. It uses the named MLINESTYLE, or one line along the path when there is none. `edit.explode_path.wipeout(geometry, row, limit)` returns the sides of the wipeout boundary. Both return `.None` for a bad row, a broken vertex span or more parts than the limit. Parts keep the owner and layer of the source; assign handles before inserting them into a drawing.

`SolidRow.invisible_edges` keeps the four edge bits of 3DFACE in DWG and DXF group 70. The low bit hides the edge from the first to the second corner. The high bit of the four hides the edge back to the first corner. Wireframe plots skip masked and zero-length edges. Shaded plots fill the face even if every edge is hidden.

## Filled quadrilaterals

SOLID and TRACE share the `solids` table. `SolidRow.is_trace` selects TRACE. Each stores four object-plane corners, signed thickness and an extrusion normal. DWG stores one elevation for all four corners. DXF uses group 39 for thickness and groups 210, 220 and 230 for the normal.

Use `model.entities.solid_corners(doc.solids, index)` for world coordinates. The returned corners are in file order. Follow corners 1, 2, 4, 3 around a SOLID or TRACE and corners 1, 2, 3, 4 around a 3DFACE. Translation and DWG delta edits take world offsets. Plots and mesh exports show the base face.

## Multilines

A multiline stores each element’s miter offset and the lengths that start and interrupt the line. The DXF and DWG readers keep these parameters, fill cuts and the direction and miter vectors beside the vertex positions. The R2018 writer links each entity to its MLINESTYLE dictionary entry. The in-memory style uses the DXF flag positions and angles in degrees.

Plots use the stored offsets, element colors and line breaks. The style controls joints, square and outer round caps, and the fill between the outer elements. Entity flags can suppress either end cap. Inner arc caps, custom linetypes and complex fill boundaries remain incomplete.

## Annotation scales

Each layout viewport can select its own TEXT and MTEXT positions, rotations and sizes. The extended DWG and DXF readers follow the context dictionary and match scale names and drawing units per paper unit. A sheet hides labels without that scale unless the layout requests all annotations. Labels marked to stay horizontal compensate for the viewport twist and enclosing insert rotations. A clipped insert can retain its stored label geometry.

A scaled LEADER uses its selected vertices and the style’s paper arrow size, including a DIMASZ override. The annotation scale replaces DIMSCALE. Short first segments omit the arrow if less than two arrow lengths fit. A scaled HATCH uses the selected pattern lines directly, even at the default scale. A geometric tolerance uses the selected position and direction.

A dimension selects the anonymous block saved for the current scale. If that block is missing or empty, the sheet keeps the stored picture or measured lines. A MULTILEADER can switch text, branches, landing points and block placement together. Source edits to the context update the scale, base, height, arrow size and gap. The remaining leader geometry stays in the source record.

For a precompiled layout, enable both `scene.collect_sources` and `scene.collect_representations` before compiling. A normal model plot draws only the stored picture.

Use `ext.annotations.resolve(viewport, entity)` to inspect the selection. After editing scale records or contexts in an extended DXF document, call `doc.refresh_annotations()` once before plotting. This rebuilds the index without reopening the drawing.

Some older drawings store a separate copy of a label for each scale. The drawing reader uses the recomposition dictionary and scale records to show one logical entity in source order. It keeps unrelated entities on the same layers. Use `dwg.reader.read_stored_bytes` or `dxf.reader.read_stored_bytes` for the physical records. Both namespaces expose `read_annotations` to list scale copies and column pieces.

An R2018 DWG save puts each extended entity back into its block. For a drawing with stored scale copies, the default dimension, hatch, leader or multileader takes the place of the object and the other copies stay in their anonymous block. TEXT, MTEXT and INSERT follow the same rule: the drawing in memory holds the default copy in the object's place and the others in the anonymous block, so R2018 DWG and DXF saves write them. The R12 to R2007 DWG writers have no blocks of their own, so they leave the other copies out and `vellum convert` counts them in `not_written`. DXF saves from these readers still list the other extended copies with the model space entities.

Use [checked DXF writes](dxf.md) to preserve the individual records behind each annotation. The full and delta writers update the stored copies of translated text, multiline text and inserts. The CLI checks an edit before writing to its destination.

## Mesh interchange

`solid.gltf.read_gltf_bytes` takes JSON and a list of resources keyed by exact URI. Supply external buffers explicitly. Embedded base64 buffers need no resources. The result contains geometry in mesh coordinates, primitive ranges and metallic, roughness and base color factors. This entry point leaves textures and node transforms unapplied.

Use `read_gltf_assembly(data, resources)` or `read_glb_assembly(data)` for static scenes. The result stores each mesh once in `source`, lists instances in parent-first order in `nodes` and supplies column-major world matrices in `world`. Call `flatten(max_triangles)` to expand instances into world coordinates. It transforms normals and reverses winding for reflected instances. The triangle budget applies to the expanded scene.

`solid.gltf.write_assembly` takes meshes and instances in parent-first order. Multiple instances can share a mesh. It removes zero-area triangles, welds corners that have identical positions and normals, and flips triangles that face away from their supplied normals. Each primitive uses at most 65,535 vertices.

For drawing geometry use `solid.gltf.Builder` with `Settings`. Each call to `fill` takes triangle corners in drawing coordinates, one normal per corner or an empty slice for planar faces, and a `Paint`. The writer subtracts the insertion base before rounding to single precision. It converts drawing units to metres with Y up. Unknown units default to millimetres. The reported bounds use drawing axes in millimetres relative to the base.

`vellum export-glb input.dwg model.glb` exports model-space 3DFACE, MESH, polyface and polygon grids, and supported modeler faces. Block placement uses the insertion base, array spacing and parent transforms. Material colors follow the effective layer and ByBlock inheritance. Paper geometry and 2D SOLID and TRACE fills are omitted. Empty models produce a JSON-only GLB. The command reports dropped geometry separately from degenerate triangles. `vellum convert` with `glb` writes the same faces as the mesh output described below.

Call `Drawing.open_plot` and `Drawing.export_model` for the same result in Blood. For the earlier raw solid-table export including 2D fills, use `vellum convert input.dxf model.glb glb-raw` or `Drawing.export_glb`. Spatial clipping, material names from drawing XDATA and external references are outside this export path.

`finish` produces a GLB and counts for triangles, vertices, materials, degenerate triangles and rejected fills. An optional gap limit applies to fills with normals in drawing units. Materials group by layer, RGB and opacity or by application and material tag. Each primitive shares vertices only where position, normal and projected texture coordinates agree. Index width grows to 32 bits after 65,535 vertices.

### Mesh files into drawings

`vellum convert part.stl part.dxf dxf` reads STL (ASCII or binary), OBJ with its material libraries, glTF, GLB, COLLADA and FBX (ASCII or binary) and writes MESH entities. The output is one of `dxf`, `dxf-binary`, `dwg-ac32`, `svg`, `pdf` or `png`. In Blood, call `solid.drawing.scene_stl`, `scene_obj`, `scene_gltf`, `scene_collada` or `scene_fbx`, then `scene_to_document` and `Drawing.from_import`. `obj_libraries` and `gltf_files` name the side files to supply. A side file must sit in or below the folder of the input.

The drawing keeps the unit of the file, sets `$INSUNITS` to match and has Z up. This follows acadrust's interchange scene model.

| Format | Unit | Up axis |
| --- | --- | --- |
| glTF, GLB | metres | Y, turned to Z |
| COLLADA | `<unit meter>`, else metres | `<up_axis>`, else Y |
| FBX | `UnitScaleFactor`, else millimetres | `UpAxis`, else Y |
| STL, OBJ | not stated, numbers kept and marked millimetres | taken as Z |

A unit without an `$INSUNITS` code leaves the drawing unitless. An FBX X up axis is read as Y up and the axis sign is ignored.

Corners closer than 1e-9 are welded, each face becomes a triangle, and layers are named `imported_` plus the material, or the node name when a face has no material. A material color is converted from linear light to sRGB and becomes the true color of the layer and the mesh.

`solid.drawing.read_stl`, `read_obj`, `read_gltf`, `read_collada` and `read_fbx` follow acadrust's plain importers instead. They take coordinates and colors as written and apply no unit or up axis.

Vellum refuses a file that acadrust reads in part: a face that names a missing vertex, a cyclic glTF or FBX hierarchy, an out-of-range glTF node, a buffer that ends early, or XML that is cut off or nested past 256 elements. A scene stops at four million triangles. A COLLADA `polygons` element keeps every `p` polygon, and unknown elements inside a `node` are skipped whole. COLLADA transforms multiply in document order, as the [specification](https://www.khronos.org/files/collada_spec_1_4.pdf) requires, so the last one listed reaches the points first. acadrust 0.6.9 multiplies them the other way and places a node with several transforms differently.

### Mesh output

`vellum convert input part.glb glb` writes mesh output from a drawing or a mesh file. The targets are `glb`, `gltf` with a `.bin` beside it, `fbx` (binary 7.4, which Blender opens), `fbx-ascii`, `obj` with a `.mtl` beside it, `dae` and `stl` (binary).

| Target | Unit | Up axis |
| --- | --- | --- |
| `glb`, `gltf` | metres | Y |
| `fbx`, `dae` | millimetres, stated in the file | Z, stated in the file |
| `obj`, `stl` | millimetres | Z |

A mesh file keeps its node names, hierarchy, materials, normals and texture coordinates as far as the target can hold them. OBJ and STL have no hierarchy, so each placed mesh is written in world space. STL keeps triangles alone. Textures, skins and animations are not converted.

A drawing gives the faces of the GLB model export as one object per block name used by a model-space insert, and one per layer for the rest, with layer colors and normals. acadrust makes one object per insert. A drawing with more than 128 such block names gets objects per layer only, with a warning. Each block name costs one more pass over the drawing. A drawing with no faces is refused.

In Blood, build a `solid.drawing.Scene` with a mesh reader or with `scene_drawing`, then call `write_scene_glb`, `write_scene_gltf`, `write_scene_fbx_binary`, `write_scene_fbx` (ASCII), `write_scene_obj`, `write_scene_collada` or `write_scene_stl`.

### Mesh seams

Use `solid.split.check_mesh(positions)` on consecutive triples of double-precision corners. It reports the bounding box, signed volume, triangle count and three edge counts. One incident face leaves an open edge. Two faces traversing an edge in the same direction have inconsistent winding. More than two faces make an edge nonmanifold. `solid.split.open_edges` returns directed endpoint pairs in coordinate order.

`solid.split.heal_cracks(positions, normals, tolerance)` welds corners within one hundredth of the tolerance, drops degenerate and needle triangles and splits open edges at nearby boundary vertices. Missing corner normals use the original face normal. The result gives the number of inserted vertices and the repaired surface. Use a positive tolerance in drawing units. The operation stops after eight passes or when a pass inserts nothing. Check the result before treating it as a closed volume.

`solid.split.close_gaps(positions, normals, limit)` fills small openings and bridges nearby chains of edges facing opposite directions. The positive limit bounds new diagonals and distances across a seam in drawing units. A triangular opening needs no new diagonal. A nonpositive limit leaves the geometry alone. The result counts filled holes and bridged edges. Its remaining edge count measures uncovered source edges. Use `check_mesh` for the topology of the output, since bridging can introduce new edges.

### Separating fused members

Call `solid.split.partition(positions, normals, planes, tolerance)` with closed, outward-facing triangle shells. Each `AxisPlane` gives an axis (0 for X, 1 for Y, 2 for Z) and a coordinate. Supply up to 64 planes. A corner within the tolerance snaps to the plane. Cuts preserve holes and interpolate normals. Inspect `stray_edges` and `failed_caps` before using the pieces.

The partition lists connected pieces by their minimum and maximum coordinates. Each piece has bounds, signed volume and triangle count. Pass one zero-based member index per piece to `partition.join(assignments, count)`. The count must be positive. Indices beyond the last member map to that member. Opposite copies of the same triangle cancel within a member. The result gives the number of cancelled pairs and each member's positions and normals.

## Plotting and editing

`Drawing.open_plot` also decodes extended records for SVG, PDF and PNG output. When a DIMENSION references a populated drawing block, Vellum uses its stored lines, arrowheads and labels at the group 12 offset. Dimensions without a usable block use approximate geometry. [DXF](dxf.md#tables) and [DWG tables](objects.md#table-entities) use their saved row heights, column widths and merged borders. Unsupported hatch edges and large solid fills can appear as outlines. Use `plot.viewport.project` for a single viewport. For a full layout, select any viewport on it by zero-based index.

```sh
vellum convert plan.dxf sheet.pdf pdf --viewport 0
```

This option also accepts SVG and PNG. It plots 2D top views, clips projected geometry to each visible window and draws the paper geometry once. A missing clip boundary suppresses that window. Layouts without owner handles cannot be distinguished.

A visible ATTRIB is drawn once at its stored position in the parent coordinate system, even for an array. Standalone ATTDEF shows the tag. In a block the attached values replace the definitions. TEXT and attribute labels respect alignment, fit, mirror flags, width, oblique angle and extrusion. Built-in stroke glyphs approximate font metrics.

When an INSERT links to a SPATIAL_FILTER through its ACAD_FILTER dictionary, the plotter clips every cell to its transformed boundary. A pair of corners defines a rectangle. More points define a polygon, including concave shapes. Nested references inherit the outer boundary. The top view preserves front and back clip distances for saving but does not cull by depth. For inverted XCLIP the plotter removes the drawn region from strokes and filled triangles when its comparison points still match the filter. A stale comparison leaves the stored polygon in force. Modern ASCII and binary DXF and R2018 DWG retain these filters. DXF also keeps unrelated entries in the same roundtrip record. Modern DXF and R2018 DWG retain the path, attachment and overlay flags, insertion point and unloaded state of an external block. An external block cannot own local entities.

The top view expands nested INSERT and MINSERT references. Each array cell starts at the block base point. Rotation applies to the row and column spacing, and scale applies to the block geometry. A member on layer 0 inherits the insertion layer. BYBLOCK color and lineweight follow the parent. With `Scene.collect_sources` enabled, `SourceRange.handle` identifies the outer reference and `member` identifies the original geometry.

`Scene.skipped_inserts` reports missing targets, cycles, empty arrays and arrays over one million cells. A scene stops expanding blocks after eight million work units, counting traversal steps, source ranges, segments and triangle indices. Reaching that limit also increments the counter. Members are tessellated in local XY before placement, so the result is a top view and does not preserve the depth of individual vertices. Use `dwg.writer_ac32.write_dwg_ac32` when saving named block geometry to DWG. The earlier and extended writers still target model space.

`edit.spatial.rotate3d` and `mirror3d` take a selection of handles and return the number processed. They support lines, points, circles, arcs, solids, 3D faces, rays and construction lines. Angles are in radians. Use `reference_angle` to measure a signed turn about an axis. Circles and arcs keep their centers in object coordinates. DXF output includes the extrusion direction for tilted planes.

`edit.spatial.rotate_drawing` and `mirror_drawing` also take the extended entities. They turn or mirror both kinds of record in one call, and a block reference carries its attributes. They change nothing and list the handles in `refused` when any selected entity is unsupported: 3DSOLID, REGION, BODY, SURFACE, raw and proxy records, embedded-MTEXT attributes and unknown handles. `mirror3d` refuses a selection with an unsupported base entity the same way.

The results follow acadrust 0.6.9. Positions, directions and sizes match bit for bit under a fixed matrix. Values that go through sine, cosine or arctangent can differ in the last digits, because Blood and the system math library round them differently.

`edit.region.combine` takes two simple polygon rings. It returns oriented boundaries with ring offsets. Self-crossing input is rejected. `edit.nurbs` accepts clamped knots and positive weights. XY intersections use a supplied tolerance.

## Architecture and Civil 3D

Run `vellum aec drawing.dwg` for record and decoded feature counts. The totals overlap. For example, a wall can have both a placement and a measured baseline. The library returns spans into the decompressed object section with the backing bytes. A recognized class can have a span even when its layout cannot be decoded.

The scanner reads placement frames, simple straight walls, doors and windows. It reads embedded terrain, selected alignment segments, profiles, section samples, corridor headers and network records. It resolves survey point numbers after reading the point database. External terrain files, arbitrary corridor assemblies, parcel polygon reconstruction and native AEC editing remain incomplete.

Civil 3D lot line previews give a label point and an axis-aligned rectangle. Store the rectangle as bounds. Either diagonal can describe a straight lot line, and curved or closed segments can occupy the same rectangle. Pond, channel and underground storage previews supply a placement origin and world-coordinate outlines. Hydraulic parameters remain outside the preview.

The architecture reader uses cached drawing geometry for slabs, roofs, spaces and curtain walls. A single closed outline gives a footprint. Zero thickness or height on these footprints means unknown. A curtain wall with an inferred height carries a flag. Schedules retain positioned labels. Stair dimensions and structural members require matching measurements in the source. Native editing, outlines with holes and schedule cell relationships remain incomplete.

## Geographic coordinates

`model.geo.CoordinateSystem.georeference` builds a version 3 `model.geo.Data` record from an EPSG code, named axes, drawing units and two corresponding points. The scale gives metres per drawing unit. Unknown units use code zero and a scale of one. The definition describes the coordinates already in the drawing. It does not reproject the geometry.

Use `dwg.writer_ac32.NamedObjects.geo` for DWG. The geographic payload, mesh and legacy types now live in `model.geo`. In extended DXF, `set_model_space_geodata` attaches the record to the model-space extension dictionary. A second call keeps the handle. `model_space_geodata` looks up that handle and `geodata` holds the records. Version 1 stores the datum and WKT separately. Later versions store the XML definition in continuation groups.

## Mirrored annotations

Line and plane mirrors keep TEXT and MTEXT readable by default. Pass `model.entities.MirrorOptions` to `edit.cad_ops.mirror_with_options` or `edit.spatial.mirror3d_with_options` to mirror glyphs as well. Set `mirror_text` from the drawing’s MIRRTEXT variable. For a measured single-line label, supply its width in drawing units as `text_width`. Otherwise the estimate uses character widths, height and width factor.

`plot.mtext_explode.explode(document, row, limit)` returns a document of TEXT and LINE entities for one MTEXT, placed by the same layout the plot uses, with its wrapping, indents, tabs, attachment and columns. Each line becomes a TEXT, and a change of format starts another. Underlines, overlines, strike-throughs and fraction bars become lines. Letter tracking is not kept, and widths are those of the built-in font. It returns `.None` for a bad row or more entities than the limit. Font names are written as text style names, so add missing styles before saving.

## Custom line types

The DWG readers resolve each layer’s line type after loading the tables. R2000, R2004, R2007 and R2018 output remap text styles and link definitions to the LTYPE control. R2000 and R2004 store offsets in bytes and use Unicode escapes for characters outside Windows-1252. Later versions use UTF-16 units. The limit is 255 elements and a shared text area of 256 units including terminators.

DXF line type elements keep signed lengths, text or shape flags, style handles, offsets, scale and rotation in degrees. R12 output keeps the lengths only. A stored pattern takes precedence over a built-in pattern of the same name. Layer patterns on LINE entities fit a whole number of repeats to the length in three dimensions before projection. Embedded text uses the built-in stroke font. For a numbered shape, supply the matching SHX font with `--shx`. Each mark is centered on its fitted element before applying offsets along and across the line. Relative rotations follow the tangent. Absolute rotations stay in drawing coordinates.

`plot.dash.pattern_runs` clips a repeating pattern to an interval at a chosen phase. `plot.dash.fit_path` splits fitted runs at 3D vertices, keeping source segment indices and interpolation fractions. Zero-length elements produce dots. Fitting falls back to a continuous stroke above 50,000 repeats or 1,048,576 pattern steps.

## Color-dependent plots

Use `vellum convert plan.dwg sheet.pdf pdf --ctb office.ctb` for a white sheet. Combine `--ctb` with `--viewport` to select a layout. The same pens work with DXF, SVG and PNG. Indexed colors follow the table’s color overrides, grayscale, screening and scaled widths. True colors keep their RGB and object width. PDF uses points and the screen formats use 96 pixels per inch. A zero width is a hairline. The plotter uses round caps for raster strokes. It does not apply named styles, custom end and join settings or fill overrides.

## Solid history

Use `DwgObjectsResult.history` with the history handle of a 3D solid. It follows evaluation edges or legacy parent links. `active`, `order`, `leaves` and `operands` index `steps`. The order visits inputs before their consumer and visits a shared input once. The operand list keeps repeated uses and places a Boolean’s named first operand first. `find` looks up a reachable node ID. Missing inputs, duplicate identifiers and active cycles fail the read. This reads construction history without recomputing the solid.

For R2018 output, create one `dwg.dynamic.History` per solid using its zero-based index in `solid3ds`. Call `add` with parent zero for a primitive or Boolean and a previous step ID for a unary operation. A Boolean takes two earlier IDs in operand order. Pass the histories to `dwg.writer_ac32.write_solid_histories`. Each history must form a single tree. The writer binds solid, history root, graph and operation handles. It does not regenerate SAB geometry or import external material references.

## Binary solid bodies

The extended DWG reader loads the R2013 and R2018 AcDs datastore. It binds inline or paged modeler records by the full entity handle. A page must match the expected offset, total length, sequence and part size before any bytes reach the solid. An unreadable record leaves the previous body in place. Ordinary geometry and handle reads skip this section. Use `solid3ds.acis_start` and `solid3ds.acis_len` to slice `acis_bytes`. Attachment does not interpret the body or compute its reference point.

When an R2018 solid has SAT text, the writer converts its records to SAB before storing them in AcDs. Binary input stays binary. Use `solid.acis_brep.sat_to_sab` to convert UTF-8 SAT bytes directly. It keeps one decoded record at a time. `solid.acis_brep.write_sab` accepts a parsed model and a flag for ASM BinaryFile4. The tests cover analytic surfaces, coordinates, topology and stream termination. Some spline and procedural subtype conventions remain unverified.

For embedded `ASM BinaryFile4` streams use `solid.acis_brep.parse_asm4(bytes)`. It returns the model and the byte count through the final marker. It checks the reference width, header tolerances, reserved record words, class layouts, nested subtypes and end word. Unsupported classes fail the checked read. Use the general SAB reader to inspect other class layouts.

Start a new stream with `AcisModel.asm4()`. Build records with `AsmClass.record(attribute, move tokens)` and append them with `model.push_asm(move row)`. The result is a zero-based reference. Keep the record order stable. The header record-count word is preserved separately from `model.records.len()`. The checked writer `write_asm4(model)` uses the token sequence, including physical widths in `row.asm_tags`. Leave that array empty to use default widths. A boolean true writes the ASM tag 0x0A and false writes 0x0B.

### Wireframes, materials and revisions

Look up a DWG modeler record by its zero-based `solid3ds` row with `ext.modeler.get_view(i)`. The record includes the display cache, reference point, viewport silhouettes, secondary modeler data, material references and revision fields. A wire keeps its local points and transform separately. Call `wire.position(point)` to apply its scale, basis and translation. The plan plot uses visible cached edges when it cannot draw the body.

R2018 saves keep the cache header and isoline settings. They leave the display points and view-specific silhouettes for the receiving application to rebuild from the body. To create materials with the drawing, call `dwg.writer_ac32.write_solid_materials`. Set each input material's `handle` to the value used in the corresponding modeler bindings. The writer remaps those handles and clears unresolved pointers while keeping array indices and absolute references.

The extended DWG reader loads material definitions once into `ext.modeler_materials`. Each entry pairs the original handle with a `model.objects.Material`. Edit the shared entry to update every binding. The regular R2018 geometry save writes those definitions and reconnects their handles, including procedural textures and the supported material asset records. Supplying a list to `write_solid_materials` replaces the collected definitions for that save.

### Editing surfaces

Use `solid3ds.acis_kind` to distinguish 3DSOLID, REGION, BODY and SURFACE. For a surface, `surface_kind` selects the generic, plane, extruded, lofted, revolved, swept or NURBS class. The base record carries U and V isoline counts. Use `surfaces[surface_index]` for the class data.

`model.surfaces.Data` keeps the transforms in row-major order. The readers transpose them on input and the writers reverse that step. A loft has ordered `profiles`, `guides` and an optional `path` with type code zero when absent. An extrusion, sweep or revolution takes its input from the first profile. A profile keeps the native type, bit count and encoded bytes. For a body profile, `binary` selects SAB or SAT. DWG writes whole bytes for embedded curves. DXF lofts retain the exact bit count.

Call `dwg.dynamic.surface_curve(profile)` to decode a point, line, arc, circle, ellipse, spline, lightweight polyline, ray or construction line. A curve uses world coordinates. `curve.encode_surface(version)` creates a replacement profile. Use `curve.encode_profile(version)` for solid history. An unknown or truncated profile has no decoded curve. Its byte representation remains available on the input. `dwg.dynamic.surface_modeler(profile)` reads a modeler body or a region with inline SAB.

Older drawings can store the actual loft or NURBS construction data behind a generic surface. Pass the result of `doc.surface_record(handle)` for DXF or `objects.xrecord(handle, "ACAD_XREC_ROUNDTRIP")` for DWG to `dwg.ext_entities.surface_round_trip`. It returns the stored kind, isoline counts and construction fields after checking the chunk lengths and trailing bits.

The surface options describe how the shape was built. Editing them leaves the ACIS body unchanged. A save writes the body supplied by the caller.

### Creating a solid

Use a point and positive dimensions in drawing units. The constructors in `solid.acis_brep` return an editable `AcisModel`. The model header identifies Vellum and uses a fixed date for reproducible output.

```blood
let base = model.types.Vec3.zero()
let body = solid.acis_brep.build_cylinder(base, 2.0, 4.0)
let bytes = solid.acis_brep.write_sab(body, false)?
```

| Constructor | Reference point | Dimensions |
| --- | --- | --- |
| `build_box` | Center | Length, width, height |
| `build_wedge` | Right angle of the triangular base | Length, width, height |
| `build_pyramid` | Base center | Square side, height |
| `build_cylinder`, `build_cone` | Base center | Radius, height |
| `build_sphere` | Center | Radius |
| `build_torus` | Center | Major radius, minor radius |

For a closed polyhedron, pass a slice of `Vec3` points and a slice of `Vec<u32>` rings to `build_planar_body`. Each ring contains zero-based indices in counterclockwise order viewed from outside. Omit the repeated closing vertex. The builder rejects invalid indices, degenerate edges, collinear faces and edges used fewer or more than twice. Callers supply planar faces with consistent winding. The builder does not check self-intersections.

### Inspecting and restoring ACIS records

Use `solid.acis_brep.split_bodies` to obtain one model per body. It follows attributes and pointer tokens without crossing body roots. Shared records are copied, ASM headers remain present and local references follow source order. Models with at most one body come back unchanged. See the [interleaved box benchmark](../bench/bodies/README.md).

Use `solid.acis_brep.validate` on a parsed model to list out-of-range references. A missing token index identifies the record attribute. The check uses the record count as the upper bound, so validate dense models. `subtype_index` returns token spans in opening order, skipping references and leaving an empty entry for an unclosed definition. Rebuild the index after editing the model.

`complete_brep_links` fills null vertex-to-edge and edge-to-coedge links from the first matching incidence. It leaves short records and explicit links alone. `completed_for_restore` returns a new model when R7 or later records need analytic limits, edge metadata or body-root ordering. `strip_for_sab` removes non-geometry records except color attributes and remaps the retained records in place. Use it only when discarding the other attributes is intended.

### Exporting SAT

`solid.acis_brep.write_sat` takes an `AcisModel` and returns SAT text. It writes counted strings, restores missing analytic limits and places uncounted body roots first with remapped references. The input stays unchanged.

For older files, call `solid.acis_brep.for_version(mut body, target)` before writing SAT or SAB. The conversion changes the model in place. R2004, R2007 and R2010 target modeler releases 208, 212 and 215 respectively. An already compatible model stays unchanged. Computed surfaces, parameter curves and tolerant topology can require R2010. If the target cannot hold them the operation fails before changing the model.

### Plotting modeler data

`Drawing.open_plot` loads inline SAT and binary solid bodies. The default top view follows face boundaries. It removes repeated projected segments within each body and skips unreadable bodies. Spheres and tori without trim loops get analytic rings. Curved outlines use the drawing chord tolerance with a maximum of 128 segments per ring.

`solid.acis_brep.tessellate_brep` projects planar faces onto a local basis. Loop nesting determines openings and islands regardless of winding or order. Ellipse edges follow stored sweep angles, including major arcs, before the body transform is applied. Invalid trim data can leave a face empty.

SAT and SAB store the placement matrix for row vectors. The reader transposes it into the column-vector `BrepTransform` convention and accepts both numeric fields and a packed ShapeManager string. Tessellation transforms analytic points and applies the inverse transpose to normals. This keeps mirrored and sheared spheres, tori and elliptical cylinders aligned with their outlines.

A cylinder or cone can have openings across its angular seam. The tessellator sweeps sampled loops in angle and height, then evaluates the analytic radius and normal for each strip. A collapsed loop, an inconsistent sweep or a face with over 524,288 strips falls back to the angular and height bounds. Curves without a sampler use endpoint chords.

For spherical trims, a stereographic projection moves the longitude seam and poles out of the triangulation. Oriented circular boundaries distinguish a cap from its complement. The tessellator keeps the sampled edge chords fixed and shares new interior midpoints between neighboring triangles. Refinement stops at the chord error for the requested angular resolution, 16 passes or 16,384 vertices.

On a torus, the tessellator unwraps turns around both the axis and the tube. It aligns nested loops across either seam and joins two winding rings along a cut that avoids openings. It uses face direction to distinguish opposite half bands. Ambiguous winding or invalid data falls back to angular bounds.

For a 2D polygon, call `model.tin.triangulate_xy(points, starts)` with unclosed rings of XY points and their first indices beginning at zero. Use simple, nonintersecting rings. The result indexes the original points in counterclockwise order.

Set `scene.visual_style` before `Drawing.compile_into` to request fills. The shaded view uses front-facing mesh triangles and falls back to outlines when no triangle projects. Block instances use the same placement and color rules as linework. These are planar projections. They do not resolve occlusion between bodies, and views of tilted tori use approximate rings.

### Viewport rendering

The DWG reader numbers viewports independently on each layout. The first viewport in the layout list owns the paper boundary, even when its handle comes last. The active viewport is a fallback when the list is missing. On R2004 and newer layouts without either link, authored windows begin at 2. IDs above 32767 remain unassigned.

DXF group 68 preserves stacking order and off-screen windows alongside group 90. Sheets skip zero and negative display states. When converting to DWG, a zero state without the always-enabled flag sets the viewport off bit. A parked window can be visible again on a different display.

Each orthographic window projects geometry along its view direction. The target, display center, view height and twist position the result on paper. Set `scene.collect_representations` before compiling your own model for a sheet. This keeps elevations for strokes, faces, curves, meshes, text and block members. The sheet compiler does this automatically. Clipped inserts, image stamps and flat symbol overlays still use the plan view.

Solid modeler faces and wires retain their world coordinates until they reach the paper window. The renderer selects front faces there, drops edges that project to a point and draws coincident edges once per body. This also works with mirrored blocks and cached wireframes. Analytic outlines on untrimmed spheres and tori still use the plan direction.

A layout uses each viewport’s saved render mode. Wireframe modes draw the solid edges. Flat and Gouraud modes select projected front faces, with edges for modes 5 and 6. Hidden mode uses background fills and edges. Mixed sheets compile one shared model and select the geometry per window. The planar renderer does not compute per-pixel lighting or a depth buffer.

`plot.sheet.VisualStylePreset.from_name` recognizes the 14 standard styles and their alternate spellings. `VisualStyleConfig.from_preset` resolves the face, edge, lighting, opacity and visibility settings. `from_fields` accepts the corresponding custom style fields. The resolved flags describe the requested appearance. Individual export formats support different subsets.

Saved viewport style handles take precedence over numeric render modes when the referenced display settings are available. Model-space SVG, PNG and PDF exports select the active VPORT. Set `scene.use_active_style` to use this selection with `Drawing.compile_into`. The extended reader indexes display settings in `visual_styles` by object handle. The DXF writer retains the source VISUALSTYLE record, including properties outside the plotting subset.

### Entity and layer appearance

Look up an entity by handle in `doc.appearance.values` for standard geometry or `ext.appearance.values` for extended geometry. Entries store a material mode, target handle and shadow flags. A missing entry means ByLayer with normal shadow casting and reception. DWG readers preserve the four material modes in order from zero to three as ByLayer, ByBlock, Global and an explicit handle. Layers expose `material_handle`.

Modern DXF stores explicit material references in group 347 and shadow flags in group 284. A reference alone does not create a material definition. Use an extended document to retain its source objects.

R2018 saves remap material handles for layers, ordinary entities, extended entities and modeler slots through the same definitions. Use the extended reader and writer to keep those definitions together. A missing explicit target falls back to ByLayer and keeps its shadow flags. The extended writer buffers the geometry stream while assigning handles when extended entities have appearance overrides.

Use `ExtendedDxfDoc.into_geometry(move doc)` when preparing an R2018 drawing. It gathers MATERIAL definitions, including supported extension records, before moving the geometry. The CLI does this for DWG conversion. Going the other way, `dxf.writer.write_dwg_geometry` rebuilds the ACAD_MATERIAL dictionary in modern DXF. ByBlock uses the named ByBlock definition if present. Global and ByBlock without a definition have no explicit DXF target. Group 284 still carries the shadow flags.

## DWG mesh limits

`dwg.ext_entities.read_with_mesh_budget` takes a `MeshFaceBudget` per mesh. The two limits count whole faces and their vertex indices. Skipping a face leaves room for smaller faces later. A mesh with omitted faces has `faces_truncated` set. Its edges, creases and override option are still read.

`MeshFaceBudget.from_system()` reads Linux memory counters once per opening. It uses the smaller of one eighth of installed memory and one quarter of available memory, allowing 240 bytes per face and 48 per index. It uses the available counter alone when only one is known. The floor and fallback on systems without `/proc/meminfo` are 250,000 faces and 1,000,000 indices. Set either field directly to override it. Use `from_host_memory(total, available)` to supply byte counts from a sandbox.

The CLI applies the system budget to DWG plotting and extended conversion and stops if it would drop faces. The in-memory `Drawing.open_plot` and `read_dwg_extended_entities` paths use the record length without a separate face budget. Call `Drawing.open_plot_with_budget` to set limits without reading host files.

## Custom DWG records

Open a `dwg.lazy.DwgIndex` and call `dwg.filer.read(index, handle)` for an R2010 or later custom class. Edit the returned fields, texts or references and pass the records to `dwg.filer.patch(bytes, edits)`. The writer checks the original class and handle. It refuses edits where byte alignment would introduce another reference. Keep the original drawing for recovery.

The generic reader recognizes named prefixes for Vehicle Tracking, spatial indexes, IDW, Map resources and DM classes. It infers the remaining bit, integer and double boundaries with a minimum-cost parse. A read succeeds only if re-encoding reproduces the entire body and handle bit count. Several interpretations can have the same bytes. Use a class-specific reader when the meaning of a field matters.

For a raw record use `dwg.filer.decode` and `dwg.filer.encode` with the body after the size headers and before the CRC. The handle bit count includes the final padding. The low-level writer preserves the original common data and appends the supplied tail bits before byte alignment. A longer tail can decode as an extra reference.

## Built-in stroke font

Vellum uses Acadrust Stroke for built-in lettering. The cap height is 72 units and the descender is 20 units. The 202 glyphs include distinct lowercase letters, accented forms, fractions and engineering symbols. The digits have equal advances. Use `plot.shx.builtin_shx()` for a compiled shapes 1.0 font or `plot.shx.builtin_shp()` for its text source.

The renderer stores 277 distinct paths. The glyph table gives each character its path range and advance. Printable ASCII has a direct index. Other code points use a presence mask and a population count within a 64-code block. Horizontal text scales the precomputed bounds. Rotated text computes bounds from transformed strokes. See the [Linux lettering benchmark](../bench/lettering/README.md).

## Dimension associations

R2018 output uses the dimension and entity handles in `ExtendedEntities.dimension_links` to rebuild extension dictionaries, DIMASSOC objects and reactors. Use `model.assoc.Dimension.empty`, `model.assoc.snap` and `retarget` to prepare links before writing. A dimension owns one association with up to four active slots. The writer remaps source handles and coalesces repeated references to the same geometry. Missing targets and invalid chains fail the write. The geometry reader also imports DIMASSOC records from DWG and DXF. Text and binary DXF export rebuild these links for targets in the core drawing. A missing dimension or target fails conversion. Retargeting leaves the dimension picture unchanged.

## Modeler parts

`solid.acis_brep.read_body(geometry, row)` reads the SAT text or SAB bytes of a solid, body, surface or region. `solid.acis_brep.explode(geometry, row, limit)` returns a document of curves and an extended collection of face records. It returns `.None` if the input is unsupported or the number of parts exceeds the limit.

A 3DSOLID, BODY or PLANESURFACE produces detached first-loop wires in `parts.extended`. Planar faces become REGION records and curved faces become generic SURFACE records. Each wire follows the oriented edges in world coordinates. A wire describes the boundary only. It carries no editable ACIS body or inner loops.

A REGION produces LINE, CIRCLE and ELLIPSE entities in `parts.curves`. Cached wire segments take precedence. A wire with three or more points closes automatically. For regions without cached wires the reader walks every loop, including holes, and applies the body placement. A collapsed apex contributes no edge.

A B-spline edge in a REGION becomes a SPLINE in `parts.extended`. A complete span retains its knots, control points and weights. A trimmed span uses 33 fit points. Shared ACIS curve definitions resolve through the subtype index. Surface trimming and outline plots sample the same definitions, including reversed edges. The evaluator lives in `model.spline.evaluate`. The existing `edit.geom.eval_nurbs_point` entry point delegates to it.

## Leader parts

Call `edit.leaders.explode(geometry, .Leader(row), .Native, limit)` or select `.MultiLeader(row)`. A bad row, a broken vertex reference or an output above the entity limit returns `.None`. The returned `Parts.doc` holds ordinary entities. `Parts.geometry` holds splines, with their zero-based positions in the combined sequence in `spline_positions`. Assign handles before inserting parts into a drawing.

Native mode makes a LEADER into a hook-aware polyline or spline with a separate solid arrow. It outlines MULTILEADER arrows as closed polylines and omits the landings. Use `.Flatten` for individual LEADER segments or a MULTILEADER with solid arrows and one landing per root. Both modes respect branch breaks and preserve the text as MTEXT. A referenced custom arrowhead or annotation block needs the drawing's block table and is omitted.

## Editing from the command line

`vellum edit in.dwg out.dxf move 10 0 --layer WALL` changes a selection and leaves the rest alone. Operations are `move`, `copy`, `rotate`, `rotate3d`, `mirror`, `scale`, `explode` and `delete`. The selection is a list of `--handle` values, or everything matching `--layer` and `--kind`. The answer is JSON with each old handle and the handles that now hold its geometry. `explode` takes lightweight and 2D or 3D polylines, solids, 3D faces, MTEXT, inserts without attributes or arrays, multilines, wipeouts and helixes, which become their spline.

A DXF is edited as text. Only the groups an operation changes are rewritten, so linetypes, extended data and records Vellum does not model stay byte for byte, and new handles move `$HANDSEED` forward. Changed numbers are written with every digit they need. Extended data follows the edit as AutoCAD defines it: a world position (1011) moves with the entity, a world displacement (1012) is scaled, rotated and mirrored, a world direction (1013) is rotated and mirrored, and a distance (1041) or scale factor (1042) is scaled. A deleted or exploded entity takes the objects its extension dictionary owns with it. In a DXF output a copy gets its own copy of them. A DWG input is first converted to DXF exactly as `convert` does, and is refused when that conversion would lose a record.

An R2004, R2010, R2013 or R2018 DWG input can be written back as DWG with `move`, `copy`, `rotate`, `rotate3d`, `mirror`, `scale`, `delete` and `explode`. The drawing is not written again from the model. Vellum changes the object records of the selection, the block records that list copied or deleted entities, the handle map and, for a copy, `$HANDSEED`. A changed record keeps its handle. A copy takes a new handle after the last one, without the reactors and extension dictionary of its source. Extended data and the objects of a deleted entity are treated as in a DXF. Every other record keeps its bytes. A record that grew is appended to the object section and its old bytes are cleared, so only the pages that changed are compressed again.

Lines, circles, arcs, points, ellipses, lightweight polylines, 2D and 3D polylines with their vertices, TEXT, MTEXT, inserts with their attributes, hatches, leaders, dimensions, solids, traces, 3D faces, rays, construction lines and splines can be rewritten. A copied hatch is no longer tied to the objects it was drawn from. A moved or rotated dimension takes the entities of its picture block with it, in DXF and in DWG. Any entity can be deleted. `explode` writes DWG for inserts, lightweight polylines, solids and 3D faces. Their parts keep the common properties of the source, and block members on layer `0` or set ByBlock take them from the insert. The result is read back and every entity has to match the DXF result of the same edit, or nothing is written. R2007, drawings older than R2004 and the other explosions need a DXF output.

Anything that cannot be changed faithfully is refused with its handle before a file is touched. That includes tables, whose drawn pictures would not follow, a dimension for anything but `move`, `rotate` and `delete`, or one whose picture block is shared or missing, arc length and jogged radius dimensions in a DWG output, a layout viewport for anything but `move` and `delete`, text with its own extrusion or thickness, MTEXT in columns and MPOLYGON.

An annotative object keeps a position for each scale. In a DWG output `move`, `rotate` and `scale` change those positions together with the entity. `mirror`, `rotate3d` and `copy` of an annotative object are refused, as is an annotative dimension or multileader context. It can still be deleted. A DXF input edited into a DXF keeps the old positions for the other scales.

A spline given only by fit points, as many programs write it, turns with its fit points and tangents and is not given control points.

## Linetypes in plots

Plots cut lines, circles, arcs, ellipses, splines, helixes and 2D and 3D polylines to their linetype. The pattern runs across polyline vertices and is scaled by `$LTSCALE`. A block member on layer `0` or with a ByBlock linetype takes the linetype of its insert. A linetype or linetype scale set on one entity applies to DWG, text DXF and binary DXF input. Text and shapes inside a linetype are drawn on straight lines only. `PSLTSCALE` is applied per viewport in layouts.
