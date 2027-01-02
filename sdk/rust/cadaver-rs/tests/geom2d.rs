use cadaver_rs::geom2d::{
    array_polar, array_rect, boolean, break_line, chamfer, extend, fillet, nurbs_eval,
    nurbs_intersect_2d, nurbs_split, offset, trim, BooleanOp, Circle2, NurbsControl, NurbsCurve,
    Point2, Segment2,
};

fn approx(a: f64, b: f64, tol: f64) -> bool {
    (a - b).abs() <= tol
}

fn rect(x: f64, y: f64, w: f64, h: f64) -> Vec<Point2> {
    vec![
        Point2::new(x, y),
        Point2::new(x + w, y),
        Point2::new(x + w, y + h),
        Point2::new(x, y + h),
    ]
}

fn quarter_arc() -> NurbsCurve {
    NurbsCurve {
        degree: 2,
        knots: vec![0.0, 0.0, 0.0, 1.0, 1.0, 1.0],
        controls: vec![
            NurbsControl::new(1.0, 0.0, 0.0, 1.0),
            NurbsControl::new(1.0, 1.0, 0.0, 0.5_f64.sqrt()),
            NurbsControl::new(0.0, 1.0, 0.0, 1.0),
        ],
    }
}

fn diag_line() -> NurbsCurve {
    NurbsCurve {
        degree: 1,
        knots: vec![0.0, 0.0, 1.0, 1.0],
        controls: vec![
            NurbsControl::new(0.0, 0.0, 0.0, 1.0),
            NurbsControl::new(1.0, 1.0, 0.0, 1.0),
        ],
    }
}

#[test]
fn geom2d_boolean_areas_and_holes() {
    let a = rect(0.0, 0.0, 4.0, 4.0);
    let b = rect(2.0, 0.0, 4.0, 4.0);
    let u = boolean(&a, &b, BooleanOp::Union).expect("union");
    let n = boolean(&a, &b, BooleanOp::Intersection).expect("intersection");
    let d = boolean(&a, &b, BooleanOp::Difference).expect("difference");
    assert!(approx(u.area, 24.0, 1e-12) && u.vertex_count == 8);
    assert!(approx(n.area, 8.0, 1e-12) && n.vertex_count == 4);
    assert!(approx(d.area, 8.0, 1e-12) && d.vertex_count == 4);

    let inner = rect(1.0, 1.0, 2.0, 2.0);
    let hole = boolean(&a, &inner, BooleanOp::Difference).expect("hole");
    assert!(approx(hole.area, 12.0, 1e-12) && hole.rings.len() == 2 && hole.vertex_count == 8);

    let mut bad = rect(0.0, 0.0, 2.0, 2.0);
    bad.swap(2, 3);
    assert!(boolean(&bad, &a, BooleanOp::Union).is_err());
}

#[test]
fn geom2d_fillet_chamfer_and_offset() {
    let l1 = Segment2::new(0.0, 0.0, 50.0, 0.0);
    let l2 = Segment2::new(0.0, 0.0, 0.0, 50.0);
    let f = fillet(l1, l2, 10.0).expect("fillet");
    assert!(f.has_arc);
    assert!(approx(f.arc.cx, 10.0, 1e-9) && approx(f.arc.cy, 10.0, 1e-9));
    assert!(approx(f.arc.r, 10.0, 1e-9));
    let d1 = ((f.line1.x1 - f.arc.cx).powi(2) + (f.line1.y1 - f.arc.cy).powi(2)).sqrt();
    let d2 = ((f.line2.x1 - f.arc.cx).powi(2) + (f.line2.y1 - f.arc.cy).powi(2)).sqrt();
    assert!(approx(d1, 10.0, 1e-9) && approx(d2, 10.0, 1e-9));
    assert!(fillet(l1, Segment2::new(0.0, 5.0, 50.0, 5.0), 2.0).is_err());

    let ch = chamfer(l1, l2, 5.0, 12.0).expect("chamfer");
    let bevel_len = ((ch.bevel.x2 - ch.bevel.x1).powi(2) + (ch.bevel.y2 - ch.bevel.y1).powi(2)).sqrt();
    assert!(approx(bevel_len, 13.0, 1e-9));

    let sq = rect(0.0, 0.0, 10.0, 10.0);
    let inward = offset(&sq, 1.0, true, 4.0).expect("inward offset");
    let outward = offset(&sq, -2.0, true, 4.0).expect("outward offset");
    assert!(inward.closed && approx(inward.area, 64.0, 1e-9));
    assert!(outward.closed && approx(outward.area, 196.0, 1e-9));
}

#[test]
fn geom2d_trim_extend_break_and_arrays() {
    let base = Segment2::new(0.0, 0.0, 10.0, 0.0);
    let trimmed = trim(
        base,
        Point2::new(5.0, 0.0),
        &[
            Segment2::new(3.0, -5.0, 3.0, 5.0),
            Segment2::new(7.0, -5.0, 7.0, 5.0),
        ],
        &[],
    )
    .expect("trim");
    assert_eq!(trimmed.len(), 2);
    assert!(approx(trimmed[0].x2, 3.0, 1e-9) && approx(trimmed[1].x1, 7.0, 1e-9));

    let ext = extend(
        Segment2::new(0.0, 0.0, 5.0, 0.0),
        true,
        &[],
        &[Circle2::new(15.0, 0.0, 3.0)],
    )
    .expect("extend");
    assert!(approx(ext.x2, 12.0, 1e-9) && approx(ext.y2, 0.0, 1e-9));

    let broken = break_line(base, Point2::new(2.0, 0.0), Point2::new(6.0, 0.0)).expect("break");
    assert_eq!(broken.len(), 2);
    assert!(approx(broken[0].x2, 2.0, 1e-9) && approx(broken[1].x1, 6.0, 1e-9));

    let rect_copies =
        array_rect(&[Segment2::new(0.0, 0.0, 2.0, 0.0)], 3, 4, 10.0, 20.0).expect("array_rect");
    assert_eq!(rect_copies.len(), 11);
    assert!(approx(rect_copies[10].x1, 60.0, 1e-9) && approx(rect_copies[10].y1, 20.0, 1e-9));

    let polar_copies = array_polar(
        &[Segment2::new(10.0, 0.0, 12.0, 0.0)],
        Point2::new(0.0, 0.0),
        6,
        360.0,
        true,
    )
    .expect("array_polar");
    assert_eq!(polar_copies.len(), 5);
    assert!(approx(polar_copies[0].x1, 5.0, 1e-9));
    assert!(approx(polar_copies[0].y1, 8.660254037844387, 1e-8));
    assert!(approx(polar_copies[2].x1, -10.0, 1e-9));
}

#[test]
fn geom2d_nurbs_eval_split_and_intersect() {
    let arc = quarter_arc();
    let inv_sqrt2 = 0.5_f64.sqrt();
    let mid = nurbs_eval(&arc, 0.5).expect("nurbs_eval");
    assert!(approx(mid.x, inv_sqrt2, 1e-12) && approx(mid.y, inv_sqrt2, 1e-12));

    let split = nurbs_split(&arc, 0.375).expect("nurbs_split");
    assert_eq!(split.left.knots.len(), 6);
    assert_eq!(split.right.knots.len(), 6);
    let orig = nurbs_eval(&arc, 0.25).expect("eval orig");
    let left = nurbs_eval(&split.left, 0.25).expect("eval left");
    assert!(approx(orig.x, left.x, 1e-12) && approx(orig.y, left.y, 1e-12));
    assert!(approx(left.x * left.x + left.y * left.y, 1.0, 1e-12));

    let hits = nurbs_intersect_2d(&arc, &diag_line(), 1e-7).expect("nurbs_intersect");
    assert_eq!(hits.len(), 1);
    assert!(approx(hits[0].x, inv_sqrt2, 1e-7) && approx(hits[0].y, inv_sqrt2, 1e-7));
}
