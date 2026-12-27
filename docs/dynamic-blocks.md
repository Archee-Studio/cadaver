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

## Editing definitions

Call `objects.definition(handle)` for an owned parameter, grip or action. Move the record into a match, edit its payload and put it back into the matching `dwg.dynamic.DefinitionRecord` variant. Pass the original drawing and the list of records to `dwg.delta.patch_dynamic`. The operation returns new drawing bytes. It accepts R2010, R2013 and R2018 files.

Keep the original class, graph node, parent and ordered object references. The writer verifies those against the source, retains the common header, handle stream and trailing data, then rebuilds record sizes, checksums and page offsets. One failed edit rejects the batch. A handle can appear only once.

Use `name` and `description` for the user-facing parameter label. The element identity is separate. A constraint parameter still points at its existing dependency after a definition edit. The patch does not run actions, solve constraints or refresh saved insert geometry.

## Editing associative objects

The same calls accept `Associative`, `Network`, `Variable`, `Dependency` and `Group` records. The last holds the 2D constraint group, including the work plane, geometry, rules, sparse node IDs and links. Dependencies cover object, value and geometry targets. A variable carries its expression, evaluated cell, evaluator and optional cached text. Supply consistent values when editing an expression. Vellum stores these fields without evaluating the expression.

Keep the source dependency order, ownership, subentity IDs, group registry and node connections. The writer preserves the source layout for legacy, inline and registered constraints, including the empty registry suffix. It rejects changes to graph topology. The operation edits existing records only.

## Graphs and components

`Graph` exposes the evaluation graph. Node flags and node data are editable. Node IDs, expression handles, edge endpoints and the order of connections must stay intact. `Representation` carries a block reference and its flags.

`Component` carries the object handle, its class and a typed body. It covers grip locations, proxy expressions, dimension dependencies, snap references, arrays, subentity managers, surface and annotation actions, and action parameters. Keep the same body variant. When editing a composite edge keep its curve types and spline array sizes. For array placements the stored flags determine which transforms and references are present.

`ModelerParameter` exposes the name of an ASM or trimming body parameter. A rename retains the embedded binary model and all following data from the source. To inspect the model, use `objects.decode(handle)`.

In seven R2010, R2013 and R2018 drawings, acadrust compared 122 dynamic block records and 87 associative records before and after a Vellum rewrite. All matched. A second run changed 14 parameter dependency names. The comparison matched the expected fields after those changes.

## Solid history

Read `ACSH_HISTORY_CLASS` with `objects.definition(handle)`. A `History` record contains the owner, active node and display and recording flags. A `Step` record holds the evaluation expression, transform, color, material and typed operation. `step.node_id()` uses a positive evaluation node ID or falls back to the step ID. Matrices use row-major order. The codec transposes them at the file boundary.

Operations cover box, wedge, sphere, cylinder, cone, pyramid, torus, boolean, face color and material, fillet, chamfer, boundary representation, sweep, extrusion, loft and revolve. A fillet preserves the length of each setback list separately. A loft stores each cross section and guide in source order.

A profile exposes its type code and exact bit count. `curve()` reads points, lines, circles, arcs, ellipses, rays, construction lines, lightweight polylines and splines. Arc and circle centers use the stored world coordinates. `modeler()` reads a recognized inline SAB body. Unrecognized bodies stay in the drawing. Edits through `patch_dynamic` keep embedded profiles, BREP data, operand IDs and object references intact. Changing a history field does not rebuild the finished solid.

## Block control and owner handles

DWG uses two implicit entity modes for model space and paper space.
Both readers take the corresponding handles from the block control record.
If an implicit handle is absent, the reader tries the named space record.
An explicit owner stays unchanged.

Bare anonymous names such as `*U` receive the zero-based position of the
record among live control entries. Named records count toward that position.
Unresolved handles do not count, and an existing numeric suffix stays intact.

## Polyline constraints

A geometric edge dependency names its endpoints by stable vertex identifiers. Set `vertex_id` on each `model.entities.LwVertexRow` before writing a constrained polyline. Zero denotes an unnumbered vertex. Keep IDs with their vertices when changing the order.

R2018 writes the native identifier array between bulges and widths. The R2000, R2004 and R2007 writers store the array in `ACAD_XREC_ROUNDTRIP` under the polyline's extension dictionary. The serial and parallel readers prefer native IDs, then a stored array of the right size. They only reconstruct unnumbered polylines. A complete directed chain of geometric dependencies can supply the IDs when a record is missing. At a fork the lowest successor wins. Cycles start at the lowest ID. Partial chains leave the polyline unchanged.

For a document assembled in memory, add directed edges with `model.vertex_ids.Sources.edge` and records with `Sources.record`. Call `sources.restore(mut doc)` to apply them and return the count of restored polylines.

## Evaluated anonymous blocks

Call `catalog.definition(block)` with a dynamic definition or the anonymous block record for an evaluated variant. The lookup reads the `AcDbBlockRepBTag` extension even for a block with no inserts. `catalog.anonymous` holds the anonymous block handles and their definitions. The properties command accepts either handle.

Call `catalog.bind(doc)` after loading a drawing to include direct inserts and tagged variants in `catalog.instances`. A saved representation takes priority over a block pointer. `catalog.visibility(objects, handle)` returns the visibility parameter for a definition, anonymous block or bound insert when present.

To change a tag, use `dwg.dynamic.representation_tag(definition)` as an application update for the anonymous block record in `ObjectEdit.XData`. This writes the tag alone. Keep the representation geometry and saved values consistent with the selected definition.

## Authoring a definition

Start with a declared block record in `doc.tables.block_records`. Give its geometry the block's source handle as owner. Add a `dwg.dynamic.Block` with the same block handle and a separate evaluation graph handle. Each expression needs a distinct source handle and node ID.

```blood
let block = dwg.dynamic.Block.new(700u64, 710u64)
let origin = bits.version.Pt3.zero()
let end = bits.version.Pt3 { x: 3.0, y: 4.0 }
let distance = dwg.dynamic.Parameter.linear(711u64, 1i32, "Length", origin, end)
distance.choices.push(5.0)
distance.choices.push(10.0)
block.add(move dwg.dynamic.DefinitionRecord.Parameter(move distance))
let objects = dwg.writer_ac32.NamedObjects.new()
objects.dynamic_blocks.push(move block)
let variant = objects.create_evaluated_block(mut doc, 700u64)?
```

`Block.add` maintains node order. Set `block.graph.edges` to supply directed links. The writer checks graph endpoints, expression handles and external references. A lookup action can point back to one of its inputs. Such a graph can be stored even when it has no topological evaluation order. It writes native evaluation graphs, geometric parameters, visibility states, grips and actions. Constraint parameters that need separate associative objects and user property tables still require an existing drawing.

`create_evaluated_block` adds a new empty anonymous block with the next `*U` number, sets its representation tag and returns its source handle. Use that handle as the owner of the evaluated geometry. The caller supplies the geometry and any inserts. `objects.copy_evaluated_block_metadata(doc, source, target)` copies application records between declared anonymous blocks in this drawing. Call `write_dwg_ac32_objects(doc, objects)` once to assign final handles and write the drawing.

## Move a definition to another drawing

Call `dwg.writer_ac32.export_block_graph(source_objects, source_block)` on the result of `dwg.objects_reader.read_dwg_objects`. Create the target block and its geometry. Pass a map from old member handles to new handles to `objects.import_block_graph(mut doc, graph, target_block, members)`. Include external references in block XDATA in the map when those records move too. Write with `write_dwg_ac32_objects`.

One export can supply multiple copies. Each import reserves separate handles for the graph, expressions and optional purge preventer. Graph node numbers and expression IDs stay independent. The copy includes block XDATA, visibility membership, action targets, grip components and link directions. Unmapped external handles keep their values and must resolve when written.

Export returns `None` for unsupported extension dictionary entries, including a separate associative network. Import refuses an existing dynamic definition or conflicting application data before changing the destination.
