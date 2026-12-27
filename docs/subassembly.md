# Subassembly packages and part catalogs

Scripts and compiled libraries are never run or loaded.

## Packages

`model.pkt.read_parts(bytes, limit)` bounds total uncompressed bytes (64 MiB per part), takes stored and deflated entries in order, checks CRCs and rejects duplicate names. `model.pkt.metadata(parts)` gives IDs, help, preview, workflow references, enumerations, variables and slope settings; `set_description(mut parts, text)` keeps a customized tooltip; `write_parts` repacks with DEFLATE, so compare with `same_parts`.

## Workflows

`model.pkt.workflow(parts)` or `parse_workflow(bytes)` gives parameters, defaults, variables, view settings and nodes with zero-based indices: from `start`, steps follow `next`, decisions `next` or `otherwise`, switches `cases` or `otherwise`; missing edges end a path and cycles are valid. Activities are in order with nested sequences first (`parent` points to the sequence). Assignments store target then value. `write_workflow` checks reachability and read-back; `replace_workflow(mut parts, workflow)` updates an editor package, refusing compiled ones and changed declarations.

## Preview a layout

`model.pkt.layout(w, meta.groups.view_of(), .Left, [("Width", model.pkt.Input.Number(4.0))])` takes numeric, text and enumeration overrides (defaults otherwise); side reflects offsets and slopes use absolute run. It returns named offset and elevation points, links, shapes and codes. It evaluates arithmetic, comparisons, Booleans, concatenation, `IF`, some `Math` functions, point properties and preview targets, follows decisions and switches and ignores output assignments. Unsupported expressions, bad inputs, unresolved or nonfinite geometry and limits (100,000 steps, 128 nesting levels, a text and geometry budget) give no layout.

## Authoring

`model.pkt.new_package("Lane", model.pkt.part_name("Lane"))` (a seed gives a stable 32-digit ID; reuse it to keep tool identity; the creator is Vellum). Add `pkg.flow.parameters` with `parameter_side`, `parameter_double`, `parameter_grade` or `parameter_slope`; build with `point_delta`, `point_slope`, `join_points`, `shape`; the first point has an empty start name and `connect` links later ones; `pkg.flow.chain` replaces the flowchart linearly. `pkg.parts()` then `write_parts`. Include image and help bytes in `pkg.assets`. For an existing package use `read_package` on `read_parts` to change declarations; a compiled library stays opaque and its workflow must not change.

## Gravity part catalogs

`model.civil_catalog.parse_manifest` (APC bytes and manifest path) reads chapters, families, images, search attributes and units; `table_for(catalogs, catalog_id, part_id)` resolves references, rejecting absolute, empty, parent and drive-letter paths. You supply file contents. `parse_family` reads LandPart XML; find keyed rows with `row_by_id` (`values` for choice columns) or unkeyed products with `row_by_picks`. `value`, `context_value` and `size_name` resolve needed columns: arithmetic, quoted text with variables, `Sqr`, `FormatNumber`. A missing cell invalidates a table; ambiguity, bad or cyclic expressions give nothing (64 levels, 1 MiB of expansion).
