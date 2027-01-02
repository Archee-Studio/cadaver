import { key, tag } from "./layers.js";
const axis = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function solid(buffer) {
  const head = new DataView(buffer),
    n = head.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n))),
    base = 28 + n;
  const read = (i, K, w) => {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    return new K(
      buffer.slice(
        base + (v.byteOffset || 0) + (a.byteOffset || 0),
        base + (v.byteOffset || 0) + (a.byteOffset || 0) + a.count * w * K.BYTES_PER_ELEMENT,
      ),
    );
  };
  const parts = (doc.meshes || []).flatMap((m) => m.primitives).filter((p) => p.indices !== undefined);
  const size = parts.reduce((s, p) => s + doc.accessors[p.indices].count, 0);
  const pos = new Float32Array(size * 3),
    nor = new Int8Array(size * 4),
    groups = [];
  let at = 0;
  for (const p of parts) {
    const P = read(p.attributes.POSITION, Float32Array, 3),
      A = doc.accessors[p.indices];
    const I = A.componentType === 5125 ? read(p.indices, Uint32Array, 1) : read(p.indices, Uint16Array, 1);
    const m = doc.materials[p.material],
      count = I.length,
      start = at,
      box = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0];
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 3; k++) {
        const v = P[I[i] * 3 + k];
        pos[(at + i) * 3 + k] = v;
        if (v < box[k]) box[k] = v;
        if (v > box[k + 3]) box[k + 3] = v;
      }
    const scale = 1e5,
      seen = new Map(),
      id = new Uint32Array(count),
      faces = new Float32Array(count),
      unit = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const o = (at + i) * 3,
        key =
          Math.round((pos[o] - box[0]) * scale) * 4398046511 +
          Math.round((pos[o + 1] - box[1]) * scale) * 65537 +
          Math.round((pos[o + 2] - box[2]) * scale);
      let q = seen.get(key);
      if (q === undefined) seen.set(key, (q = seen.size));
      id[i] = q;
    }
    for (let i = 0; i < count; i += 3) {
      const o = (at + i) * 3,
        ax = pos[o + 3] - pos[o],
        ay = pos[o + 4] - pos[o + 1],
        az = pos[o + 5] - pos[o + 2],
        bx = pos[o + 6] - pos[o],
        by = pos[o + 7] - pos[o + 1],
        bz = pos[o + 8] - pos[o + 2];
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx,
        l = Math.hypot(x, y, z) || 1;
      faces[i] = x;
      faces[i + 1] = y;
      faces[i + 2] = z;
      unit[i] = x / l;
      unit[i + 1] = y / l;
      unit[i + 2] = z / l;
    }
    const first = new Uint32Array(seen.size + 1);
    for (const q of id) first[q + 1]++;
    for (let i = 0; i < seen.size; i++) first[i + 1] += first[i];
    const fill = first.slice(),
      list = new Uint32Array(count);
    for (let i = 0; i < count; i++) list[fill[id[i]]++] = i - (i % 3);
    for (let i = 0; i < count; i++) {
      const f = i - (i % 3),
        ux = unit[f],
        uy = unit[f + 1],
        uz = unit[f + 2];
      let x = 0,
        y = 0,
        z = 0;
      for (let j = first[id[i]], e = Math.min(first[id[i] + 1], j + 48); j < e; j++) {
        const h = list[j];
        if (ux * unit[h] + uy * unit[h + 1] + uz * unit[h + 2] > 0.76) {
          x += faces[h];
          y += faces[h + 1];
          z += faces[h + 2];
        }
      }
      const l = Math.hypot(x, y, z) || 1,
        o = (at + i) * 4;
      nor[o] = (x / l) * 127;
      nor[o + 1] = (y / l) * 127;
      nor[o + 2] = (z / l) * 127;
    }
    groups.push({ name: m?.extras?.layer || m?.name || "0", rgb: m?.extras?.rgb || "#c4c7cc", start, count, box });
    at += count;
  }
  const by = new Map();
  for (const g of groups) {
    const k = by.get(g.name);
    k ? k.push(g) : by.set(g.name, [g]);
  }
  return { kind: "solid", pos, nor, groups, faces: size / 3, layers: by.size };
}
function flat(svg) {
  const pos = [],
    col = [],
    tri = [],
    tcol = [],
    box = [1 / 0, 1 / 0, -1 / 0, -1 / 0];
  const rgb = (h) => [
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  ];
  const grow = (x, y) => {
    if (x < box[0]) box[0] = x;
    if (y < box[1]) box[1] = y;
    if (x > box[2]) box[2] = x;
    if (y > box[3]) box[3] = y;
  };
  for (const [, d, c] of Array.from(svg.matchAll(/<path[^>]*?>/g), (m) => [
    0,
    / d="([^"]*)"/.exec(m[0])?.[1] || "",
    / stroke="(#[0-9a-f]{6})"/i.exec(m[0])?.[1] || "#ffffff",
  ])) {
    const k = rgb(c);
    let x = 0,
      y = 0,
      sx = 0,
      sy = 0;
    for (const [, o, a, b] of d.matchAll(/([MLZ])\s*(-?[\d.e+-]+)?[ ,]*(-?[\d.e+-]+)?/gi)) {
      let u = +a,
        v = -b;
      if (o === "Z" || o === "z") {
        u = sx;
        v = sy;
      }
      if (o === "M" || o === "m") {
        sx = u;
        sy = v;
      } else {
        pos.push(x, y, 0, u, v, 0);
        col.push(...k, ...k);
      }
      x = u;
      y = v;
      grow(x, y);
    }
  }
  for (const [m] of svg.matchAll(/<line [^>]*>/g)) {
    const n = (k) => +new RegExp(` ${k}="([^"]*)"`).exec(m)?.[1],
      k = rgb(/ stroke="(#[0-9a-f]{6})"/i.exec(m)?.[1] || "#ffffff");
    pos.push(n("x1"), -n("y1"), 0, n("x2"), -n("y2"), 0);
    col.push(...k, ...k);
    grow(n("x1"), -n("y1"));
    grow(n("x2"), -n("y2"));
  }
  for (const [, p, c] of svg.matchAll(/<polygon points="([^"]*)" fill="(#[0-9a-f]{6})"/gi)) {
    const q = p.split(/[ ,]+/).map(Number),
      k = rgb(c);
    if (q.length === 6)
      for (let i = 0; i < 6; i += 2) {
        tri.push(q[i], -q[i + 1], 0);
        tcol.push(...k);
        grow(q[i], -q[i + 1]);
      }
  }
  const page = /viewBox="([^"]+)"/.exec(svg)?.[1].split(" ").map(Number);
  if (page?.every(Number.isFinite)) {
    box[0] = page[0];
    box[1] = -page[1] - page[3];
    box[2] = page[0] + page[2];
    box[3] = -page[1];
  }
  return {
    kind: "flat",
    pos: new Float32Array(pos),
    col: new Float32Array(col),
    tri: new Float32Array(tri),
    tcol: new Float32Array(tcol),
    box,
  };
}
function split({ svg, names }) {
  const m = flat(svg),
    at = new Map(names.map((_, i) => [key(i), i])),
    sets = names.map(() => ({ pos: [], tri: [], box: [1 / 0, 1 / 0, -1 / 0, -1 / 0] }));
  const hex = (c, i) =>
    "#" +
    [0, 1, 2]
      .map((k) =>
        Math.round(c[i + k] * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const put = (from, col, n, to) => {
    for (let i = 0; i < from.length; i += n) {
      const g = sets[at.get(hex(col, i))];
      if (!g) continue;
      for (let k = 0; k < n; k += 3) {
        const x = from[i + k],
          y = from[i + k + 1];
        g[to].push(x, y, 0);
        if (x < g.box[0]) g.box[0] = x;
        if (y < g.box[1]) g.box[1] = y;
        if (x > g.box[2]) g.box[2] = x;
        if (y > g.box[3]) g.box[3] = y;
      }
    }
  };
  put(m.pos, m.col, 6, "pos");
  put(m.tri, m.tcol, 9, "tri");
  const N = 32,
    W = m.box[2] - m.box[0] || 1,
    H = m.box[3] - m.box[1] || 1,
    cell = Math.max(W, H) / N;
  const spots = (g) => {
    const cells = new Map();
    for (const [p, n] of [
      [g.pos, 6],
      [g.tri, 9],
    ])
      for (let i = 0; i < p.length; i += n) {
        let x = 0,
          y = 0;
        for (let k = 0; k < n; k += 3) {
          x += p[i + k];
          y += p[i + k + 1];
        }
        const id = Math.floor(((x / n) * 3 - m.box[0]) / cell) * 1000 + Math.floor(((y / n) * 3 - m.box[1]) / cell);
        const c = cells.get(id) ?? { n: 0, box: [1 / 0, 1 / 0, -1 / 0, -1 / 0] };
        c.n++;
        for (let k = 0; k < n; k += 3) {
          c.box[0] = Math.min(c.box[0], p[i + k]);
          c.box[1] = Math.min(c.box[1], p[i + k + 1]);
          c.box[2] = Math.max(c.box[2], p[i + k]);
          c.box[3] = Math.max(c.box[3], p[i + k + 1]);
        }
        cells.set(id, c);
      }
    const all = [];
    for (const id of [...cells.keys()]) {
      if (!cells.has(id)) continue;
      const q = [id],
        s = { n: 0, box: [1 / 0, 1 / 0, -1 / 0, -1 / 0] };
      while (q.length) {
        const a = q.pop(),
          c = cells.get(a);
        if (!c) continue;
        cells.delete(a);
        s.n += c.n;
        for (let k = 0; k < 2; k++) {
          s.box[k] = Math.min(s.box[k], c.box[k]);
          s.box[k + 2] = Math.max(s.box[k + 2], c.box[k + 2]);
        }
        for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) q.push(a + u * 1000 + v);
      }
      all.push(s);
    }
    return all
      .sort((a, b) => b.n - a.n)
      .slice(0, 12)
      .map((s) => s.box);
  };
  return sets.map((g, i) => ({
    spots: spots(g),
    name: names[i],
    lines: g.pos.length / 6 + g.tri.length / 9,
    box: g.box,
    pos: new Float32Array(g.pos),
    tri: new Float32Array(g.tri),
  }));
}
self.onmessage = ({ data }) => {
  if (data.dxf) {
    const r = tag(data.dxf, data.off);
    return self.postMessage(r, [r.data.buffer]);
  }
  if (data.svg) return self.postMessage(split(data));
  const r = typeof data === "string" ? flat(data) : solid(data);
  self.postMessage(r, [r.pos.buffer, (r.nor || r.col).buffer]);
};
