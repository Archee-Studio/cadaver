# Files

| Format | Reads | Writes |
| --- | --- | --- |
| DWG | R10 to R2018 | `convert`: R12, R2000, R2004, R2007, R2010, R2013, R2018. `edit`: in place on R2004, R2010, R2013 and R2018 |
| DXF | R12 to R2018, text and binary | text and binary, and R12 |

[Known limits](release.md#known-limits) lists what a save can lose. See also [plotting](plot.md), [records and library calls](entities.md), [solids](solids.md) and [DXF](dxf.md).

- A drawing is untrusted. Every length and count in a file is checked against the file before it is used.
- A change should touch only what was asked, and a record Cadaver does not know should be kept where the output has a place for it.
- A damaged drawing is refused by the ordinary commands or opens in part. `recover` reads as far as it can, with a list of what was lost.
- When a file and its written specification disagree, the file made by the original program wins, and the reason goes in this folder.

The CLI requires a recognizable drawing header. Text DXF can start with a UTF-8 byte order mark or group 999 comments, followed by a named section or the EOF record. Group 999 comments may also appear between a SECTION marker and its name.

## Damaged drawings

`cadaver recover IN OUT [FORMAT]` reads what is left of a damaged DWG or DXF and writes a new drawing. The format follows the name of `OUT`: `.dwg` gives R2018 DWG, anything else text DXF, and `FORMAT` takes any name `convert` does. It prints a JSON report with what was damaged, how many objects were read, what was lost by kind and what was rebuilt. A partial result always comes with a warning line. An undamaged drawing goes through the same path as `convert` and the report says it is complete.

Only whole records are kept. In DWG every object carries a checksum, so an object with a wrong one is dropped and never guessed. When the handle map is damaged, objects are found by scanning, and how many were lost cannot be known. For R2004, R2010, R2013 and R2018 the data pages are found by their headers when the page map is gone. A polyline with a lost vertex, a block reference whose block is lost and an entity whose block is lost are left out whole. An entity whose layer is lost moves to layer 0, and lost styles read as their defaults.

Text DXF has no checksums. Recovery accepts a leading UTF-8 byte order mark and the full signed 64-bit range for groups 160 to 169. Boolean groups 290 to 299 must contain 0 or 1. Recovery reports missing section and table endings, unmatched endings and missing table starts. Records with a broken group code, a number that does not parse or unreadable bytes are dropped, and so is the last record of a cut file. A byte changed into another valid byte cannot be noticed there, nor in R10, so the report says `"checksums":false` for both.

An R2007 drawing whose section map is damaged cannot be recovered, because nothing else says where its data is. R10 has no checksums, so only a cut file is handled there. For an intact R10 to R12 DWG, `objects_read` counts decoded entities.

## Password protected drawings

`convert`, `render-png`, `query`, `audit` and `edit` open a password protected R2004, R2010, R2013 or R2018 DWG with `--password-file PATH`, or `--password-file -` for standard input. The first line is the password. It is never read from the command line, printed or written to a file. A wrong password stops the command. There is no recovery and no other way in.

A converted or edited drawing has no password, and `convert` and `edit` say so. `edit` writes such a drawing as DXF only. Password protected R2007 drawings, `patch-dwg` on protected drawings and saving with a password are not supported.

The layout follows acadrust: RC4 on each page marked as encrypted, with a key from the MD5 of the upper case password in UTF-16, checked against the `AcDb:Security` section. It has been tested with drawings that Cadaver encrypts in its own tests, not yet with one encrypted by AutoCAD.

## Saving and converting

The `convert` targets `dwg-ac15`, `dwg-ac18`, `dwg-ac21`, `dwg-ac24`, `dwg-ac27` and `dwg-ac32` write R2000, R2004, R2007, R2010, R2013 and R2018. From Blood, `dwg.write.encode(drawing, extended, .AC1032)` (or `.AC1024`, `.AC1027`) saves with named block geometry, and `dwg.write.encode_parallel` parallelizes multi-core encoding across the task pool.

The R10 DWG reader accepts AC1006 drawings with 158 or 160 header variables. It follows relocation records and assigns handles when the file omits them. An unknown numeric DWG signature returns an error.

R10 and R12 DWG conversion decodes polylines with their vertices and faces, block attributes and their definitions, dimensions, shapes and paper viewports with their `ACAD/MVIEW` view. `cadaver convert` writes these drawings as R2018 DWG or R2000 DXF. R2000 DXF keeps block contents and attributes, which the R12 writer behind `Drawing.save_dxf_full` cannot hold for every one of these records. A shape without a bound SHX file takes its number as its DXF name. Converting an R12 text DXF to text DXF writes the source unchanged.

DWG output from R2000 to R2018 keeps the handle of every entity, table record, block record, layout and named object that has one, when it is valid and no other record holds it. A duplicate or zero handle gets a new one. Records that Cadaver adds take handles after the largest one, and `HANDSEED` follows. Where the source uses one of the writer's standard numbers for something else, the standard record moves. Extension dictionaries, and objects that Cadaver does not read, do not keep their numbers. R12 output and DXF output number records as before.

A conversion that writes a drawing names what it left out. When a record of the source has no place in the output, `cadaver convert` prints a warning with each type and count and adds the same counts to its JSON under `not_written`. The output is still written. An entity of a DWG that names a block whose header does not list it is not part of the block: it is left out and counted as `UNLISTED_ENTITY`, and the recovery report names it too. DXF and R2018 DWG keep every entity in its model space, paper layout or block, together with the layout names and tab order. The R2000, R2004 and R2007 DWG writers keep the same spaces, layouts, blocks and attributes as R2018. They keep OLE objects. They leave out tables, lights, underlays, point clouds and the other record types that only the R2018 writer encodes, and count them. Solids, regions and bodies are kept too, as SAT text in R2000 and R2004. R2000 has no field for a true color or a gradient: the record holds the nearest index color, and the true color of an entity, a layer or a gradient is stored beside it the way AutoCAD stores it, so it comes back on reading. A multiline attribute below R2018 shows its first line in the record and keeps all lines in `ACAD_MLATT`. R2000 to R2007 output does not carry materials of its own. A conversion from DWG to R2000 or later also counts, under `not_written`, the groups, scales, materials, visual styles, multiline styles, table styles, multileader styles, plot settings, view styles and color book entries that the output has no record of. A DWG written from a DWG or DXF drawing keeps the extended data of entities and table records, their extension dictionaries with the dictionaries and records in them, those of the other objects it writes, such as material maps, and the custom entries of the named object dictionary. From a DWG source it also keeps the drawing variables and the scale list. When the source is a DWG of the same version, R2004 or later, other objects under those dictionaries are copied as they were stored, with their class. From a DXF drawing, or a DWG of another version from R2000, the associative and dynamic block records among them are built again in the form of the target version, and so are annotation context records, apart from those of hatches and multileaders, and from a DWG also those of dimensions. The draw order of a block is kept. References follow the handles of the output. A reference to a record that is not written is cleared, and a record that cannot be kept is counted. An entity of a DWG whose type Cadaver does not read is copied as it was stored into a DWG of the same version. A DWG of another version from R2000, or a DXF, holds it as an `ACAD_PROXY_ENTITY` with its class, picture and data. R12 output leaves it out and counts it. An object nobody reads, such as the settings of AutoCAD Mechanical, goes into a DWG of another version as an `ACAD_PROXY_OBJECT` with its class and data, and stays itself in the same version, with a reference to a missing record cleared. Fields and other objects of AutoCAD itself are not written that way: those without a form in the output are left out and counted. An `ACAD_PROXY_OBJECT` of a DWG, or one of a DXF with binary data, keeps its class in every DWG from R2000. Render settings, page setups, cell style maps and other AutoCAD objects are left out of another version and counted. DXF written from a DWG keeps the dictionaries of the named object dictionary and of entities and table records, with their records, drawing variables, scales, groups, draw order, plot style names and annotation context records, apart from those of hatches and multileaders. It does not yet write visual, table, multiline or multileader styles there, or associative and dynamic block records. DXF output and DXF input are not counted this way. When the output format has no record for a type, `cadaver convert` writes the nearest thing it has and counts it under `converted` in the JSON output, with the old and new kind in the name.

| Source | R2000 to R2007 DWG | R12 DWG and R12 DXF |
| --- | --- | --- |
| Multileader, multiline | kept | block of lines, solids, text and its arrow and content blocks |
| Tolerance | kept | block of lines and text |
| Custom entity | kept as a proxy | block of the lines, arcs, circles, fills and text in its stored picture |
| Mesh | kept | polyface mesh, or a block of faces when it is too large |
| Helix | kept | polyline |
| Lightweight polyline | kept | polyline with its bulges and widths |
| Spline, ellipse | kept | polyline |
| Ray, construction line | kept | line that ends at the edge of the drawing |
| MTEXT | kept, in R2000 with its background as extended data | one TEXT for each line |
| Hatch, MPOLYGON, wipeout, leader | kept or counted as lost | block of lines and solids, and the arrow block of a leader |
| Solid, region, body, surface | kept, or counted as lost when the older release has no form for its geometry | block of its edges |
| Table | counted as lost | its picture block, or lines and text |

R12 holds 2D and 3D polylines, meshes, polyface meshes, dimensions with a picture block, viewports, attributes, attribute definitions and the linetype of an entity. It has no lineweight, transparency or true color, and a picture is counted as lost. A linetype scale becomes a linetype of its own with scaled dashes. It has one paper space: entities of any other layout move to a block named `LAYOUT_n`, and their viewports are counted as lost. An invisible entity moves to the layer `INVISIBLE`, which is off. Block names that R12 would make equal get a number. A dimension without a picture gets one. When none can be built it becomes a block of lines and text. A custom entity without a stored picture, and a multileader with no line or text, are counted as lost. R12 has no mark for a layer that does not plot, but it never plots `DEFPOINTS`, so entities of such a layer move there and keep their color and linetype. R12 cannot mask either: the parts of lines, arcs, circles and lightweight polylines under a wipeout or a text background move to `DEFPOINTS` too. The contents of a block insert under a mask stay visible. R12 DWG and R12 DXF compare the entity count of the written file with the source and report any shortfall as `ENTITY`.

A table in a drawing older than R2004 is read as an insert of its picture block, with the same handle. Its cells are not read. R2000 layouts do not list their viewports. R13 and R14 DWG paper viewports take their view from the same `ACAD/MVIEW` data. Frozen layers, snap and grid spacing and the circle sides of such a view are not carried.

R2000 layouts do not list their viewports. R13 and R14 paper viewports take their view from the `ACAD/MVIEW` data. Frozen layers, snap and grid spacing and the circle sides of such a view are not carried. A drawing read from R12 or older gets the page defaults for its Model and Layout1 layouts, and DXF and R2000 or later DWG output carry them. R12 DXF can omit handles and block records. Import restores block ownership, assigns missing handles and reserves the next free one, keeping larger explicit seeds.

`dxf-binary` writes binary DXF. Extended entity serialization covers the fields in the model; complex leader contexts, table styles, mesh property overrides and multiline formatting can hold more.

A text DXF written from a text DXF keeps the extended data and the extension dictionary of each entity and table record, with the dictionaries, records and draw order it owns. References follow a table record or named object that takes a new handle, and a proxy keeps its class. Persistent reactors, such as the group, hatch, leader or dimension link that follows an entity, stay when their target is written. A reference that cannot be kept is removed, so no entity names a missing dictionary. Entries of the named object dictionary are kept when they hold only dictionaries, records, styles, proxies, and image or underlay definitions.

An R2018 DWG written from an R2018 DWG with no solids keeps the data store section `AcDb:AcDsPrototype_1b` byte for byte. With solids, the section is built from them.

R2018 output rebuilds dimension associations (`Entities.dimension_links`) and remaps them to the new handles. A link without its dimension or target, or with a number that is not finite, is left out and the drawing is still written. A snap on a line without length may hold no usable position along it; it is written as the start of the line. See [records](entities.md#dimensions).

## Properties an entity sets for itself

An entity can override its linetype, linetype scale, colour book name and transparency. `CadDocument.appearance.styles` and `Entities.appearance.styles` hold only these exceptions, by handle, and an entity without a handle keeps none. Line weight, thickness, colour and visibility stay in the entity rows.

The DWG readers from R2000 on, the R10 to R12 reader for linetypes, and both DXF readers fill them.

| Output | Keeps |
| --- | --- |
| DXF, R2018 DWG | all, but R2018 DWG drops colour book names |
| R2004, R2007 DWG | linetype, scale and transparency |
| R2000 DWG | linetype and scale |
| R12 DWG and DXF | linetype |

Reading a book colour from DWG keeps the nearest index colour, not the true colour or the name. Plot style names on single entities are not kept. Edits that copy an entity do not copy these overrides yet.

## Thumbnails and drawing information

`cadaver thumbnail plan.dwg image.bin` reads the header and preview container without decoding entities. It writes the stored payload and reports `dib`, `png` or `wmf` and the byte count. DIB data has no BMP file header. A missing or invalid preview returns a nonzero exit code and writes nothing. In Blood use `dwg.preview.read` or `CadDocument.preview`. R2000, R2004, R2007 and R2018 saves keep the image. Editing does not regenerate it; clear the field to remove a stale one.

`CadDocument.summary_info` holds the eight built-in text properties and an ordered list of custom name and value pairs; repeated names keep their order. R2004 uses the drawing code page and Unicode escapes, R2007 and R2018 use UTF-16. A save writes at most 65,535 nonempty pairs, each string with a 16-bit length including its terminator. Summary timestamps are not restored.

`CadDocument.file_dependencies` holds `AcDb:FileDepList`. R2004, R2007 and R2018 saves keep the feature name, file name, stored path, identifiers, timestamp in seconds since 1980, byte count, graphics flag and reference count. Paths are metadata and nothing opens them. A malformed section leaves the list empty, expanded feature names have a 64 MiB budget, and `dwg.dependencies.read` tells an invalid list from an empty one.

`CadDocument.code_page` selects the text encoding for R2000 and R2004 DWG, for example `ANSI_932` or `DOS850`. Set it before writing. It applies to drawing text, symbol names, registered applications, linetype labels, summary and dependency records, with Unicode escapes for characters it cannot hold. Pre-R2000 DWG uses Windows-1252 for the ASCII and UTF-8 indices, as acadrust does. R2007 and newer store Unicode.

## DWG mesh limits

`dwg.extended.read_bounded` takes a `MeshBudget` per mesh, which limits whole faces and their vertex indices. Skipping a face leaves room for smaller ones later. A mesh with omitted faces has `faces_truncated` set; its edges, creases and override option are still read.

`MeshBudget.from_system()` reads Linux memory counters once per opening. It takes the smaller of one eighth of installed and one quarter of available memory, allowing 240 bytes per face and 48 per index, or the available figure alone when only that is known. Without `/proc/meminfo` the figures are 250,000 faces and 1,000,000 indices, which are also the floor. Set either field to override, or use `from_memory(total, available)` in a sandbox.

The CLI applies the system budget to DWG plotting and extended conversion and stops if it would drop faces. `Drawing.open_plot` and `read` use the record length without a separate budget. `Drawing.open_plot_with_budget` sets limits without reading host files.

## Mesh interchange

`solid.gltf.read_scene` takes JSON and a list of resources keyed by exact URI. Supply external buffers explicitly. Embedded base64 buffers need no resources. The result contains geometry in mesh coordinates, primitive ranges and metallic, roughness and base color factors. It applies no textures or node transforms.

Use `read_assembly(data, resources)` or `read_glb(data)` for static scenes. The result stores each mesh once in `source`, lists instances in parent-first order in `nodes` and supplies column-major world matrices in `world`. Call `flatten(max_triangles)` to expand instances into world coordinates. It transforms normals and reverses winding for reflected instances. The triangle budget applies to the expanded scene.

`solid.gltf.write_assembly` takes meshes and instances in parent-first order. Multiple instances can share a mesh. It removes zero-area triangles, welds corners that have identical positions and normals, and flips triangles that face away from their supplied normals. Each primitive uses at most 65,535 vertices.

For drawing geometry use `solid.gltf.Builder` with `Settings`. Each call to `fill` takes triangle corners in drawing coordinates, one normal per corner or an empty slice for planar faces, and a `Paint`. The writer subtracts the insertion base before rounding to single precision. It converts drawing units to metres with Y up. Unknown units default to millimetres. The reported bounds use drawing axes in millimetres relative to the base.

`cadaver export-glb input.dwg model.glb` exports model-space 3DFACE, MESH, polyface and polygon grids, and supported modeler faces. Block placement uses the insertion base, array spacing and parent transforms. Material colors follow the effective layer and ByBlock inheritance. Paper geometry and 2D SOLID and TRACE fills are omitted. Empty models produce a JSON-only GLB. The command reports dropped geometry separately from degenerate triangles. `cadaver convert` with `glb` writes the same faces as the mesh output described below.

Call `Drawing.open_plot` and `Drawing.export_model` for the same result in Blood. For the earlier raw solid-table export including 2D fills, use `cadaver convert input.dxf model.glb glb-raw` or `Drawing.export_glb`. Spatial clipping, material names from drawing XDATA and external references are outside this export path.

`finish` produces a GLB and counts for triangles, vertices, materials, degenerate triangles and rejected fills. An optional gap limit applies to fills with normals in drawing units. Materials group by layer, RGB and opacity or by application and material tag. Each primitive shares vertices only where position, normal and projected texture coordinates agree. Index width grows to 32 bits after 65,535 vertices.

### Mesh files into drawings

`cadaver convert part.stl part.dxf dxf` reads STL (ASCII or binary), OBJ with its material libraries, glTF, GLB, COLLADA and FBX (ASCII or binary) and writes MESH entities. The output is one of `dxf`, `dxf-binary`, `dwg-ac32`, `svg`, `pdf` or `png`. In Blood, call `solid.scene.from_stl`, `from_obj`, `from_gltf`, `from_collada` or `from_fbx`, then `to_document` and `Drawing.from_import`. `obj_libraries` and `gltf_files` name the side files to supply. A side file must sit in or below the folder of the input.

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

Cadaver refuses a file that acadrust reads in part: a face that names a missing vertex, a cyclic glTF or FBX hierarchy, an out-of-range glTF node, a buffer that ends early, or XML that is cut off or nested past 256 elements. A scene stops at four million triangles. A COLLADA `polygons` element keeps every `p` polygon, and unknown elements inside a `node` are skipped whole. COLLADA transforms multiply in document order, as the [specification](https://www.khronos.org/files/collada_spec_1_4.pdf) requires, so the last one listed reaches the points first. acadrust 0.6.9 multiplies them the other way and places a node with several transforms differently.

### Mesh output

`cadaver convert input part.glb glb` writes mesh output from a drawing or a mesh file. The targets are `glb`, `gltf` with a `.bin` beside it, `fbx` (binary 7.4, which Blender opens), `fbx-ascii`, `obj` with a `.mtl` beside it, `dae` and `stl` (binary).

| Target | Unit | Up axis |
| --- | --- | --- |
| `glb`, `gltf` | metres | Y |
| `fbx`, `dae` | millimetres, stated in the file | Z, stated in the file |
| `obj`, `stl` | millimetres | Z |

A mesh file keeps its node names, hierarchy, materials, normals and texture coordinates as far as the target can hold them. OBJ and STL have no hierarchy, so each placed mesh is written in world space. STL keeps triangles alone. Textures, skins and animations are not converted.

A drawing gives the faces of the GLB model export as one object per block name used by a model-space insert, and one per layer for the rest, with layer colors and normals. acadrust makes one object per insert. A drawing with more than 128 such block names gets objects per layer only, with a warning. Each block name costs one more pass over the drawing. A drawing with no faces is refused.

In Blood, build a `solid.scene.Scene` with a mesh reader or with `from_blocks`, then call `write_glb`, `write_gltf`, `write_binary_fbx`, `write_fbx` (ASCII), `write_obj`, `write_collada` or `write_stl`.

## Editing from the command line

`cadaver edit in.dwg out.dxf move 10 0 --layer WALL` changes a selection and leaves the rest alone. Operations are `move`, `copy`, `rotate`, `rotate3d`, `mirror`, `scale`, `explode` and `delete`. The selection is a list of `--handle` values, or everything matching `--layer` and `--kind`. The answer is JSON with each old handle and the handles that now hold its geometry. `explode` takes lightweight and 2D or 3D polylines, solids, 3D faces, MTEXT, inserts without attributes or arrays, multilines, wipeouts, circles, splines, ellipses, helixes, patterned hatches, meshes, polyface and polygon meshes, leaders, multileaders and dimensions. Ellipses and helixes become a spline, and a dimension becomes the entities of its picture block.

A DXF is edited as text. Only the groups an operation changes are rewritten, so linetypes, extended data and records Cadaver does not model stay byte for byte, and new handles move `$HANDSEED` forward. Changed numbers are written with every digit they need. Extended data follows the edit as AutoCAD defines it: a world position (1011) moves with the entity, a world displacement (1012) is scaled, rotated and mirrored, a world direction (1013) is rotated and mirrored, and a distance (1041) or scale factor (1042) is scaled. A deleted or exploded entity takes the objects its extension dictionary owns with it. In a DXF output a copy gets its own copy of them. A DWG input is first converted to DXF exactly as `convert` does, and is refused when that conversion would lose a record.

An R2004, R2010, R2013 or R2018 DWG input can be written back as DWG with `move`, `copy`, `rotate`, `rotate3d`, `mirror`, `scale`, `delete` and `explode`. The drawing is not written again from the model. Cadaver changes the object records of the selection, the block records that list copied or deleted entities, the handle map and, for a copy, `$HANDSEED`. A changed record keeps its handle. A copy takes a new handle after the last one, without the reactors and extension dictionary of its source. Extended data and the objects of a deleted entity are treated as in a DXF. Every other record keeps its bytes. A record that grew is appended to the object section and its old bytes are cleared, so only the pages that changed are compressed again.

Lines, circles, arcs, points, ellipses, lightweight polylines, 2D and 3D polylines with their vertices, TEXT, MTEXT, inserts with their attributes, hatches, leaders, dimensions, solids, traces, 3D faces, rays, construction lines and splines can be rewritten. A copied hatch is no longer tied to the objects it was drawn from. A moved or rotated dimension takes the entities of its picture block with it, in DXF and in DWG. Any entity can be deleted. `explode` writes DWG for inserts, lightweight polylines, solids and 3D faces. Their parts keep the common properties of the source, and block members on layer `0` or set ByBlock take them from the insert. The result is read back and every entity has to match the DXF result of the same edit, or nothing is written. R2007, drawings older than R2004 and the other explosions need a DXF output.

Anything that cannot be changed faithfully is refused with its handle before a file is touched. That includes tables, whose drawn pictures would not follow, a dimension for anything but `move`, `rotate` and `delete`, or one whose picture block is shared or missing, arc length and jogged radius dimensions in a DWG output, a layout viewport for anything but `move` and `delete`, text with its own extrusion or thickness, MTEXT in columns and MPOLYGON.

An annotative object keeps a position for each scale. In a DWG output `move`, `rotate` and `scale` change those positions together with the entity. `mirror`, `rotate3d` and `copy` of an annotative object are refused, as is an annotative dimension or multileader context. It can still be deleted. A DXF input edited into a DXF keeps the old positions for the other scales.

A spline given only by fit points, as many programs write it, turns with its fit points and tangents and is not given control points.
