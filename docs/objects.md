# DWG objects

Call `dwg.objects_reader.read_dwg_objects(data)` to open a non-graphical object catalog. Start at `named_objects_dict_handle` and follow keys with `store.resolve_dict_path`. The store holds dictionaries, layouts, groups, XRecords, scales, plot settings, image definitions, sort order, multiline styles and fields.

For a catalog handle, `records.lookup(handle)` gives its owner, extension dictionary, reactor count, DWG type code and byte range. The range indexes `object_bytes`, the decompressed object section. It starts at the record size and ends just before the CRC. `reactors(handle)` returns the ordered handles, including an empty list when there are none.

`decode(handle)` reads additional classes on demand. The result distinguishes wipeout and raster settings, image reactors, underlay definitions, block representations, ID buffers, index timestamps, layer indexes, sun settings, geodata, spatial filters and typed data tables. Unsupported schemas and damaged payloads return `.None`. The source bytes stay available. A record without a supported typed body can still have valid ownership and reactor information.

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
