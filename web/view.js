import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { worker } from "cadaver";

const RED = 0xdc1f3a,
  GREY = 0xa9a9a6;
let engine, mesher;
const start = () =>
  (engine ??= fetch("cadaver.wasm")
    .then((r) => r.arrayBuffer())
    .then((b) => worker(b)));
let line = Promise.resolve();
const build = (input) =>
  (line = line
    .catch(() => {})
    .then(
      () =>
        new Promise((ok, no) => {
          mesher ??= new Worker("mesh.js", { type: "module" });
          mesher.onmessage = (e) => ok(e.data);
          mesher.onerror = no;
          mesher.postMessage(input, input instanceof ArrayBuffer ? [input] : []);
        }),
    ));

function studio() {
  const w = 1024,
    h = 512,
    d = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    d.fill(0.03 + (0.12 * ((i / w) | 0)) / h, i * 4, i * 4 + 3);
    d[i * 4 + 3] = 1;
  }
  const lamp = (left, right, low, high, power) => {
    for (let y = (low * h) | 0; y < high * h; y++)
      for (let x = (left * w) | 0; x < right * w; x++) d.fill(power, (y * w + x) * 4, (y * w + x) * 4 + 3);
  };
  lamp(0.05, 0.22, 0.62, 0.92, 7);
  lamp(0.3, 0.33, 0.35, 0.9, 16);
  lamp(0.55, 0.75, 0.72, 0.97, 5);
  lamp(0.8, 0.82, 0.3, 0.85, 14);
  lamp(0.42, 0.5, 0.8, 0.98, 8);
  const t = new T.DataTexture(d, w, h, T.RGBAFormat, T.FloatType);
  t.mapping = T.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function view(canvas, hooks = {}) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const back = 0x0a0a0a,
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(28, 1, 0.001, 100),
    ctl = new OrbitControls(cam, canvas);
  r.setClearColor(back);
  r.toneMapping = T.ACESFilmicToneMapping;
  scene.environment = studio();
  const sun = new T.DirectionalLight(0xfff6ea, 1.3);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  r.shadowMap.enabled = true;
  ctl.enableDamping = true;
  ctl.dampingFactor = 0.07;
  ctl.autoRotate = true;
  ctl.autoRotateSpeed = 0.55;
  ctl.addEventListener("start", () => {
    ctl.autoRotate = false;
    trip = null;
  });
  const pick = new T.WebGLRenderTarget(1, 1),
    ids = new T.Scene();
  const state = {
    boom: 0,
    want: 0,
    hot: -1,
    hidden: new Set(),
    groups: [],
    size: 1,
    center: new T.Vector3(),
    kind: "",
    shift: [0, 0],
    dots: true,
  };
  let trip,
    body,
    stats,
    screen,
    quad,
    rt,
    dirty = true,
    mouse,
    W = 1,
    H = 1,
    fresh = 1;
  {
    rt = new T.WebGLRenderTarget(4, 4, {
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      type: T.HalfFloatType,
    });
    screen = new T.Scene();
    quad = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { t: { value: rt.texture }, s: { value: new T.Vector2() } },
        vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `varying vec2 v;uniform sampler2D t;uniform vec2 s;float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}float b8(vec2 a){return b2(.25*a)*.0625+b2(.5*a)*.25+b2(a);}
      void main(){vec2 p=floor(v*s);vec3 c=texture2D(t,(p+.5)/s).rgb;float red=step(1.9*max(c.g,c.b)+.004,c.r);float l=red>.5?c.r*1.1:dot(c,vec3(.3,.6,.1));l=pow(clamp(l*.95,0.,1.),.72);float on=step(b8(p)+.09,l);gl_FragColor=vec4(mix(vec3(.039),red>.5?vec3(.91,.13,.24):vec3(.953,.949,.937),on),1.);}`,
      }),
    );
    quad.frustumCulled = false;
    screen.add(quad);
  }
  const fit = () => {
    const b = canvas.getBoundingClientRect();
    W = Math.max(1, b.width | 0);
    H = Math.max(1, b.height | 0);
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.setSize(W, H, false);
    cam.aspect = W / H;
    frame();
    if (rt) {
      const px = W > 700 ? 2 : 1.5;
      rt.setSize((W / px) | 0, (H / px) | 0);
      quad.material.uniforms.s.value.set((W / px) | 0, (H / px) | 0);
    }
  };
  const frame = () => {
    cam.clearViewOffset();
    cam.setViewOffset(W, H, -state.shift[0] * W, -state.shift[1] * H, W, H);
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(canvas);
  const aim = (a = 0.95, e = 0.24, k = 1) => {
    const d = ((((state.size * 1.5) / Math.tan((cam.fov * Math.PI) / 360)) * 0.5) / Math.min(1, cam.aspect * 0.9)) * k;
    cam.near = state.size / 1500;
    cam.far = state.size * 30;
    ctl.target.copy(state.center);
    ctl.minDistance = state.size * 0.01;
    ctl.maxDistance = state.size * 6;
    cam.position
      .set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
      .multiplyScalar(d)
      .add(state.center);
    frame();
    ctl.update();
  };
  function clear() {
    if (body) {
      scene.remove(body);
      body.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
    }
    ids.clear();
    body = new T.Group();
    scene.add(body);
    state.groups = [];
    state.hidden.clear();
    state.hot = state.pin = state.at = -1;
    state.sets = state.dxf = null;
    trip = null;
    ctl.minDistance = 0;
  }
  function solid(m) {
    clear();
    const P = new T.BufferAttribute(m.pos, 3),
      N = new T.BufferAttribute(m.nor, 4, true),
      all = new T.Box3();
    m.groups.forEach((q, i) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(m.pos.subarray(q.start * 3, (q.start + q.count) * 3), 3));
      const n = new T.InterleavedBuffer(m.nor.subarray(q.start * 4, (q.start + q.count) * 4), 4);
      g.setAttribute("normal", new T.InterleavedBufferAttribute(n, 3, 0, true));
      const b = new T.Box3(new T.Vector3(...q.box.slice(0, 3)), new T.Vector3(...q.box.slice(3)));
      all.union(b);
      g.boundingBox = b;
      g.boundingSphere = b.getBoundingSphere(new T.Sphere());
      const c = new T.Color(/^#(c8102a|ff0000)$/i.test(q.rgb) ? RED : GREY),
        mat = new T.MeshStandardMaterial({ color: c, metalness: 0.9, roughness: 0.42, side: T.DoubleSide });
      const o = new T.Mesh(g, mat);
      o.castShadow = o.receiveShadow = true;
      body.add(o);
      const id = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color: new T.Color().setRGB(((i + 1) & 255) / 255, ((i + 1) >> 8) / 255, 0, T.LinearSRGBColorSpace),
          side: T.DoubleSide,
          toneMapped: false,
        }),
      );
      ids.add(id);
      state.groups.push({
        ...q,
        mesh: o,
        id,
        color: c.clone(),
        paint: new T.Color(q.rgb),
        mid: b.getCenter(new T.Vector3()),
        faces: q.count / 3,
      });
    });
    all.getCenter(state.center);
    state.size = all.getSize(new T.Vector3()).length();
    state.kind = "solid";
    state.groups.forEach((g) => {
      g.way = g.mid.clone().sub(state.center);
    });
    sun.position.copy(state.center).add(new T.Vector3(0.35, 1.3, 0.8).multiplyScalar(state.size));
    sun.target.position.copy(state.center);
    Object.assign(sun.shadow.camera, {
      left: -state.size,
      right: state.size,
      top: state.size,
      bottom: -state.size,
      near: state.size * 0.01,
      far: state.size * 4,
    });
    sun.shadow.camera.updateProjectionMatrix();
    ctl.enableRotate = true;
    ctl.touches.ONE = T.TOUCH.ROTATE;
    ctl.autoRotate = true;
    aim(hooks.angle ?? 0.95, hooks.tilt ?? 0.24, hooks.zoom ?? 1);
    ctl.mouseButtons.LEFT = T.MOUSE.ROTATE;
    fresh = 0;
  }
  function flat(m) {
    clear();
    const w = m.box[2] - m.box[0],
      h = m.box[3] - m.box[1],
      s = 1 / Math.max(w, h, 1e-9),
      ox = (m.box[0] + m.box[2]) / 2,
      oy = (m.box[1] + m.box[3]) / 2;
    const ink = (c) => {
      for (let i = 0; i < c.length; i += 3) {
        if (!state.colour) {
          const red = c[i] > 1.6 * Math.max(c[i + 1], c[i + 2]);
          if (!red) c[i] = c[i + 1] = c[i + 2] = 0.95;
        }
      }
      return c;
    };
    const move = (p) => {
      for (let i = 0; i < p.length; i += 3) {
        p[i] = (p[i] - ox) * s;
        p[i + 1] = (p[i + 1] - oy) * s;
      }
      return p;
    };
    const mk = (p, c, K, M) => {
      const raw = c.slice();
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(move(p), 3));
      g.setAttribute("color", new T.BufferAttribute(ink(c), 3));
      const o = new K(g, new M({ vertexColors: true, toneMapped: false, side: T.DoubleSide, transparent: true }));
      o.userData.raw = raw;
      body.add(o);
    };
    state.ink = ink;
    state.move = move;
    mk(m.tri, m.tcol, T.Mesh, T.MeshBasicMaterial);
    mk(m.pos, m.col, T.LineSegments, T.LineBasicMaterial);
    state.center.set(0, 0, 0);
    ctl.enableDamping = false;
    ctl.update();
    ctl.enableDamping = true;
    const room = hooks.room?.() ?? [0.9, 0.8];
    state.size = Math.max((h * s) / room[1], (w * s) / room[0] / cam.aspect) / 1.5;
    state.kind = "flat";
    ctl.autoRotate = false;
    ctl.enableRotate = false;
    ctl.touches.ONE = T.TOUCH.PAN;
    ctl.mouseButtons.LEFT = T.MOUSE.PAN;
    state.plane = { ox, oy, s, w: w * s, h: h * s };
    state.pos = m.pos;
    ctl.zoomToCursor = true;
    aim(Math.PI / 2, 0, Math.min(1, cam.aspect * 0.9));
    ctl.minDistance = 0.002;
    cam.near = 0.0005;
    cam.updateProjectionMatrix();
    fresh = 0;
  }
  async function open(buffer, name) {
    hooks.busy?.(name);
    const e = await start();
    let t = performance.now();
    const size = buffer.byteLength,
      d = await e.open(buffer),
      opened = performance.now() - t,
      sum = await d.summary();
    t = performance.now();
    const glb = await d.glb(),
      made = performance.now() - t;
    let m =
        glb.byteLength > 1000 && !hooks.plan?.(name) ? await build(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength)) : null,
      drawn = made;
    if (!m || !m.faces || m.faces < sum.entity_count / 2) {
      t = performance.now();
      const svg = await d.svg(1600, 1000);
      drawn = performance.now() - t;
      m = await build(svg);
    }
    const tables = await d.tables();
    hooks.drawing?.close?.();
    hooks.drawing = d;
    m.kind === "solid" ? solid(m) : flat(m);
    stats = {
      name,
      size,
      opened,
      drawn,
      kind: m.kind,
      entities: sum.entity_count,
      version: sum.version,
      faces: m.faces || 0,
      model: glb.byteLength > 1000,
      extents: sum.extents,
      layers:
        m.kind === "solid"
          ? state.groups
              .map((g, i) => ({ i, name: g.name, faces: g.faces, rgb: g.rgb }))
              .sort((a, b) => b.faces - a.faces)
          : tables.layers.map((l, i) => ({ i, name: l.name })),
    };
    state.want = state.boom = 0;
    hooks.ready?.(stats);
    if (m.kind === "flat" && hooks.layers && sum.entity_count < 400000) layers(d).catch(() => {});
    return stats;
  }
  async function layers(d) {
    const e = await start(),
      dxf = await d.save("dxf"),
      t = await build({ dxf }),
      q = await e.open(t.data.buffer);
    let svg;
    try {
      svg = await q.svg(1600, 1000);
    } finally {
      await q.close();
    }
    const sets = await build({ svg, names: t.names });
    if (hooks.drawing !== d || state.kind !== "flat") return;
    const { ox, oy, s } = state.plane;
    state.dxf = dxf;
    const near = (b) => [(b[0] - ox) * s, (b[1] - oy) * s, (b[2] - ox) * s, (b[3] - oy) * s];
    state.sets = sets.map((g) => ({ ...g, pos: state.move(g.pos), tri: state.move(g.tri), spots: g.spots.map(near) }));
    hooks.layers?.(state.sets);
  }
  async function redraw() {
    const d = hooks.drawing,
      e = await start(),
      t = await build({ dxf: state.dxf, off: [...state.hidden] }),
      q = await e.open(t.data.buffer);
    let svg;
    try {
      svg = await q.svg(1600, 1000);
    } finally {
      await q.close();
    }
    const m = await build(svg);
    if (hooks.drawing !== d || !state.dxf) return;
    for (const o of [...body.children])
      if (!o.userData.top) {
        body.remove(o);
        o.geometry.dispose();
        o.material.dispose();
      }
    for (const [p, c, K, M] of [
      [m.tri, m.tcol, T.Mesh, T.MeshBasicMaterial],
      [m.pos, m.col, T.LineSegments, T.LineBasicMaterial],
    ]) {
      const g = new T.BufferGeometry(),
        raw = c.slice();
      g.setAttribute("position", new T.BufferAttribute(state.move(p), 3));
      g.setAttribute("color", new T.BufferAttribute(state.ink(c), 3));
      const o = new K(g, new M({ vertexColors: true, toneMapped: false, side: T.DoubleSide, transparent: true }));
      o.userData.raw = raw;
      body.add(o);
    }
    state.pos = m.pos;
    fade();
  }
  const fade = () => {
    if (state.kind === "flat")
      for (const o of body.children)
        if (!o.userData.top) {
          const on = state.at < 0;
          if (o.material.vertexColors !== on) {
            o.material.vertexColors = on;
            o.material.needsUpdate = true;
          }
          o.material.color.set(on ? 0xffffff : 0x3b3a38);
        }
  };
  function colour(on) {
    state.colour = on;
    if (state.kind !== "flat") return;
    for (const o of body.children)
      if (o.userData.raw) {
        const a = o.geometry.getAttribute("color");
        a.copyArray(state.ink(o.userData.raw.slice()));
        a.needsUpdate = true;
      }
  }
  function hide(i) {
    state.hidden.has(i) ? state.hidden.delete(i) : state.hidden.add(i);
    if (state.kind === "flat") redraw();
  }
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const fly = (target, place) => {
    ctl.autoRotate = false;
    trip = { t: 0, a: ctl.target.clone(), b: target, c: cam.position.clone(), d: place };
  };
  const span = (w, h) => {
    const [rw, rh] = hooks.room?.() ?? [0.9, 0.8];
    return (Math.max(h / rh, w / rw / cam.aspect) * 0.5) / Math.tan((cam.fov * Math.PI) / 360);
  };
  function whole() {
    focus(-1);
    if (state.kind === "flat") fly(new T.Vector3(), new T.Vector3(0, 0, span(state.plane.w, state.plane.h)));
    else
      fly(
        state.center.clone(),
        cam.position
          .clone()
          .sub(ctl.target)
          .setLength(
            ((((state.size * 1.5) / Math.tan((cam.fov * Math.PI) / 360)) * 0.5) / Math.min(1, cam.aspect * 0.9)) *
              (hooks.zoom ?? 1),
          )
          .add(state.center),
      );
  }
  function next(i) {
    if (state.at !== i) return focus(i, 0);
    const n = state.kind === "flat" ? state.sets[i].spots.length : 1;
    state.spot + 1 < n ? focus(i, state.spot + 1) : whole();
  }
  function focus(i, spot = 0) {
    state.spot = spot;
    for (const o of body.children.filter((o) => o.userData.top)) {
      body.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
    state.at = i;
    if (state.kind === "solid") {
      state.groups.forEach((g, k) => {
        const m = g.mesh.material,
          ghost = i >= 0 && k !== i;
        if (m.transparent !== ghost) {
          m.transparent = ghost;
          m.opacity = ghost ? 0.055 : 1;
          m.depthWrite = !ghost;
          m.needsUpdate = true;
          g.mesh.castShadow = !ghost;
        }
      });
      if (i >= 0) {
        const g = state.groups[i],
          d = Math.hypot(...[0, 1, 2].map((k) => g.box[k + 3] - g.box[k])),
          to = g.mid.clone().addScaledVector(g.way, state.boom * 1.15);
        fly(
          to,
          cam.position
            .clone()
            .sub(ctl.target)
            .setLength((Math.max(d, state.size * 0.012) * 0.95) / Math.tan((cam.fov * Math.PI) / 360))
            .add(to),
        );
      }
      hooks.focus?.(i);
      return;
    }
    if (i >= 0) {
      const g = state.sets[i];
      for (const [p, K, M] of [
        [g.tri, T.Mesh, T.MeshBasicMaterial],
        [g.pos, T.LineSegments, T.LineBasicMaterial],
      ]) {
        const q = new T.BufferGeometry();
        q.setAttribute("position", new T.BufferAttribute(p, 3));
        const o = new K(
          q,
          new M({ color: RED, toneMapped: false, side: T.DoubleSide, transparent: true, depthTest: false }),
        );
        o.userData.top = true;
        o.renderOrder = 2;
        body.add(o);
      }
      const b = g.spots[spot] ?? [-0.5, -0.5, 0.5, 0.5],
        w = b[2] - b[0],
        h = b[3] - b[1],
        x = (b[0] + b[2]) / 2,
        y = (b[1] + b[3]) / 2;
      fly(new T.Vector3(x, y, 0), new T.Vector3(x, y, span(Math.max(w, 0.01), Math.max(h, 0.01)) * 1.08));
    }
    fade();
    hooks.focus?.(i);
  }
  const ray = new T.Vector3();
  function plot(x, y) {
    ray.set(x, y, 0).project(cam);
    return [((ray.x + 1) / 2) * W, ((1 - ray.y) / 2) * H];
  }
  function snap(px, py) {
    ray
      .set((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5)
      .unproject(cam)
      .sub(cam.position);
    const k = -cam.position.z / ray.z,
      x = cam.position.x + ray.x * k,
      y = cam.position.y + ray.y * k,
      r = (12 * 2 * cam.position.z * Math.tan((cam.fov * Math.PI) / 360)) / H,
      p = state.pos;
    let best = r * r,
      u = x,
      v = y,
      hit = false;
    for (let i = 0; i < p.length; i += 3) {
      const a = p[i] - x;
      if (a > r || a < -r) continue;
      const b = p[i + 1] - y,
        d = a * a + b * b;
      if (d < best) {
        best = d;
        u = p[i];
        v = p[i + 1];
        hit = true;
      }
    }
    return { x: u, y: v, hit };
  }
  const box = new T.Vector3();
  let last = performance.now(),
    probe = 0;
  function hover(now) {
    if (!mouse || state.kind !== "solid" || now - probe < 70) return;
    probe = now;
    state.groups.forEach((g) => {
      g.id.position.copy(g.mesh.position);
      g.id.visible = g.mesh.visible;
    });
    const old = cam.view && { ...cam.view };
    cam.setViewOffset(W, H, -state.shift[0] * W + mouse[0], -state.shift[1] * H + mouse[1], 1, 1);
    cam.updateProjectionMatrix();
    r.setRenderTarget(pick);
    r.setClearColor(0, 0);
    r.clear();
    const tm = r.toneMapping;
    r.toneMapping = T.NoToneMapping;
    r.render(ids, cam);
    const px = new Uint8Array(4);
    r.readRenderTargetPixels(pick, 0, 0, 1, 1, px);
    r.toneMapping = tm;
    r.setRenderTarget(null);
    r.setClearColor(back, 1);
    frame();
    const k = px[0] + px[1] * 256 - 1;
    if (k !== state.hot) {
      state.hot = k;
      hooks.hover?.(k >= 0 ? state.groups[k] : null);
    }
  }
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (trip) {
      trip.t = Math.min(1, trip.t + dt / 0.7);
      const u = ease(trip.t);
      ctl.target.lerpVectors(trip.a, trip.b, u);
      cam.position.lerpVectors(trip.c, trip.d, u);
      if (trip.t === 1) trip = null;
    }
    ctl.update(dt);
    state.boom += (state.want - state.boom) * (1 - Math.exp(-dt * 7));
    hover(now);
    fresh = Math.min(1, fresh + dt / 1.1);
    const z = 1 / (1 + state.boom * (hooks.back ?? 0.6));
    if (Math.abs(cam.zoom - z) > 1e-4) {
      cam.zoom = z;
      cam.updateProjectionMatrix();
    }
    const n = state.groups.length;
    state.groups.forEach((g, i) => {
      g.mesh.visible = !state.hidden.has(i) && (fresh >= 1 || i / n <= 1 - Math.pow(1 - fresh, 2));
      g.mesh.position.copy(g.way).multiplyScalar(state.boom * 1.15);
      const hot = i === state.hot || i === state.pin || i === state.at;
      g.mesh.material.color.set(hot ? RED : state.at >= 0 ? GREY : state.dots ? g.color : g.paint);
      g.mesh.material.metalness = hot ? 0.2 : 0.9;
    });
    r.toneMappingExposure = state.dots ? 1.25 : 0.9;
    scene.environmentIntensity = state.dots ? 0.8 : 0.68;
    if (state.dots && state.kind !== "flat") {
      r.setRenderTarget(rt);
      r.render(scene, cam);
      r.setRenderTarget(null);
      r.render(screen, cam);
    } else r.render(scene, cam);
    hooks.frame?.(api);
  }
  canvas.addEventListener("pointermove", (e) => {
    const b = canvas.getBoundingClientRect();
    mouse = e.buttons ? null : [e.clientX - b.left, e.clientY - b.top];
  });
  canvas.addEventListener("pointerleave", () => {
    mouse = null;
    state.hot = -1;
    hooks.hover?.(null);
  });
  const api = {
    open,
    state,
    focus,
    next,
    whole,
    hide,
    colour,
    snap,
    plot,
    cam,
    ctl,
    aim,
    get stats() {
      return stats;
    },
    project(g) {
      box
        .copy(g.mid)
        .addScaledVector(g.way, state.boom * 1.15)
        .project(cam);
      return [((box.x + 1) / 2) * W, ((1 - box.y) / 2) * H, box.z];
    },
    shift(x, y) {
      state.shift = [x, y];
      frame();
    },
  };
  fit();
  requestAnimationFrame(tick);
  return api;
}

export function drops(api, { input, over }) {
  const take = async (f) => {
    if (!f) return;
    try {
      await api.open(await f.arrayBuffer(), f.name);
    } catch (e) {
      over?.(false, e.message || String(e));
    }
  };
  addEventListener("dragover", (e) => {
    e.preventDefault();
    over?.(true);
  });
  addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) over?.(false);
  });
  addEventListener("drop", (e) => {
    e.preventDefault();
    over?.(false);
    take(e.dataTransfer.files[0]);
  });
  input.addEventListener("change", () => {
    take(input.files[0]);
    input.value = "";
  });
  return take;
}
export async function sample(api, done) {
  const r = await fetch("engine.dwg"),
    size = +r.headers.get("content-length") || 12e6,
    parts = [];
  let got = 0;
  for (const reader = r.body.getReader(); ;) {
    const { done: end, value } = await reader.read();
    if (end) break;
    parts.push(value);
    got += value.length;
    done?.(Math.min(1, got / size));
  }
  return api.open(await new Blob(parts).arrayBuffer(), "engine.dwg");
}
export const num = (n) => Math.round(n).toLocaleString("en-US");
export const secs = (ms) => (ms / 1000).toFixed(2) + " s";
export const mega = (b) => (b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + " KB" : (b / 1e6).toFixed(1) + " MB");
export async function save(api, hooks, kind) {
  const d = hooks.drawing;
  if (!d) return;
  const { min, max } = api.stats.extents ?? { min: [1, 0], max: [2, 0] },
    tall = max[1] - min[1] > max[0] - min[0],
    b =
      kind === "glb"
        ? await d.glb()
        : kind === "pdf"
          ? await d.pdf(...(tall ? [842, 1191] : [1191, 842]))
          : await d.save(kind === "dxf" ? "dxf" : "dwg-ac32");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([b]));
  a.download = (api.stats?.name || "drawing").replace(/\.[^.]+$/, "") + "." + kind;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
