# Civil 3D labels and tables

See [Civil 3D](civil.md) for the objects they describe. Unless said otherwise the calls are in `civil.record` and write to staged objects or R2018 drawings.

## Reading and patching labels

`scan.label_group(index)` returns header, labels, settings, remaining data and closing flag; `nodes` list root then subtrees with `children` counts, overrides keep blocks, property sets, IDs and wire types (references read as `.Reference(0u64)`), and unsupported layouts give `.None`. `label.station()`, `label.dragged_offset()` and `group.range()` read placement. `group.encode()` yields the body (`bit_position()` gives its length); decode it with `civil.label.read_group` bounded to that length, passing `true` for surface contour groups. `civil.label.patch_group(data, handle, group)` checks the original encoding bit for bit and keeps header, IDs, property types, nesting, label count, remaining data, text streams and preview.

`scan.label_entity(index)` returns group, class, strings and ordered references (pointer code and handle). To transfer, replace handles with draft ones, `entity.body(handle, layer)` and append to `NamedObjects.aec`; classes come from `records/aec/label_classes.blood` and no preview is carried. `install_styles` installs collectors, markers and intersection styles and returns default sample line, point, intersection and marker handles. Choose drawing anchors explicitly where asked; `entity.anchor()` and `entity.set_anchor(point)` read and change them.

## Creating labels

| Call | Labels |
| --- | --- |
| `add_sample` | group lines, each once |
| `add_elevation` | profile view, marker, station, elevation, anchor |
| `add_depth` | four values in key order `02018011`, `02018010`, `02018012`, `0201800F`, and anchor |
| `add_stations` | alignment `StationRange`, major and smaller minor interval, interior stations; add major first; `station_increment()` reads |
| `add_geometry` | `GeometryPoint` records with kind words; `geometry_kinds()` reads |
| `add_element` | element ID, ratio 0 to 1, anchor; line or curve class chosen |
| `add_profile` | from `Profile`: station, minor station, horizontal geometry (13 kinds, `Pvi`, `Vertices`), line, PVI, sag and crest groups (sag and crest start empty) |
| `add_network` | pipe, spanning pipe, structure and both profile labels, with collector, `run` tail (exact length, zero padding), view and flag; `network_anchor()` reads |
| `add_surface` | `Slope` or `Spot(marker)` on a TIN snapshot; `surface_point()` reads, `move_surface` moves within visible triangles |
| `add_contour` | 1 to 255 path points, settings, three styles, self-reference flags; `contour_path()` reads, `set_contour` fills an empty slot once |
| `add_offset`, `add_depth` | section view measurements at an anchor; `levels()`, `set_levels` then `patch_group` |
| `add_section` | offset, minor offset, grade break, segment and corridor point groups (minor needs its major; corridor points one subassembly each); `section_mark(index)` |
| `write_band` | section data and vertical geometry bands (`Band`, `set_offsets`); `band_number()`, `band_offsets()`, `band_numbers()` |
| `add_intersection` | intersection, installing Civil label collections and Basic style once, timestamps zero; `scan.intersection_label` resolves |

`civil.label.Alignment` (free handle, alignment, collector, layer, optional GUID) is the target of the three alignment writers; `element()`, `geometry_point()`, `offset_anchor()` and `group.profile_entities()` read placements.

`civil.label.add_alignment` creates station offset (fixed XY or station and offset, with marker), spiral (element ID, fraction, anchor code) and plain or indexed point of intersection labels. `add_parcel` labels a lot line (state `0x64` segment, `0x20` area; `SegmentPlace` with a fraction in [0, 1)); `segment_label` and `label_place` read it. `add_general` adds distance, figure or note labels from an existing label's fields and a `Segment` (state `0x20`, station or segment and fraction); distances need a feature line, figures follow feature, survey or corridor lines, notes need a survey figure, inserted layouts are read only (`general_segment` recognizes them). `add` creates a named catchment (installing styles if missing; reuse the collection handle), `rename` renames it, and `add_catchment` places `Area` or `Flow`.

## Editing labels

In R2018, `drag` works once on an unmodified section mark, vertical group with paired references, two-slot pipe network band, sample line, station or element label, or plan frame or match line member. `set_text` updates network labels, section data bands, grade breaks, eligible vertical groups and parcel labels (resolving the collector's text style); `Member.override_text()` reads it. `set_collector` changes the collector of bands, vertical groups, offset elevation labels, grade breaks, corridor point groups, sample line, station elevation, station, tangent, curve, spiral and ordinary intersection labels, and line styles in the original nine-reference form. `set_depth` sets the styles, text and position of an unedited profile view depth label. `move_parcel` moves an unmoved parcel area label of the five-reference form. `move_general` moves a corridor feature line label along its traverse; `set_overrides` replaces the blocks of one parcel or general label. `edit_catchment` flips once and, on an unmodified area label, drags or sets single-component text. `Entity.plan_members` and `replace_plan` rewrite frame and match line groups from unmodified members; `add_plan` stages a group for existing members, and `Entity.station_ranges` reads a pipe network band's ranges.

## Label styles

`model.label.parse_format` or `style.contents()` split templates into text, breaks and fields with property IDs and options (bad syntax stays literal). `model.label.format_value(options, value)` formats: precision codes 2385 to 2393 are 0 to 8 places (default 2), 2467 percent, station 2474 (thousands; with 2674 hundreds, 2705 whole), so 99.999 with 2474 and 2674 is `1+00.00`.

`scan.label_style(index)` reads collectors and components (`components` in display order, `references` starting with itself). `style.get` and `style.overridden` read; `style.set("height", .Number(4.25))` returns false if unknown and turns on the override; `style.inherit` clears it, keeping the value. Flags are `.Byte`; anchors are encoded values. Field names are in `records/aec/label_fields.blood` (blank names reserved). `civil.label.patch_style` returns a new R2018 drawing; references, membership, names and IDs are read only.

`civil.label.kinds()` lists 60 kinds and `write_style(mut objects, "GeneralLine", "Boundary", false)` (`true` for unitless) creates a collector with defaults and components under a unique name; `scan.label_styles(kind)` lists them. Default definitions are in `records/aec/labels.blood` (target −1 is null; −2, −3 and −4 are layer 0, ByBlock and Standard).

## Parcel segment tables

`civil.label.segment_table` builds one side of a paired table (style on one side, zero on the other, each pointing to its sibling) with fixed contents; a scan's `segment_table` reads member references and `table_anchors` may give no position.
