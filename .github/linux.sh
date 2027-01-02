set -euo pipefail
dist=$1
src=$2
version=$(cat VERSION)
arch=$(dpkg --print-architecture)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
root="$work/root"
name=archee-cadaver
install -D -m755 "$src/cadaver" "$root/usr/bin/cadaver"
install -d "$root/usr/share/doc/$name"
install -m644 LICENSE THIRD_PARTY_NOTICES.md "$root/usr/share/doc/$name"
mkdir "$root/DEBIAN"
cat > "$root/DEBIAN/control" <<SPEC
Package: $name
Version: $version
Architecture: $arch
Maintainer: Archee Studio
Section: graphics
Priority: optional
Depends: libc6 (>= 2.35), libgcc-s1
Conflicts: cadaver
Homepage: https://github.com/Archee-Studio/cadaver
Description: Read, edit and plot DWG and DXF drawings without a window
SPEC
dpkg-deb --root-owner-group --build "$root" "$dist/${name}_${version}_${arch}.deb"
cat > "$work/cadaver.spec" <<SPEC
Name: $name
Version: $version
Release: 1
Summary: Read, edit and plot DWG and DXF drawings without a window
License: MPL-2.0
URL: https://github.com/Archee-Studio/cadaver
Conflicts: cadaver
%description
Headless CAD drawing tools.
%install
mkdir -p "%{buildroot}"
cp -R "$root/usr" "%{buildroot}/"
%files
/usr/bin/cadaver
/usr/share/doc/$name
SPEC
rpmbuild -bb --define "_topdir $work" --define "_rpmdir $work/RPMS" "$work/cadaver.spec"
cp "$work"/RPMS/*/*.rpm "$dist/"
export GNUPGHOME="$work/keys"
install -d -m700 "$GNUPGHOME"
key="$name-$version-$(uname -m)"
gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key "$key" rsa3072 sign 0
gpg --batch --armor --export "$key" > "$dist/$key.asc"
rpmsign --addsign --define "_gpg_name $key" --define "__gpg /usr/bin/gpg" --define "_gpg_digest_algo sha256" "$dist"/*.rpm
gpgconf --kill gpg-agent
for format in deb rpm; do
  case $format in
    deb) image=debian:12-slim ;;
    rpm) image=fedora:latest ;;
  esac
  docker run --rm -v "$dist:/dist:ro" "$image" sh -ec "
    if [ '$format' = deb ]; then
      dpkg -i /dist/*.deb
    else
      rpmkeys --import /dist/$key.asc
      rpmkeys --checksig /dist/*.rpm
      rpm -i /dist/*.rpm
    fi
    test \"\$(cadaver --version)\" = 'cadaver $version'
  "
done
