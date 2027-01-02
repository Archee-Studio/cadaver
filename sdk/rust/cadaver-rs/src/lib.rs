#![doc = include_str!("../README.md")]

mod draft;
pub mod geom2d;
mod lisp;
pub use draft::{DimKind, Draft, DraftOp, DraftResult, EntityStyle, PolyVertex, XDataTag};
pub use lisp::{run_lisp, run_lisp_json, run_lisp_with, run_script, LispMode, LispOptions, LispResult};

use std::cell::Cell;
use std::collections::BTreeMap;
use std::ffi::CStr;
use std::fmt;

use cadaver_sys as sys;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

struct ThreadGuard {
    entered: Cell<bool>,
    ctx: Cell<u64>,
}

impl ThreadGuard {
    const fn new() -> Self {
        Self {
            entered: Cell::new(false),
            ctx: Cell::new(0),
        }
    }

    #[inline]
    fn ensure_entered(&self) {
        if !self.entered.get() {
            unsafe {
                sys::cadaver_rt_thread_enter();
            }
            self.entered.set(true);
        }
    }

    #[inline]
    fn ensure_ctx(&self) -> u64 {
        self.ensure_entered();
        if self.ctx.get() == 0 {
            let ctx = unsafe { sys::cadaver_ctx_new() };
            self.ctx.set(ctx);
        }
        self.ctx.get()
    }
}

impl Drop for ThreadGuard {
    fn drop(&mut self) {
        if self.entered.get() {
            let ctx = self.ctx.get();
            if ctx != 0 {
                unsafe {
                    sys::cadaver_ctx_free(ctx);
                }
                self.ctx.set(0);
            }
            unsafe {
                sys::cadaver_rt_thread_leave();
            }
        }
    }
}

thread_local! {
    static THREAD_GUARD: ThreadGuard = const { ThreadGuard::new() };
}

#[inline]
fn enter_ctx() -> u64 {
    THREAD_GUARD.with(ThreadGuard::ensure_ctx)
}

#[derive(Debug, Clone)]
pub enum CadaverError {
    InvalidArg(String),
    Parse(String),
    Unsupported(String),
    Internal(String),
    Trap { code: i32, message: String },
    Json(String),
}

impl fmt::Display for CadaverError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidArg(m) => write!(f, "invalid argument: {m}"),
            Self::Parse(m) => write!(f, "parse error: {m}"),
            Self::Unsupported(m) => write!(f, "unsupported: {m}"),
            Self::Internal(m) => write!(f, "internal error: {m}"),
            Self::Trap { code, message } => write!(f, "runtime trap ({code}): {message}"),
            Self::Json(m) => write!(f, "json error: {m}"),
        }
    }
}

impl std::error::Error for CadaverError {}

impl From<serde_json::Error> for CadaverError {
    fn from(err: serde_json::Error) -> Self {
        Self::Json(err.to_string())
    }
}

pub type Result<T> = std::result::Result<T, CadaverError>;

#[inline]
fn check_trap() -> Result<()> {
    let code = unsafe { sys::cadaver_rt_last_trap_code() };
    if code != 0 {
        let msg = unsafe {
            let ptr = sys::cadaver_rt_last_trap_msg();
            if ptr.is_null() {
                String::from("unknown trap")
            } else {
                CStr::from_ptr(ptr).to_string_lossy().into_owned()
            }
        };
        return Err(CadaverError::Trap { code, message: msg });
    }
    Ok(())
}

fn read_last_error(ctx: u64) -> String {
    if ctx == 0 {
        return String::new();
    }
    let mut needed: u64 = 0;
    let rc = unsafe { sys::cadaver_ctx_last_error(ctx, std::ptr::null_mut(), 0, &mut needed) };
    if check_trap().is_err() || needed == 0 {
        return String::new();
    }
    if rc != sys::CADAVER_OK && rc != sys::CADAVER_ERR_BUFFER_TOO_SMALL {
        return String::new();
    }
    let Ok(len) = usize::try_from(needed) else {
        return String::new();
    };
    let mut buf = vec![0u8; len];
    let rc2 = unsafe { sys::cadaver_ctx_last_error(ctx, buf.as_mut_ptr(), buf.len(), &mut needed) };
    if check_trap().is_err() || rc2 != sys::CADAVER_OK {
        return String::new();
    }
    buf.truncate(needed as usize);
    String::from_utf8_lossy(&buf).into_owned()
}

fn status_err(ctx: u64, code: i32) -> CadaverError {
    let msg = read_last_error(ctx);
    match code {
        sys::CADAVER_ERR_INVALID_ARG => CadaverError::InvalidArg(msg),
        sys::CADAVER_ERR_PARSE => CadaverError::Parse(msg),
        sys::CADAVER_ERR_UNSUPPORTED => CadaverError::Unsupported(msg),
        _ => CadaverError::Internal(msg),
    }
}

fn slice_parts(bytes: &[u8]) -> (*const u8, usize) {
    if bytes.is_empty() {
        (std::ptr::null(), 0)
    } else {
        (bytes.as_ptr(), bytes.len())
    }
}

fn call_bytes<F>(mut f: F) -> Result<Vec<u8>>
where
    F: FnMut(u64, *mut u8, usize, *mut u64) -> i32,
{
    let ctx = enter_ctx();
    let mut needed: u64 = 0;
    let rc = f(ctx, std::ptr::null_mut(), 0, &mut needed);
    check_trap()?;
    match rc {
        sys::CADAVER_OK => return Ok(Vec::new()),
        sys::CADAVER_ERR_BUFFER_TOO_SMALL => {}
        other => return Err(status_err(ctx, other)),
    }
    let len = usize::try_from(needed)
        .map_err(|_| CadaverError::Internal("response size exceeds addressable memory".into()))?;
    let mut buf = vec![0u8; len];
    let rc2 = f(ctx, buf.as_mut_ptr(), buf.len(), &mut needed);
    check_trap()?;
    if rc2 != sys::CADAVER_OK {
        return Err(status_err(ctx, rc2));
    }
    buf.truncate(needed as usize);
    Ok(buf)
}

fn call_json<T, F>(f: F) -> Result<T>
where
    T: DeserializeOwned,
    F: FnMut(u64, *mut u8, usize, *mut u64) -> i32,
{
    let bytes = call_bytes(f)?;
    Ok(serde_json::from_slice(&bytes)?)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum DrawingFormat {
    Unknown,
    Dwg,
    Dxf,
    #[serde(rename = "dxf-binary")]
    BinaryDxf,
}

impl From<u8> for DrawingFormat {
    fn from(code: u8) -> Self {
        match code {
            sys::CADAVER_FMT_DWG => Self::Dwg,
            sys::CADAVER_FMT_DXF => Self::Dxf,
            sys::CADAVER_FMT_DXF_BINARY => Self::BinaryDxf,
            _ => Self::Unknown,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DwgVersion {
    R10,
    R11,
    R12,
    Ac1012,
    Ac1014,
    Ac1015,
    Ac1018,
    Ac1021,
    Ac1024,
    Ac1027,
    Ac1032,
}

impl DwgVersion {
    pub fn as_format_str(self) -> &'static str {
        match self {
            Self::R10 => "dwg-r10",
            Self::R11 => "dwg-r11",
            Self::R12 => "dwg-r12",
            Self::Ac1012 => "dwg-r13",
            Self::Ac1014 => "dwg-r14",
            Self::Ac1015 => "dwg-ac15",
            Self::Ac1018 => "dwg-ac18",
            Self::Ac1021 => "dwg-ac21",
            Self::Ac1024 => "dwg-ac24",
            Self::Ac1027 => "dwg-ac27",
            Self::Ac1032 => "dwg-ac32",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DxfFormat {
    Ascii,
    Binary,
    R12,
}

impl DxfFormat {
    pub fn as_format_str(self) -> &'static str {
        match self {
            Self::Ascii => "dxf",
            Self::Binary => "dxf-binary",
            Self::R12 => "dxf-r12",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThumbnailFormat {
    Bmp,
    Png,
    Wmf,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Thumbnail {
    pub format: ThumbnailFormat,
    pub data: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Extents {
    pub min: [f64; 3],
    pub max: [f64; 3],
}

fn default_one() -> f64 {
    1.0
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Summary {
    pub format: String,
    pub version: String,
    pub entity_count: u64,
    pub layer_count: u64,
    pub block_count: u64,
    pub layout_count: u64,
    pub counts: BTreeMap<String, u64>,
    pub extents: Option<Extents>,
    #[serde(default)]
    pub insunits: i16,
    #[serde(default)]
    pub plimmax: [f64; 2],
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditIssue {
    pub severity: String,
    pub handle: String,
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditReport {
    pub checked_entities: u64,
    pub errors: u64,
    pub warnings: u64,
    pub fixed: u64,
    pub clean: bool,
    pub issues: Vec<AuditIssue>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DiffEntry {
    pub handle: String,
    pub kind: String,
    pub change: String,
    pub ord_a: u64,
    pub ord_b: u64,
    pub max_delta: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DiffReport {
    pub added: u64,
    pub removed: u64,
    pub modified: u64,
    pub unchanged: u64,
    pub entries: Vec<DiffEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EntityList {
    pub entities: Vec<serde_json::Value>,
    pub total_matched: u64,
    pub returned: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LayerRecord {
    pub handle: String,
    pub name: String,
    pub color_aci: i64,
    #[serde(default)]
    pub color_rgb: i32,
    #[serde(default)]
    pub line_weight: i16,
    #[serde(default = "default_true")]
    pub plottable: bool,
    pub is_on: bool,
    pub flags: u64,
    pub line_type: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LineTypeRecord {
    pub handle: String,
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub dashes: Vec<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TextStyleRecord {
    pub handle: String,
    pub name: String,
    pub font: String,
    pub height: f64,
    #[serde(default = "default_one")]
    pub width_factor: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BlockRecord {
    pub handle: String,
    pub name: String,
    pub flags: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LayoutRecord {
    pub handle: String,
    pub name: String,
    pub tab_order: i64,
    pub block_record: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Tables {
    #[serde(default)]
    pub insunits: i16,
    #[serde(default)]
    pub plimmax: [f64; 2],
    pub layers: Vec<LayerRecord>,
    pub line_types: Vec<LineTypeRecord>,
    pub text_styles: Vec<TextStyleRecord>,
    pub blocks: Vec<BlockRecord>,
    pub layouts: Vec<LayoutRecord>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum EditOp {
    Move { dx: f64, dy: f64, dz: f64 },
    Copy { dx: f64, dy: f64, dz: f64 },
    Rotate { cx: f64, cy: f64, degrees: f64 },
    Rotate3d {
        x1: f64,
        y1: f64,
        z1: f64,
        x2: f64,
        y2: f64,
        z2: f64,
        degrees: f64,
    },
    Mirror { x1: f64, y1: f64, x2: f64, y2: f64 },
    Scale { cx: f64, cy: f64, cz: f64, factor: f64 },
    Explode,
    Delete,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EditSelection {
    Handles(Vec<String>),
    Filter {
        layers: Vec<String>,
        kinds: Vec<String>,
    },
}

#[derive(Debug, Serialize)]
struct EditRequestWire<'a> {
    op: &'static str,
    args: Vec<f64>,
    handles: &'a [String],
    layers: &'a [String],
    kinds: &'a [String],
}

fn encode_edit_request(op: &EditOp, selection: &EditSelection) -> Result<Vec<u8>> {
    let (name, args) = match *op {
        EditOp::Move { dx, dy, dz } => ("move", vec![dx, dy, dz]),
        EditOp::Copy { dx, dy, dz } => ("copy", vec![dx, dy, dz]),
        EditOp::Rotate { cx, cy, degrees } => ("rotate", vec![cx, cy, degrees]),
        EditOp::Rotate3d {
            x1,
            y1,
            z1,
            x2,
            y2,
            z2,
            degrees,
        } => ("rotate3d", vec![x1, y1, z1, x2, y2, z2, degrees]),
        EditOp::Mirror { x1, y1, x2, y2 } => ("mirror", vec![x1, y1, x2, y2]),
        EditOp::Scale { cx, cy, cz, factor } => ("scale", vec![cx, cy, cz, factor]),
        EditOp::Explode => ("explode", vec![]),
        EditOp::Delete => ("delete", vec![]),
    };
    let empty: &[String] = &[];
    let (handles, layers, kinds) = match selection {
        EditSelection::Handles(h) => (h.as_slice(), empty, empty),
        EditSelection::Filter { layers, kinds } => (empty, layers.as_slice(), kinds.as_slice()),
    };
    let wire = EditRequestWire {
        op: name,
        args,
        handles,
        layers,
        kinds,
    };
    Ok(serde_json::to_vec(&wire)?)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EditChange {
    pub handle: String,
    pub kind: String,
    pub new_handles: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EditReport {
    pub format: String,
    pub operation: String,
    pub selected: u64,
    pub changes: Vec<EditChange>,
}

pub struct CadDocument {
    handle: u64,
}

// Each handle names its own document, and the library claims it for the length of a copy.
unsafe impl Send for CadDocument {}

impl Drop for CadDocument {
    fn drop(&mut self) {
        if self.handle != 0 {
            THREAD_GUARD.with(ThreadGuard::ensure_entered);
            unsafe {
                sys::cadaver_doc_free(self.handle);
            }
            self.handle = 0;
        }
    }
}

impl Serialize for CadDocument {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let bytes = self.save_as("json").map_err(serde::ser::Error::custom)?;
        let value: serde_json::Value = serde_json::from_slice(&bytes).map_err(serde::ser::Error::custom)?;
        value.serialize(serializer)
    }
}

impl<'de> Deserialize<'de> for CadDocument {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> std::result::Result<Self, D::Error> {
        let value = serde_json::Value::deserialize(deserializer)?;
        if !value.is_object() {
            return Err(serde::de::Error::custom("expected a Cadaver drawing"));
        }
        let bytes = serde_json::to_vec(&value).map_err(serde::de::Error::custom)?;
        Self::open_bytes(&bytes).map_err(serde::de::Error::custom)
    }
}

pub use CadDocument as Drawing;
pub use convert_bytes as convert;
pub use thumbnail_bytes as thumbnail;

pub fn open(bytes: &[u8]) -> Result<Drawing> {
    Drawing::open_bytes(bytes)
}

pub fn recover(bytes: &[u8]) -> Result<(Drawing, serde_json::Value)> {
    Recover::from_bytes(bytes)
}

impl CadDocument {
    pub fn open_bytes(bytes: &[u8]) -> Result<Self> {
        Self::open_bytes_with_password(bytes, "")
    }

    pub fn open_bytes_with_password(bytes: &[u8], password: &str) -> Result<Self> {
        let ctx = enter_ctx();
        let (dp, dl) = slice_parts(bytes);
        let (pp, pl) = slice_parts(password.as_bytes());
        let mut handle: u64 = 0;
        let rc = unsafe { sys::cadaver_open_bytes(ctx, dp, dl, pp, pl, &mut handle) };
        check_trap()?;
        if rc != sys::CADAVER_OK {
            return Err(status_err(ctx, rc));
        }
        Ok(Self { handle })
    }

    pub fn try_clone(&self) -> Result<Self> {
        let ctx = enter_ctx();
        let mut handle: u64 = 0;
        let rc = unsafe { sys::cadaver_doc_clone(ctx, self.handle, &mut handle) };
        check_trap()?;
        if rc != sys::CADAVER_OK {
            return Err(status_err(ctx, rc));
        }
        Ok(Self { handle })
    }

    pub fn format(&self) -> DrawingFormat {
        let _ = enter_ctx();
        let raw = unsafe { sys::cadaver_doc_format(self.handle) };
        DrawingFormat::from(raw)
    }

    pub fn entity_count(&self) -> u64 {
        let _ = enter_ctx();
        unsafe { sys::cadaver_doc_entity_count(self.handle) }
    }

    #[doc(hidden)]
    pub fn raw_bytes(&self) -> Result<Vec<u8>> {
        self.bytes()
    }

    pub fn bytes(&self) -> Result<Vec<u8>> {
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_bytes(ctx, self.handle, ptr, len, needed)
        })
    }

    pub fn summary(&self) -> Result<Summary> {
        call_json(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_summary_json(ctx, self.handle, ptr, len, needed)
        })
    }

    pub fn audit(&self, fix: bool) -> Result<AuditReport> {
        call_json(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_audit_json(ctx, self.handle, fix, ptr, len, needed)
        })
    }

    #[doc(hidden)]
    pub fn query_bbox(&self, min: [f64; 3], max: [f64; 3]) -> Result<Vec<u64>> {
        self.query(min, max)
    }

    pub fn query(&self, min: [f64; 3], max: [f64; 3]) -> Result<Vec<u64>> {
        let ctx = enter_ctx();
        let mut needed: u64 = 0;
        let rc = unsafe {
            sys::cadaver_doc_query_bbox(
                ctx,
                self.handle,
                min[0],
                min[1],
                min[2],
                max[0],
                max[1],
                max[2],
                std::ptr::null_mut(),
                0,
                &mut needed,
            )
        };
        check_trap()?;
        match rc {
            sys::CADAVER_OK => return Ok(Vec::new()),
            sys::CADAVER_ERR_BUFFER_TOO_SMALL => {}
            other => return Err(status_err(ctx, other)),
        }
        let len = usize::try_from(needed)
            .map_err(|_| CadaverError::Internal("response size exceeds addressable memory".into()))?;
        let mut buf = vec![0u64; len];
        let rc2 = unsafe {
            sys::cadaver_doc_query_bbox(
                ctx,
                self.handle,
                min[0],
                min[1],
                min[2],
                max[0],
                max[1],
                max[2],
                buf.as_mut_ptr(),
                buf.len(),
                &mut needed,
            )
        };
        check_trap()?;
        if rc2 != sys::CADAVER_OK {
            return Err(status_err(ctx, rc2));
        }
        buf.truncate(needed as usize);
        Ok(buf)
    }

    pub fn diff(&self, other: &CadDocument, tolerance: f64) -> Result<DiffReport> {
        call_json(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_diff_json(ctx, self.handle, other.handle, tolerance, ptr, len, needed)
        })
    }

    pub fn entities(
        &self,
        kind_filter: Option<&str>,
        layer_filter: Option<&str>,
        offset: u64,
        limit: u64,
    ) -> Result<EntityList> {
        let (kp, kl) = slice_parts(kind_filter.unwrap_or("").as_bytes());
        let (lp, ll) = slice_parts(layer_filter.unwrap_or("").as_bytes());
        call_json(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_entities_json(
                ctx,
                self.handle,
                kp,
                kl,
                lp,
                ll,
                offset,
                limit,
                ptr,
                len,
                needed,
            )
        })
    }

    pub fn tables(&self) -> Result<Tables> {
        call_json(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_tables_json(ctx, self.handle, ptr, len, needed)
        })
    }

    #[doc(hidden)]
    pub fn save_as(&self, format: &str) -> Result<Vec<u8>> {
        self.save(format)
    }

    pub fn save(&self, format: &str) -> Result<Vec<u8>> {
        let (fp, fl) = slice_parts(format.as_bytes());
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_save_bytes(ctx, self.handle, fp, fl, ptr, len, needed)
        })
    }

    #[doc(hidden)]
    pub fn apply_edit(&mut self, op: &EditOp, selection: &EditSelection) -> Result<EditReport> {
        self.edit(op, selection)
    }

    pub fn edit(&mut self, op: &EditOp, selection: &EditSelection) -> Result<EditReport> {
        let ctx = enter_ctx();
        let payload = encode_edit_request(op, selection)?;
        let (op_ptr, op_len) = slice_parts(&payload);
        let mut buf = vec![0u8; 4096];
        let mut needed: u64 = 0;
        let rc = unsafe {
            sys::cadaver_doc_apply_edit(
                ctx,
                self.handle,
                op_ptr,
                op_len,
                buf.as_mut_ptr(),
                buf.len(),
                &mut needed,
            )
        };
        check_trap()?;
        let final_rc = if rc == sys::CADAVER_ERR_BUFFER_TOO_SMALL {
            buf.resize(needed as usize, 0);
            let rc2 = unsafe {
                sys::cadaver_doc_apply_edit(
                    ctx,
                    self.handle,
                    op_ptr,
                    op_len,
                    buf.as_mut_ptr(),
                    buf.len(),
                    &mut needed,
                )
            };
            check_trap()?;
            rc2
        } else {
            rc
        };
        if final_rc != sys::CADAVER_OK {
            return Err(status_err(ctx, final_rc));
        }
        buf.truncate(needed as usize);
        Ok(serde_json::from_slice(&buf)?)
    }

    #[doc(hidden)]
    pub fn render_svg(&self, width: u64, height: u64) -> Result<Vec<u8>> {
        self.svg(width, height)
    }

    pub fn svg(&self, width: u64, height: u64) -> Result<Vec<u8>> {
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_render_svg(ctx, self.handle, width, height, ptr, len, needed)
        })
    }

    #[doc(hidden)]
    pub fn render_pdf(&self, width: f64, height: f64) -> Result<Vec<u8>> {
        self.pdf(width, height)
    }

    pub fn pdf(&self, width: f64, height: f64) -> Result<Vec<u8>> {
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_render_pdf(ctx, self.handle, width, height, ptr, len, needed)
        })
    }

    #[doc(hidden)]
    pub fn render_png(&self, width: u32, height: u32, bg_rgba: u32) -> Result<Vec<u8>> {
        self.png(width, height, bg_rgba)
    }

    pub fn png(&self, width: u32, height: u32, bg_rgba: u32) -> Result<Vec<u8>> {
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_render_png(ctx, self.handle, width, height, bg_rgba, ptr, len, needed)
        })
    }

    pub fn gpu(&self, width: u32, height: u32, bg_rgba: u32) -> Result<Vec<u8>> {
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_gpu(ctx, self.handle, width, height, bg_rgba, ptr, len, needed)
        })
    }

    #[doc(hidden)]
    pub fn export_glb(&self) -> Result<Vec<u8>> {
        self.glb()
    }

    pub fn glb(&self) -> Result<Vec<u8>> {
        call_bytes(|ctx, ptr, len, needed| unsafe {
            sys::cadaver_doc_export_glb(ctx, self.handle, ptr, len, needed)
        })
    }
}

pub struct Reader<R> {
    source: R,
    dwg: bool,
}

impl<R: std::io::Read> Reader<R> {
    pub fn read(&mut self) -> Result<Drawing> {
        let mut bytes = Vec::new();
        self.source.read_to_end(&mut bytes)
            .map_err(|e| CadaverError::Parse(e.to_string()))?;
        let drawing = open(&bytes)?;
        if !matches!((self.dwg, drawing.format()),
            (true, DrawingFormat::Dwg) | (false, DrawingFormat::Dxf | DrawingFormat::BinaryDxf))
        {
            return Err(CadaverError::Parse("unexpected drawing format".into()));
        }
        Ok(drawing)
    }
}

pub struct DwgReader;

impl DwgReader {
    pub fn from_stream<R: std::io::Read>(source: R) -> Reader<R> {
        Reader { source, dwg: true }
    }

    pub fn from_bytes(bytes: &[u8]) -> Result<CadDocument> {
        CadDocument::open_bytes(bytes)
    }

    pub fn from_bytes_with_password(bytes: &[u8], password: &str) -> Result<CadDocument> {
        CadDocument::open_bytes_with_password(bytes, password)
    }
}

pub struct DxfReader;

impl DxfReader {
    pub fn from_reader<R: std::io::Read>(source: R) -> Result<Reader<R>> {
        Ok(Reader { source, dwg: false })
    }

    pub fn from_bytes(bytes: &[u8]) -> Result<CadDocument> {
        CadDocument::open_bytes(bytes)
    }
}

pub struct DwgWriter;

impl DwgWriter {
    pub fn to_bytes(doc: &CadDocument, version: DwgVersion) -> Result<Vec<u8>> {
        doc.save_as(version.as_format_str())
    }
}

pub struct DxfWriter;

impl DxfWriter {
    pub fn to_bytes(doc: &CadDocument, format: DxfFormat) -> Result<Vec<u8>> {
        doc.save_as(format.as_format_str())
    }
}

pub struct Recover;

impl Recover {
    pub fn from_bytes(bytes: &[u8]) -> Result<(CadDocument, serde_json::Value)> {
        Self::from_bytes_with_password(bytes, "")
    }

    pub fn from_bytes_with_password(
        bytes: &[u8],
        password: &str,
    ) -> Result<(CadDocument, serde_json::Value)> {
        let ctx = enter_ctx();
        let (dp, dl) = slice_parts(bytes);
        let (pp, pl) = slice_parts(password.as_bytes());
        let mut handle: u64 = 0;
        let mut needed: u64 = 0;
        let mut report_buf = vec![0u8; 4096];
        let rc = unsafe {
            sys::cadaver_recover_bytes(
                ctx,
                dp,
                dl,
                pp,
                pl,
                &mut handle,
                report_buf.as_mut_ptr(),
                report_buf.len(),
                &mut needed,
            )
        };
        check_trap()?;
        let final_rc = if rc == sys::CADAVER_ERR_BUFFER_TOO_SMALL {
            report_buf.resize(needed as usize, 0);
            let rc2 = unsafe {
                sys::cadaver_recover_bytes(
                    ctx,
                    dp,
                    dl,
                    pp,
                    pl,
                    &mut handle,
                    report_buf.as_mut_ptr(),
                    report_buf.len(),
                    &mut needed,
                )
            };
            check_trap()?;
            rc2
        } else {
            rc
        };
        if final_rc != sys::CADAVER_OK {
            return Err(status_err(ctx, final_rc));
        }
        report_buf.truncate(needed as usize);
        let report: serde_json::Value = serde_json::from_slice(&report_buf)?;
        Ok((CadDocument { handle }, report))
    }
}

pub fn version() -> Result<String> {
    let bytes = call_bytes(|_ctx, ptr, len, needed| unsafe {
        sys::cadaver_version(ptr, len, needed)
    })?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn convert_bytes(bytes: &[u8], password: &str, target_format: &str) -> Result<Vec<u8>> {
    let (dp, dl) = slice_parts(bytes);
    let (pp, pl) = slice_parts(password.as_bytes());
    let (fp, fl) = slice_parts(target_format.as_bytes());
    call_bytes(|ctx, ptr, len, needed| unsafe {
        sys::cadaver_convert_bytes(ctx, dp, dl, pp, pl, fp, fl, ptr, len, needed)
    })
}

pub fn patch_dwg_bytes(
    bytes: &[u8],
    password: &str,
    op: &EditOp,
    selection: &EditSelection,
) -> Result<Vec<u8>> {
    let payload = encode_edit_request(op, selection)?;
    let (dp, dl) = slice_parts(bytes);
    let (pp, pl) = slice_parts(password.as_bytes());
    let (op_ptr, op_len) = slice_parts(&payload);
    call_bytes(|ctx, ptr, len, needed| unsafe {
        sys::cadaver_patch_dwg_bytes(ctx, dp, dl, pp, pl, op_ptr, op_len, ptr, len, needed)
    })
}

pub fn build_draft_json(spec_json: &[u8]) -> Result<(Drawing, DraftResult)> {
    let ctx = enter_ctx();
    let (sp, sl) = slice_parts(spec_json);
    let mut handle: u64 = 0;
    let mut needed: u64 = 0;
    let rc = unsafe {
        sys::cadaver_build_draft_json(ctx, sp, sl, &mut handle, std::ptr::null_mut(), 0, &mut needed)
    };
    check_trap()?;
    match rc {
        sys::CADAVER_OK => return Ok((CadDocument { handle }, DraftResult { handles: Vec::new() })),
        sys::CADAVER_ERR_BUFFER_TOO_SMALL => {}
        other => return Err(status_err(ctx, other)),
    }
    let len = usize::try_from(needed)
        .map_err(|_| CadaverError::Internal("response size exceeds addressable memory".into()))?;
    let mut buf = vec![0u8; len];
    let rc2 = unsafe {
        sys::cadaver_build_draft_json(ctx, sp, sl, &mut handle, buf.as_mut_ptr(), buf.len(), &mut needed)
    };
    check_trap()?;
    if rc2 != sys::CADAVER_OK {
        return Err(status_err(ctx, rc2));
    }
    buf.truncate(needed as usize);
    let result: DraftResult = serde_json::from_slice(&buf)?;
    Ok((CadDocument { handle }, result))
}

pub fn thumbnail_bytes(bytes: &[u8]) -> Result<Thumbnail> {
    let ctx = enter_ctx();
    let (dp, dl) = slice_parts(bytes);
    let mut fmt_code: u8 = 0;
    let mut needed: u64 = 0;
    let rc = unsafe {
        sys::cadaver_thumbnail_bytes(
            ctx,
            dp,
            dl,
            &mut fmt_code,
            std::ptr::null_mut(),
            0,
            &mut needed,
        )
    };
    check_trap()?;
    match rc {
        sys::CADAVER_OK => {}
        sys::CADAVER_ERR_BUFFER_TOO_SMALL => {}
        other => return Err(status_err(ctx, other)),
    }
    let len = usize::try_from(needed)
        .map_err(|_| CadaverError::Internal("response size exceeds addressable memory".into()))?;
    let mut buf = vec![0u8; len];
    let rc2 = unsafe {
        sys::cadaver_thumbnail_bytes(
            ctx,
            dp,
            dl,
            &mut fmt_code,
            buf.as_mut_ptr(),
            buf.len(),
            &mut needed,
        )
    };
    check_trap()?;
    if rc2 != sys::CADAVER_OK {
        return Err(status_err(ctx, rc2));
    }
    buf.truncate(needed as usize);
    let format = match fmt_code {
        sys::CADAVER_THUMB_BMP => ThumbnailFormat::Bmp,
        sys::CADAVER_THUMB_PNG => ThumbnailFormat::Png,
        sys::CADAVER_THUMB_WMF => ThumbnailFormat::Wmf,
        _ => return Err(CadaverError::Unsupported("unknown thumbnail format".into())),
    };
    Ok(Thumbnail { format, data: buf })
}
