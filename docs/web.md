# The browser page

[cadaver.archee.studio](https://cadaver.archee.studio) opens a DWG or DXF with the [Wasm bundle](sdk/blood.md#wasm). The drawing stays on the computer. `web/headers.txt` allows connections to the page's own address only.

| File | Does |
| --- | --- |
| `page.js` | the buttons, lists, ruler and keys |
| `view.js` | opens a drawing and shows it with three.js |
| `mesh.js` | a worker that turns a GLB or SVG into triangles and lines |
| `layers.js` | rewrites the layer colours of a DXF |
| `engine.dxf.zst` | the W16 engine shown first. The build writes it as a DWG with Cadaver |
| `build.js` | downloads the Wasm bundle of `VERSION`, checks it and builds into `dist/web` |

A drawing opens in 3D when its GLB has at least half as many faces as the drawing has entities. Others open flat, from the SVG plot.

The SVG has no layers. To find them, the page saves the drawing as DXF, gives every layer one colour of its own and plots it again. Hiding a layer turns it off in that DXF and plots it once more. Drawings with 400,000 entities or more skip this.

The ruler measures in drawing units, to the nearest end of a line. Curves are plotted as short lines, so it can catch a point on them.

## Run and publish

`just web` builds the page. `just web start` serves it. `just web deploy` publishes it to Cloudflare and needs access to the `archee.studio` zone. Set `CADAVER_WASM_DIR` to a folder made by `just wasm` to try an unreleased Cadaver. Publish again after each release.
