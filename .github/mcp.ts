import pkg from "../sdk/wasm/package.json";

const { name, version, mcpName } = pkg;
if (process.argv[2] && process.argv[2] !== version) throw Error("Version differs from the npm package");

console.log(JSON.stringify({
  $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  name: mcpName,
  title: "Cadaver",
  description: "Inspect, audit, query and plot a local DWG or DXF drawing without changing it.",
  repository: { url: pkg.repository.url.replace(/^git\+|\.git$/g, ""), source: "github" },
  version,
  packages: [{
    registryType: "npm",
    identifier: name,
    version,
    transport: { type: "stdio" },
    packageArguments: [{
      type: "positional", valueHint: "drawing", description: "Absolute path to one DWG or DXF file",
      isRequired: true, format: "filepath",
    }],
  }],
}, null, 2));
