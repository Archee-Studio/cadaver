# Port

Vellum starts as a port of [acadrust](https://github.com/hakanaktt/acadrust), a Rust library by Hakan Seven and its contributors. The whole library moves to Blood.

## Order

1. `bits`, then the parts of a DWG file.
2. `model`, from the `records` tables.
3. Reading DWG, newest version first.
4. Writing DWG.
5. DXF both ways.
6. `solid`, `plot` and `edit`.

## Proof

- Vellum and acadrust read the same drawings, and every record has to match.
- Numbers match bit for bit.
- Damaged drawings go through both. Vellum may refuse one, but it may not crash.
- Matching acadrust shows the port is faithful. Drawings opened in other programs show it is right.

## Licence

Ported code stays under the Mozilla Public License 2.0, like the code it came from. acadrust itself carries code from ACadSharp. `THIRD_PARTY_NOTICES.md` keeps both credits.

See [library migration](migration.md) for type and constructor changes.

## Where Vellum differs on purpose

The built-in stroke font started as acadrust's. Its lowercase `a` had a bowl shorter than its stem, so it read as `d`, and its lowercase `s` was mirrored. Vellum draws both correctly, so plots that use these letters differ from acadrust's.

With a font folder, TrueType text is sized by cap height, as a CAD program sizes it, where acadrust uses the em square. MTEXT wraps at the measured width of each word, where acadrust estimates a width per character. Exploding MTEXT into TEXT uses the same layout as the plot, where acadrust estimates a width of 0.6 of the text height per character and splits columns evenly by line count.

Plots leave out what a CAD plot leaves out: invisible entities, layers that are off, frozen or marked not to plot, and the constraint dimensions of dynamic blocks on `*ADSK_CONSTRAINTS`. acadrust keeps non-plotting layers and draws the constraint dimensions.
