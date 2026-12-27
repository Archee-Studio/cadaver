# Civil 3D

`dwg.aec.scan_dwg_aec` returns the embedded grids and TIN meshes in `civil`. Each surface has the handle of its source entity. To read supplementary geometry, find the record index in `records` and call `scan.surface_body(index)`. The returned bit cursor reads from `scan.object_bytes`.

For a TIN with a snapshot, pass the cursor, bytes, handle and a separate civil store to `dwg.civil_surface.read_snapshot`. A snapshot holds the triangulation before later edits. Triangle indices and neighbours are local to each mesh. Hidden and deleted triangles retain their positions. Area, elevation and contour queries skip them.

For a grid stored beside a drawing, give `dwg.civil_surface.read_grid_file` the cursor, drawing object bytes, handle and the uncompressed GRS01 archive member. The drawing supplies the origin, spacing and angle. The member supplies elevations, holes and build limits. Vellum leaves file selection and ZIP handling to the caller.

`Grid.stats` counts nodes with elevations and complete cells. `Grid.is_cell` requires four elevations. `Grid.to_tin` splits each complete cell from lower left to upper right, sharing vertices and neighbours across cells. The result is a mesh for terrain queries. It lacks the four bounding corners required by a native TIN record.

## Surface history

Call `scan.surface_history(index)` on a TIN or grid record to inspect its build steps. An empty history means the surface stores no steps. A missing result means the parser could not verify the layout or associate its texts and references.

`history.definitions` keeps each step's original order, 16-byte ID, numeric kind, flags, texts and source handles. Match `definition.operation` to read its payload. For example, `.VerticesElevation(vertices, elevation, delta)` gives a height change when `delta` is true and an absolute elevation otherwise. A volume operation refers to the comparison surface first and the base second. `history.auto_rebuild` reports the stored build setting.

`history.ranges` holds the stored elevation analysis. Each range gives the lower and upper elevation, plan and surface areas, plan extents, triangle count, volume, color word, label and hatch. Reading the history leaves the stored mesh unchanged.

## Writing

`dwg.civil_surface.write_tin` and `write_grid` append the native main-stream body to a bit writer. Pass a second mesh index to include a TIN snapshot. For grids with a million or more stored nodes, set the external flag and obtain the separate uncompressed member from `grid_file_member`.

For a complete R2018 drawing, use `tin_body`, `grid_body` or `alignment_body` to add the name, text and reference streams. Push each body into `dwg.writer_ac32.NamedObjects.aec` and call `write_dwg_ac32_objects`. Use unique, nonzero source handles. The writer registers the classes, assigns new handles and remaps references in model space. Every nonzero reference must point to a supplied entity. The grid member parameter holds the external file suffix, or an empty string for an embedded grid.

The geometry writers above emit an empty definition list. Keep the original drawing to retain its build history, style dictionaries and companion objects.

### Writing build history

Use `dwg.civil_surface.tin_with_history` or `grid_with_history` with a `History` as the final argument. To start one, call `History.new()` and append `Definition.new(id, operation)` entries to `definitions`. Give each operation a unique nonzero 16-byte ID. Set `auto_rebuild` to store the rebuild option. Supply the already built mesh or nodes. These functions serialize the build steps without running them.

A file operation needs its path in `texts`. A pasted surface needs its name and source handle. A volume comparison needs two texts and two source handles, comparison first. For breaklines, use kinds 14, 15 and 24 for standard, proximity and non-destructive lines. Keep one source handle per linked object and include the final point count in the line offsets. Use a snapshot operation only with a snapshot mesh. A grid can store DEM imports and grid comparisons.

To replace a TIN's analysis in an R2018 drawing, call `dwg.aec.patch_elevation_ranges(data, handle, ranges)`. An empty list clears the analysis. Supply up to 63 ranges with finite, increasing lower and upper elevations, an indexed or true color word, and measured areas, extents, triangle counts and volume. Each label and hatch is stored as given. A drawing whose existing range references point to other objects cannot be edited this way.

### Design triangles

Pass the source handle, `Vec3` points, zero-based `[u32; 3]` faces and one hidden flag per face to `model.tin.from_triangles`. Every face must wind counterclockwise in plan. The function returns a civil store with one surface at index 0. It preserves the given diagonals and drops unused vertices. A missing result indicates invalid geometry, inconsistent flags or a boundary the fill cannot close.

The mesh starts with four corners 100 drawing units outside the used points. The remaining vertices follow their first use in the faces. Hidden triangles cover the surrounding area and any holes. Boundary calculations run in coordinates relative to the lower left corner to retain precision at large eastings.

Use `dwg.civil_surface.snapshot_body(store, 0u64, name, description, id)` to write this mesh as both the live surface and its rebuild snapshot. Supply a unique nonzero 16-byte ID for the snapshot definition. Pass the resulting body to the same R2018 writer.

## Display styles

Call `scan.display_style(index)` for a Civil style. The result exposes ordered fields, display components and an optional roadway marker. Lists 0 through 3 cover plan, model, profile and section views. Lists 4 through 7 include hatch patterns. Component colors use the packed DWG color word. Each marker stores its kind, rotation, size, sizing method, marker type, fixed scales, orientation and block handle.

Use `style.get(key)` and `style.set(key, value)` for existing fields. Setting a missing key returns false. The following keys use hexadecimal notation.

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

Pass the edited style and its source R2018 drawing to `dwg.aec.patch_display_style(data, style)`. Keep the keys, component order, view assignments and marker presence unchanged. The caller supplies handles in the source drawing. Metadata changes only when set explicitly. An unrecognized field type prevents decoding. Unchanged payloads and the remaining class data pass through unchanged. The writer reads the replacement back and checks the entire style before patching the drawing.

## Site intersections

Build a `model.arrangement.Path` from `Knot` values with XY coordinates, elevation and a bulge for the segment starting at each point. Set `closed` to join the last point back to the first. Leave the repeated endpoint out of closed paths. Set `feature` for feature lines. The default is a lot line.

Use `model.arrangement.crossings(a, b, c, d)` for the parameters and XY points shared by two segments. Use `paths_meet(a, b)` to test two paths. Tangencies give one point, and a shared straight stretch splits at its ends. Zero-length segments and ambiguous overlapping arcs can prevent a split.

Pass paths in drawing order to `model.arrangement.split_paths`. Each resulting edge holds zero-based indices into the shared node array. Crossings take the later path's interpolated elevation. Shared endpoints keep their earlier elevations. Subarcs retain their center and their share of the signed sweep. The split describes connectivity before face numbering.

Use `model.arrangement.build(paths)` to number the faces on the left and right of each segment. The outside face is 1. A new cut can split an existing face. A feature line that crosses a lot boundary can renumber the faces it touches. Use the returned face IDs instead of assuming a dense sequence.

Call `arrangement.topology(container, site)` with distinct nonzero handles to obtain a fresh site graph. `graph.boundary(face_ids)` follows the perimeter of the selected faces and measures circular segments directly. Pass the graph to `dwg.civil_network.write_topology` with member handles in path order and parcel handles in face order. The in-memory closing point repeats the first point. Closed edges store it once in the drawing. This path builds a new lot and feature line network. It does not recover the editing history of an existing site.

### Locate a parcel and place its label

Use `arrangement.face_at(point, preferred_id)` to select a bounded face. A preferred face wins when the point lies in that face or on its boundary. Pass zero to choose the smallest containing face. `arrangement.label_point(face_id)` returns a candidate XY location for a parcel label. It tests clearance along both axes through the center of the extents and uses angle bisectors for triangles. Arc samples start at the stored node so rounding at a shared endpoint cannot open a gap during the containment test.

Use `model.arrangement.drawn_rings(paths)` to keep independently drawn closed parcels intact where they overlap. To add a final path while keeping existing face IDs, pass `build_keeping(paths, keep, read)` the full ordered set of paths, a list of face IDs paired with a vertex on the side to retain and the earlier face records. Either list can be empty. Set `path.alignment` instead of `path.feature` for a solved alignment path that should have priority when assigning a divided face.

## Grading

Use `scan.grading(index)` to read the parcel and label style of an `AECC_GRADING` entity. `scan.grading_group(index)` returns either the tree of name tags and group handles or a named group with its parcel, members, creator and optional tessellation settings. The longer settings layout leaves the automatic surface and volume flags unknown.

Call `dwg.aec.add_grading_groups` with the named objects, Civil root handle, group tree handle and a slice of `GroupDraft.new(handle, name)` values. An empty slice creates a tree without children. To add groups alongside survey points, write the point records first and reuse their root handle. Each nonempty draft needs existing grading handles from a single parcel in `members`. This writes the group records without solving a new grading surface.

`scan.grading_criteria(index)` exposes the derived criteria IDs and references. Call `get` with a `dwg.aec.Criterion` such as `CutSlope`, `Target` or `Distance`. A missing key returns `None`. A present key can be locked and hold a default instead of a stored value.

Use `dwg.aec.add_grading_criteria_set` to stage a named set with its collection wrapper and a 56-bit Unix millisecond timestamp. Each drawing accepts one set. Read either record with `scan.grading_criteria_set(index)`. The wrapper names its child and both records expose the created and modified times.

`dwg.aec.derive_grading_criteria` takes staged objects, an existing criteria handle, a new handle, the matching `GradeTarget`, a creator string and Unix seconds. It updates the source values, inserts the derived ID and name first, and copies the target settings into a child. The source must already contain the target mode and its required keys. Use `dwg.aec.remove_derived_criteria` to remove an unused child. Other references to that child block removal.

For R2018 drawings, `dwg.aec.patch_grading_criteria` accepts one `CriteriaEdit` per key. Use `Number` for elevation, relative elevation, distance or slopes, `Mode` for slope format, corner overlap or search order, and `Surface` for the target handle. A zero surface handle clears the reference. The caller supplies the handle in the destination drawing. Slope copies follow the primary value. A lock can change independently, except that a valueless default cannot be unlocked. `dwg.aec.patch_grading_group` updates the description, positive spacing and positive angle when the group carries readable tessellation settings. These edits preserve the solved geometry already stored in the file.

Build an unlinked grading entity with `GradePlan.pool(anchor)` or `GradePlan.face(anchor)`. Set `second` to supply a second anchor and section counter. Append the result of `plan.body(handle)` to the named object's AEC records. Call `scan.grading_anchors(index)` to read both positions.

Call `scan.site_gradings(index)` on an `AECC_FEATURE_STYLE` container to pair each grading with its cut and fill styles, group and projection faces. A zero grading handle marks an erased link. Call `projection()` for the combined start and end edges, or pass each face to `graph.grading_rings(face)` for its boundary paths. The graph stores nested element headers and any embedded binary solids in `elements`. Building a new topology from a graph with these elements is unsupported.

Use `dwg.aec.patch_grading_styles` with the drawing bytes, container, grading, cut and fill handles to replace existing style links. The number of styles stays fixed. Pass zero for fill if the grading has only a cut style.

### Read a grading design

Call `scan.grade_to_distance_of(grading_handle)` for the source feature line, group, parent criteria, cut and fill styles, layer handle, one or two anchors and the daylight points in drawing order. A partial grading includes a distance range along its footprint. For multiple faces, Vellum joins the daylight pieces, clipping shared edges to the nodes reached by this grading. Arcs contribute their endpoints.

`GradeTarget` uses rise over run for slopes. `Distance(distance, slope)` allows a negative slope. `Relative(height, slope)` uses a signed height and a positive slope. `Elevation(height, cut, fill)` and `Surface(handle, cut, fill)` use positive cut and fill slopes. Use `target.valid()` to check the values before use.

### Grading face solids

`dwg.grade_solid.from_daylight(footprint, closed, design)` builds an ASM BinaryFile4 face solid from a straight-segment footprint and a solved `dwg.aec.GradeToDistance`. Pass the graded portion of the footprint for a partial range. Omit the duplicate closing point on rings. Daylight follows the footprint direction, with one point at each inside miter and two at each outside arc. On a closed outside turn the first daylight point starts the first segment and the last finishes the closing segment. The builder trims planes at miters, inserts cone faces around outside turns and rejects offsets that cross before a miter.

`dwg.grade_solid.build(panels, corners)` takes explicit panels in footprint start, footprint end, daylight end, daylight start order. A panel collapsing at one endpoint becomes a triangle. Supply one `Corner.Miter(point)` or `Corner.Arc(center, start, end, signed_sweep)` between successive panels, including the last-to-first join on a ring. Sweeps are in radians. Each call returns a deterministic modeler stream with an epoch timestamp. It leaves site topology and grading criteria unchanged.

## Survey figures

Use `scan.survey_network_name(index)`, `scan.survey_figure(index)` and `scan.survey_cache(index)` with indices into `scan.records`. A figure identifies its site by name and its display, style and parcel face by handle. The `vertices` array follows the stored traverse, including its closing repeat. If the geometry layout is unknown, the name and site can still be read. A missing `elevations` means the preview did not contain a supported box.

A figure with `flat` set uses the compact 2D traverse format. Its curve cache can still carry elevations and circular arcs. Match the cache handle to `figure.display` and check that `cache.figure` points back to the figure. The cache edge carries the node positions, bulges and flags. Cache layer handles belong to the source drawing.

Call `dwg.aec.patch_survey(data, handle, edits)` with one `FigureEdit` per changed vertex. Each index starts at zero in traverse order and excludes the closing repeat. Set `xy`, `elevation` or both. This updates straight closed R2018 figures and their caches together. Elevation-only edits keep the existing traverse bytes. Moving a vertex synchronizes the traverse, including its closing point. Both operations rebuild the preview box and preserve the linked display layers. Curved figures, 3D traverse layouts and conflicting node orders are rejected.

Use `dwg.aec.edit_survey_node(data, handle, edit)` with `NodeEdit.Insert(index, xy)` to insert a zero-elevation vertex before an existing point or `NodeEdit.Delete(index)` to remove it. Both operations require the original single-edge cache with contiguous node IDs. The outer face keeps the first node. New segments are checked for crossings against the rest of the ring. The remaining points must span a box with positive width and height.

Vellum writes the new traverse and preview in the same transaction as the cache, so a fresh read sees the same vertices in both records. This differs from the reference behavior, which leaves the old traverse after insertion and deletion and keeps the original preview after insertion. The cache retains surviving node IDs and assigns a new inner face.

To write a new pair, start with a flat figure from the target survey database. Keep its database context and assign the new handle, display handle, site name, figure name, parcel face and figure style. Pass `figure.bodies(nodes, layers)` the cache vertices without the closing repeat and the destination display layer IDs. Append both returned bodies to `NamedObjects.aec`. Supply the associated parcel and survey style records in the same drawing. The writer does not create an external survey database or derive a style from the traverse.

## Survey points

An `AECC_COGO_POINT` entity stores its point number. The `AECC_POINT_NODE` database stores the position and descriptions. The scanner joins those records by number, so `scan.civil.cogo_points` supplies coordinates and entity handles in database order. A missing entity has handle zero. `scan.civil.database` also retains point styles, built-in description IDs, description formats, rotations and scales, marker flags, label offsets, text overrides and property columns. Offsets are absolute positions when the pinned flag 0x0800 is set.

Build a `model.cogo.Database` with distinct database and root handles and call `add` with each `Point.new(handle, number, position)`. Numbers must be positive and unique. Call `dwg.cogo.add_points` once with the named objects, database and layer ID. The writer links the Civil root to the point database and writes each symbol. Supply referenced styles and label components separately. This operation leaves group queries, defaults and proxy graphics to the caller.

Use `set_positions` for a checked batch of point-number and position pairs. `dwg.cogo.patch_database` writes the updated R2018 point node and checks every stored point and property column before replacing it. It keeps entity handles and point numbers fixed. A change to position, name, format or description refreshes member numbers and group extents for supported queries in the same patch. The operation fails if a group cannot be refreshed. Display geometry stays unchanged.

### Point groups

For a new database use `dwg.cogo.add_grouped_points` with the named objects, database, layer ID, first free source handle and a slice of `model.cogo.Selection` values. Reserve four consecutive handles plus two per selection for the group directory, query directory, `_All Points` and the named groups with their statements. The writer creates the group directories under the Civil root. Point styles and settings default to null.

Each selection has a unique name, optional description and a `model.cogo.Query`. Its `include` and `exclude` rules accept point numbers, elevation comparisons, closed elevation ranges or patterns over names and descriptions. At least one rule is required. `*` matches any run of characters and `?` one character. Name matching folds ASCII case. A description rule without exclusions can set `case_sensitive`. Written points use their raw description as the full description. Consecutive numbers become ranges. The stored statement can hold 255 constants including the separator between two rules. The reader expands up to a million numbers per rule.

Read `scan.civil.groups` for stored membership, bounds, overrides, classification and serial. `dwg.cogo.group_query(scan, group)` returns a named group's query when its streams match a supported statement. Use `query.members(database)` to recalculate sorted membership. Custom expressions and group references retain their source records. `dwg.cogo.set_draw_order` takes R2018 drawing bytes and an ordered slice of group handles, top first. It changes only their serials.

## Sample lines and sections

Read `scan.profiles.groups`, `sample_lines` and `sections` together. Each linked group lists its alignment, lines in station order and pairs of section style and TIN source handles. Lines hold the signed offset and station change of each vertex. The left side comes first, with the nearest point first on each side. `line.path(scan.civil, alignment_index)` returns drawing coordinates in traversal order.

To create a group, use `model.aec.profile.Sampling.new(handle, name)`. Call `add` with a new handle, line name, station and two positive widths. For bends or a one-sided line, use `through` with station and signed offset pairs. A one-sided line must start at its nearest vertex's station. Negative offsets are left of the alignment.

Add a `model.aec.profile.Source` per TIN to `sampling.sources`, with its surface handle, name, section style and first free section handle. Reserve one handle per line from that handle for each source. Include the TIN in the same drawing. `dwg.civil_surface.add_sections` accepts the arguments to `add_profiles` followed by a slice of sampling groups. With no profiles use zero for the first helper handle and an empty profile slice. The writer records a dynamic section for each line and source. It leaves the sampled point cache empty until a surface rebuild. Styles default to zero.

`dwg.profile.set_stations` takes R2018 drawing bytes, a group handle and a slice of `LineEdit` values. Use `station` to move a two-sided line and `widths` to change the swath of a line with one vertex on each side. Edits must stay within the alignment. The patch preserves section and view links, reorders the group's line references by station and retains the original order of ties. It leaves existing section geometry unchanged.

### Section views

Before calling `add_sections`, use `line.add_view(handle, name, origin, style)` for a standalone view. For a grid of views, add all the lines to the sampling group first. Call `sampling.add_plot(origin, first, style, plot_style)` with one free consecutive handle per line. Plots arrange the views by station, with column widths set by the widest swaths and two units between frames. Plot rows start 42.5 units apart. A group can have several plots.

Section views use the offset limits of each line with a 20-unit margin rounded outward to tens. New sections have an elevation range of −20 to 20. `scan.profiles.views` exposes the frame, line handle, style, section handles and plot index. Plot zero denotes a standalone view. `frame.to_drawing(offset, elevation)` returns the drawing position.

`dwg.profile.set_section_view_location` updates all three stored origins in an R2018 section view and checks the moved frame and links before replacing the record. It rejects layouts with additional per-section data after the graph. Moving an individual view leaves the parent plot origin unchanged.

## Vertical profiles

`scan.profiles.profiles` contains a `model.aec.profile.Chain` for each readable profile. Use `alignment`, `surface` and `style` to find its related records. A zero handle means there is no known link. Stations are horizontal distances. Grades are rise over run.

Call `chain.solve()` to follow the stored links and trim tangents against parabolic, asymmetric or circular vertical curves. Each continuous run supports `elevation(station)`, `grade(station)` and `pvis()`. An intersection in the PVI list is the point where adjacent grades meet. Its `length` is the curve's horizontal span. Use `segment.sample()` for plotting. It returns two points for a tangent and 33 for a curve. `None` from the solver indicates broken links or geometry it cannot place.

To write a design use `Chain.layout(handle, pvis, curves)` with increasing station and elevation pairs and one `Curve` per interior point. `None` leaves a sharp intersection. A parabola can use its horizontal length, K value, radius or a point on the curve. An asymmetric parabola takes the horizontal distances before and after the intersection. A circle can use radius, horizontal length or a point. Give each design a unique nonzero 16-byte `identifier` for its alignment anchor.

For a sampled profile use `Chain.sampled(handle, surface, points, offset, whole)`. Adjacent equal stations create a step between runs. `sampled_elevation` returns the landing elevation at that station. Include the referenced surface body in the same output drawing.

Give each chain a distinct `name` and call `dwg.civil_surface.add_profiles` with the named objects, a new alignment design, its name, layer ID, first free source handle and a slice of chains. The writer creates the alignment and profiles together. Reserve seven consecutive helper handles per profile starting at the supplied handle. The writer constructs standard class fields and retains stored geometry, criteria and minimum K values. Offset alignments, curb returns, site memberships, style creation and editing existing profile records are outside this operation.

### Profile views

Use `dwg.civil_surface.add_profile_views` with the arguments of `add_profiles`, followed by a slice of sampling groups and a slice of `model.aec.profile.ViewDraft` values. Supply a handle, unique name, origin and lower and upper station and elevation pairs. All views draw the supplied profiles in order. `user_stations` and `user_elevations` mark the supplied ranges as manual. Clearing them records the supplied values as automatic. This operation does not compute the limits.

For bands, append `BandDraft.new(kind)` values to the view. Put lower bands before upper bands. The writer accepts up to 15 bands. Each can name a style, data source and two profiles. A zero profile handle selects the first profile. The writer builds the band rows and graph data. Separate label groups, default style collections and pipe graphics are outside this operation.

Read the resulting frames from `scan.profiles.views`. For a profile view, `line` identifies the alignment and `items` and `styles` pair profile handles with their display styles. Each row in `bands` includes placement, label switches, intervals and source handles. Views with extra network references retain frame geometry only.

Editing a profile view style's vertical exaggeration through `patch_display_style` updates linked views whose scale still matches the previous value. Explicit overrides keep their scales. If any profile view cannot be checked, the entire scale change fails.

## Alignments

`civil.designs` keeps the original element IDs, links, anchors, station equations and design speeds of each decoded alignment. Match a design to the solved alignment by handle. `AlignmentDesign.display_station` applies the last applicable station equation. Use raw stations for `station_to_xy` and `station_offset`.

`dwg.civil_surface.add_alignment` solves a linked design into geometry for queries. Fixed lines and three-point arcs carry their own endpoints. A free arc or a spiral–curve–spiral group fits between two lines and trims them at the tangent points. Spiral shape codes 256 through 262 select clothoid, sine half-wave, Japanese cubic, Bloss, cubic parabola, sinusoidal and biquadratic curves. Angles use radians. For a standalone spiral, `a` is the start and `b` is the direction vector.

`write_alignment` emits a native centerline, utility or rail main-stream body. It rejects broken links and curves that cannot fit. It writes the geometry stamp and timing tables. Use `alignment_body` to include the text and handle streams. Existing custom keys and best-fit records remain outside this writer.

### Superelevation

Add a `model.aec.civil.Superelevation` to `design.superelevation` for each curve that carries cross slopes. Set `element` to the curve element ID. Enter its `CriticalStation` rows in increasing raw station order. Each station stores eight slope ratios, with the four lanes first and then the four shoulders. Each set runs left outside, left inside, right outside and right inside. Set `ending` for a station measured from the curve end on disk. Both reading and writing use absolute raw stations in the model.

Station kinds 1 and 6 begin and end normal crown. Kinds 2 and 5 begin and end normal shoulder. Kinds 3 and 4 begin and end full superelevation. Kinds 7, 8 and 9 mark level crown, low shoulder match and reverse crown. Kind 10 adds a manual station. The writer numbers manual stations within each curve.

Superelevation cannot be added to an offset alignment. The reader can extract critical stations from records with custom attainment settings when the repeated element and slope fields agree. A design with `custom_attainment` set is read-only because the writer cannot preserve those settings. Keep the original drawing in that case.


### Offset alignments

Use `dwg.civil_surface.add_offsets` with the named objects, parent design, name, layer ID, Civil root handle, first unused handle and a slice of `model.aec.civil.OffsetDraft` values. Each draft needs its own handle, name and signed distance. Negative offsets go left. The optional `range` measures distances from the parent start. The parent can use lines, fixed arcs and free arcs between tangents. A range outside the parent or an offset that reaches an arc center fails without adding records.

This operation creates the parent and its children together. Reserve three consecutive helper handles plus one per offset, starting at the first unused handle. The parent needs edge 1 and no existing site or profile links. Each drawing accepts one such set. Assign a style by its source handle. The writer builds the companion paths and pairs the parent's range anchors with the offsets using deterministic identifiers based on the child handle.

For a wider lane, append `model.aec.civil.Widening` values to the draft's `widenings` in parent station order. The entry ramp starts at `start` and reaches the new signed `offset` after `entry` units. The exit ramp starts at `end` and runs for `exit` units. Both lengths may be zero for an immediate step. The offset must stay on the same side of the parent. Two widenings can share a ramp if the first exit and second entry finish at the same station.

Each ramp stores a point sequence, sampling the parent at element boundaries and arc midpoints. The query geometry follows the full sequence. After reading, inspect `design.offset` for the parent, side, locks, regions, transitions, element map and anchor identifiers. Rewriting a nonlinear transition is unsupported.

### Curb returns

Use `dwg.civil_surface.add_curb_returns` to connect straight stretches of two existing road alignments in the named objects. Pass the Civil root handle, first free handle, layer ID and a slice of `model.aec.civil.CurbDraft` values. Reserve two consecutive helper handles plus one per turn. This operation and `add_offsets` each create a siteless alignment collection, so use one batch per drawing.

Each draft supplies a handle, name, two road handles, signed offsets, radius and overlap lengths. A negative offset lies to the left of its road's increasing stations. The incoming road runs forward. Set `forward` to false to leave against the outgoing road's station order. Both overlaps must fit on the selected straight stretches. The writer rejects a batch if a turn cannot fit or a stored connection value is exactly zero or one, which would change the block length.

The default `approach` is `.Tangent`, a circular return between two tangents. Use `.Arcs(entry_radius, entry_length, exit_radius, exit_length)` for a three-centered turn. The draft radius sets its middle arc. Use `.Spirals(entry_length, exit_length, shape)` for a spiral on each side of the arc. Shape codes 256 through 262 select clothoid, sine half-wave, Japanese cubic, Bloss, cubic parabola, sinusoidal and biquadratic. Both approach types must leave a positive sweep for the central arc.

Read `design.curb` for the road references, station intervals, turn direction, approach, radius and corner pick point. The companion path samples each spiral while the alignment keeps the exact curve definitions. Intersection actions and attached profiles remain outside this operation.

### Road intersections

`dwg.civil_surface.add_intersection` takes the named objects and an `Intersection` with a new handle, name and two existing road handles in `main` and `other`. The roads must meet once on straight segments. A tee puts the through road first even when the caller passes the branch first. The writer creates a profile lock and an intersection action.

Set `offsets` to `.Some(IntersectionOffsets { first: 700u64 })` to create two road edges on each side of the junction. Reserve 14 consecutive unused handles starting at `first`. The first four identify main left, main right, other left and other right, in that order. Each width defaults to 12 drawing units. Override `main_left`, `main_right`, `other_left` and `other_right` with positive distances. The optional `style` applies to all four offsets.

This mode takes two unlinked centerlines from `alignment_body` and creates a siteless collection, four full-length offsets, their paired anchors and four offset actions. It places a location label at the last reserved handle. Profiles and curb returns are outside this operation. Use `scan.intersection_layout(index)` for the stations and angles. For standard two-road records, `roads` and `corners` hold the resolved road, profile, offset and curb handles. Missing references are zero.

### Intersection labels

Call `dwg.aec.add_intersection_location_label` with the named objects, intersection handle, free label handle and layer ID. The first label installs the default Civil label collections and the Basic intersection style. Later labels share that style. The writer leaves the two creation and modification timestamps zeroed.

Use `scan.intersection_label(index)` to resolve the intersection and style handles. The two intersection references must agree. Default label definitions live in `records/aec/labels.blood`. Each style row specifies its class, owner index, four field runs and half-open ranges for children, reference targets and text. A target of -1 denotes a null handle. The values -2, -3 and -4 select layer 0, ByBlock and the Standard text style.

### Label groups

Use `scan.label_group(index)` on a Civil label entity. The group holds its header, labels, settings, remaining class data and closing flag. Within each label, `nodes` lists the root and then each subtree in order. The `children` count belongs to that node. Each override preserves its blocks, property sets, IDs and wire types. Reference fields use `.Reference(0u64)` because the actual handles are stored separately. Unsupported layouts return `.None`.

Use `label.station()` and `label.dragged_offset()` for the stored station and first nonzero offset. For classes that begin their remaining data with a station range, `group.range()` returns the flags, start and end. `group.encode()` yields the class body and its exact bit length through `bit_position()`. Decode that body with `dwg.aec.read_label_group` using a cursor bounded to the same bit length. Pass `true` for surface contour groups.

`dwg.aec.patch_label_group(data, handle, group)` updates values on R2018 drawings. It verifies the original encoding bit for bit, retains the text and handle streams and reads back the replacement. Keep the original header, node IDs, key IDs, property types, nesting, label count and remaining class data. The patch leaves the graphic preview unchanged.

### Writing label entities

`scan.label_entity(index)` returns a label group with its class name, strings and ordered references. Each reference is a pair of pointer code and target handle. For a fresh drawing, replace each nonzero target with the matching draft handle, call `entity.body(handle, layer)` and append the result to `NamedObjects.aec`. The writer registers the label classes listed in `records/aec/label_classes.blood`. This transfer carries the native data without the cached preview.

Use `dwg.aec.install_label_styles(mut objects)` to install the standard collector, marker and intersection style trees and get the default sample line, point, intersection and marker handles. The call reuses the existing trees. Use a collector appropriate to the label being added.

- `dwg.aec.add_sample_line_labels` takes the draft objects, label handle, sample group, collector, ordered sample line handles and layer. A line can appear once and must belong to the group.
- `dwg.aec.add_station_elevation_label` takes the draft objects, label handle, profile view, collector, marker, station, elevation, drawing anchor and layer.
- `dwg.aec.add_profile_depth_label` takes the draft objects, label handle, profile view, collector, four values, drawing anchor and layer. Supply the values in stored key order `02018011`, `02018010`, `02018012`, `0201800F`.

Choose a drawing anchor explicitly for both profile labels. The station and elevation alone do not specify the placement on a scaled graph. Read it with `entity.anchor()` or change it with `entity.set_anchor(point)` before writing a fresh body.

### Alignment labels

Use `dwg.aec.AlignmentLabels` to select a free label handle, alignment, collector style and layer. The optional GUID defaults to zero. Pass the draft objects and this target to one of the following writers.

- `add_station_labels` takes a `StationRange`, major interval, optional minor interval and strictly increasing interior stations. A major group includes its start and end markers. Add it first to let a minor group point to its sibling. A minor interval must be smaller than the major interval.
- `add_geometry_labels` takes a range, `GeometryPoint` records and the complete point kind words. Each record carries the element index, property ID and flag.
- `add_element_label` takes an element ID, ratio from zero through one and drawing anchor. It reads the alignment and selects the tangent class for a line or the curve class for an arc.

On a label entity, `station_increment()` reads the interval and `geometry_kinds()` returns the low byte of each geometry kind. Use `element()`, `geometry_point()` or `offset_anchor()` on a member of `group.labels` for the corresponding placement. For vertical alignments, `group.profile_entities()` gives the nonzero profile entity IDs in label order.

### Label styles

Use `model.civil_labels.parse_format(text)` for Civil templates or call `style.contents()` on a text label style. The result separates literal text, line breaks and fields with their numeric property IDs and options. Keep unknown properties until a matching data source is available. Invalid field syntax remains literal text.

`model.civil_labels.format_value(options, value)` formats a number for the field. Precision codes 2385 through 2393 select zero through eight decimal places. The default is two. Option 2467 formats a percentage. Station option 2474 uses thousands by default. Combine it with 2674 for hundreds or 2705 for whole stations. For example, 99.999 with 2474 and 2674 becomes `1+00.00`.

Use `scan.label_style(index)` for collectors, text, property fields, text iterators, radial lines, blocks, ticks and direction arrows. A collector's `components` lists its component handles in display order. Resolve those handles against the same scan. `references` includes the style's own reference at index 0.

Read a stored field with `style.get("height")`. Call `style.overridden("height")` to distinguish an explicit value from one inherited from the defaults. The field names and override bits live in `records/aec/label_fields.blood`. A blank name skips a reserved field.

Use `style.set("height", .Number(4.25))` or `style.set("contents", .Text("Station"))` and check the returned boolean. Setting a field activates its override when one exists. `style.inherit("height")` clears the override and leaves the stored value in place. Flags use `.Byte(0u8)` or `.Byte(1u8)`. The anchor field holds the encoded value including its upper bits.

`dwg.aec.patch_label_style(data, style)` returns a new R2018 drawing. It preserves unchanged fields and the original text and handle streams, then checks the decoded replacement before repacking. References, component membership, names and IDs are read-only in this operation.

## Pipe networks

`scan.network.systems` lists gravity and pressure systems, names, part lists and member handles. The scan resolves membership after visiting every record. Members it cannot classify stay in `unresolved`. Use `scan.network.links` with a part handle to find its network, style and definition.

In `dwg.civil_network`, `write_system`, `write_pipe`, `write_structure` and `write_pressure` return bodies for the same R2018 writer. A gravity pipe uses the corrugated metal record layout with a supplied family name. A null structure has a rotated placement and a four-arc plan outline. Supply a distinct 16-byte identifier for each gravity part. The writer sets the version and variant bits.

Pressure pipes use twelve ductile iron sizes from 4 through 36 inches. The bulge is the tangent of one quarter of the signed plan angle, from −1 to 1. Port directions point outwards along the sloped tangents. An open port has part handle zero and port number −1. These APIs leave catalog definitions, connection objects and rules to the caller. A drawing with null style and catalog references carries geometry and membership only.

## Sites and parcels

`scan.network.sites` and `members` identify the site container a lot line or feature line belongs to. Match a member's container handle and edge ID to the corresponding graph in `topologies`. The graph includes node coordinates, arc bulges, elevation keys, attachments and faces. `parcels` keeps each part's label and range in the parcel's face list.

Use `scan.network.parcel_boundary(index)` to get all closed loops, plan area and perimeter. `Topology.boundary(faces)` also accepts a subset of face IDs. A shared edge vanishes when both faces are selected. Arc lengths and circular segment areas use the bulges directly. For display, `model.civil_network.polyline(vertices, limit)` samples an arc and interpolates elevation up to the given point limit.

`dwg.civil_network.write_site`, `write_member`, `write_topology` and `write_parcel` return bodies for `NamedObjects.aec`. Supply the graph's member and face handles in edge and face order. Use the site's handle for the outside face. Supply each distinct parcel number once. Edge endpoints must agree at shared nodes. Finish a closed edge by repeating its first point with zero bulge and zero face IDs.

Use `dwg.aec.add_sites(mut objects, root, node, sites)` to register a batch under a Civil root. Each site needs a unique name, a handle and a container handle. The writer assigns the site IDs and links the shared site node. Supply a topology body or `dwg.civil_network.empty_site_container(container, site, line_style)` for each container. Use zero for the line style when no style is registered. New sites take layer indices in spiral, arc, line order.

Read `scan.site_settings(index)` by record index. The returned layers are drawing handles in the same order. `dwg.aec.patch_site_settings(data, handle, settings)` edits an R2018 site's name, description, display mode, elevation, tessellation, layers and parcel counters. Renaming a registered site also updates its node. Tessellation must be positive. Counters start at one.

Use `dwg.aec.parcel_body(parcel, properties, name_id)` to write a parcel with a name, description, address, tax ID, style and label style. Supply a unique negative name ID for a stored name or zero for an unnamed parcel. The properties control pinning and tooltips. For compatibility with readers that only accept one label for named parcels, leave the name empty on multipart parcels.

Read `scan.parcel_name(index)` to resolve the stored name or the parcel style template. Templates can include the style name, uppercase conversion, a line break and the parcel number. A missing template or an unknown field returns `.None`.

Read `scan.parcel_properties(index)` by record index. Pass the edited properties and the parcel handle to `dwg.aec.patch_parcel_properties(data, handle, properties)` for R2018. An empty name clears the stored name. Set the address or tax ID to `.None` to remove that key. Each part retains its label and face list.

Use `dwg.aec.renumber_parcels(data, site, order, start, increment)` on an R2018 drawing. Supply the parcel handles in order. An occupied number swaps with the selected parcel's old number. The site registry and active numbering counters change in the same patch. The sequence must stay positive with a nonzero increment. Parcels covering multiple faces cannot be renumbered or displaced.

These writers accept a precomputed graph. They do not split intersections, rebuild grading records or generate proxy images. Keep the source drawing for graded sites and unknown container layouts.

## Road assemblies

Use `scan.assembly(index)` for the insertion point and named groups of an `AECC_ASSEMBLY`. Each node records the handle of its subassembly, its parent and the attachment point on that parent. A group starts at the assembly origin. Use `scan.subassembly(index)` for the library and script identity, coded points, links, shapes and integer, number and text parameters. Coordinates are local offsets and elevations. Links index points and shapes index links.

To author a road section, assign an assembly handle and a 16-byte identifier. Add each group's root first, then its children in parent order. Build the parts with `dwg.profile.Subassembly.new` and provide their evaluated geometry. Append `dwg.profile.assembly_body` and `dwg.profile.subassembly_body` to the drawing's AEC records. The writer groups parameters by type and preserves their explicit indices. It does not run library scripts.

`dwg.aec.roadway_styles(mut objects)` installs the standard assembly, subassembly, code set and corridor styles, their line, link and shape styles and the shared intersection and marker tree. Assign the returned style and code set handles before creating the parts. Further calls reuse the tree.

## Corridors

`scan.profiles.corridors` contains the corridor headers. Check `geometry_complete` before using a corridor's `baselines`. An unsupported or truncated baseline leaves the header available with an empty baseline list.

Each baseline names its alignment, profile and feature line by handle. Its regions contain station ranges, frequency settings, targets and applied sections. Follow a section's links by point index and its shapes by link index. When references are available, the reader adds each parent point's offset and elevation to the child subassembly's points. A cycle or missing parent prevents that geometry from loading.

The corridor's `codes` list is the catalog. Match a baseline feature by `code`, since different baselines can use different subsets. Each piece holds stations and world coordinates. `Feature.position_at` interpolates inside one piece and leaves gaps empty. Surface outlines use the boundary's `group` as an index into `outline_surfaces`.

A main-stream body alone contains geometry in local coordinates and lacks names and object links. Use the full DWG scanner for linked sections. The reader does not rebuild sections.

### Writing a corridor

Use `model.aec.profile.CorridorHeader.new`, `Baseline.new` and `Region.new` to create an unbuilt corridor. Supply each baseline's alignment and profile handles and one to 63 named regions in station order. A region selects an assembly and can target a surface, an offset or an elevation by subassembly handle. Additional stations keep their labels when sorted. A surface pairs each link or feature code with a flag. Boundaries can follow the corridor extents or a supplied polygon. The writer closes open polygons.

For geometry locks, set `geometry_lock` and call `dwg.civil_surface.corridor_anchors(mut design, corridor)` once per participating alignment before `add_profiles`. Each endpoint receives a station anchor on the alignment. Keep the region order unchanged after this call. Then append `dwg.profile.corridor_body(corridor, assemblies, styles)` to the drawing's AEC records. Pass the same assemblies used to write the drawing and the styles from `roadway_styles`. The caller supplies the linked records and any surface style and material handles. The body writer checks local target and boundary references. It rejects built sections and feature caches.

### Writing built sections

For evaluated sections, use `dwg.profile.built_corridor_body` with the corridor, assemblies, subassemblies, roadway styles and world bounds. Supply each region's samples in increasing station order. Offsets and elevations in an applied section are relative to the section origin. The writer converts child points to offsets from their parent attachment. Every link and shape must index existing members. Feature points use world coordinates. An exact match at adjacent piece endpoints joins those pieces. Give each baseline one feature per point code it draws.

`dwg.aec.patch_corridor_build` applies a `model.aec.profile.CorridorBuild` to an existing R2018 corridor. Supply one section list per region in baseline order, one feature list per baseline, and world bounds. Each region needs at least one sample. The writer preserves the definition and existing code styles. Set `feature_style` for new codes. It checks the original record before changing a built or unbuilt corridor. Geometry locks with additional named stations are unsupported. The caller evaluates sections and world lines and keeps them consistent.

### Editing corridor regions

`dwg.aec.patch_corridor_stations` changes an interior station boundary in an R2018 drawing. Number regions from zero across the baselines. The outer endpoints of each baseline stay fixed. Adjacent regions sharing the old boundary follow the move. The edit only changes full-width station words. Values of zero and one use a shorter encoding and cannot be moved by this operation.

`dwg.aec.patch_corridor_targets` replaces all targets of a region. Pass an empty list to clear them. The target subassembly must belong to the region's assembly and target objects must exist in the drawing. Before changing targets the writer checks that it can reproduce the original record byte for byte apart from its checksum. Baseline, region and surface identifiers survive the rewrite. Both operations reject built or geometry-locked corridors.

### Extracted feature lines

Use `scan.site_feature(index)` for regular and automatic feature lines. `scan.edge_vertices(container, edge)` follows the edge to its site topology and returns the vertices with elevations and bulges. For an extracted corridor line, `scan.corridor_feature(index)` includes the originating corridor, link code, style and the opaque bits following the edge number. `line.vertices(scan)` follows the same topology.

`scan.feature_root(index)` gives the ordered child handles, identifiers and reference words of the feature-style root. `scan.corridor_site(index)` collects a corridor line with its container body and root entry. Use `dwg.aec.add_corridor_sites` with destination handles for the Civil root, parcel node and feature-style root. Remap the line, corridor, container and style handles before adding records to a different drawing. A new site may use `CorridorSite.from_graph` with a single edge, an outside face and a line carrying the original tail. The writer preserves that tail and does not generate it from geometry.

## Architecture

`dwg.architecture.standard` installs the Standard material and style objects for a list of classes in `dwg.writer_ac32.NamedObjects`. Call it once per drawing. Reserve seven consecutive source handles starting at the supplied handle. Each wall, door or window needs its own distinct source handle. `default_layer` returns the layer ID for the class, adding the standard layer if needed.

Pass a `model.aec.arch.WallRow`, `DoorRow` or `WindowRow` to the returned styles' `wall`, `door` or `window` method. Append each body to `NamedObjects.aec` and call `write_dwg_ac32_objects`. The writer registers native classes, attaches styles through the named object dictionary and includes a closed plan outline as a proxy graphic. `scan.placements` exposes the anchor, style and wall cleanup handles after remapping.

Walls use a horizontal centerline. Doors and windows stand alone and use the standard swing. Rotations are degrees. The door preview adds 100 drawing units to the width and 120 to the depth measured from the door width. Window previews use a depth of 50 drawing units. A wall-hosted opening needs additional anchor records and is rejected.

### Continuous walls

`scan.arch.continuous_walls()` joins centered walls in the world XY plane. A chain can grow at either end. When several ends match, the earliest remaining wall in drawing order wins. Endpoint distance must be at most 0.000001 drawing units. Width and height must match to a relative tolerance of 0.000001, with an absolute tolerance of 0.000001 for values below one.

`model.aec.arch.continuous_wall_outline(points, width)` returns a closed plan polygon with mitered joins. Parallel segments use the incoming normal. `store.set_continuous_wall(chain, points, width, height)` requires one point per joint plus both endpoints. It checks every segment and handle before updating the in-memory wall rows. Missing or repeated handles leave the store unchanged.

### Editing an R2018 drawing

Pass `dwg.aec.patch_architecture` the source bytes and a list of handle and `dwg.aec.Edit` pairs. The function prepares every replacement before returning new bytes. It rejects duplicate handles, unsupported records, invalid dimensions and incompatible preview geometry.

| Edit | Changes |
| --- | --- |
| `Wall(start, end, width, height)` | XY endpoints of a centered horizontal wall, local axes, length, width, height and closed five-point preview |
| `Translate(delta)` | Shift the wall in XY, including every preview ring. Keep the local axes and elevation. |
| `Bounds(low, high)` | Fit an axis-aligned wall to opposite corners in XY. Keep its direction and height. |
| `Rectangle(start, end, width)` | Use the supplied edge as the right side of a wall. Measure the width to the left of that edge. Keep the height. |
| `Opening(width, height)` | Door, window or opening dimensions and the corresponding local preview extents |
| `Member(length)` | Both stored lengths and all corners in a rectangular structural member's preview |

For an entity in R2007 or newer, `scan.graphics(index)` reads the stored preview at a `scan.records` index. Each `profiles` entry gives a start index and count in `points`. Text records are in `labels`. To move a wall from edited preview coordinates, pass all proposed points in the same order to `graphics.reshape(points)`. It returns a `Translate` edit only if all points move together in XY. Use `Wall` or `Rectangle` to change orientation.

`patch_continuous_wall` accepts a chain from `scan.arch.continuous_walls()`, the new XY vertices, width and height. It applies one wall edit per handle in the same pass. The existing elevation stays fixed. A compact numeric field can grow to a full double. The writer updates offsets and checksums while preserving the remaining object payload. These edits do not regenerate dependent objects or drawing-wide extents.

### Property sets

`scan.properties` holds native property definitions and sets. A definition names each property by a stable index. The set carries a host handle, a definition handle and the stored values. Integer, real, text, boolean and auto-increment properties use kind numbers 0 through 4 respectively. Auto-increment values are stored integers. The caller assigns the next number.

Build a `model.aec.properties.Store` with `Definition.new(handle, name, class)` entries in `definitions`. Use `add` and `remove` to update a definition and all its sets together. `attach` copies defaults to a new set. `update` validates all target sets and the value type before applying a change. `detach` removes a set. Object classes use their C++ names, for example `AecDbWall`.

Call `dwg.architecture.properties` once with the named objects, the store and a free source handle for the Standard format. R2018 writing supports AEC entities and styles in the same drawing. It creates the definition and format dictionaries and attaches sets through each host's extension dictionary. Automatic definitions can be read when they use scalar defaults. Authoring requires manual scalar properties. Formula, list and classified records remain available as raw spans.

### Native record access

`dwg.aec.Catalog.new()` compiles the class tables in `records/aec` once for reuse across drawings. The tables ship in the executable. `catalog.read(scan, index)` takes an index into `scan.records` and returns a record only if its schema consumes the main and text streams and leaves less than one byte of handle padding. The reader bounds the work of each record and stops at 64 nested objects. Unknown classes, unsupported variants and truncated records return `None`. Their source spans stay in the scan.

A record keeps fields in wire order. Field zero is the outer object. Each field's `after` gives the first index past it and its children. Use `record.body()` to find the class-specific object, then `real`, `integer`, `point`, `reference` or `text` with its index and the field name. `find` returns the first matching child index, `all` includes repeated fields and `items` visits an owned array. `set` requires a matching value type.

`catalog.patch(data, records)` rewrites a batch of R2018 records. It preserves common fields, serializes the edited class bodies, decodes them again and compares every field before replacing the records. This edits stored data only. Use the geometry edit operations to update proxy graphics alongside dimensions.

In the tables each row gives the class name, numeric tag or −1, base class and fields. `v` is a version. `B C S L D` stand for a bit, byte, short, long and double. `P Q T H K` stand for a point, pair, text, handle and color. A field may have a name before its type. Single-letter names are local variables. `&` embeds an object, `*` marks an optional object, brackets repeat a group and `?` selects a branch. Conditions can refer to the current class number `L` or last version `V`. A branch containing `!` has no known layout.

### Hosts and multi-view blocks

Pass the same drawing to `scan_dwg_aec` and `dwg.objects_reader.read_dwg_objects`. Call `scan.entities_anchored_to(objects, host)` to find the AEC entities attached to a host. It follows native anchor references and associative object and geometry dependencies through up to 24 owners. Each entity appears once in ascending handle order. The query leaves the drawing unchanged.

`scan.view_definition(index)` and `scan.view_reference(index)` decode multi-view blocks from the scan's record list. They keep all texts and the recorded parameter bits. Definitions pair each display representation with its view block. References keep their frame, definition handle and ordered view block handles. The supported reference form has at least two view blocks.

To rebuild a definition or reference, call its `encode` method and append the result to `NamedObjects.aec`. The reference also takes a layer ID. Supply the view block records in the drawing's block table, preserving their source handles. A nonzero display handle must resolve in the output drawing. The R2018 writer remaps block and definition handles, creates `AEC_MVBLOCK_DEFS` under the named object dictionary and copies the stored scale and cut parameters. New parameter runs and view-dependent preview generation are outside this operation.

`dwg.aec.add_profile_labels` writes vertical station, minor station, horizontal geometry, line, PVI, sag and crest groups. Pass the profile, profile view and collector handles in `ProfileLabels`. Supply the station range in drawing units. A minor group links to an existing major group on its profile. Geometry defaults to all thirteen point kinds. Use `Pvi` for individual nodes or `Vertices` for two endpoint IDs. Sag and crest groups start empty. The constructor accepts flat nodes without overrides and leaves label placement to the caller.

For a profile view with a pipe network band, write the gravity network and its members before calling `dwg.civil_surface.add_profile_views`. Set the band source to the network handle. The view draws each part once in network order, even if bands share a source. Reserve one handle per drawn part after the seven helper handles per profile. Read these handles in `Frame.network_parts`.

`dwg.aec.add_network_label` accepts pipe, spanning pipe, structure and both profile labels. Give it the real pipe or structure handle, a collector style, and the class tail in `run` with its exact bit length and zero padding. For profile labels give the view and view flag. The writer resolves the drawn part in that view. `LabelEntity.network_anchor()` returns the part item ID or structure position and the anchor ratio. Use `patch_label_group` for edits that preserve the layout.

For a TIN snapshot use `dwg.aec.add_surface_label` with `Slope` or `Spot(marker)`. Both compute elevation on a visible triangle. Read the stored location with `LabelEntity.surface_point()`. In R2018, `dwg.aec.move_surface_label` checks the two stored positions agree before replacing both and interpolating the new elevation. It rejects hidden triangles and points outside the mesh. It preserves the drawing's existing preview.

`dwg.aec.add_contour_labels` takes one to 255 path points, the native settings and labels, three style handles, and one self-reference flag per label. `LabelEntity.contour_path()` reads the path and minor label visibility. `dwg.aec.set_contour_label_style` fills an empty collector slot once.

`dwg.aec.add_offset_elevation_label` and `add_section_depth_label` place section view measurements at a drawing anchor. Supply section depth values as two offset and elevation pairs. Use `LabelEntity.section_levels()` to read the values and `set_section_levels` followed by `patch_label_group` to update them in R2018. The drawing anchor stays in place.

`dwg.aec.add_section_labels` supports offset, minor offset, grade break, segment and corridor point groups. Supply marks in stored order and optional per-mark flags. Minor groups need the existing major group handle for the same section and view. A populated corridor point group takes one subassembly handle per point. Read a mark with `LabelEntity.section_mark(index)`.

Use `dwg.aec.add_band_labels` with `BandLabels` for section data or vertical geometry bands. `section_offsets` builds the section edge, axis and offset marks. A vertical band takes the recorded nodes in order. Read the band number with `LabelEntity.band_number()` and its individual offsets and band keys with `LabelGroup.band_offsets()` and `band_numbers()`.

In R2018 use `drag_label` once on an unmodified section mark, a vertical group with paired references, or a pipe network band with two slots per mark. It inserts the saved position and the two null pointers beside that mark. `set_label_text` updates network labels, section data bands, grade breaks and eligible vertical groups. Network and vertical edits resolve the text component from the stored collector. `GroupLabel.override_text()` returns the content without the terminating zero. `set_label_collector` changes the collector on bands, vertical groups, offset elevation labels, grade breaks and corridor point groups.

### Parcel line labels and segment tables

`dwg.aec.add_parcel_label` attaches a label to a lot line. Use state `0x64` for the segment form or `0x20` for the area form. `SegmentPlace` separates the zero-based segment number from the fraction along it and the drawing-space anchor. The fraction must be in [0, 1). `segment_label` reads the original nine references and `parcel_label_place` reads the attached position. `set_label_text` resolves the last collector's text style and stores one extra reference. Use `label_entity` for the full references and overrides after editing.

`dwg.civil_network.segment_table` builds one side of a paired parcel table. Supply the table style on one side and zero on the other, and point each side to its sibling. The two native layouts have fixed contents. `segment_table` on a scan also reads member references on existing tables. `segment_table_anchors` needs both raw coordinate pairs at the recorded offsets and may return no position.

### Feature line labels

`general_segment` recognizes distance, figure, note and inserted layouts. `add_general_label` takes the carried fields from an existing label, a `SegmentLabel` with state `0x20` and a position expressed as a station or a segment index plus fraction. It reads the target geometry from the drawing under construction. Distance labels need a feature line. Figure labels follow a feature line, survey figure or extracted corridor line. Notes keep their recorded point and need a survey figure. Inserted layouts are read only.

`move_general_label` moves a corridor feature line label along its stored traverse. It updates the ratio and drawing coordinates together after checking that the original record encodes exactly. Distances include circular arc lengths. `set_segment_overrides` replaces the blocks on a single parcel or general label. `set_label_collector` updates the line style in the original nine-reference form.

### Individual alignment labels

`dwg.aec.add_alignment_label` creates station offsets, spiral labels and ordinary or indexed points of intersection. A fixed station label takes an XY point. A relative one takes the station and signed offset. Both need a marker. The drawing anchor is explicit for each label. For a spiral, supply the element ID, fractional position and stored anchor code. The writer checks the element kind against the alignment.

`drag_label` stores the offset on the station label's existing override block. On an unmodified element label it adds a pair of null references. `set_label_collector` supports station, tangent, curve, spiral and ordinary intersection labels in their original reference layouts.

### Catchments and drainage labels

`dwg.aec.add_catchment` creates a named catchment in a new group. Reuse the collection handle to register more groups. The first catchment uses the drawing's style tree or installs the standard marker and intersection styles if the tree is missing. The native create form carries references for group, surface and style. The reader checks the referenced group class to distinguish this form from records with a leading extra reference. `rename_catchment` rewrites the name while preserving the other text, data and references.

Supply a collector and a drawing point to `add_catchment_label`. Choose `Area` or `Flow`. `edit_catchment_label` accepts one flip on either form. On an unmodified area label it can also store a drag to an absolute location or text with a single collector text component. The drag is stored relative to the recorded point.

### Mass haul

`dwg.aec.add_mass_haul` links a line to a sample group and an existing mass haul line style. Supply a style body with its owner in the drawing. The writer does not generate a style. Curve points are station and volume in increasing station order. `set_haul_balance` inserts or replaces one adjustment strictly between two stations in an unstamped R2018 record. It checks that the original record encodes exactly before writing the new balance, display curve, indices and volume limits.

`MassHaul.display` keeps the original sampled volumes intact and returns the display curve, including the vertical step at the balance station. `haul_crossing` with no datum uses the native zero crossing correction of 2⁻⁴⁰. Pass a datum explicitly for an ordinary level crossing.

### Plan production

Use `plan_link` for the sheet or frame name, the owning group and neighboring handles. `plan_geometry` checks the stored land schema and the preview's point chains. View frames may be rotated. Match lines must close. A section sheet can carry one closed rectangle or an inner and outer rectangle. `contains` tests sheet membership in drawing coordinates and includes its edges.

For an existing frame or match line label group, `LabelEntity.plan_members` returns the member handles in label order, skipping saved drag references. `replace_plan_labels` rewrites the group in place from one unmodified label per member while keeping the group, style and text. `drag_label` stores an offset and inserts the two required references after the chosen member. Creating a new plan production run is outside this API.

Call `dwg.aec.design_styles(mut objects)` for the standard alignment, surface and profile style handles. Repeated calls reuse the collections. The profile style and its collection own separate extension records. The drawing writer resolves the component references to layer 0, ByBlock, Continuous and Standard at export. The default records have empty names and zero timestamps. Read or change their fields and component lists with `DwgScan.display_style` and `patch_display_style`.

Use `scan.styles(family)` for ordered collection entries and `scan.style_named(family, name)` for ASCII case-insensitive lookup. The supported families are alignment, profile, surface, assembly, corridor, point and marker. The default design styles use the empty name. For new TINs or grids, set `History.style` before writing. For existing alignments, profiles and surfaces, use `scan.assigned_style(index)` and `dwg.aec.assign_style(bytes, entity, style)`. Assignment requires an existing style reference and a valid target of the same family.

On a surface display style, `set_contour_intervals(minor, major)` requires a whole number of minor intervals per major interval. `set_elevations_in_3d(true)` switches the elevation display to faces and hides model triangles. Set it to false to restore solids and model triangles. Use `mark_modified(user, unix_seconds)` to set the author and time explicitly, then save with `patch_display_style`. Use `set_watershed_label_style` with a named label style handle, or pass zero to clear the link.

For Architecture, `dwg.architecture.entity_class(dxf)` returns the entity kind and registered class name for the 37 supported names. The lookup trims ASCII whitespace and ignores ASCII case. Use `scan.architecture_numbers(index)` to read dimensions with their roles and bit positions relative to the start of the object payload. Wall origin coordinates, opening dimensions, stair dimensions and member dimensions use their respective native layouts. `scan.opening_geometry(index)` returns the local axes and depth for doors, windows and openings. When the projected depth is zero or spans at least the width, the estimate is ten percent of the width with a minimum of one drawing unit.

### Gravity networks

`dwg.aec.install_gravity_catalog(mut objects)` adds the standard pipe and structure styles and a parts list with 33 family records. It reuses a list it installed earlier. The size filters point to the drawing's ByLayer material when present. On read, pass the list handle from `scan.network.systems` to `scan.part_families(list)` for the family name, identifier, filter, style, rules and material.

Use `dwg.civil_network.network_part_families()` and `network_pipe_sizes(family)` to enumerate 258 named sizes across 11 pipe families. Create a gravity `System` with the catalog's list handle. Call `add_pipe_of_size(mut objects, mut system, catalog, pipe)` for each `SizedPipe`, then append `write_system(system)` once. Each pipe needs a distinct handle, identifier, name and two finite, distinct endpoints. Definitions with matching keys share a single dictionary entry. Structure sizing and pressure catalogs use different layouts.

Use `dwg.civil_network.add_structure(mut doc, mut objects, mut system, catalog, part)` with a `Structure` for any of the 22 gravity structure families. Rotation is in radians about Z. A new definition registers its anonymous body blocks in the document's block table. A null structure uses one sphere for both references. Other families use two blocks with matching cylinders or boxes. Write the same document and objects together with `write_dwg_ac32_objects` so the solids stay in their blocks. Repeated placements of a family share its definition.

For each of the 21 sized structure families, `network_structure_size_fields(family)` lists the catalog codes and their allowed values or inclusive ranges in inches. Pass code and value pairs to `add_structure_of_size(mut doc, mut objects, mut system, catalog, part, fields)`. Unspecified fields retain their defaults. For example, `[("SID", 72.0), ("SRS", 215.25)]` sets the inside diameter and rim to sump height of a Cylindrical Junction Structure NF. The writer derives dimensions and clearances, names the size and scales its solids. Repeated sizes reuse the definition and both blocks. Invalid codes, out-of-range values and incompatible dimensions return false before placement.

Call `dwg.civil_network.connect_pipe(mut objects, pipe, start, end)` after adding a gravity pipe and its structures. Each end takes an optional structure handle. Both structures must be in the pipe's network. An open end contributes no connector. A second connection attempt, two open ends or the same structure at both ends returns false without changing the drawing.

On readback, `scan.network.connected_part(handle, index)` follows reciprocal connector pairs. The index counts connected ends in start-to-end order for pipes and follows connection order for structures. Use `scan.network_part_name(handle)` and `dwg.aec.set_network_part_name(data, handle, name)` to inspect and replace names. Renaming requires R2018. It locates the name after the part's typed fields and preserves other text, coordinates and references.

For R2018, `dwg.aec.set_pipe_values` takes optional start and end coordinates. It rejects a move of a connected pipe. Use `set_pipe_slope` with `.Rise(ratio)` or `.Fall(ratio)` to adjust only the end elevation over the horizontal distance. Vertical pipes have no plan slope.

`set_structure_values` takes an optional insertion point and optional rotation in radians. Moving a junction translates the attached pipe ends in plan and preserves their elevations. The edit also moves the four plan arcs of a null structure. For a pipe with two connectors their order determines which end to move. For a single connector the nearest end in plan moves. An equal distance fails the edit. The writer checks all affected records before replacing them together.

### Pressure networks

Call `dwg.aec.install_pressure_catalog(mut objects)` to install the default pressure parts list and styles. The catalog can share a drawing with the gravity catalog. Use the returned list when creating a pressure `System`.

`dwg.civil_network.pressure_part_descriptions()` returns the 12 pipe sizes followed by 182 elbows, tees, crosses and gate valves. Pass a `PressureRun` to `add_pressure_pipe(mut objects, mut system, catalog, move pipe)`. It uses the nominal diameter in inches, supplies the catalog links and accepts a bulge for an arc. Use `add_pressure_part(mut doc, mut objects, mut system, catalog, part)` with a `PressurePart` selected by description. Each size shares a definition, a solid block built from the catalog extents and a plan symbol made of arcs or lines. The solid is a bounding box.

Use `connect_pressure_parts(mut objects, first, first_port, second, second_port)` before writing the system. Ports use zero-based indices. Both ports must be free, in the same network and within one millionth of a drawing unit in 3D. Both connections are recorded together. When reading, use the port's `connected_handle` and `connected_port` to find its peer.

Before writing a pressure system, call `split_pressure_pipe(mut objects, mut system, pipe, at, first, second)` with two unused handles. The split projects the XY location onto the line or arc, interpolates elevation along it and updates each outside connection to its new pipe. The two new ports at the split stay open. The operation rejects an endpoint or a projection outside the span. Use `model.civil_network.split_point` to inspect the midpoint and the two new bulges first.

`remove_pressure_part(mut objects, mut system, handle)` removes a pipe, fitting or valve from the system and clears its peers' references. Both operations check reciprocal connections before changing any records. Catalog definitions and named blocks remain available for reuse.

### Classified point properties

Create a `model.cogo.Schema` with separate handles for the property root, classification root and unclassified group. Call `classify` for each named group, then `define` with a stable 16-byte identifier and a property. Its initial value selects integer, double, boolean, text or a zero-based choice. Numeric ranges admit inclusive and exclusive endpoints. Assign the classification root to `db.class_node` and call `db.set_property` with a point number, a schema property and an optional value. Passing `.None` clears that point's value.

Call `dwg.cogo.add_points` before `dwg.aec.install_point_schema` on the same named objects. Reopen a definition with `scan.point_property(index)` and the points with `scan.civil.database`. On an existing R2018 drawing, `dwg.cogo.patch_database` updates both the value columns and the definitions' database links when the first value is added or the last is cleared.

### Pipe section labels

`dwg.aec.add_pipe_section_label` takes a staged section network, section view, gravity pipe and collector style. Supply the native `AECC_SECTION_PIPE_NETWORK` record separately. A plan network cannot replace that section record. Use `remove_pipe_section_label` to discard a staged label.

On a saved R2018 drawing, `set_pipe_section_label` sets the collector and text style, text, position, vector and scalar together. It checks that the original label body can be re-encoded exactly and accepts the original eleven references. A second text override is unsupported.

### Stormwater controls

`dwg.aec.stormwater_body` creates a pond, underground storage or channel with its native 3D preview. Supply at least three finite points. An open outline gains one closing point. Push the returned body into `objects.aec` and read the result through `scan.network.controls`. Each control includes the origin, description, outlines and resolved style.

Use `install_pond_style` with handles for the root, collection and leaf. It joins an existing Civil styles node when present. Pass the leaf handle to the pond constructor. On a saved R2018 file, `set_pond_style` accepts a resolved pond style or zero to clear it. The edit preserves the original preview and body. New style records leave author metadata empty.

### Drainage components and schemas

Attach a `dwg.aec.Drainage` item to a staged pond, storage or channel with `add_control_component`. Supply a distinct handle for each item. The first item creates a hard-owned extension dictionary. Each control can hold one identity, basic analysis, depth-area-volume table, outlet, connection, connector, stage storage table, mesh and volume geometry record. Basic analysis is available for ponds and storage. For a connected drain add `.Connector` first, then `.Connection` with the connector handle. The mesh, stage storage and volume records use fixed native templates. They do not compute hydraulic values from an outline.

`install_schema_root` reserves four consecutive handles for schema layouts. `install_component_versions` takes one handle and a control kind per call. Read the drawing tables from `scan.network.schemas` and `scan.network.component_versions`, and each control's extension dictionary from its `context`.

On saved R2018 files `set_connection_connector` accepts the control's own connector or zero. For staged records `remove_pond(mut objects.aec, handle)` removes the pond and its component family only when no remaining AEC record refers to them.

### Terrain overlays

Call `dwg.civil_surface.add_overlay` with an `Overlay` and distinct handles of staged TIN or embedded grid surfaces. Give the output its own handle, name and nonzero 16-byte definition ID. The drawing insertion unit defaults to metres. Minimum, maximum and last-source merges write a snapshot. Difference takes exactly two inputs, base followed by comparison, and stores a native TIN volume definition with cut and fill factors.

Use `provide { model.tin.SurfaceOverlay.Aligned }` when the visible faces share XY coordinates and connectivity. Vertex numbers, triangle order and cyclic corner order can differ. Minimum and maximum split crossing faces on the zero-difference line and share new vertices across adjacent edges. The aligned layer rejects a subsequent source if a preceding split changed its topology. For other triangulations supply a `model.tin.SurfaceOverlay` layer. It receives compact visible meshes and the drawing scale in metres per unit. Invalid results leave staged objects unchanged.

### Composite terrain

`dwg.aec.add_composite` records each source handle and its own nonzero 16-byte operation ID in paste order. It accepts distinct staged TINs and embedded grids. Supply a `model.tin.SurfaceOverlay` layer for overlapping members. The last visible source wins.

On a scan, `paste_members` expands nested composites in source order. `paste_order` lists surfaces that rebuild automatically after a change, sorted by handle within each dependency level. Both reject cycles. Use `set_stored_triangles` to replace one R2018 TIN's stored geometry while retaining its original history, text and pointers. This operation rejects snapshots. Pass the resulting file and changed handle to `rebuild_pastes`. It updates the affected pure paste composites in one batch and fails if a dependent surface also needs a different build operation.

### Grid volumes

Supply `model.tin.GridSampler.Columns` to `dwg.civil_surface.add_grid_volume`. Set `Overlay.keep` to `.Difference` and pass the base and comparison handles in that order. Supply positive X and Y spacings in drawing units, a rotation in radians about the drawing origin and a node budget. The budget bounds the rectangular overlap in grid coordinates before sampling.

The sampler accepts independent triangulations. It visits the vertical spans of visible triangles in grid coordinates and stores comparison elevation minus base elevation at nodes covered by both sources. Missing elevations stay empty, including gaps inside a column. Cut and fill factors belong to the saved definition and leave the measured elevations unchanged.

### Profile bands

Call `dwg.aec.band_styles(mut objects)` before `dwg.civil_surface.add_profile_views` to install six band collections and their label styles. A band with a zero style then uses its kind’s default. Choose an explicit staged handle with `styles.style(kind)` or inspect a saved drawing with `scan.styles(.Band(kind))`. When only the first profile is specified, both profile slots read that chain.

Use `dwg.aec.edit_profile_view(bytes, handle, edits, name)` for an R2018 view. Supply one `BandEdit` per row in the desired order. Its `row` is the original zero-based index in `frame.bands`. Supply an empty list to rename the view alone. A replacement style must match the existing band class. The profiles must belong to the view’s alignment. Changes to the gap and major or minor intervals keep the row’s flags, identifier, label links and private fields. The edit leaves existing label geometry in place.

With band styles installed, `add_profile_views` uses a handle for each visible band’s label group after the profile helper and network part records for that view. Reserve those consecutive handles from the same `first` range. A band with `show_labels = false` consumes no label handle. Read each group with `scan.label_entity(index)`. Its third reference identifies the view, and `band_number()` gives the one-based position at creation.

Data bands show 25-unit ticks and 100-unit major intervals, replacing coincident ticks with geometry points on line and arc alignments. The view can span up to one million intervals. Horizontal geometry supports alternating tangents and curves, including spiral–curve–spiral transitions. Vertical geometry labels follow profile entity IDs. Sectional data reads the supplied sample group in station order. Pipe bands project gravity parts onto the alignment. Superelevation uses automatic critical stations and all eight lane and shoulder slopes. Manual station sets leave the superelevation group empty.

Use `model.aec.civil.station_of_point(segments, start, point)` for the nearest station. It projects onto finite lines and circular arcs and scales chord distances on sampled spirals to the stored length. The earliest segment wins equal distances.

## Subassembly packages

Call `model.pkt.read_parts(bytes, limit)` with the total number of uncompressed bytes you are willing to read. Each part is also capped at 64 MiB. Stored and deflated entries keep their archive order. The reader checks CRCs and rejects duplicate names. It never loads executable content.

Use `model.pkt.metadata(parts)` for catalog and tool IDs, help and preview settings, workflow references, enumerations, variables and slope settings. The metadata reader leaves the workflow and compiled libraries untouched. `set_description(mut parts, text)` updates the matching tooltip while preserving a customized one. `write_parts(parts)` repacks the result with DEFLATE. Use `same_parts` for comparison when XML formatting or archive timestamps may differ.

## Gravity part catalogs

Pass APC bytes and the manifest path to `model.civil_catalog.parse_manifest` to inspect chapters, family IDs, images, search attributes and units. Supply the parsed manifests to `table_for(catalogs, catalog_id, part_id)` to resolve a drawing's catalog and part IDs. Table references accept either slash and reject absolute paths, empty segments, parent traversal and drive letters. The caller supplies file contents and controls filesystem access.

Use `parse_family(bytes)` on the referenced LandPart XML. Keyed tables join every cell by row ID. Find the row with `row_by_id` and inspect a choices column's `values` separately. Tables without keys enumerate the product of the choice lists in document order with the last choice changing fastest. `row_by_picks` converts a choice per list to a zero-based index without expanding the product.

Use `value(row, name)`, `context_value(row, context)` and `size_name(row)` to resolve only the requested columns. Calculations support numeric arithmetic, quoted text with variable substitution, `Sqr` and `FormatNumber`. A missing cell invalidates the table. An ambiguous keyed choice, invalid expression or cyclic calculation returns no value. Evaluation bounds nesting at 64 levels and limits combined expression and text expansion to one MiB.

## Subassembly workflows

Use `model.pkt.workflow(parts)` to read the XAML flowchart of a package or `parse_workflow(bytes)` to read a standalone workflow. The workflow exposes parameters and defaults, variables, view settings and the node list in reference order. All graph indices are zero-based. Start at `start`. A step uses `next`, a decision uses `next` for true and `otherwise` for false, and a switch uses `cases` and `otherwise` for the default. A missing edge ends that path. Cycles and shared branches are valid.

A step holds its activities in execution order. Nested sequences precede their children. A child's `parent` points to the sequence index in the same step. Geometry actions expose codes, positioning and link references. A variable or output assignment stores its target argument first and value second.

`write_workflow` checks that every node is reachable and that the emitted XAML reads back to the same graph. `replace_workflow(mut parts, workflow)` updates an editor package while preserving its other parts. It rejects compiled packages and changes to parameter or variable declarations because those can require changes to the tool catalog and enumeration metadata.

## Preview a subassembly layout

Call `model.pkt.layout(w, meta.groups.view_of(), .Left, [("Width", model.pkt.Input.Number(4.0))])` with a workflow and its package metadata. Supply optional numeric, text and enumeration overrides by parameter name. Defaults apply to omitted inputs. Side selection reflects the offsets. Slope displacements use the absolute horizontal run.

The result has named points with offset and elevation, links between point indices, shapes referencing link indices and codes in point, link and shape order. Auxiliary geometry can position later points without appearing in the output. The preview evaluates local assignments and follows decisions and switches. Output assignments have no effect on geometry.

The evaluator recognizes bracketed arithmetic, comparisons, Boolean expressions, text concatenation, `IF`, selected `Math` functions, point properties and preview targets. It never runs a script or loads a library. Unsupported expressions, unknown or mistyped inputs, unresolved geometry, nonfinite coordinates and resource limits return no layout. The limits include 100,000 flowchart steps, 128 expression nesting levels and a cumulative budget for expression text and generated geometry.

## Author a subassembly package

Start with `model.pkt.new_package("Lane", model.pkt.part_name("Lane"))`. A seed gives a stable 32-digit part identifier. Reuse an existing identifier to retain the tool identity. New packages identify Vellum as the creator and include the workflow namespaces, built-in variables and preview settings.

Add inputs to `pkg.flow.parameters` with `parameter_side`, `parameter_double`, `parameter_grade` or `parameter_slope`. Build geometry with `point_delta`, `point_slope`, `join_points` and `shape`. Give the first point an empty start name. Call `connect` on a later point to create the link from its start point. Pass the actions in order to `pkg.flow.chain` to replace the flowchart with a linear sequence.

Call `pkg.parts()` and then `write_parts` to serialize the archive. Tool inputs and enumeration choices come from the workflow and its metadata. If you set an image or help filename, include the corresponding bytes in `pkg.assets`.

For an existing package, pass the result of `read_parts` to `read_package` to check the workflow against the catalog, content types, empty code data and named assets. Use this path to change declarations and regenerate the matching tool inputs. An installed package can retain a compiled library as opaque data. Its workflow must stay unchanged.

## New label styles

Call `dwg.aec.label_kinds()` to list the 60 supported label kinds. Use `dwg.aec.add_label_style(mut objects, "GeneralLine", "Boundary", false)` for a new metric style or pass `true` for unitless settings. The return value is a staged handle for the collector. The writer installs the shared label defaults, including the Basic intersection label, creates missing collections and allocates the kind's owned components. The style name must be nonblank and unique within the collection ignoring ASCII case.

After reopening the drawing, `scan.label_styles("GeneralLine")` returns named members and their drawing handles. Use `scan.label_style(index)` to inspect each collector and its component records. Apply supported field edits with `dwg.aec.patch_label_style`.

## Duplicate styles

Use `dwg.aec.duplicate_style(mut objects, style, "Proposed")` to name a copy in the same collection. Pass the staged handle of an alignment, surface, profile, profile view, section view, assembly, corridor, code set or label style. The name must be unique in that collection ignoring ASCII case.

The new style owns independent copies of profile extensions and label components. An assembly receives its own marker styles. Shared table links keep their original targets. A missing dependency, unsupported style or name collision returns `None` and leaves the staged drawing unchanged.

## Move styles between staged drawings

Use `dwg.aec.copy_style_from(mut target, source, style)` for a named design or roadway style. Install the corresponding collection with `design_styles` or `roadway_styles` in both drawings first. The new handle belongs to the target. Standard table references resolve in that drawing. The import copies owned profile extensions, reuses matching roadway dependencies and adds missing assembly markers. Use `scan.styles(.CodeSet)` to list code sets after reopening.

The import returns `None` without changing the target for duplicate names, missing collections, unresolved references, unnamed defaults, label styles and band sets. Custom layer and block definitions must already be available through supported table links.

Use `dwg.aec.rename_style(mut objects, style, name)` to change a staged name in both the collection and record. Use `dwg.aec.remove_label_style(mut objects, style)` to remove a user-created label collector and its components. The operation checks for links from other Civil records and leaves any style still in use intact.
