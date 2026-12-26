# Civil 3D surfaces

`dwg.aec.scan_dwg_aec` returns the embedded grids and TIN meshes in `civil`. Each surface has the handle of its source entity. To read supplementary geometry, find the record index in `records` and call `scan.surface_body(index)`. The returned bit cursor reads from `scan.object_bytes`.

For a TIN with a snapshot, pass the cursor, bytes, handle and a separate civil store to `dwg.civil_surface.read_snapshot`. A snapshot holds the triangulation before later edits. Triangle indices and neighbours are local to each mesh. Hidden and deleted triangles retain their positions. Area, elevation and contour queries skip them.

For a grid stored beside a drawing, give `dwg.civil_surface.read_grid_file` the cursor, drawing object bytes, handle and the uncompressed GRS01 archive member. The drawing supplies the origin, spacing and angle. The member supplies elevations, holes and build limits. Vellum leaves file selection and ZIP handling to the caller.

`Grid.stats` counts nodes with elevations and complete cells. `Grid.is_cell` requires four elevations. `Grid.to_tin` splits each complete cell from lower left to upper right, sharing vertices and neighbours across cells. The result is a mesh for terrain queries. It lacks the four bounding corners required by a native TIN record.

## Writing

`dwg.civil_surface.write_tin` and `write_grid` append the native main-stream body to a bit writer. Pass a second mesh index to include a TIN snapshot. For grids with a million or more stored nodes, set the external flag and obtain the separate uncompressed member from `grid_file_member`.

These writers emit geometry with an empty definition list. They do not reconstruct build history, names, style references, companion objects or the surrounding DWG entity. Keep the original drawing to retain that information.
