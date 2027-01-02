use cadaver_rs::{
    convert_bytes, patch_dwg_bytes, version, CadDocument, DrawingFormat, DwgReader, DwgVersion,
    DwgWriter, DxfFormat, DxfReader, DxfWriter, EditOp, EditSelection, Recover,
};

fn sample_dxf() -> Vec<u8> {
    concat!(
        "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1027\n9\n$HANDSEED\n5\n100\n0\nENDSEC\n",
        "0\nSECTION\n2\nTABLES\n",
        "0\nTABLE\n2\nLAYER\n70\n1\n",
        "0\nLAYER\n5\n10\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n0\n70\n0\n62\n7\n6\nContinuous\n",
        "0\nENDTAB\n0\nENDSEC\n",
        "0\nSECTION\n2\nENTITIES\n",
        "0\nLINE\n5\n20\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbLine\n10\n0.0\n20\n0.0\n30\n0.0\n11\n10.0\n21\n5.0\n31\n0.0\n",
        "0\nCIRCLE\n5\n21\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbCircle\n10\n2.0\n20\n3.0\n30\n0.0\n40\n4.0\n",
        "0\nTEXT\n5\n22\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbText\n10\n1.0\n20\n1.0\n30\n0.0\n40\n2.5\n1\nHello\n",
        "0\nENDSEC\n0\nEOF\n",
    )
    .as_bytes()
    .to_vec()
}

#[test]
fn full_roundtrip_edit_diff_save_render() {
    let ver = version().expect("version");
    assert!(!ver.is_empty(), "version must be non-empty");

    let raw = sample_dxf();
    let doc = DxfReader::from_bytes(&raw).expect("open dxf");
    assert_eq!(doc.format(), DrawingFormat::Dxf);
    assert_eq!(doc.entity_count(), 3);

    let sum = doc.summary().expect("summary");
    assert_eq!(sum.entity_count, 3);
    assert_eq!(sum.counts.get("LINE"), Some(&1));
    assert_eq!(sum.counts.get("CIRCLE"), Some(&1));
    assert_eq!(sum.counts.get("TEXT"), Some(&1));
    assert!(sum.extents.is_some());

    let audit = doc.audit(false).expect("audit");
    assert_eq!(audit.checked_entities, 3);

    let tables = doc.tables().expect("tables");
    assert!(tables.layers.iter().any(|l| l.name == "0"));

    let lines = doc.entities(Some("LINE"), None, 0, 10).expect("entities");
    assert_eq!(lines.total_matched, 1);
    assert_eq!(lines.returned, 1);
    assert_eq!(lines.entities[0]["handle"], "20");

    let hits = doc.query_bbox([0.0, 0.0, -1.0], [11.0, 6.0, 1.0]).expect("bbox");
    assert_eq!(hits.len(), 3);

    let mut edited: CadDocument = doc.try_clone().expect("clone");
    let edit_report = edited
        .apply_edit(
            &EditOp::Move {
                dx: 5.0,
                dy: 10.0,
                dz: 0.0,
            },
            &EditSelection::Handles(vec!["20".into()]),
        )
        .expect("edit move");
    assert_eq!(edit_report.operation, "move");
    assert_eq!(edit_report.selected, 1);

    let diff = doc.diff(&edited, 1e-6).expect("diff");
    assert_eq!(diff.modified, 1);
    assert_eq!(diff.unchanged, 2);

    let moved_lines = edited.entities(Some("LINE"), None, 0, 10).expect("moved line");
    assert_eq!(moved_lines.entities[0]["start"][0], 5.0);
    assert_eq!(moved_lines.entities[0]["start"][1], 10.0);

    for dwg_ver in [
        DwgVersion::Ac1032,
        DwgVersion::Ac1027,
        DwgVersion::Ac1024,
        DwgVersion::Ac1021,
        DwgVersion::Ac1018,
        DwgVersion::Ac1015,
        DwgVersion::Ac1014,
        DwgVersion::Ac1012,
        DwgVersion::R12,
        DwgVersion::R11,
        DwgVersion::R10,
    ] {
        let bytes = DwgWriter::to_bytes(&edited, dwg_ver).expect("save dwg");
        assert!(bytes.starts_with(b"AC"), "missing AC signature for {dwg_ver:?}");
        match dwg_ver {
            DwgVersion::R10 => assert!(bytes.starts_with(b"AC1006")),
            DwgVersion::R11 => assert!(bytes.starts_with(b"AC1009")),
            DwgVersion::Ac1024 => assert!(bytes.starts_with(b"AC1024")),
            DwgVersion::Ac1027 => assert!(bytes.starts_with(b"AC1027")),
            DwgVersion::Ac1032 => assert!(bytes.starts_with(b"AC1032")),
            _ => {}
        }
        let reopened = DwgReader::from_bytes(&bytes).expect("reopen dwg");
        assert_eq!(reopened.format(), DrawingFormat::Dwg);
        assert!(reopened.entity_count() >= 3, "lost entities for {dwg_ver:?}");
    }

    let ac32 = DwgWriter::to_bytes(&doc, DwgVersion::Ac1032).expect("save ac32");
    let patched = patch_dwg_bytes(
        &ac32,
        "",
        &EditOp::Move {
            dx: 2.0,
            dy: 3.0,
            dz: 0.0,
        },
        &EditSelection::Handles(vec!["20".into()]),
    )
    .expect("patch ac32");
    let patched_doc = DwgReader::from_bytes(&patched).expect("reopen patched");
    let patched_lines = patched_doc
        .entities(Some("LINE"), None, 0, 10)
        .expect("patched line");
    assert_eq!(patched_lines.entities[0]["start"][0], 2.0);
    assert_eq!(patched_lines.entities[0]["start"][1], 3.0);

    for dxf_fmt in [DxfFormat::Ascii, DxfFormat::Binary, DxfFormat::R12] {
        let bytes = DxfWriter::to_bytes(&edited, dxf_fmt).expect("save dxf");
        let reopened = DxfReader::from_bytes(&bytes).expect("reopen dxf");
        assert!(reopened.entity_count() >= 3, "lost entities for {dxf_fmt:?}");
    }

    let converted = convert_bytes(&raw, "", "dwg-ac32").expect("convert_bytes");
    assert!(converted.starts_with(b"AC1032"));
    for (fmt, sig) in [
        ("dwg-ac24", b"AC1024".as_slice()),
        ("dwg-r2010", b"AC1024".as_slice()),
        ("dwg-ac27", b"AC1027".as_slice()),
        ("dwg-r2013", b"AC1027".as_slice()),
    ] {
        let conv = convert_bytes(&raw, "", fmt).expect("convert_bytes ac24/ac27");
        assert!(conv.starts_with(sig), "bad signature for {fmt}");
        let back = DwgReader::from_bytes(&conv).expect("reopen converted");
        assert_eq!(back.entity_count(), 3, "lost entities for {fmt}");
    }

    let (recovered, report) = Recover::from_bytes(&raw).expect("recover");
    assert_eq!(recovered.entity_count(), 3);
    assert!(report.is_object());

    let svg = edited.render_svg(640, 480).expect("svg");
    assert!(std::str::from_utf8(&svg).unwrap().contains("<svg"));

    let pdf = edited.render_pdf(612.0, 792.0).expect("pdf");
    assert!(pdf.starts_with(b"%PDF"));

    let png = edited.render_png(128, 96, 0xFFFF_FFFF).expect("png");
    assert!(png.starts_with(&[137, 80, 78, 71, 13, 10, 26, 10]));

    let glb = edited.export_glb().expect("glb");
    assert!(glb.len() >= 12);
    assert_eq!(&glb[0..4], b"glTF");
}

#[test]
fn invalid_input_returns_error_not_trap() {
    let err = DxfReader::from_bytes(b"not a valid drawing").err().expect("error");
    assert!(
        !matches!(err, cadaver_rs::CadaverError::Trap { .. }),
        "expected structured error, got trap: {err}"
    );
}

#[test]
fn open_bytes_and_edge_cases_and_cache() {
    let raw = sample_dxf();
    let doc = CadDocument::open_bytes(&raw).expect("open_bytes dxf");
    assert_eq!(doc.format(), DrawingFormat::Dxf);
    assert_eq!(doc.entity_count(), 3);

    let dwg_bytes = DwgWriter::to_bytes(&doc, DwgVersion::Ac1032).expect("save dwg");
    let dwg_doc = CadDocument::open_bytes(&dwg_bytes).expect("open_bytes dwg");
    assert_eq!(dwg_doc.format(), DrawingFormat::Dwg);
    assert_eq!(dwg_doc.entity_count(), 3);

    assert_eq!(
        doc.query_bbox([10.0, 0.0, -1.0], [0.0, 6.0, 1.0]).expect("inverted bbox").len(),
        0
    );
    assert_eq!(
        doc.query_bbox([f64::NAN, 0.0, -1.0], [10.0, 6.0, 1.0]).expect("nan bbox").len(),
        0
    );

    let h1 = doc.query_bbox([0.0, 0.0, -1.0], [11.0, 6.0, 1.0]).expect("bbox 1");
    let h2 = doc.query_bbox([0.0, 0.0, -1.0], [11.0, 6.0, 1.0]).expect("bbox 2");
    assert_eq!(h1, h2);
    assert_eq!(h1.len(), 3);

    let a = doc.entities(Some("LINE"), Some("0"), 0, 10).expect("entities LINE/0");
    let b = doc.entities(Some("LINE0"), Some(""), 0, 10).expect("entities LINE0/empty");
    assert_eq!(a.total_matched, 1);
    assert_eq!(b.total_matched, 0);

    let _ = doc.audit(false).expect("audit 1");
    let _ = doc.tables().expect("tables 1");
    let a2 = doc.entities(Some("LINE"), Some("0"), 0, 10).expect("entities LINE/0 cached");
    assert_eq!(a2.total_matched, 1);
    assert_eq!(doc.audit(false).expect("audit 2").checked_entities, 3);

    assert!(matches!(doc.diff(&dwg_doc, -1.0), Err(cadaver_rs::CadaverError::InvalidArg(_))));
    assert!(matches!(doc.diff(&dwg_doc, f64::NAN), Err(cadaver_rs::CadaverError::InvalidArg(_))));
    assert!(matches!(doc.render_pdf(0.0, 792.0), Err(cadaver_rs::CadaverError::InvalidArg(_))));
    assert!(matches!(doc.render_pdf(f64::NAN, 792.0), Err(cadaver_rs::CadaverError::InvalidArg(_))));
    assert!(matches!(doc.render_png(0, 100, 0xFFFF_FFFF), Err(cadaver_rs::CadaverError::InvalidArg(_))));
    assert!(matches!(doc.render_svg(100, 0), Err(cadaver_rs::CadaverError::InvalidArg(_))));
}

#[test]
fn gpu() {
    let doc = DxfReader::from_bytes(&sample_dxf()).unwrap();
    assert!(matches!(doc.render_png(65535, 65535, 0), Err(cadaver_rs::CadaverError::InvalidArg(_))));
    let result = doc.gpu(128, 96, 0xFFFF_FFFF);
    match result {
        Ok(png) => {
            assert_eq!(&png[16..24], &[0, 0, 0, 128, 0, 0, 0, 96]);
            assert_eq!(png, doc.gpu(128, 96, 0xFFFF_FFFF).unwrap());
        }
        Err(cadaver_rs::CadaverError::Unsupported(_)) => {}
        Err(err) => panic!("{err}"),
    }
}

#[test]
fn snapshots_preserve_original_and_edited_bytes() {
    let mut doc = CadDocument::open_bytes(&sample_dxf()).unwrap();
    doc.apply_edit(
        &EditOp::Move { dx: 7.0, dy: 0.0, dz: 0.0 },
        &EditSelection::Handles(vec!["20".into()]),
    ).unwrap();
    for raw in [doc.raw_bytes().unwrap(), doc.save_as("dwg-ac32").unwrap(), doc.save_as("dxf-binary").unwrap()] {
        let drawing = CadDocument::open_bytes(&raw).unwrap();
        let json = serde_json::to_vec(&drawing).unwrap();
        let copy: CadDocument = serde_json::from_slice(&json).unwrap();
        assert_eq!(copy.raw_bytes().unwrap(), raw);
    }
    assert!(serde_json::from_str::<CadDocument>("{}").is_err());
}

#[test]
fn short_calls() {
    let mut d: cadaver_rs::Drawing = cadaver_rs::open(&sample_dxf()).unwrap();
    assert_eq!(d.query([0.; 3], [20.; 3]).unwrap().len(), 3);
    let op = EditOp::Move { dx: 2., dy: 0., dz: 0. };
    let handles = EditSelection::Handles(vec!["20".into()]);
    assert_eq!(d.edit(&op, &handles).unwrap().selected, 1);
    assert_eq!(d.png(100, 100, 0xffffffff).unwrap(), d.render_png(100, 100, 0xffffffff).unwrap());
    let copy = cadaver_rs::open(&d.save("json").unwrap()).unwrap();
    assert_eq!(copy.bytes().unwrap(), d.bytes().unwrap());
}

#[test]
fn construct_and_stream() -> cadaver_rs::Result<()> {
    use cadaver_rs::Draft;
    use std::io::Cursor;
    let mut sketch = Draft::new();
    let center = [0., 0., 0.];
    assert!(sketch.text(center, 3., "pump\n0\nENDSEC").is_err());
    assert!(sketch.circle(center, -1.).is_err());
    assert!(sketch.line(center, [f64::NAN; 3]).is_err());
    assert_eq!(sketch.line(center, [40., 0., 0.])?, 0x100);
    sketch.circle(center, 10.)?;
    sketch.arc(center, 12., [10., 50.])?;
    sketch.point(center)?;
    sketch.text(center, 2., "FLANGE")?;
    let doc = sketch.finish()?;
    assert_eq!(doc.entities(Some("TEXT"), None, 0, 1)?.returned, 1);
    for fmt in [
        "dwg-r10", "dwg-r11", "dwg-r12", "dwg-r13", "dwg-r14", "dwg-ac15",
        "dwg-ac18", "dwg-ac21", "dwg-ac24", "dwg-ac27", "dwg-ac32",
    ] {
        let stream = Cursor::new(doc.save(fmt)?);
        let copy = DwgReader::from_stream(stream).read()?;
        assert_eq!(copy.summary()?.counts, doc.summary()?.counts, "{fmt}");
    }
    for fmt in ["dxf", "dxf-binary", "dxf-r12"] {
        let stream = Cursor::new(doc.save(fmt)?);
        let copy = DxfReader::from_reader(stream)?.read()?;
        assert_eq!(copy.summary()?.counts, doc.summary()?.counts, "{fmt}");
    }
    assert!(DwgReader::from_stream(Cursor::new(sample_dxf())).read().is_err());
    Ok(())
}
