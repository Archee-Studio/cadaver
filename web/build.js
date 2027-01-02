import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { llms, pages, robots, sitemap, write } from "./pages.js";

const here = import.meta.dir;
const root = join(here, "..");
const out = join(root, "dist/web");
const version = (await Bun.file(join(root, "VERSION")).text()).trim();
const release = `https://github.com/Archee-Studio/cadaver/releases/download/v${version}`;
const wasm = process.env.CADAVER_WASM_DIR ?? join(root, "dist/wasm", version);

async function download(name) {
  const response = await fetch(`${release}/${name}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

if (!(await Bun.file(join(wasm, "cadaver.wasm")).exists())) {
  const name = `cadaver-${version}-wasm.tar.gz`;
  const bundle = await download(name);
  const sums = new TextDecoder().decode(await download("checksums.txt"));
  const expected = sums.split("\n").map((line) => line.trim().split(/\s+/)).find(([, file]) => file === name)?.[0];
  if (new Bun.CryptoHasher("sha256").update(bundle).digest("hex") !== expected) throw new Error(`${name} has the wrong checksum`);
  await mkdir(wasm, { recursive: true });
  const unpack = Bun.spawnSync(["tar", "-xzf", "-", "-C", wasm], { stdin: bundle });
  if (unpack.exitCode !== 0) throw new Error(unpack.stderr.toString());
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await build({
  entryPoints: ["page.js", "mesh.js", "page.css"].map((name) => join(here, name)),
  outdir: out,
  bundle: true,
  minify: true,
  format: "esm",
  legalComments: "linked",
  logLevel: "warning",
  alias: { cadaver: join(wasm, "cadaver.js") },
  loader: { ".woff": "file", ".woff2": "file" },
});
for (const name of ["drop.svg", "icon.svg", "card.jpg"]) await cp(join(here, name), join(out, name));
for (const name of ["cadaver.js", "worker.js", "cadaver.wasm"]) await cp(join(wasm, name), join(out, name));
const html = await Bun.file(join(here, "index.html")).text();
for (const page of pages) await Bun.write(join(out, `${page.path || "index"}.html`), write(html, page));
await Bun.write(join(out, "sitemap.xml"), sitemap());
await Bun.write(join(out, "robots.txt"), robots());
await Bun.write(join(out, "llms.txt"), llms());
await cp(join(here, "headers.txt"), join(out, "_headers"));
const fonts = ["@fontsource/anton", "@fontsource-variable/jetbrains-mono"];
const licenses = [join(root, "THIRD_PARTY_NOTICES.md"), ...fonts.map((name) => join(here, "node_modules", name, "LICENSE"))];
await Bun.write(join(out, "licenses.txt"), (await Promise.all(licenses.map((path) => Bun.file(path).text()))).join("\n\n"));

const { cadaver } = await import(join(wasm, "cadaver.js"));
const engine = await cadaver(await Bun.file(join(wasm, "cadaver.wasm")).bytes());
const drawing = engine.open(Bun.zstdDecompressSync(await Bun.file(join(here, "engine.dxf.zst")).bytes()));
await Bun.write(join(out, "engine.dwg"), drawing.save("dwg-ac32"));
drawing.close();
