import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import adapter from "../plugin/opencode";
import { problems as portProblems } from "./progress";
import { bindings, sync, manifests, source, versionedManifest, versionSource } from "./version";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const allowed = new Set([
  ".agents", ".claude-plugin", ".gitattributes", ".github", ".gitignore", "AGENTS.md", "LICENSE", "README.md", "SECURITY.md",
  "THIRD_PARTY_NOTICES.md", "VERSION", "app", "bench", "docs", "examples", "justfile",
  "package.lock", "pkg", "plugin", "sdk", "web", "workspace.blood",
]);
const problems: string[] = portProblems();

const listed = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root });
if (listed.exitCode !== 0) throw new Error(listed.stderr.toString());
const files = listed.stdout.toString().trim().split("\n").filter((path) => existsSync(join(root, path)));

for (const name of new Set(files.map((path) => path.split("/")[0] ?? path))) {
  if (!allowed.has(name)) problems.push(`${name} does not belong at the root`);
}

const version = read("VERSION").trim();
if (read(source) !== versionSource(version)) problems.push(`Run just version ${version} to sync the DWG product version`);
for (const path of bindings) {
  const text = read(path);
  if (!text.includes(`"${version}"`) || sync(text, version) !== text) problems.push(`Run just version ${version} to sync ${path}`);
}
const plugin = JSON.parse(read("plugin/plugin.json"));
for (const [key, value] of Object.entries(JSON.parse(read("plugin/.claude-plugin/plugin.json")))) {
  if (!Bun.deepEquals(plugin[key], value)) problems.push(`plugin/plugin.json and plugin/.claude-plugin/plugin.json disagree on ${key}`);
}
for (const path of [".agents/plugins/marketplace.json", ".claude-plugin/marketplace.json"]) {
  const catalog = JSON.parse(read(path));
  const matches = catalog.plugins.filter((entry: { name: string }) => entry.name === plugin.name);
  const source = matches[0]?.source;
  if (matches.length !== 1 || (source?.path ?? source) !== "./plugin") problems.push(`${path} must point to ./plugin once`);
}
const skills: object[] = [];
await adapter.setup({ skill: { transform: change => change({ add: skill => skills.push(skill) }) } });
const [skill] = skills as { id: string, name: string, description: string, content: string }[];
if (skills.length !== 1 || skill?.id !== plugin.name || skill.name !== plugin.name || !skill.description || !skill.content.trim()) {
  problems.push("OpenCode must load the shared Cadaver skill");
}
for (const path of manifests) {
  const text = read(path);
  if (!text.includes(`    version: "${version}"\n`) || versionedManifest(text, version) !== text) problems.push(`${path} is not at ${version}; run just version ${version}`);
}

for (const path of files.filter((name) => name.endsWith(".md"))) {
  for (const [, link = ""] of read(path).matchAll(/(?:\]\(|(?:src|srcset|href)=")([^)"\s]+)/g)) {
    const target = link.split("#")[0] ?? "";
    if (!target || /^(https?|mailto):/.test(target)) continue;
    if (!existsSync(join(root, dirname(path), target))) problems.push(`${path} links to ${target}, which is missing`);
  }
}

for (const path of files.filter((name) => name.endsWith(".blood"))) {
  const lines = read(path).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    let inStr = false;
    let esc = false;
    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (ch === "\\") { esc = true; continue; }
        if (ch === '"') inStr = false;
      } else {
        if (ch === '"') { inStr = true; continue; }
        if (ch === "/" && line[j + 1] === "/") {
          problems.push(`${path}:${i + 1} has a comment; put explanations in docs/`);
          break;
        }
      }
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const release = read("package.lock").match(/ref: "refs\/tags\/(v[\d.]+)"/)?.[1];
const bloodCandidates = [
  release && join(homedir(), ".blood", "toolchains", release, process.platform === "win32" ? "blood.exe" : "blood"),
  Bun.which("blood"),
  join(homedir(), ".blood", "bin", process.platform === "win32" ? "blood.exe" : "blood"),
].filter((p): p is string => Boolean(p) && existsSync(p!));
const bloodBin = bloodCandidates[0];
if (!bloodBin) {
  throw new Error("Install Blood " + release + " before running just check");
}
for (const args of [["check"], ["lint"], ["test", "--release"]]) {
  const res = Bun.spawnSync([bloodBin, ...args], { cwd: root, stdout: "inherit", stderr: "inherit" });
  if (res.exitCode !== 0) process.exit(res.exitCode);
}

console.log(`ok ${version}, ${files.length} files`);
