#![allow(non_camel_case_types)]

use std::ffi::c_char;

pub const CADAVER_OK: i32 = 0;
pub const CADAVER_ERR_BUFFER_TOO_SMALL: i32 = 1;
pub const CADAVER_ERR_INVALID_ARG: i32 = 2;
pub const CADAVER_ERR_PARSE: i32 = 3;
pub const CADAVER_ERR_UNSUPPORTED: i32 = 4;
pub const CADAVER_ERR_INTERNAL: i32 = 5;

pub const CADAVER_FMT_UNKNOWN: u8 = 0;
pub const CADAVER_FMT_DWG: u8 = 1;
pub const CADAVER_FMT_DXF: u8 = 2;
pub const CADAVER_FMT_DXF_BINARY: u8 = 3;

pub const CADAVER_THUMB_NONE: u8 = 0;
pub const CADAVER_THUMB_BMP: u8 = 1;
pub const CADAVER_THUMB_PNG: u8 = 2;
pub const CADAVER_THUMB_WMF: u8 = 3;

extern "C" {
    pub fn cadaver_rt_thread_enter() -> i32;
    pub fn cadaver_rt_thread_leave();
    pub fn cadaver_rt_last_trap_code() -> i32;
    pub fn cadaver_rt_last_trap_msg() -> *const c_char;

    pub fn cadaver_version(
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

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

    pub fn cadaver_recover_bytes(
        ctx: u64,
        data_ptr: *const u8,
        data_len: usize,
        password_ptr: *const u8,
        password_len: usize,
        out_doc: *mut u64,
        out_report_ptr: *mut u8,
        out_report_len: usize,
        report_needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_free(doc: u64);

    pub fn cadaver_doc_clone(ctx: u64, doc: u64, out_doc: *mut u64) -> i32;

    pub fn cadaver_doc_format(doc: u64) -> u8;

    pub fn cadaver_doc_entity_count(doc: u64) -> u64;

    pub fn cadaver_doc_bytes(
        ctx: u64,
        doc: u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_summary_json(
        ctx: u64,
        doc: u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_audit_json(
        ctx: u64,
        doc: u64,
        fix: bool,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_query_bbox(
        ctx: u64,
        doc: u64,
        min_x: f64,
        min_y: f64,
        min_z: f64,
        max_x: f64,
        max_y: f64,
        max_z: f64,
        out_handles_ptr: *mut u64,
        out_handles_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_diff_json(
        ctx: u64,
        doc_a: u64,
        doc_b: u64,
        tol: f64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_thumbnail_bytes(
        ctx: u64,
        data_ptr: *const u8,
        data_len: usize,
        out_fmt: *mut u8,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_entities_json(
        ctx: u64,
        doc: u64,
        kind_filter_ptr: *const u8,
        kind_filter_len: usize,
        layer_filter_ptr: *const u8,
        layer_filter_len: usize,
        offset: u64,
        limit: u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_tables_json(
        ctx: u64,
        doc: u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_save_bytes(
        ctx: u64,
        doc: u64,
        format_ptr: *const u8,
        format_len: usize,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_convert_bytes(
        ctx: u64,
        data_ptr: *const u8,
        data_len: usize,
        password_ptr: *const u8,
        password_len: usize,
        format_ptr: *const u8,
        format_len: usize,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_apply_edit(
        ctx: u64,
        doc: u64,
        op_json_ptr: *const u8,
        op_json_len: usize,
        out_report_ptr: *mut u8,
        out_report_len: usize,
        report_needed: *mut u64,
    ) -> i32;

    pub fn cadaver_patch_dwg_bytes(
        ctx: u64,
        data_ptr: *const u8,
        data_len: usize,
        password_ptr: *const u8,
        password_len: usize,
        op_json_ptr: *const u8,
        op_json_len: usize,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_render_svg(
        ctx: u64,
        doc: u64,
        width: u64,
        height: u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_render_pdf(
        ctx: u64,
        doc: u64,
        width: f64,
        height: f64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_render_png(
        ctx: u64,
        doc: u64,
        width: u32,
        height: u32,
        bg_rgba: u32,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_gpu(
        ctx: u64,
        doc: u64,
        width: u32,
        height: u32,
        bg_rgba: u32,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_export_glb(
        ctx: u64,
        doc: u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_build_draft_json(
        ctx: u64,
        spec_json_ptr: *const u8,
        spec_json_len: usize,
        out_doc: *mut u64,
        out_handles_ptr: *mut u8,
        out_handles_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_geom2d_json(
        ctx: u64,
        request_json_ptr: *const u8,
        request_json_len: usize,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_doc_run_lisp(
        ctx: u64,
        doc: u64,
        request_json_ptr: *const u8,
        request_json_len: usize,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;

    pub fn cadaver_run_lisp_json(
        ctx: u64,
        data_ptr: *const u8,
        data_len: usize,
        request_json_ptr: *const u8,
        request_json_len: usize,
        out_doc: *mut u64,
        out_ptr: *mut u8,
        out_len: usize,
        needed: *mut u64,
    ) -> i32;
}
