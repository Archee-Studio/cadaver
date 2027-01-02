# Files

Cadaver reads, writes and edits these DWG releases. The input selects the reader. Use a target only when converting. A DWG edit keeps the input release and [refuses changes it cannot preserve](#editing-from-the-command-line).

| Release | File header | Conversion target |
| --- | --- | --- |
| R10 | AC1006 | `dwg-r10` |
| R11, R12 | AC1009 | `dwg-r11`, `dwg-r12` |
| R13, R14 | AC1012, AC1014 | `dwg-r13`, `dwg-r14` |
| 2000, 2004, 2007 | AC1015, AC1018, AC1021 | `dwg-ac15`, `dwg-ac18`, `dwg-ac21` |
| 2010, 2013, 2018 | AC1024, AC1027, AC1032 | `dwg-ac24`, `dwg-ac27`, `dwg-ac32` |

R11 and R12 share a signature. Their writers emit 204 and 205 header variables respectively. R10 output omits viewports and extended data and flattens paper space. R13 and R14 DWG keep dimensions as drawn. The CLI reports omitted associativity links under `DIMASSOC`. AutoCAD renumbers anonymous dimension blocks on open.

DXF reads text and binary from R12 through R2018. Use `dxf` for text, `dxf-binary` for binary, `dxf-delta` for source edits or `dxf-r12` for legacy text. R12 omits newer style fields, including font metadata and annotation markers.

[Known limits](../dev/release.md#known-limits) lists what a save can lose. See also [plotting](plot.md), [records and library calls](../model/entities.md), [solids](../model/solids.md) and [DXF](dxf.md).

Start with `cadaver parity plan.dwg` for the version, entity counts and bounds. A damaged file can open in part. Use [recovery](#damaged-drawings) if the counts look wrong.

Text DXF needs a named section or an EOF record. A UTF-8 byte order mark and group 999 comments may precede it. Comments can also separate SECTION from its name.

## JSON

```sh
cadaver convert plan.dwg plan.json json
cadaver convert plan.json copy.dwg original
```

The snapshot preserves file bytes. UTF-8 DXF stores ordered code and value pairs with line endings. Other inputs use base64. DWG objects stay encoded. Use `original` to restore the bytes and a drawing format to re-encode them.

## Selection

`cadaver query plan.dwg 0 0 100 100 --kind LINE --handles` lists hexadecimal handles for `edit --handle`. Omit `--handles` for the count. Bounds touching the window count.

## Damaged drawings

`cadaver recover IN OUT [FORMAT]` reads what is left of a damaged DWG or DXF and writes a new drawing. The format follows the name of `OUT`: `.dwg` gives R2018 DWG, anything else text DXF, and `FORMAT` takes any name `convert` does. It prints a JSON report with what was damaged, how many objects were read, what was lost by kind and what was rebuilt. A partial result always comes with a warning line. An undamaged drawing goes through the same path as `convert` and the report says it is complete.

Only whole records are kept. Where DWG records carry checksums, recovery drops records whose checksums fail. When the handle map is damaged, objects are found by scanning, and how many were lost cannot be known. For R2004, R2010, R2013 and R2018 the data pages are found by their headers when the page map is gone. A polyline with a lost vertex, a block reference whose block is lost and an entity whose block is lost are left out whole. An entity whose layer is lost moves to layer 0, and lost styles read as their defaults.

Text DXF has no checksums. Recovery accepts a leading UTF-8 byte order mark and the full signed 64-bit range for groups 160 to 169. Boolean groups 290 to 299 must contain 0 or 1. Recovery reports missing section and table endings, unmatched endings and missing table starts. Records with a broken group code, a number that does not parse or unreadable bytes are dropped, and so is the last record of a cut file. A byte changed into another valid byte cannot be noticed there, nor in R10, so the report says `"checksums":false` for both.

An R2007 drawing whose section map is damaged cannot be recovered, because nothing else says where its data is. R10 has no checksums, so only a cut file is handled there. For an intact R10 to R12 DWG, `objects_read` counts decoded entities.

## Password protected drawings

`convert`, `render-png`, `query`, `audit` and `edit` open a password protected R2004, R2010, R2013 or R2018 DWG with `--password-file PATH`, or `--password-file -` for standard input. The first line is the password. It is never read from the command line, printed or written to a file. A wrong password stops the command. There is no recovery and no other way in.

A converted or edited drawing has no password, and `convert` and `edit` say so. `edit` writes such a drawing as DXF only. Password protected R2007 drawings, `patch-dwg` on protected drawings and saving with a password are not supported.

The layout follows acadrust: RC4 on each page marked as encrypted, with a key from the MD5 of the upper case password in UTF-16, checked against the `AcDb:Security` section. It has been tested with drawings that Cadaver encrypts in its own tests, not yet with one encrypted by AutoCAD.

## Saving and converting

From Blood, `dwg.write.encode(drawing, extended, .AC1032)` (or `.AC1024`, `.AC1027`) saves with named block geometry, and `dwg.write.encode_parallel` parallelizes multi-core encoding across the task pool.

The R10 DWG reader accepts AC1006 drawings with 158 or 160 header variables. It follows relocation records and assigns handles when the file omits them. An unknown numeric DWG signature returns an error.

R10 and R12 DWG conversion decodes polylines with their vertices and faces, block attributes and their definitions, dimensions, shapes and paper viewports with their `ACAD/MVIEW` view. `cadaver convert` writes these drawings as R2018 DWG or R2000 DXF. R2000 DXF keeps block contents and attributes, which the R12 writer behind `Drawing.save_dxf_full` cannot hold for every one of these records. A shape without a bound SHX file takes its number as its DXF name. Converting an R12 text DXF to text DXF writes the source unchanged.

DWG output from R2000 to R2018 keeps the handle of every entity, table record, block record, layout and named object that has one, when it is valid and no other record holds it. A duplicate or zero handle gets a new one. Records that Cadaver adds take handles after the largest one, and `HANDSEED` follows. Where the source uses one of the writer's standard numbers for something else, the standard record moves. Extension dictionaries, and objects that Cadaver does not read, do not keep their numbers. R12 output and DXF output number records as before.

Check the JSON even on exit code 0. `not_written` counts omissions by type. `converted` names substitutions such as MTEXT to TEXT. An entity absent from its owner's member list counts as `UNLISTED_ENTITY`. The CLI writes the result and warns about omissions. A drawing made entirely of proxies can reopen empty in R12.

**Spaces and attributes.** Modern DWG and DXF keep model space, blocks, paper layouts, names and tab order. R2000 to R2007 DWG keeps OLE objects and supported bodies, regions and solids. R2000 and R2004 use SAT text. R2000 approximates true color with an index and stores the original color alongside it. Multiline attributes before R2018 keep the first line in the record and the full text in `ACAD_MLATT`.

**Dictionaries.** Modern DWG carries entity and table extended data, extension dictionaries, material maps and custom named dictionary entries. A DWG source also supplies drawing variables and scales. From R2004, saving at the source version can copy dictionary objects with their classes. When converting versions or importing DXF, Cadaver rebuilds supported associative and dynamic block records and annotation contexts. Hatch and multileader contexts can be lost, as can dimension contexts from DWG. Block draw order survives. References follow new handles and clear when the target is missing.

**Unknown records.** A DWG saved at the original version can retain the stored record. In another modern DWG, a custom entity becomes `ACAD_PROXY_ENTITY` with its class, picture and data. An unknown custom object becomes `ACAD_PROXY_OBJECT`. A proxy with binary data can retain its class from DXF. R11/R12 DWG and R12 DXF can carry a small opaque proxy without a preview as an empty block reference. Its `CADAVER` XDATA holds class names, bit lengths, payload and references. This preserves data without drawing a substitute. It does not restore the original object automatically. R10 has no XDATA. Built-in records without an output representation, including some fields, render settings, page setups and cell style maps, can be lost.

**DXF output.** A DWG can supply named and extension dictionaries, variables, scales, groups, draw order, plot style names and supported annotation contexts. Check styles, dynamic blocks and associations in a second reader. DXF omissions have less complete reporting than DWG.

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

R12 DXF keeps a SHAPE name or uses its number when the name is missing. R12 holds 2D and 3D polylines, meshes, polyface meshes, dimensions with a picture block, viewports, attributes, attribute definitions and the linetype of an entity. It has no lineweight, transparency or true color, and a picture is counted as lost. A linetype scale becomes a linetype of its own with scaled dashes. It has one paper space: entities of any other layout move to a block named `LAYOUT_n`, and their viewports are counted as lost. An invisible entity moves to the layer `INVISIBLE`, which is off. Block names that R12 would make equal get a number. A dimension without a picture gets one. When none can be built it becomes a block of lines and text. A custom entity without a stored picture, and a multileader with no line or text, are counted as lost. R12 has no mark for a layer that does not plot, but it never plots `DEFPOINTS`, so entities of such a layer move there and keep their color and linetype. R12 cannot mask either: the parts of lines, arcs, circles and lightweight polylines under a wipeout or a text background move to `DEFPOINTS` too. The contents of a block insert under a mask stay visible. R12 DWG and R12 DXF compare the entity count of the written file with the source and report any shortfall as `ENTITY`.

A table in a drawing older than R2004 is read as an insert of its picture block, with the same handle. Its cells are not read.

R2000 layouts do not list their viewports. R13 and R14 paper viewports take their view from the `ACAD/MVIEW` data. Frozen layers, snap and grid spacing and the circle sides of such a view are not carried. A drawing read from R12 or older gets the page defaults for its Model and Layout1 layouts, and DXF and R2000 or later DWG output carry them. R12 DXF can omit handles and block records. Import restores block ownership, assigns missing handles and reserves the next free one, keeping larger explicit seeds.

`dxf-binary` writes binary DXF. Extended entity serialization covers the fields in the model; complex leader contexts, table styles, mesh property overrides and multiline formatting can hold more.

A text DXF written from a text DXF keeps the extended data and the extension dictionary of each entity and table record, with the dictionaries, records and draw order it owns. References follow a table record or named object that takes a new handle, and a proxy keeps its class. Persistent reactors, such as the group, hatch, leader or dimension link that follows an entity, stay when their target is written. A reference that cannot be kept is removed, so no entity names a missing dictionary. Entries of the named object dictionary are kept when they hold only dictionaries, records, styles, proxies, and image or underlay definitions.

An R2018 DWG written from an R2018 DWG with no solids keeps the data store section `AcDb:AcDsPrototype_1b` byte for byte. With solids, the section is built from them.

R2018 output rebuilds dimension associations (`Entities.dimension_links`) and remaps them to the new handles. A link without its dimension or target, or with a number that is not finite, is left out and the drawing is still written. A snap on a line without length may hold no usable position along it; it is written as the start of the line. See [records](../model/entities.md#dimensions).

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

`cadaver convert rotor.step rotor.dxf dxf` creates MESH entities. Other outputs include `dxf-binary`, `dwg-ac32`, `svg`, `pdf`, `png` and the [mesh formats](#mesh-output). Drawings use Z up and keep the source unit in `$INSUNITS`.

In Blood, use `solid.scene.read`, then `to_document` and `Drawing.from_import`. Supply the side files named by `obj_libraries` and `gltf_files` from the input folder or its subfolders.

STEP (`.step` or `.stp`) uses the AP242 triangles in `TRIANGULATED_SURFACE_SET` and `TRIANGULATED_FACE`. Without triangles, `from_step` reads AP203, AP214 and AP242 `MANIFOLD_SOLID_BREP`, `FACETED_BREP`, `EXTRUDED_FACE_SOLID` and `SHELL_BASED_SURFACE_MODEL` (`CLOSED_SHELL` and `OPEN_SHELL`). Supported analytic faces are `PLANE`, `CYLINDRICAL_SURFACE`, `CONICAL_SURFACE`, `SPHERICAL_SURFACE` and `TOROIDAL_SURFACE`, with `LINE`, `CIRCLE`, `ELLIPSE`, `B_SPLINE_CURVE_WITH_KNOTS` and rational B-spline edges, `SEAM_CURVE` and `SURFACE_CURVE` wrappers, `VERTEX_LOOP`, inner hole loops, `same_sense` and `orientation` flags, and `AXIS2_PLACEMENT_3D` frames. Each `EDGE_CURVE` is sampled once so adjacent faces share exact boundary vertices. Multi-part assemblies linked through `CONTEXT_DEPENDENT_SHAPE_REPRESENTATION`, `NEXT_ASSEMBLY_USAGE_OCCURRENCE` and `ITEM_DEFINED_TRANSFORMATION` are expanded recursively into scene nodes sharing part meshes. Unresolved `MAPPED_ITEM` placements, bare occurrences without transformations, and mixed length units remain refused.

| Format | Unit | Up axis |
| --- | --- | --- |
| glTF, GLB | metres | Y, turned to Z |
| COLLADA | `<unit meter>`, else metres | `<up_axis>`, else Y |
| FBX | `UnitScaleFactor`, else millimetres | `UpAxis`, else Y |
| STEP | SI length unit, default millimetres | taken as Z |
| STL, OBJ | not stated, numbers kept and marked millimetres | taken as Z |

A unit without an `$INSUNITS` code leaves the drawing unitless. An FBX X up axis is read as Y up and the axis sign is ignored.

Corners closer than 1e-9 are welded, each face becomes a triangle, and layers are named `imported_` plus the material, or the node name when a face has no material. A material color is converted from linear light to sRGB and becomes the true color of the layer and the mesh.

`solid.drawing.read_stl`, `read_obj`, `read_gltf`, `read_collada` and `read_fbx` follow acadrust's plain importers instead. They take coordinates and colors as written and apply no unit or up axis.

Cadaver refuses a file that acadrust reads in part: a face that names a missing vertex, a cyclic glTF or FBX hierarchy, an out-of-range glTF node, a buffer that ends early, or XML that is cut off or nested past 256 elements. A scene stops at four million triangles. A COLLADA `polygons` element keeps every `p` polygon, and unknown elements inside a `node` are skipped whole. COLLADA transforms multiply in document order, as the [specification](https://www.khronos.org/files/collada_spec_1_4.pdf) requires, so the last one listed reaches the points first. acadrust 0.6.9 multiplies them the other way and places a node with several transforms differently.

### Mesh output

`cadaver convert input part.glb glb` writes mesh output from a drawing or a mesh file. The targets are `glb`, `gltf` with a `.bin` beside it, `fbx` (binary 7.4, which Blender opens), `fbx-ascii`, `obj` with a `.mtl` beside it, `dae`, `step` (AP242 triangles, or analytic AP242 `MANIFOLD_SOLID_BREP` when the drawing contains only model-space analytic ACIS solids), `step-brep` (analytic AP242 `MANIFOLD_SOLID_BREP` only, refusing mixed or non-analytic drawings) and `stl` (binary).

| Target | Unit | Up axis |
| --- | --- | --- |
| `glb`, `gltf` | metres | Y |
| `fbx`, `dae` | millimetres, stated in the file | Z, stated in the file |
| `step`, `obj`, `stl` | millimetres | Z |

A mesh file keeps its node names, hierarchy, materials, normals and texture coordinates as far as the target can hold them. OBJ, STL and STEP flatten placements into world space. STL keeps triangles alone. `Scene.write_step` writes mesh geometry and normals. Materials, analytic surfaces and solid history are lost. Textures, skins and animations are not converted.

A drawing gives the faces of the GLB model export as one object per block name used by a model-space insert, and one per layer for the rest, with layer colors and normals. acadrust makes one object per insert. A drawing with more than 128 such block names gets objects per layer only, with a warning. Each block name costs one more pass over the drawing. A drawing with no faces is refused.

In Blood, build a `solid.scene.Scene` with a mesh reader or with `from_blocks`, then call `write_glb`, `write_gltf`, `write_binary_fbx`, `write_fbx` (ASCII), `write_obj`, `write_collada`, `write_step` or `write_stl`.

## Selection

`cadaver query plan.dwg 0 0 100 100 --handles` returns hexadecimal handles and a revision. Pass both to `edit` with `--handle` and `--revision` to catch a changed input. The revision combines byte length and CRC32 of the unlocked drawing. It can collide.

`query plan.dwg --text Pump` searches raw TEXT, MTEXT and ATTRIB values, case sensitive. `query plan.dwg --near A1 5` ranks five nonzero lines under the same owner. A zero gap means two endpoints touch. A zero sine means parallel or opposed directions. Distances use drawing units.

`cadaver audit part.step` checks a mesh without exporting it. It reports triangle area, boundary edges, inconsistent winding, nonmanifold edges, disconnected fans at one vertex (`pinched`) and degenerate triangles. Read signed volume only when `clean` is true. This test cannot detect every self-intersection or prove a solid is manufacturable.

## Editing from the command line

`cadaver edit in.dwg out.dxf move 10 0 --layer WALL` changes a selection and leaves the rest alone. Operations are `move`, `copy`, `rotate`, `rotate3d`, `mirror`, `scale`, `explode` and `delete`. The selection is a list of `--handle` values, or everything matching `--layer` and `--kind`. The answer is JSON with each old handle and the handles that now hold its geometry. `explode` takes lightweight and 2D or 3D polylines, solids, 3D faces, MTEXT, inserts without attributes or arrays, multilines, wipeouts, circles, splines, ellipses, helixes, patterned hatches, meshes, polyface and polygon meshes, leaders, multileaders and dimensions. Ellipses and helixes become a spline, and a dimension becomes the entities of its picture block.

A DXF is edited as text. Only the groups an operation changes are rewritten, so linetypes, extended data and records Cadaver does not model stay byte for byte, and new handles move `$HANDSEED` forward. Changed numbers are written with every digit they need. Extended data follows the edit as AutoCAD defines it: a world position (1011) moves with the entity, a world displacement (1012) is scaled, rotated and mirrored, a world direction (1013) is rotated and mirrored, and a distance (1041) or scale factor (1042) is scaled. A deleted or exploded entity takes the objects its extension dictionary owns with it. In a DXF output a copy gets its own copy of them. A DWG input is first converted to DXF exactly as `convert` does, and is refused when that conversion would lose a record.

A DWG edit preserves the selected handle. A copy gets a new one without its source reactors or extension dictionary. R10 to R12 patches cover the main record stream. They reject selected records with unsupported embedded data and size changes that could shift jumps, sequence ends or viewport references. Later releases update object and block records, the handle map and the next handle. R2007 repacks the affected sections and moves stored annotation scales with the object.

Lines, circles, arcs, points, ellipses, lightweight polylines, 2D and 3D polylines with their vertices, TEXT, MTEXT, inserts with their attributes, hatches, leaders, dimensions, solids, traces, 3D faces, rays, construction lines and splines can be rewritten. A copied hatch is no longer tied to the objects it was drawn from. A moved or rotated dimension takes the entities of its picture block with it, in DXF and in DWG. `explode` writes DWG for inserts, lightweight polylines, solids and 3D faces. Their parts keep the common properties of the source, and block members on layer `0` or set ByBlock take them from the insert. The result is read back and every entity has to match the DXF result of the same edit, or nothing is written. Use DXF for other explosions.

Anything that cannot be changed faithfully is refused with its handle before a file is touched. That includes tables, whose drawn pictures would not follow, a dimension for anything but `move`, `rotate` and `delete`, or one whose picture block is shared or missing, arc length and jogged radius dimensions in a DWG output, a layout viewport for anything but `move` and `delete`, text with its own extrusion or thickness, MTEXT in columns and MPOLYGON.

An annotative object keeps a position for each scale. In a DWG output `move`, `rotate` and `scale` change those positions together with the entity. `mirror`, `rotate3d` and `copy` of an annotative object are refused, as is an annotative dimension or multileader context. It can still be deleted. A DXF input edited into a DXF keeps the old positions for the other scales.

A spline given only by fit points, as many programs write it, turns with its fit points and tangents and is not given control points.
