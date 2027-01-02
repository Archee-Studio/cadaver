import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

export const source = "pkg/model/release.blood";

export const manifests = ["app/package.blood", ...readdirSync(join(root, "pkg")).sort().map((name) => `pkg/${name}/package.blood`)];

export const bindings = [
  "sdk/wasm/package.json", "plugin/package.json", "plugin/plugin.json", "plugin/.claude-plugin/plugin.json",
  "sdk/python/Cargo.toml", "sdk/python/pyproject.toml",
  "sdk/rust/cadaver-sys/Cargo.toml", "sdk/rust/cadaver-rs/Cargo.toml",
];

export function sync(text: string, version: string) {
  if (text.startsWith("{")) return text.replace(/"version": "[^"]+"/, `"version": "${version}"`);
  return text.replace(/^version = "[^"]+"/m, `version = "${version}"`)
    .replace(/(cadaver-(?:sys|rs) = \{ path = "[^"]+", version = ")=[^"]+"/g, `$1=${version}"`);
}

export function versionSource(value: string) {
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error("Use a version such as 0.0.1");
  return `namespace model.release\n\npub const VERSION: str = "${value}"\n`;
}

export function versionedManifest(text: string, value: string) {
  const bare = text.replace(/^    version: "[^"]*"\n/m, "");
  return bare.replace(/^(    name: "[^"]+"\n)/m, `$1    version: "${value}"\n`);
}

if (import.meta.main) {
  const value = process.argv[2] ?? "";
  writeFileSync(join(root, source), versionSource(value));
  writeFileSync(join(root, "VERSION"), value + "\n");
  for (const path of bindings) {
    writeFileSync(join(root, path), sync(readFileSync(join(root, path), "utf8"), value));
  }
  for (const path of manifests) {
    writeFileSync(join(root, path), versionedManifest(readFileSync(join(root, path), "utf8"), value));
  }
}
