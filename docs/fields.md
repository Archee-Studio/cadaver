# Drawing fields

Pass a field or a mixture of text and fields to `edit.fields.evaluate_field_code` with a drawing and its header. Inline `AcExpr` formulas accept signed numbers, parentheses, pi, abs, sqrt, round and the arithmetic operators. Powers associate to the left. A sign binds to its operand before a power. Inline numeric values can also come from `AcObjProp` and `AcVar`. The outer formula controls the precision.

Integer sums, differences, products and rounded results have signed 32-bit bounds. Division and powers give real numbers. Without a format, a real result has six decimal places. For example, `%<\AcExpr (10 - 3) * (6 / 2)>%` displays `21.000000`. Division by zero, malformed operands and nesting deeper than 64 levels return `####`. Nonfinite powers follow the reference display for unformatted results.

Fixed precision uses the binary significand times five to the requested precision, with the remaining power of two applied in chunks. Discarded bits decide ties only at the last division. This avoids rounding once in floating point and again to decimal. At most 309 integer digits and 12 fractional digits fit in 36 base-billion limbs. Negative zero prints without a sign.

A comparison against acadrust checked 849 displays, including random finite binary64 values, half steps, nested functions and invalid input. Host table formulas still need a table resolver.

## Stored fields

Build `edit.fields.Graph` from the drawing’s object store. Call `resolve` with the store, document, header and host handle, or `resolve_handle` with an explicit field handle and host. Rebuild the graph after editing the object links. A missing result lets the caller keep the existing display.

The graph follows owner links through dictionaries. Child indices follow the stored list. A missing entry or an owner mismatch ends that list. Only fields without a list use children sorted by handle. A bounded model checks the resulting prefix in 64 states and 384 transitions. Cycles stop evaluation. Per resolution, the evaluator allows 16 levels, 65,536 visits and a 16 MiB budget for source and substituted bytes.

## Legacy MTEXT

Some older drawings store a compatible rendering in the entity and the original contents in an extension dictionary. The reader follows the MTEXT dictionary to ACAD_MTEXT_2008_RT. It checks the sum of the legacy UTF-16 code units multiplied by their one-based positions before joining the saved chunks or substituting cached FIELD values. This runs before column assembly. A stale checksum, missing child or malformed index leaves the legacy text in place.

FIELD and TABLE share the typed value representation in model.objects.CellValue. The DWG reader also retains field evaluation settings, error information, display strings and named child values.
