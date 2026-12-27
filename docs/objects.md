# DWG and DXF objects

The non-graphical objects of a drawing: how to read, create and edit them. In DWG, edits are `dwg.delta.ObjectEdit` values passed to `dwg.delta.patch_objects(data, edits)`, which updates existing R2010, R2013 and R2018 records; new drawings use `dwg.writer_ac32.NamedObjects` and `write_dwg_ac32_objects`, which takes source handles and remaps them. In DXF, `dxf.ext.read_dxf_extended` gives an `ExtendedDxfDoc`; call its `replace_` methods, then `dxf.ext.patch_objects(original, doc, handles)`. A rejected edit changes nothing, and a batch is all or nothing. Nothing here opens a linked file, connects to a data source, runs project content or solves constraints.

A full write builds a new dictionary tree, and `write_dxf_extended` writes only the geometry the extended reader holds, without ordinary geometry that annotative representations can need. Keep the source drawing and use source patches when original dictionaries, opaque records and annotation data must survive.

## Reading

`dwg.objects_reader.read_dwg_objects(data)` opens the catalog. Start at `named_objects_dict_handle` and follow keys with `store.resolve_dict_path`. The store holds dictionaries, layouts, groups, XRecords, scales, plot settings, image definitions, sort order, multiline styles and fields. `records.lookup(handle)` gives owner, extension dictionary, reactor count, type code and byte range in `object_bytes` (record size up to the CRC); `reactors(handle)` lists handles.

`decode(handle)` reads more classes on demand: wipeout and raster settings, image reactors, underlay definitions, block representations, ID buffers, index timestamps, layer indexes, sun settings, geodata, spatial filters, typed data tables and the classes below. Unsupported or damaged payloads give `.None` with the source bytes available; ownership can still be valid.

## Drawing settings

`CadDocument.drafting` holds units, precision, scales, current color and lineweight, point display, text height, drafting modes, chamfer, width, thickness, fillet and sketch values, and separate model and paper limits, origins, axes and elevation. Geometry is not moved. DWG from R2000 and DXF save them; R12 DXF omits insertion units and current lineweight. `header.drafting()` copies a DXF header's settings, and a lineweight outside the DXF table saves as ByLayer. `drafting.useri` and `drafting.userr` index 0 is USERI1 or USERR1; `angbase` is radians.

`CadDocument.fingerprint_guid` and `version_guid` are kept as supplied; checked saves reject control or non-ASCII characters and over 32,767 bytes, and R12 omits them. `CadDocument.measurement` (0 imperial, 1 metric) selects resources without scaling. DXF and DWG keep `insbase` and `visretain`. `template_description` is saved from R2000 (code page to R2004, UTF-16 later); over 32,767 units or a bad measurement fails a DWG save, and a damaged section reads as default. `CadDocument.times` holds Julian creation and update dates (DXF keeps local and, from R2000, UTC; DWG uses UTC when present) and editing and timer durations in days, rounded to milliseconds in DWG. `summary_info.time_data` is separate.

## DWG low level

- **Read limits.** Pass `dwg.headers.Limits` to `dwg.reader.read_dwg_limited`, `dwg.par.read_parallel_limited` or `dwg.headers.extract_limited`. `max_section_bytes` defaults to 1 GiB; `max_decompressed_bytes` caps maps and sections together and is off by default. Data pages are at most 4 MiB, system pages 16 MiB. Limits cover section extraction from R13; R13 to R2000 also count the retained file. Input, entities and worker buffers are extra.
- **Compression.** `bits.lz.Encoder.new()` with `compress_ac18` or `compress_ac21` per page gives self-contained blocks and reuses tables; one encoder per worker.
- **R2007 directory.** `dwg.headers.read_metadata21(data)` returns sizes, page counts, map addresses, CRCs and seeds (`crc_valid()`). `dwg.headers.R2007Metadata.from_bytes` takes the 272 bytes and `to_bytes()` keeps every word; after editing set `header.header_crc64 = header.computed_crc()`.
- **Handle map.** For the `AcDb:Handles` bytes, `dwg.sections.read_checked_handles` gives a `crc_valid` flag, and `entries` even when `complete` is false; the ordinary reader skips checksums and binary delta edits need a valid map. `dwg.sections.write_handles_section(entries, section_offset)` sorts by handle (object section offset for R2000, zero later).
- **Entity chains, R13 to R2000.** `catalog.entity_links(handle)` reads previous and next (R2000 omits consecutive ones). `catalog.relinked_record(handle, previous, next)` returns a full record (zero at an end; you assemble the block and handle map); `dwg.chain.read_links` and `dwg.chain.relinked` work on raw bodies, the latter `.None` if unchanged or unreadable.
- **Class bodies.** `catalog.registration(handle)` inspects without decoding; `catalog.class_record(handle)` copies bytes, version, owner, reactors, extension handle and graphics, and `record.streams()` gives cursors used with `record.bytes()`. `record.preview()` lists polylines, labels, fill resets and unknown opcodes; `model.preview.decode_profiles` only finite polylines.

## Dictionaries

`store.get_member(handle)` reads dictionary variables (schema byte and text; `as_bool`, `as_i64`, `as_f64`, or `store.drawing_variables(root)`) and plot style placeholders. `get_or_default` follows a default dictionary's fallback; `insert` replaces a handle keeping key spelling and position; `remove_entry` clears its ownership flag. Writers respect dictionary and per-key ownership (hard for `ACAD_FIELD`, soft for default dictionaries). Variables change with `store.set_variable` before `write_dxf_extended`, or `ObjectEdit.Variable` in DWG.

In DXF, `rename_dictionary_keys(handle, changes)` renames together (keys can swap) and `set_dictionary_default(handle, key)` picks a member. In DWG, `ObjectEdit.Keys` renames ignoring ASCII case, keeping targets and positions, and `ObjectEdit.Dictionary` edits keys, hard-owner flag, cloning mode or default (an existing member) keeping class, owner, extension, reactors and member handles.

**New trees.** `NamedObjects.tree` holds `roots` (key and handle in the named objects dictionary), dictionaries and XRecords with unique nonzero handles; owner zero is inferred, and a default must be a direct member.

```blood
let objects = dwg.writer_ac32.NamedObjects.new()
let tags = model.objects.Dictionary.new(71u64,0u64)
tags.add_entry("Steel",72u64)
tags.default_handle = .Some(72u64)
let plate = model.objects.XRecord.new(72u64,71u64)
plate.entries.push((1i32,.Str("Plate")))
objects.tree.roots.push(("Tags",71u64))
objects.tree.dictionaries.push(move tags)
objects.tree.records.push(move plate)
```

The writer checks names ignoring ASCII case and rejects repeated ownership, cycles and unreachable objects; references can point forward or at entities. `objects.tree.extensions.push((entity, key, target))` attaches an entry to an entity (target owner: the entity or zero), sharing the dictionary with field, clip and Map 3D entries; conflicting keys fail. Read with `catalog.xrecord(handle,key)` or `catalog.extension_dictionary(handle)`; an explicit link must point back, else the lowest matching ordinary dictionary is used.

## XRecords

`objects.xrecord_bytes(handle)` gives the original payload; if `entries_complete` is false the entries are a prefix, patches copy the rest, and a fresh drawing refuses the record. `references` keeps codes and targets, `preserve_references` even an empty list; new records derive kinds from codes 330 to 369. `get_string`, `get_double`, `get_i32` read the first match, `get_strings` all; `remove_by_code` leaves incomplete records.

- `ObjectEdit.Values` changes entries (`model.objects.XRecordVal`) by zero-based position keeping type; reference changes, duplicates, missing keys and collisions fail. `ObjectEdit.Splice(handle,start,end,entries)` replaces a half-open range and cannot add or remove references.
- `objects.store.record_kind` or `model.objects.record_kind(key)` classify a record. `record.sections()` returns code 102 groups (`start` first inside, `end` the excluded closing marker), `record.section(name)` finds one ignoring case, `record.first(code)` an index. `viewport_overrides()`, `annotation_scale()`, `texture_coordinates()` and `handle_list()` read typed content.
- For new drawings use `set_section`, `set_viewport_override`, `set_texture_coordinates`, `set_annotation_scale`, and `synchronize_references()` after changing IDs directly.
- DXF: `doc.set_xrecord_value(handle, index, value)` keeps the type (one `.Point3D` per coordinate group; tabs and line breaks allowed; binary chunks 127 bytes; handles and incomplete records read only). `model.objects.xrecord_value_type(code)` gives the value type; the first 280 holds cloning flags.

## Dynamic blocks and dependencies

`parameters` keeps definitions, expression headers, connections and states: alignment, base point, lookup, point, XY (X in the primary fields, Y in `details`), polar (distance then angle), user and constraint. Property tables keep both parameter handles per column, typed defaults, row IDs and cells; an unknown cell code invalidates the table. `decode` on a constraint dependency handle gives a `Component`: dependency, variable, action parameter, surface, annotation or dimension dependency, with persistent subentity IDs. Edge parameters expose curve kind and values, ASM and trimming body parameters their binary `modeler` (rejected without terminator). Array actions and parameters keep transforms, item locations and vectors or matrices; dimension associations snap references and paths; a subentity manager step IDs, arguments and values. See [dynamic block properties](dynamic-blocks.md).

## Materials and visual styles

Look up `ACAD_MATERIAL`, `ACAD_VISUALSTYLE` or `ACAD_TABLESTYLE` and `decode`; name and description can differ. A material has diffuse, specular, reflection, opacity, bump and refraction maps with transform and source; procedural textures nest to depth eight, 65,536 nodes. Visual properties keep order and operation flags: 24 values in R2004 and R2007, 28 in R2010, 58 from R2013, or 58 recovered from an XRecord when `restored`.

**DWG edits.** `ObjectEdit.Material` and `ObjectEdit.VisualStyle` keep name and references (map source 1 is a file, 2 a texture, mode 2 procedural). Change a face or edge value in `settings` or in `properties`, not both differently. `Material.assets` holds advanced properties and two checker colors per map (normal included), from the extension dictionary; set it on `dwg.writer_ac32.Material` for new drawings. `ObjectEdit.AdvancedMaterial` edits the `ADVMATERIAL` XRecord (scales are ratios in memory, percentages on disk), keeping unknown entries and filling missing ones; change checker entries with `ObjectEdit.Values` and keep assets unchanged in a `Material` edit.

**DXF.** `doc.material(handle)` reads colors, six maps, matrices (identity by default) and textures; `doc.replace_material` also updates `assets.advanced`, keeps name and checker links, and refuses built-ins, unknown groups and unsupported textures. Patching the material also patches its `ADVMATERIAL` record. `doc.visual_style` and `doc.replace_visual_style` handle 24, 28 or counted properties, read from the record; conflicts and type or layout changes fail, styles restored from `ACAD_XREC_ROUNDTRIP` are read only, and `doc.ext_entities.visual_styles` updates at once.

## Table styles and named cells

A table style's `base` and `overrides` hold modern named cell styles with content format, margins, border masks and linetypes; older drawings have `legacy_rows` (data, title, header), and an extension dictionary can add `cell_map`, starting table and row formats. In DXF, `ExtendedDxfDoc.named_table_styles` exposes `model.cells.TableStyle`; `ensure_cell_styles` fills an empty map from legacy rows, then `create_cell_style`, `rename_cell_style`, `delete_cell_style`, `edge_hidden` and `set_edge_hidden` (the flag is the reverse of row visibility). `write_dxf_extended` writes new maps and updates recognized ones, leaving the raw TABLESTYLE and other entries; summary and legacy fields there need their own edit, and a malformed map stays and adds to `table_issues`.

For new drawings, build with `model.cells.TableStyle.from_settings`, `create_cell_style(name, source)` (empty source for defaults), `cell_index(name)` or `cell_index_by_id(id)` into `overrides`, `set_edge_hidden`, `set_merge_all`, `set_margins`, and push to `NamedObjects.native_table_styles` (listed after basic `table_styles`). Text style and linetype handles must exist; templates and legacy maps need the source. The three built-in rows cannot be renamed or deleted. `settings.annotative` (or `annotative` on basic DWG styles) marks it.

`ObjectEdit.TableStyle` changes flow, title and header visibility, margins (enable their flags), content formats, colors, borders (ByBlock background disables fill), appends and renames custom cells and adds edges; IDs, row names, fonts and border linetypes stay, and removing cells is refused. A new cell without a font takes the Standard or first text style. `ObjectEdit.CellStyleMap` edits the named styles, keeping IDs, keys and references. The creation API covers a subset, so keep the source for custom properties and texture trees.

## Table entities

`dwg.ext_entities.read_dwg_extended_entities` reads ACAD_TABLE from R2004 to R2018 (flat grid before R2010, linked content after) into the [same grid as DXF](dxf.md#tables). `dwg.writer_ac32_ext.write_dwg_ac32_ext` writes an INSERT-derived table with block record, Standard style and values. DWG to DXF writes a default style per referenced handle. A displayed cell uses its first content item: more items, live fields, custom styles, break ranges and per-edge formatting can lose detail. Limits are one million cells and 65,536 columns.

For a row with nonzero `grid_index`, `table_grids[grid_index - 1]` holds display cells and, when available, full `content` (values, tooltips, styles, attributes, data links, merges); DXF keeps geometry in the grid's `geometry`. The DXF reader follows the extension dictionary and `ACAD_XREC_ROUNDTRIP`, checking content and geometry separately and reporting in `table_issues`. The DXF writer and DWG geometry converter create linked data for R2007 and later with copied fields, listed under `ACDB_RECOMPOSE_DATA`. Changing a display string replaces the cell's contents and cached field in both forms and keeps the rest; malformed or missing linked content stays.

## Linked table content and templates

`decode` reads `TABLECONTENT` and `TABLETEMPLATE`: rows with their cell counts, cells with values, fields or blocks, link dimensions, attributes, custom data, geometry and merges. `StyleRef.Inherited` keeps the source type code; explicit styles index `styles` and formats `formats`. A starting table belongs to its style: for new R2018, append `Content` to `NamedObjects.table_templates` with `style_index` counting `table_styles` then `native_table_styles`, one per style (`TableStyle.cell_style_handle` follows it). In DXF, `ExtendedDxfDoc.table_objects` holds templates and content; edit `content`, or `attach_table_template` with a rectangular `model.cells.TableContent`.

Create a table with `dwg.writer_ac32.Content.typed` (column names, `model.objects.CellValue` in row order, `style_index`) or with `cells` for text only, not both; ranges are zero-based, inclusive and disjoint.

| Type code | Value body |
| --- | --- |
| 0 or 1 | Integer |
| 2 | Real |
| 4 or 512 | Text |
| 8 | Date bytes |
| 16 or 32 | 2D or 3D point |
| 64 | Entity handle |
| 128 or 256 | Empty |

Flag bit 0 suppresses the body and unit code 12 the display string. Unknown types are kept with an empty body; creation takes one value per cell. `ObjectEdit.TableContent` and `ObjectEdit.TableTemplate` edit values (typed value and formatted text together), tooltips, attributes, sizes, formats and styles, keeping merges and references. `TABLEGEOMETRY` records give cell geometry in drawing order and `ObjectEdit.TableGeometry` keeps row and column counts, `ObjectEdit.DataLink` writes a link, and record counts, linked handles and custom data sizes cannot change.

## Data tables, links and location

A data table has one value per row in every column. `References` holds object IDs; `Links` takes type, name and handles (6 hard owner, 7 soft owner, 8 hard pointer, 9 soft pointer; 0 is null); at most one million cells. `ObjectEdit.DataTable` changes values and labels, not name, dimensions, types or references. DXF `doc.data_table` (`DATATABLE`, `ACDBDATATABLE`) and `doc.replace_data_table` do the same, keeping unsupported column types.

`decode` returns `DataLink` with bare handles; option bit 8 moves a keyed map to `data_map`. DXF `doc.data_link` and `doc.replace_data_link` edit settings, timestamp, handles and map, rejecting changed targets or map sizes. Both `replace_` calls return false on failure.

**Geodata** pairs source and destination points with zero-based triangles, at most 50,000 each, version 2 (1 and 3 are read), host model space. `ObjectEdit.GeoData` keeps host and version; 2 and 3 have separate horizontal and vertical units, 1 one unit and needs `legacy`; change `north_x` and `north_y` together; keep the civil record's untyped words as unsigned integers. `ObjectEdit.Sun` takes handle, settings and color. In DXF edit `geodata[i].data` or `set_model_space_geodata` and patch the record handle, keeping owner, block, version and data; nonfinite values, bad mesh references and partial points are rejected. Version 1 writes datum, WKT and separate Civil fields; later versions split long definitions. A new reference needs a full save.

## Registered classes

`decode` returns `Registered` for point clouds and ramps, render settings and backgrounds, motion paths, section and detail styles, model views, object data and context managers. A point count joins two 32-bit words. View standards have five values in R2010 and six from R2013. Project records give declared size and inline bytes; external sections stay in the source; spatial indexes are opaque. Marker records such as `ACDSSCHEMA` and `ACDSRECORD` keep their bytes.

`ObjectEdit.Registered` edits render presets, backgrounds, paths, section and detail styles, point clouds and ramps, sunlight studies, layer filters, partial viewing indexes, context managers, view standards, model views and model-space sources (settings, transforms, sketch geometry, block paths; spline headers must match array lengths). Class and targets stay; fields the version lacks fail (sixth view standard value needs R2013, section display name R2018). A sun study's `shade_plot_type` and `viewport_count` are independent of its grid. Project storage is read only.

In DXF:

- `view_object` and `replace_view_object`: views, model-space sources, managers, standards, orientations, section definitions, selection sets (six standard values, signed 64-bit IDs).
- `section_object` and `replace_section_object`: live section manager, generation settings (source objects, destination block or file, layer, linetype, plot style, transparency, hatch) and detail view styles; keep handles, style references and type order. R2018 detail style name and flags fail on older records.
- `data_object` and `replace_data_object`: timestamps of an `INDEX`, names in a `LAYERFILTER`, bounds in a `PARTIAL_VIEWING_INDEX`, break points and markers; layer entries, ID buffers and spatial caches are read only and not rebuilt. Also point cloud ramps and scheme names, map display settings and context entries. `VbaProject` returns bytes only if they match the declared length, and they never run; command history, scope, state manager and document options pass through.
- `doc.scene_object` and `doc.replace_scene_object` (a `dxf.ext.SceneObject`): sun and sun study, light list, six backgrounds, render history and settings, motion and camera paths, raster and wipeout display, render presets (standard, Mental Ray, RapidRT, with the predefined flag only where storable) and graphics device properties (64 bits). Sun study output type zero needs a sheet set; DXF sun color is indexed.
- `doc.registered_object` reads ordered properties of envelopes, wrappers, refedit trackers, xref panels, nonpersistent collections and McDbContainer2; `doc.set_registered_property(handle, index, value)` replaces one of the same type (not handles).

## Break points, index records and fields

`ObjectEdit.BreakData(handle, points)` edits positions, flags, identifiers and subentity paths, keeping count, version and targets; `BREAKDATA` has the dimension handle and ordered points (zero trailing version is a static point). `ObjectEdit.Index` sets Julian day and milliseconds, `ObjectEdit.IdBuffer` the flag byte. Host acceleration data and index caches are kept. `ObjectEdit.Field` sets code, typed value, display string and length together without evaluating; children, references and handles stay. `ObjectEdit.FieldList` changes the flag.

`ObjectEdit.SpatialFilter(handle, filter)` replaces an insert clip (two corners or a polygon, optional front and back planes). `boundary` is what stays visible; for an inverted clip put the hidden shape in `inverted`, both in filter coordinates. A stored comparison must match within 1e-9 relative (and absolute minimum), else the clip is ordinary. New drawings store both under the filter's `ACAD_XREC_ROUNDTRIP`; clearing `inverted` keeps the record; adding one to an existing drawing needs that entry.

## Extended entity data

DXF `read_dxf_extended` collects `xdata_by_handle`; group 1000 keeps spaces and decodes line breaks. `dxf.ext.patch_xdata(src, edits)` takes `XDataEdit` by handle and application with `app` a `model.xdata.AppXData` or `remove`; a new application must be in APPID or be ACAD; other bytes stay.

In DWG, `objects.eed(handle)` gives raw payloads and `objects.xdata(handle)` typed records (`None` for missing or damaged; unknown codes stay raw). `ObjectEdit.XData(handle, apps)` (R2010+) names existing APPIDs, an empty list removing one; unknown layers, duplicates and payloads over 32,767 bytes fail; binary splits into 255 bytes. `NamedObjects.xdata` takes handle and record pairs for entities, layers and block records, registering applications, resolving layers and rewriting handles (zero stays); not AEC or raster objects. `dwg.eed.encode_legacy(values, names, page)` encodes R2000 and R2004 (over 255 bytes per string fails and the writers return nothing); R2007+ is UTF-16. Legacy Western, UTF-8 and East Asian pages are read; unknown non-ASCII pages stay raw.

`ExtendedData.apply_transform(matrix)` moves positions, rotates displacements and directions (normalized), scales distances by the cube root of the determinant and leaves local triples and reals. Save with the XDATA patch. `upsert_record`, `remove_record`, `merge_modeled_record` and `mark_object_version` edit records.

## Map 3D attributes

`objects.map_tables()`, `objects.map_table(handle)` and `objects.map_data(entity)` read `model.map_data.Table` definitions and attachments with values in field order, from DWG or the extended DXF. Edit DXF values and call `dxf.ext.patch_map_data(bytes, edits)`; DWG uses `ObjectEdit.MapValues(record, values)` with `Real`, `Integer`, `Character` (unknown field types are `Other`, raw through `decode`; NULs are dropped). `ObjectDataDictionary` changes keys, `ObjectDataDescriptor` and `ObjectDataRecord` payload bytes in declared field order. `table.descriptor()`, `table.record(values)`, `model.map_data.read_table` and `table.values` handle standalone payloads; tables with defaults need the raw descriptor.

New DXF: `dxf.writer.write_dxf_map_data(document, tables, rows)` with `model.map_data.Row` (`entity` a typed entity handle, `table` zero-based). New DWG: fill `NamedObjects.map_tables` and `map_records`.

```blood
let a = dwg.writer_ac32.NamedObjects.new()
let fields = Vec.new<model.map_data.Field>()
fields.push(model.map_data.Field { name: "Diameter", kind: .Real })
a.map_tables.push(model.map_data.Table { name: "Drainage", fields: move fields })
let values = Vec.new<model.map_data.Value>()
values.push(.Real(62.75))
a.map_records.push(model.map_data.Row { entity: line, table: 0u64, values: move values })
let bytes = dwg.writer_ac32.write_dwg_ac32_objects(doc, a)?
```

Duplicate table names, missing hosts or indexes and mismatched values fail; hosts must be in the entity order, not raster or AEC objects.

## Annotative and font styles

`TextStyle.annotative` or `DimStyle.annotative` registers `AcadAnnotative`; `annotation()` tells absent from false, clearing keeps a false marker unless `has_annotation_marker` is cleared too. R2000, R2004, R2007 and R2018 DWG save Standard and `tables.dim_styles` (indexed colors in R2000, true colors later, extension lengths and linetypes from R2007, custom arrow blocks only with the R2018 block writer). DXF stores arrow names, `dimunit`, `dimfit` in R12 to R14; handles, `dimatfit`, weights from R2000; fill, fixed lines and linetypes from R2007; text direction from R2010.

`TextStyle.true_type_font` is a face name such as `宋体` with `true_type_font_flags` 34 by default, apart from the `font` and `big_font` files; both formats read it from the STYLE's ACAD data and omit it when blank (nonpositive last height writes 2.5).

## Annotation scale contexts

DXF `object_context` and `replace_object_context(handle, leaf)`, DWG `decode` (`.Context`) and `ObjectEdit.Context` use `model.context.Leaf` (radians): block references, text, multiline text and columns, embedded multiline attributes, dimension points and overrides, leaders, tolerances. Version, scale and links stay, truncated placements stay as they are. Hatches edit pattern lines, scale and base point; multileaders scale, content base, text height, arrow size and gap. DXF keeps block names, hatch loops, content, reactors and the older MTEXT marker.

## Layouts and page setups

DXF `objects.get_layout` or `objects.get_plot_settings`, edit a `to_owned()` copy and `replace_layout` or `replace_plot_settings`; keep name, tab order, page name, model flag and references, and set both paper size fields alike. DWG `decode` gives `.Layout` or `.Plot` for `ObjectEdit.Layout` or `ObjectEdit.Plot` under the same rules (`settings.paper_size` or `Layout.paper_size`). `NamedObjects.model_layout`, `paper_layout` and `plots` configure new drawings (`plot_flags` are layout flags, `settings.plot_flags` plot flags); unbindable viewport, UCS, view and style references are refused. Layouts list viewports in drawing order.

`Scale.metric()` and `Scale.imperial()` are the standard catalogs (handles start at zero; assign them if referenced), with `factor()` and `inverse_factor()`. `PlotSettings.set_standard_scale(code)` takes 16 to 31, `set_custom_scale(paper,drawing)` others and `set_plot_window(a,b)` any corners. `ImageDef.with_dimensions`, `set_resolution_dpi` and `set_resolution_ppcm` set image sizes. `MLineStyle.standard()` is two lines half a unit each side.

## Groups, draw order, scales and images

`.Group`, `.Scale`, `.Image`, `.Sort`, `.Underlay` and `.Variable` are `ObjectEdit` cases. Groups listed in several dictionaries take the lowest one's name; XRecords the last key in UTF-8 order. `objects.add_unnamed_group(handles)` gives a free `*An` key; `group.add_entity` and `group.remove_entity` change members, the writer updating reactors (`catalog.reactors`), and missing or duplicate members fail.

`catalog.draw_order(catalog.model_space or block)` has `set`, `remove`, `move_above`, `move_below`, `bring_to_front`, `send_to_back` and `ordered(handles)` (entity handle as default key); save `ObjectEdit.Sort(order.finish())`; `objects.draw_order` takes key and handle pairs for new model space. `NamedObjects.raster_variables`, `ObjectEdit.RasterVariables` and `ObjectEdit.Wipeout` set frame mode, quality and units.

In DXF, `doc.objects.get_sortentstable` and `doc.set_draw_order(handle, members)` (every member once, back to front) reorder; `doc.replace_group` keeps name and owner; new sort tables in `write_dxf_extended` need unique keys, owner and references. `doc.objects.get_scale` and `get_imagedef` with `doc.replace_scale` and `doc.replace_image_definition` edit definitions (positive units; resolution 0, 2 cm or 5 inch; repeated values are ambiguous and fail).

## Multileader and multiline styles

`MLeaderStyle` keeps line, text and block colors with book names; fresh ones take source handles for linetype, text style and blocks (zero is ByBlock and Standard; missing fail). `set_block_scale` sets three axes, `uniform_block_scale` reads within 1e-10, `set_block_rotation_degrees` and `block_rotation_degrees` convert radians. `ObjectEdit.MLeaderStyle` keeps name, version and references (short styles before R2010, trailing flag from R2013). Multiline elements resolve linetypes (`linetype_index` before R2018, `linetype_handle` after); declare custom types by name; `ObjectEdit.MLineStyle` changes caps, flags, offsets, colors and description, not element count or linetypes.

DXF `replace_mlinestyle` (degrees; same element count; true color needs AC1018, older saves index) and `replace_mleaderstyle` keep names, owners and handles; patch with `patch_objects`.

## Embedded raster images

`catalog.embedded_image_definition(def_handle)` and `catalog.embedded_image_picture(def_handle)` (through `AECI_EMBED_IMAGE_DATA_DICT`) give size and CCITT Group 4 bytes, which must agree; `catalog.embedded_image_source(pixel_handle)` the original path and format. The extended reader keeps placements in `raster_images` with `embedded` data for R2018; unsupported data, missing links or bad sizes give an empty buffer.

## Relinking external files

`relink_definition` (DXF) with a handle and nonempty path, then patch: raster images, PDF, DWF, DGN underlays, point clouds and coordination models. `ext_entities.underlay_defs`, `cloud_defs` and `coordination_defs` also change pages, load state, bounds, counts and visibility, keeping order, class, owner and handle.

## Properties on hosts

`catalog.viewport_annotation_scale`, `catalog.mesh_texture_coordinates` and `catalog.layer_viewport_overrides(layer, kind)` (such as `.LayerViewportColorOverride`) read them. `ObjectEdit.Property(owner,change)` with `.ViewportScale`, `.MeshCoordinates` or `.LayerOverride(viewport,value)` (`.Alpha`, `.Color`, `.Lineweight`, `.Linetype`) edits them; targets must exist. New R2018 drawings use `write_dwg_ac32_properties(d,ext,move tree,move scales)` with records in `tree.records` and `tree.extensions`, `model.objects.override_section` with `record.set_viewport_override`, key `model.objects.property_name(model.objects.override_kind(value))`, and kinds `.MeshTextureCoordinates` and `.AnnotationScale`.

## Proxy objects

`DwgObjectsResult.decode` returns `.Proxy` for type 499 with class, subclass, versions, DXF flag, references and streams with bit lengths. `Record.registered()` reads the acadrust envelope; `ObjectEdit.ProxyProperties` (R2010+) replaces values of the same type, keeping handle targets and unrelated records.

`doc.proxy_object(handle)` reads an `ACAD_PROXY_OBJECT`: `streams()`, `set_streams(data_bits, data, text_bits, text)` then `doc.replace_proxy(record)`; records with their own groups refuse. `toolset()` on a class, `doc.object_toolset(handle)` and `model.classes.toolset_of(dxf, cpp, app)` identify toolsets (`.None` if unknown); `model.classes.map_object(name)` is the fallback for Map 3D display maps, styles and feature sources.

## Class registrations

`doc.classes` or `catalog.class_registry()` keeps order and numbers: `by_number`, `by_name` (no case), `get_exact(dxf, cpp)` (C++ is case sensitive). `model.classes.Registry.add_or_update`, `add_exact` (`.None` when numbers run out), `push_preserving`, `update_defaults`, `retain_legacy` (renumbers from 500). The DXF writer emits proxy classes in reference order. `dwg.sections.write_classes_section(registry, version, maintenance, page)` and `read_classes_page` handle the DWG section (no instance count or schema before R2004).

## Civil action networks

Put alignment, profile and intersection bodies in `NamedObjects.aec` and `NamedObjects.civil_actions`; the writer builds networks under `ACAD_ASSOCNETWORK`, equal priorities in insertion order. You supply the resulting geometry. `DwgObjectsResult.civil_action` reads them; missing, repeated or wrong-class targets fail. For building intersections see [Civil 3D](civil.md#alignments).

| CivilAction | Handles in order |
| --- | --- |
| OffsetAlignment | Source alignment, offset alignment |
| OffsetProfile | Source profile, offset alignment, offset profile |
| LockProfiles | Intersection, main alignment, other alignment, main profile, other profile. Use zero for both profiles when absent. |
| Intersection | Main alignment, other alignment, intersection |
| CurbAlignment | First offset, second offset, intersection, curb alignment |
| CurbProfile | Incoming profile, outgoing profile, curb alignment, curb profile, intersection |

## DGN line styles and book colors

`decode` an `LSDEFINITION` and follow its root: `Dgn` covers definitions, symbol blocks, compound offsets, strokes, point symbols and hardware styles; unknown layouts give `OpaqueDefinition` (style number, root, bit count, zero in DXF when fields are omitted). `ObjectEdit.Dgn`, or `dgn_style` and `replace_dgn_style` in DXF (the same `model.dgn.Style`), edit them (opaque: description and number only; DWG rounds fractional phases, ties away from zero). Add key and `bits.stream.CmColor` to `NamedObjects.book_colors` for a `DBCOLOR` under `ACAD_COLOR`; `ObjectEdit.BookColor`, `book_color` and `replace_book_color` edit (true color wins; group 430 splits book and name at the first dollar sign).

## Patching DXF

`patch_objects` takes each changed handle once and keeps every other byte, including geometry, class numbers and unknown objects (binary keeps its code width). A missing, stale or repeated record fails the patch; reopen before the next one. Use `patch_fields` for fields and `patch_map_data` for Map rows. A group membership change updates `ACAD_REACTORS`. Source patches keep the original code page; supply Unicode text, and a code page mismatch fails.

## Inventory and registered applications

`model.inventory.Index.from_document(doc)` covers tables and entities; `objects.inventory(doc)` (the same bytes read by `dwg.objects_reader.read_dwg_objects` and `dwg.reader.read_dwg_bytes`) adds block delimiters, attributes, vertices, sequence ends, objects, class names and non-entity data; `dxf.reader.inventory(bytes)` lists records by byte offset before defaults are added. `index.resolve(h)` (zero is the document, missing `None`), `index.type_name(node)`, `index.outgoing(h)` and `index.links` read it; rebuild after editing. A zero skipped count does not prove fidelity.

Fresh R2000 to R2018 DWG keep registered application names (merged by uppercase, ACAD built in) with new handles. `dxf.reader.unused_app_ids(bytes)` or `objects.unused_app_ids()` list unused APPIDs (`None` if the scan is incomplete), protecting ACAD, writer applications, owners and referenced ones; legacy entries without handles are omitted.
