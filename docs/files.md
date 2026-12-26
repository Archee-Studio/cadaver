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
