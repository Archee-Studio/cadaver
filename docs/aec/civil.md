# Civil 3D

`civil.record.scan` reads the Civil and Architecture objects of a DWG; `cadaver aec drawing.dwg` prints record and feature counts, whose totals overlap. Decoded `civil` surfaces name their source entity; `records` holds record spans into `scan.object_bytes`, and a recognized class can have a span when its layout cannot be decoded. See [labels and tables](labels.md), [Architecture](architecture.md) and [subassembly packages](subassembly.md).

Support varies by object and version. External terrain files and arbitrary corridor assemblies are not read, and native editing is partial. Writers take a `dwg.write.NamedObjects` (bodies go in `.aec`) and `objects` writes R2018; patch functions take R2018 drawing bytes and return new ones. Source handles are unique and nonzero, references must point to supplied objects, and a failed operation changes nothing. Keep the original drawing for history, styles, proxy graphics and anything not listed here.

## Surfaces

`scan.surface_body(index)` returns a bit cursor on a surface's supplementary geometry.

- `civil.surface.read_snapshot` reads a TIN's snapshot, the triangulation before later edits. Triangle indices and neighbours are local to each mesh; hidden and deleted triangles keep their positions and area, elevation and contour queries skip them.
- `civil.surface.read_file` reads a grid stored beside a drawing from the uncompressed GRS01 archive member (elevations, holes, build limits). You pick the file and unzip it.
- `Grid.stats` counts nodes with elevations and complete cells, `Grid.is_cell` needs four, and `Grid.to_tin` splits complete cells into a query mesh without the four bounding corners a native TIN needs.

`scan.surface_history(index)` gives a TIN or grid's build steps: empty when none are stored, missing when the layout cannot be verified. `history.definitions` keeps order, 16-byte ID, kind, flags, texts and source handles; match `definition.operation` for the payload (`.VerticesElevation` is a change when `delta`, else an absolute level; a volume names comparison then base). `history.auto_rebuild` is the stored setting and `history.ranges` the elevation analysis (levels, areas, extents, triangle count, volume, color, label, hatch).

### Writing surfaces

`civil.surface.write_tin` and `write_grid` append the main-stream body; a second mesh index adds a TIN snapshot. Grids of a million or more stored nodes set the external flag and take the member from `file_member`. For a whole R2018 drawing use `tin_body`, `grid_body` or `body`, which add name, text and references; the grid member parameter is the external file suffix, empty when embedded. These writers store no history.

`tin_history` and `grid_history` serialize build steps without running them: `History.new()`, then `Definition.new(id, operation)` with unique 16-byte IDs, and `auto_rebuild`. File operations need a path in `texts`, pasted surfaces a name and source handle, volume comparisons two of each (comparison first). Breaklines are kinds 14, 15 and 24 (standard, proximity, non-destructive) with one source handle per object and the final point count in the offsets. Snapshot operations need a snapshot mesh. Grids can store DEM imports and comparisons.

`civil.surface.patch_ranges(data, handle, ranges)` replaces a TIN's analysis with up to 63 finite, increasing ranges with color and measures; an empty list clears it. Drawings whose ranges reference other objects cannot be edited.

`model.tin.from_triangles` builds a surface from a source handle, `Vec3` points, counterclockwise faces and one hidden flag each, keeping diagonals and dropping unused vertices; bad geometry or flags give no result. It adds four corners 100 units outside the points, with hidden triangles around the surface and in holes. Write it as live surface and snapshot with `civil.surface.snapshot_body(store, 0u64, name, description, id)`.

### Composite, overlay and volume surfaces

`civil.surface.add_overlay` combines staged TINs or embedded grids into a new surface with its own handle, name and 16-byte ID (unit defaults to metres). Minimum, maximum and last-source merges write a snapshot; Difference takes base then comparison and stores a TIN volume definition with cut and fill factors. `provide { model.tin.SurfaceOverlay.Aligned }` when faces share XY and connectivity (order may differ): minimum and maximum split crossing faces, and a later source is refused if a split changed topology. Otherwise supply a `model.tin.SurfaceOverlay` layer.

`civil.surface.write_composite` pastes staged surfaces in order, each with an operation ID; overlapping members need an overlay layer and the last visible source wins. On a scan `paste_members` expands nesting and `paste_order` lists what rebuilds after a change; both reject cycles. `replace_triangles` replaces one R2018 TIN's geometry keeping history (snapshots refused); `rebuild_pastes` then updates pure paste composites, failing if a dependent needs another step.

`civil.surface.add_grid_volume` takes `model.tin.GridSampler.Columns`, `Overlay.keep` `.Difference`, base and comparison handles, positive spacings, a rotation in radians and a node budget. It stores comparison minus base where both cover a node; gaps stay empty, and cut and fill factors do not change measured elevations.

## Display styles

`scan.display_style(index)` returns ordered fields, components (lists 0 to 3 for plan, model, profile and section views, 4 to 7 with hatches) and an optional roadway marker (kind, rotation, size and method, type, scales, orientation, block). `style.get` and `style.set` work on existing keys; `set` returns false for a missing one.

| Setting | Key | Value |
| --- | --- | --- |
| Observe parcel fill distance | 0300900D | Byte, 0 or 1 |
| Parcel fill distance | 0200900E | Nonnegative number |
| Parcel name template | 0400900A | Text |
| Section marker style | 1000900F | Reference |
| Stop leader at marker | 0300520F | Byte, 0 or 1 |
| Grading marker size type | 0D030301 | Integer from 0 through 2 |
| Screen fraction, plotted size, fixed size | 02030302 through 02030304 | Positive number |
| Slope pattern | 10030401 | Reference |
| Enable slope range | 03030403 | Byte, 0 or 1 |
| Minimum and maximum slope | 02030404 and 02030405 | Positive rise over run |
| Profile view exaggeration | 02016001 | Positive number |
| Right to left | 03019001 | Byte, 0 or 1 |
| Profile view title | 1801600A | UTF-16 text |
| Profile view title offset | 09016003 | Three-component vector |
| Minor and major surface contours | 0201460C and 02014621 | Positive numbers |
| Last modifier and time | 04001010 and 1600101F | Text and FILETIME stamp |

`civil.style.patch_display(data, style)` writes it back and reads it to check. Keep keys, component order, view assignments and marker presence; metadata changes only when you set it, and an unknown field type prevents decoding. A changed profile view exaggeration updates linked views still at the old value; if one cannot be checked the whole change fails. On surface styles `set_intervals(minor, major)` needs a whole number of minors per major, `set_3d` switches faces and triangles, `set_watershed` takes a label style handle or zero, and `mark_modified(user, unix_seconds)` sets author and time.

## Styles

`civil.style.design(mut objects)` installs standard alignment, surface and profile styles (empty names, zero timestamps) and `roadway` the assembly, subassembly, code set and corridor styles with their line, link, shape, marker and intersection styles; repeated calls reuse them. `scan.styles(family)` lists a collection and `scan.style_named(family, name)` finds one ignoring ASCII case, for alignment, profile, surface, assembly, corridor, point, marker, `.CodeSet` and `.Band(kind)`. Set `History.style` for new TINs and grids; for existing alignments, profiles and surfaces use `scan.assigned_style(index)` and `civil.style.assign(bytes, entity, style)`, which needs an existing reference and a same-family target.

- `civil.style.duplicate(mut objects, style, name)` copies an alignment, surface, profile, profile view, section view, assembly, corridor, code set or label style with its own extensions, components and markers, sharing table links.
- `civil.style.copy_from(mut target, source, style)` imports a design or roadway style between drawings that both have the collections. It returns `None` for duplicate names, missing collections, unresolved references, unnamed defaults, label styles and band sets; custom layers and blocks must already exist.
- `civil.style.rename` renames a staged style; `civil.label.remove_style` removes a user label style that nothing else uses.

Names are unique in a collection ignoring ASCII case; a refused copy returns `None` and changes nothing.

A stored drawing that lacks a style tree an add function needs gets the default one first, the records the reference library writes: the point tree (style tree, point styles, COGO class node, settings and the default label styles) for point support, then the alignment collection with the node of siteless alignments, the surface collection and the profile collection with its extension. A tree that exists is never rewritten, and a drawing with a Civil tree that has no style tree is refused.

## Alignments

`civil.designs` keeps element IDs, links, anchors, station equations and design speeds; match to solved alignments by handle. `AlignmentDesign.display_station` applies the last station equation; `station_point` and `station_offset` take raw stations. `model.civil.station_of(segments, start, point)` finds the nearest station.

`scan.track(index)` reads every design element of a stored alignment, floating and free ones included; the track answers `lines()` (solved polylines, broken where an element cannot be solved), `pieces()` (line, curve and spiral runs with signed curvature), `points()` (geometry points along the first run) and `hidden()` (masked station ranges).

`civil.alignment.add_row` solves a linked design for queries: fixed lines and three-point arcs, and free arcs or spiral-curve-spiral groups trimmed between two lines. Spiral codes 256 to 262 are clothoid, sine half-wave, Japanese cubic, Bloss, cubic parabola, sinusoidal and biquadratic. Angles are radians; a standalone spiral's `a` is the start and `b` the direction. `write` emits centerline, utility or rail bodies with geometry stamp and timing tables, rejecting broken links and unfittable curves; custom keys and best-fit records are not written.

**Superelevation.** Add `model.civil.Superelevation` to `design.superelevation` per curve, with `element` the curve ID and `CriticalStation` rows in raw station order, each with eight slope ratios (four lanes then four shoulders; left outside, left inside, right outside, right inside). Set `ending` for stations stored from the curve end. Kinds 1 and 6 begin and end normal crown, 2 and 5 normal shoulder, 3 and 4 full superelevation, 7 to 9 mark level crown, low shoulder match and reverse crown, 10 is manual. Offset alignments cannot have it. A design with `custom_attainment` is read-only.

**Offsets.** `civil.alignment.write_offsets` creates a parent and its `OffsetDraft` children (handle, name, signed distance, negative left, optional `range` from the parent start) with three helper handles plus one per offset. The parent may use lines, fixed arcs and free arcs, needs edge 1 and no site or profile links, and a drawing takes one such set; a range outside it or an offset reaching an arc center fails. `Widening` values in the draft's `widenings` (station order) ramp to a new offset on the same side over `entry` and back over `exit` (zero is a step); two can share a ramp station. Read `design.offset`; nonlinear transitions cannot be rewritten. `civil.alignment.point_tangent_at` evaluates world XY and unit tangent along line, arc and spiral segments; `rebuild_offsets` re-solves dynamic offset children (and their companions) from a parent alignment, and `rebuild_parent_and_offsets` edits a parent's vertices and curves while cascading every dynamic offset child in one atomic R2018 transaction.

**Curb returns.** `civil.crossing.add_curbs` joins straight stretches of two staged roads from `CurbDraft` values (two helper handles plus one per turn): roads, signed offsets, radius, overlaps and `forward`. `approach` is `.Tangent`, `.Arcs(entry_radius, entry_length, exit_radius, exit_length)` or `.Spirals(entry_length, exit_length, shape)`, leaving a positive central sweep. Turns that cannot fit, or a connection value of exactly 0 or 1, fail. It and `write_offsets` each create the siteless collection, so use one batch per drawing. Read `design.curb`. Intersection actions and profiles are not added.

**Intersections.** `civil.crossing.add` takes an `Intersection` of two roads that meet once on straight segments (the through road first in a tee) and creates a profile lock and action. `offsets: .Some(Offsets { first })` also creates two edges per side from two unlinked `body` centerlines, reserving 14 handles (first four: main left, main right, other left, other right; widths default 12, override `main_left`, `main_right`, `other_left`, `other_right`; optional `style`) with a location label. Profiles and curb returns are not created. Read with `scan.intersection_layout(index)`; `roads` and `corners` resolve linked handles, zero if missing.

## Profiles and profile views

`scan.profiles.profiles` holds a `model.profile.Chain` per profile with `alignment`, `surface` and `style` (zero if unknown). Stations are horizontal; grades rise over run. `chain.solve()` trims tangents against parabolic, asymmetric or circular curves; runs answer `elevation`, `grade` and `pvis()`, and `segment.sample()` gives 2 or 33 points. `None` means broken links or impossible geometry.

Write designs with `Chain.layout(handle, pvis, curves)` (increasing stations, one `Curve` per interior point, `None` for a sharp one; parabola by length, K, radius or a point; asymmetric by two lengths; circle by radius, length or point) and a unique `identifier`, or `Chain.sampled(handle, surface, points, offset, whole)` with its surface in the drawing (equal adjacent stations make a step; `sampled_elevation` gives the landing). `civil.profile.write` creates the alignment and named chains, seven helper handles each. Offset alignments, curb returns, sites and new styles are not covered.

`civil.profile.set_pvis(bytes, handle, pvis, curves)` replaces the points and curves of a layout profile in an existing R2018 drawing. Stations may repeat where no curve touches; a profile that stores its end stations keeps them. `civil.profile.sample_surface_along_alignment` and `rebuild_sampled_profile` sample exact visible TIN triangle elevations at station intervals, segment ends and triangle-edge crossings along an alignment; `rebuild_sampled_profile_in_drawing` re-samples and patches an R2018 surface-linked profile in place. Labels and view grids are not re-laid.

`civil.view.write` adds sampling groups and `ViewDraft` views (handle, unique name, origin, station and elevation limits). All views draw the supplied profiles. `user_stations` and `user_elevations` mark limits as manual; nothing computes them. Read `scan.profiles.views`: `line`, `items`, `styles`, `bands`; views with other network references keep only their frame. Label groups, default style collections and pipe graphics are not created here, except as below.

**Bands.** Append up to 15 `BandDraft.new(kind)`, lower before upper, each with style, source and two profiles (zero means the first). `civil.style.bands(mut objects)` installs six collections with label styles, chosen with `styles.style(kind)`. With them installed, each visible band (`show_labels` true) takes a label handle after the view's helpers; its third reference is the view and `band_number()` its position. Data bands tick every 25 units (major 100, up to a million intervals), horizontal geometry handles tangents, curves and spirals, sectional data reads the sample group, pipe bands project gravity parts, and superelevation uses automatic critical stations (manual sets stay empty). For a pipe band write the network first and set it as source; each part is drawn once, one handle each, read in `Frame.network_parts`.

`civil.view.edit(bytes, handle, edits, name)` reorders, restyles and renames: one `BandEdit` per row by original `row` (none renames only), same band class, profiles of the view's alignment. Row identifiers, label links and private fields are kept and existing labels do not move.

## Sample lines and sections

`scan.profiles.groups`, `sample_lines` and `sections` link alignment, lines in station order and style and TIN pairs; offsets are signed, left side first and nearest first, and `line.path(scan.civil, alignment_index)` gives coordinates.

Create with `model.profile.Sampling.new`, `add` (station and two widths) or `through` (station and offset pairs; negative is left, a one-sided line starts at its nearest vertex's station), and a `Source` per TIN in `sampling.sources` (one section handle per line). `civil.section.write` takes the `write` arguments (zero helper handle and empty slice without profiles) plus the groups. Sections are dynamic with an empty point cache until rebuilt. `civil.section.set_stations` moves lines with `LineEdit` values (`station`, or `widths` for one vertex per side) within the alignment, reordering by station and leaving section geometry.

Views: `line.add_view(handle, name, origin, style)` for one, or add all lines first and `sampling.add_plot(origin, first, style, plot_style)`; plots order by station, columns by widest swath, 2 units apart, rows 42.5. Views take the line's offsets plus 20 rounded to tens and elevation −20 to 20. `scan.profiles.views` gives frame, line, style, sections and plot (zero standalone), and `frame.to_drawing` positions points. `civil.section.move_view` moves one view, not the plot origin, and refuses extra per-section data.

## Sites and parcels

`scan.network.sites` and `members` place lot and feature lines in site containers; `topologies` hold nodes, bulges, elevation keys, attachments and faces, and `parcels` labels and face ranges. `scan.network.parcel_boundary(index)` or `Topology.boundary(faces)` gives loops, area and perimeter (shared edges vanish; arcs measured exactly), and `model.network.polyline(vertices, limit)` samples an arc.

`model.arrangement` builds topology from `Path`s of `Knot` values (XY, elevation, bulge; `closed` without a repeated endpoint; `feature` for feature lines, `alignment` for priority). `crossings(a, b, c, d)` and `paths_meet` test intersections (zero-length segments and ambiguous arcs can block a split); `split_paths` splits in drawing order, crossings taking the later path's elevation; `build` numbers faces (outside is 1; use returned IDs, they are not dense); `build_keeping(paths, keep, read)` keeps IDs; `drawn_rings` keeps overlapping parcels whole; `arrangement.face_at(point, preferred_id)` (zero: smallest) and `arrangement.label_point(face_id)` place labels. `arrangement.topology(container, site)` makes a new graph for `civil.site.write_topology`; it does not recover an existing site's history.

Write with `write`, `write_member`, `write_topology` and `write` (member and face handles in order, the site handle for the outside face, distinct parcel numbers, closed edges ending on their first point with zero bulge and faces). `civil.site.write_all(mut objects, root, node, sites)` registers uniquely named sites, each with a topology or `civil.site.empty_body(container, site, line_style)` (zero: no style). `scan.site_settings` and `civil.site.patch_settings` edit name, description, display, elevation, tessellation (positive), layers and counters (from one). `civil.parcel.body(parcel, properties, name_id)` takes a unique negative name ID or zero; leave multipart names empty for readers that accept one label. `scan.parcel_name` resolves names and templates (`.None` if unknown), `scan.parcel_properties` and `civil.parcel.patch_properties` edit them (empty name clears, `.None` removes a key). `civil.parcel.renumber(data, site, order, start, increment)` swaps occupied numbers, stays positive with a nonzero step, and refuses multi-face parcels. `civil.site.split_and_build(paths, container, site)` splits crossing lot and feature lines with `model.arrangement`, returning a `write_topology`-ready `Topology` and per-parcel `ParcelReport` entries with exact area, perimeter, loops and interior label point; `split_site_lines` rebuilds an existing R2018 site's topology from its stored members. None of these rebuild gradings or draw proxies.

## Grading

`scan.grading(index)` (an `AECC_GRADING` entity) and `scan.grading_group(index)` read parcel, styles, tree and groups (long layouts leave automatic surface and volume flags unknown). `civil.grading.add_groups` writes a tree of `GroupDraft.new(handle, name)` with existing gradings of one parcel in `members`, solving nothing; write survey points first and reuse their root.

`scan.grading_criteria(index).get(civil.grading.Criterion)` (such as `CutSlope`, `Target` or `Distance`) returns `None` for a missing key; a present key may be locked at its default. `civil.grading.add_criteria` stages one set per drawing with a 56-bit millisecond timestamp (`scan.criteria_set`), `derive_criteria` makes a child from a source that already has the target mode and keys, `remove_derived` removes an unused child, and `patch_criteria` takes `CriteriaEdit`s (`Number`, `Mode`, `Surface`, zero clears; a valueless default cannot be unlocked). `patch_group` edits description, spacing and angle where readable. Solved geometry is kept.

`Plan.pool(anchor)` or `.face(anchor)`, optionally `second`, then `plan.body(handle)` writes an unlinked grading (`scan.grading_anchors` reads it). `scan.site_gradings(index)` on an `AECC_FEATURE_STYLE` container pairs gradings with cut and fill styles, group and faces (zero is erased); `projection()` gives outer edges and `graph.grading_rings(face)` boundaries. Graphs with nested `elements` cannot be rebuilt. `civil.grading.patch_styles` swaps existing style links (zero fill for cut only).

`scan.grade_distance(handle)` reads the source line, group, criteria, styles, layer, anchors and daylight points. `Target` slopes are rise over run: `Distance(distance, slope)` allows negative slope, `Relative(height, slope)` positive slope, `Elevation` and `Surface` positive cut and fill; check `valid()`. `civil.grading.from_daylight(footprint, closed, design)` takes a solved `civil.grading.Distance` and builds an ASM BinaryFile4 solid from straight segments (one daylight point per inside miter, two per outside arc; crossing offsets are refused), and `build(panels, corners)` takes explicit panels (footprint start, end, daylight end, start) with `Corner.Miter` or `Corner.Arc` in radians. Neither changes topology or criteria.

## Survey figures and points

`scan.survey_name`, `survey_figure` and `survey_cache` take record indices. A figure names site, display, style and face; `vertices` includes the closing repeat; missing `elevations` means no supported box. `flat` figures are compact 2D whose cache (matched by `figure.display`, pointing back by `cache.figure`) holds positions and arcs.

`civil.survey.patch(data, handle, edits)` moves vertices of straight closed figures (`FigureEdit` index without the closing repeat; `xy`, `elevation`); curved figures, 3D traverses and conflicting node orders are refused. `civil.survey.edit_node` with `NodeEdit.Insert(index, xy)` or `Delete(index)` needs a single-edge cache with contiguous IDs, keeps the first node on the outer face, checks crossings and nonzero width and height, and rewrites traverse, preview and cache together (the reference library leaves old records). New figures: from a flat figure of the target database assign handles, names, face and style, call `figure.bodies(nodes, layers)` and supply parcel and style records; no external database is made.

`AECC_COGO_POINT` entities store a number; `AECC_POINT_NODE` holds positions, and `scan.civil.cogo_points` joins them (handle zero if the entity is missing). `scan.civil.database` keeps styles, descriptions, formats, rotations, scales, marker flags, label offsets (absolute with flag 0x0800), overrides and properties. Write with `model.cogo.Database`, `add(Point.new(handle, number, position))` (positive unique numbers) and `civil.point.write`; `set_positions` and `civil.point.patch_database` edit a saved R2018 database, keeping handles and numbers and refreshing supported groups, failing if one cannot be, without redrawing.

**Point groups.** `civil.point.add_grouped` takes `model.cogo.Selection` values (unique name, `Query` with `include` and `exclude` rules on numbers, elevations or name and description patterns with `*` and `?`; at least one rule; `case_sensitive` for a description rule without exclusions), reserving four handles plus two per selection for the directories, `_All Points` and groups. A statement holds 255 constants and the reader expands up to a million numbers per rule. Read `scan.civil.groups`; `civil.record.DwgScan.group_query` and `query.members` recalculate supported queries (custom expressions and group references stay as stored), and `civil.group.set_order` changes only serials.

**Classified properties.** `model.cogo.Schema` with root, classification root and unclassified handles; `classify`, then `define` (16-byte ID; integer, double, boolean, text or choice, with range bounds). Set `db.class_node`, `db.set_property(number, property, value)` (`.None` clears), call `civil.point.write` then `civil.point.install_schema`. `scan.point_property` reads definitions.

`civil.group.set_styles(bytes, group, point_style, label_style)` gives a point group in an existing R2018 drawing its two styles.

## Assemblies and corridors

`scan.assembly(index)` reads an `AECC_ASSEMBLY`, giving insertion point and groups of subassemblies with parents and attachment points; `scan.subassembly(index)` library, script, coded points, links, shapes and parameters in local offset and elevation. Author with a handle and 16-byte ID, roots before children, `civil.assembly.Subassembly.new` with evaluated geometry, `body` and `body`, using `roadway` handles. Library scripts never run.

`scan.profiles.corridors` holds headers; use `baselines` only when `geometry_complete`. Regions have station ranges, frequencies, targets and applied sections; match features by `code` in the corridor's `codes`; `Feature.position_at` leaves gaps empty; boundary `group` indexes `outline_surfaces`. A cycle or missing parent stops section geometry, a body alone is local without names or links, and nothing rebuilds sections.

**Unbuilt corridors.** `CorridorHeader.new`, `Baseline.new`, `Region.new` (1 to 63 named regions per baseline, station order, assembly, targets by subassembly, boundaries from extents or a polygon that is closed for you). For geometry locks set `geometry_lock` and call `civil.corridor.anchor` once per alignment before `write`, then keep region order. `civil.corridor.body` checks local references and rejects built sections and feature caches.

**Built sections.** `civil.corridor.built_body` takes assemblies, subassemblies, styles, world bounds and samples in station order (section offsets relative to origin, features in world coordinates, one feature per drawn code, indices valid). `civil.corridor.patch_build` applies a `model.profile.CorridorBuild` to an existing R2018 corridor (a section list per region with at least one sample, a feature list per baseline, bounds; `feature_style` for new codes); geometry locks with extra named stations are unsupported. You evaluate the sections.

`civil.corridor.patch_stations` moves an interior region boundary (regions numbered from zero across baselines; values of 0 and 1 cannot move). `patch_targets` replaces a region's targets (empty clears) with existing objects and subassemblies of its assembly. Both refuse built or geometry-locked corridors. `civil.corridor.evaluate_corridor_sections` evaluates alignment + profile + assembly/subassembly coded points and links at region station frequencies (including segment breaks) into a `patch_build`-ready `CorridorBuild` with world feature lines and bounds; `rebuild_corridor` runs that evaluation and patches an R2018 corridor in place.

**Feature lines.** `scan.site_feature`, `scan.edge_vertices(container, edge)`, `scan.corridor_feature` and `line.vertices(scan)` read lines with elevations and bulges; `scan.feature_root` and `scan.corridor_site` their style root. `civil.site.add_corridor` writes them after you remap handles (`Corridor.from_graph` for a new one); the trailing bits are preserved, not generated.

## Pipe and pressure networks

`scan.network.systems` lists systems, part lists and members, with unclassified ones in `unresolved`; `scan.network.links` gives a part's network, style and definition. `civil.pipe.write_system`, `write_pipe`, `write_structure` and `write` write parts with distinct 16-byte IDs (a generic corrugated metal pipe, a null structure). Without catalogs a drawing carries geometry and membership only.

**Gravity.** `civil.pipe.install_catalog` adds styles and a list of 33 families (`scan.part_families`). `part_families` and `sizes` list 258 sizes of 11 pipe families; `add_sized` each `Sized` into a gravity `System`, then `write_system` once (distinct handle, ID, name, endpoints). `add_structure` places a `Structure` from 22 families (rotation radians; body blocks registered in the document, so write document and objects together); `structure_fields` lists codes and ranges in inches for 21 sized families and `add_sized_structure` applies them, returning false for invalid ones. `connect(mut objects, pipe, start, end)` joins in-network structures once (not the same one twice, not two open ends). `scan.network.connected_part` and `scan.part_name` read back.

R2018 edits: `civil.pipe.rename_part`; `set_ends` (refused for moving a connected pipe); `set_slope` `.Rise` or `.Fall` moves the end elevation (not vertical pipes); `set_structure` moves or rotates, dragging attached pipe ends in plan (two connectors by order, one by nearest end, equal distance fails).

**Removing.** `civil.pipe.remove`, `remove_structure` and `remove_network` take a part or a whole gravity network out of a stored R2018 drawing with its connectors and profile graph parts, clear the paired connector and drop it from the network. They refuse when a profile view shows the part or another record still refers to it.

`civil.record.remove` removes one other record by handle from a stored R2018 drawing: a catchment area or flow path label, an alignment station offset or single label, a station elevation, profile view depth, sample line or parcel area label, a view frame or match line label group, a parcel segment table (its pair loses the link), a mass haul line or view, or a pond with its extension dictionary. It refuses catchments, alignments, profile views and other classes, and a record that another one refers to in a way it cannot unlink.

`dwg.delta.RecordPlan` is the step underneath: `add`, `change` and `remove` whole records, then `patch_plan` writes them into an R2004, R2010, R2013 or R2018 DWG and leaves every other record byte for byte. A new handle comes from `dwg.delta.next_handle`; a new entity joins the list of its block and `$HANDSEED` moves past it, while a new dictionary entry is your change to the dictionary. A removed record takes its extension dictionary along and leaves reactor lists, block lists and dictionaries. Any other reference in a record's handle stream refuses the plan and names the record that holds it. Header variables, handles stored as data and class counts are not checked.

**Pressure.** `civil.pressure.install_catalog`, `descriptions` (12 pipe sizes, 4 to 36 inch ductile iron, then 182 fittings and valves), `add_pipe` with a `Run` (inches, optional bulge from −1 to 1) and `add_part` with a `Part` (solid is a bounding box, plan symbol arcs or lines). `connect` joins free zero-based ports of one network within 1e-6 units (open port: handle 0, port −1; read `connected_handle`, `connected_port`). `split` splits at an interior XY point, moving outside connections and leaving the new ports open (`model.types.Vec3.split_at` previews). `remove_part` clears peers. Connection objects and rules are yours.

**Section labels and profile views.** `civil.label.add_pipe` needs the native `AECC_SECTION_PIPE_NETWORK` record (a plan network will not do); `remove_pipe` drops a staged one and `set_pipe` edits a saved one with the original eleven references and at most one text override.

## Stormwater and drainage

`civil.pond.body` creates a pond, underground storage or channel with 3D preview from at least three points (open outlines close); read `scan.network.controls`. `install_style` and `set_style` (zero clears) handle pond styles. `add_control` attaches `civil.pond.Drainage` items (identity, basic analysis for ponds and storage, depth-area-volume, outlet, connector then connection, stage storage, mesh, volume; one each). Mesh, stage and volume records are templates that compute no hydraulics. `install_root` (four handles) and `install_versions` (one per kind) write schemas (`scan.network.schemas`, `component_versions`, control `context`). `set_connector` takes own connector or zero; `remove_bodies` removes an unreferenced staged family. `civil.catchment.add`, `rename` and `add_catchment` are under [labels](labels.md).

## Mass haul and plan production

`civil.haul.add` links a line to a sample group and an existing line style (none is generated); points are station and volume, increasing. `set_balance` sets one adjustment strictly between stations in an unstamped R2018 record; `MassHaul.display` adds the balance step without changing samples. `haul_crossing` without a datum applies the native 2⁻⁴⁰ correction.

`plan_link` names sheets and frames with owner and neighbours, `plan_geometry` checks land schema and preview chains (frames may rotate, match lines close, a section sheet has one or two rectangles) and `contains` tests membership including edges. New plan production runs cannot be created.

## Architecture links and hosts

`scan.anchored_to(objects, host)` (same drawing read by `dwg.objects.read`) finds attached AEC entities through anchors and dependencies up to 24 owners, ascending. `scan.view_definition` and `scan.view_reference` decode multi-view blocks (references need two view blocks); `encode` writes them back, creating `AEC_MVBLOCK_DEFS`, with block records keeping source handles and resolvable display handles. New parameter runs and previews are not generated.
