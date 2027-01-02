# Port

[Cadaver's port table](port.tsv) tracks 488 Rust files from [acadrust](https://github.com/hakanaktt/acadrust/tree/198c1e27/src). New [toolset records](https://github.com/hakanaktt/acadrust/pull/2090) fall outside that count.

Two later changes apply to plotting. [Wipeout frames](https://github.com/hakanaktt/acadrust/pull/2083) follow the clip and the drawing variables. Tests cover inverted clips and hidden frames in text DXF, binary DXF and R2018 DWG. The [hatch sweep](https://github.com/hakanaktt/acadrust/commit/b08b5304) skips distant loops. A test checks the same grouping and order on 4,000 rings along each axis.

## Progress

Run `just progress` for totals, `just progress dxf` to filter paths or `just progress partial` for unfinished comparisons, longest first. Quote only these counts.

| State | Meaning |
| --- | --- |
| `done` | compared with acadrust, nothing known to be open |
| `partial` | written or compared in part, and the row names what is open |
| `built` | written in Blood, no comparison on record |
| `missing` | not written |
| `skipped` | nothing to port, and the row says why |

- A pull request that changes the state of a file changes its row.
- `proof` says what was compared and names the pull request. A `done` row is settled: compare it again only when the code behind it changes.
- `just check` refuses a row without its proof, its open part or its Blood modules.

## Proof

- Cadaver and acadrust read the same drawings, and every record has to match.
- Numbers match bit for bit.
- Damaged drawings go through both. Cadaver may refuse one, but it may not crash.
- Matching acadrust shows the port is faithful. Drawings opened in other programs show it is right.

A LEADER whose dimension style names an arrowhead block in DIMLDRBLK plots that block, where acadrust draws its default arrowhead.

## Licence

Ported code stays under the Mozilla Public License 2.0, like the code it came from. acadrust itself carries code from ACadSharp. `THIRD_PARTY_NOTICES.md` keeps both credits.


## Where Cadaver differs on purpose

The built-in stroke font started as acadrust's. Its lowercase `a` had a bowl shorter than its stem, so it read as `d`, and its lowercase `s` was mirrored. Cadaver draws both correctly, so plots that use these letters differ from acadrust's.

With a font folder, TrueType text is sized by cap height, as a CAD program sizes it, where acadrust uses the em square. MTEXT wraps at the measured width of each word, where acadrust estimates a width per character. Exploding MTEXT into TEXT uses the same layout as the plot, where acadrust estimates a width of 0.6 of the text height per character and splits columns evenly by line count.

A referenced image's clip vertices count rows from the top of the image, as wipeouts and captured maps do, and its pixel centres sit on whole numbers. acadrust counts image rows from the bottom.

A plot wraps a periodic spline stored by its control points into its closed curve and draws a spline stored by fit points as the cubic through them, where acadrust reads the periodic knots as clamped and fits its own curve.

Plots leave out what a CAD plot leaves out: invisible entities, layers that are off, frozen or marked not to plot, and the constraint dimensions of dynamic blocks on `*ADSK_CONSTRAINTS`. acadrust keeps non-plotting layers and draws the constraint dimensions.

A plot places a TEXT whose normal points along -Z in object coordinates, as the file stores it, where acadrust reads its point as a world point, and turns and stretches aligned and fit TEXT between their two points. MTEXT holding format codes keeps its attachment point, draws its underlines, follows `\T` tracking and lies in the plane its normal and world X direction give, where acadrust drops the attachment and the underlines, ignores the tracking and reads the direction as an angle in that plane. The width, oblique and mirror settings of a text style are not applied to TEXT a second time, since the entity carries its own. RTEXT reads `%%` codes, hatch loops that cross fill even-odd, and proxy graphics draw more record types than acadrust does. Hidden lines and shading are computed for the plot itself, where acadrust leaves them to its GPU.

An R2000 drawing written by Cadaver gives every viewport its record in the viewport entity table. acadrust does so only for R14 and older and writes a null reference for a viewport of a newer drawing.

Moving, turning or mirroring a dimension keeps its stored measurement while the geometry still measures the same, where acadrust computes it again.

A proxy entity has no geometry Cadaver can move, so a move, turn or scale of one is refused, where acadrust leaves it where it is and reports success.

Extended data distances are scaled by a correctly rounded cube root of the volume factor, so they do not depend on the math library of the machine. acadrust uses that library and can differ in the last bit.

`model.geometry` gives an exact box for an ellipse and follows the bulges of a polyline, where acadrust takes a square of the longer axis and the vertices alone. A ray or construction line has no box there, where acadrust returns one 2e10 long. Text and shape boxes stay ordered for a negative height, and a zero normal reads as +Z.

A Civil record that holds a number which is not finite is refused, where acadrust keeps the number. A point number setting above 2147483647 is refused, where acadrust stores it as a negative number.

A widening or reversal transition and a reverse-curve group of a stored alignment are solved by a search from several starting values that keeps the shortest solution. The search follows the last bit of sine and cosine, which differs between math libraries, so where no plain solution turns up and only one winding many times round is left, Cadaver and acadrust can settle on different ones.

A move, turn or scale carries the stored pattern origin of a hatch along and gives a hatch without one none, where acadrust records one.

A dictionary cloning flag outside 0 to 5 is kept as read, where acadrust writes 0.

An empty assembly can be removed, where acadrust refuses an assembly with no subassembly. A subassembly package is read only when every local header agrees with the central directory (name, flags, method, sizes, checksum, disk numbers), where acadrust reads by the central directory alone. The writers of a package's content types and workflow order attributes differently, with the same XML.

- Moving a paper space viewport moves the viewport and leaves its view target and UCS origin, where acadrust's matrix form of a move carries them along and its translate does not.
- A DXF write splits a long SAT record into group 1 and group 3 pieces of one line, where acadrust wraps it into two lines.
- An angle dimension whose points leave its plane is measured in the plane, where acadrust measures the skew lines in space.
A move keeps the stored angles of arcs, text, points, underlays, shapes, hatches, multileaders and view borders, where acadrust brings them into one turn. An image definition with no pixel height has no aspect ratio, where acadrust answers 1.

An entity that claims an ordinary block which the block header does not list is left out of the document, where acadrust keeps it outside the block. The lazy reader does not apply the member lists.

A read that folds the copies of an annotative object back into one keeps their layers, where acadrust removes a layer nothing else uses and reports its handle. Every entity names its layer by position, so a read does not renumber the layers.

A solid history kept from a source drawing is written as it was stored, so one without an evaluation graph stays without one, where acadrust adds a graph before it writes. A history opened for editing and written by Cadaver has the graph.

A custom entity that no reader decodes is written as a proxy to DXF and to a DWG of another version from R2000, and as itself to the DWG version it came from, with its handles mapped to the new drawing, and a handle that names no written record becomes null, where acadrust copies the record bytes. A group lists the members that were written, where acadrust keeps every handle. A format record read from DXF has no binary body, so a DWG write of it is refused, where acadrust writes an empty one.

Cadaver does not build a stored AEC or Civil record again from its parts. An edit patches the stored bits, which keeps the reference forms and padding, a write at the source version carries an unchanged object record as stored, and no writer carries one to another DWG version.

A DWG written from another version builds associative and dynamic block records again, where acadrust writes every one it has read. Cadaver leaves out a record that refers to an object the output does not have under the same handle, such as a region an older version cannot hold, and the records that depend on it. It also carries none from a DXF or from an R13 or R14 DWG. `cadaver convert` names what it left out under `not_written`.

A down level write draws a spline that has only fit points, or a periodic cubic, as the curve through them, where acadrust joins the fit points or builds its own knots. Extra paper layouts become blocks, where acadrust writes none of their entities to R12. A dimension whose picture block is missing and cannot be drawn is counted as not written, where acadrust writes the record without its block.

## Escapes in text

Before R2007, `\U+XXXX` in a drawing stands for a character its code page cannot hold, and Cadaver decodes it. From R2007 on text is Unicode, so the same letters are what a person typed and Cadaver keeps them as text, as acadrust does.

In a DXF, `\U+` escapes in names are decoded in every version, a byte that is not UTF-8 in a drawing with no code page reads as Windows-1252, ANSI_1361 is Johab, a code page counts without `$ACADVER` and in binary files, and names lose their outer spaces. A damaged value that starts with a number is read where acadrust drops it, and a point keeps its readable coordinates.

A SAT counted string longer than the data is refused, where acadrust takes what is left. An OLE object is read through the one compound file reader, which requires the file signature, where acadrust reads past a damaged one, and a TIFF picture stored natively is plotted, where acadrust takes the cached preview.

The bit writer writes a unicode string of a pre-2007 record as length, code page byte and code page bytes, which is what both readers read, where acadrust writes UTF-16. A record written again from an existing drawing is padded with one bits, as a new record is.

Removing a sample line also lowers the line count its group keeps, as the CAD application does. acadrust leaves the count as it was.

Setting the size of a pipe writes the chosen size's definition and moves the ends to keep the invert. acadrust writes the family's standard definition under the chosen size's name and leaves the ends.

The identifier of a new pipe or structure comes from its handle, so the same edit writes the same bytes. acadrust draws it from the clock.

The default Civil style trees an edit writes into a drawing without them carry zero time stamps, where acadrust writes the clock.

A pipe whose two ends are equal is refused, also when it is added by size, where acadrust writes it. A section view whose origin has a zero or one coordinate is moved, where acadrust refuses it.

MTEXT: an SHX font is written back with `\F` and keeps a comma in its name, which names the big font beside it, where acadrust writes `\f` and splits it. `\p;` takes its semicolon. Indents inside `\p` may start with a point or a minus. A height or width code of zero or without a finite number is ignored. Stacked text keeps an escaped semicolon.

Reading a point group query keeps its case sensitivity. acadrust drops it, and then does not read a case-sensitive custom query as the query it wrote.

COLLADA node transform chains are multiplied in specification order (`parent * child`), where acadrust multiplies them in reverse order.

TrueType and OpenType fonts resolve glyph indices from Unicode `cmap` subtables and do not fall back to legacy MacRoman or Shift-JIS subtables (`plat=1`), where `fontdue` falls back for code points absent from Unicode subtables.

Empty TIN surface names, parcel renumberings whose next manual number falls below 1, parcel property edits with a zero style handle, and degenerate zero-length lot-line segments with a non-zero bulge are refused, where acadrust accepts them. New subassembly packages created directly set `creator` to `"Cadaver"`, where acadrust leaves it empty.

TrueType and OpenType CFF2 variable fonts are decoded at their default variation coordinates (`blend` keeps default operands), producing outlines where `fontdue` returns empty bounds while matching advance widths bit for bit.

Extra vendor tags inside `TABLECONTENT` are preserved verbatim through DXF rewrites, where acadrust drops unknown group codes while reading. Table control and dictionary handles belong to the written file and are not carried across conversions.

In-place grading removals preserve the stored class `instance_count` while members remain, where acadrust recounts it on full rewrite. Duplicated or imported assembly styles assign deterministic handle-derived GUIDs to copied roadway marker styles, where acadrust generates random GUIDs.

Semantic inventory compares against Cadaver's own class catalog (which varies by upstream release), and Cadaver excludes erased entities from live counts where acadrust retains them.
