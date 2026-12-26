# Release

`VERSION` is the version.

- `0.0.0` is the port in progress.
- `0.0.1` is the first release: the full engine in Blood, passing every check.

1. Change `VERSION` in a pull request.
2. After it merges, tag that commit `v` and the version, for example `v0.0.1`.
3. The release workflow checks the tag against `VERSION` and drafts the release.
4. A person reads the draft and publishes it.

The workflow does not build downloads yet.
