# Library changes since 0.0.0

The namespace now supplies the common part of each type name. Update type annotations, constructors and static calls together. The command line and file formats are unchanged.

DWG has one writer call, `dwg.writer_ac32.encode(drawing, extended, version)`, for `.AC1015`, `.AC1018`, `.AC1021` and `.AC1032`. It replaces `write_dwg_ac15`, `write_dwg_ac18`, `write_dwg_ac21`, `write_dwg_ac32` and their `_ext` forms, and fails with the reason where those returned no bytes. A drawing without extended entities passes `model.entities_ext.ExtendedEntities.new()`.

For `bits.stream.MergedBitCursor`, replace `from_cursors` and the two flags with `main_only(main, version)`, `two_stream(main, handles, version)` or `three_stream(main, text, handles, version)`. Each constructor accepts just the streams the record contains.

| Previous type | Current type |
| --- | --- |
| `dwg.aec.AecClassEntry` | `dwg.aec.ClassEntry` |
| `dwg.aec.AecClassKind` | `dwg.aec.ClassKind` |
| `dwg.aec.AecDwgRecord` | `dwg.aec.DwgRecord` |
| `dwg.aec.AecDwgScan` | `dwg.aec.DwgScan` |
| `dwg.lazy.LazyDwgIndex` | `dwg.lazy.DwgIndex` |
| `dwg.lazy.LazyRecord` | `dwg.lazy.Record` |
| `dwg.objects_reader.SectionViewStyle` | `model.objects.SectionViewStyle` |
| `dwg.objects_reader.ViewStyle` | `model.objects.ViewStyle` |
| `dxf.cjk.ProxyGraphicOp` | `model.preview.ProxyGraphicOp` |
| `dxf.cjk.ProxyVec3` | `model.types.Vec3` |
| `edit.audit.AuditIssue` | `edit.audit.Issue` |
| `edit.audit.AuditReport` | `edit.audit.Report` |
| `edit.audit.AuditSeverity` | `edit.audit.Severity` |
| `edit.diff.DiffEntry` | `edit.diff.Entry` |
| `model.aec.arch.ArchStore` | `model.aec.arch.Store` |
| `model.aec.arch.ArchVert` | `model.aec.arch.Vert` |
| `model.aec.civil.CivilStore` | `model.aec.civil.Store` |
| `model.bvh.BvhNode` | `model.bvh.Node` |
| `model.header.HeaderValue` | `model.header.Value` |
| `model.header.HeaderVariables` | `model.header.Variables` |
| `model.objects.ObjectsStore` | `model.objects.Store` |
| `model.xdata.XDataValue` | `model.xdata.Value` |
| `plot.mtext.MtextDoc` | `plot.mtext.Doc` |
| `plot.mtext.MtextLayout` | `plot.mtext.Layout` |
| `plot.mtext.MtextParagraph` | `plot.mtext.Paragraph` |
| `plot.mtext.MtextSpan` | `plot.mtext.Span` |
| `plot.render.RenderScene` | `plot.render.Scene` |
| `plot.sheet.SheetSpec` | `plot.sheet.Spec` |
| `plot.shx.ShxFont` | `plot.shx.Font` |
| `plot.shx.ShxKind` | `plot.shx.Kind` |
| `plot.viewport.ViewportSpec` | `plot.viewport.Spec` |
| `solid.acis.AcisHeader` | `solid.acis.Header` |
| `solid.mesh.MeshBuffer` | `solid.mesh.Buffer` |
| `solid.mesh.MeshVert` | `solid.mesh.Vert` |
| `edit.doc_ops.LayerState` | `model.layer_states.Snapshot` |
| `edit.doc_ops.LayerStateRecord` | `model.layer_states.Entry` |

## Linked table data

Table content types moved from `dwg.objects_reader` to `model.cells` so that DWG and DXF can use the same data. Change the namespace on `TableStyle`, `NamedCellStyle`, `TableContent`, `TableRow`, `TableColumn`, `TableCell`, `CellRange`, `CellGeometry`, `ContentGeometry`, `Attribute`, `CellCustomData`, `CellLink`, `ContentItem`, `CellItem`, `ContentFormat`, `CellStyle`, `Border` and `StyleRef`. The DWG object variants and field names are unchanged.

## Embedded attribute text

Replace `doc.attribute_text` on an extended DXF document with `doc.ext_entities.attribute_text` and `dxf.ext.AttributeText` with `model.entities_ext.AttributeText`. The same rows now travel with DWG geometry. A nonzero `embedded_index` is still one plus the vector offset.

DWG and DXF share associative data types. Change the namespace from `dwg.dynamic` to `model.assoc` for `Value`, `Argument`, `ValueParameter`, `Cell`, `Dependency`, `Action`, `PersistentId`, `Target`, `Link`, `Variable`.

Dimension links use `model.assoc.Dimension` in place of `dwg.dynamic.Association`. The `Snap`, `ObjectPath`, `Subentities` and `SubentityStep` types also moved to `model.assoc`.

Action parameters can embed ACIS bodies. Replace `dwg.dynamic.ActionParameter` with `solid.assoc.ActionParameter`. Use `model.assoc` for `Child`, `CurveValue`, `ParameterTarget` and `ParameterValue`.

Action body types moved from `dwg.dynamic` to `model.assoc`. Change the namespace for `LegacyBody`, `SurfaceAction`, `AnnotationAction`, `Placement`, `ArrayItem`, `Items`, `ArrayAction`.

Constraint groups also use `model.assoc`. The moved types are `Relation`, `Spline`, `Geometry`, `Circular`, `Constraint`, `ConstraintNode`, `ConstraintGroup`.

## Data tables and links

Use `model.objects.DataTable` and `model.objects.Column` in place of the types in `dwg.writer_ac32`. Use `model.objects.DataLink` in place of `dwg.objects_reader.DataLink`. DWG and DXF now share the same fields and column variants.

## Material records

Use `model.objects.Material`, `MaterialColor`, `MaterialMap`, `Texture` and `TextureValue` in place of the corresponding types in `dwg.objects_reader`. The smaller `dwg.writer_ac32.Material` constructor stays available for new drawings.

## Visual styles

Use `model.objects.VisualSettings` in place of `dwg.writer_ac32.VisualStyle`. The full `VisualStyle`, `VisualProperty` and `VisualValue` types moved from `dwg.objects_reader` to `model.objects`.

## Sun studies, display and rendering

Use `model.objects` for `Sun` and `RasterVariables` from `dwg.writer_ac32`. The following types moved from `dwg.objects_reader` to `model.objects` as well.

- `SunStudy`, `MotionPath`, `PointPath` and `CurvePath`
- `GradientBackground`, `GroundPlaneBackground`, `IblBackground`, `ImageBackground`, `SkyLightBackground` and `SolidBackground`
- `RenderEntry`, `RenderEnvironment` and `RenderGlobal`

The preset types `RenderSettings`, `RapidRtRenderSettings`, `MentalRayRenderSettings` and `TvDeviceProperties` moved from `dwg.objects_reader` to `model.objects`.

## DGN line styles

Use `model.dgn` for `Style`, `Body`, `Definition`, `Symbol`, `Pattern`, `Stroke` and `Placement` from `dwg.dgn`. Change `Pattern.auto_phase` from `i32` to `f64` to keep fractional DXF phases.

## Dimension breaks and indexes

Use `model.objects` for the shared `BreakPoint`, `IndexItem` and `LayerIndexEntry` types from `dwg.objects_reader`.

## Section generation and detail styles

Use `model.objects` for `SectionType`, `SectionGeometry` and `DetailViewStyle` from `dwg.objects_reader`.

## Model view records

Use `model.objects` in place of `dwg.objects_reader` for `ViewRep`, `ViewModel`, `ViewSource`, `Guid`, `ViewBlockPath`, `ViewRepOrientation`, `ViewRepSectionDefinition`, `ViewSketch`, `SketchGeometry` and `SketchSpline`.

## Cloud schemes and context data

Use `model.objects` for the shared `PointCloudColorMap`, `ColorRamp`, `GeoMapImage` and `SubManager` types from `dwg.objects_reader`.

## DXF XRecord entries

Read coordinate groups as one `.Point3D(x,y,z)` entry. A missing Y or Z coordinate defaults to zero. Recalculate stored entry indices after a point. Group codes 320 through 329 hold strings. Values in groups 330 through 369 also appear in `references`.

## DXF draw order

DXF and DWG now return each `SortEntsTable.entries` pair as `(sort_key, entity_handle)`. Older DXF readers reversed those values.

## Annotation scale contexts

Use `model.context` for `Leaf`, `Placement`, `Label`, `Paragraph`, `Columns`, `Embedded`, `Dimension`, `Leader`, `MultiLeader`, `Hatch` and `PatternLine` from `dwg.context`. Existing DWG decode and edit calls work with the shared types.

## Point rows

`model.entities.PointRow` now stores the normal, thickness and symbol angle. Move the row into `push_point` with `doc.push_point(move row)`. To reuse its values, read them through `doc.points.view_of()`. Angles in `x_axis_angle` use degrees.

## Lightweight polyline bounds

`LwPolylineRow.min_x`, `max_x`, `min_y` and `max_y` now hold world coordinates. Use the vertex columns for coordinates in the object plane. After direct column edits, refresh the bounds as described in [Lightweight polylines](entities.md#lines-polylines-and-filled-shapes).

## Face rendering

Use `source.geometry == .Body` in place of `source.modeler` on `plot.render.SourceRange`. A 3DFACE reports `.Face`. Other drawing primitives report `.Flat`. A wireframe scene now shows visible 3DFACE edges. Choose `.Shaded` or `.ShadedWithEdges` for filled faces.
