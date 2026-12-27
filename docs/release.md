# 0.0.1 Research Preview

Vellum reads and writes DWG and DXF in Blood. This preview is for experiments with drawing inspection, conversion, editing and plotting. Bugs are expected. Keep the original drawing, use a different output path and inspect any output in a second reader. An audit checks the records Vellum understands. It cannot establish that every record survived a conversion.

## Known limits

- Record inventories still differ from acadrust on some modern DWGs. Uncommon objects, proxy data and older drawing versions need more round-trip testing.
- Dynamic block actions and constraints have partial support. Verify the resulting geometry and editability in the application that owns the drawing.
- Civil 3D and Architecture support varies by object and version. Connected grading edits and changes to existing sites need further testing.
- Fonts, complex annotation, custom arrowheads, clipped references and modeler surfaces can affect plots and 3D exports.

See [drawing formats](files.md), [dynamic blocks](dynamic-blocks.md), [Civil objects](civil.md) and [benchmarks](../bench/README.md). The port is in progress.

## Packaging

`VERSION` supplies the version number. The 0.0.1 tag is a prerelease.

1. Run `just version 0.0.1` with the intended version. Include `VERSION` and `pkg/model/release.blood` in the pull request. The latter supplies the product version embedded in DWG files. `just check` verifies they agree.
2. After it merges, tag that commit `v` and the version, for example `v0.0.1`.
3. The release workflow checks the tag against `VERSION` and drafts the release.
4. Review the draft, test the downloaded archive and publish 0.0.1 as a GitHub prerelease titled `Vellum 0.0.1 Research Preview`.

The draft includes the Linux x86-64 CLI archive and a SHA-256 file. The archive contains the executable, version, licence and third-party notices. The smoke test unpacks a clean copy, converts a one-line DXF into an R2018 DWG and reopens it. Check the version and both attachments before publishing.

To reproduce the package from a checkout on Linux with Blood installed, run the following commands from the repository root.

```sh
blood pkg fetch
out=$(mktemp -d)
bash .github/package-linux.sh "$out"
(cd "$out" && sha256sum -c *.sha256)
```
