#!/usr/bin/env bash
set -euo pipefail

dest_arg="${1:?usage: bash .github/package.sh OUT_DIR [TARGET]}"
version=$(cat VERSION)
os=$(uname -s)
arch=$(uname -m)

if [ -n "${2:-}" ]; then
  target="$2"
else
  case "$os-$arch" in
    Linux-x86_64) target="linux-x86_64" ;;
    Linux-aarch64|Linux-arm64) target="linux-arm64" ;;
    Darwin-arm64) target="macos-arm64" ;;
    *) echo "unsupported host: $os-$arch" >&2; exit 1 ;;
  esac
fi

mkdir -p "$dest_arg"
dest=$(cd "$dest_arg" && pwd)
repo=$(pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" > "$1.sha256"
    sha256sum -c "$1.sha256"
  else
    shasum -a 256 "$1" > "$1.sha256"
    shasum -a 256 -c "$1.sha256"
  fi
}

pack_tar() {
  local folder="$1"
  local out_tar="$2"
  if tar --version 2>/dev/null | grep -qi gnu; then
    tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$work" -czf "$out_tar" "$folder"
  else
    COPYFILE_DISABLE=1 tar -C "$work" -czf "$out_tar" "$folder"
  fi
}

cli_name="cadaver-$version-$target"
mkdir "$work/$cli_name"
just build "$work/$cli_name/cadaver"
cp VERSION LICENSE THIRD_PARTY_NOTICES.md "$work/$cli_name/"
pack_tar "$cli_name" "$dest/$cli_name.tar.gz"

sdk_name="libcadaver-$version-$target"
mkdir "$work/$sdk_name"
blood build pkg/ffi --release --emit staticlib --rt-prefix cadaver_rt \
  --emit-header "$work/$sdk_name/cadaver.h" \
  -o "$work/$sdk_name/libcadaver.a"
cp VERSION LICENSE THIRD_PARTY_NOTICES.md "$work/$sdk_name/"
pack_tar "$sdk_name" "$dest/$sdk_name.tar.gz"

(
  cd "$dest"
  sha256_file "$cli_name.tar.gz"
  sha256_file "$sdk_name.tar.gz"
)

mkdir "$work/unpack"
(
  cd "$work/unpack"
  tar -xzf "$dest/$cli_name.tar.gz"
  test "$(cat "$cli_name/VERSION")" = "$version"
  test "$("$cli_name/cadaver" --version)" = "cadaver $version"

  if [ "$os" = "Linux" ]; then
    max_glibc=$(objdump -T "$cli_name/cadaver" | grep -oE 'GLIBC_[0-9]+(\.[0-9]+)+' | sort -Vu | tail -n 1)
    test -n "$max_glibc"
    echo "max glibc: $max_glibc"
    printf '%s\nGLIBC_2.35\n' "$max_glibc" | sort -VC
  fi

  printf '%s\n' 0 SECTION 2 ENTITIES 0 LINE 5 100 8 0 10 1 20 2 11 4 21 6 0 ENDSEC 0 EOF > sample.dxf
  "$cli_name/cadaver" convert sample.dxf sample.dwg dwg-ac32
  "$cli_name/cadaver" render-png sample.dwg auto.png 256 256
  "$cli_name/cadaver" render-png sample.dwg cpu.png 256 256 --renderer cpu > renderer.json
  grep -F '"renderer":"cpu"' renderer.json
  test -s auto.png && test -s cpu.png
  "$cli_name/cadaver" parity sample.dwg > report.json
  grep -F '"version":"AC1032","entity_count":1,' report.json
  grep -F '"LINE":1' report.json
  "$cli_name/cadaver" audit sample.dwg > audit.json
  grep -F '"clean":true' audit.json
  "$cli_name/cadaver" edit sample.dwg moved.dwg move 10 0 --kind LINE > edit.json
  grep -F '"selected":1' edit.json

  tar -xzf "$dest/$sdk_name.tar.gz"
  test -f "$sdk_name/libcadaver.a"
  test -f "$sdk_name/cadaver.h"
  if nm -gU "$sdk_name/libcadaver.a" 2>/dev/null | grep -E ' _?blood_'; then
    echo "error: unprefixed blood_* symbol leaked in libcadaver.a" >&2
    exit 1
  fi
  if command -v cargo >/dev/null 2>&1; then
    CADAVER_LIB_DIR="$work/unpack/$sdk_name" \
      cargo test --manifest-path "$repo/sdk/rust/Cargo.toml" --release --target-dir "$work/cargo-target"
    rm -f "$repo/sdk/rust/Cargo.lock"
  fi
)
