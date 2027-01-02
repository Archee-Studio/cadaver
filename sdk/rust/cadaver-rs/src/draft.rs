use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::{build_draft_json, CadaverError, Drawing, Result};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EntityStyle {
    pub layer: String,
    pub color_aci: i16,
    pub color_rgb: i32,
    pub line_weight: i16,
    pub line_type: String,
    pub invisible: bool,
    pub owner: String,
}

impl Default for EntityStyle {
    fn default() -> Self {
        Self {
            layer: String::from("0"),
            color_aci: 256,
            color_rgb: -1,
            line_weight: -1,
            line_type: String::new(),
            invisible: false,
            owner: String::new(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct PolyVertex {
    pub x: f64,
    pub y: f64,
    pub bulge: f64,
}

impl PolyVertex {
    pub fn new(x: f64, y: f64) -> Self {
        Self { x, y, bulge: 0.0 }
    }

    pub fn with_bulge(x: f64, y: f64, bulge: f64) -> Self {
        Self { x, y, bulge }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DimKind {
    Linear,
    Aligned,
    Diameter,
    Radius,
    Angular,
}

impl DimKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Linear => "linear",
            Self::Aligned => "aligned",
            Self::Diameter => "diameter",
            Self::Radius => "radius",
            Self::Angular => "angular",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct XDataTag {
    pub kind: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub real: f64,
    #[serde(default)]
    pub int_val: i64,
}

impl XDataTag {
    pub fn string(value: impl Into<String>) -> Self {
        Self {
            kind: String::from("str"),
            text: value.into(),
            real: 0.0,
            int_val: 0,
        }
    }

    pub fn layer(name: impl Into<String>) -> Self {
        Self {
            kind: String::from("layer"),
            text: name.into(),
            real: 0.0,
            int_val: 0,
        }
    }

    pub fn real(value: f64) -> Self {
        Self {
            kind: String::from("real"),
            text: String::new(),
            real: value,
            int_val: 0,
        }
    }

    pub fn int16(value: i16) -> Self {
        Self {
            kind: String::from("int16"),
            text: String::new(),
            real: 0.0,
            int_val: value as i64,
        }
    }

    pub fn int32(value: i32) -> Self {
        Self {
            kind: String::from("int32"),
            text: String::new(),
            real: 0.0,
            int_val: value as i64,
        }
    }

    pub fn handle(hex: impl Into<String>) -> Self {
        Self {
            kind: String::from("handle"),
            text: hex.into(),
            real: 0.0,
            int_val: 0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DraftOp {
    pub op: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub style: String,
    #[serde(default = "default_font")]
    pub font: String,
    #[serde(default = "default_layer")]
    pub layer: String,
    #[serde(default)]
    pub line_type: String,
    #[serde(default = "default_aci")]
    pub color_aci: i16,
    #[serde(default = "default_neg_one_i32")]
    pub color_rgb: i32,
    #[serde(default = "default_neg_one_i16")]
    pub line_weight: i16,
    #[serde(default = "default_true")]
    pub plottable: bool,
    #[serde(default)]
    pub invisible: bool,
    #[serde(default)]
    pub owner: String,
    #[serde(default)]
    pub closed: bool,
    #[serde(default)]
    pub is_solid: bool,
    #[serde(default)]
    pub p1: Vec<f64>,
    #[serde(default)]
    pub p2: Vec<f64>,
    #[serde(default)]
    pub p3: Vec<f64>,
    #[serde(default)]
    pub p4: Vec<f64>,
    #[serde(default)]
    pub has_text_pos: bool,
    #[serde(default)]
    pub radius: f64,
    #[serde(default = "default_one")]
    pub ratio: f64,
    #[serde(default)]
    pub start: f64,
    #[serde(default)]
    pub end: f64,
    #[serde(default = "default_one")]
    pub height: f64,
    #[serde(default)]
    pub width: f64,
    #[serde(default = "default_one")]
    pub width_factor: f64,
    #[serde(default = "default_one")]
    pub scale: f64,
    #[serde(default)]
    pub rotation: f64,
    #[serde(default)]
    pub halign: i16,
    #[serde(default)]
    pub valign: i16,
    #[serde(default = "default_attach")]
    pub attachment: i16,
    #[serde(default = "default_attach")]
    pub drawing_dir: i16,
    #[serde(default)]
    pub insunits: i16,
    #[serde(default = "default_dim_kind")]
    pub dim_kind: String,
    #[serde(default)]
    pub vertices: Vec<PolyVertex>,
    #[serde(default)]
    pub loops: Vec<Vec<PolyVertex>>,
    #[serde(default)]
    pub points: Vec<Vec<f64>>,
    #[serde(default)]
    pub dashes: Vec<f64>,
    #[serde(default)]
    pub tags: Vec<XDataTag>,
    #[serde(default = "default_neg_one_i64")]
    pub target_index: i64,
    #[serde(default)]
    pub target_handle: String,
}

impl Default for DraftOp {
    fn default() -> Self {
        Self {
            op: String::new(),
            name: String::new(),
            description: String::new(),
            text: String::new(),
            style: String::new(),
            font: default_font(),
            layer: default_layer(),
            line_type: String::new(),
            color_aci: 256,
            color_rgb: -1,
            line_weight: -1,
            plottable: true,
            invisible: false,
            owner: String::new(),
            closed: false,
            is_solid: false,
            p1: Vec::new(),
            p2: Vec::new(),
            p3: Vec::new(),
            p4: Vec::new(),
            has_text_pos: false,
            radius: 0.0,
            ratio: 1.0,
            start: 0.0,
            end: 0.0,
            height: 1.0,
            width: 0.0,
            width_factor: 1.0,
            scale: 1.0,
            rotation: 0.0,
            halign: 0,
            valign: 0,
            attachment: 1,
            drawing_dir: 1,
            insunits: 0,
            dim_kind: default_dim_kind(),
            vertices: Vec::new(),
            loops: Vec::new(),
            points: Vec::new(),
            dashes: Vec::new(),
            tags: Vec::new(),
            target_index: -1,
            target_handle: String::new(),
        }
    }
}

fn default_font() -> String {
    String::from("txt")
}

fn default_layer() -> String {
    String::from("0")
}

fn default_aci() -> i16 {
    256
}

fn default_neg_one_i32() -> i32 {
    -1
}

fn default_neg_one_i16() -> i16 {
    -1
}

fn default_neg_one_i64() -> i64 {
    -1
}

fn default_true() -> bool {
    true
}

fn default_one() -> f64 {
    1.0
}

fn default_attach() -> i16 {
    1
}

fn default_dim_kind() -> String {
    String::from("linear")
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DraftResult {
    pub handles: Vec<String>,
}

#[derive(Debug)]
pub struct Draft {
    ops: Vec<DraftOp>,
    next_handle: u64,
    layers: HashMap<String, u64>,
    linetypes: HashMap<String, u64>,
    styles: HashMap<String, u64>,
    blocks: HashMap<String, u64>,
}

impl Default for Draft {
    fn default() -> Self {
        Self::new()
    }
}

impl Draft {
    pub fn new() -> Self {
        Self {
            ops: Vec::new(),
            next_handle: 0x100,
            layers: HashMap::new(),
            linetypes: HashMap::new(),
            styles: HashMap::new(),
            blocks: HashMap::new(),
        }
    }

    fn alloc_handle(&mut self) -> u64 {
        let h = self.next_handle;
        self.next_handle += 1;
        h
    }

    fn apply_style(op: &mut DraftOp, style: EntityStyle) {
        op.layer = style.layer;
        op.color_aci = style.color_aci;
        op.color_rgb = style.color_rgb;
        op.line_weight = style.line_weight;
        op.line_type = style.line_type;
        op.invisible = style.invisible;
        op.owner = style.owner;
    }

    pub fn units(&mut self, insunits: i16) -> &mut Self {
        self.ops.push(DraftOp {
            op: String::from("units"),
            insunits,
            ..Default::default()
        });
        self
    }

    pub fn paper_limits(&mut self, width: f64, height: f64) -> Result<&mut Self> {
        positive(width)?;
        positive(height)?;
        self.ops.push(DraftOp {
            op: String::from("paper_limits"),
            width,
            height,
            ..Default::default()
        });
        Ok(self)
    }

    pub fn linetype(&mut self, name: &str, description: &str, dashes: &[f64]) -> Result<u64> {
        if name.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty linetype name".into()));
        }
        if dashes.iter().any(|d| !d.is_finite()) {
            return Err(CadaverError::InvalidArg("expected finite linetype dashes".into()));
        }
        let key = name.to_ascii_uppercase();
        let h = *self.linetypes.entry(key).or_insert_with(|| {
            let id = self.next_handle;
            self.next_handle += 1;
            id
        });
        self.ops.push(DraftOp {
            op: String::from("linetype"),
            name: name.into(),
            description: description.into(),
            dashes: dashes.to_vec(),
            ..Default::default()
        });
        Ok(h)
    }

    pub fn layer(
        &mut self,
        name: &str,
        color_aci: i16,
        color_rgb: i32,
        line_type: &str,
        line_weight: i16,
        plottable: bool,
    ) -> Result<u64> {
        if name.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty layer name".into()));
        }
        let key = name.to_ascii_uppercase();
        let h = *self.layers.entry(key).or_insert_with(|| {
            let id = self.next_handle;
            self.next_handle += 1;
            id
        });
        self.ops.push(DraftOp {
            op: String::from("layer"),
            name: name.into(),
            color_aci,
            color_rgb,
            line_type: line_type.into(),
            line_weight,
            plottable,
            ..Default::default()
        });
        Ok(h)
    }

    pub fn style(&mut self, name: &str, font: &str, height: f64, width_factor: f64) -> Result<u64> {
        if name.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty style name".into()));
        }
        if !height.is_finite() || height < 0.0 {
            return Err(CadaverError::InvalidArg("expected non-negative height".into()));
        }
        positive(width_factor)?;
        let key = name.to_ascii_uppercase();
        let h = *self.styles.entry(key).or_insert_with(|| {
            let id = self.next_handle;
            self.next_handle += 1;
            id
        });
        self.ops.push(DraftOp {
            op: String::from("style"),
            name: name.into(),
            font: font.into(),
            height,
            width_factor,
            ..Default::default()
        });
        Ok(h)
    }

    pub fn begin_block(&mut self, name: &str, base: [f64; 3]) -> Result<u64> {
        if name.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty block name".into()));
        }
        let base = point(base)?;
        let key = name.to_ascii_uppercase();
        let h = *self.blocks.entry(key).or_insert_with(|| {
            let id = self.next_handle;
            self.next_handle += 3;
            id
        });
        self.ops.push(DraftOp {
            op: String::from("block"),
            name: name.into(),
            p1: base.to_vec(),
            ..Default::default()
        });
        Ok(h)
    }

    pub fn end_block(&mut self) -> &mut Self {
        self.ops.push(DraftOp {
            op: String::from("end_block"),
            ..Default::default()
        });
        self
    }

    pub fn point(&mut self, at: [f64; 3]) -> Result<u64> {
        self.point_styled(at, EntityStyle::default())
    }

    pub fn point_styled(&mut self, at: [f64; 3], style: EntityStyle) -> Result<u64> {
        let p = point(at)?;
        let mut op = DraftOp {
            op: String::from("point"),
            p1: p.to_vec(),
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn line(&mut self, start: [f64; 3], end: [f64; 3]) -> Result<u64> {
        self.line_styled(start, end, EntityStyle::default())
    }

    pub fn line_styled(&mut self, start: [f64; 3], end: [f64; 3], style: EntityStyle) -> Result<u64> {
        let a = point(start)?;
        let b = point(end)?;
        let mut op = DraftOp {
            op: String::from("line"),
            p1: a.to_vec(),
            p2: b.to_vec(),
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn circle(&mut self, center: [f64; 3], radius: f64) -> Result<u64> {
        self.circle_styled(center, radius, EntityStyle::default())
    }

    pub fn circle_styled(&mut self, center: [f64; 3], radius: f64, style: EntityStyle) -> Result<u64> {
        let c = point(center)?;
        let r = positive(radius)?;
        let mut op = DraftOp {
            op: String::from("circle"),
            p1: c.to_vec(),
            radius: r,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn arc(&mut self, center: [f64; 3], radius: f64, degrees: [f64; 2]) -> Result<u64> {
        self.arc_styled(center, radius, degrees, EntityStyle::default())
    }

    pub fn arc_styled(
        &mut self,
        center: [f64; 3],
        radius: f64,
        degrees: [f64; 2],
        style: EntityStyle,
    ) -> Result<u64> {
        let c = point(center)?;
        let r = positive(radius)?;
        let [a, b] = degrees;
        if !a.is_finite() || !b.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite angles".into()));
        }
        let mut op = DraftOp {
            op: String::from("arc"),
            p1: c.to_vec(),
            radius: r,
            start: a,
            end: b,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn text(&mut self, at: [f64; 3], height: f64, text: &str) -> Result<u64> {
        self.text_styled(at, height, text, 0.0, 0, 0, "Standard", EntityStyle::default())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn text_styled(
        &mut self,
        at: [f64; 3],
        height: f64,
        text: &str,
        rotation_deg: f64,
        halign: i16,
        valign: i16,
        text_style: &str,
        style: EntityStyle,
    ) -> Result<u64> {
        if text.is_empty() || !text.is_ascii() || text.chars().any(char::is_control) {
            return Err(CadaverError::InvalidArg(
                "expected one printable ASCII line".into(),
            ));
        }
        let p = point(at)?;
        let h = positive(height)?;
        if !rotation_deg.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite rotation".into()));
        }
        let mut op = DraftOp {
            op: String::from("text"),
            p1: p.to_vec(),
            height: h,
            text: text.into(),
            rotation: rotation_deg,
            halign,
            valign,
            style: text_style.into(),
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn lwpolyline(
        &mut self,
        vertices: &[PolyVertex],
        closed: bool,
        const_width: f64,
        style: EntityStyle,
    ) -> Result<u64> {
        if vertices.len() < 2 {
            return Err(CadaverError::InvalidArg("lwpolyline requires at least 2 vertices".into()));
        }
        if !const_width.is_finite() || const_width < 0.0 {
            return Err(CadaverError::InvalidArg("expected non-negative width".into()));
        }
        if vertices
            .iter()
            .any(|v| !v.x.is_finite() || !v.y.is_finite() || !v.bulge.is_finite())
        {
            return Err(CadaverError::InvalidArg("expected finite vertex".into()));
        }
        let mut op = DraftOp {
            op: String::from("lwpolyline"),
            vertices: vertices.to_vec(),
            closed,
            width: const_width,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn ellipse(
        &mut self,
        center: [f64; 3],
        major: [f64; 3],
        ratio: f64,
        start_param: f64,
        end_param: f64,
        style: EntityStyle,
    ) -> Result<u64> {
        let c = point(center)?;
        let m = point(major)?;
        if !ratio.is_finite() || ratio <= 0.0 || ratio > 1.0 {
            return Err(CadaverError::InvalidArg("ellipse ratio must be in (0, 1]".into()));
        }
        if !start_param.is_finite() || !end_param.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite parameters".into()));
        }
        let mut op = DraftOp {
            op: String::from("ellipse"),
            p1: c.to_vec(),
            p2: m.to_vec(),
            ratio,
            start: start_param,
            end: end_param,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn mtext(
        &mut self,
        at: [f64; 3],
        text: &str,
        height: f64,
        width: f64,
        attachment: i16,
        drawing_dir: i16,
        rotation_deg: f64,
        text_style: &str,
        style: EntityStyle,
    ) -> Result<u64> {
        if text.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty mtext".into()));
        }
        let p = point(at)?;
        let h = positive(height)?;
        if !width.is_finite() || width < 0.0 {
            return Err(CadaverError::InvalidArg("expected non-negative width".into()));
        }
        if !rotation_deg.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite rotation".into()));
        }
        let mut op = DraftOp {
            op: String::from("mtext"),
            p1: p.to_vec(),
            text: text.into(),
            height: h,
            width,
            attachment,
            drawing_dir,
            rotation: rotation_deg,
            style: text_style.into(),
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn solid(
        &mut self,
        c1: [f64; 3],
        c2: [f64; 3],
        c3: [f64; 3],
        c4: [f64; 3],
        style: EntityStyle,
    ) -> Result<u64> {
        let mut op = DraftOp {
            op: String::from("solid"),
            p1: point(c1)?.to_vec(),
            p2: point(c2)?.to_vec(),
            p3: point(c3)?.to_vec(),
            p4: point(c4)?.to_vec(),
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn hatch(
        &mut self,
        pattern_name: &str,
        is_solid: bool,
        scale: f64,
        angle_deg: f64,
        loops: Vec<Vec<PolyVertex>>,
        style: EntityStyle,
    ) -> Result<u64> {
        if loops.is_empty() || loops.iter().any(|l| l.len() < 3) {
            return Err(CadaverError::InvalidArg("hatch requires loops with at least 3 vertices".into()));
        }
        if !is_solid {
            positive(scale)?;
            if !angle_deg.is_finite() {
                return Err(CadaverError::InvalidArg("expected finite angle".into()));
            }
        }
        let mut op = DraftOp {
            op: String::from("hatch"),
            name: pattern_name.into(),
            is_solid,
            scale,
            rotation: angle_deg,
            loops,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn dimension(
        &mut self,
        kind: DimKind,
        p1: [f64; 3],
        p2: [f64; 3],
        p3: [f64; 3],
        text_pos: Option<[f64; 3]>,
        text_override: &str,
        dim_style: &str,
        rotation_deg: f64,
        style: EntityStyle,
    ) -> Result<u64> {
        if !rotation_deg.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite rotation".into()));
        }
        let (has_text_pos, p4) = match text_pos {
            Some(t) => (true, point(t)?.to_vec()),
            None => (false, Vec::new()),
        };
        let mut op = DraftOp {
            op: String::from("dimension"),
            dim_kind: kind.as_str().into(),
            p1: point(p1)?.to_vec(),
            p2: point(p2)?.to_vec(),
            p3: point(p3)?.to_vec(),
            p4,
            has_text_pos,
            text: text_override.into(),
            style: dim_style.into(),
            rotation: rotation_deg,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn leader(
        &mut self,
        points: &[[f64; 3]],
        annotation_handle: Option<u64>,
        annotation_text: &str,
        text_height: f64,
        style: EntityStyle,
    ) -> Result<u64> {
        if points.len() < 2 {
            return Err(CadaverError::InvalidArg("leader requires at least 2 vertices".into()));
        }
        let pts: Vec<Vec<f64>> = points
            .iter()
            .map(|p| Ok(point(*p)?.to_vec()))
            .collect::<Result<_>>()?;
        let target_handle = annotation_handle.map(|h| format!("{h:X}")).unwrap_or_default();
        if annotation_handle.is_none() && !annotation_text.is_empty() {
            let _ = self.alloc_handle();
        }
        let mut op = DraftOp {
            op: String::from("leader"),
            points: pts,
            target_handle,
            text: annotation_text.into(),
            height: if text_height > 0.0 { text_height } else { 2.5 },
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn insert(
        &mut self,
        block_name: &str,
        at: [f64; 3],
        scale: [f64; 3],
        rotation_deg: f64,
        style: EntityStyle,
    ) -> Result<u64> {
        if block_name.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty block name".into()));
        }
        let s = point(scale)?;
        if s[0] == 0.0 || s[1] == 0.0 || s[2] == 0.0 {
            return Err(CadaverError::InvalidArg("insert scale must be non-zero".into()));
        }
        if !rotation_deg.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite rotation".into()));
        }
        let mut op = DraftOp {
            op: String::from("insert"),
            name: block_name.into(),
            p1: point(at)?.to_vec(),
            p2: s.to_vec(),
            rotation: rotation_deg,
            ..Default::default()
        };
        Self::apply_style(&mut op, style);
        self.ops.push(op);
        Ok(self.alloc_handle())
    }

    pub fn xdata(&mut self, handle: u64, app_name: &str, tags: Vec<XDataTag>) -> Result<()> {
        if handle == 0 {
            return Err(CadaverError::InvalidArg("invalid handle for xdata".into()));
        }
        if app_name.is_empty() {
            return Err(CadaverError::InvalidArg("expected non-empty xdata app name".into()));
        }
        self.ops.push(DraftOp {
            op: String::from("xdata"),
            target_handle: format!("{handle:X}"),
            name: app_name.into(),
            tags,
            ..Default::default()
        });
        Ok(())
    }

    pub fn finish_with_handles(self) -> Result<(Drawing, DraftResult)> {
        let spec = serde_json::to_vec(&self.ops)?;
        build_draft_json(&spec)
    }

    pub fn finish(self) -> Result<Drawing> {
        Ok(self.finish_with_handles()?.0)
    }
}

fn point(at: [f64; 3]) -> Result<[f64; 3]> {
    if at.iter().all(|n| n.is_finite()) {
        Ok(at)
    } else {
        Err(CadaverError::InvalidArg("expected a finite point".into()))
    }
}

fn positive(value: f64) -> Result<f64> {
    if value.is_finite() && value > 0.0 {
        Ok(value)
    } else {
        Err(CadaverError::InvalidArg(
            "expected a positive length".into(),
        ))
    }
}
