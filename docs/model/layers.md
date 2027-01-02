# Named layer states

Capture the drawing with `edit.doc.save_state`. Set the snapshot mask, visibility and current layer as needed. Store the snapshot in `dwg.write.NamedObjects.layer_states` with `model.layers.store`. Names are matched without ASCII case distinctions. Use `find`, `rename` and `delete` on the same list.

`objects` attaches the extension dictionary to the layer control. Its `ACAD_LAYERSTATES` dictionary owns one XRecord per snapshot. Each entry refers to the new drawing's layer handle. The writer emits ByLayer, ByBlock and Continuous linetypes. Other linetype references fall back to Continuous.

Read the table data with `dwg.read.bytes` and the object graph with `dwg.objects.read`. Call `layer_states(doc.tables)` on the object result. Pass a snapshot and the desired property mask to `edit.doc.restore_state`. The active layer name is available separately in `current_layer` for a caller managing header variables.

Restoration builds two indexes in one pass over the live layers. It prefers the saved handle, then tries the name. With L live layers and S saved entries, expected time is O(L + S) and extra space is O(L) for bounded names. Missing layers are skipped. Two dictionary keys pointing at the same XRecord yield one snapshot.
