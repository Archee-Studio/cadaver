from os import PathLike
from typing import Any, Sequence

class CadaverError(RuntimeError):
    """Error raised by Cadaver CAD operations."""

class CadDocument:
    """Thread-safe handle to an opened DWG or DXF drawing."""

    @staticmethod
    def open_bytes(data: bytes, password: str | None = None) -> CadDocument: ...
    @staticmethod
    def open(path: str | PathLike[str], password: str | None = None) -> CadDocument: ...
    @staticmethod
    def recover_bytes(
        data: bytes, password: str | None = None
    ) -> tuple[CadDocument, dict[str, Any]]: ...
    def clone(self) -> CadDocument: ...
    @property
    def format(self) -> str: ...
    @property
    def entity_count(self) -> int: ...
    def raw_bytes(self) -> bytes: ...
    def summary(self) -> dict[str, Any]: ...
    def audit(self, fix: bool = False) -> dict[str, Any]: ...
    def tables(self) -> dict[str, Any]: ...
    def entities(
        self,
        kind: str | None = None,
        layer: str | None = None,
        offset: int = 0,
        limit: int = 1000,
    ) -> dict[str, Any]: ...
    def query_bbox(
        self,
        min_x: float,
        min_y: float,
        max_x: float,
        max_y: float,
        min_z: float = -1e300,
        max_z: float = 1e300,
    ) -> list[int]: ...
    def diff(self, other: CadDocument, tol: float = 1e-6) -> dict[str, Any]: ...
    def edit_move(
        self,
        dx: float,
        dy: float,
        dz: float = 0.0,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def edit_copy(
        self,
        dx: float,
        dy: float,
        dz: float = 0.0,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def edit_scale(
        self,
        factor: float,
        cx: float = 0.0,
        cy: float = 0.0,
        cz: float = 0.0,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def edit_rotate(
        self,
        degrees: float,
        cx: float = 0.0,
        cy: float = 0.0,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def edit_mirror(
        self,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def edit_explode(
        self,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def edit_delete(
        self,
        handles: Sequence[str] | None = None,
        kind: str | None = None,
        layer: str | None = None,
    ) -> dict[str, Any]: ...
    def save_dwg(self, version: str = "dwg-ac32") -> bytes: ...
    def save_dxf(self, format: str = "dxf") -> bytes: ...
    def save_as(self, format: str) -> bytes: ...
    def render_svg(self, width: int = 1024, height: int = 768) -> bytes: ...
    def render_pdf(self, width: float = 1024.0, height: float = 768.0) -> bytes: ...
    def render_png(
        self, width: int = 1024, height: int = 768, bg_rgba: int = 0xFFFFFFFF
    ) -> bytes: ...
    def gpu(
        self, width: int = 1024, height: int = 768, bg_rgba: int = 0xFFFFFFFF
    ) -> bytes: ...
    def export_glb(self) -> bytes: ...
    def solve_constraints(self, request_json: str | bytes) -> dict[str, Any]: ...
    def run_lisp(
        self,
        code: str,
        *,
        mode: str = "lisp",
        dry_run: bool = False,
        format: str | None = None,
        name: str | None = None,
    ) -> dict[str, Any]: ...
    def run_script(
        self,
        script: str,
        *,
        dry_run: bool = False,
        format: str | None = None,
        name: str | None = None,
    ) -> dict[str, Any]: ...
    bytes = raw_bytes
    query = query_bbox
    save = save_as
    svg = render_svg
    pdf = render_pdf
    png = render_png
    glb = export_glb
    move = edit_move
    copy = edit_copy
    scale = edit_scale
    rotate = edit_rotate
    mirror = edit_mirror
    explode = edit_explode
    delete = edit_delete

def version() -> str: ...
def open(path: str | PathLike[str], password: str | None = None) -> CadDocument: ...
def open_bytes(data: bytes, password: str | None = None) -> CadDocument: ...
def recover_bytes(
    data: bytes, password: str | None = None
) -> tuple[CadDocument, dict[str, Any]]: ...
def convert_bytes(
    data: bytes, target_format: str, password: str | None = None
) -> tuple[bytes, dict[str, Any]]: ...
def patch_dwg_move(
    data: bytes,
    dx: float,
    dy: float,
    dz: float = 0.0,
    handles: Sequence[str] | None = None,
    kind: str | None = None,
    layer: str | None = None,
    password: str | None = None,
) -> bytes: ...
def thumbnail_bytes(data: bytes) -> bytes | None: ...
def build_draft(spec_json: str | bytes) -> tuple[CadDocument, dict[str, Any]]: ...
def geom2d(request_json: str | bytes) -> dict[str, Any]: ...
def run_lisp(
    code: str,
    data: bytes | None = None,
    *,
    mode: str = "lisp",
    dry_run: bool = False,
    format: str | None = None,
    name: str | None = None,
) -> tuple[CadDocument | None, dict[str, Any]]: ...
def run_script(
    script: str,
    data: bytes | None = None,
    *,
    dry_run: bool = False,
    format: str | None = None,
    name: str | None = None,
) -> tuple[CadDocument | None, dict[str, Any]]: ...

__all__ = [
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
