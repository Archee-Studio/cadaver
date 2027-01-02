# Cadaver

Read, change and plot DWG or DXF in memory. Install Blood 0.0.30 or point `CADAVER_LIB_DIR` at the matching unpacked [C library](https://github.com/Archee-Studio/cadaver/releases).

```rust
use cadaver_rs::{open, Draft, EditOp, EditSelection};

fn main() -> cadaver_rs::Result<()> {
    let mut draft = Draft::new();
    let bore = draft.circle([0.; 3], 10.)?;
    draft.line([0.; 3], [40., 0., 0.])?;
    let mut drawing = draft.finish()?;
    let selected = EditSelection::Handles(vec![format!("{bore:X}")]);
    drawing.edit(&EditOp::Move { dx: 4., dy: 0., dz: 0. }, &selected)?;
    let saved = drawing.save("dwg-ac32")?;
    let copy = open(&saved)?;
    assert_eq!(copy.entity_count(), 2);
    assert!(copy.audit(false)?.clean);
    Ok(())
}
```

`open` accepts file bytes. Use `query` for numeric handles, `entities` for records and `png` for a preview. Keep the original and check the [format limits](https://github.com/Archee-Studio/cadaver/blob/main/docs/io/files.md) before converting.
