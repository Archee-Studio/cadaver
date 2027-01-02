import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

if (!process.argv[2]) throw new Error("Pass a fresh staging directory");
const stage = resolve(process.argv[2]);
const root = join(import.meta.dir, "..");
mkdirSync(stage);
copyFileSync(join(root, "sdk/rust/Cargo.toml"), join(stage, "Cargo.toml"));
for (const name of ["cadaver-sys", "cadaver-rs"]) {
  const target = join(stage, name);
  cpSync(join(root, "sdk/rust", name), target, { recursive: true });
  for (const file of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
    copyFileSync(join(root, file), join(target, file));
  }
}
const source = join(stage, "cadaver-sys/blood");
cpSync(join(root, "pkg"), join(source, "pkg"), { recursive: true });
copyFileSync(join(root, "package.lock"), join(source, "package.lock"));
const workspace = readFileSync(join(root, "workspace.blood"), "utf8");
writeFileSync(join(source, "workspace.blood"), workspace.replace(/members: \[[^\]]+\]/, 'members: ["pkg/*"]'));
