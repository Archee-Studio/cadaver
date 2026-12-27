# DWG objects

Call `dwg.objects_reader.read_dwg_objects(data)` to open a non-graphical object catalog. Start at `named_objects_dict_handle` and follow keys with `store.resolve_dict_path`. The store holds dictionaries, layouts, groups, XRecords, scales, plot settings, image definitions, sort order, multiline styles and fields.

For a catalog handle, `records.lookup(handle)` gives its owner, extension dictionary, reactor count, DWG type code and byte range. The range indexes `object_bytes`, the decompressed object section. It starts at the record size and ends just before the CRC. `reactors(handle)` returns the ordered handles, including an empty list when there are none.

`decode(handle)` reads additional classes on demand. The result distinguishes wipeout and raster settings, image reactors, underlay definitions, block representations, ID buffers, index timestamps, layer indexes, sun settings, geodata, spatial filters and typed data tables. Unsupported schemas and damaged payloads return `.None`. The source bytes stay available. A record without a supported typed body can still have valid ownership and reactor information.

## Drafting defaults

Use `CadDocument.drafting` to set drawing units, precision, scales, current indexed color and lineweight, point display, text height and drafting modes. Model and paper space have separate drawing limits and coordinate origins. Each space keeps its X and Y axes and elevation. These settings leave existing geometry in place.

DWG saves from R2000 and text and binary DXF saves use the same fields. R12 DXF omits insertion units and current lineweight. When working with a separate DXF header, use `header.drafting()` to copy its settings to a new document. A current lineweight outside the DXF table saves as ByLayer.

The five integer and real user variables sit in `drafting.useri` and `drafting.userr`. Index 0 stores USERI1 or USERR1. Set `angbase` in radians. DXF uses degrees on disk. The drafting settings also carry chamfer values, default widths, thickness, fillet radius and sketch increment.

Use `CadDocument.fingerprint_guid` for drawing identity and `version_guid` for revision identity. Vellum preserves supplied identifiers without generating replacements. Checked saves reject control characters, non-ASCII text and identifiers longer than 32,767 bytes. R12 omits both identifiers.

## Drawing templates

`CadDocument.measurement` selects imperial (0) or metric (1) hatch and linetype resources. It does not scale geometry. DXF and DWG also preserve the insertion base (`insbase`) and external reference visibility setting (`visretain`). For R2000 and later DWG saves, `template_description` holds the accompanying text. R2000 and R2004 use the drawing code page. Newer releases use UTF-16. A description longer than 32,767 encoded units or a measurement outside 0 and 1 fails a DWG save. A damaged template section leaves the default values in place.

## Drawing times

`CadDocument.times` holds creation and update dates as Julian days. DXF keeps local dates and, from R2000, UTC dates. DWG headers and auxiliary headers use the UTC date when present and otherwise the local date. A DWG read supplies that same value for both dates. Editing and user timer durations are in days. DWG saves round to the nearest millisecond and leave unset times at zero. The 24 time bytes in the DWG summary section remain independent in `summary_info.time_data`.

## DWG read limits

Pass a `dwg.headers.Limits` value to `dwg.reader.read_dwg_limited(data, limits)`, `dwg.par.read_parallel_limited(data, shards, limits)` or `dwg.headers.extract_limited(data, limits)`. Each call starts with the full allowance. The default `max_section_bytes` is 1 GiB. Set `max_decompressed_bytes` to bound the sum of decoded system maps and sections, including padding. The default has no aggregate cap. Data pages are limited to 4 MiB and system pages to 16 MiB.

The limits apply to section extraction from R13 onward. R13 through R2000 use absolute object offsets, so the retained copy of the file also counts against the total. Memory for the input, decoded entities and temporary worker buffers is separate. Annotations and spatial filters reuse the extracted object bytes.

## Page compression

Use `bits.lz.Encoder.new()` to compress a sequence of DWG pages. Call
`encoder.compress_ac18(page)` or `encoder.compress_ac21(page)` for each
page. Each call returns a self-contained block. The encoder reuses its
lookup tables across pages, even when switching formats. Give each worker
its own encoder. The one-shot functions in `bits.lz` still handle individual
blocks.

## R2007 page metadata

`dwg.headers.read_metadata21(data)` reads the AC1021 file directory without decoding the drawing sections. The result includes file and section sizes, page counts, both copies of the map addresses, CRC values and seeds. Call `crc_valid()` to check just the directory checksum.

`dwg.headers.R2007Metadata.from_bytes(bytes)` accepts the 272-byte decoded directory. `to_bytes()` preserves every word, including the stored checksum. After editing a field, assign `header.header_crc64 = header.computed_crc()` before encoding the directory.

## Handle sections

Pass the decompressed `AcDb:Handles` bytes to `dwg.sections.read_checked_handles` for a structural check and a separate `crc_valid` flag. On damage, inspect the recovered `entries` even if `complete` is false. The ordinary reader skips checksums. Both stop an incomplete pair before the next checksum. Binary delta edits require a complete map with valid checksums.

`dwg.sections.write_handles_section(entries, section_offset)` sorts pairs by handle without changing the input. Pass the object section file offset for R2000 absolute addresses or zero for relative addresses in later files.

## Dictionary members

Both catalogs expose dictionary variables and plot style placeholders through `store.get_member(handle)`. These records used to appear in `unknowns`. A variable carries its schema byte and original text. Use `as_bool`, `as_i64` or `as_f64` on the value, or read the drawing variables together with `store.drawing_variables(root)`. For DXF use `store.set_variable` before `write_dxf_extended`. For DWG submit `ObjectEdit.Variable` with the handle and replacement text.

`get_or_default` follows the fallback handle of a dictionary with a default. `insert` replaces a handle without changing the spelling or position of the key. `remove_entry` also clears its ownership flag. The DXF writer respects dictionary-wide and per-key ownership, including the hard reference to `ACAD_FIELD`. Default dictionaries use soft references. Both formats expose dictionary reactors and the extension dictionary handle.

For an existing DXF call `ExtendedDxfDoc.rename_dictionary_keys(handle, changes)` with pairs of old and new keys. Renames run together, so two keys can exchange names without changing their targets or ownership. Use `set_dictionary_default(handle, key)` to select an existing member in a dictionary with a default. Save the dictionary handles and any variables changed with `store.set_variable` through `dxf.ext.patch_objects`.

Use source patches to keep ordinary entities and the original annotation data attached to them. `write_dxf_extended` writes the geometry held by the extended reader. That collection excludes ordinary geometry that can be needed to reconstruct annotative representations.

## R13 to R2000 entity chains

Use `catalog.entity_links(handle)` to read the previous and next entity handles in a block. The R2000 writer omits both references when the neighbors have consecutive handles and the previous handle is nonzero.

`catalog.relinked_record(handle, previous, next)` returns one complete replacement record with its modular length and CRC. Pass zero at a chain endpoint. The caller assembles the block and handle map. To work on a raw body without framing, use `dwg.chain.read_links(bytes, version)` and `dwg.chain.relinked(bytes, version, previous, next)`. The latter returns `.None` for an unchanged or unreadable body. Only the link flag and the two references change.

## Legacy DXF object text

Read the extended drawing before editing. It uses the source code page for dictionary keys, variable values, XRecords, group descriptions, sheet settings, image definitions and scale names. Supply Unicode text for replacements. Source patches keep the original character encoding in both text and binary DXF. A code page mismatch rejects the patch. Unchanged groups retain their source spelling when the record structure stays in place.

## Creating records

Use `dwg.writer_ac32.write_dwg_ac32_objects` with a new `NamedObjects` collection. Entity references are input handles. The writer resolves them to the new drawing's assigned handles.

A data table has one value per row in every column. `References` stores object IDs. For explicit link semantics, `Links` accepts the DWG column type, name and handles. Type 6 is hard ownership, 7 soft ownership, 8 a hard pointer and 9 a soft pointer. Zero means a null reference. The limit is one million cells.

Geodata stores paired source and destination points with zero-based triangle indices. The writer checks every index and accepts at most 50,000 points and 50,000 faces. It writes version 2 with the model space block as host. The reader also recognizes version 1 and 3. Legacy observation and Civil fields remain in the original record.

A full write builds a new dictionary tree. Keep the source drawing and use a DWG delta for supported edits when the original dictionaries and opaque records must survive.

## Dynamic blocks and dependencies

`parameters` keeps block parameter definitions, expression headers, property connections and states. It includes alignment, base point, lookup, point, XY, polar, user and constraint parameters. For an XY parameter the primary fields describe X and `details` holds Y and its own value set. A polar parameter uses distance first and angle second. The original label order in DWG differs between them.

Property tables keep both parameter handles for each column, typed defaults, row IDs and cells in row order. The code on a cell distinguishes a Boolean or blank from an integer. An unknown cell code invalidates the table so later rows cannot be misread.

Follow a constraint dependency handle with `decode(handle)`. A `Component` can hold an associative dependency, variable, action parameter, surface action, annotation action or dimension dependency body. Geometry links carry persistent subentity identifiers. Edge parameters expose the curve kind and ordered curve values. ASM and trimming body parameters expose the inline binary model in `modeler`. A missing model terminator rejects the parameter so trailing fields cannot be mistaken for model data.

Array actions keep their transform, item locations, optional relative transforms and references. Array parameter records also retain the vector basis or explicit matrix for each item as stored. Dimension associations preserve the sequence of snap references and each object path. A persistent subentity manager keeps the ordered step IDs, integer and real arguments, and final values.

These records describe how the drawing was built. Reading them does not run the actions or solve the constraints.

## Materials and styles

Look up a material through `ACAD_MATERIAL`, a visual style through `ACAD_VISUALSTYLE` and a table style through `ACAD_TABLESTYLE`. Pass the resulting handle to `decode`. A style's dictionary name and description can differ.

A material has diffuse, specular, reflection, opacity, bump and refraction maps. Each keeps its transform and source. A procedural texture may contain another named table of texture values, up to eight levels deep and 65,536 texture entries across all six maps.

Visual properties keep the DWG order and each operation flag. R2004 and R2007 store 24 values, R2010 stores 28 and R2013 onwards stores 58. A legacy drawing can also carry later properties in an extension XRecord. When `restored` is true, the result has 58 entries, including the flags and values recovered from the XRecord.

For table styles, `base` and `overrides` hold the modern named cell styles. Older drawings have `legacy_rows` in data, title and header order. An extension dictionary can also hold a `cell_map`, a starting table and row formats. Each cell style keeps its content format, margins, border masks and line type handles.

In DXF, `ExtendedDxfDoc.named_table_styles` exposes each `model.cells.TableStyle` with its dictionary name and legacy rows. The reader follows the extension dictionary to recover named cells, template handles and pre-2007 row formats. Call `ensure_cell_styles` to populate an empty map from the legacy rows, then use `create_cell_style`, `rename_cell_style` or `delete_cell_style`. Use `edge_hidden` and `set_edge_hidden` for named borders. Their stored flag has the opposite meaning from row visibility.

`write_dxf_extended` writes new maps and updates recognized maps on existing styles. It keeps the original TABLESTYLE record and unrelated extension entries. Changes to the summary and legacy row fields in that raw record require a separate edit. A malformed map stays intact and adds a diagnostic to `table_issues`.

The creation API accepts a subset of the settings. Keep the source file when preserving custom style properties and texture trees across edits.

## Table entities

Use `dwg.ext_entities.read_dwg_extended_entities` to read ACAD_TABLE geometry from R2004 through R2018. R2004 and R2007 have a flat grid. R2010 and later store linked table content inside the entity. Both paths produce the [same grid as DXF](dxf.md#tables) for plotting, including merged cells and nonuniform spacing.

`dwg.writer_ac32_ext.write_dwg_ac32_ext` emits an INSERT-derived table with a block record, a Standard style and the cell values. It remaps references to saved lines and blocks. DWG to DXF conversion writes a default style for each referenced table style handle in the ACAD_TABLESTYLE dictionary. Each displayed cell uses its first content item. Multiple items, live fields, custom table styles, break ranges and per-edge formatting can lose detail when converting. The writer accepts up to one million cells and 65,536 columns.

## Linked tables

`decode` reads the same column, row and cell tree for `TABLECONTENT` and `TABLETEMPLATE`. A row carries its own cell count. Each cell can hold multiple values, fields or blocks. The result keeps link dimensions, block attributes, custom data, geometry, field handles and merged ranges. `StyleRef.Inherited` keeps the source type code. An explicit style indexes `styles`, and each optional content format index refers to `formats`.

A starting table belongs to its style. For a new R2018 DWG, append a `Content` to `NamedObjects.table_templates`. Its `style_index` selects the owning style, counting `table_styles` before `native_table_styles`. A style can own one template. Follow `TableStyle.cell_style_handle` to read it.

DXF stores that relationship in the style's extension dictionary. `ExtendedDxfDoc.table_objects` holds templates and independent content objects. Edit their `content` in place. For an existing style without a template, `attach_table_template` accepts the style handle and a rectangular `model.cells.TableContent`. The writer assigns a handle and copies foreign fields into the new template. Linked content belonging to an ACAD_TABLE stays on that entity's grid.

To create a rectangular table, use `dwg.writer_ac32.Content.typed` with column names and a flat list of `model.objects.CellValue` in row order. Select the zero-based table style in `style_index`. A text-only table can still use `cells` directly. The two input sources are exclusive. Ranges use zero-based inclusive bounds and must be disjoint. Tables can have up to one million cells and 65,536 columns.

| Type code | Value body |
| --- | --- |
| 0 or 1 | Integer |
| 2 | Real |
| 4 or 512 | Text |
| 8 | Date bytes |
| 16 or 32 | 2D or 3D point |
| 64 | Entity handle |
| 128 or 256 | Empty |

Flag bit 0 suppresses the stored body. Unit code 12 omits the formatted display string. Reading keeps unrecognized type codes with an empty body. Creation accepts one value per cell. Use the original drawing for edits that need to preserve links, geometry or multiple contents.

A separate `TABLEGEOMETRY` record exposes its cell geometry in drawing order. `BREAKDATA` exposes the dimension handle and ordered points. A zero trailing version means a static point with no subentity path. Marker records such as `ACDSSCHEMA` and `ACDSRECORD` identify the class and retain its source bytes.

See [dynamic block properties](dynamic-blocks.md) for saved parameter values and lookup tables.

## Registered classes

`decode` returns `DataLink` for a database link. Its connected objects are bare handles. Option bit 8 indicates a separate keyed value map. The result strips that bit from `option` and exposes the map as `data_map`, including an empty map when present.

A `Registered` result distinguishes point cloud definitions and color ramps, render settings and backgrounds, motion paths, section and detail styles, model views, object data records and context managers. A point count joins two raw 32-bit words. A model view keeps every model, each sketch's geometry, references and path data. A view standard uses five values in R2010 and six from R2013.

External references are data only. The reader never opens a linked file, connects to a data source or executes project content. A project record exposes its declared size and inline bytes if present. An external project section remains in the source drawing. DWG spatial indexes remain opaque.

## DXF index and dimension break objects

`ExtendedDxfDoc.data_object(handle)` reads index timestamps as Julian day and milliseconds. It also exposes layer entries and their ID buffers, spatial index extents and references when available, partial viewing bounds, layer filters, dimension break points and data markers.

Use `replace_data_object` to change an `INDEX` timestamp, the names in a `LAYERFILTER`, bounds in a `PARTIAL_VIEWING_INDEX` or points in a `BREAKDATA` record. Keep the original object references and version. Layer and spatial caches are read-only. Saving preserves their source records without rebuilding the caches.

## DXF cloud schemes and context data

Use `data_object` to read both sets of point cloud color ramps, the three default scheme names, geographic map display settings and named context entries. `replace_data_object` accepts new ramp colors and visibility, display settings or context labels. Keep the object version and the ordered context handles.

`VbaProject` returns storage bytes only when the hexadecimal chunks match the declared length. These bytes are read-only and never run. The command history, scope, state manager and document options variants identify records whose original bodies pass through unchanged.

## DXF section settings and detail views

`ExtendedDxfDoc.section_object(handle)` returns the live section manager, generation settings or detail view style. A generation type selects source objects and a destination block or file. Its geometry settings include layer, linetype, plot style, transparency and hatch options.

Use `replace_section_object` to edit the existing record. Keep section handles, style references and the type order. R2018 detail styles also carry a display name and base flags. Setting these on an older record fails without changing the drawing.

## Editing dictionaries and XRecords

`dwg.delta.patch_objects(data, edits)` updates existing R2010, R2013 and R2018 records. Group changes by object handle. Each `dwg.delta.ObjectEdit.Keys` takes a dictionary handle and a vector of old and new key pairs. Keys match without ASCII case distinctions. A rename preserves the target and position of the key. The dictionary's `default_handle` distinguishes a plain dictionary from one with a default. `get_or_default(key)` checks the key first.

Use `ObjectEdit.Dictionary` with an owned copy of an existing dictionary to edit its keys, hard-owner flag, duplicate cloning mode or default in one patch. A new default must point to an existing member. The patch keeps the dictionary class, owner, extension, reactors and ordered member handles. Changing the hard-owner flag leaves the reference encoding of the members intact.

`ObjectEdit.Values` takes an XRecord handle and pairs of zero-based entry positions with `model.objects.XRecordVal` values. Position distinguishes repeated group codes. Use the existing value type. Reference changes, duplicate edits, missing keys and name collisions reject the whole batch.

`objects.xrecord_bytes(handle)` returns the original inline payload. When `entries_complete` is false, the entry list is only the decoded prefix. A source patch copies untouched bytes, including a private suffix, and preserves the complete handle stream. Creating a fresh drawing from an incomplete record is refused. `references` keeps the original reference codes and resolved targets. A decoded record's `preserve_references` flag retains even an empty reference list when creating a new drawing. New records normally derive reference kinds from group codes 330 through 369.

Use `ObjectEdit.Splice(handle,start,end,entries)` to replace a half-open range of decoded XRecord entries. Both positions are zero-based. An empty range inserts entries and an empty entry list removes the range. The patch copies all other bytes, including an opaque suffix. It rejects changes that remove or add references.

`get_string`, `get_double` and `get_i32` inspect the first entry with the requested code. The integer lookup accepts byte, short and 32-bit values. `get_strings` collects every string with that code in order. `remove_by_code` leaves incomplete records unchanged.

## XRecord schemas

Use `objects.store.record_kind(handle)` to classify an XRecord from its owning dictionary or `model.objects.record_kind(key)` if the key is already known. Unknown keys keep their entries.

`record.sections()` returns balanced code 102 groups in closing order. Each section's `start` is the first entry inside the group. Its `end` is the closing marker, excluded from the range. Nested groups retain their original delimiters in the parent range. `record.section(name)` compares ASCII letters without regard to case.

`record.first(code)` gives the first matching entry index. `viewport_overrides()` returns each viewport, typed override and entry index. Use that index in `ObjectEdit.Values` to edit an existing color, alpha or lineweight. `annotation_scale()` reads the scale handle. `texture_coordinates()` reads ordered mesh UVW triples. `handle_list()` combines both reference sources, sorts and removes duplicates.

For a new drawing, use `set_section`, `set_viewport_override`, `set_texture_coordinates` and `set_annotation_scale` before adding the record to `NamedObjects`. These methods reject incomplete payloads. If you change object IDs directly in the entry list, call `synchronize_references()` before writing.

## Editing materials and visual styles

Pass the handle and the edited result of `decode` to `ObjectEdit.Material` or `ObjectEdit.VisualStyle`. Both use `dwg.delta.patch_objects` and preserve the existing dictionary name and references. A material map with source 1 takes a filename. Source 2 takes a texture. A procedural texture uses mode 2 and supports nested tables to depth eight, with up to 65,536 texture nodes per material.

A visual style keeps the property's value type and position. You can change a face or edge value in `settings` or the matching entry in `properties`. Conflicting edits to the same value reject the batch.

## Editing table styles

`ObjectEdit.TableStyle` takes a handle and a decoded table style. Change `settings` for flow direction, header and title visibility or base margins. Use `base` and `overrides` for the individual content formats, colors and borders. A background set to ByBlock disables the fill. An edit to a disabled margin requires enabling its margin flags.

`ObjectEdit.CellStyleMap` takes the handle and the decoded vector of named cell styles. Both edits preserve cell IDs, override keys, text style and linetype references. Keep cells and borders in their original order.

## Editing linked tables

`ObjectEdit.TableContent` and `ObjectEdit.TableTemplate` take a handle and the matching decoded table. You can edit cell values, tooltips, attributes, column widths, row heights, formats and explicit styles. For a numeric change, set the typed value and the formatted text together. The writer preserves the existing merged ranges and field, block, data link and style references.

`ObjectEdit.TableGeometry` takes a handle and the vector of decoded cells. The original row and column counts remain in place. `ObjectEdit.DataLink` takes a handle and a decoded link. It writes the stored connection information without opening the external source. The batch rejects changes to record counts, linked handles or custom data sizes.

## Editing data tables, locations and sunlight

`ObjectEdit.DataTable` changes values and column labels in place. Keep the table name, dimensions, column types and object references unchanged. `ObjectEdit.Sun` takes the handle, settings and color. Color and book names use the drawing's text stream.

`ObjectEdit.GeoData` takes a handle and the decoded location. The host block and object version stay fixed. New locations default to version 2. Versions 2 and 3 store separate horizontal and vertical units. Version 1 uses a single unit and scale for both axes and requires `legacy`. Its original north angle survives when the direction is unchanged. Edit `north_x` and `north_y` together to change direction. The optional civil record holds the reference points, angle pair and untyped trailing words. Preserve these words as unsigned integers to retain every bit.

## Editing registered classes

`ObjectEdit.Registered` takes a handle and the edited `Registered` value from `decode`. It supports render presets, backgrounds, paths, section and detail styles, point clouds and color ramps, sunlight studies, layer filters, partial viewing indexes, context managers and view standards. Keep the class and the original reference targets. Unavailable version fields reject the batch. For example, the sixth view standard value needs R2013 and the display name on a section style needs R2018.

The sun study's `shade_plot_type` and `viewport_count` precede the row and column counts. Editing the grid leaves these two settings independent. Project storage remains read-only.

## Editing model views and Map 3D records

Use `ObjectEdit.Registered` for model views and their model-space sources. You can edit the view settings, model transforms, sketch geometry and block path metadata. A spline keeps independent headers for knots, weights and control points. The first value in each header must match its array length. The writer keeps the same models, sketches, section paths and reference targets.

In DXF, `ExtendedDxfDoc.view_object(handle)` reads views, model-space sources, source managers, standards, orientations, section definitions and selection sets. Use `replace_view_object` on a record from that drawing. Models share their sketch types with DWG. DXF stores six values in the standard and uses signed 64-bit IDs.

Map 3D stores table descriptors and entity records in separate objects. `ObjectDataDictionary` lets you change keys while keeping the same targets. `ObjectDataDescriptor` and `ObjectDataRecord` accept replacement payload bytes. The encoder preserves the original header, descriptor kind and trailing fields and recomputes the stored length. Use the table's declared field order when replacing values.

## Reading Map 3D attributes

`objects.map_tables()` returns the table descriptors in dictionary order. Each pair contains a handle and a `model.map_data.Table`. `objects.map_table(handle)` reads one definition. `objects.map_data(entity)` returns attachments in the entity's extension dictionary order. Each has a record handle, a table handle and values in field order. The reader checks both the dictionary owner and the entity's extension handle.

For text or binary DXF, call the same three methods on `dxf.ext.read_dxf_extended(bytes)`. Edit the values returned by `map_data` and pass those attachments to `dxf.ext.patch_map_data(bytes, edits)`. It replaces only the selected group 1004 chunks and returns a drawing in the original encoding. A duplicate or missing record, changed table handle or incorrect value type fails the whole batch.

For DWG use `ObjectEdit.MapValues(record, values)` for typed changes. Supply one `model.map_data.Value` per field using `Real`, `Integer` or `Character`. An unknown field type stays visible in the table as `Other`. Its records remain available as raw bytes through `decode`. Typed edits preserve the record header and any trailing private data. Embedded NUL characters are omitted when encoding strings.

For a standalone payload, `table.descriptor()` encodes the schema and `table.record(values)` encodes a row. `model.map_data.read_table(bytes)` and `table.values(bytes)` decode those payloads. A table with field defaults needs the raw descriptor API.

## Writing Map 3D attributes

For a fresh DXF, call `dxf.writer.write_dxf_map_data(document, tables, rows)`. Supply a list of `model.map_data.Table` definitions and a list of `model.map_data.Row` attachments. Set each row's `entity` to a nonzero handle of a typed entity in the document and `table` to the zero-based table index. The writer shares the host dictionary with insert clipping and legacy polyline vertex IDs. Use `patch_map_data` to edit rows in an existing drawing.

For DWG, add each `model.map_data.Table` to `NamedObjects.map_tables`. Add one `model.map_data.Row` to `map_records` for each attachment. Set `entity` to the source entity handle and `table` to the zero-based index in `map_tables`. Supply `values` in field order. Use `write_dwg_ac32_objects` to assign the final handles.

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

The writer creates the five base type descriptors once. It checks table names without regard to ASCII case and rejects missing hosts, missing table indexes and values that disagree with the schema. Attachments can share an extension dictionary with text fields or insert clipping. Hosts must belong to the document's entity order. Separately supplied raster and AEC objects cannot host these rows.

## Annotative text and dimension styles

Set `TextStyle.annotative` or `DimStyle.annotative` to enable annotation scaling. Writers register `AcadAnnotative` once and store the flag after the marker version. The same text style can carry both this marker and its ACAD font. After reading, `annotation()` distinguishes an absent marker from an explicit false value. Clearing `annotative` on a marked style preserves a false marker. Clear `has_annotation_marker` as well to omit it.

R2000, R2004, R2007 and R2018 DWG saves write the Standard dimension style and named styles from `tables.dim_styles`. Text style references follow their new handles. R2000 uses indexed colors. R2004 and later also support true colors. R2007 and later write fixed extension lengths and remap extension and dimension line types. Custom arrow blocks require the R2018 block writer.

Text and binary DXF use the same dimension settings. R12 through R14 store arrow names, `dimunit` and `dimfit`. R2000 and later store arrow handles, `dimatfit` and line weights. R2007 adds fill color, fixed extension lines and line type handles. R2010 adds text direction. A full save writes only the fields supported by the target release.

## Text style fonts

Set `TextStyle.true_type_font` to a face name such as `宋体`. The separate `font` and `big_font` fields hold file names. `true_type_font_flags` defaults to 34. DWG and DXF readers take the face and its flags from the ACAD application on the STYLE entry. Writers omit that application when the face is blank and use 2.5 for a nonpositive last height.

Use `dwg.eed.encode_legacy(values, names, page)` to encode an extended data block for R2000 or R2004 with the drawing's numeric code page. Strings longer than 255 encoded bytes fail before writing. The R2000 and R2004 drawing writers return an empty byte vector on this error. R2007 and later use UTF-16.

## Extended entity data

For DXF, `read_dxf_extended` collects application records in `xdata_by_handle`. Text uses the source code page. Group 1000 keeps leading and trailing spaces and decodes escaped line breaks.

Use `dxf.ext.patch_xdata(src, edits)` to edit an existing ASCII or binary drawing. Each `XDataEdit` selects an entity, object or table entry by handle and an application by name. Set `app` to a complete `model.xdata.AppXData` record. To remove it, set `remove` to true and leave its values empty. A new application on a host must already appear in the APPID table or be ACAD. The patch leaves other applications and source bytes alone. Duplicate targets, unbalanced braces and malformed groups stop the edit before it returns any bytes.

Use `objects.eed(handle)` for the original DWG application handles and raw payloads. Use `objects.xdata(handle)` for named, typed `model.xdata` records. Both work on entities, table records and ordinary objects. Missing handles or damaged framing return `None`. An unknown code or truncated item keeps that entire application in the raw view only.

`ExtendedData.apply_transform(matrix)` updates the typed records and reports whether any value changed. It transforms world positions with the full matrix, displacements with the linear part and directions with the linear part followed by normalization. A direction that collapses to zero stays unchanged. Distance and scale values multiply by the cube root of the absolute linear determinant. Local triples and scalar reals stay unchanged. Save the changed records with the host's XDATA patch. Geometry edits and XDATA edits remain separate operations.

Use `upsert_record` to replace an application's first record in place and `remove_record` to take one out. `merge_modeled_record` matches a labeled brace group or a sequence of value types, retains unrelated values and moves the merged record to the end. `mark_object_version` inserts or clears the ACAD saved-version pair without changing other values.

Modern strings use UTF-16. The reader also accepts legacy Western, UTF-8 and supported East Asian encodings, including byte-swapped code page tags. Unrecognized legacy pages containing non-ASCII text stay raw. Layer references resolve to names. Database handles and wire layer handles use big-endian order.

For R2010 and newer, supply a vector of `model.xdata.AppXData` in `ObjectEdit.XData(handle, apps)` and call `dwg.delta.patch_objects`. Each update names an existing APPID. An empty value list removes that application's record. Unlisted applications retain their original bytes. The writer rejects unknown layers, duplicate updates, ambiguous repeated application records and payloads above 32,767 bytes. It divides binary data into chunks of at most 255 bytes.

For a fresh R2018 drawing, add pairs of source handle and `model.xdata.AppXData` to `NamedObjects.xdata`. Use a nonzero source handle for each entity, layer or block record you address. `write_dwg_ac32_objects` registers each application once, resolves named layers and rewrites database handles to their final drawing values. A zero database handle stays zero. Unknown references, duplicate applications on a host and empty records fail before serialization. Separately supplied AEC and raster objects cannot host these records.

## Civil action networks

Add the native alignment, profile and intersection bodies to `NamedObjects.aec`. Use their source handles in `NamedObjects.civil_actions`. The AC1032 writer creates the drawing and model space networks under `ACAD_ASSOCNETWORK`, numbers actions in input order and links dependencies to their host entities. Equal priorities keep insertion order.

| CivilAction | Handles in order |
| --- | --- |
| OffsetAlignment | Source alignment, offset alignment |
| OffsetProfile | Source profile, offset alignment, offset profile |
| LockProfiles | Intersection, main alignment, other alignment, main profile, other profile. Use zero for both profiles when absent. |
| Intersection | Main alignment, other alignment, intersection |
| CurbAlignment | First offset, second offset, intersection, curb alignment |
| CurbProfile | Incoming profile, outgoing profile, curb alignment, curb profile, intersection |

The writer rejects missing, repeated and wrong-class dependency targets. The actions describe relationships between the supplied bodies. Callers provide the resulting geometry, including vertical changes at a crossing.

On read, follow the model space network's action handles with `DwgObjectsResult.civil_action`. It returns the action body class, references and ordered dependencies, including the previous and next handles on each host.

## Road intersections

`dwg.civil_surface.add_intersection` takes a named object set and an `Intersection` with a unique handle, name and two alignment handles. Add the native alignment bodies first. The roads must meet once on straight elements. Either road may end at the junction. The through road becomes the main alignment for a tee.

The writer adds the intersection, shared roadway markers and intersection styles, profile lock and intersection action. Style dates are zero for deterministic output. The builder currently handles roads without profiles or offsets. A spiral before the junction, multiple crossings and parallel roads are rejected before the drawing changes.

Use `DwgScan.intersection_layout` with an AEC record index to read road stations and region angles in radians. The reader also supports corridor target layouts.

## DGN line styles and book colors

A DGN line style imported into a DWG can store its pattern in a graph of objects. Use `decode` on the `LSDEFINITION` handle and follow its root. `Dgn` covers definitions, symbol blocks, compound offsets, stroke patterns, point symbol placements and internal hardware styles. A definition with an unrecognized field layout returns `OpaqueDefinition` with its style number, root and payload bit count.

`ObjectEdit.Dgn` writes the edited record and retains its existing references and version. For opaque definitions it can change the description and style number while copying the unknown bits from the source.

For DXF, use `ExtendedDxfDoc.dgn_style(handle)` to read the same `model.dgn.Style` and `replace_dgn_style` to update it. DXF supports fractional automatic phases. DWG stores the nearest integer, with ties rounded away from zero. DXF definitions that omit the optional fields return `OpaqueDefinition` with a bit count of zero.

Add a dictionary key and a `bits.stream.CmColor` to `NamedObjects.book_colors` to create a `DBCOLOR` entry under `ACAD_COLOR`. The key is independent of the color and book names. Use `ObjectEdit.BookColor` to change the color or either name while keeping the key.

In DXF use `ExtendedDxfDoc.book_color(handle)` and `replace_book_color`. A true color takes precedence over its indexed approximation. Edits write the book and color names together in group 430. The first dollar sign separates the book from the name.

## Proxy objects

`DwgObjectsResult.decode(handle)` returns `.Proxy` for native object type 499. The record exposes the class ID, subclass, file and maintenance versions, DXF flag and handle references. Each opaque stream carries its byte buffer and exact bit length. Older files combine main and text data in one stream.

`Record.registered()` recognizes the acadrust registered-class envelope. It returns the original class names, embedded payload and ordered properties. For R2010 and later, `ObjectEdit.ProxyProperties` accepts pairs of property index and replacement value. Replacements must preserve the value type and handle targets. The editor rejects unrecognized payloads and preserves unrelated vendor records byte for byte.

## Annotation scale contexts

For a DXF use `ExtendedDxfDoc.object_context(handle)` and `replace_object_context(handle, leaf)`. Save selected changes with `dxf.ext.patch_objects` or write the extended drawing. Both formats use `model.context.Leaf`. Angles in memory use radians. The DXF editor keeps the original dimension block name, embedded attribute scale, hatch loops and view data, multileader content, reactors and extension data. It preserves the older MTEXT subclass marker and its reversed point order when present.

Keep the placement variant, version and references. A rejected edit leaves the record intact. A truncated placement that cannot be decoded stays in the drawing.

`DwgObjectsResult.decode(handle)` returns `.Context` for native annotation scale records. Each leaf identifies its class, default flag, scale handle and placement. `ObjectEdit.Context` edits an existing R2010 or later placement while keeping its class, version, scale and object links. It supports block references, text, multiline text and its columns, embedded multiline attributes, dimension points and overrides, leaders and feature control frames.

For hatches the editable fields are pattern lines, pattern scale and base point. Boundary loops and view projection data stay in the source. For multileaders the editable fields are scale factor, content base, text height, arrow size and landing gap. The reader checks both base layouts against the record boundary. Edits preserve the original root encoding, content and references.

## Layouts and page setups

For DXF read a layout or page setup with `objects.get_layout` or `objects.get_plot_settings` and take an owned copy. Pass the changed value to `replace_layout` or `replace_plot_settings` on the extended drawing. Keep the layout name, tab order, standalone page name, model space flag and references. The two paper size fields accept the same change. A conflicting pair is rejected.

Use `dxf.ext.patch_objects` for the selected handles. The extended writer also preserves custom fields on existing records. Layouts collect viewport handles in drawing order by their owning block. The extended writer retains each paper space block and its layout link.

`NamedObjects.model_layout` and `paper_layout` configure the two tabs in a fresh R2018 drawing. Set the paper tab name, coordinate system, limits and extents on the layout. Its `settings` hold the embedded page setup, including paper size, margins, plot window, scale factor and paper image origin. The layout's existing `plot_flags` field holds the layout flags. `settings.plot_flags` holds the separate plot settings flags. Use `NamedObjects.plots` for named page setups.

`DwgObjectsResult.decode(handle)` returns an owned `.Layout` or `.Plot` for editing with `ObjectEdit.Layout` or `ObjectEdit.Plot`. The editor keeps tab order, names, model-space identity, viewport lists, UCS and plot references fixed. Set the paper size through `settings.paper_size` or the equivalent `Layout.paper_size`. Conflicting changes fail. A fresh drawing rejects external viewport, UCS, view and visual style references it cannot bind.

## Dictionary members and display order

The object store resolves group and XRecord names after reading the dictionaries. If several dictionaries list a group, the lowest dictionary handle supplies its name. The unnamed flag stays independent. XRecords use the last key in UTF-8 byte order.

`ObjectEdit.Group`, `.Scale`, `.Image` and `.Sort` accept the corresponding records from `DwgObjectsResult.decode`. On a new drawing `objects.add_unnamed_group(handles)` returns the first free `*An` dictionary key. Use `group.add_entity(handle)` and `group.remove_entity(handle)` before submitting a group edit. The writer changes the member list and the corresponding entity reactors together. Multiple groups may change the same entity in one transaction. Missing entities and duplicate members reject the update. Use `catalog.reactors(handle)` to inspect the result.

Use `catalog.draw_order(catalog.model_space)` to open the model space sort table or pass a block handle. The editor indexes entities once. Use `set`, `remove`, `move_above`, `move_below`, `bring_to_front` or `send_to_back`. A relative move assigns the neighboring numeric key. `ordered(handles)` uses each entity handle as its default key and keeps input order for ties. Pass `ObjectEdit.Sort(order.finish())` to save. New members must belong to the same block. For a new drawing, `objects.draw_order` takes pairs of sort key and input entity handle in model space.

Use `.Underlay` for PDF, DWF and DGN paths and pages. `.Variable` changes a dictionary variable's text while retaining its schema.

`NamedObjects.raster_variables` writes drawing-wide frame mode, quality and image units. `ObjectEdit.RasterVariables` and `.Wipeout` update these display settings in existing drawings.

## Embedded raster images

Pass an image's `def_handle` to `catalog.embedded_image_definition` for the IMAGEDEF values and embedded name. `catalog.embedded_image_picture(def_handle)` follows that name through `AECI_EMBED_IMAGE_DATA_DICT`. It returns the width, height and original CCITT Group 4 bytes. Dimensions must agree with the definition. Use `catalog.embedded_image_source(pixel_handle)` to read the original path and file format without accessing the file.

The extended DWG reader keeps placements in `raster_images`. Its `embedded` field holds the class registrations, placement tails, definition names and pixel records for an R2018 save. The writer returns an empty buffer for unsupported embedded data, missing links or inconsistent dimensions. The pixel stream stays compressed.

## Multileader styles

`MLeaderStyle` keeps line, text and block colors, including color book names. Set source handles on a fresh style for the line type, text style, arrowhead block and content block. The writer resolves them through the drawing's tables and rejects missing targets. A zero line type selects ByBlock and a zero text style selects Standard.

Use `ObjectEdit.MLeaderStyle` with the style from `DwgObjectsResult.decode` to change its appearance and default text. The edit keeps the dictionary name, class version and references. The reader recognizes the shorter styles before R2010 and reads the trailing flag from R2013 onward.

## Multiline styles

Both the object catalog and extended geometry reader resolve line types on each multiline style element. Before R2018, `linetype_index` counts table entries other than ByLayer and ByBlock. From R2018, `linetype_handle` points to a line type record.

For a new drawing, declare each custom line type in the drawing table and use its name in the style. For an existing drawing, `ObjectEdit.MLineStyle` changes cap angles, flags, offsets, colors or description while keeping the style name, element count and line type references.

## Field values and insert clips

Use `ObjectEdit.Field` with the field returned by `decode`. Set its code, typed value, display string and stored string length together. The patch does not run a field evaluator or refresh the host label. Named child values may change in place. The writer keeps the parent, children, object references and handles inside values. `ObjectEdit.FieldList` changes the stored flag while preserving the ordered list of fields.

`ObjectEdit.SpatialFilter(handle, filter)` can replace the clip on the same insert. Supply two corners for a rectangle or three or more points for a polygon. The two optional clipping planes and both transforms are independent. Invalid sizes, nonfinite coordinates or a different insert reject the batch.

## Break points and index records

For `ObjectEdit.BreakData(handle, points)`, start with the point list from `decode`. Edit positions, flags, identifiers and existing subentity paths. Keep the point count, version fields and reference targets. R2010 saves the reserved bit set. Later versions preserve the reserved short.

`ObjectEdit.Index` takes a handle, Julian day and milliseconds. `ObjectEdit.IdBuffer` changes the flag byte while retaining every object ID. The host rebuilds its own acceleration data. Vellum keeps spatial and layer index caches intact during unrelated edits.

The catalog recognizes fixed dummy, long transaction, plot style placeholder and project records. A project reports its declared byte count and any complete inline payload. Storage in a separate section stays in the source file.

## Nested dictionaries

For a new R2018 drawing, `NamedObjects.tree` holds named roots, dictionaries and XRecords. Assign each dictionary and record a unique nonzero input handle. Use `roots` for key and handle pairs in the named objects dictionary. Each nested key belongs to the dictionary that contains it. An owner of zero lets the writer infer the parent.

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

A default must name a direct member. The writer checks names without regard to ASCII case and rejects repeated ownership, cycles and unreachable objects. A tree record can point to another tree object or a drawing entity. Forward references work in any declaration order.

## Entity extension dictionaries

Use `objects.tree.extensions.push((entity, key, target))` to attach a dictionary or XRecord to a drawing entity. Use the entity's input handle and the target's input handle. Set the target owner to the entity handle or zero. Existing field, clip and Map 3D entries share the same extension dictionary. Conflicting keys reject the write.

After opening a drawing, use `catalog.xrecord(handle,key)` for a direct entry or start at `catalog.extension_dictionary(handle)` and call `catalog.store.resolve_dict_path` to follow nested keys. An explicit extension link must point back to its owner. If the link is missing, the catalog chooses the lowest matching ordinary dictionary handle. This fallback excludes dictionaries as hosts, since their children can be ordinary entries.

## Material assets

`Material.assets` holds the advanced properties and the two checker colors for each of the diffuse, specular, reflection, opacity, bump, refraction and normal maps. These values come from the material's extension dictionary. File and procedural sources remain independent in the native material body. Set the same assets on `dwg.writer_ac32.Material` when creating a drawing.

Use `ObjectEdit.AdvancedMaterial` with the handle of the `ADVMATERIAL` XRecord for advanced property changes. The four scales are ratios in memory and percentages in the drawing. The patch keeps unrecognized entries, fills missing properties and refuses undecodable payloads. Edit checker entries by ordinal with `ObjectEdit.Values`. Keep the asset fields unchanged when editing the parent with `ObjectEdit.Material`.

## Viewport and mesh properties

Use `catalog.viewport_annotation_scale(viewport)` to get a scale handle and `catalog.mesh_texture_coordinates(mesh)` for the UVW points. Pass a layer handle and a record kind such as `.LayerViewportColorOverride` to `catalog.layer_viewport_overrides`. It returns the viewport handle and typed value for each matching entry.

Pass `dwg.delta.ObjectEdit.Property(owner,change)` to `patch_objects` with the original owner handle. Use `.ViewportScale(scale)`, `.MeshCoordinates(points)` or `.LayerOverride(viewport,value)`. Override values include `.Alpha(n)`, `.Color(n)`, `.Lineweight(n)` and `.Linetype(handle)`. An existing XRecord can gain another viewport section. Scale, viewport and linetype targets must already exist in the drawing. Missing records, incomplete payloads and ambiguous reference lists reject the transaction. Unrelated entries keep their original bytes.

Use `write_dwg_ac32_properties(d,ext,move tree,move scales)` for a new R2018 drawing with properties on layers, viewports and subdivision meshes. Give each host a distinct nonzero input handle. Add each record to `tree.records` and its owner, key and record handle to `tree.extensions`. The writer remaps references to entities, layers, viewports, meshes, scales and linetypes.

For a layer override, use `model.objects.override_section(value)` with `record.set_viewport_override` and use `model.objects.property_name(model.objects.override_kind(value))` as the key. For mesh coordinates and viewport scales, the corresponding record kinds are `.MeshTextureCoordinates` and `.AnnotationScale`.

## Inverted clips

A spatial filter stores the polygon that remains visible in `boundary`. For an inverted clip, put the original rectangle or polygon that should be hidden in `inverted`. The caller supplies both lists in filter coordinates. An empty `inverted` means an ordinary clip.

The reader accepts an inversion only while its stored comparison list matches the filter boundary within one billionth of the largest absolute coordinate, with a minimum tolerance of one billionth. A stale record leaves the ordinary clip in effect.

New R2018 drawings place both lists under the filter's own `ACAD_XREC_ROUNDTRIP` entry. A source edit through `ObjectEdit.SpatialFilter` updates that entry and the filter together. Clearing `inverted` removes both lists, keeps any other data and retains the record handle even when the record becomes empty. Adding an inversion to an existing drawing requires that entry to exist.

## Embedded raster images

Pass an image's `def_handle` to `catalog.embedded_image_definition` for the IMAGEDEF values and embedded name. `catalog.embedded_image_picture(def_handle)` follows that name through `AECI_EMBED_IMAGE_DATA_DICT`. It returns the width, height and original CCITT Group 4 bytes. Dimensions must agree with the definition. Use `catalog.embedded_image_source(pixel_handle)` to read the original path and file format without accessing the file.

The extended DWG reader keeps placements in `raster_images`. Its `embedded` field holds the class registrations, placement tails, definition names and pixel records for an R2018 save. The writer returns an empty buffer for unsupported embedded data, missing links or inconsistent dimensions. The pixel stream stays compressed.

## Multileader styles

`MLeaderStyle.set_block_scale` changes all three axes. `uniform_block_scale` returns a value when adjacent axes differ by less than 1e-10. Use `set_block_rotation_degrees` and `block_rotation_degrees` for angle conversion. The stored angle uses radians. Scale and rotation enable flags are independent.

## Measuring and plotting

`Scale.metric()` and `Scale.imperial()` return the standard catalogs in drawing order. Their handles start at zero. Assign input handles to scales you reference from other objects. `factor()` converts drawing units to paper units and `inverse_factor()` reverses the conversion. A ratio label rounds to the nearest integer.

`PlotSettings.set_standard_scale(code)` accepts codes 16 through 31 and writes both units and the factor. Use `set_custom_scale(paper,drawing)` for other ratios. `set_plot_window(a,b)` accepts opposite corners in either order. Printable dimensions subtract both margins on each axis.

`ImageDef.with_dimensions(path,width,height)` starts with unit pixel size. Set dots per inch with `set_resolution_dpi` or pixels per centimeter with `set_resolution_ppcm`. The physical dimensions use the chosen unit. Path and extension queries work on the stored path without opening a file.

`MLineStyle.standard()` places two lines half a unit to either side. Sort the elements before creating geometry when their offsets need to run from low to high. Ties retain their original order. Multiline style angles in the model use degrees.

## Named table cells

Use `model.cells.TableStyle.from_settings` to build a table style with title, header and data rows. Call `create_cell_style(name, source)` with an existing cell name to copy its formatting, or an empty string to start with default formatting. The method returns a new ID. Find a row in `overrides` by `cell_index(name)` or `cell_index_by_id(id)`. The second item in each pair holds the named cell. The three built-in row names cannot be renamed or deleted.

Use `set_edge_hidden` on the named cell for a grid edge and `set_merge_all` or `set_margins` on its style. Push the finished style into `NamedObjects.native_table_styles`. Fresh R2018 files list basic `table_styles` first, then native styles. Nonzero text style and linetype handles must identify symbols in the input drawing. Template references and legacy cell maps require the source drawing.

Set `settings.annotative` on a native table style or a member of `ExtendedDxfDoc.named_table_styles`. Basic DWG styles expose `annotative` directly. The marker follows the same absent, enabled and disabled states as text styles. Extended DXF saves update the stored object while preserving other applications. R2018 DWG saves register `AcadAnnotative`. A DWG object patch can change the marker alongside cell edits if that application is already registered.

Use `ObjectEdit.TableStyle` with a decoded modern style to append cells, rename custom cells and add grid edges in an existing drawing. A new cell with no font uses the drawing’s Standard text style or its first available text style. A copied cell keeps its source font. Existing cell IDs, row names, font references and border linetypes stay fixed. Removing cells from a source drawing is rejected because tables may reference them by ID.

## Linked table data

For a table row with nonzero `grid_index`, read `table_grids[grid_index - 1]` from the extended entities. The grid keeps the display cells and, when available, the full `content` including additional values, tooltips, styles, attributes, data links and merged ranges. DWG holds geometry in each content cell. DXF stores it in the grid’s separate `geometry` vector in row order.

The extended DXF reader follows the table extension dictionary and the table section of `ACAD_XREC_ROUNDTRIP`. It checks content and geometry dimensions separately. If one target is invalid the other can still be read. Check `table_issues` for the table handle and reason. The original DXF objects stay in the document for saving.

The extended DXF writer and the DWG geometry converter create linked table data for R2007 and later. A fresh table gets its own extension dictionary and roundtrip XRecord. A field used by the linked content gets a separate copy, including nested fields, so the original remains owned by the table. The root dictionary lists tables and mapped styles under `ACDB_RECOMPOSE_DATA`.

Changing a display string replaces that cell’s old contents and cached field in both representations. The writer retains adjacent contents, custom data, formatting and geometry. For an existing table it updates the recognized object bodies in place in the DXF record sequence, keeping the surrounding owner, reactor and private data. An existing extension with malformed or missing linked content stays intact.

### Save selected DXF object edits

Read the original bytes with `dxf.ext.read_dxf_extended`, make edits on that document, then call `dxf.ext.patch_objects(original, doc, handles)`. Pass each changed application object or XRecord handle once, in any order. The result keeps unselected bytes, including geometry, class numbers and unknown objects. A change to group membership also selects the corresponding reactor links. Binary input keeps its original group code width.

The patch checks each selected source record against the version first read. A missing, stale or repeated record rejects the whole patch. Reopen the result before starting the next transaction. Use `patch_fields` for fields and `patch_map_data` for Map rows. If `replace_material` changes an `ADVMATERIAL` XRecord, selecting the material also patches that record.

### DXF draw order and groups

Use `doc.objects.get_sortentstable(handle)` to read `(sort_key, entity_handle)` pairs. To change the stacking order, pass the table handle and a list of its entity handles to `doc.set_draw_order(handle, members)`. List every member once, from back to front. The method redistributes the existing sort keys. Entities outside the list keep their positions. Repeated members or ambiguous keys reject the change.

Call `doc.replace_group(move group)` to set the description, unnamed flag, selectable flag or members of an existing group. Keep its name and owner. Use `group.add_entity(handle)` and `group.remove_entity(handle)` before replacing it.

Pass the group handle to `dxf.ext.patch_objects`. A membership change adds or removes the corresponding group reference under `ACAD_REACTORS` on each affected entity. Multiple groups can change the same entity in one patch. Missing or ambiguous entity handles reject the transaction. Geometry and unrelated links are preserved.

A new sort table in `write_dxf_extended` takes explicit keys. Choose unique keys and provide the owner dictionary, block record and entity references.

### DXF scales and image definitions

Use `doc.objects.get_scale(handle)` and `doc.objects.get_imagedef(handle)` to inspect a definition. Copy the result with `to_owned()` and edit the copy. Scale units must be positive. Image resolution codes are 0 for unspecified, 2 for centimeters and 5 for inches. Editing the file name updates the path on linked images in memory without opening the file.

Call `doc.replace_scale(move scale)` or `doc.replace_image_definition(move image)` and pass the handle to `dxf.ext.patch_objects`. Both methods retain the original owner and version fields. Repeated values for one setting make the edit ambiguous and cause it to fail.

### DXF XRecord values

Call `doc.set_xrecord_value(handle, index, value)` to replace an entry by its zero-based position. Keep its type and use one `.Point3D(x,y,z)` entry for a coordinate group. Strings may contain tabs, line breaks and carets. A binary chunk can hold up to 127 bytes. Handles and incomplete records are read-only.

`model.objects.xrecord_value_type(code)` gives the shared DWG and DXF value type. The first 280 group holds the cloning flags. Later 280 groups are byte values. Groups 330 through 369 populate the ordered reference list. During a patch, unedited entries retain their original spelling in a text DXF, including omitted point coordinates.

### Class registrations

Read `doc.classes` from an extended DXF document or call `catalog.class_registry()` on a DWG object catalog. The registry preserves declaration order and class numbers. Use `by_number` for a proxy reference, `by_name` for a DXF name, or `get_exact(dxf, cpp)` when two registrations share a name. DXF names ignore ASCII case. C++ class names are case sensitive.

`model.classes.Registry.add_or_update` changes the count of a matching name. `add_exact` keeps a second C++ class under that name. Both return the assigned number or `.None` if the available class numbers run out. `push_preserving` imports an existing number. `update_defaults` adds missing built-in classes. `retain_legacy` keeps the older DWG class set and renumbers it from 500.

The DXF writer emits proxy classes in reference order, updates proxy ordinals and includes unreferenced source declarations. DWG class entries expose the schema version, maintenance version and two reserved fields. Use `dwg.sections.write_classes_section(registry, version, maintenance, page)` for a complete DWG class section, including its sentinels and CRC. `read_classes_page` accepts the same version and code page. Versions before R2004 omit the instance count and schema fields.

### DXF proxy objects and registered classes

Call `toolset()` on a DWG class or proxy class, or `doc.object_toolset(handle)` on an extended DXF document. The C++ class and registering application distinguish toolsets that share a DXF name. `model.classes.toolset_of(dxf, cpp, app)` also accepts a name alone when both metadata fields are empty. An unknown class returns `.None`.

DXF Map 3D display maps, styles and feature source records use the declared class when present. `model.classes.map_object(name)` supplies the fallback registration. Use `registered_object(handle)` to inspect the ordered groups.

Use `doc.proxy_object(handle)` on an extended DXF document to inspect an `ACAD_PROXY_OBJECT`. Its `streams()` method returns the binary payload and string stream in separate buffers. Each keeps its declared bit length. To change the payload, call `set_streams(data_bits, data, text_bits, text)` on the record, then `doc.replace_proxy(record)`. Objects carrying their own DXF groups reject binary replacement. The writer updates class numbers when the class list changes.

`doc.registered_object(handle)` reads ordered properties from a registered-class envelope or a direct wrapper, refedit tracker, xref panel, nonpersistent collection or McDbContainer2 record. Use `doc.set_registered_property(handle, index, value)` to replace a value of the same type. Handles are read-only. The index is zero-based and distinguishes repeated codes in a subclass.

### Native class bodies

Use `catalog.registration(handle)` to inspect a registered DWG entity or object without decoding its payload. Call `catalog.class_record(handle)` to copy the native bytes, source version, owner, reactors, extension handle and cached graphics. The copy lasts independently of the catalog. `record.streams()` returns fresh main, text and handle cursors positioned after the common data. Pass `record.bytes()` to their read methods.

`record.preview()` keeps the order of type 6 polylines, Unicode labels, fill resets and unrecognized opcodes. Use `model.preview.decode_profiles(record.graphics.view_of())` for just the finite polylines. A damaged frame returns no preview. A malformed individual polyline becomes an unknown opcode, leaving neighboring records available.

### DXF data tables and links

Read a standalone `DATATABLE` or `ACDBDATATABLE` with `doc.data_table(handle)`. Call `doc.replace_data_table(handle, table)` after changing values, flags or column labels. The table name, dimensions, column kinds and referenced objects must stay the same. The reference kinds distinguish object IDs, hard and soft owners, and hard and soft pointers. Unsupported column types stay in the saved document.

Use `doc.data_link(handle)` for the connection settings, timestamp, linked handles and optional custom data map. `doc.replace_data_link(handle, link)` rejects changed targets, changed map sizes and invalid values. It never opens the external data source. Both replacement methods return false on failure and leave the record intact.

### DXF materials

Use `doc.material(handle)` to read surface colors, six mapping channels, transform matrices and nested procedural textures. A map with no source group defaults to a file texture. Missing matrix entries use the identity matrix. The reader recognizes textures placed after the source or after the matrix. The writer places a procedural texture beside its source so the reader can associate it with the correct map.

Pass the edited material to `doc.replace_material(handle, material)`. It can also update `assets.advanced` in an existing `ADVMATERIAL` XRecord while preserving unrelated entries. The material name and checker links stay fixed. Built-in materials, unknown body groups and unsupported texture structures keep their original bytes and reject replacement.

### DXF visual styles

`doc.visual_style(handle)` reads the display settings and ordered properties. Older records use 24 fixed slots. R2010 uses 28 named groups with an operation flag per value. Later records declare the number of properties. Vellum reads the layout from the record, including files where it differs from the header version.

Use `doc.replace_visual_style(handle, style)` to update a style. Change either a named display setting or its corresponding property. Conflicting values, property type changes and layout changes reject the edit. A successful edit updates `doc.ext_entities.visual_styles` immediately. Legacy styles restored from `ACAD_XREC_ROUNDTRIP` are read-only.

### DXF lighting, backgrounds and display

Use `doc.scene_object(handle)` to inspect a sun or sun study, a light list, the six background types, render history and environment or global settings, motion and camera paths, and raster or wipeout display variables. The result is a `dxf.ext.SceneObject`. The record holds settings only. Opening the document never loads an environment image or runs a renderer.

`doc.replace_scene_object(handle, value)` accepts the original class and linked object handles. A sun study can change its date list, time range, selected hours and viewport grid. Output type zero requires a sheet set. The DXF sun uses an indexed color. Failed replacements keep the original record.

### DXF rendering presets

`doc.scene_object(handle)` also reads standard render settings, Mental Ray and RapidRT presets, and graphics device properties. The standard preset stores its predefined flag from R2013 onward. RapidRT stores it after the filter size. Mental Ray has no such flag. `doc.replace_scene_object` rejects a flag the record cannot store. Graphics device highlights and shader settings retain all 64 bits.

## Semantic inventory

Use `model.inventory.Index.from_document(doc)` for the current in-memory tables and entities. For the native DWG records, call `objects.inventory(doc)` with the results of `dwg.objects_reader.read_dwg_objects` and `dwg.reader.read_dwg_bytes` on the same input. The DWG pass also sees block delimiters, attributes, vertices, sequence ends, native object records, class names and non-entity extended data. The document provides the header, summary and preview payloads.

Resolve a handle with `index.resolve(h)`. Zero identifies the document. A missing target returns `None`. A node has a kind and an index in its source. Use `index.type_name(node)` to read the shared type name. In a document the source index is the table row or entity order. In a DWG it is the handle entry. Rebuild after editing.

`index.outgoing(h)` borrows a contiguous slice of ownership, extension dictionary and reactor links without copying it. To include links from unresolved table controls, scan `index.links`. Both endpoints are handles. An undecodable application payload has absent values. The skipped count reports damaged records detected during indexing. A zero count alone does not prove file fidelity.

For a text or binary DXF use `dxf.reader.inventory(bytes)`. The source index is the byte offset of the record. The inventory describes the file before a reader adds default tables, objects or classes. It includes BLOCK, ENDBLK, VERTEX and SEQEND records. Both inventories link underlay definitions to their owner. Table control links are available through `index.links`. Records without a stored handle can be visited by position. Handle zero still resolves to the document. Non-entity data uses the matching APPID handle, or zero if no entry matches by ASCII case.

## Registered applications

Fresh R2000, R2004, R2007 and R2018 DWG saves carry the registered application names in the document, even when no extended data uses them. R2018 also registers names introduced through `NamedObjects.xdata`. Entries that match by simple uppercase share one record. ACAD is built in. For other names the first table spelling wins. A new DWG assigns new handles. Use the returned drawing to resolve them.

Call `dxf.reader.unused_app_ids(bytes)` or `objects.unused_app_ids()` on a DWG object reader result. Both return stored APPID handles. An incomplete scan returns `None`. This query leaves the file untouched. It protects ACAD, writer-generated applications, dictionary owners and applications referenced by extended data, including subordinate and unrecognized records. It also keeps applications on anonymous geometry used to render annotative text. Legacy DXF entries with no stored handle are omitted. DXF compares names with Unicode simple uppercase.

### Edit DXF line styles

Use `ExtendedDxfDoc.replace_mlinestyle` to change offsets, line types, cap angles in degrees and colors on an existing style. The drawing keeps the original number of elements because MLINE vertices reference their positions. True color edits need AC1018 or later. Fresh saves to older formats choose the nearest indexed color.

`replace_mleaderstyle` edits leader settings, block transforms, arrow sizes, text and colors. Both methods keep dictionary names, owners and linked handles. The source version and existing style groups determine which attachment and flag fields can be changed. A rejected replacement leaves the drawing unchanged. Pass the edited handles to `patch_objects` for a text or binary source edit. Extended saves also retain reactors, application groups and extra fields.

### Relink external files in DXF

Call `ExtendedDxfDoc.relink_definition` with a definition handle and a nonempty path, then include that handle in `patch_objects`. It supports raster images, PDF, DWF and DGN underlays, both point cloud definitions and coordination models. It changes the stored path without opening the external file.

The typed records in `ext_entities.underlay_defs`, `cloud_defs` and `coordination_defs` also let you change pages, load state, bounds, point counts and host visibility. Keep record order, class, owner and handle intact. The patch retains reactor and extension links, other application data and unrecognized groups.

### Edit an existing geographic reference

In a DXF read with `read_dxf_extended`, edit `geodata[i].data` or update the existing model-space reference with `set_model_space_geodata`. Pass the original geographic record handle to `patch_objects`. The patch keeps its owner, host block, version, reactors, extension dictionary and application data. The model accepts coordinate-system definitions, control point pairs and triangular faces indexed from zero. DXF and DWG reject nonfinite measurements and invalid mesh references. A partial mesh point or face prevents a source patch.

The DXF writer emits version 1 datum and WKT tags and keeps legacy Civil fields separate from the control mesh. In newer versions it splits long coordinate-system definitions across continuation groups and retains an existing standalone WKT group. A new model-space reference needs a full save to include its block and dictionary links.
