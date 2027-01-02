from concurrent.futures import ThreadPoolExecutor
import json
import math
from pathlib import Path
import pytest

import cadaver
from cadaver import CadDocument, CadaverError

SAMPLE_DXF = (
    "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1027\n9\n$HANDSEED\n5\n100\n0\nENDSEC\n"
    "0\nSECTION\n2\nTABLES\n"
    "0\nTABLE\n2\nLAYER\n70\n1\n"
    "0\nLAYER\n5\n10\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n"
    "2\n0\n70\n0\n62\n7\n6\nContinuous\n"
    "0\nENDTAB\n0\nENDSEC\n"
    "0\nSECTION\n2\nENTITIES\n"
    "0\nLINE\n5\n20\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbLine\n"
    "10\n0.0\n20\n0.0\n30\n0.0\n11\n10.0\n21\n5.0\n31\n0.0\n"
    "0\nCIRCLE\n5\n21\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbCircle\n"
    "10\n2.0\n20\n3.0\n30\n0.0\n40\n4.0\n"
    "0\nTEXT\n5\n22\n330\n1F\n100\nAcDbEntity\n8\n0\n100\nAcDbText\n"
    "10\n1.0\n20\n1.0\n30\n0.0\n40\n2.5\n1\nHello\n"
    "0\nENDSEC\n0\nEOF\n"
).encode("ascii")

DWG_VERSIONS = [
    ("dwg-r10", b"AC1006"),
    ("dwg-r11", b"AC1009"),
    ("dwg-r12", b"AC1009"),
    ("dwg-r13", b"AC1012"),
    ("dwg-r14", b"AC1014"),
    ("dwg-ac15", b"AC1015"),
    ("dwg-ac18", b"AC1018"),
    ("dwg-ac21", b"AC1021"),
    ("dwg-ac24", b"AC1024"),
    ("dwg-ac27", b"AC1027"),
    ("dwg-ac32", b"AC1032"),
]

DXF_FORMATS = ["dxf", "dxf-binary", "dxf-r12"]


def test_version_and_inspect_dxf_and_file_open(tmp_path: Path) -> None:
    ver = cadaver.version()
    assert isinstance(ver, str) and len(ver) > 0

    doc = cadaver.open_bytes(SAMPLE_DXF)
    assert doc.format == "dxf"
    assert doc.entity_count == 3
    assert "CadDocument(" in repr(doc)

    summary = doc.summary()
    assert summary["entity_count"] == 3
    assert summary["counts"]["LINE"] == 1
    assert summary["counts"]["CIRCLE"] == 1
    assert summary["counts"]["TEXT"] == 1
    assert summary["extents"] is not None

    audit = doc.audit(fix=False)
    assert audit["checked_entities"] == 3
    assert isinstance(audit["clean"], bool)

    tables = doc.tables()
    assert any(layer["name"] == "0" for layer in tables["layers"])

    lines = doc.entities(kind="LINE", layer="0")
    assert lines["total_matched"] == 1
    assert lines["returned"] == 1
    assert lines["entities"][0]["handle"] == "20"

    empty_kind = doc.entities(kind="LINE0")
    assert empty_kind["total_matched"] == 0
    assert empty_kind["entities"] == []

    hits = doc.query_bbox(0.0, 0.0, 11.0, 6.0, -1.0, 1.0)
    assert len(hits) == 3
    assert doc.query_bbox(10.0, 0.0, 0.0, 6.0) == []
    assert doc.query_bbox(math.nan, 0.0, 10.0, 6.0) == []

    dxf_path = tmp_path / "sample.dxf"
    dxf_path.write_bytes(SAMPLE_DXF)
    from_path = cadaver.open(dxf_path)
    assert from_path.format == "dxf"
    assert from_path.entity_count == 3

    from_str = cadaver.open(str(dxf_path))
    assert from_str.entity_count == 3


def test_roundtrip_all_dwg_and_dxf_formats() -> None:
    doc = CadDocument.open_bytes(SAMPLE_DXF)

    for version, sig in DWG_VERSIONS:
        dwg_bytes = doc.save_dwg(version)
        assert dwg_bytes.startswith(sig), f"{version}: expected {sig!r}, got {dwg_bytes[:6]!r}"
        reopened = cadaver.open_bytes(dwg_bytes)
        assert reopened.format == "dwg"
        assert reopened.entity_count >= 3, f"{version}: lost entities"

        converted, info = cadaver.convert_bytes(SAMPLE_DXF, version)
        assert converted.startswith(sig)
        assert info["source_format"] == "dxf"
        assert info["target_format"] == version
        assert info["input_bytes"] == len(SAMPLE_DXF)
        assert info["output_bytes"] == len(converted)

    for fmt in DXF_FORMATS:
        dxf_bytes = doc.save_dxf(fmt)
        reopened = cadaver.open_bytes(dxf_bytes)
        assert reopened.entity_count >= 3, f"{fmt}: lost entities"
        if fmt == "dxf-binary":
            assert reopened.format == "dxf-binary"


def test_edits_diff_patch_recover_and_thumbnail() -> None:
    base = cadaver.open_bytes(SAMPLE_DXF)
    edited = base.clone()

    move_report = edited.edit_move(5.0, 10.0, 0.0, handles=["20"])
    assert move_report["operation"] == "move"
    assert move_report["selected"] == 1

    diff = base.diff(edited, tol=1e-6)
    assert diff["modified"] == 1
    assert diff["unchanged"] == 2

    self_diff = base.diff(base, tol=1e-6)
    assert self_diff["modified"] == 0
    assert self_diff["unchanged"] == 3

    moved_line = edited.entities(kind="LINE")["entities"][0]
    assert moved_line["start"][0] == pytest.approx(5.0)
    assert moved_line["start"][1] == pytest.approx(10.0)

    scaled = base.clone()
    scale_report = scaled.edit_scale(2.0, handles=["21"])
    assert scale_report["operation"] == "scale"
    assert scale_report["selected"] == 1

    rotated = base.clone()
    rot_report = rotated.edit_rotate(90.0, handles=["20"])
    assert rot_report["operation"] == "rotate"
    assert rot_report["selected"] == 1

    copied = base.clone()
    copy_report = copied.edit_copy(20.0, 0.0, handles=["20"])
    assert copy_report["operation"] == "copy"
    assert copied.entity_count == 4

    mirrored = base.clone()
    mirror_report = mirrored.edit_mirror(0.0, 0.0, 0.0, 1.0, handles=["20"])
    assert mirror_report["operation"] == "mirror"
    assert mirror_report["selected"] == 1

    deleted = base.clone()
    del_report = deleted.edit_delete(handles=["22"])
    assert del_report["operation"] == "delete"
    assert deleted.entity_count == 2

    ac32 = base.save_dwg("dwg-ac32")
    patched = cadaver.patch_dwg_move(ac32, 2.0, 3.0, handles=["20"])
    patched_doc = cadaver.open_bytes(patched)
    patched_line = patched_doc.entities(kind="LINE")["entities"][0]
    assert patched_line["start"][0] == pytest.approx(2.0)
    assert patched_line["start"][1] == pytest.approx(3.0)

    recovered, report = cadaver.recover_bytes(SAMPLE_DXF)
    assert recovered.entity_count == 3
    assert isinstance(report, dict)

    assert cadaver.thumbnail_bytes(SAMPLE_DXF) is None
    assert cadaver.thumbnail_bytes(ac32) is None


def test_renders_and_glb_export() -> None:
    doc = cadaver.open_bytes(SAMPLE_DXF)

    svg = doc.render_svg(640, 480)
    assert b"<svg" in svg

    pdf = doc.render_pdf(612.0, 792.0)
    assert pdf.startswith(b"%PDF")

    png = doc.render_png(128, 96)
    assert png.startswith(b"\x89PNG\r\n\x1a\n")

    glb = doc.export_glb()
    assert len(glb) >= 12
    assert glb[:4] == b"glTF"


def test_multithreaded_gil_released_stress() -> None:
    base = cadaver.open_bytes(SAMPLE_DXF)
    expected_summary = base.summary()
    expected_svg = base.render_svg(320, 240)
    expected_dwg_len = len(base.save_dwg("dwg-ac32"))

    def worker(idx: int) -> tuple[int, int, int, float]:
        doc = cadaver.open_bytes(SAMPLE_DXF)
        assert doc.summary() == expected_summary

        svg = doc.render_svg(320, 240)
        assert svg == expected_svg

        dwg, info = cadaver.convert_bytes(SAMPLE_DXF, "dwg-ac32")
        assert len(dwg) == expected_dwg_len
        assert info["target_format"] == "dwg-ac32"

        shift = float(idx + 1)
        doc.edit_move(shift, 0.0, 0.0, handles=["20"])
        line = doc.entities(kind="LINE")["entities"][0]
        x = float(line["start"][0])
        assert abs(x - shift) < 1e-9
        return (doc.entity_count, len(svg), len(dwg), x)

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(worker, range(120)))

    assert len(results) == 120
    for idx, (count, svg_len, dwg_len, x) in enumerate(results):
        assert count == 3
        assert svg_len == len(expected_svg)
        assert dwg_len == expected_dwg_len
        assert abs(x - float(idx + 1)) < 1e-9

    other = base.clone()
    other.edit_move(1.0, 0.0, handles=["20"])

    def shared_reader(idx: int) -> int:
        a, b = (base, other) if idx % 2 == 0 else (other, base)
        d = a.diff(b)
        assert d["modified"] == 1
        assert base.diff(base)["modified"] == 0
        assert base.entity_count == 3
        return len(base.render_svg(160, 120))

    with ThreadPoolExecutor(max_workers=8) as pool:
        shared_lens = list(pool.map(shared_reader, range(64)))

    assert len(set(shared_lens)) == 1


def test_error_handling() -> None:
    with pytest.raises(CadaverError):
        cadaver.open_bytes(b"not a valid drawing")

    with pytest.raises(CadaverError):
        cadaver.open(Path("/nonexistent/cadaver_missing_file.dwg"))

    doc = cadaver.open_bytes(SAMPLE_DXF)
    with pytest.raises(CadaverError):
        doc.save_as("not-a-format")

    with pytest.raises(CadaverError):
        doc.diff(doc, tol=-1.0)

    with pytest.raises(CadaverError):
        doc.diff(doc, tol=math.nan)

    with pytest.raises(CadaverError):
        doc.render_svg(0, 100)

    with pytest.raises(CadaverError):
        doc.render_pdf(0.0, 792.0)

    with pytest.raises(CadaverError):
        doc.render_png(100, 0)


def test_gpu() -> None:
    doc = cadaver.open_bytes(SAMPLE_DXF)
    with pytest.raises(CadaverError):
        doc.render_png(65535, 65535)
    try:
        png = doc.gpu(128, 96)
    except CadaverError as error:
        assert "GPU" in str(error) or "Metal" in str(error)
    else:
        assert png[16:24] == bytes.fromhex("0000008000000060")
        assert png == doc.gpu(128, 96)


def test_json():
    doc = cadaver.open_bytes(SAMPLE_DXF)
    for raw in (SAMPLE_DXF, doc.save_dwg(), doc.save_dxf("dxf-binary")):
        snapshot = cadaver.open_bytes(raw).save_as("json")
        assert cadaver.open_bytes(snapshot).raw_bytes() == raw
    with pytest.raises(CadaverError):
        cadaver.open_bytes(b'{"cadaver":2}')


def test_short_calls():
    d = cadaver.read(SAMPLE_DXF)
    assert isinstance(d, cadaver.Drawing)
    assert d.bytes() == SAMPLE_DXF
    assert d.query(0, 0, 10, 10) == d.query_bbox(0, 0, 10, 10)
    assert d.move(2, 0, handles=["20"])["selected"] == 1
    assert d.png(100, 100) == d.render_png(100, 100)
    assert cadaver.read(d.save("json")).bytes() == d.bytes()


def test_build_draft_solve_constraints_and_geom2d() -> None:
    spec = [
        {"op": "units", "insunits": 4},
        {"op": "layer", "name": "OUTLINE", "color_aci": 7},
        {"op": "line", "layer": "OUTLINE", "p1": [0.0, 0.0, 0.0], "p2": [3.0, 0.0, 0.0]},
        {"op": "line", "layer": "OUTLINE", "p1": [2.8, 0.5, 0.0], "p2": [3.2, 3.6, 0.0]},
        {"op": "line", "layer": "OUTLINE", "p1": [2.9, 3.8, 0.0], "p2": [0.1, 0.2, 0.0]},
    ]
    doc, result = cadaver.build_draft(json.dumps(spec))
    assert doc.entity_count == 3
    handles = result["handles"]
    assert len(handles) == len(spec)
    line_handles = handles[2:]

    solved = doc.solve_constraints(
        json.dumps(
            {
                "constraints": [
                    {"kind": "fixed", "a": line_handles[0], "first": 0, "value": 0.0, "value2": 0.0},
                    {"kind": "horizontal", "a": line_handles[0]},
                    {"kind": "distance", "a": line_handles[0], "value": 3.0},
                    {"kind": "coincident", "a": line_handles[0], "first": 1, "b": line_handles[1], "second": 0},
                    {"kind": "perpendicular", "a": line_handles[0], "b": line_handles[1]},
                    {"kind": "distance", "a": line_handles[1], "value": 4.0},
                    {"kind": "coincident", "a": line_handles[1], "first": 1, "b": line_handles[2], "second": 0},
                    {"kind": "coincident", "a": line_handles[2], "first": 1, "b": line_handles[0], "second": 0},
                ]
            }
        )
    )
    assert solved["converged"] is True
    assert solved["dof"] == 0
    assert solved["max_residual"] < 1e-9
    by_h = {e["handle"]: e for e in solved["entities"]}
    hyp = by_h[line_handles[2]]
    assert math.hypot(hyp["x2"] - hyp["x1"], hyp["y2"] - hyp["y1"]) == pytest.approx(5.0, abs=1e-9)

    rect_a = [{"x": 0.0, "y": 0.0}, {"x": 4.0, "y": 0.0}, {"x": 4.0, "y": 4.0}, {"x": 0.0, "y": 4.0}]
    rect_b = [{"x": 2.0, "y": 0.0}, {"x": 6.0, "y": 0.0}, {"x": 6.0, "y": 4.0}, {"x": 2.0, "y": 4.0}]
    union = cadaver.geom2d(json.dumps({"op": "union", "a": rect_a, "b": rect_b}))
    assert union["area"] == pytest.approx(24.0, abs=1e-12)
    diff = cadaver.geom2d(json.dumps({"op": "difference", "a": rect_a, "b": rect_b}).encode("utf-8"))
    assert diff["area"] == pytest.approx(8.0, abs=1e-12)

    fillet = cadaver.geom2d(
        json.dumps(
            {
                "op": "fillet",
                "line1": {"x1": 0.0, "y1": 0.0, "x2": 50.0, "y2": 0.0},
                "line2": {"x1": 0.0, "y1": 0.0, "x2": 0.0, "y2": 50.0},
                "radius": 10.0,
            }
        )
    )
    assert fillet["has_arc"] is True
    arc = fillet["arc"]
    assert math.hypot(fillet["line1"]["x1"] - arc["cx"], fillet["line1"]["y1"] - arc["cy"]) == pytest.approx(10.0, abs=1e-9)
    assert math.hypot(fillet["line2"]["x1"] - arc["cx"], fillet["line2"]["y1"] - arc["cy"]) == pytest.approx(10.0, abs=1e-9)

    offset = cadaver.geom2d(
        json.dumps(
            {
                "op": "offset",
                "points": [{"x": 0.0, "y": 0.0}, {"x": 10.0, "y": 0.0}, {"x": 10.0, "y": 10.0}, {"x": 0.0, "y": 10.0}],
                "distance": 1.0,
                "closed": True,
            }
        )
    )
    assert offset["closed"] is True
    assert offset["area"] == pytest.approx(64.0, abs=1e-9)

    quarter_arc = {
        "degree": 2,
        "knots": [0.0, 0.0, 0.0, 1.0, 1.0, 1.0],
        "controls": [
            {"x": 1.0, "y": 0.0, "z": 0.0, "w": 1.0},
            {"x": 1.0, "y": 1.0, "z": 0.0, "w": math.sqrt(0.5)},
            {"x": 0.0, "y": 1.0, "z": 0.0, "w": 1.0},
        ],
    }
    split = cadaver.geom2d(json.dumps({"op": "nurbs_split", "curve": quarter_arc, "u": 0.375}))
    assert len(split["left"]["knots"]) == 6
    assert len(split["right"]["knots"]) == 6

    with pytest.raises(CadaverError):
        cadaver.build_draft(json.dumps([{"op": "unknown_op"}]))

    with pytest.raises(CadaverError):
        cadaver.geom2d(json.dumps({"op": "unknown_op"}))

    with pytest.raises(CadaverError):
        doc.solve_constraints(b"not-json")


def test_run_lisp_and_run_script() -> None:
    code = """
    (princ "hello")
    (entmake '((0 . "LAYER") (2 . "WALLS") (62 . 3)))
    (entmake '((0 . "LINE") (8 . "WALLS") (62 . 7) (10 0.0 0.0 0.0) (11 10.0 0.0 0.0)))
    (setq ss (ssget "X" '((0 . "LINE"))))
    (setq en (ssname ss 0))
    (setq ed (entget en))
    (entmod (subst (cons 62 1) (assoc 62 ed) ed))
    (cdr (assoc 62 (entget en)))
    """
    doc, res = cadaver.run_lisp(code)
    assert doc is not None
    assert res["result"] == "1"
    assert res["output"] == "hello"
    assert res["entities"] == 1
    assert res["layers"] == 2
    assert res["created"] == 1
    assert res["modified"] == 1
    assert res["dirty"] is True
    assert doc.entity_count == 1

    preview = doc.run_lisp(
        '(entmake \'((0 . "CIRCLE") (8 . "WALLS") (10 2 2 0) (40 . 1.5)))',
        dry_run=True,
    )
    assert preview["entities"] == 2
    assert preview["created"] == 1
    assert doc.entity_count == 1

    scr = '; batch\n-LAYER M STEEL C 4 STEEL \n(entmake \'((0 . "LINE") (8 . "STEEL") (10 0 0 0) (11 20 0 0)))\nMOVE ALL  0,0 5,3\n'
    sres = doc.run_script(scr)
    assert sres["entities"] == 2
    assert sres["dirty"] is True
    assert doc.entity_count == 2

    raw = doc.bytes()
    dry_doc, dry_res = cadaver.run_lisp('(entdel (entlast))', raw, dry_run=True)
    assert dry_doc is None
    assert dry_res["entities"] == 1
    assert dry_res["deleted"] == 1

    scr_doc, audit_res = cadaver.run_script('(command "_.AUDIT" "N")', raw)
    assert scr_doc is not None
    assert audit_res["audit_ran"] is True
    assert audit_res["audit_errors"] == 0
    assert scr_doc.entity_count == 2

    with pytest.raises(CadaverError):
        doc.run_lisp("(/ 1 0)")

    with pytest.raises(CadaverError):
        doc.run_lisp("(+ 1 2)", mode="invalid")
