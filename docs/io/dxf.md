# DXF annotations

A label can occupy several records. A drawing may store a copy for each drawing scale, with additional MTEXT records for columns. Cadaver uses the recomposition dictionary, layer scale records and extended data to assemble the logical label. An unrelated entity on the same layer stays separate.

| To read | ASCII | Binary |
| --- | --- | --- |
| Logical entities | `dxf.read.bytes` | `dxf.binary.read` |
| Stored entities | `dxf.read.stored` | `dxf.binary.read_stored` |
| Copy handles and column pieces | `dxf.read.annotations` | `dxf.read.annotations` |

The binary reader uses offsets into the binary input. When recomposition succeeds the logical document keeps the original bytes, including any records that have no editable fields.

## Saving an edit

Use `translate_entity` on the logical document. Translation updates the coordinates of the stored copies and their column and border records. The checked writers keep section order, handles and extended data. When a conversion assigns a new handle to model or paper space, dimensions follow that space. Reactor links and child attributes keep their own references.

| Output | Checked writer |
| --- | --- |
| ASCII DXF | `dxf.write.full_checked` |
| Binary DXF | `dxf.binary.write_checked` |
| Original encoding with edited spans replaced | `dxf.write.delta_checked` |

For a drawing with decomposed annotations, even a full save uses the original storage. Keep the source entity order, version and layers. The checked writers reject additions, removals and unsupported edits to the logical annotation. They do not create new annotation scales or rebuild arbitrary table edits. Use the checked functions when writing a file. On an unsupported annotation edit the convenience functions preserve the source instead of reporting the failure.

## Character encodings

DXF from R2007 onward uses UTF-8. Earlier drawings declare their encoding in `$DWGCODEPAGE`, with ANSI_1252 as the default. Every DXF that Cadaver writes carries the variable; from R2007 it names the page of the drawing, not the encoding of the file. The ASCII and binary readers check both header variables in either order. Legacy pages use the scalar reader so that entity offsets still refer to the original bytes. MTEXT continuation groups are joined before decoding, even when a character crosses a group boundary.

`dxf.codepage` shares the encoding tables in `bits.legacy` with the DWG readers and writers. Single-byte pages use an upper-half table with a separate Arabic percent sign for DOS864. `bits.cjk` handles Shift JIS, GBK, Big5, Korean and Johab. Johab reuses the Korean table for KS rows. An invalid unit becomes U+FFFD.

For R13 through R2004, set `CadDocument.code_page` or `Doc.header.code_page` before writing. A legacy DXF read sets this field automatically. Full saves and edits use native bytes when they decode back to the original character. For an unavailable character the writer emits `\U+XXXX`, with two escapes for a surrogate pair. A literal backslash starting an escape is protected. MTEXT is split again at 250 bytes after encoding. The R12 ASCII exporter continues to use Unicode escapes for non-ASCII text.

Each nonempty row in `bits/cjk_pages.blood` covers 256 codes. The first 64 bytes store sixteen groups of a 16-bit occupancy mask and an 8-bit count of preceding values. A population count below the queried bit locates the value in the packed tail. Each value takes three six-bit digits, least significant first, starting at ASCII 48 and skipping the backslash. This permits direct lookup in both directions without runtime table construction. See [third-party notices](../../THIRD_PARTY_NOTICES.md) for the data sources.

## Text and columns

The text value in memory contains actual line breaks. ASCII DXF uses caret escapes and binary DXF uses literal bytes. Long MTEXT values use group 3 continuations and a final group 1. Each part fits in 250 bytes, with complete UTF-8 characters and complete caret escapes. Dimension override text uses the same caret escapes in group 1, including the R12 writer, so the stored value cannot split the following group-code lines. Leading and trailing spaces are kept (a single space suppresses dimension text).

`TextRow.layout` holds thickness, generation flags and the extrusion normal. `MText.frame` holds the writing direction vector and normal. Its `layout` stores measured extents, line spacing and column settings. Its `background` holds fill, scale, colour and transparency. Manual column heights live in `MText.heights`. The direction vector takes precedence over group 50. Rotation in memory uses degrees.

R2007 through R2013 store columns in ACAD extended data. R2018 stores them in an embedded object. Its group 10 is an axis and group 11 repeats the insertion point. Translating a label moves both copies of the insertion point. Earlier DXF versions omit column layout, and the R12 text writer emits separate TEXT lines.

## Block attributes

The INSERT row carries its block name and the resolved block record handle. `InsertPattern` stores row and column counts, spacing and the extrusion normal. The scalar, SIMD and binary readers bind BLOCK base points to their BLOCK_RECORD entries. The block name drives a new write, so handles can be reassigned without changing the definition.

An INSERT and its ATTRIB records through SEQEND form one editable span. The scalar, SIMD and binary readers keep the source for those spans. Saving a translation moves each attribute insertion and alignment point in the attribute’s coordinate system. The embedded MTEXT insertion moves in world coordinates and its direction vector stays fixed. An unchanged sequence can be copied directly. The writer reserves handles for the child records before it allocates table handles.

Use `dxf.extended.read` for typed ATTRIB and ATTDEF values from ASCII or binary DXF. This API converts binary to text before decoding extended entities. Their source spans refer to the converted text. The sequence determines the parent INSERT even in files that put the block record handle in group 330. A nonzero `embedded_index` selects the entry at `embedded_index - 1` in `attribute_text`. Each entry holds the original group 1 fallback and the embedded MTEXT layout. Use `ext_entities.set_attribute` to change the formatted value. The R2018 extended writer retains a matching fallback, including an explicitly empty one, or derives a plain value when it becomes stale.

For pre-R2018 DWG and DXF files, the extended readers use the `ACAD_MLATT` XRECORD to recover the original attribute tag. A complete embedded object also restores the formatted value, frame, mask and line spacing. References to other lines only merge attributes from the same INSERT or definitions from the same block. An incomplete record leaves the source lines intact. Editing the base document preserves its original sequence.

When writing an older DXF from extended geometry, Cadaver splits each multiline value at `\P`. The first line keeps the attribute handle. Each continuation follows the text rotation at a pitch of five thirds of the height times the line spacing factor. The first line’s extension dictionary links the real tag and MTEXT to all the numbered lines. Editing an existing extended DXF reuses continuation handles that still have dictionaries. R2018 stores the embedded text directly.

The extended writer saves the extended entities and their attribute sequences. Use the document writer to preserve the other geometry in a drawing.

For conversion from AC1032, `geometry` groups attached attributes by their parent handle, writes the real INSERT or MINSERT followed by its attributes and one SEQEND, and writes ATTDEF inside its owning block. When constructing a drawing, give each parent and block record a distinct nonzero handle. Set the attribute owner to its INSERT handle and the definition owner to its BLOCK_RECORD handle. The R2018 writer remaps both when it assigns new handles.

Group and XRECORD names are resolved from dictionary entries after all objects have been read.

### Viewport and mesh properties

On an extended DXF document, call `annotation_scale`, `mesh_uv` or `viewport_overrides` with the owning handle. For layer overrides also pass a `model.objects.RecordKind` for color, alpha, linetype or lineweight.

Use `set_annotation_scale`, `set_uv` and `override_layer` to edit or create those records. Each returns a Boolean. The owner must already exist and a layer override also needs a viewport. Scale and linetype handles refer to existing drawing objects. A scale edit writes the standard annotation scale key even if the source used an alias. Save the extended document to keep its extension dictionaries.

## Embedded text and position markers

The R2018 DWG writer stores a multiline attribute's display text, single-line fallback and embedded MTEXT layout separately. Read the payload through `ext_entities.attribute_text` using the attribute's one-based `embedded_index`.

Both `POSITIONMARKER` and `GEOPOSITIONMARKER` read into `ext_entities.position_markers`. The writer uses `POSITIONMARKER`. The first group 40 sets the radius and the second sets the landing gap. The two group 290 flags separately control visibility and the framed label. Plots show a crosshair with the visible label, using the marker notes when the label is absent.

## Leaders

A straight LEADER can store a short hook as a vertex just before its endpoint. The reader recognises the hook by its direction and length, using the dimension style and ACAD overrides. Its logical vertices exclude this extra point. The writer and plotter reconstruct it from the same geometry. Block and annotation offsets are independent.

A MULTILEADER has separate settings at the entity, context, root and line levels. A nonzero `MLeaderRow.context_index` locates the entry at `context_index - 1` in `Entities.leader_contexts`. Each root holds a connection point, dogleg, breaks and independent lines. A line indexes a range of `mleader_verts`. The plotter draws each line to its own connection point, leaving gaps at segment breaks. It draws each dogleg once. Curved leader lines currently use straight segments.

Use `objects.mleaderstyle(handle)` on an extended DXF document to read a named MULTILEADER style. Its dictionary key supplies the name. Group 3 stores the description. The extended writer saves edits to the style, including its three colors and references to the line type, arrowhead, text style and content block. Packed color values can be signed or unsigned on input. The writer also retains application groups, unknown style tags and objects without a typed writer, including materials.

## Tables

Use `dxf.extended.read` for ACAD_TABLE records in ASCII and binary DXF. Each table indexes a row-major slice of `Entities.table_cells`. Empty and merged cells still occupy a slot. For a nonzero `grid_index`, look up `table_grids[grid_index - 1]` for row heights, column widths, merge spans and cell metadata.

The extended writer keeps typed values, formats and field references when the display text is unchanged. To replace a value with plain text, edit the corresponding `table_cells` entry. This clears the stale field reference on save. The reader uses cached field results and does not evaluate formulas.

Plotting follows the table direction and the stored dimensions. The layout skips internal borders of merged cells. Missing dimensions use estimated spacing. Cell fonts, border styles and block previews are approximate. Layout skips grids with more than one million cells.

## Reading MTEXT across formats

DWG serial and parallel reads share a decoder for the writing axis, normal,
spacing, extents, background and column settings. For decomposed annotations,
the total width equals one column width plus the width and gutter of each
additional column. The first stored column shifts along the normalized writing
axis according to the attachment and flow direction. Top-to-bottom text
uses the cross product of that axis with the extrusion normal.

AC1032 output records the supplied column heights for a manual dynamic layout.
Their actual count takes precedence over a stale column count. Both frame-only
and filled backgrounds can carry scale, color and transparency.

## DWG leader conversion

A DWG LEADER stores the hook direction separately from the origin and offsets. For a straight leader with text or a tolerance, the reader draws the hook when the last segment is more than 15 degrees from the horizontal axis in either direction.

MULTILEADER records from R2007 through R2018 use the same geometry as DXF leaders. Cadaver reads the inline annotation context, each branch and its breaks. R2007 lines inherit the common appearance. The R2018 writer builds a Standard multileader style, resolves block references and writes the text or block content with the stored placement. Block plots apply scale and rotation about the block base point.

Custom style definitions, attribute substitutions inside a content block, nonstandard line types and independent annotation-scale objects can lose detail during conversion.

## Page setups and layout coordinates

`read` reads both standalone `PLOTSETTINGS` and each layout's embedded `AcDbPlotSettings`. Use `layout.settings` for the paper, margins, plot window, scale and shading. The layout's own `plot_flags` and `ucs_ortho_type` come from the later `AcDbLayout` subclass, where groups 70 and 76 have different meanings. The legacy `layout.paper_size` field supplies a fallback when `layout.settings.paper_size` is empty.

`write` writes both kinds of page setup from their typed fields and keeps application groups and unrecognized plot setting tags. DXF uses the plot view name and the active viewport handle. The DWG plot view handle and complete viewport list have no equivalent in this record.

## Imported identities

R12 records can omit entity and block handles. Cadaver reserves source handles before allocating missing ones. When rebuilding an absent block record table, the declared handle seed sets a lower bound for allocation. Model and paper space headers participate in that sequence. For entities without an explicit owner, block membership and paper space group 67 determine the containing record.

Legacy DWG strings and escaped DXF layer names use the same decoder for Unicode code units and supported MIF pairs.

## Modeler bodies

The extended reader returns plain SAT for inline text and SAB bytes for binary bodies. Use the byte span and `is_binary` flag of each `solid3ds` row. Group 3 continues a group 1 value without a newline. The reader removes the text encoding after joining continuations.

Both DXF writers emit inline SAT for older 3D solids and associate R2013 and newer solid handles with binary bodies in ACDSDATA. An unrecognized binary payload stays binary. Conversion to an older release can retain a newer modeler version when a computed surface requires it. For strict conversion, call [the modeler version check](../model/solids.md#acis-records) before export.

For ezdxf 1.4.5, use ASCII DXF for R2000 through R2010 solids. Its binary reader can drop the character following an encoded caret in the SAT end marker even when the document audit succeeds. Cadaver and acadrust both read these binary records. Converting them with `dxf.binary.to_ascii` before loading them in ezdxf preserves the marker.

## Associative networks

Read `Doc.associations` by object handle. Each record stores its owner, reactors, extension dictionary and a typed payload. Actions, networks, variables, 2D constraint groups and dependencies share the `model.assoc` types with DWG. Dependency targets can refer to an object, a named value or a persistent geometry identifier.

Use `write` to save changes. When crossing R2013, the writer moves parameter handles and values between the action body in older files and the action in newer files. Link both records before converting. Only listed parameters whose owner matches the source move with them. Editing the expression of a variable does not recalculate its cached value.

In a value parameter, group 330 can mean either a handle value or the reference that follows a value. Empty values have no tag. When several interpretations fit, the reader assigns extra handles to the earliest eligible arguments, as acadrust does. The order on disk stays intact.

Records with unsupported subclasses, unexpected trailing groups or impossible counts remain in `stored_objects`. A failed parse leaves the following record available to the reader.

Constraint groups use inline nodes through R2010 and a root plus a registry in node ID order from R2013. The writer keeps sparse node IDs, raises the next node ID past the largest live ID and keeps higher saved counters. Links, dimensional dependencies, work planes and spline storage lengths travel with the group. These records describe the constraints. They do not solve them.

Dimension associations use four snap slots. The writer groups references by slot and derives continuation bits from the current list. Snap kinds 6 and 11 can name a second object path. A nonzero dimension handle must still exist in the extended drawing for the link to be written. A zero handle preserves an unbound association.

When a dependency identifies a single face, the writer converts its identifier between the simple and ASM formats at R2013. Lists of multiple faces retain their ASM format.

For persistent subentity managers, a present `final_flag` selects the associative layout with modeling steps. Static managers store their counters and trailing integers without a step list.

Action parameters pair a `ParameterClass` with a `solid.assoc.ActionParameter`. The target describes the base, compound or single-dependency record. The value holds class-specific data such as a cached edge curve, a trimming direction or a view label offset. Keep the class, target and value consistent when constructing new records. A detached edge omits its curve. An ASM body uses inline encrypted SAT. If a model cannot be encoded as SAT, the writer marks the body absent. Call `solid.brep.AcisModel.write_sat` before export to catch encoding errors.

The same map exposes array items and modifications, surface actions, annotation links, view representations, center marks and center lines. An array item stores either a direction or a placement matrix. An optional relative matrix is distinct from the transform on the whole array. The annotation reader accepts both the older parameter-based subclass and the R2013 version and dependency fields. Class names in the shared model use uppercase DXF names without the ACDB prefix.

## Group codes

Use `dxf.groups.name(1032i64)` to get `XDataWorldZDisplacement` or `dxf.groups.number("XDataWorldZDisplacement")` to go back. Both return an option. An unnamed code may still carry a value. `dxf.groups.coordinate` identifies its axis (X, Y and Z are 0, 1 and 2) and the group shared by all three components. World position uses group 101 and displacement uses 102.

`dxf.groups.value_type` reports the logical value. For binary encoding use `dxf.binary.value_type`. Codes 280 through 289 hold bytes in 16-bit fields. Code 105 is a string carrying a DIMSTYLE handle.
