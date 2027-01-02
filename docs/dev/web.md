# The browser page

[cadaver.archee.studio](https://cadaver.archee.studio) opens a DWG or DXF with the [Wasm bundle](../sdk/blood.md#wasm). The drawing stays on the computer. `web/headers.txt` allows connections to the page's own address only.

| File | Does |
| --- | --- |
| `page.js` | the buttons, lists, ruler and keys |
| `view.js` | opens a drawing and shows it with three.js |
| `pages.js` | the address, title, help text and save button of each page, and the files search engines read |
| `mesh.js` | a worker that turns a GLB or SVG into triangles and lines |
| `layers.js` | rewrites the layer colours of a DXF |
| `engine.dxf.zst` | the W16 engine shown first. The build writes it as a DWG with Cadaver |
| `build.js` | downloads the Wasm bundle of `VERSION`, checks it and builds into `dist/web` |

A drawing opens in 3D when its GLB has at least half as many faces as the drawing has entities. Others open flat, from the SVG plot.

The SVG has no layers. To find them, the page saves the drawing as DXF, gives every layer one colour of its own and plots it again. Hiding a layer turns it off in that DXF and plots it once more. Drawings with 400,000 entities or more skip this.

The ruler measures in drawing units, to the nearest end of a line. Curves are plotted as short lines, so it can catch a point on them.

## Pages

`build.js` writes one HTML file from `index.html` for each row of `pages.js`. They all run the same viewer. A page with `save` gets a button that saves a drawing of your own in that format.

Add a page only for a search people make and a job the page does. Searches a month in the United States, from DataForSEO on 2027-01-02: DWG viewer 23,281, DWG to PDF 15,980, DXF viewer 14,244, DWG to DXF 3,880, DWG to GLB 51.

Titles say `cadaver DWG`, because Homebrew and the Linux distributions have an older WebDAV client named `cadaver`. Give the full install name everywhere.

## Run and publish

`just web` builds the page. `just web start` serves it. `just web deploy` publishes it to Cloudflare and needs access to the `archee.studio` zone. Set `CADAVER_WASM_DIR` to a folder made by `just wasm` to try an unreleased Cadaver. Publish again after each release.
