# Counting drawing objects

Use `edit.fields.CountQuery.parse` for the JSON in an AcCount or AcCount2 field. The returned query can be evaluated against another document. `evaluate_field_code` handles a complete field embedded in text.

A block count uses a case-insensitive name. The key can select a layer, a three-axis scale and the mirror state. The first insert at a given placement counts. Coincident copies remain available through `block_instances` with a reference to that first handle.

A boundary handle selects a closed lightweight polyline with straight edges. The complete placed geometry must be inside. An edge crossing or tangent excludes the insert. The boundary check handles nested inserts, points, lines, circles, arcs, XY ellipses and lightweight polylines with bulges. A missing or invalid boundary leaves the query unrestricted. Geometry outside these families cannot establish containment.

A single handle selects similar objects, including members of nested inserts up to eight levels. A group of handles selects translated copies. For lines, circles, arcs, inserts and lightweight polylines, the evaluator indexes positions by shape and checks the required multiplicity at each translated location. It uses millionths of a drawing unit for positions. Text compares by content. Stored raw records can only be compared by type.

The translated group query is related to [sparse point pattern matching](https://arxiv.org/abs/2310.11913). For fixed-size shapes, building the lookup takes expected linear time. With A candidate anchors and K requested members, verification takes up to A × K expected table lookups. This can be quadratic when both grow with the drawing.
