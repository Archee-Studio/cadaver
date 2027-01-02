# Algorithms

## Eisel-Lemire `f64` parser (`pkg/bits/float.blood`)

Decimal strings are parsed into a 64-bit significand and base-10 exponent, then multiplied by a 128-bit power of five (`POW5_HI`/`POW5_LO`, covering exponents `-342` to `308`). Both interval endpoints are rounded to IEEE-754 round-to-nearest-even; when they agree, the result is exact to 0 ULP with zero heap allocations. Halfway ties (`< 0.07%`), inputs beyond 19 significant digits, and non-decimal tokens fall back to `std.num.parse_f64`. Daniel Lemire, *Number Parsing at a Gigabyte per Second*, [`arXiv:2101.11408`](https://arxiv.org/abs/2101.11408).

## Window index

[`Morton.build`](../../pkg/model/bvh.blood) orders entity boxes by their centers. Each axis contributes 16 bits. The usual pair is XY. When X or Y is constant, Z can take its place. Ordered codes skip sorting and the second box array. One varying axis needs two byte passes, two axes need four. The tree splits on the highest differing bit and stores up to 16 boxes per leaf.

For n fixed-size bounds, construction takes Θ(n) time and space. Reading the bounds alone costs Ω(n). After construction a disjoint window or one containing the root takes Θ(1). Overlapping boxes can force Θ(n) visits. Subtree counts and next-node links keep traversal space at Θ(1). See [range counting](https://arxiv.org/pdf/1603.02063#page=16).

The host SDK returns handles. Copying k hits costs Ω(k). Its cache compares all six bounds and keeps handles in their original 64-bit representation.

## Line queries

[`near`](../../pkg/sdk/near.blood) scans n lines and keeps a max heap of k candidates. After each line the root is the worst retained pair of distance and numeric handle. Replacing it only for a smaller pair preserves the best k. Compare rounded distances so a reported tie always uses handle order. Only the final k lines need a normalized direction. Time is Ω(n) and O(n log(k + 1)), with O(k) extra space. The API caps k at 64.

[`Sketch`](../../pkg/sdk/solve.blood) indexes n lines once. Each tied coordinate belongs to one disjoint set. Joining sets combines their means in proportion to the number of distinct endpoints. A repeated tie within a set changes nothing. The mean minimizes the sum of squared displacements because the derivative is twice the sum of deviations. With p participating endpoints and m ties, expected time is O(n + (p + m) α(p + 1)) using hashing, path compression and union by size. Storage is O(n + p). Reading all proposed points costs Ω(p).

## Layouts and conversion

Tab order sorts by signed position and then input index. Ordered tabs take Θ(n) time. The general case takes O(n log n) comparisons and O(n) space. Names are copied once. Inventory building and comparison use name indexes. For n records and u distinct bounded names, expected time is Θ(n) and extra space O(u). Hash collisions can cost O(nu). A generic DIMENSION count absorbs named subtypes once.

## Pixels

A triangle intersects each row at two edges. Evaluate both from their lower endpoint and fill pixel centers in a half-open interval. Adjacent triangles share the same crossing. For h clipped rows and p painted pixels, time is Θ(h + p) and scratch space Θ(1).

For n glyphs with u distinct font, size and character combinations, atlas copies cost O(u b) for at most b pixels per bitmap. Lookup and placement take expected O(n) time. Each [GPU tile](../io/plot.md#on-the-graphics-card) redraws the batch. Smaller render targets save device memory at the cost of extra draws.

## SIMD 2-stage DXF scanner (`pkg/dxf/simd.blood`)

A register-resident `u8x32` scanner keeps the current 32-byte newline bitmask in one `u32` register and pops line endings via `trailing_zeros` and `mask & (mask - 1)`, avoiding repeated window loads across short DXF lines. Entities return the next group-0 span directly, layer names hit a 128-slot open-addressed span cache, and parallel opens snap shard boundaries to group-0 entities and merge shards in source order with no locks. Langdale and Lemire, *Parsing Gigabytes of JSON per Second*, [`arXiv:1902.08318`](https://arxiv.org/abs/1902.08318).

## Lazy and sharded DWG open (`pkg/dwg/lazy/lazy.blood`)

`Index.open` extracts sections, reads `AcDb:Classes` and `AcDb:Handles` into flat SoA columns, and keeps the object stream unparsed. A dense run of handles has a constant difference between handle and row. Predict the row using the middle entry and verify the key and its successor. A hit takes constant time. Gaps and duplicates fall back to an upper-bound search with logarithmic worst-case cost. Single-entity readers decode only that record. See [Adaptive Search over Sorted Sets](https://arxiv.org/abs/1502.03845) for related search strategies.

## Page-preserving DWG delta patch (`pkg/dwg`)

Edits to existing records patch only the affected object stream bytes and rebuild the touched section pages, CRC/checksums, and handle offsets while leaving untouched pages intact.

## Batch edits

When a replacement changes length, sort the replacements by their original byte offsets. Copy the gaps and replacements into one new object section. Each replacement contributes a cumulative shift to subsequent handles. Sorted offsets need one forward pass. A backward jump in the handle table requires a binary search. Even a single size change can require rewriting the entire section.

For text DXF, pack the source offset and entity index into a 64-bit key for each dirty record. Sorting puts duplicate edits next to one another and orders the remaining records for a single copy pass. This avoids searching all prior edits for each new entry. Repeated handles keep the final geometry.

## DWG record prefixes and matches

An aligned R2010 or newer object with tag 00 or 01 stores its type in ten bits. Decode both bytes together when ten bits remain, then leave six bits in the cursor. Extended types, unaligned starts and short inputs take the sequential path. The test compares all 1,024 prefixes at each bit limit from zero through 24.

In an AC1018 compressed page a match can overlap its destination. Every byte appended advances the readable prefix by one, so a forward copy at constant distance works even when the length exceeds the distance. The output limit caps the work. A match of length n takes Θ(n) byte writes and constant extra space apart from the output.

## Hatch intersections

For a row at height y, include an edge exactly when its lower endpoint is
at or below y and its upper endpoint is above y. Horizontal edges never
contribute. Two edges meeting at an ordinary vertex give one crossing.
At a local minimum both enter together. At a maximum neither remains.
Sorted crossings form intervals by even-odd parity. For background on
vertex cases see [the even-odd point-in-polygon problem](https://arxiv.org/abs/1207.3502).

Bucket each edge by the first row it reaches. On each row, add the new
bucket and retain previous edges whose upper endpoints are still above
the row. The intersection uses the original endpoints on every row to
avoid accumulating a slope rounding error. Signed dash lengths are applied
after clipping.

With n projected vertices and r equally spaced rows, bucket construction
takes O(n + r) work. Each of the c crossings is visited a constant number
of times before sorting. Row i sorts its own cᵢ crossings. A small insertion
sort handles up to 24 crossings. Larger rows use the standard sort. Temporary
storage is O(n + r), plus the output. Solid fills first sort vertex heights
and locate the starting band of each edge by binary search.

Each pattern family stops after 100,001 rows. All families share a budget
of 16 million projected vertices, rows, crossings and dash steps. A solid
fill with over two million edge-band intersections falls back to an outline.
A large vertex count alone does not force an outline.

The bounded model checks all 256 subsets of eight directed edges over five
rows and all 2,048 one-edge transitions. A second test compares the ordered
intersections of all 81 directed endpoint pairs on a nine-row grid with
a direct scan. A 5,007-vertex solid with a rectangular hole has filled area
49,940. An 8,194-vertex pattern reaches the last of its 8,191 visible rows.

## Nested block copies

`edit.doc.ncopy_entities` indexes each block’s members by owner in drawing order. An explicit stack stores the current transform, the next member and the next cell of an array insert. The active bit for a block is cleared when its frame exits. A back edge records a cycle. Reusing the same block from a sibling is valid.

A child transform subtracts the block base point before scaling. Column and row spacing apply before rotation and the change of coordinate system. The caller supplies the outer transform. A copy stops after eight million visits or before overflowing a handle. Arrays above one million cells are skipped. Inspect `expansion_limit_hit`, `depth_limit_hit` and `cycle_detected` before using a partial result.

With expected constant-time map operations and bounded names, the index costs O(B + N) time and space for B definitions and N input entities. Traversal adds O(V + P) time for V expanded member visits and P copied payload elements, and O(D) stack space for depth D. V can exceed N when references repeat. The [Linux benchmark](../../bench/nested/README.md) includes indexing. The copy operation flattens base geometry.

## Conics under affine transforms

A circle or arc stays circular when its two transformed unit axes are orthogonal and have equal lengths within a relative tolerance of 1e-10. Otherwise the copy uses an ellipse. The transformed major and minor vectors form a two-column matrix. A rotation through half the angle of the symmetric Gram matrix diagonalizes it. This gives the new axes, their ratio and the parameter shift for partial arcs. The cross product fixes the orientation under reflection. A degenerate transform falls back to the transformed major axis and normal.

Ellipse centers and axes use world coordinates. Text and binary DXF, DWG and JSON retain the normal. The plotter projects both axes into the drawing plane. R12 exports a 3D polyline when either axis has a vertical component.

A comparison with acadrust checked 1,024 transforms and 12,288 scalar values. The maximum absolute difference was below 3e-14. The regression tests also sample a reflected arc at 65 points, including the endpoints.

## Exploding an insert

Build `edit.explode.Explosion` once for a drawing. Call `insert` with the unchanged source drawing and a zero-based INSERT row index. The returned drawing holds detached parts. Their owner is the original insert’s owner. Repeated calls on the same index allocate disjoint handles above the input seed and indexed handles. Rebuild the index if the input changes.

Explosion applies the block base point, resolves layer zero and ByBlock colors and lineweights, and copies one level of geometry. Nested references that can still be expressed as inserts keep their links to the source definitions. Those definitions stay in the source drawing. A nested shear needs a new anonymous definition, so the result includes its member geometry and block record. A nonuniform transform splits bulged polylines before transforming the arcs. The operation leaves the original insert in place.

The operation returns no result for missing, external, array or protected root definitions, unsupported members and unrepresentable nested arrays. It does not clone extension dictionaries. For a flattened copy with repeated rows or columns use `ncopy_entities`.

## Handle ranges

`edit.audit.reserve` checks a typed document before moving its seed. Use `reserve_objects` when an object store accompanies the drawing. Owners, block markers, filters, table links and object references can reach beyond the greatest entity handle. The first available handle is the greater of the seed and one above the highest protected value. A zero seed therefore recovers from the records. A zero count skips inspection and leaves the seed alone.

A nonempty interval must fit below its representable exclusive end and must exclude the reserved handle `0x5C9DE1B7A3F2468B`. Only a successful reservation updates the seed. `get` indexes the original interval and `take` advances a cursor. Storage for the interval is constant. Checking identities takes one map entry per record.

The check covers the core document and the supplied object store. It rejects raw drawing data, embedded field expressions in entity text, opaque objects and incomplete or binary XRECORD entries. For drawings with extended geometry, call `reserve_extended(mut document, geometry, objects, count)`. It checks splines, hatches, dimensions, viewports, 2D and 3D polylines, attributes, attribute definitions and multilines together with the document and object store. It rejects other entity kinds and unsupported detached definitions. All three entry points require a complete set of inputs for the drawing being edited. External metadata remains outside the check.

## Ordered handle selection

A batch of H requests assigns each distinct nonzero handle its first output slot. An index hit fills that slot only when the drawing ordinal still points to the requested handle. Every unresolved slot contains N, one past the last drawing ordinal.

On a miss, the smallest and largest unresolved handles define a closed interval. For unsigned 64-bit h and endpoints a ≤ b, wrapping h−a is at most b−a exactly when a ≤ h ≤ b. Below a, the wrapped value is at least 2⁶⁴−a, larger than b−a. A reduction over contiguous handle columns can therefore prove that every outstanding request is absent. Raw records require a scan.

Otherwise a single drawing pass fills only unresolved slots, so later duplicates cannot replace the first match. Stable compaction removes the remaining sentinels. Expected time with hash tables is O(H) for all hits and O(H+N) with misses, using O(H) auxiliary space. An incomplete index and unsorted input can require inspecting every entity to establish absence.

The bounded test checks every four-request sequence over three present handles, zero and one absent handle against a direct scan. Each index entry independently takes three states, absent, correct or stale, for 16,875 comparisons.

## Solid history

Index expressions and edge IDs once. Follow each incoming list once, storing the operands in consecutive ranges. A stack holds the active path. An edge to a pending step closes a cycle. A completed step already precedes its consumer, so it needs no second visit. Shared operands keep their positions even when the evaluation order contains each step only once.

For V operations and E links the indexed traversal uses expected O(V + E) time and O(V + E) space including the output, independent of the number of paths through a shared graph. This assumes constant expected hash access. Loading the records also scans the object catalog. Tests include a 4,096-step parent chain, reversed subtraction inputs, shared operands, invalid links and cycles.

## PNG rows

The [PNG filters](https://www.w3.org/TR/png-3/) predict each byte from reconstructed neighbors. For an 8-bit RGBA Sub row, each color channel forms a prefix sum modulo 256. Four adjacent pixels fit in one 16-byte vector. Add the previous vector’s last pixel to the first pixel, then add shifted copies at distances of four and eight bytes. This is a horizontal [SIMD prefix scan](https://arxiv.org/abs/2312.14874) across four interleaved channels. The last partial vector uses the same recurrence one byte at a time.

Average and Paeth depend on the previous decoded pixel. Their RGBA loops evaluate the four channels together. Noninterlaced 8-bit RGBA rows reuse the inflation buffer. Once a row has supplied its neighbors to the next row, its filter byte can be removed without disturbing any later prediction.

## Dimension snaps

Use `dxf.extended.associate_dimension(bytes, dimension, slot, entity, target)` on a DXF with explicit handles. It returns a new drawing, or no value if the edit cannot be represented. Slots range from zero to three. Choose `.Start` or `.End` on a line or arc, `.Center` on a circle or arc, and `.Vertex(index)` on a lightweight polyline. Vertices use zero-based indices.

The edit reuses the dimension’s extension dictionary and DIMASSOC handle. It adds a reactor to the new target and removes it from a previous target only after the last reference is gone. New handles account for the seed and explicit reference codes. Text DXF keeps unrelated source ranges. Binary DXF is decoded and re-encoded. The edit changes the association only. Recomputing the dimension graphics is a separate operation.

Use `dwg.delta.associate_dimension` with the same arguments to edit an existing ACAD_DIMASSOC link in an R2010, R2013 or R2018 DWG. It replaces the association record and updates entity reactors in one patch. A missing extension dictionary or link returns an error before any change.

## Plot coordinates

A plot keeps millions of points, so each one is stored as two `f32` values (`pkg/plot/render/points.blood`). A map drawing sits hundreds of thousands of units from the origin, or billions in millimetres, where `f32` cannot tell neighbouring points apart. A point beyond 65,536 units is therefore stored from a base: its coordinate rounded down to a multiple of 4,096. Nearer points have a base of zero. `Scene.segment` and `Scene.vertex` add the base back, and the stored values cannot be read any other way. The base depends only on the point, so the order in which a file lists its entities never changes a plot. SVG output subtracts one base from every coordinate of a far drawing, because viewers also work in `f32`.

The model plot leaves paper layouts out. A layout plot keeps them.

## Catalogs

Seven AEC catalogs hold 10,156 word positions. Direct indexing takes Θ(1). A second dictionary lookup saved space in a standalone build but slowed random reads. Tests check every [span and substitution](../../pkg/aec/words_tests.blood). For R2007 and later, the writer counts UTF-16 units, then writes them directly. That costs Θ(b) time for b input bytes and Θ(1) temporary space beyond the output.
