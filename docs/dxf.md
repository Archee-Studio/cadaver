# DXF annotations

A label can occupy several records. A drawing may store a copy for each drawing scale, with additional MTEXT records for columns. Vellum uses the recomposition dictionary, layer scale records and extended data to assemble the logical label. An unrelated entity on the same layer stays separate.

| To read | ASCII | Binary |
| --- | --- | --- |
| Logical entities | `dxf.reader.read_dxf_bytes` | `dxf.binary.read_binary_dxf` |
| Stored entities | `dxf.reader.read_stored_bytes` | `dxf.binary.read_stored_binary` |
| Copy handles and column pieces | `dxf.reader.read_annotations` | `dxf.reader.read_annotations` |

The binary reader uses offsets into the binary input. When recomposition succeeds the logical document keeps the original bytes, including any records that have no editable fields.

## Saving an edit

Use `translate_entity` on the logical document. Translation updates the coordinates of the stored copies and their column and border records. The checked writers preserve the original section order, owners, handles and extended data for the annotations.

| Output | Checked writer |
| --- | --- |
| ASCII DXF | `dxf.writer.write_dxf_full_checked` |
| Binary DXF | `dxf.binary.try_write_binary_dxf` |
| Original encoding with edited spans replaced | `dxf.writer.write_dxf_delta_checked` |

For a drawing with decomposed annotations, even a full save uses the original storage. Keep the source entity order, version and layers. The checked writers reject additions, removals and unsupported edits to the logical annotation. They do not create new annotation scales or rebuild arbitrary table edits. Use the checked functions when writing a file. On an unsupported annotation edit the convenience functions preserve the source instead of reporting the failure.
