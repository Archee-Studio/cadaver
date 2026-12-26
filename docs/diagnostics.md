# Drawing diagnostics

Use `model.diagnostics.Log.extend` to collect notices from several readers in order.
A log keeps the first 1,000 notices. Each message keeps up to 2,000 Unicode
code points followed by a truncation marker when needed. The error count includes
omitted notices. Both counters saturate at the largest unsigned 64-bit value.

`has_type` and `indices_for` search only the retained notices. Each index
identifies the original handle, byte span and message in `items`.

## Drawing variables

`Transparency.from_layer_alpha` interprets packed layer values and rejects
unknown method bytes. Use `from_fraction` for values between 0 and 1 or
`from_percent_points` for values between 0 and 100. Both clamp the input
and round up to the next representable alpha. Resolve ByLayer and ByBlock
before using the numeric getters, which return zero for both.

`Drawing.set_hatch_origin` stores both finite coordinates in HPORIGIN.
