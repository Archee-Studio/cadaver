from ._cadaver import (
    CadDocument,
    CadaverError,
    build_draft,
    convert_bytes,
    geom2d,
    open,
    open_bytes,
    patch_dwg_move,
    recover_bytes,
    run_lisp,
    run_script,
    thumbnail_bytes,
    version,
)

__all__ = [
    "Drawing",
    "read",
    "recover",
    "convert",
    "thumbnail",
    "CadDocument",
    "CadaverError",
    "build_draft",
    "convert_bytes",
    "geom2d",
    "open",
    "open_bytes",
    "patch_dwg_move",
    "recover_bytes",
    "run_lisp",
    "run_script",
    "thumbnail_bytes",
    "version",
]

Drawing = CadDocument
read = open_bytes
recover = recover_bytes
convert = convert_bytes
thumbnail = thumbnail_bytes

Drawing.bytes = Drawing.raw_bytes
Drawing.query = Drawing.query_bbox
Drawing.save = Drawing.save_as
Drawing.svg = Drawing.render_svg
Drawing.pdf = Drawing.render_pdf
Drawing.png = Drawing.render_png
Drawing.glb = Drawing.export_glb
Drawing.move = Drawing.edit_move
Drawing.copy = Drawing.edit_copy
Drawing.scale = Drawing.edit_scale
Drawing.rotate = Drawing.edit_rotate
Drawing.mirror = Drawing.edit_mirror
Drawing.explode = Drawing.edit_explode
Drawing.delete = Drawing.edit_delete
