set -eu
test "$(uname -s)-$(uname -m)" = Linux-x86_64
version=$(cat VERSION)
name="cadaver-$version-linux-x86_64"
mkdir -p "$1"
dest=$(realpath "$1")
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/$name"
blood build app --release -o "$work/$name/cadaver"
cp VERSION LICENSE THIRD_PARTY_NOTICES.md "$work/$name/"
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$work" -czf "$dest/$name.tar.gz" "$name"
cd "$dest"
sha256sum "$name.tar.gz" > "$name.tar.gz.sha256"
sha256sum -c "$name.tar.gz.sha256"
mkdir "$work/unpack"
cd "$work/unpack"
tar -xzf "$dest/$name.tar.gz"
test "$(cat "$name/VERSION")" = "$version"
test "$("$name/cadaver" --version)" = "cadaver $version"
max_glibc=$(objdump -T "$name/cadaver" | grep -oE 'GLIBC_[0-9]+(\.[0-9]+)+' | sort -Vu | tail -n 1)
test -n "$max_glibc"
echo "max glibc: $max_glibc"
printf '%s\nGLIBC_2.35\n' "$max_glibc" | sort -VC
printf '%s\n' 0 SECTION 2 ENTITIES 0 LINE 5 100 8 0 10 1 20 2 11 4 21 6 0 ENDSEC 0 EOF > sample.dxf
"$name/cadaver" convert sample.dxf sample.dwg dwg-ac32
"$name/cadaver" parity sample.dwg > report.json
grep -F '"version":"AC1032","entity_count":1,' report.json
grep -F '"LINE":1' report.json
