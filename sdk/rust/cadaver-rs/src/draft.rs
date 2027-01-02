use crate::{open, CadaverError, Drawing, Result};

#[derive(Default, Debug)]
pub struct Draft {
    body: String,
    count: u64,
}

impl Draft {
    pub fn new() -> Self {
        Self::default()
    }

    fn add(&mut self, kind: &str, at: [f64; 3], extra: String) -> Result<u64> {
        let [x, y, z] = point(at)?;
        let class = match kind {
            "LINE" => "AcDbLine",
            "POINT" => "AcDbPoint",
            "CIRCLE" | "ARC" => "AcDbCircle",
            "TEXT" => "AcDbText",
            _ => return Err(CadaverError::Unsupported(kind.into())),
        };
        let handle = self.count + 0x100;
        self.body.push_str(&format!(
            "0\n{kind}\n5\n{handle:X}\n100\nAcDbEntity\n8\n0\n100\n{class}\n10\n{x}\n20\n{y}\n30\n{z}\n{extra}"
        ));
        self.count += 1;
        Ok(handle)
    }

    pub fn point(&mut self, at: [f64; 3]) -> Result<u64> {
        self.add("POINT", at, String::new())
    }

    pub fn line(&mut self, start: [f64; 3], end: [f64; 3]) -> Result<u64> {
        let [x, y, z] = point(end)?;
        self.add("LINE", start, format!("11\n{x}\n21\n{y}\n31\n{z}\n"))
    }

    pub fn circle(&mut self, center: [f64; 3], radius: f64) -> Result<u64> {
        self.add("CIRCLE", center, format!("40\n{}\n", positive(radius)?))
    }

    pub fn arc(&mut self, center: [f64; 3], radius: f64, degrees: [f64; 2]) -> Result<u64> {
        let [a, b] = degrees;
        if !a.is_finite() || !b.is_finite() {
            return Err(CadaverError::InvalidArg("expected finite angles".into()));
        }
        self.add(
            "ARC",
            center,
            format!("40\n{}\n100\nAcDbArc\n50\n{a}\n51\n{b}\n", positive(radius)?),
        )
    }

    pub fn text(&mut self, at: [f64; 3], height: f64, text: &str) -> Result<u64> {
        if text.is_empty() || !text.is_ascii() || text.chars().any(char::is_control) {
            return Err(CadaverError::InvalidArg(
                "expected one printable ASCII line".into(),
            ));
        }
        self.add(
            "TEXT",
            at,
            format!("40\n{}\n1\n{text}\n100\nAcDbText\n", positive(height)?),
        )
    }

    pub fn finish(self) -> Result<Drawing> {
        let bytes = format!(
            "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$HANDSEED\n5\n{:X}\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n{}0\nENDSEC\n0\nEOF\n",
            self.count + 0x100, self.body
        );
        let doc = open(bytes.as_bytes())?;
        if doc.entity_count() != self.count {
            return Err(CadaverError::Parse("incomplete draft".into()));
        }
        Ok(doc)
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
