# Drawing fields

Pass a field or a mixture of text and fields to `edit.fields.evaluate_field_code` with a drawing and its header. Inline `AcExpr` formulas accept signed numbers, parentheses, pi, abs, sqrt, round and the arithmetic operators. Powers associate to the left. A sign binds to its operand before a power. Inline numeric values can also come from `AcObjProp` and `AcVar`. The outer formula controls the precision.

Integer sums, differences, products and rounded results have signed 32-bit bounds. Division and powers give real numbers. Without a format, a real result has six decimal places. For example, `%<\AcExpr (10 - 3) * (6 / 2)>%` displays `21.000000`. Division by zero, malformed operands and nesting deeper than 64 levels return `####`. Nonfinite powers follow the reference display for unformatted results.

Fixed precision uses the binary significand times five to the requested precision, with the remaining power of two applied in chunks. Discarded bits decide ties only at the last division. An explicit decimal precision scales the number by a power of ten and rounds half away from zero before formatting. The formatter holds up to 309 integer digits and 16 fractional digits in 37 base-billion limbs. Negative zero prints without a sign.

A comparison against acadrust checked 849 displays, including random finite binary64 values, half steps, nested functions and invalid input.

## Stored fields

Build `edit.fields.Graph` from the drawing’s object store. Call `resolve` with the store, document, header and host handle, or `resolve_handle` with an explicit field handle and host. Rebuild the graph after editing the object links. A missing result lets the caller keep the existing display.

The graph follows owner links through dictionaries. Child indices follow the stored list. A missing entry or an owner mismatch ends that list. Only fields without a list use children sorted by handle. A bounded model checks the resulting prefix in 64 states and 384 transitions. Cycles stop evaluation. Per resolution, the evaluator allows 16 levels, 65,536 visits and a 16 MiB budget for source and substituted bytes.

## Legacy MTEXT

Some older drawings store a compatible rendering in the entity and the original contents in an extension dictionary. The reader follows the MTEXT dictionary to ACAD_MTEXT_2008_RT. It checks the sum of the legacy UTF-16 code units multiplied by their one-based positions before joining the saved chunks or substituting cached FIELD values. This runs before column assembly. A stale checksum, missing child or malformed index leaves the legacy text in place.

FIELD and TABLE share the typed value representation in model.objects.CellValue. The DWG reader also retains field evaluation settings, error information, display strings and named child values.

## Writing a field graph

Pass fields in `dwg.writer_ac32.NamedObjects.fields` to `write_dwg_ac32_objects`. Set a root field’s owner to the input TEXT or MTEXT handle. Give each child its parent’s handle and list child handles in field-index order. Input records may appear in any order. The writer creates the host extension dictionary, the ACAD_FIELD dictionary and the drawing’s ACAD_FIELDLIST. Object references and typed handle values use input entity handles.

A breadth-first traversal rejects unreachable cycles, repeated children, mismatched owners and duplicate roots before encoding. With hash table lookups, expected work is linear in fields, links, text hosts and value bytes. A bounded model checks all 64 assignments of three field owners to three fields and one host against direct owner-chain walks.

Both native and DXF readers expose FIELDLIST and FIELD through `get_field_list` and `get_field` in the object store. For an imported root, follow its dictionary owners back to the label when building a new graph.

## Writing table fields

Use `dwg.writer_ac32.write_dwg_ac32_fields` with the base drawing, extended entities and an owned vector of FIELD records. Give each table a distinct input handle. Set the cell’s `field` to a root handle and the root’s owner to that table. Include the root, its descendants and any label fields together. Object references can name the base drawing’s entities or a table.

The writer assigns fresh handles to the tables and fields, emits a hard pointer in each linked cell and lists the same pointers in row order on the table. A table owns its roots directly. Labels retain their extension dictionaries. All fields share one drawing list. A missing root, a repeated link, a bad grid index or an owner mismatch fails before encoding. Pass the field records explicitly when preserving formulas. The geometry writer alone exports the cell display.

## Editing a DXF field

Read the extended document with `dxf.ext.read_dxf_extended`. To save an edit to an existing field or list, call `dxf.ext.patch_fields` with the original bytes, the edited document and the selected handles. This keeps model entities, paper space, block definitions and annotation columns around the changed records. Text and binary DXF keep unselected bytes. A missing, repeated, stale or mistyped selection fails. Use `patch_objects` to include fields and other supported objects in a single patch. Reopen the saved drawing before the next patch.

The reader joins field code fragments and accepts the inline and named layouts for cached values. A changed record uses named values. Unchanged fields keep their original layout. Unknown groups inside an edited field follow its typed values. The owner, reactors and application data stay in the record.

The extended writer also emits newly authored fields. It writes the extended document only. Use the patch function when a drawing contains base geometry. Modern FIELD values carry flags, units, formats, display strings and typed bodies. Point bodies use group 11 and coordinates. Binary values use groups of up to 127 bytes. Field settings and embedded values have independent scopes for group codes 90 through 98.

## Resolving a batch

Use `edit.fields.Graph.build_for(store, doc)` when resolving many fields against the same document. This indexes MTEXT handles once so each host lookup can determine how to escape child text in expected constant time. Rebuild the index after inserting, removing or renumbering MTEXT. The store-only constructor still works across documents and checks the current document for each call.

## Table formulas

Create an `edit.fields.TableResolver` and bind each table handle to a `model.cells.Grid` and an object store. The binding captures a snapshot. Rebuild it after a cell or field changes. The grid must have one height per row, one width per column and exactly one cell per position in row order.

Call `evaluate` with a host handle, formula, referenced handles and drawing header. The evaluator accepts direct cell addresses, arithmetic, and ranges inside sum, average, mean, min, max, count and product. A reversed range visits the same rectangle in row order. Blanks are skipped in ranges. Referencing a blank directly yields `####`. Missing field links, unknown tables and cycles return no display so the caller can keep the stored value.

`Table(%<\_ObjIdx 0>%).Evaluate(A1+B2)` evaluates against the first referenced table. A nested expression can refer back to a host cell after the closing parenthesis. Evaluation follows up to eight levels of stored cell formulas. One evaluation has a budget of 16,777,216 cell visits and nested formula bytes. A range is clipped to the grid before visiting cells. Each aggregate keeps a fixed number of running totals.

A comparison with acadrust checked 2,890 results, including 2,500 generated formulas with nested operations and formatting.

## Numbers and coordinates

Use `edit.fields.format_with_picture(value, picture, header)` for a measured value and `format_point_with_picture(x, y, z, picture, header)` for coordinates. Expressions, variables and numeric object properties use these rules when given a picture.

- `%lu1` through `%lu5` select scientific, decimal, engineering, architectural and fractional units. `%lu6` follows the drawing. Precision is capped at 16 decimal places and fractions at 1/256.
- `%au0` through `%au4` take radians and display degrees, degrees with minutes and seconds, grads, radians or survey bearings. `%au5` follows the drawing. With a linear mode, flag 2 selects normalized angles and flag 4 keeps the sign.
- `%zs` combines bits 1, 2, 4 and 8 to hide zero feet, zero inches, leading zeros and trailing zeros. `%qf` accepts the same bits shifted left eight places.
- `%pt5%ls[·]%pr1` displays X and Z with one decimal and a middle dot separator. Axis bits are 1, 2 and 4.
- `%ct8[2.54]%ps[Length , cm]` scales and labels a measurement. Invalid reciprocals display `####`. `%nn1` wraps a negative result in parentheses. `%ds44%th46` selects a decimal comma and groups thousands with periods.
- `%bl` selects boolean labels. `%lw1%.2f` converts a lineweight from hundredths of a millimeter to millimeters. `%lw2` displays inches. The three inherited weights keep their names.

The reference comparison covered 7,049 number displays and 2,809 point displays. It included values near a complete turn, inch carries, all eight coordinate masks and multibyte separators.

## Time and DIESEL

Use `edit.fields.evaluate_field_code_in` with a `FieldContext` or set `Graph.context` before resolving stored fields. The default clock is the Unix epoch. Supply an astronomical Julian day in `now_julian`, optional creation and modification times in `file_times`, and the saved and plotting flags. Without explicit file times a saved drawing uses TDCREATE and TDUPDATE with their half-day offset. A stored plot date stays unresolved until plotting. An unsaved drawing displays four dashes for its creation and save dates.

`format_date` accepts a Julian day, pattern and `DateLocale`. Calendar conversion rounds to the nearest second before splitting the day. Regional patterns use the supplied month and weekday names and date and time formats. DIESEL edtime uses English names. A zero Julian day gives January 1 of year zero. The weekday then follows the reference convention for each evaluator, Sunday in the date field and Monday in edtime.

`evaluate_diesel` supports nested arithmetic, comparisons, bitwise operators, string operations, branching, date and angle displays, and variable lookup. Only the chosen branch of if or nth is evaluated. The caller supplies login, variables and environment entries. No operating system lookup occurs. Missing variables return no result. Unknown functions concatenate their arguments.

Each macro evaluation has a 16 MiB work budget for input, expansion and visits. It allows up to 32 levels and 65,536 arguments per invocation. Decimal and angle precision is limited to 16 places. Text case 3 capitalizes the first character and 4 capitalizes each word after whitespace. Both preserve subsequent characters.

A differential run checked 4,356 date and macro displays including dates on both sides of the Unix epoch, carry into a new day, nested branches and Unicode text.

## Composing and editing labels

`FieldTree.compose` takes the host handle, the first free field handle, host kind, template and an ordered slice of `FieldCode` entries. Reserve one consecutive range for the tree. Each entry contains an inline code, an initial display and a vector of input object handles. The template can repeat or reorder children with markers such as `%<\_FldIdx 0>%`.

The result contains the displayed text, its field spans and the ordered FIELD records. Use the display on the label and supply the records to the writer. For a table, assign the first handle to the linked cell. Expressions split into nested records. Each record gets its own object index list. MTEXT doubles backslashes inside substitutions. The label checksum and cached lengths count UTF-16 units.

`Graph.inline_code` expands nested operands into a single editable code and resolves their object indices into one list. `Graph.field_spans` returns half-open UTF-8 byte ranges only when the full current text agrees with the stored child displays. This prevents a stale cache from selecting unrelated characters after an edit. Expansion is limited to 16 levels and uses a work budget to bound repeated references.

A comparison with acadrust covered 400 nested trees. Inline text, reference order, cached text and byte ranges agreed, including repeated handles and non-BMP characters.
