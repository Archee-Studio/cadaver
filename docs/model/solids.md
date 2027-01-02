# Solids, surfaces and meshes

For file behavior see [files](../io/files.md) and [DXF](../io/dxf.md).

## Reading and saving bodies

The extended DWG reader loads the R2013 and R2018 AcDs datastore and binds inline or paged modeler records by full entity handle. A page must match its offset, total length, sequence and part size before bytes reach a solid; an unreadable record leaves the previous body. Geometry and handle reads skip this section. Slice `acis_bytes` with `solid3ds.acis_start` and `solid3ds.acis_len`; attaching does not interpret the body.

R2018 output converts SAT to SAB before storing it in AcDs and keeps binary input binary. It keeps the cache header and isoline settings and leaves display points and view silhouettes for the receiving program to rebuild.

`solid3ds.acis_kind` tells 3DSOLID, REGION, BODY and SURFACE apart. `ext.modeler.get_view(i)` returns a solid's display cache, reference point, silhouettes, secondary data, materials and revision fields; `wire.position(point)` applies a wire's transform, and the plan plot uses visible cached edges when it cannot draw the body. `solid.brep.read_body(geometry, row)` reads the SAT or SAB of a solid, body, surface or region.

## History

`Objects.history` takes a solid's history handle and follows evaluation edges or legacy parent links. `active`, `order`, `leaves` and `operands` index `steps`: the order visits inputs before consumers and shared inputs once, operands keep repeats with a Boolean's first operand first, and `find` looks up a node ID. Missing inputs, duplicate identifiers and cycles fail the read. Nothing recomputes the solid.

To write it for R2018, make one `dwg.dynamic.History` per solid by its index in `solid3ds`, `add` steps with parent zero for a primitive or Boolean and a previous step ID for a unary operation (a Boolean takes two earlier IDs in order), and pass them to `dwg.write.histories`. Each must form one tree. The writer binds the handles but does not regenerate SAB geometry or import external materials.

## Materials

The extended reader loads materials into `ext.modeler_materials`, pairing each original handle with a `model.objects.Material`. Editing the entry updates every binding, and the R2018 geometry save writes definitions, procedural textures and supported asset records and reconnects handles. `dwg.write.materials` writes your own list in place of the collected one; set each `handle` to the value used in the bindings. It remaps them, clears unresolved pointers and keeps array indices and absolute references.

## Surfaces

`is_surface` selects generic, plane, extruded, lofted, revolved, swept or NURBS; the base record holds U and V isoline counts and `surfaces[surface_index]` the class data. `model.surfaces.Surface` keeps transforms row-major. A loft has ordered `profiles`, `guides` and an optional `path` (type code zero when absent); extrusion, sweep and revolution use the first profile. A profile keeps native type, bit count and bytes, with `binary` choosing SAB or SAT for bodies. DWG writes whole bytes for embedded curves and DXF lofts keep the exact bit count.

`dwg.dynamic.surface_curve(profile)` decodes a point, line, arc, circle, ellipse, spline, lightweight polyline, ray or construction line in world coordinates; `curve.encode_surface(version)` replaces a profile and `curve.encode_profile(version)` serves solid history. An unknown or truncated profile has no curve but keeps its bytes. `dwg.dynamic.surface_modeler(profile)` reads a body or region with inline SAB. For older drawings that keep construction data behind a generic surface, pass `doc.surface_record(handle)` (DXF) or `objects.xrecord(handle, "ACAD_XREC_ROUNDTRIP")` (DWG) to `dwg.extended.surface_record`.

Surface options record how a shape was built. Editing them leaves the ACIS body unchanged, and a save writes the body you supply.

## Creating a solid

`solid.brep` constructors take drawing units and return an editable `AcisModel` with a fixed date for reproducible output.

```blood
let base = model.types.Vec3.zero()
let body = solid.brep.build_cylinder(base, 2.0, 4.0)
let bytes = solid.brep.AcisModel.write_sab(body, false)?
```

| Constructor | Reference point | Dimensions |
| --- | --- | --- |
| `build_box` | Center | Length, width, height |
| `build_wedge` | Right angle of the triangular base | Length, width, height |
| `build_pyramid` | Base center | Square side, height |
| `build_cylinder`, `build_cone` | Base center | Radius, height |
| `build_sphere` | Center | Radius |
| `build_torus` | Center | Major radius, minor radius |

`build_planar` takes `Vec3` points and `Vec<u32>` rings of zero-based indices, counterclockwise from outside and without the repeated closing vertex. It rejects invalid indices, degenerate edges, collinear faces and edges used other than twice. You supply planar faces with consistent winding; self-intersections are not checked.

## ACIS records

| Function in `solid.brep` | Does |
| --- | --- |
| `split_bodies` | one model per body, following pointers without crossing roots; see the [benchmark](../../bench/bodies/README.md) |
| `validate` | lists out-of-range references against the record count |
| `subtype_index` | token spans of subtypes, empty for an unclosed one; rebuild after edits |
| `complete_links` | fills null vertex-to-edge and edge-to-coedge links, leaving short records and set links |
| `restorable` | new model with the limits, edge data and root order that R7 or later records need |
| `prepare_sab` | removes non-geometry records except color attributes, in place |
| `write_sat` | SAT text with counted strings and restored limits; input unchanged |
| `write_step_brep(name)` | AP242 `MANIFOLD_SOLID_BREP` STEP with `ADVANCED_FACE` and analytic `PLANE`, `CYLINDRICAL_SURFACE`, `CONICAL_SURFACE`, `SPHERICAL_SURFACE` and `TOROIDAL_SURFACE` entities (`LINE`, `CIRCLE`, `ELLIPSE` and B-spline edges); fails on unsupported surfaces so callers can fall back to triangle AP242 |
| `for_version(mut body, target)` | converts in place for R2000, R2004, R2007 or R2010 (releases 4, 208, 212, 215); fails before changing if the target cannot hold computed surfaces, parameter curves or tolerant topology |
| `to_sab` | UTF-8 SAT to SAB, one record at a time |
| `write_sab` | a parsed model, with a flag for ASM BinaryFile4 |

Tests cover analytic surfaces, coordinates, topology and stream termination. Some spline and procedural subtype conventions remain unverified.

For `ASM BinaryFile4`, `parse_asm4(bytes)` returns the model and the byte count through the end marker, checking reference width, tolerances, reserved words, class layouts, subtypes and end word; unsupported classes fail, so use the general SAB reader for other layouts. Start a stream with `AcisModel.asm4()`, build records with `AsmClass.record(attribute, move tokens)` and append with `model.push_asm(move row)`, which returns a zero-based reference. Keep record order stable; the header record-count word is kept apart from `model.records.len()`. `write_asm4(model)` writes the tokens with the widths in `row.asm_tags` (empty means default); boolean true is tag 0x0A and false 0x0B.

## Tessellation

`solid.brep.Solid.tessellate` projects planar faces to a local basis, with loop nesting deciding openings and islands. Ellipse edges follow their sweep, major arcs included, before the body transform. Invalid trims can leave a face empty. The SAT and SAB placement matrix is for row vectors and is transposed into `Transform`, numeric or packed string; normals use the inverse transpose.

Cylinders and cones with openings across the seam are swept in angle and height; a collapsed loop, inconsistent sweep or over 524,288 strips falls back to angular and height bounds, and curves without a sampler use chords. Spheres use a stereographic projection, keep sampled edge chords and refine to the chord error, 16 passes or 16,384 vertices. Tori unwrap both directions and join winding rings along a cut that avoids openings, falling back to angular bounds when ambiguous.

`model.tin.triangulate_xy(points, starts)` triangulates unclosed, simple, nonintersecting rings of XY points and returns counterclockwise indices.

## Parts

`solid.brep.explode(geometry, row, limit)` returns curves and face records, or `.None` for unsupported input or too many parts. A 3DSOLID, BODY or PLANESURFACE gives first-loop wires in `parts.extended`, with planar faces as REGION and curved as SURFACE records; a wire is boundary only, with no ACIS body or inner loops. A REGION gives LINE, CIRCLE and ELLIPSE entities in `parts.curves`, from cached wires (closed automatically at three points) or else every loop, holes included. A B-spline edge becomes a SPLINE, a complete span keeping knots, points and weights and a trimmed one using 33 fit points. `model.spline.evaluate` is the evaluator, used also by `edit.geom.evaluate_nurbs`.

## Meshes

DXF and R2010 to R2018 DWG carry MESH control points, face loops, edges and crease weights. Readers drop faces with invalid indices and stop at a truncated loop. R2018 output keeps the subdivision level and blend flag. Plots trace control faces without subdividing. A POLYLINE can hold a polyface mesh (one-based indices; negative hides the edge to the next; a zero fourth index makes a triangle) or a row-major polygon mesh whose rows and columns close independently.

`edit.mesh.explode(geometry, source, mode, limit)` takes `.Mesh(row)` or `.Polyline(row)`. `.Native` gives triangles and quads (larger faces skipped) for MESH, points, lines and faces with their colors for a polyface, and wrapped grids for a polygon mesh. `.Facets` gives triangle fans, faces in the parent color and open grids. Invalid vertex references are skipped; a malformed span, truncated mesh, unsupported source or too large result is `.None`.

### Mesh seams

`solid.split.check_mesh(positions)` takes triples of corners and returns bounds, signed volume, triangle count and counts of open, inconsistently wound and nonmanifold edges. `solid.split.open_edges` lists open edges as directed pairs.

`solid.split.heal_cracks(positions, normals, tolerance)` welds corners within a hundredth of the tolerance, drops degenerate and needle triangles and splits open edges at nearby vertices, up to eight passes. Use a positive tolerance in drawing units and check the result before treating it as closed. `solid.split.close_gaps(positions, normals, limit)` fills small openings and bridges opposite chains, the limit bounding new diagonals and seam distances; a nonpositive limit changes nothing. Its remaining edge count covers source edges only, and bridging can add new ones, so run `check_mesh`.

### Separating fused members

`solid.split.partition(positions, normals, planes, tolerance)` cuts closed outward-facing shells by up to 64 `AxisPlane` values (axis 0, 1 or 2 and a coordinate), snapping corners within tolerance, keeping holes and interpolating normals. Check `stray_edges` and `failed_caps`. Pieces carry bounds, volume and triangle count. `partition.join(assignments, count)` groups them: one zero-based member index per piece, a positive count, larger indices going to the last member. Opposite copies of a triangle within a member cancel, and the count is reported.
