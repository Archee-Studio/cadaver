# Release

`VERSION` is the version.

- `0.0.0` is the port in progress.
- `0.0.1` is the first release: the full engine in Blood, passing every check.

1. Run `just version 0.0.1` with the intended version. Include `VERSION` and `pkg/model/release.blood` in the pull request. The latter supplies the product version embedded in DWG files. `just check` verifies they agree.
2. After it merges, tag that commit `v` and the version, for example `v0.0.1`.
3. The release workflow checks the tag against `VERSION` and drafts the release.
4. A person reads the draft and publishes it.

The draft includes the Linux x86-64 CLI archive and a SHA-256 file. The archive contains the executable, version, licence and third-party notices. The smoke test unpacks a clean copy, converts a one-line DXF into an R2018 DWG and reopens it. Check the version and both attachments before publishing.

To reproduce the package from a checkout on Linux with Blood installed, run the following commands from the repository root.

```sh
blood pkg fetch
out=$(mktemp -d)
bash .github/package-linux.sh "$out"
(cd "$out" && sha256sum -c *.sha256)
```
