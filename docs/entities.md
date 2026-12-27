# Records and library calls

What particular records keep and how to work on them from Blood. File behavior is in [files](files.md), plotting in [plotting](plot.md), bodies and meshes in [solids](solids.md).

## Version notes

R10 to R12 have no handles to rely on: views and drafting settings live in `CadDocument.legacy_header`, apart from named viewports, with snap angles in radians. The R12 writer keeps the 204-variable R11 or 205-variable R12 layout, the AC1009 or AD1009 marker, maintenance byte and code page. R10 imports use default user units; `unit_name(index)` reads a unit label and `set_unit_name(index, name)` replaces it (slots 0 to 3, no NULs, at most 32 encoded bytes). A table older than R2004 is an insert of its picture block with unread cells.

An R2018 DWG batch takes one operation per handle, combining translation, indexed color, layer and supported text or rotation changes. Text replacement needs R2010 or newer, MTEXT rotation is in XY, and ambiguous framed or background layouts can be refused.

## Objects

The object reader keeps raw spans beside decoded evaluation graphs, linear, rotation, flip and visibility parameters, and simple associative actions and networks, rejecting cycles, duplicate IDs and missing endpoints. It does not solve constraints. Action values, constraint groups, block actions and grips are read-only.

The R2018 named object writer accepts groups, XRecords, scales, plot settings, image definitions, sort order tables and wipeout variables, and creates table styles, materials with diffuse textures, visual styles, sun settings, version 2 geodata without a mesh, typed data tables and text table content. It is for new objects and cannot rebuild every dictionary. `write_dwg_ac32_objects` also accepts shared raster definitions, image reactors and insert clips, and rejects missing and recursive block references. The plain DWG and ASCII DXF writers create an empty block for an unresolved insert name; set each member's owner to the block record handle to include geometry.

## Text

ARCALIGNEDTEXT keeps its arc link apart from the owner (DXF group 330 changes meaning at `AcDbArcAlignedText`); the DWG writer remaps it and stores size, scale, spacing and three offsets as decimal strings. `ArcTextRow` arc angles are degrees. RTEXT keeps text, style, mode and raw rotation through DXF and DWG. TOLERANCE keeps insertion point, direction, normal, style and text; DXF writes `^J` for a newline, and R2018 remaps a leader's link to the frame. The plot draws each nonempty `%%v` cell and its symbols; R13 and R14 can store height and gap, later files use the style, and a viewport can replace position and direction. Per-entity overrides are outside this path.

## Dimensions

`doc.arrows` holds DIMLDRBLK, DIMBLK, DIMBLK1 and DIMBLK2 in slots `model.header.LEADER`, `COMMON`, `FIRST` and `SECOND`. After changing the block table call `doc.arrows.resolve(doc.tables)`: a live handle wins, then the name ignoring ASCII case, with or without the leading underscore. DXF stores names, R2018 the new handles (zero if unresolved), and earlier DWG writers omit custom arrow blocks.

`ARC_DIMENSION` and `LARGE_RADIAL_DIMENSION` keep their subclasses through DXF and AC1032, with angles in radians. For radial and diameter dimensions `DimensionRow.d1` is group 10 and `d4` group 15; for old DWG radius rows move `d1` to `d4` and `d2` to `d1`, and for old diameter rows `d2` to `d4`. The plot uses the cached block, else traces the arc or jog from the source geometry.

DIMSTYLE entries are in `tables.dim_styles` (scale, arrows, lines, text, tolerances, units, precision, alternates, colors; jog angle in radians, degrees in DXF). R2018 links DIMENSION and LEADER to styles (unknown ones use Standard), keeps text style links, omits custom dimension linetypes and keeps true colors and suffixes; DXF uses indexed colors. Without a picture the plot labels by the style with `model.dimensions.label` (length in drawing units or angle in degrees; rounding, factors, precision, zero suppression, decimal commas, prefixes, suffixes and overrides). A single space hides the label and `\X` starts a second line. Per-dimension XDATA is in `dimension_xdata` and leader DSTYLE records in `leader_xdata`; apply them with `model.dimstyle.apply` on a copy of the style (jog angle radians). A DWG LEADER from R2000 stores no arrow size. R2018 remaps registered applications and handles, and an unresolved handle fails the write. Dimensions keep their picture block across conversions; DXF group 70 bit 128 and DWG bit zero record text placement.

`edit.dimensions.build_blocks` builds pictures for linear, aligned, angular, radius and diameter dimensions from the document, extended entities, object store and handles. Angular and radial ones need the XY plane and closed or suppressed arrows; radial ones need matching arrows and reject negative center marks, horizontal labels above a landing and diameter lines through the center with DIMTOFL outside. Arrows can be closed, suppressed, oblique or architectural; ticks need a block and an XY dimension; text widths are estimated. The batch validates everything and reserves handles first: the document must support `edit.audit.reserve_extended`, and repeated handles, existing pictures, unsupported arrows and bad directions fail before any change. User-placed text stays.

Associations: `ExtendedEntities.dimension_links` rebuild extension dictionaries, DIMASSOC and reactors in R2018. Prepare links with `model.assoc.Dimension.empty`, `model.assoc.snap` and `retarget`; one association per dimension, up to four slots. Missing targets and invalid chains fail the write. DIMASSOC is read from DWG and DXF, and DXF export rebuilds links to core targets. Retargeting leaves the picture unchanged.

## Lines, polylines and filled shapes

LINE, POINT, ARC and CIRCLE keep signed thickness (group 39) and normal (210, 220, 230). Line and point coordinates are world, arc and circle centers object. A POINT keeps its symbol angle `x_axis_angle` in degrees; DWG encodes radians, keeping negative angles and full turns.

`LwPolylineRow` stores an object plane with vertices at `elevation`, normal (default +Z) and thickness; group 70 bit 1 closes and bit 128 continues linetype across vertices. Moving or reflecting updates plane and vertices together. Queries use the vertex rectangle's world bounds, which can miss a bulge or width beyond it. Bounds are cached: use `CadDocument.push_lwpolyline` and the edit functions, or call `model.entities.refresh_polyline_bounds(mut doc.lwpolylines, doc.lw_verts, index)` after editing vertices directly. Readers check optional array sizes before reading.

DXF keeps vertex identifiers in `LwVertexRow.vertex_id`: group 91 from R2010, and an `ACAD_XREC_ROUNDTRIP` record from R13 to R2007, applied only to polylines without IDs. Full saves choose the form for the target; use one after editing IDs in older files, since a delta save keeps the dictionary.

SOLID and TRACE share `solids` (`SolidRow.is_trace`), with four object-plane corners, thickness and normal; DWG stores one elevation. `model.entities.solid_corners(doc.solids, index)` returns world corners in file order: go 1, 2, 4, 3 around SOLID or TRACE and 1, 2, 3, 4 around 3DFACE. Translations take world offsets and exports show the base face. `SolidRow.invisible_edges` keeps the 3DFACE edge bits (low bit is the first edge); wireframes skip hidden and zero-length edges and shaded plots still fill.

## Multilines

Readers keep miter offsets, start and break lengths, fill cuts and vertex vectors; R2018 links each to its MLINESTYLE (DXF flag positions, degrees in memory). Plots use stored offsets, colors and breaks, with the style's joints, square and outer round caps and outer fill; entity flags suppress end caps. Inner arc caps, custom linetypes and complex fill boundaries are incomplete. `edit.explode_path.mline(geometry, row, limit)` gives a line per element and segment with fills and caps (one line along the path without a style), and `edit.explode_path.wipeout(geometry, row, limit)` the boundary sides. Both return `.None` for bad input or too many parts; parts keep owner and layer and need handles before insertion.

## Splines and helices

SPLINE and HELIX share flags; group 70 records method, frame visibility and knot parameterization with closure and rational weights. Native saves mark fit geometry and repeat the first point to close a fit loop; a custom knot method with fit points alone falls back to chord spacing. `model.spline.clamped(entities, rows, index)` gives clamped knots and weighted controls for a cubic fit spline or periodic cubic, honoring chord, square-root and uniform spacing, tangents and closed seams. Coincident adjacent points leave the fit list; DXF export with a computed net keeps chord fits and omits others. See the [benchmark](../bench/splines/README.md). A HELIX keeps its spline in `helix_splines` plus axis, radius, pitch, turns, handedness and constraint, read from DXF and R2007 to R2018. A new helix with parameters only gets a bounded linear spline; an imported spline wins over sampling.

## Editing and geometry calls

`model.geometry.from_row(doc, kind, row)` and `from_extended(entities, kind, row)` give one `Geometry` for a line, point, ray, construction line, circle, arc, ellipse, SOLID, 3DFACE, polyline, TEXT, attribute, shape or tolerance. The same calls ask each about `length`, `area`, `sweep`, `start_point`, `end_point`, `midpoint`, `centroid`, `point_at`, `direction`, `angles`, `bounds`, `closest_point`, `distance`, `intersection` and `vertices`. Answers are world coordinates and radians, and a question that means nothing for a kind gives `.None`. Polyline length and bounds follow the bulges. Text, shape and tolerance boxes are estimates, since no font is read.

`model.entities_ext.MeshShape` builds a `cuboid`, `plane` or `cylinder` mesh, computes its edges, merges, flips and scales it (`Caps` names a cylinder's end caps); `add_mesh` stores it with a `MeshRow`. `PointCloud.to_world` and `PointCloud.bounds` place a point cloud through its own axes.

`edit.spatial.rotate3d` and `mirror3d` turn lines, points, circles, arcs, solids, 3D faces, rays and construction lines given handles and radians, and return the count; `reference_angle` measures a signed turn about an axis. `rotate_drawing` and `mirror_drawing` include extended entities and block attributes, and change nothing while listing `refused` handles if any selection is unsupported: 3DSOLID, REGION, BODY, SURFACE, raw and proxy records, embedded-MTEXT attributes and unknown handles. `mirror3d` refuses the same way. Positions match acadrust 0.6.9 bit for bit under a fixed matrix; values through sine, cosine or arctangent can differ in the last digits.

Mirrors keep TEXT and MTEXT readable unless you pass `model.entities.MirrorOptions` to `edit.cad_ops.mirror_with_options` or `edit.spatial.mirror3d_with_options`; set `mirror_text` from MIRRTEXT and `text_width` for a measured label.

`edit.region.combine` takes two simple rings, rejects self-crossing input and returns oriented boundaries with ring offsets. `edit.nurbs` takes clamped knots and positive weights, with a tolerance for XY intersections.

`edit.leaders.explode(geometry, .Leader(row), .Native, limit)`, or `.MultiLeader(row)`, returns `Parts.doc` entities and `Parts.geometry` splines with `spline_positions`; assign handles before inserting. `.Native` gives a hook-aware polyline or spline with a solid arrow for LEADER, and closed arrow outlines without landings for MULTILEADER; `.Flatten` gives segments, or solid arrows with one landing per root. Both keep branch breaks and MTEXT, omit custom arrowhead and annotation blocks, and return `.None` for a bad row, broken reference or over the limit. `reverse_vertices`, `insert_vertex` and `remove_vertex` edit a 3D polyline row.

## Images, clouds, references and lights

PDF, DWF and DGN underlays have separate dictionaries naming file and page, sheet or model. Placements keep insertion, normal, scales, rotation (degrees), clip polygon, contrast and fade; `clip_inverted` flips clipping and `NOLOAD` survives. R2018 and DXF rebuild dictionaries and reactors.

IMAGE and WIPEOUT keep pixel axes, display settings and clips; an IMAGE shares an IMAGEDEF by handle with its own reactor. Polygons omit the closing point in memory and two vertices mean a rectangle. DWG before R2010 has no clip inversion. External files are never opened. A captured map stores RGBA in the DWG: a nonzero `RasterImageRow.capture` is a one-based index into `ExtendedEntities.captures`, read from the entity form of `GEOMAPIMAGE` and written to R2018, four bytes per pixel, top row first. `set_capture_frame` (zero-based row, new origin and axes) moves it; fresh saves clear unmappable map references and DXF drops the pixels.

`ExtendedEntities.clouds` holds `POINTCLOUD` and `POINTCLOUDEX` placements with sources or scan bounds, counts and intensity, or crop planes, hidden scans, region IDs and display schemes; `cloud_defs` and `cloud_reactors` keep definitions with 64-bit counts. The old entity has a 32-bit count in binary DXF and DWG-only clips, so use R2018 DWG to keep them. Scan data is not loaded or drawn.

`COORDINATION_MODEL` and `NAVISWORKSMODEL` placements in `coordination_models` keep 16 transform values, a unit factor and a `definition_handle` into `coordination_defs` (path, extents, load status, host visibility). Fresh drawings use the dictionary `NAVISWORKSMODELDEF` unless `coordination_dictionary` says otherwise. Nothing external is opened.

LIGHT keeps lamp color apart from entity color; hotspot and falloff are degrees in memory and DXF. Photometric lights set `LIGHTINGUNITS` to 2 in R2018, and a nonzero `LightRow.photometry` is a one-based index into `ExtendedEntities.photometry` (temperature, dimensions, intensity, rotation, web angles, IES name, never opened). DXF rotation is in groups 43, 44 and 45 per the [LIGHT layout](https://github.com/LibreDWG/libredwg/blob/master/src/dwg2.spec#L2600) and [group offsets](https://github.com/LibreDWG/libredwg/blob/master/src/out_dxf.c#L871-L876), and the older 43, 53, 63 form is read.

## Views, sections and coordinates

`tables.views` holds named views: display-coordinate center, target-to-eye direction, twist in degrees, clipping, lighting, coordinate system and camera visibility; `front_clip_at_eye` is DXF group 71 bit 16 and inverted in DWG. `ext_entities.cameras` refers to them by handle and has no plotted geometry. `tables.ucs` keeps origin, axes, elevation and base system. DWG keeps view, UCS, camera and live section links; background and visual style links need the original objects. `tables.vports` entries are model panes that can share a name; the first `*Active` gets the active R2018 handle, and a default is added without one. Twist and snap rotation are radians (DXF 51 and 50 degrees).

`DRAWINGVIEW` keeps a paper rectangle, scale, radian rotation, center, viewport and scale links, and is drawn as its rectangle. A `SECTIONLINE` keeps its path in `section_symbols` with bulge, label and offset per vertex; save a complete source drawing to keep absent documentation objects. `ACDBSECTIONVIEWSTYLE` records in `section_styles` set flag 8 for the whole line (clear), 32 for ends only, 2 for arrows, plus symbol scale and custom arrow blocks; plots draw triangular arrows. A `SECTIONOBJECT` keeps vertex lists, direction, heights, indicator and settings handle in `ext_entities.sections`; a fresh geometry write copies no settings object and computes no cut.

`model.geo.CoordinateSystem.georeference` builds a version 3 `model.geo.Data` from an EPSG code, axes, units and two point pairs (scale is metres per unit; unknown units are code zero, scale one). It describes existing coordinates and reprojects nothing. Use `dwg.writer_ac32.NamedObjects.geo` for DWG, and `set_model_space_geodata`, `model_space_geodata` and `geodata` for extended DXF; a second set keeps the handle. Version 1 stores datum and WKT, later versions XML.

## Appearance

`doc.appearance.values` (standard geometry) and `ext.appearance.values` (extended) store a material mode, target handle and shadow flags by entity handle; no entry means ByLayer with normal shadows. DWG modes 0 to 3 are ByLayer, ByBlock, Global and a handle, and layers have `material_handle`. DXF uses groups 347 and 284; a reference creates no definition. R2018 remaps material handles for layers, entities and solids, a missing target becoming ByLayer, and buffers geometry when extended entities have overrides. `ExtendedDxfDoc.into_geometry(move doc)` gathers MATERIAL definitions when preparing R2018 (the CLI does this), and `dxf.writer.write_dwg_geometry` rebuilds ACAD_MATERIAL, where ByBlock needs the named definition and Global has no DXF target.

## Numbering copies and diagnostics

Each layout's annotation copies: the drawing reader shows one logical entity using the recomposition dictionary; `dwg.reader.read_stored_bytes` or `dxf.reader.read_stored_bytes` give physical records and `read_annotations` lists scale copies and column pieces. R2018 DWG puts the default in the object's place and the rest in the anonymous block, and R2018 DWG and DXF saves write them. R12 to R2007 writers leave the other copies out and count them in `not_written`; DXF saves from the stored readers list other extended copies in model space. [Checked DXF writes](dxf.md) preserve each record.

## Proxy entities and objects

`model.entities_ext.ExtendedEntities.proxy_entities` comes from ASCII and binary DXF and DWG type 498, with cached graphics, opaque object and text streams with bit counts and typed references. Class numbers from 500 index `proxy_classes` and change per save, so compare names; unresolved is zero. R2018 remaps known handles and nulls missing ones. DXF groups after `70 1` survive DXF saves, but DWG output keeps only binary streams and DXF has no slot for the DWG subclass string.

`proxy_objects` collects type 499; DWG to DXF restores class, references, dictionary key and one named dictionary. A malformed stream, missing handle or nonzero padding keeps the binary payload. Nested dictionaries and unrelated extension records need the original drawing.

`proxy_entities[i].native` decodes `LAYOUTPRINTCONFIG` (version and print flag; DXF has the flag) and SPDS `Format` (opaque; R2018 needs matching streams, else the writer returns nothing and the CLI leaves the destination alone). For `ACAD_PROXY_ENTITY_WRAPPER`, `Wall`, `mcsDbObject`, `NOTEPOSITION`, `spdsLevelMark` and `spdsRelationMark`, `proxy.registered()` returns ordered typed properties and a binary payload, and `proxy.set_registered(data)` returns false, leaving the entity, for invalid widths or types.

Match `.Marker { index, angular }` for dynamic block parameter and grip entities; `model.entities_ext.marker_class(index)` names the eight parameters, six grips and the angular constraint. For `model.entities_ext.ANGULAR_MARKER` edit `angular_parameters[angular]`; DXF group 307 text survives DXF saves only.

`model.preview.decode_checked` validates a proxy graphics stream, reporting offset, index, type and reason; it and `encode_checked` limit a stream to 1 MiB, 65,536 records and 16 transforms. Records keep payload and padding; `record.command()` reads known commands, `record.lw_path()` a type 33 polyline (`path.encode()` writes it back), and `model.preview.Cursor.new(bytes)` with `cursor.next(bytes)` walks records. DXF chunk functions are in `dxf.cjk`.

## Custom DWG records

`dwg.lazy.DwgIndex`, then `dwg.filer.read(index, handle)` for an R2010 or later custom class; edit fields, texts or references and `dwg.filer.patch(bytes, edits)`. It checks class and handle and refuses edits whose alignment would create a reference; keep the original. The generic reader recognizes Vehicle Tracking, spatial index, IDW, Map resource and DM prefixes and infers field boundaries, succeeding only if re-encoding reproduces the body; prefer a class reader when meaning matters. `dwg.filer.decode` and `dwg.filer.encode` work on the raw body; the handle bit count includes final padding and a longer tail can read as an extra reference.

## OLE and legacy commands

OLE2FRAME bytes are in `ExtendedEntities.ole_bytes` (`data_start`, `data_len`); `OLEFRAME` shares the store, flagged `legacy` (groups 70 and 71). R2018 and DXF update the corners of a recognized 128-byte header, keep the rest and pass unknown envelopes through. DWG mode 2 becomes model space through DXF.

`doc.legacy_at(ordinal)` reads `REPEAT`, `ENDREP`, `LOAD` and `JUMP`, `doc.set_legacy(ordinal, move value)` edits one of the same kind, and every DXF save keeps them in order. Some readers discard them (ezdxf audits flag all four on R12), so keep the original.
