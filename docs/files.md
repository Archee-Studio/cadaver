# Files

| Format | Versions we mean to read and write |
| --- | --- |
| DWG | R12, and R13 to R2018 |
| DXF | R12 to R2018, text and binary |

- Opening a drawing and saving it changes nothing a person could see.
- A change touches only what was asked.
- A record Vellum does not know is kept as bytes and written back in place.
- Every length and count in a file is checked against the file before it is used.
- A broken drawing opens as far as it can, with a list of what was lost.
- When a file and its written specification disagree, the file made by the original program wins, and the reason goes in this folder.

## Editing and inspection

An R2018 DWG batch accepts one operation per handle. Combine translation, indexed color, layer handle and supported text or rotation changes in that operation. Text replacement requires R2010 or newer. MTEXT rotation is in the XY plane. Ambiguous framed and background layouts can be refused.

The object reader keeps raw spans alongside decoded evaluation graphs, linear, rotation, flip and visibility parameters, and simple associative actions and networks. Graph ordering rejects cycles, duplicate IDs and missing endpoints. It does not solve geometric constraints. Actions with value parameters retain their raw span.

The R2018 named object writer accepts groups, XRecords, scales, plot settings, image definitions, sort order tables and wipeout variables. Use it for new objects. It cannot yet rebuild every object dictionary.

The CLI reads binary DXF and writes it with the `dxf-binary` conversion target. Extended entity serialization covers the fields in the model. Complex leader contexts, table styles, mesh edges and multiline formatting can contain additional data.
