# Named layer states

Capture the drawing with `edit.doc_ops.save_layer_state`. Set the snapshot mask, visibility and current layer as needed. Store the snapshot in `dwg.writer_ac32.NamedObjects.layer_states` with `model.layer_states.store`. Names are matched without ASCII case distinctions. Use `find`, `rename` and `delete` on the same list.

`write_dwg_ac32_objects` attaches the extension dictionary to the layer control. Its `ACAD_LAYERSTATES` dictionary owns one XRecord per snapshot. Each entry refers to the new drawing's layer handle. The writer emits ByLayer, ByBlock and Continuous linetypes. Other linetype references fall back to Continuous.

Read the table data with `dwg.reader.read_dwg_bytes` and the object graph with `dwg.objects_reader.read_dwg_objects`. Call `layer_states(doc.tables)` on the object result. Pass a snapshot and the desired property mask to `edit.doc_ops.restore_layer_state`. The active layer name is available separately in `current_layer` for a caller managing header variables.

Restoration builds two indexes in one pass over the live layers. It prefers the saved handle, then tries the name. With L live layers and S saved entries, expected time is O(L + S) and extra space is O(L) for bounded names. Missing layers are skipped. Two dictionary keys pointing at the same XRecord yield one snapshot.
