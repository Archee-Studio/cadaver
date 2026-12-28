use cadaver_rs::{convert_bytes, DwgVersion, DwgWriter, DxfReader, EditOp, EditSelection};
use rayon::prelude::*;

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
        "0\nTEXT\n5\n22\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbText\n10\n1.0\n20\n1.0\n30\n0.0\n40\n2.5\n1\nParallel\n",
        "0\nENDSEC\n0\nEOF\n",
    )
    .as_bytes()
    .to_vec()
}

#[test]
fn rayon_parallel_stress_deterministic() {
    let raw = sample_dxf();
    let base_doc = DxfReader::from_bytes(&raw).expect("base open");
    let expected_sum = base_doc.summary().expect("base summary");
    let expected_svg = base_doc.render_svg(320, 240).expect("base svg");
    let expected_dwg = DwgWriter::to_bytes(&base_doc, DwgVersion::Ac1032).expect("base dwg");

    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(8)
        .build()
        .expect("build rayon pool");

    let results: Vec<(u64, usize, usize, f64)> = pool.install(|| {
        (0..240usize)
            .into_par_iter()
            .map(|i| {
                let mut doc = DxfReader::from_bytes(&raw).expect("open");
                let sum = doc.summary().expect("summary");
                assert_eq!(sum, expected_sum, "summary diverged on iter {i}");

                let svg = doc.render_svg(320, 240).expect("svg");
                assert_eq!(svg, expected_svg, "svg diverged on iter {i}");

                let dwg = convert_bytes(&raw, "", "dwg-ac32").expect("convert");
                assert_eq!(dwg.len(), expected_dwg.len(), "dwg len diverged on iter {i}");

                let shift = (i as f64) + 1.0;
                doc.apply_edit(
                    &EditOp::Move {
                        dx: shift,
                        dy: 0.0,
                        dz: 0.0,
                    },
                    &EditSelection::Handles(vec!["20".into()]),
                )
                .expect("edit move");
                let lines = doc.entities(Some("LINE"), None, 0, 1).expect("line");
                let x = lines.entities[0]["start"][0].as_f64().unwrap();
                assert!((x - shift).abs() < 1e-9, "bad shifted x on iter {i}: {x}");

                (sum.entity_count, svg.len(), dwg.len(), x)
            })
            .collect()
    });

    assert_eq!(results.len(), 240);
    for (i, (count, svg_len, dwg_len, x)) in results.into_iter().enumerate() {
        assert_eq!(count, 3);
        assert_eq!(svg_len, expected_svg.len());
        assert_eq!(dwg_len, expected_dwg.len());
        assert!((x - ((i as f64) + 1.0)).abs() < 1e-9);
    }
}
