const shader = `
@group(0) @binding(0) var<storage,read> lines: array<vec4f>;
struct Window {
  bounds: vec4f,
  pick: vec4f,
}
@group(0) @binding(1) var<uniform> window: Window;
@group(0) @binding(2) var<storage,read_write> mask: array<atomic<u32>>;
@compute @workgroup_size(64)
fn selectLines(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&lines)) { return; }
  let p = lines[i];
  let box = window.bounds;
  if (all(max(p.xy,p.zw) >= box.xy) && all(min(p.xy,p.zw) <= box.zw)) {
    if (window.pick.w > 0.0) {
      let delta = p.zw - p.xy;
      let point = window.pick.xy - p.xy;
      let extent = max(abs(delta.x), abs(delta.y));
      if (extent > 1e-18 && extent < 1e18) {
        let axis = delta / extent;
        let scale = max(max(abs(p.x),abs(p.y)), max(abs(p.z),abs(p.w)));
        let margin = 0.000008 * max(scale, extent);
        let gap = abs(point.x * axis.y - point.y * axis.x);
        if (gap > window.pick.z * length(axis) + margin) { return; }
      }
    }
    atomicOr(&mask[i / 32u], 1u << (i % 32u));
  }
}`;

function upload(device, rows) {
  const size = Math.ceil(rows.length / 32) * 4;
  if (!rows.length || !device || rows.length > device.limits.maxComputeWorkgroupsPerDimension * 64 ||
      rows.length * 16 > device.limits.maxStorageBufferBindingSize) return null;
  const data = new Float32Array(rows.length * 4);
  rows.forEach(({ start, end }, i) => data.set([start[0], start[1], end[0], end[1]], 4*i));
  if (!data.every(Number.isFinite)) return null;
  const pipeline = device.createComputePipeline({
    layout: "auto", compute: { module: device.createShaderModule({ code: shader }), entryPoint: "selectLines" },
  });
  const buffers = [];
  function buffer(size, usage) {
    const result = device.createBuffer({ size, usage });
    buffers.push(result);
    return result;
  }
  const close = () => buffers.forEach(b => b.destroy());
  try {
    const { STORAGE, UNIFORM, COPY_DST, COPY_SRC, MAP_READ } = GPUBufferUsage;
    const lines = buffer(data.byteLength, STORAGE | COPY_DST);
    const box = buffer(32, UNIFORM | COPY_DST);
    const mask = buffer(size, STORAGE | COPY_DST | COPY_SRC);
    const result = buffer(size, COPY_DST | MAP_READ);
    device.queue.writeBuffer(lines, 0, data);
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0),
      entries: [lines, box, mask].map((buffer, binding) => ({ binding, resource: { buffer } })) });
    async function scan(bounds, pick) {
      const params = new Float32Array(8);
      params.set(bounds);
      if (pick) params.set(pick, 4);
      device.queue.writeBuffer(box, 0, params);
      const encoder = device.createCommandEncoder();
      encoder.clearBuffer(mask);
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil(rows.length / 64));
      pass.end();
      encoder.copyBufferToBuffer(mask, 0, result, 0, size);
      device.queue.submit([encoder.finish()]);
      await result.mapAsync(GPUMapMode.READ);
      try { return new Uint32Array(result.getMappedRange()).slice(); }
      finally { result.unmap(); }
    }
    return { scan, close };
  } catch (e) {
    close();
    throw e;
  }
}

export async function view(drawing, device) {
  const { entities: rows } = await drawing.entities("LINE", "", 0, Number.MAX_SAFE_INTEGER);
  let gpu;
  try { gpu = upload(device, rows); }
  catch { gpu = null; }
  let closed = false;
  let queue = Promise.resolve();
  async function select(bounds, point) {
    if (closed) throw new Error("View is closed");
    if (!bounds.every(Number.isFinite) || bounds[0] > bounds[2] || bounds[1] > bounds[3]) throw new RangeError("Invalid bounds");
    let mask;
    if (gpu && bounds.every(n => Number.isFinite(Math.fround(n)))) {
      const task = queue.then(() => gpu?.scan(bounds, point));
      queue = task.catch(() => {});
      try { mask = await task; }
      catch { gpu?.close(); gpu = null; }
    }
    if (closed) throw new Error("View is closed");
    const matches = [];
    const [left, bottom, right, top] = bounds;
    for (let word = 0; word * 32 < rows.length; word++) {
      let bits = mask ? mask[word] : 0xffffffff;
      while (bits) {
        const i = word * 32 + 31 - Math.clz32(bits & -bits);
        if (i >= rows.length) break;
        bits &= bits - 1;
        const { start: [x, y], end: [u, v] } = rows[i];
        if (Math.max(x,u) >= left && Math.max(y,v) >= bottom && Math.min(x,u) <= right && Math.min(y,v) <= top)
          matches.push(rows[i]);
      }
    }
    return matches;
  }
  async function query(x, y, u, v) {
    return (await select([x, y, u, v])).map(row => row.handle);
  }
  async function pick(x, y, radius) {
    if (!Number.isFinite(radius) || radius < 0) throw new RangeError("Invalid radius");
    let hit = null;
    let gap = radius;
    for (const { handle, start: [a,b], end: [u,v] } of await select([x-radius, y-radius, x+radius, y+radius], [x, y, radius, 1])) {
      const dx = u-a, dy = v-b;
      const square = dx*dx + dy*dy;
      const t = square ? Math.min(1, Math.max(0, ((x-a)*dx + (y-b)*dy)/square)) : 0;
      const d = Math.hypot(x-(a+t*dx), y-(b+t*dy));
      if (d < gap || (d === gap && hit === null)) { hit = handle; gap = d; }
    }
    return hit;
  }
  function close() {
    closed = true;
    gpu?.close();
    gpu = null;
    rows.length = 0;
  }
  return { get backend() { return gpu ? "gpu" : "cpu"; }, query, pick, close, [Symbol.dispose]: close };
}
