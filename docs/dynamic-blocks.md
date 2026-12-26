# Dynamic block properties

Run `vellum properties drawing.dwg` to list definition handles and their inserts as JSON. Handles are hexadecimal strings. Pass a definition handle for the defaults, or an insert handle for the saved values at its scale.

```sh
vellum properties drawing.dwg
vellum properties drawing.dwg 3EC
vellum properties drawing.dwg 51B
```

The command checks direct block pointers as well as stored representations. Unknown handles yield an error. The result includes hidden properties so a caller can inspect them before filtering on `show` and `visible`.

## Library

Read the object section with `dwg.objects_reader.read_dwg_objects`. Build a `dwg.dynamic.Catalog` once per object result. Its `definitions` index maps block record handles to graphs and its `instances` index maps cached representations to definition handles. Rebuild the index after changing the object graph.

Call `catalog.properties(objects, definition, instance)`. A default `dwg.dynamic.Instance {}` reads the definition. For an insert provide its handle and three scale factors. When representation data supplies the definition, a zero definition handle selects it automatically. An unrelated definition yields no rows. Nonuniform scale also yields no rows. A malformed saved parameter reports its evaluation node.

The result follows graph order. Each property carries the parameter handle, display name, description, type, units, flags, value and choices. Unit 1 is an angle in radians. Units 2 and 3 scale with absolute insertion scale and its square. The visibility state controls which other properties appear. Lookup choices keep the first occurrence of each label.

The catalog reads stored and default values. It does not solve a new constraint system or regenerate the geometry of a changed insert. On five R2018 drawings with distance, angle, lookup, point, polar and XY parameters, 61 rows matched acadrust on handle, name, value, type, units, flags and choice count. That comparison excluded choice contents and descriptions.
