use std::ffi::CStr;
use std::path::PathBuf;
use std::sync::Mutex;

use cadaver_rs::{
    build_draft_json as rs_build_draft_json, convert_bytes as rs_convert_bytes, geom2d as rs_geom2d,
    patch_dwg_bytes as rs_patch_dwg_bytes, run_lisp_with as rs_run_lisp_with,
    thumbnail_bytes as rs_thumbnail_bytes, version as rs_version, CadDocument as RsDocument,
    CadaverError as RsError, DrawingFormat, EditOp, EditSelection, LispMode, LispOptions, Recover,
};
use pyo3::create_exception;
use pyo3::exceptions::PyRuntimeError;
use pyo3::prelude::*;
use pyo3::types::{PyBytes, PyDict, PyList};
use serde_json::Value;

create_exception!(
    _cadaver,
    CadaverError,
    PyRuntimeError,
    "Error raised by Cadaver CAD operations."
);

fn to_py_err(err: RsError) -> PyErr {
    CadaverError::new_err(err.to_string())
}

fn lock_err() -> PyErr {
    CadaverError::new_err("document lock poisoned")
}

fn json_to_py(py: Python<'_>, value: &Value) -> PyResult<Py<PyAny>> {
    match value {
        Value::Null => Ok(py.None()),
        Value::Bool(b) => Ok((*b).into_pyobject(py)?.to_owned().into_any().unbind()),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(i.into_pyobject(py)?.into_any().unbind())
            } else if let Some(u) = n.as_u64() {
                Ok(u.into_pyobject(py)?.into_any().unbind())
            } else {
                let f = n.as_f64().unwrap_or(f64::NAN);
                Ok(f.into_pyobject(py)?.into_any().unbind())
            }
        }
        Value::String(s) => Ok(s.into_pyobject(py)?.into_any().unbind()),
        Value::Array(items) => {
            let list = PyList::empty(py);
            for item in items {
                list.append(json_to_py(py, item)?)?;
            }
            Ok(list.into_any().unbind())
        }
        Value::Object(map) => {
            let dict = PyDict::new(py);
            for (k, v) in map {
                dict.set_item(k, json_to_py(py, v)?)?;
            }
            Ok(dict.into_any().unbind())
        }
    }
}

fn serde_to_py<T: serde::Serialize>(py: Python<'_>, value: &T) -> PyResult<Py<PyAny>> {
    let json = serde_json::to_value(value)
        .map_err(|e| CadaverError::new_err(format!("serialization error: {e}")))?;
    json_to_py(py, &json)
}

fn json_bytes_to_py(py: Python<'_>, bytes: &[u8]) -> PyResult<Py<PyAny>> {
    let value: Value = serde_json::from_slice(bytes)
        .map_err(|e| CadaverError::new_err(format!("json error: {e}")))?;
    json_to_py(py, &value)
}

#[derive(FromPyObject)]
enum JsonInput<'py> {
    Bytes(Bound<'py, PyBytes>),
    Str(String),
}

impl JsonInput<'_> {
    fn into_bytes(self) -> Vec<u8> {
        match self {
            Self::Bytes(b) => b.as_bytes().to_vec(),
            Self::Str(s) => s.into_bytes(),
        }
    }
}

mod ffi_ext {
    use std::ffi::c_char;

    pub const CADAVER_OK: i32 = 0;
    pub const CADAVER_ERR_BUFFER_TOO_SMALL: i32 = 1;
    pub const CADAVER_ERR_INVALID_ARG: i32 = 2;
    pub const CADAVER_ERR_PARSE: i32 = 3;
    pub const CADAVER_ERR_UNSUPPORTED: i32 = 4;

    extern "C" {
        pub fn cadaver_rt_last_trap_code() -> i32;
        pub fn cadaver_rt_last_trap_msg() -> *const c_char;
        pub fn cadaver_ctx_new() -> u64;
        pub fn cadaver_ctx_free(ctx: u64);
        pub fn cadaver_ctx_last_error(
            ctx: u64,
            out_ptr: *mut u8,
            out_len: usize,
            needed: *mut u64,
        ) -> i32;
        pub fn cadaver_open_bytes(
            ctx: u64,
            data_ptr: *const u8,
            data_len: usize,
            password_ptr: *const u8,
            password_len: usize,
            out_doc: *mut u64,
        ) -> i32;
        pub fn cadaver_doc_free(doc: u64);
        pub fn cadaver_doc_solve_constraints(
            ctx: u64,
            doc: u64,
            request_ptr: *const u8,
            request_len: usize,
            out_ptr: *mut u8,
            out_len: usize,
            needed: *mut u64,
        ) -> i32;
    }
}

struct CtxGuard(u64);

impl Drop for CtxGuard {
    fn drop(&mut self) {
        if self.0 != 0 {
            unsafe {
                ffi_ext::cadaver_ctx_free(self.0);
            }
        }
    }
}

struct DocGuard(u64);

impl Drop for DocGuard {
    fn drop(&mut self) {
        if self.0 != 0 {
            unsafe {
                ffi_ext::cadaver_doc_free(self.0);
            }
        }
    }
}

fn slice_parts(bytes: &[u8]) -> (*const u8, usize) {
    if bytes.is_empty() {
        (std::ptr::null(), 0)
    } else {
        (bytes.as_ptr(), bytes.len())
    }
}

fn check_ffi_trap() -> Result<(), RsError> {
    let code = unsafe { ffi_ext::cadaver_rt_last_trap_code() };
    if code != 0 {
        let message = unsafe {
            let ptr = ffi_ext::cadaver_rt_last_trap_msg();
            if ptr.is_null() {
                String::from("unknown trap")
            } else {
                CStr::from_ptr(ptr).to_string_lossy().into_owned()
            }
        };
        return Err(RsError::Trap { code, message });
    }
    Ok(())
}

fn ffi_status_err(ctx: u64, code: i32) -> RsError {
    let mut needed: u64 = 0;
    let rc = unsafe { ffi_ext::cadaver_ctx_last_error(ctx, std::ptr::null_mut(), 0, &mut needed) };
    let msg = if check_ffi_trap().is_ok()
        && needed > 0
        && (rc == ffi_ext::CADAVER_OK || rc == ffi_ext::CADAVER_ERR_BUFFER_TOO_SMALL)
    {
        if let Ok(len) = usize::try_from(needed) {
            let mut buf = vec![0u8; len];
            let rc2 = unsafe {
                ffi_ext::cadaver_ctx_last_error(ctx, buf.as_mut_ptr(), buf.len(), &mut needed)
            };
            if check_ffi_trap().is_ok() && rc2 == ffi_ext::CADAVER_OK {
                buf.truncate(needed as usize);
                String::from_utf8_lossy(&buf).into_owned()
            } else {
                String::new()
            }
        } else {
            String::new()
        }
    } else {
        String::new()
    };
    match code {
        ffi_ext::CADAVER_ERR_INVALID_ARG => RsError::InvalidArg(msg),
        ffi_ext::CADAVER_ERR_PARSE => RsError::Parse(msg),
        ffi_ext::CADAVER_ERR_UNSUPPORTED => RsError::Unsupported(msg),
        _ => RsError::Internal(msg),
    }
}

fn parse_lisp_mode(mode: &str) -> PyResult<LispMode> {
    match mode.trim().to_ascii_lowercase().as_str() {
        "" | "lisp" => Ok(LispMode::Lisp),
        "script" | "scr" => Ok(LispMode::Script),
        other => Err(CadaverError::new_err(format!("unknown lisp mode: {other}"))),
    }
}

fn solve_constraints_raw(doc_bytes: &[u8], request_json: &[u8]) -> Result<Vec<u8>, RsError> {
    let ctx = unsafe { ffi_ext::cadaver_ctx_new() };
    if ctx == 0 {
        return Err(RsError::Internal("cannot create a Cadaver context".into()));
    }
    let ctx = CtxGuard(ctx);
    let (dp, dl) = slice_parts(doc_bytes);
    let mut handle: u64 = 0;
    let rc_open = unsafe {
        ffi_ext::cadaver_open_bytes(ctx.0, dp, dl, std::ptr::null(), 0, &mut handle)
    };
    check_ffi_trap()?;
    if rc_open != ffi_ext::CADAVER_OK {
        return Err(ffi_status_err(ctx.0, rc_open));
    }
    let handle = DocGuard(handle);
    let (rp, rl) = slice_parts(request_json);
    let mut needed: u64 = 0;
    let rc = unsafe {
        ffi_ext::cadaver_doc_solve_constraints(
            ctx.0,
            handle.0,
            rp,
            rl,
            std::ptr::null_mut(),
            0,
            &mut needed,
        )
    };
    check_ffi_trap()?;
    match rc {
        ffi_ext::CADAVER_OK => return Ok(Vec::new()),
        ffi_ext::CADAVER_ERR_BUFFER_TOO_SMALL => {}
        other => return Err(ffi_status_err(ctx.0, other)),
    }
    let len = usize::try_from(needed)
        .map_err(|_| RsError::Internal("response size exceeds addressable memory".into()))?;
    let mut buf = vec![0u8; len];
    let rc2 = unsafe {
        ffi_ext::cadaver_doc_solve_constraints(
            ctx.0,
            handle.0,
            rp,
            rl,
            buf.as_mut_ptr(),
            buf.len(),
            &mut needed,
        )
    };
    check_ffi_trap()?;
    if rc2 != ffi_ext::CADAVER_OK {
        return Err(ffi_status_err(ctx.0, rc2));
    }
    buf.truncate(needed as usize);
    Ok(buf)
}

fn format_str(fmt: DrawingFormat) -> &'static str {
    match fmt {
        DrawingFormat::Dwg => "dwg",
        DrawingFormat::Dxf => "dxf",
        DrawingFormat::BinaryDxf => "dxf-binary",
        DrawingFormat::Unknown => "unknown",
    }
}

fn build_selection(
    handles: Option<Vec<String>>,
    kind: Option<&str>,
    layer: Option<&str>,
) -> EditSelection {
    if let Some(h) = handles {
        return EditSelection::Handles(h);
    }
    let kinds = match kind {
        Some(k) if !k.is_empty() => vec![k.to_string()],
        _ => Vec::new(),
    };
    let layers = match layer {
        Some(l) if !l.is_empty() => vec![l.to_string()],
        _ => Vec::new(),
    };
    EditSelection::Filter { layers, kinds }
}

fn detect_input_format(data: &[u8]) -> &'static str {
    if data.len() >= 6 && &data[0..2] == b"AC" {
        "dwg"
    } else if data.starts_with(b"AutoCAD Binary DXF") {
        "dxf-binary"
    } else {
        "dxf"
    }
}

#[pyclass(name = "CadDocument", module = "cadaver")]
pub struct CadDocument {
    inner: Mutex<RsDocument>,
}

impl CadDocument {
    fn from_rs(doc: RsDocument) -> Self {
        Self {
            inner: Mutex::new(doc),
        }
    }

    fn with_doc<T, F>(&self, py: Python<'_>, f: F) -> PyResult<T>
    where
        T: Send,
        F: FnOnce(&RsDocument) -> Result<T, RsError> + Send,
    {
        py.detach(|| {
            let guard = self.inner.lock().map_err(|_| lock_err())?;
            f(&guard).map_err(to_py_err)
        })
    }

    fn with_doc_mut<T, F>(&self, py: Python<'_>, f: F) -> PyResult<T>
    where
        T: Send,
        F: FnOnce(&mut RsDocument) -> Result<T, RsError> + Send,
    {
        py.detach(|| {
            let mut guard = self.inner.lock().map_err(|_| lock_err())?;
            f(&mut guard).map_err(to_py_err)
        })
    }
}

#[pymethods]
impl CadDocument {
    #[staticmethod]
    #[pyo3(signature = (data, password=None))]
    fn open_bytes(py: Python<'_>, data: &[u8], password: Option<&str>) -> PyResult<Self> {
        let pw = password.unwrap_or("");
        let doc = py
            .detach(|| RsDocument::open_bytes_with_password(data, pw))
            .map_err(to_py_err)?;
        Ok(Self::from_rs(doc))
    }

    #[staticmethod]
    #[pyo3(signature = (path, password=None))]
    fn open(py: Python<'_>, path: PathBuf, password: Option<&str>) -> PyResult<Self> {
        let pw = password.unwrap_or("");
        let doc = py
            .detach(|| -> Result<RsDocument, PyErr> {
                let bytes = std::fs::read(&path)
                    .map_err(|e| CadaverError::new_err(format!("failed to read {}: {e}", path.display())))?;
                RsDocument::open_bytes_with_password(&bytes, pw).map_err(to_py_err)
            })?;
        Ok(Self::from_rs(doc))
    }

    #[staticmethod]
    #[pyo3(signature = (data, password=None))]
    fn recover_bytes(
        py: Python<'_>,
        data: &[u8],
        password: Option<&str>,
    ) -> PyResult<(Self, Py<PyAny>)> {
        let pw = password.unwrap_or("");
        let (doc, report) = py
            .detach(|| Recover::from_bytes_with_password(data, pw))
            .map_err(to_py_err)?;
        let report_py = json_to_py(py, &report)?;
        Ok((Self::from_rs(doc), report_py))
    }

    fn clone(&self, py: Python<'_>) -> PyResult<Self> {
        let cloned = self.with_doc(py, |doc| doc.try_clone())?;
        Ok(Self::from_rs(cloned))
    }

    #[getter]
    fn format(&self, py: Python<'_>) -> PyResult<&'static str> {
        let fmt = py.detach(|| -> PyResult<DrawingFormat> {
            let guard = self.inner.lock().map_err(|_| lock_err())?;
            Ok(guard.format())
        })?;
        Ok(format_str(fmt))
    }

    #[getter]
    fn entity_count(&self, py: Python<'_>) -> PyResult<u64> {
        py.detach(|| -> PyResult<u64> {
            let guard = self.inner.lock().map_err(|_| lock_err())?;
            Ok(guard.entity_count())
        })
    }

    fn raw_bytes<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.raw_bytes())?;
        Ok(PyBytes::new(py, &bytes))
    }

    fn summary(&self, py: Python<'_>) -> PyResult<Py<PyAny>> {
        let summary = self.with_doc(py, |doc| doc.summary())?;
        serde_to_py(py, &summary)
    }

    #[pyo3(signature = (fix=false))]
    fn audit(&self, py: Python<'_>, fix: bool) -> PyResult<Py<PyAny>> {
        let report = self.with_doc(py, |doc| doc.audit(fix))?;
        serde_to_py(py, &report)
    }

    fn tables(&self, py: Python<'_>) -> PyResult<Py<PyAny>> {
        let tables = self.with_doc(py, |doc| doc.tables())?;
        serde_to_py(py, &tables)
    }

    #[pyo3(signature = (kind=None, layer=None, offset=0, limit=1000))]
    fn entities(
        &self,
        py: Python<'_>,
        kind: Option<&str>,
        layer: Option<&str>,
        offset: u64,
        limit: u64,
    ) -> PyResult<Py<PyAny>> {
        let list = self.with_doc(py, |doc| doc.entities(kind, layer, offset, limit))?;
        serde_to_py(py, &list)
    }

    #[pyo3(signature = (min_x, min_y, max_x, max_y, min_z=-1e300, max_z=1e300))]
    fn query_bbox(
        &self,
        py: Python<'_>,
        min_x: f64,
        min_y: f64,
        max_x: f64,
        max_y: f64,
        min_z: f64,
        max_z: f64,
    ) -> PyResult<Vec<u64>> {
        self.with_doc(py, |doc| doc.query_bbox([min_x, min_y, min_z], [max_x, max_y, max_z]))
    }

    #[pyo3(signature = (other, tol=1e-6))]
    fn diff(&self, py: Python<'_>, other: &CadDocument, tol: f64) -> PyResult<Py<PyAny>> {
        let report = py.detach(|| -> PyResult<_> {
            if std::ptr::eq(&self.inner, &other.inner) {
                let guard = self.inner.lock().map_err(|_| lock_err())?;
                guard.diff(&guard, tol).map_err(to_py_err)
            } else if (&self.inner as *const _ as usize) < (&other.inner as *const _ as usize) {
                let g_self = self.inner.lock().map_err(|_| lock_err())?;
                let g_other = other.inner.lock().map_err(|_| lock_err())?;
                g_self.diff(&g_other, tol).map_err(to_py_err)
            } else {
                let g_other = other.inner.lock().map_err(|_| lock_err())?;
                let g_self = self.inner.lock().map_err(|_| lock_err())?;
                g_self.diff(&g_other, tol).map_err(to_py_err)
            }
        })?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (dx, dy, dz=0.0, handles=None, kind=None, layer=None))]
    fn edit_move(
        &self,
        py: Python<'_>,
        dx: f64,
        dy: f64,
        dz: f64,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let op = EditOp::Move { dx, dy, dz };
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&op, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (dx, dy, dz=0.0, handles=None, kind=None, layer=None))]
    fn edit_copy(
        &self,
        py: Python<'_>,
        dx: f64,
        dy: f64,
        dz: f64,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let op = EditOp::Copy { dx, dy, dz };
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&op, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (factor, cx=0.0, cy=0.0, cz=0.0, handles=None, kind=None, layer=None))]
    fn edit_scale(
        &self,
        py: Python<'_>,
        factor: f64,
        cx: f64,
        cy: f64,
        cz: f64,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let op = EditOp::Scale { cx, cy, cz, factor };
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&op, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (degrees, cx=0.0, cy=0.0, handles=None, kind=None, layer=None))]
    fn edit_rotate(
        &self,
        py: Python<'_>,
        degrees: f64,
        cx: f64,
        cy: f64,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let op = EditOp::Rotate { cx, cy, degrees };
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&op, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (x1, y1, x2, y2, handles=None, kind=None, layer=None))]
    fn edit_mirror(
        &self,
        py: Python<'_>,
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let op = EditOp::Mirror { x1, y1, x2, y2 };
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&op, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (handles=None, kind=None, layer=None))]
    fn edit_explode(
        &self,
        py: Python<'_>,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&EditOp::Explode, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (handles=None, kind=None, layer=None))]
    fn edit_delete(
        &self,
        py: Python<'_>,
        handles: Option<Vec<String>>,
        kind: Option<&str>,
        layer: Option<&str>,
    ) -> PyResult<Py<PyAny>> {
        let sel = build_selection(handles, kind, layer);
        let report = self.with_doc_mut(py, |doc| doc.apply_edit(&EditOp::Delete, &sel))?;
        serde_to_py(py, &report)
    }

    #[pyo3(signature = (version="dwg-ac32"))]
    fn save_dwg<'py>(&self, py: Python<'py>, version: &str) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.save_as(version))?;
        Ok(PyBytes::new(py, &bytes))
    }

    #[pyo3(signature = (format="dxf"))]
    fn save_dxf<'py>(&self, py: Python<'py>, format: &str) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.save_as(format))?;
        Ok(PyBytes::new(py, &bytes))
    }

    fn save_as<'py>(&self, py: Python<'py>, format: &str) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.save_as(format))?;
        Ok(PyBytes::new(py, &bytes))
    }

    #[pyo3(signature = (width=1024, height=768))]
    fn render_svg<'py>(
        &self,
        py: Python<'py>,
        width: u64,
        height: u64,
    ) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.render_svg(width, height))?;
        Ok(PyBytes::new(py, &bytes))
    }

    #[pyo3(signature = (width=1024.0, height=768.0))]
    fn render_pdf<'py>(
        &self,
        py: Python<'py>,
        width: f64,
        height: f64,
    ) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.render_pdf(width, height))?;
        Ok(PyBytes::new(py, &bytes))
    }

    #[pyo3(signature = (width=1024, height=768, bg_rgba=0xFFFF_FFFF))]
    fn render_png<'py>(
        &self,
        py: Python<'py>,
        width: u32,
        height: u32,
        bg_rgba: u32,
    ) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.render_png(width, height, bg_rgba))?;
        Ok(PyBytes::new(py, &bytes))
    }

    #[pyo3(signature = (width=1024, height=768, bg_rgba=0xFFFF_FFFF))]
    fn gpu<'py>(
        &self,
        py: Python<'py>,
        width: u32,
        height: u32,
        bg_rgba: u32,
    ) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.gpu(width, height, bg_rgba))?;
        Ok(PyBytes::new(py, &bytes))
    }

    fn export_glb<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyBytes>> {
        let bytes = self.with_doc(py, |doc| doc.export_glb())?;
        Ok(PyBytes::new(py, &bytes))
    }

    fn solve_constraints(&self, py: Python<'_>, request_json: JsonInput<'_>) -> PyResult<Py<PyAny>> {
        let req = request_json.into_bytes();
        let out = self.with_doc(py, |doc| {
            let bytes = doc.raw_bytes()?;
            solve_constraints_raw(&bytes, &req)
        })?;
        json_bytes_to_py(py, &out)
    }

    #[pyo3(signature = (code, *, mode="lisp", dry_run=false, format=None, name=None))]
    fn run_lisp(
        &self,
        py: Python<'_>,
        code: &str,
        mode: &str,
        dry_run: bool,
        format: Option<String>,
        name: Option<String>,
    ) -> PyResult<Py<PyAny>> {
        let opts = LispOptions {
            mode: parse_lisp_mode(mode)?,
            name,
            dry_run,
            format,
        };
        let result = self.with_doc_mut(py, |doc| doc.run_lisp_with(code, &opts))?;
        serde_to_py(py, &result)
    }

    #[pyo3(signature = (script, *, dry_run=false, format=None, name=None))]
    fn run_script(
        &self,
        py: Python<'_>,
        script: &str,
        dry_run: bool,
        format: Option<String>,
        name: Option<String>,
    ) -> PyResult<Py<PyAny>> {
        let opts = LispOptions {
            mode: LispMode::Script,
            name,
            dry_run,
            format,
        };
        let result = self.with_doc_mut(py, |doc| doc.run_lisp_with(script, &opts))?;
        serde_to_py(py, &result)
    }

    fn __repr__(&self) -> String {
        match self.inner.lock() {
            Ok(guard) => format!(
                "CadDocument(format={:?}, entity_count={})",
                format_str(guard.format()),
                guard.entity_count()
            ),
            Err(_) => "CadDocument(<poisoned>)".to_string(),
        }
    }
}

#[pyfunction]
fn version(py: Python<'_>) -> PyResult<String> {
    py.detach(rs_version).map_err(to_py_err)
}

#[pyfunction]
#[pyo3(signature = (path, password=None))]
fn open(py: Python<'_>, path: PathBuf, password: Option<&str>) -> PyResult<CadDocument> {
    CadDocument::open(py, path, password)
}

#[pyfunction]
#[pyo3(signature = (data, password=None))]
fn open_bytes(py: Python<'_>, data: &[u8], password: Option<&str>) -> PyResult<CadDocument> {
    CadDocument::open_bytes(py, data, password)
}

#[pyfunction]
#[pyo3(signature = (data, password=None))]
fn recover_bytes(
    py: Python<'_>,
    data: &[u8],
    password: Option<&str>,
) -> PyResult<(CadDocument, Py<PyAny>)> {
    CadDocument::recover_bytes(py, data, password)
}

#[pyfunction]
#[pyo3(signature = (data, target_format, password=None))]
fn convert_bytes<'py>(
    py: Python<'py>,
    data: &[u8],
    target_format: &str,
    password: Option<&str>,
) -> PyResult<(Bound<'py, PyBytes>, Py<PyAny>)> {
    let pw = password.unwrap_or("");
    let src_fmt = detect_input_format(data);
    let in_len = data.len();
    let out = py
        .detach(|| rs_convert_bytes(data, pw, target_format))
        .map_err(to_py_err)?;
    let info = PyDict::new(py);
    info.set_item("source_format", src_fmt)?;
    info.set_item("target_format", target_format)?;
    info.set_item("input_bytes", in_len)?;
    info.set_item("output_bytes", out.len())?;
    Ok((PyBytes::new(py, &out), info.into_any().unbind()))
}

#[pyfunction]
#[pyo3(signature = (data, dx, dy, dz=0.0, handles=None, kind=None, layer=None, password=None))]
#[allow(clippy::too_many_arguments)]
fn patch_dwg_move<'py>(
    py: Python<'py>,
    data: &[u8],
    dx: f64,
    dy: f64,
    dz: f64,
    handles: Option<Vec<String>>,
    kind: Option<&str>,
    layer: Option<&str>,
    password: Option<&str>,
) -> PyResult<Bound<'py, PyBytes>> {
    let pw = password.unwrap_or("");
    let sel = build_selection(handles, kind, layer);
    let op = EditOp::Move { dx, dy, dz };
    let out = py
        .detach(|| rs_patch_dwg_bytes(data, pw, &op, &sel))
        .map_err(to_py_err)?;
    Ok(PyBytes::new(py, &out))
}

#[pyfunction]
fn thumbnail_bytes<'py>(py: Python<'py>, data: &[u8]) -> PyResult<Option<Bound<'py, PyBytes>>> {
    let res = py.detach(|| rs_thumbnail_bytes(data));
    match res {
        Ok(thumb) => Ok(Some(PyBytes::new(py, &thumb.data))),
        Err(RsError::Unsupported(_)) => Ok(None),
        Err(err) => Err(to_py_err(err)),
    }
}

#[pyfunction]
fn build_draft(py: Python<'_>, spec_json: JsonInput<'_>) -> PyResult<(CadDocument, Py<PyAny>)> {
    let spec = spec_json.into_bytes();
    let (doc, result) = py
        .detach(|| rs_build_draft_json(&spec))
        .map_err(to_py_err)?;
    let handles = serde_to_py(py, &result)?;
    Ok((CadDocument::from_rs(doc), handles))
}

#[pyfunction]
fn geom2d(py: Python<'_>, request_json: JsonInput<'_>) -> PyResult<Py<PyAny>> {
    let req = request_json.into_bytes();
    let out = py
        .detach(|| rs_geom2d::call_json_raw(&req))
        .map_err(to_py_err)?;
    json_bytes_to_py(py, &out)
}

#[pyfunction]
#[pyo3(signature = (code, data=None, *, mode="lisp", dry_run=false, format=None, name=None))]
fn run_lisp(
    py: Python<'_>,
    code: &str,
    data: Option<&[u8]>,
    mode: &str,
    dry_run: bool,
    format: Option<String>,
    name: Option<String>,
) -> PyResult<(Option<CadDocument>, Py<PyAny>)> {
    let opts = LispOptions {
        mode: parse_lisp_mode(mode)?,
        name,
        dry_run,
        format,
    };
    let (doc, result) = py
        .detach(|| rs_run_lisp_with(data, code, &opts))
        .map_err(to_py_err)?;
    let report = serde_to_py(py, &result)?;
    Ok((doc.map(CadDocument::from_rs), report))
}

#[pyfunction]
#[pyo3(signature = (script, data=None, *, dry_run=false, format=None, name=None))]
fn run_script(
    py: Python<'_>,
    script: &str,
    data: Option<&[u8]>,
    dry_run: bool,
    format: Option<String>,
    name: Option<String>,
) -> PyResult<(Option<CadDocument>, Py<PyAny>)> {
    let opts = LispOptions {
        mode: LispMode::Script,
        name,
        dry_run,
        format,
    };
    let (doc, result) = py
        .detach(|| rs_run_lisp_with(data, script, &opts))
        .map_err(to_py_err)?;
    let report = serde_to_py(py, &result)?;
    Ok((doc.map(CadDocument::from_rs), report))
}

#[pymodule]
fn _cadaver(py: Python<'_>, m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add("CadaverError", py.get_type::<CadaverError>())?;
    m.add_class::<CadDocument>()?;
    m.add_function(wrap_pyfunction!(version, m)?)?;
    m.add_function(wrap_pyfunction!(open, m)?)?;
    m.add_function(wrap_pyfunction!(open_bytes, m)?)?;
    m.add_function(wrap_pyfunction!(recover_bytes, m)?)?;
    m.add_function(wrap_pyfunction!(convert_bytes, m)?)?;
    m.add_function(wrap_pyfunction!(patch_dwg_move, m)?)?;
    m.add_function(wrap_pyfunction!(thumbnail_bytes, m)?)?;
    m.add_function(wrap_pyfunction!(build_draft, m)?)?;
    m.add_function(wrap_pyfunction!(geom2d, m)?)?;
    m.add_function(wrap_pyfunction!(run_lisp, m)?)?;
    m.add_function(wrap_pyfunction!(run_script, m)?)?;
    Ok(())
}
