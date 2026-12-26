# Drawing fields

Pass a field or a mixture of text and fields to `edit.fields.evaluate_field_code` with a drawing and its header. Inline `AcExpr` formulas accept signed numbers, parentheses, pi, abs, sqrt, round and the arithmetic operators. Powers associate to the left. A sign binds to its operand before a power. Inline numeric values can also come from `AcObjProp` and `AcVar`. The outer formula controls the precision.

Integer sums, differences, products and rounded results have signed 32-bit bounds. Division and powers give real numbers. Without a format, a real result has six decimal places. For example, `%<\AcExpr (10 - 3) * (6 / 2)>%` displays `21.000000`. Division by zero, malformed operands and nesting deeper than 64 levels return `####`. Nonfinite powers follow the reference display for unformatted results.

Fixed precision uses the binary significand times five to the requested precision, with the remaining power of two applied in chunks. Discarded bits decide ties only at the last division. This avoids rounding once in floating point and again to decimal. At most 309 integer digits and 12 fractional digits fit in 36 base-billion limbs. Negative zero prints without a sign.

A comparison against acadrust checked 849 displays, including random finite binary64 values, half steps, nested functions and invalid input. Host table formulas and references to stored child fields still need a host resolver.
