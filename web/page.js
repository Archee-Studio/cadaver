import { view, drops, sample, num, secs, mega, save } from "./view.js";
const $ = (s) => document.querySelector(s),
  body = document.body,
  hooks = { angle: 0.8, tilt: 0.2, zoom: 0.74, back: 0.95, room: () => (innerWidth > 800 ? [0.52, 0.72] : [0.9, 0.5]) };
const NS = "http://www.w3.org/2000/svg";
let marks = [];
function list(layers, live) {
  const top = Math.max(1, ...layers.map((l) => l.faces || l.lines || 0));
  $("#layers").replaceChildren(
    ...layers.slice(0, 400).map((l) => {
      const n = l.faces || l.lines || 0,
        r = document.createElement("div");
      r.className = "l";
      r.dataset.i = l.i;
      r.innerHTML = `<button class="go2"></button><i></i><button class="eye"></button>`;
      const [go, bar, eye] = r.children;
      go.textContent = l.name;
      if (n) {
        bar.innerHTML = `<u style="width:${Math.max(1, (n / top) * 100)}%"></u>`;
        eye.textContent = num(n);
      } else {
        bar.style.background = "none";
        if (live) r.classList.add("none");
      }
      if (!live || !n) {
        go.tabIndex = eye.tabIndex = -1;
        return r;
      }
      const label = (on) => {
        eye.textContent = on
          ? r.classList.contains("off")
            ? "show"
            : "hide"
          : r.classList.contains("off")
            ? "off"
            : num(n);
      };
      eye.setAttribute("aria-label", "Hide " + l.name);
      go.onclick = () => v.next(l.i);
      eye.onclick = () => {
        v.hide(l.i);
        r.classList.toggle("off", v.state.hidden.has(l.i));
        label(true);
      };
      r.onpointerenter = () => {
        label(true);
        v.state.pin = l.i;
      };
      r.onpointerleave = () => {
        label(false);
        v.state.pin = -1;
      };
      return r;
    }),
  );
}
hooks.layers = (sets) =>
  list(
    sets.map((g, i) => ({ i, name: g.name, lines: g.lines })).sort((a, b) => b.lines - a.lines),
    true,
  );
hooks.focus = (i) => document.querySelectorAll(".l").forEach((e) => e.classList.toggle("at", +e.dataset.i === i));
hooks.ready = (s) => {
  $("#err").textContent = "";
  body.classList.toggle("flat", s.kind === "flat");
  $("#boom").value = 0;
  const top = s.layers[0]?.faces || 1;
  list(s.layers, s.kind === "solid");
  const shown = s.name === "engine.dwg",
    take = $("#take");
  $("#demo").hidden = shown || !!take;
  if (take) {
    take.hidden = shown || (take.dataset.k === "glb" && !s.model);
    if (!shown && take.hidden) $("#err").textContent = "no 3D in this drawing";
  }
  measure(false);
  const rows = [
    ["name", s.name],
    ["size", mega(s.size)],
    ["version", s.version],
    ["entities", num(s.entities)],
    s.faces && ["faces", num(s.faces)],
    ["layers", num(s.layers.length)],
    ["opened in", secs(s.opened), 1],
    [s.kind === "solid" ? "3D in" : "plotted in", secs(s.drawn), 1],
  ].filter(Boolean);
  $("#info").replaceChildren(
    ...rows.flatMap(([a, b, c]) => {
      const t = document.createElement("dt"),
        d = document.createElement("dd");
      t.textContent = a;
      d.textContent = b;
      if (c) d.className = "r";
      return [t, d];
    }),
  );
  $("#lines").replaceChildren();
  $("#tags").replaceChildren();
  marks = [];
  if (s.kind === "solid") {
    const G = v.state.groups,
      want = [/^HEAD-LEFT/, /^CRANK$/, /^TURBO-FRONT-LEFT/, /^CHARGE-FRONT-RIGHT/, /^INTAKE-LEFT/];
    let pick = want.map((w) => G.findIndex((g) => w.test(g.name))).filter((i) => i >= 0);
    if (pick.length < 3) pick = s.layers.slice(0, 5).map((l) => l.i);
    marks = pick.map((i, k) => {
      const p = document.createElementNS(NS, "path"),
        c = document.createElementNS(NS, "circle"),
        t = document.createElement("span");
      c.setAttribute("r", 4);
      t.textContent = G[i].name.toLowerCase().replace(/-/g, " ");
      $("#lines").append(p, c);
      $("#tags").append(t);
      return { i, p, c, t, k };
    });
  }
};
hooks.frame = (a) => {
  draw();
  const W = innerWidth,
    n = marks.map((m) => ({ m, at: a.project(a.state.groups[m.i]) })).sort((x, y) => x.at[1] - y.at[1]);
  n.forEach(({ m, at }, k) => {
    const y = innerHeight * (0.14 + k * 0.17),
      x = W - 56 - m.t.offsetWidth,
      hot =
        a.state.hot === m.i ||
        a.state.pin === m.i ||
        (/^TURBO-FRONT-LEFT/.test(a.state.groups[m.i].name) && a.state.boom > 0.5);
    m.p.setAttribute("d", `M${at[0]} ${at[1]}L${x - 46} ${y}H${x - 6}`);
    m.c.setAttribute("cx", at[0]);
    m.c.setAttribute("cy", at[1]);
    m.t.style.left = x + "px";
    m.t.style.top = y + "px";
    for (const e of [m.p, m.t]) e.classList.toggle("hot", hot);
  });
};
hooks.hover = (g) =>
  document.querySelectorAll(".l.hot").forEach((e) => e.classList.remove("hot")) ||
  (g && document.querySelector(`.l[data-i="${v.state.hot}"]`)?.classList.add("hot"));
const v = view($("#c"), hooks);
const place = () => {
  const open = innerWidth > 800 && !body.classList.contains("wide");
  v.shift(open ? 0.15 : 0, innerWidth > 800 ? 0 : 0.12);
};
place();
addEventListener("resize", place);
const side = () => {
  const wide = body.classList.toggle("wide");
  $("#side").setAttribute("aria-expanded", !wide);
  place();
};
$("#side").onclick = side;
const demo = () =>
  sample(v, (x) => {
    $("#load").style.width = x < 1 ? x * 100 + "%" : 0;
  }).catch((e) => {
    $("#load").style.width = 0;
    $("#err").textContent = e.message;
  });
$("#demo").onclick = demo;
$("#home").onclick = () => (location.pathname === "/" ? demo() : location.assign("/"));
const take = $("#take");
if (take) take.onclick = () => save(v, hooks, take.dataset.k);
hooks.plan = (name) => take?.dataset.k === "pdf" && name !== "engine.dwg";
$("#fit").onclick = () => v.whole();
let rule = false,
  ends = [],
  live = null;
function measure(on) {
  rule = on;
  ends = [];
  live = null;
  $("#rule").setAttribute("aria-pressed", on);
  body.classList.toggle("rule", on);
  $("#mark").replaceChildren();
}
$("#rule").onclick = () => measure(!rule);
const here = (e) => {
  const b = $("#c").getBoundingClientRect();
  return v.snap(e.clientX - b.left, e.clientY - b.top);
};
let down = null;
$("#c").addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
$("#c").addEventListener("pointermove", (e) => {
  if (rule && !e.buttons && ends.length < 2) live = here(e);
});
$("#c").addEventListener("pointerup", (e) => {
  if (!rule || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  if (ends.length === 2) ends = [];
  ends.push(here(e));
});
function draw() {
  if (!rule) return;
  const p = [...ends, ...(ends.length < 2 && live ? [live] : [])],
    q = p.map((a) => v.plot(a.x, a.y));
  let o = "";
  if (q.length === 2) {
    const s = v.state.plane.s,
      d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / s,
      t = d.toLocaleString("en-US", { maximumFractionDigits: 2 }),
      w = t.length * 8.6 + 14,
      x = (q[0][0] + q[1][0]) / 2,
      y = (q[0][1] + q[1][1]) / 2;
    o = `<path d="M${q[0]}L${q[1]}"/><rect x="${x - w / 2}" y="${y - 12}" width="${w}" height="24"/><text x="${x}" y="${y + 5}">${t}</text>`;
  }
  o += q.map((a, i) => (p[i].hit ? `<circle cx="${a[0]}" cy="${a[1]}" r="5"/>` : "")).join("");
  $("#mark").innerHTML = o;
}
$("#colour").onchange = (e) => v.colour(e.target.checked);
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "\\") side();
  else if (e.key === "f") v.whole();
  else if (e.key === "m" && body.classList.contains("flat")) measure(!rule);
  else if (e.key === "Escape") {
    if (rule) measure(false);
    else if (v.state.at >= 0) v.whole();
  }
});
drops(v, {
  input: $("#file"),
  over: (on, e) => {
    body.classList.toggle("over", on);
    if (e) $("#err").textContent = e;
  },
});
const dots = $("#dots");
try {
  dots.checked = localStorage.dots !== "off";
} catch {}
v.state.dots = dots.checked;
dots.onchange = () => {
  v.state.dots = dots.checked;
  try {
    localStorage.dots = dots.checked ? "on" : "off";
  } catch {}
};
$("#boom").oninput = (e) => (v.state.want = e.target.value / 100);
document.querySelectorAll("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("on", x === b));
      $("#layers").hidden = b.dataset.t !== "layers";
      $("#info").hidden = b.dataset.t !== "file";
      $("#get").hidden = b.dataset.t !== "get";
      $("#help").hidden = b.dataset.t !== "help";
    }),
);
$("#out").onclick = (e) => e.target.dataset.k && save(v, hooks, e.target.dataset.k);
$("#get").onclick = async (e) => {
  if (e.target.tagName !== "BUTTON") return;
  await navigator.clipboard.writeText(e.target.previousElementSibling.textContent);
  e.target.textContent = "copied";
  setTimeout(() => (e.target.textContent = "copy"), 1500);
};
demo();
