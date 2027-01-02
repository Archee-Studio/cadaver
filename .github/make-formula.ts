import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const HOME = "https://github.com/Archee-Studio/cadaver";
const ABOUT = "Opens, changes and plots DWG and DXF drawings without a window";

const given = process.argv[2];
if (!given) throw new Error("usage: bun run .github/make-formula.ts DIST_DIR");
const folder = resolve(given);
const version = readFileSync(join(import.meta.dir, "..", "VERSION"), "utf8").trim();

const sum = (name: string) =>
  new Bun.CryptoHasher("sha256").update(readFileSync(join(folder, name))).digest("hex");

const file = (target: string) => `cadaver-${version}-${target}.tar.gz`;
const link = (name: string) => `${HOME}/releases/download/v${version}/${name}`;
const download = (target: string) =>
  [`      url "${link(file(target))}"`, `      sha256 "${sum(file(target))}"`].join("\n");

const formula = `class Cadaver < Formula
  desc "${ABOUT}"
  homepage "${HOME}"
  version "${version}"
  license "MPL-2.0"

  on_macos do
    on_arm do
${download("macos-arm64")}
    end
  end

  on_linux do
    on_intel do
${download("linux-x86_64")}
    end
    on_arm do
${download("linux-arm64")}
    end
  end

  def install
    bin.install "cadaver"
    prefix.install "LICENSE", "THIRD_PARTY_NOTICES.md", "VERSION"
  end

  test do
    assert_match "cadaver ${version}", shell_output("#{bin}/cadaver --version")
    (testpath/"in.dxf").write <<~DXF
      0
      SECTION
      2
      ENTITIES
      0
      LINE
      8
      0
      10
      0
      20
      0
      11
      10
      21
      5
      0
      ENDSEC
      0
      EOF
    DXF
    system bin/"cadaver", "convert", testpath/"in.dxf", testpath/"out.dwg", "dwg-ac32"
    assert_match '"entity_count":1', shell_output("#{bin}/cadaver parity #{testpath}/out.dwg")
  end
end
`;

writeFileSync(join(folder, "cadaver.rb"), formula);

const windows = `cadaver-${version}-windows-x86_64`;
const archive = windows + ".zip";
const scoop = {
  version,
  description: ABOUT,
  homepage: HOME,
  license: "MPL-2.0",
  architecture: { "64bit": { url: link(archive), hash: sum(archive), extract_dir: windows } },
  bin: "cadaver.exe",
};
writeFileSync(join(folder, "cadaver.json"), JSON.stringify(scoop, null, 4) + "\n");

const winget = `PackageIdentifier: ArcheeStudio.Cadaver
PackageVersion: ${version}
PackageLocale: en-US
Publisher: Archee Studio
PackageName: Cadaver
PackageUrl: ${HOME}
License: MPL-2.0
ShortDescription: ${ABOUT}
Installers:
  - Architecture: x64
    InstallerType: zip
    NestedInstallerType: portable
    NestedInstallerFiles:
      - RelativeFilePath: ${windows}\\cadaver.exe
        PortableCommandAlias: cadaver
    InstallerUrl: ${link(archive)}
    InstallerSha256: ${sum(archive).toUpperCase()}
ManifestType: singleton
ManifestVersion: 1.9.0
`;
writeFileSync(join(folder, "ArcheeStudio.Cadaver.yaml"), winget);

const archives = readdirSync(folder)
  .filter((name) => /\.(tar\.gz|zip|whl|deb|rpm|asc|tgz|yaml|json|rb)$/.test(name))
  .sort();
const lines = archives.map((name) => `${sum(name)}  ${name}`).join("\n") + "\n";
writeFileSync(join(folder, "checksums.txt"), lines);
console.log(`wrote cadaver.rb, cadaver.json and checksums.txt (${archives.length} archives)`);
