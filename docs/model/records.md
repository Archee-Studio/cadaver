# Records

A handle identifies a record in the drawing. A row index identifies it in memory. For example, LINE and CIRCLE have separate arrays in [the document](../../pkg/model/doc/doc.blood). Each can have a row zero. Use `handle_at` for the handle at a position in drawing order.

Start with [entity fields](../../pkg/model/entities/entities.blood), then check both [DWG](../io/files.md) and [DXF](../io/dxf.md) for version differences. For a new field, record the layout source and test a drawing that contains it. Check the value again after saving and reopening.
