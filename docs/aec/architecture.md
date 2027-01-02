# Architecture

`civil.record.scan` reads placement frames, simple straight walls, doors and windows. Slabs, roofs, spaces and curtain walls come from cached drawing geometry: a single closed outline is a footprint, zero thickness or height means unknown, and an inferred curtain wall height is flagged. Schedules keep positioned labels; stairs and structural members need matching measurements. Outlines with holes, schedule cells and much of native editing remain incomplete.

`civil.record.object_class(dxf)` gives kind and class name for 37 names, ignoring ASCII case and whitespace. `scan.numbers(index)` returns dimensions with roles and bit positions, and `scan.geometry(index)` local axes and depth of doors, windows and openings (when the projected depth is zero or spans the width, ten percent of the width, at least one unit).

## Creating

`arch.style.standard` installs Standard materials and styles once per drawing from seven consecutive source handles; `default_layer` adds missing layers. Pass `model.arch.WallRow`, `DoorRow` or `WindowRow` to the styles' `wall`, `door` or `window`, append to `NamedObjects.aec` and call `objects`. Each part needs its own handle; `scan.placements` shows them after remapping. Walls have horizontal centerlines; doors and windows stand alone (wall-hosted openings are refused), rotate in degrees and preview with plan outlines (door width plus 100 and depth width plus 120; window depth 50).

## Continuous walls

`scan.arch.continuous_walls()` joins centered world XY walls in drawing order (ends within 1e-6 units, width and height within relative 1e-6). `model.arch.wall_outline(points, width)` gives a mitered plan polygon, and `store.set_continuous_wall(chain, points, width, height)` needs one point per joint plus both ends, checking everything first. See the [benchmark](../../bench/walls/README.md).

## Editing an R2018 drawing

`arch.record.patch` takes handle and `civil.record.ArchEdit` pairs and rejects duplicates, unsupported records, bad dimensions and incompatible previews before writing anything.

| Edit | Changes |
| --- | --- |
| `Wall(start, end, width, height)` | XY endpoints, axes, sizes and preview of a centered horizontal wall |
| `Translate(delta)` | shift in XY with every preview ring, keeping axes and elevation |
| `Bounds(low, high)` | fit an axis-aligned wall to two XY corners, keeping direction and height |
| `Rectangle(start, end, width)` | the edge is the right side, width to its left, height kept |
| `Opening(width, height)` | door, window or opening size and preview |
| `Member(length)` | both stored lengths and preview corners of a rectangular member |

`scan.graphics(index)` (R2007 or newer) reads preview `profiles`, `points` and `labels`; `graphics.reshape(points)` returns a `Translate` only if all points move together. `patch_continuous` edits a whole chain at its elevation. Dependent objects and drawing extents are not regenerated.

## Property sets

`scan.properties` holds definitions and sets; kinds 0 to 4 are integer, real, text, boolean and auto-increment (you assign the number). On `model.property.Store`, add `Definition.new(handle, name, class)` (class like `AecDbWall`), and use `add`, `remove`, `attach`, `update` (validates all targets first) and `detach`. `arch.property.put` writes them with a free handle for R2018, on manual scalar properties; automatic ones are read with scalar defaults, and formula, list and classified records stay raw.

## Native records

`civil.record.Catalog.new()` compiles the tables of `pkg/aec` (shipped in the executable). `catalog.read(scan, index)` returns a record only if the schema consumes its streams, with work bounded and at most 64 nested objects; unknown or truncated ones give `None`. Fields are in wire order, `after` marking each subtree; use `record.body()`, then `real`, `integer`, `point`, `reference`, `text`, `find`, `all`, `items` and `set` (matching type). `catalog.patch(data, records)` rewrites R2018 records, decodes and compares every field, and changes stored data only, not proxy graphics.

In the tables each row gives class name, tag or −1, base and fields: `v` version, `B C S L D` bit, byte, short, long, double, `P Q T H K` point, pair, text, handle, color. Fields may be named; single letters are locals; `&` embeds, `*` is optional, brackets repeat, `?` branches (conditions may use class number `L` or last version `V`), and a branch with `!` has no known layout.

The tables describe Architecture classes only. New Civil styles are written from named fields instead: `aec.design.Seed` lists key and value, `civil.record.seed_fields` writes them, and `style_component` writes each display component. Pond styles, alignment, surface and profile styles use this. Most other Civil defaults are still recorded bit runs. A value whose meaning is not known is named `UNKNOWN_`. A style moved from a bit run to fields keeps a test on its bit count and checksum.
