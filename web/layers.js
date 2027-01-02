export const key = (i) =>
  "#" + [64 + (i % 128), 64 + (i >> 7), 200].map((v) => v.toString(16).padStart(2, "0")).join("");
export function tag(bytes, off) {
  const rows = new TextDecoder().decode(bytes).split(/\r?\n/),
    out = [],
    names = [];
  let part = "",
    kind = "",
    sign = 1;
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = +rows[i],
      value = rows[i + 1];
    if (code === 0) kind = value.trim();
    if (code === 2 && kind === "SECTION") part = value.trim();
    if (part === "TABLES" && kind === "LAYER") {
      if (code === 2) names.push(value);
      if (!off && (code === 420 || code === 430)) continue;
      if (code === 62 && off) {
        out.push(rows[i], off.includes(names.length - 1) ? "-" + Math.abs(+value) : value);
        continue;
      }
      if (code === 62) {
        const id = key(names.length - 1);
        out.push(" 62", +value < 0 ? "-7" : "7", "420", String(parseInt(id.slice(1), 16)));
        continue;
      }
    } else if (!off && (part === "BLOCKS" || part === "ENTITIES") && (code === 62 || code === 420 || code === 430))
      continue;
    out.push(rows[i], value);
  }
  return { data: new TextEncoder().encode(out.join("\n") + "\n"), names };
}
