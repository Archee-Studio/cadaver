use serde::{Deserialize, Serialize};

use crate::{call_bytes, call_json, slice_parts, sys, Result};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point2 {
    pub x: f64,
    pub y: f64,
}

impl Point2 {
    pub fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Segment2 {
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
}

impl Segment2 {
    pub fn new(x1: f64, y1: f64, x2: f64, y2: f64) -> Self {
        Self { x1, y1, x2, y2 }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Arc2 {
    pub cx: f64,
    pub cy: f64,
    pub r: f64,
    pub start_deg: f64,
    pub end_deg: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Circle2 {
    pub cx: f64,
    pub cy: f64,
    pub r: f64,
}

impl Circle2 {
    pub fn new(cx: f64, cy: f64, r: f64) -> Self {
        Self { cx, cy, r }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BooleanOp {
    Union,
    Intersection,
    Difference,
}

impl BooleanOp {
    fn as_str(self) -> &'static str {
        match self {
            Self::Union => "union",
            Self::Intersection => "intersection",
            Self::Difference => "difference",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Boolean2Result {
    pub rings: Vec<Vec<Point2>>,
    pub area: f64,
    pub vertex_count: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Fillet2Result {
    pub line1: Segment2,
    pub line2: Segment2,
    pub has_arc: bool,
    pub arc: Arc2,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Chamfer2Result {
    pub line1: Segment2,
    pub line2: Segment2,
    pub bevel: Segment2,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Offset2Result {
    pub points: Vec<Point2>,
    pub closed: bool,
    pub area: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Segments2Result {
    segments: Vec<Segment2>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Segment2Result {
    segment: Segment2,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct NurbsControl {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub w: f64,
}

impl NurbsControl {
    pub fn new(x: f64, y: f64, z: f64, w: f64) -> Self {
        Self { x, y, z, w }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NurbsCurve {
    pub degree: u32,
    pub knots: Vec<f64>,
    pub controls: Vec<NurbsControl>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NurbsSplitResult {
    pub left: NurbsCurve,
    pub right: NurbsCurve,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct NurbsIntersectResult {
    points: Vec<Point2>,
}

pub fn call_json_raw(request_json: &[u8]) -> Result<Vec<u8>> {
    let (rp, rl) = slice_parts(request_json);
    call_bytes(|ctx, ptr, len, needed| unsafe {
        sys::cadaver_geom2d_json(ctx, rp, rl, ptr, len, needed)
    })
}

fn invoke<T: serde::de::DeserializeOwned>(req: &serde_json::Value) -> Result<T> {
    let payload = serde_json::to_vec(req)?;
    let (rp, rl) = slice_parts(&payload);
    call_json(|ctx, ptr, len, needed| unsafe {
        sys::cadaver_geom2d_json(ctx, rp, rl, ptr, len, needed)
    })
}

pub fn boolean(a: &[Point2], b: &[Point2], op: BooleanOp) -> Result<Boolean2Result> {
    invoke(&serde_json::json!({
        "op": op.as_str(),
        "a": a,
        "b": b,
    }))
}

pub fn fillet(line1: Segment2, line2: Segment2, radius: f64) -> Result<Fillet2Result> {
    invoke(&serde_json::json!({
        "op": "fillet",
        "line1": line1,
        "line2": line2,
        "radius": radius,
    }))
}

pub fn chamfer(line1: Segment2, line2: Segment2, dist1: f64, dist2: f64) -> Result<Chamfer2Result> {
    invoke(&serde_json::json!({
        "op": "chamfer",
        "line1": line1,
        "line2": line2,
        "dist1": dist1,
        "dist2": dist2,
    }))
}

pub fn offset(
    points: &[Point2],
    distance: f64,
    closed: bool,
    miter_limit: f64,
) -> Result<Offset2Result> {
    invoke(&serde_json::json!({
        "op": "offset",
        "points": points,
        "distance": distance,
        "closed": closed,
        "miter_limit": miter_limit,
    }))
}

pub fn trim(
    line: Segment2,
    pick: Point2,
    cutter_lines: &[Segment2],
    cutter_circles: &[Circle2],
) -> Result<Vec<Segment2>> {
    let res: Segments2Result = invoke(&serde_json::json!({
        "op": "trim",
        "line": line,
        "pick": pick,
        "cutter_lines": cutter_lines,
        "cutter_circles": cutter_circles,
    }))?;
    Ok(res.segments)
}

pub fn extend(
    line: Segment2,
    extend_end: bool,
    boundary_lines: &[Segment2],
    boundary_circles: &[Circle2],
) -> Result<Segment2> {
    let res: Segment2Result = invoke(&serde_json::json!({
        "op": "extend",
        "line": line,
        "extend_end": extend_end,
        "cutter_lines": boundary_lines,
        "cutter_circles": boundary_circles,
    }))?;
    Ok(res.segment)
}

pub fn break_line(line: Segment2, p1: Point2, p2: Point2) -> Result<Vec<Segment2>> {
    let res: Segments2Result = invoke(&serde_json::json!({
        "op": "break_line",
        "line": line,
        "p1": p1,
        "p2": p2,
    }))?;
    Ok(res.segments)
}

pub fn array_rect(
    segments: &[Segment2],
    rows: u32,
    cols: u32,
    row_spacing: f64,
    col_spacing: f64,
) -> Result<Vec<Segment2>> {
    let res: Segments2Result = invoke(&serde_json::json!({
        "op": "array_rect",
        "segments": segments,
        "rows": rows,
        "cols": cols,
        "row_spacing": row_spacing,
        "col_spacing": col_spacing,
    }))?;
    Ok(res.segments)
}

pub fn array_polar(
    segments: &[Segment2],
    center: Point2,
    count: u32,
    total_angle_deg: f64,
    rotate_items: bool,
) -> Result<Vec<Segment2>> {
    let res: Segments2Result = invoke(&serde_json::json!({
        "op": "array_polar",
        "segments": segments,
        "center": center,
        "count": count,
        "total_angle_deg": total_angle_deg,
        "rotate_items": rotate_items,
    }))?;
    Ok(res.segments)
}

pub fn nurbs_eval(curve: &NurbsCurve, u: f64) -> Result<Point3> {
    invoke(&serde_json::json!({
        "op": "nurbs_eval",
        "curve": curve,
        "u": u,
    }))
}

pub fn nurbs_split(curve: &NurbsCurve, u: f64) -> Result<NurbsSplitResult> {
    invoke(&serde_json::json!({
        "op": "nurbs_split",
        "curve": curve,
        "u": u,
    }))
}

pub fn nurbs_intersect_2d(a: &NurbsCurve, b: &NurbsCurve, tolerance: f64) -> Result<Vec<Point2>> {
    let res: NurbsIntersectResult = invoke(&serde_json::json!({
        "op": "nurbs_intersect",
        "curve": a,
        "curve_b": b,
        "tolerance": tolerance,
    }))?;
    Ok(res.points)
}
