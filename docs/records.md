# Records

A drawing is thousands of small records: a line, a layer, a dimension. Most of them are only a list of fields.

`records` holds one table for each kind. A row says what the field is called, how it is stored, and which versions have it. The DWG and DXF readers and writers all follow the same table, so a field is described once.

Code is written by hand only for what a table can't say: hatches, tables, solids and long text.

- Every table names where its layout came from.
- A layout comes from the published specification or from a drawing we made. It never comes from code under a licence we can't follow.
- A new field needs a drawing that has it.
