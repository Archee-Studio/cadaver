import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const allowed = new Set([
  ".gitattributes", ".github", ".gitignore", "AGENTS.md", "LICENSE", "README.md", "SECURITY.md",
  "THIRD_PARTY_NOTICES.md", "VERSION", "app", "docs", "drawings", "examples", "justfile", "pkg", "records", "workspace.blood",
]);
const problems: string[] = [];

const listed = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root });
if (listed.exitCode !== 0) throw new Error(listed.stderr.toString());
const files = listed.stdout.toString().trim().split("\n").filter((path) => existsSync(join(root, path)));

for (const name of new Set(files.map((path) => path.split("/")[0] ?? path))) {
  if (!allowed.has(name)) problems.push(`${name} does not belong at the root`);
}

const version = read("VERSION").trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) problems.push(`VERSION says ${version}, which is not a version`);

for (const path of files.filter((name) => name.endsWith(".md"))) {
  for (const [, link = ""] of read(path).matchAll(/(?:\]\(|(?:src|srcset|href)=")([^)"\s]+)/g)) {
    const target = link.split("#")[0] ?? "";
    if (!target || /^(https?|mailto):/.test(target)) continue;
    if (!existsSync(join(root, dirname(path), target))) problems.push(`${path} links to ${target}, which is missing`);
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`ok ${version}, ${files.length} files`);
