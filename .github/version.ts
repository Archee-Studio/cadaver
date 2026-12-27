import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const source = "pkg/model/release.blood";

export function versionSource(value: string) {
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error("Use a version such as 0.0.1");
  return `namespace model.release\n\npub const VERSION: str = "${value}"\n`;
}

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  const value = process.argv[2] ?? "";
  writeFileSync(join(root, source), versionSource(value));
  writeFileSync(join(root, "VERSION"), value + "\n");
}
