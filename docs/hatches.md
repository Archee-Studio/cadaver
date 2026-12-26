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
