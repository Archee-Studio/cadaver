use serde::{Deserialize, Serialize};

use crate::{check_trap, enter_ctx, slice_parts, status_err, sys, CadaverError, CadDocument, Drawing, Result};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum LispMode {
    #[default]
    Lisp,
    Script,
}

impl LispMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Lisp => "lisp",
            Self::Script => "script",
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct LispOptions {
    pub mode: LispMode,
    pub name: Option<String>,
    pub dry_run: bool,
    pub format: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LispResult {
    pub result: String,
    pub output: String,
    pub entities: u64,
    pub layers: u64,
    pub created: u64,
    pub modified: u64,
    pub deleted: u64,
    pub dirty: bool,
    pub commands_run: u64,
    pub audit_ran: bool,
    pub audit_errors: u64,
    pub audit_warnings: u64,
    pub audit_fixes: u64,
    pub save_requested: bool,
    pub save_path: String,
    pub save_version: String,
    pub errors: Vec<String>,
    pub format: String,
}

#[derive(Debug, Serialize)]
struct LispRequestWire<'a> {
    code: &'a str,
    mode: &'static str,
    name: &'a str,
    dry_run: bool,
    format: &'a str,
}

fn encode_request(code: &str, options: &LispOptions) -> Result<Vec<u8>> {
    let wire = LispRequestWire {
        code,
        mode: options.mode.as_str(),
        name: options.name.as_deref().unwrap_or(""),
        dry_run: options.dry_run,
        format: options.format.as_deref().unwrap_or(""),
    };
    Ok(serde_json::to_vec(&wire)?)
}

fn run_doc_lisp_raw(handle: u64, request_json: &[u8]) -> Result<Vec<u8>> {
    let ctx = enter_ctx();
    let (rp, rl) = slice_parts(request_json);
    let mut buf = vec![0u8; 65536];
    let mut needed: u64 = 0;
    let rc = unsafe {
        sys::cadaver_doc_run_lisp(ctx, handle, rp, rl, buf.as_mut_ptr(), buf.len(), &mut needed)
    };
    check_trap()?;
    let final_rc = if rc == sys::CADAVER_ERR_BUFFER_TOO_SMALL {
        let len = usize::try_from(needed)
            .map_err(|_| CadaverError::Internal("response size exceeds addressable memory".into()))?;
        buf.resize(len, 0);
        let rc2 = unsafe {
            sys::cadaver_doc_run_lisp(ctx, handle, rp, rl, buf.as_mut_ptr(), buf.len(), &mut needed)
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
    Ok(buf)
}

pub fn run_lisp_json(data: &[u8], request_json: &[u8]) -> Result<(Option<Drawing>, Vec<u8>)> {
    let ctx = enter_ctx();
    let (dp, dl) = slice_parts(data);
    let (rp, rl) = slice_parts(request_json);
    let mut out_doc: u64 = 0;
    let mut buf = vec![0u8; 65536];
    let mut needed: u64 = 0;
    let rc = unsafe {
        sys::cadaver_run_lisp_json(
            ctx,
            dp,
            dl,
            rp,
            rl,
            &mut out_doc,
            buf.as_mut_ptr(),
            buf.len(),
            &mut needed,
        )
    };
    check_trap()?;
    let final_rc = if rc == sys::CADAVER_ERR_BUFFER_TOO_SMALL {
        let len = usize::try_from(needed)
            .map_err(|_| CadaverError::Internal("response size exceeds addressable memory".into()))?;
        buf.resize(len, 0);
        let rc2 = unsafe {
            sys::cadaver_run_lisp_json(
                ctx,
                dp,
                dl,
                rp,
                rl,
                &mut out_doc,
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
    let doc = if out_doc != 0 {
        Some(CadDocument { handle: out_doc })
    } else {
        None
    };
    Ok((doc, buf))
}

pub fn run_lisp_with(
    data: Option<&[u8]>,
    code: &str,
    options: &LispOptions,
) -> Result<(Option<Drawing>, LispResult)> {
    let payload = encode_request(code, options)?;
    let (doc, raw) = run_lisp_json(data.unwrap_or(&[]), &payload)?;
    let result: LispResult = serde_json::from_slice(&raw)?;
    Ok((doc, result))
}

pub fn run_lisp(data: Option<&[u8]>, code: &str) -> Result<(Drawing, LispResult)> {
    let (doc, result) = run_lisp_with(data, code, &LispOptions::default())?;
    let doc = doc.ok_or_else(|| CadaverError::Internal("missing output document".into()))?;
    Ok((doc, result))
}

pub fn run_script(data: Option<&[u8]>, script: &str) -> Result<(Drawing, LispResult)> {
    let options = LispOptions {
        mode: LispMode::Script,
        ..LispOptions::default()
    };
    let (doc, result) = run_lisp_with(data, script, &options)?;
    let doc = doc.ok_or_else(|| CadaverError::Internal("missing output document".into()))?;
    Ok((doc, result))
}

impl CadDocument {
    pub fn run_lisp(&mut self, code: &str) -> Result<LispResult> {
        self.run_lisp_with(code, &LispOptions::default())
    }

    pub fn run_script(&mut self, script: &str) -> Result<LispResult> {
        self.run_lisp_with(
            script,
            &LispOptions {
                mode: LispMode::Script,
                ..LispOptions::default()
            },
        )
    }

    pub fn preview_lisp(&self, code: &str) -> Result<LispResult> {
        let payload = encode_request(
            code,
            &LispOptions {
                dry_run: true,
                ..LispOptions::default()
            },
        )?;
        let raw = run_doc_lisp_raw(self.handle, &payload)?;
        Ok(serde_json::from_slice(&raw)?)
    }

    pub fn preview_script(&self, script: &str) -> Result<LispResult> {
        let payload = encode_request(
            script,
            &LispOptions {
                mode: LispMode::Script,
                dry_run: true,
                ..LispOptions::default()
            },
        )?;
        let raw = run_doc_lisp_raw(self.handle, &payload)?;
        Ok(serde_json::from_slice(&raw)?)
    }

    pub fn run_lisp_with(&mut self, code: &str, options: &LispOptions) -> Result<LispResult> {
        let payload = encode_request(code, options)?;
        let raw = run_doc_lisp_raw(self.handle, &payload)?;
        Ok(serde_json::from_slice(&raw)?)
    }
}
