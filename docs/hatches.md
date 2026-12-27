# Hatch patterns

A hatch points to a range in `ExtendedEntities.hatch_lines` using
`pattern_start` and `pattern_len`. A line stores a base point, the displacement
to the next parallel line, an angle in radians and a sequence of signed lengths.
Positive lengths draw, negative lengths skip, and a zero marks a dot.
DXF group 53 uses degrees. DWG stores radians. The overall hatch angle in
`HatchRow` uses degrees.

The stored lines already include scale and rotation. The plotter projects the
displacement onto the line and its normal to recover dash phase and spacing.
It only looks up a named pattern when the drawing supplies no lines.

`edit.hatch.record_origin` updates the top-level ACAD point without shifting
geometry. `edit.hatch.transform_pattern` scales and rotates the lines around
that point, or the drawing origin if absent. It leaves the descriptive angle
and scale unchanged. Set those fields separately when changing the displayed
properties. An invalid range, nonpositive factor or nonfinite result leaves
the geometry untouched.

The native writer uses signed 16-bit counts. Keep each definition and each
dash sequence within 32,767 entries. A range outside the line array or above
the limit falls back to a missing definition. An overlong dash sequence writes
as a continuous line.

## Converting files

The AC1032 writer shares the block and layer tables for core entities and
extended geometry. The CLI reads both sets for AC1032 output and for modern
DXF output from DWG. During a native save, boundary references to core curves,
splines and polylines follow the new handles.

The conversion regression contains a line and an associative custom hatch
with a seed and signed dashes. A separate six-hatch fixture exercises two
line families, dots, gaps, rotation and scale. The reference reader recovered
the same 108 floating-point bit patterns from each of four outputs.

This covers model-space hatch geometry. Gradient stops, arbitrary block
ownership, extended-data edits and a full object graph round trip remain open.

## Curved edges

Use radians for circular arc angles and ellipse parameters in `HatchEdgeRow`. For a clockwise edge, the stored start and end are measured clockwise from the local major axis. DXF groups 50 and 51 give the radial direction in degrees. For ellipses Vellum converts between this direction and the ellipse parameter using the axis ratio, keeping whole turns. DWG stores the parameters directly.

## Exploding a pattern

Call `edit.hatch.explode(geometry, row, limit)` for a zero-based hatch row.
Walk the resulting document in drawing order. Each dash becomes a LINE and
each dot becomes a POINT, in world coordinates. Parts keep the source owner,
layer index, color, line weight, normal and flags. They have no assigned handles.
Resolve layer indices against the source drawing.

Solid fills and empty definitions return an empty document. An invalid
range or an exceeded limit returns `None` without partial output. The limit
bounds the number of parts and the span of parallel line indices per family,
including two guard rows on each side. Use 1,000,000 for a large pattern.

Circular arcs, bulges and ellipse edges use analytic intersections.
Island membership uses a sampled boundary. Weighted splines use 32 segments
per nonempty knot span with a maximum degree of 63. Missing or disordered
knots use a clamped uniform vector. A spline with fewer than two controls
uses its fit points.

## Plotting

Stored hatch lines use the same clipping and island rules as explosion.
A dot is a zero-length stroke. A pattern that exceeds the one-million-part
budget falls back to its outline. Named patterns without stored lines use
the built-in pattern library. Scale-specific definitions use the selected
annotation context.

The plotter maps pattern strokes, solid triangles and fallback outlines from
the hatch plane to world coordinates. A viewport can therefore show a hatch
on a vertical face even when the top view projects it onto a line.
