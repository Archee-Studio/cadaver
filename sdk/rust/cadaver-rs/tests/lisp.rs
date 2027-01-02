use cadaver_rs::{run_lisp, run_lisp_with, run_script, CadDocument, LispMode, LispOptions};

#[test]
fn lisp_entmake_ssget_entmod_and_output() {
    let code = r#"
        (princ "building")
        (terpri)
        (entmake '((0 . "LAYER") (2 . "WALLS") (62 . 3)))
        (entmake '((0 . "LINE") (8 . "WALLS") (62 . 7) (10 0.0 0.0 0.0) (11 10.0 0.0 0.0)))
        (entmake '((0 . "CIRCLE") (8 . "WALLS") (10 5.0 5.0 0.0) (40 . 2.0)))
        (setq ss (ssget "X" '((0 . "LINE") (8 . "WALLS"))))
        (setq en (ssname ss 0))
        (setq ed (entget en))
        (entmod (subst (cons 62 1) (assoc 62 ed) ed))
        (cdr (assoc 62 (entget en)))
    "#;
    let (doc, res) = run_lisp(None, code).expect("run_lisp");
    assert_eq!(res.result, "1");
    assert_eq!(res.output, "building\n");
    assert_eq!(res.entities, 2);
    assert_eq!(res.layers, 2);
    assert_eq!(res.created, 2);
    assert_eq!(res.modified, 1);
    assert!(res.dirty);
    assert_eq!(doc.entity_count(), 2);

    let entities = doc.entities(Some("LINE"), Some("WALLS"), 0, 10).expect("entities");
    assert_eq!(entities.returned, 1);
    assert_eq!(entities.entities[0]["color_aci"].as_i64(), Some(1));
}

#[test]
fn doc_run_lisp_preview_and_script() {
    let (mut doc, _) = run_lisp(
        None,
        r#"(entmake '((0 . "LINE") (8 . "0") (10 0 0 0) (11 10 0 0)))"#,
    )
    .expect("seed");
    assert_eq!(doc.entity_count(), 1);

    let dry = doc
        .preview_lisp(r#"(entmake '((0 . "CIRCLE") (8 . "0") (10 0 0 0) (40 . 3.0)))"#)
        .expect("preview_lisp");
    assert_eq!(dry.entities, 2);
    assert_eq!(dry.created, 1);
    assert_eq!(doc.entity_count(), 1);

    let scr = "; batch\n-LAYER M STEEL C 4 STEEL \n(entmake '((0 . \"LINE\") (8 . \"STEEL\") (10 0 0 0) (11 20 0 0)))\nMOVE ALL  0,0 10,5\n";
    let res = doc.run_script(scr).expect("run_script");
    assert_eq!(res.entities, 2);
    assert!(res.dirty);
    assert_eq!(doc.entity_count(), 2);

    let raw = doc.bytes().expect("bytes");
    let (opt_doc, dry_buf) = run_lisp_with(
        Some(&raw),
        r#"(entdel (entlast))"#,
        &LispOptions {
            mode: LispMode::Lisp,
            dry_run: true,
            ..LispOptions::default()
        },
    )
    .expect("dry buffer");
    assert!(opt_doc.is_none());
    assert_eq!(dry_buf.entities, 1);
    assert_eq!(dry_buf.deleted, 1);

    let (reopened, scr_res) = run_script(Some(&raw), "(command \"_.AUDIT\" \"N\")").expect("audit scr");
    assert!(scr_res.audit_ran);
    assert_eq!(scr_res.audit_errors, 0);
    assert_eq!(reopened.entity_count(), 2);

    assert!(doc.run_lisp("(/ 1 0)").is_err());
    let reloaded = CadDocument::open_bytes(&raw).expect("open_bytes");
    assert_eq!(reloaded.entity_count(), 2);
}
