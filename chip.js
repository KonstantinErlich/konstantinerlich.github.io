// The chip picture is made of images rendered once from the GDS files. Opening a block loads the SEM renderer (sem.js?v=440d9a52)
// and builds the 3D view from the layer outlines in data.js (nm). To add a block, see website-bake/README.md.
'use strict';

const BLOCKS = [
  { id: 'inv', hash: 'inverter', name: 'Inverter', turn: 58,
    text: 'CMOS inverter, 1 µm/0.15 µm NMOS and 2.5 µm/0.15 µm PMOS.',
    cond: 'Simulated with layout parasitics, typical corner, 27 °C, 1.8 V, 10 fF load.',
    rows: [['Propagation delay', '34.2 ps'], ['Rise time, 10–90 %', '56.3 ps'], ['Fall time, 90–10 %', '43.8 ps'], ['Switching threshold', '0.882 V'], ['Energy per cycle', '46 fJ'], ['Area', '5.5 µm²'], ['Checks', 'DRC clean, LVS match']],
    plot: { names: ['in', 'out'], at: [[130, 1.66], [130, .09]], x: 'Time (ps)', y: 'V', xt: [0, 100, 200, 300], yt: [0, .6, 1.2, 1.8], yr: [-.15, 2] } },
  { id: 'sram', hash: 'sram', name: 'SRAM cell', turn: 32,
    text: 'Six-transistor memory cell, one bit. Pull-down NMOS 0.84 µm, access NMOS and pull-up PMOS 0.42 µm wide, all 0.15 µm long.',
    cond: 'Simulated with layout parasitics, typical corner, 27 °C, 1.8 V, 50 fF on each bitline. Times are from the wordline at half supply. Margins are mean ± 1 σ of 500 cells with random mismatch.',
    rows: [['Write time, both nodes past half supply', '86 ps'], ['Read, 100 mV on the bitline', '59 ps'], ['Highest voltage on the low node in a read', '0.16 V'], ['Read noise margin', '0.40 ± 0.02 V'], ['Hold noise margin', '0.69 ± 0.01 V'], ['Write margin', '0.64 ± 0.05 V'], ['Area per cell in an array', '8.8 µm²'], ['Checks', 'DRC clean, LVS match']],
    plot: { names: ['WL', 'Q', 'QB'], at: [[3.5, 2.02], [6.6, 1.55], [6.6, .12]], x: 'Time (ns): write 1, read 1, write 0, read 0', y: 'V', xt: [0, 5, 10, 15, 20, 25], yt: [0, .6, 1.2, 1.8], yr: [-.15, 2.2] } },
];

const $ = id => document.getElementById(id), NM = 1000;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- the chip
for (const b of BLOCKS) {
  b.d = CHIP[b.id]; const a = document.querySelector(`#projects a[href="#${b.hash}"]`); b.img = el('img'); b.img.alt = ''; a.className = 'layout'; a.append(b.img); // the name stays for screen readers
}

const light = () => document.documentElement.dataset.theme === 'light';
const pictures = () => { for (const b of BLOCKS) b.img.src = `img/${light() ? 'color' : 'sem'}_${b.id}.webp?v=f12d7c6c`; };
pictures();

let cur = null;
function route() {
  const b = BLOCKS.find(b => '#' + b.hash === location.hash) || null; if (b === cur && b) return;
  cur = b; $('chip').hidden = !!b; $('detail').hidden = !b; document.title = (b ? b.name + ' - ' : '') + 'Konstantin Erlich'; scrollTo(0, 0);
  if (!b) return;
  const t = el('table'); for (const [k, v] of b.rows) { const r = el('tr'), h = el('th', '', k); h.scope = 'row'; r.append(h, el('td', '', v)); t.append(r); }
  const info = el('div'), data = el('div'), fig = el('div', 'plot'); info.append(el('h1', '', b.name), el('p', '', b.text)); data.append(t, el('p', 'cond', b.cond)); fig.append(plot(b.plot, b.d.plot)); $('facts').replaceChildren(info, data, fig);
  open3d(b).catch(e => { console.error(e); $('facts').prepend(el('p', 'cond', 'The 3D view needs a browser with WebGL2.')); });
}
addEventListener('hashchange', route);
addEventListener('keydown', e => { if (e.key === 'Escape' && cur) location.hash = ''; });

// ---------- 3D view
const cv = $('view'), MAT = { sub: [.27, .03], w: [.84, .05], al: [.56, .2], tin: [.64, .1], poly: [.5, .08], diff: [.4, .04], si: [.29, .03] };
// layer colors of the light mode, from gdsview's stacks.json
const COLOR = { substrate: '#c3c8cf', 'n-well': '#c8b27a', 'n+ diffusion': '#35a869', 'p+ diffusion': '#e0a32e', poly: '#d93a2b', licon: '#59606b', li1: '#8b62d6', mcon: '#59606b', met1: '#2b7be4', via1: '#59606b', met2: '#d5489b', via2: '#59606b', met3: '#18aeb0', via3: '#59606b', met4: '#f07f26', via4: '#59606b', met5: '#8c9c2a' };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const ROUND = { w: 1, al: .05, tin: .04, poly: .03, diff: .03 };
let R = null, scene = null, sc = null, queued = false, anim = 0, lib = null, moved = false;
const cam = { az: 0, el: 90, t: [0, 0, 0], ppu: 20 }; // ppu: CSS px per µm

const load = () => lib ??= new Promise((ok, no) => { const s = el('script'); s.src = 'sem.js?v=440d9a52'; s.onload = ok; s.onerror = no; document.head.append(s); });
// Fetches the renderer and compiles its shaders in the background, so that opening a block does not freeze the page.
let warmed = null;
const warm = () => warmed ??= load().then(async () => {
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }), x = gl && gl.getExtension('KHR_parallel_shader_compile'); if (!x) return;
  const ps = SEM.SHADERS.map(src => { const p = gl.createProgram(); src.forEach((s, i) => { const h = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }); gl.linkProgram(p); return p; });
  for (const t = performance.now(); performance.now() - t < 8000 && !ps.every(p => gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR));) await new Promise(r => setTimeout(r, 30));
});
const area = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a; };

async function open3d(b) {
  cv.style.opacity = 0; $('pins').classList.add('wait'); await warm(); if (cur !== b) return; R ??= new SEM.Renderer(cv);
  model(b); $('cut').value = 0; moved = false; setCut();
  Object.assign(cam, fitted(0, 90)); cv.style.opacity = 1; turn(fitted(b.turn, 34), 1000, showPins); // start as in the chip picture, tilt, then name the pins
}

// Oxide is left out everywhere, also in the trenches between transistors: there the silicon is drawn up to its surface.
// Wells and diffusions lie in that surface (raised a few nm so that they show), diffusions only as deep as their junction.
const height = (l, d) => l.well ? { z0: l.z[0] / NM, z1: d.surf + .004 } : l.diff ? { z0: d.surf - d.junction, z1: d.surf + .008 } : { z0: l.z[0] / NM, z1: l.z[1] / NM };

// the meshes: worn edges for the SEM picture, as drawn for the colored one
function model(b) {
  if (scene) for (const g of [...scene.all, { buf: scene.box }]) R.free(g.buf);
  const d = b.d, B = d.box.map(v => v / NM), sub = d.surf, col = light(), mats = new Float32Array(256), colors = new Float32Array(256); mats.set(MAT.sub, 4); colors.set(rgb(COLOR.substrate), 4);
  const all = d.layers.map((l, i) => {
    const shapes = []; for (const r of l.p) { const q = r.map(v => v / NM); if (area(q) > 0 || !shapes.length) shapes.push([q]); else shapes[shapes.length - 1].push(q); } // holes follow their outline
    const m = SEM.build(shapes, col || l.m === 'si' ? undefined : { round: ROUND[l.m], ler: l.m === 'w' ? 0 : .0035 }); mats.set(l.n === 'p+ diffusion' ? [.47, .04] : MAT[l.m], (4 + i) * 4);
    colors.set([...rgb(COLOR[l.n] || '#59606b'), l.m === 'al' || l.m === 'tin' ? 1 : 0], (4 + i) * 4);
    return { l, id: 4 + i, m, buf: R.upload(m), ...height(l, d), via: l.m === 'w' };
  });
  const names = [...new Set([...all].sort((a, b) => b.z0 - a.z0).map(g => g.l.n)), 'substrate'], ids = new Int16Array(128).fill(-1); ids[1] = names.length - 1; for (const g of all) ids[g.id] = names.indexOf(g.l.n);
  scene = { b, d, B, col, sub: [sub - 1.1, sub], top: Math.max(...all.map(g => g.z1)) + .12, all, mats, colors, names, ids, spots: [], box: R.upload(SEM.build([[[B[0], B[1], B[2], B[1], B[2], B[3], B[0], B[3]]]])) };
}
addEventListener('themechange', () => { pictures(); if (cur && scene && scene.b === cur) { model(cur); setCut(); } });

function setCut() { // take away everything in front of the plane y = c and close the cut faces
  const s = scene, v = +$('cut').value, c = s.B[1] + (s.B[3] - s.B[1]) * v * .98, on = v > 0, o = [], { slice, minus, union1 } = SEM;
  if (on) {
    const iv = k => union1(s.all.filter(g => g.l[k]).flatMap(g => slice(g.m.e, 1, c))), gone = iv('gate'); let p = 5;
    o.push([s.B[0], s.B[2], s.sub[0], s.sub[1], 1, 1]);
    for (const g of s.all) {
      const r = slice(g.m.e, 1, c), [z0, z1] = [g.z0, g.z1];
      if (g.l.well) for (const [x, y] of r) o.push([x, y, z0, z1, g.id, 3]);
      else if (g.l.diff) for (const [x, y] of minus(r, gone)) o.push([x, y, z0, z1, g.id, 4]); // no doping under a gate
      else { p++; for (const [x, y] of r) o.push([x, y, z0, z1, g.id, p]); }
    }
  }
  R.setCaps([[], o]);
  sc = { groups: [{ buf: s.box, z0: s.sub[0], z1: s.sub[1], id: 1 }, ...s.all], zcaps: [], cut: [0, c, 0], on: [0, on ? -1 : 0, 0], colors: s.colors, mats: s.mats, zs: 1, eps: 4e-6, heavy: false, below: false }; relabel = true; touch();
}

const rad = d => d * Math.PI / 180;
function basis(c) { const a = rad(c.az), e = rad(c.el), p = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)], r = [Math.cos(a), Math.sin(a), 0]; return { right: r, up: SEM.V.cross(p, r), fwd: p.map(x => -x) }; }
function corners() { const s = scene, o = []; for (const x of [s.B[0], s.B[2]]) for (const y of [s.B[1], s.B[3]]) for (const z of [s.sub[0], s.top]) o.push([x, y, z]); return o; }
const centre = () => { const s = scene; return [(s.B[0] + s.B[2]) / 2, (s.B[1] + s.B[3]) / 2, (s.sub[0] + s.top) / 2]; };
function fitted(az, el) {
  const V = SEM.V, c = { az, el, t: centre() }, { right, up } = basis(c); let w = 0, h = 0;
  for (const p of corners()) { const d = V.add(p, c.t, -1); w = Math.max(w, Math.abs(V.dot(d, right))); h = Math.max(h, Math.abs(V.dot(d, up))); }
  c.ppu = Math.min((cv.clientWidth / 2 - (cv.clientWidth < 700 ? 4 : 130)) / w, (cv.clientHeight - 150) / 2 / h) * .94; return c;
}
let relabel = false, settle = 0;
const showPins = () => { if ($('pins').classList.contains('wait')) { relabel = 'show'; touch(); } }; // once the next picture is drawn and its layers are found
const stop = () => { cancelAnimationFrame(anim); moved = true; showPins(); }; // the visitor takes over
function turn(to, ms, done) {
  cancelAnimationFrame(anim); const f = { ...cam, t: [...cam.t] }, da = ((to.az - f.az + 540) % 360) - 180, D = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : ms; let t0 = 0;
  const set = u => { const k = 1 - (1 - u) ** 3; cam.az = f.az + da * k; cam.el = f.el + (to.el - f.el) * k; cam.t = f.t.map((x, i) => x + (to.t[i] - x) * k); cam.ppu = f.ppu * (to.ppu / f.ppu) ** k; touch(); };
  const step = t => { t0 ||= t; const u = clamp((t - t0) / D, 0, 1); set(u); if (u < 1) anim = requestAnimationFrame(step); else done?.(); };
  if (!D) { set(1); done?.(); } else { set(0); anim = requestAnimationFrame(() => anim = requestAnimationFrame(step)); } // the first drawing can be slow, so the clock starts after it
}
function touch() { clearTimeout(settle); settle = setTimeout(() => { if (cur && scene && R.last) { findLayers(); labels(); } }, 160); if (R) R.frame = 0; if (!queued) { queued = true; requestAnimationFrame(paint); } }
function paint() { // keeps drawing only until the picture is clean, then stops
  queued = false; if (!sc || !cur) return; const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(devicePixelRatio || 1, W < 700 ? 1.5 : 2), c = centre(), k = corners(); if (!W) return;
  R.resize(Math.round(W * dpr), Math.round(H * dpr));
  if (!R.frame) { const t = 90 / cam.ppu, p = 10 ** Math.floor(Math.log10(t)), v = [5, 2, 1].find(m => m * p <= t) * p; $('scale').firstChild.style.width = v * cam.ppu + 'px'; $('scale').lastChild.textContent = v < 1 ? Math.round(v * NM) + ' nm' : v + ' µm'; }
  const fresh = !R.frame; if (fresh && !relabel) labels();
  const view = { ...basis(cam), target: cam.t, ppu: cam.ppu * dpr, persp: false, fov: .5, corners: k, center: c, radius: Math.hypot(...SEM.V.add(k[7], c, -1)), height: (scene.top - scene.sub[0]) * 1.5, ox: 0, oy: 0 };
  const look = scene.col ? { sem: false, kv: 5, contrast: 1, bright: 1, grain: 0, seed: 1, dpr, line: 1, dark: false, bg: [[.98, .98, .98], [.98, .98, .98]] } : { sem: true, kv: 5, contrast: 1, bright: 1.12, grain: .05, seed: 1, dpr, line: 0, dark: true, bg: [[0, 0, 0], [0, 0, 0]] };
  const more = R.draw(view, sc, look);
  if (fresh && relabel) { const show = relabel === 'show'; relabel = false; findLayers(); labels(); if (show) $('pins').classList.remove('wait'); }
  if (more && !queued) { queued = true; requestAnimationFrame(paint); }
}

// ---------- labels
const project = (p, W, H, { right, up } = basis(cam)) => { const d = SEM.V.add(p, cam.t, -1); return [W / 2 + SEM.V.dot(d, right) * cam.ppu, H / 2 - SEM.V.dot(d, up) * cam.ppu]; };
const draw = (t, a, x) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; $('pins').append(e); };
function labels() { const W = cv.clientWidth, H = cv.clientHeight; $('pins').replaceChildren(); if ($('showlayers').checked) layers(W, H); if ($('showpins').checked) pins(W, H); }

// layer names stand in a column left of the model, top layer first, each joined to a spot where that layer can be seen
function column(W, H, n) {
  const k = corners().map(p => project(p, W, H)), small = W < 700, gap = small ? 18 : 29, ys = k.map(p => p[1]), mid = clamp((Math.min(...ys) + Math.max(...ys)) / 2, n * gap / 2 + 20, H - n * gap / 2 - 60);
  return { x: clamp(Math.min(...k.map(p => p[0])) - 24, small ? 84 : 128, W / 2), y: i => mid + (i - (n - 1) / 2) * gap };
}
const gone = p => sc.on[1] && p[1] < sc.cut[1] - .02; // cut away; spots on the cut face itself stay
function findLayers() { // reads which layer each pixel shows and picks the closest clean spot for every name
  const s = scene, gl = R.gl, K = 3, w = Math.floor(R.w / K), h = Math.floor(R.h / K), W = cv.clientWidth, H = cv.clientHeight, q = R.w / W; if (!w || !h) return;
  if (R.lw !== w || R.lh !== h) { if (R.lF) { gl.deleteFramebuffer(R.lF); gl.deleteTexture(R.lT); } R.lT = R.tex(gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE); R.lF = R.fbo([R.lT]); R.lw = w; R.lh = h; }
  const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.gF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.lF); gl.blitFramebuffer(0, 0, w * K, h * K, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, R.lF); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const at = (i, j) => s.ids[px[(j * w + i) * 4 + 3] & 127], N = s.names.length, seen = new Uint8Array(N), best = new Float32Array(N).fill(1e9), spot = []; // rows count from the bottom
  const j0 = Math.ceil(64 * q / K), j1 = h - Math.ceil(12 * q / K); for (let j = Math.max(j0, 1); j < j1; j++) for (let i = 1; i < w - 1; i++) { const n = at(i, j); if (n >= 0) seen[n] = 1; }
  const on = s.names.map((_, n) => n).filter(n => seen[n]), c = column(W, H, on.length), row = []; on.forEach((n, i) => row[n] = c.y(i));
  const cost = (n, x, y) => x < c.x + 14 ? 1e9 : x - c.x + 2 * Math.abs(y - row[n]);
  for (let j = Math.max(j0, 1); j < j1; j++) for (let i = 1; i < w - 1; i++) {
    const n = at(i, j); if (n < 0) continue; let v = cost(n, (i * K + 1.5) / q, H - (j * K + 1.5) / q); if (v >= best[n]) continue;
    if (at(i - 1, j) !== n || at(i + 1, j) !== n || at(i, j - 1) !== n || at(i, j + 1) !== n) v += 60; if (v < best[n]) { best[n] = v; spot[n] = [i, j]; }
  }
  s.spots = s.names.map((_, n) => {
    if (!spot[n]) return null; const old = s.spots[n];
    if (old && !gone(old)) { const [x, y] = project(old, W, H), i = Math.floor(x * q / K), j = Math.floor((H - y) * q / K); if (i > 0 && j >= j0 && i < w - 1 && j < j1 && at(i, j) === n && cost(n, x, y) < best[n] * 1.6 + 40) return old; } // still good: no jump
    const p = R.pick(spot[n][0] * K + 1, R.h - 1 - (spot[n][1] * K + 1)); return p && p.p;
  });
}
function layers(W, H) {
  const s = scene, L = []; s.spots.forEach((p, n) => { if (!p || gone(p)) return; const [x, y] = project(p, W, H); if (x > 0 && x < W && y > 0 && y < H) L.push({ n: s.names[n], x, y }); });
  const c = column(W, H, L.length);
  L.forEach((l, i) => { const y = c.y(i); draw('line', { class: 'layer', x1: c.x + 7, y1: y, x2: l.x, y2: l.y }); draw('circle', { class: 'layer', cx: l.x, cy: l.y, r: 3 }); });
  L.forEach((l, i) => { const y = c.y(i); if (s.col) draw('circle', { cx: c.x + 4, cy: y, r: 4.5, style: 'fill:' + (COLOR[l.n] || '#59606b') }); draw('text', { class: 'layer', x: c.x - (s.col ? 6 : 0), y: y + 4.5 }, l.n); });
}

// pin names float above their metal, joined to it by a line; neighbours are pushed apart until all can be read
const LIFT = 58;
function pins(W, H) {
  const s = scene, b = basis(cam), L = [];
  for (const [n, x, y, z] of s.d.pins) {
    if (sc.on[1] && y / NM < sc.cut[1]) continue; // cut away
    const [px, py] = project([x / NM, y / NM, z / NM], W, H, b);
    if (px < 0 || px > W || py < 0 || py > H) continue; const w = n.length * 9 + 14; L.push({ n, px, py, w, x: clamp(px, w / 2, W - w / 2), y: Math.max(20, py - LIFT) });
  }
  L.sort((a, b) => a.px - b.px);
  for (let k = 0; k < 60; k++) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], g = (a.w + b.w) / 2 - (b.x - a.x); if (g <= .1 || !(Math.abs(a.y - b.y) <= 20 || (b.y < a.y && a.y < b.py) || (a.y < b.y && b.y < a.py))) continue; // names, and names on another's line
    a.x = clamp(a.x - g / 2, a.w / 2, W - a.w / 2); b.x = clamp(b.x + g / 2, b.w / 2, W - b.w / 2);
  }
  for (const l of L) { draw('line', { x1: l.px, y1: l.py, x2: l.x, y2: l.y + 6 }); draw('circle', { cx: l.px, cy: l.py, r: 2.5 }); }
  for (const l of L) draw('text', { x: l.x, y: l.y }, l.n);
}
if (innerWidth < 700) $('showlayers').checked = false; // no room beside the model on a phone
$('showpins').onchange = $('showlayers').onchange = () => scene && labels();

const ptrs = new Map();
const orbit = (dx, dy) => { stop(); cam.az = (cam.az - dx * .35 + 360) % 360; cam.el = clamp(cam.el + dy * .35, 4, 90); touch(); };
// zooming in follows the pointer; zooming out retraces that path, so the model is centred again at its normal size
function zoom(k, x, y) {
  stop(); const V = SEM.V, { right, up } = basis(cam), r = cv.getBoundingClientRect(), f = fitted(cam.az, cam.el), n = clamp(cam.ppu * k, f.ppu * .5, 4000);
  const a = 1 / Math.max(cam.ppu, f.ppu), b = 1 / Math.max(n, f.ppu), o = 1 / f.ppu;
  if (n > cam.ppu) cam.t = V.add(V.add(cam.t, right, (x - r.left - r.width / 2) * (a - b)), up, -(y - r.top - r.height / 2) * (a - b));
  else { const g = o - a > 1e-12 ? (o - b) / (o - a) : 0; cam.t = cam.t.map((v, i) => f.t[i] + (v - f.t[i]) * g); }
  cam.ppu = n; touch();
}
// move the model sideways, never so far that its middle leaves the view's reach
function pan(dx, dy) {
  stop(); const V = SEM.V, { right, up } = basis(cam), [x0, y0, x1, y1] = scene.d.box, f = fitted(cam.az, cam.el).t, m = Math.max(x1 - x0, y1 - y0) / NM / 2;
  cam.t = V.add(V.add(cam.t, right, -dx / cam.ppu), up, dy / cam.ppu).map((v, i) => clamp(v, f[i] - m, f[i] + m)); touch();
}
cv.onpointerdown = e => { if (!scene) return; cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); };
cv.onpointermove = e => {
  const p = ptrs.get(e.pointerId); if (!p || !scene) return; const q = [e.clientX, e.clientY];
  if (ptrs.size === 2) { const o = [...ptrs].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(q[0] - o[0], q[1] - o[1]); pan((q[0] - p[0]) / 2, (q[1] - p[1]) / 2); if (a > 0) zoom(b / a, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); } else (e.shiftKey || e.buttons & 6 ? pan : orbit)(q[0] - p[0], q[1] - p[1]);
  ptrs.set(e.pointerId, q);
};
cv.oncontextmenu = e => e.preventDefault(); // right-drag moves the model
cv.onpointerup = cv.onpointercancel = cv.onlostpointercapture = e => ptrs.delete(e.pointerId);
cv.addEventListener('wheel', e => { if (!scene) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });
cv.ondblclick = () => { if (scene) { moved = false; turn(fitted(scene.b.turn, 34), 500, showPins); } };
cv.onkeydown = e => { const k = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] }[e.key]; if (k && scene) { e.preventDefault(); orbit(...k); } };
$('more').onclick = () => $('facts').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
$('cut').oninput = () => scene && setCut();
addEventListener('resize', () => { if (cur && scene) { if (!moved) turn(fitted(scene.b.turn, 34), 0, showPins); touch(); } });

// ---------- plots
// one frame for all curves, or with p.panels one frame per curve, stacked over the same x axis
function plot(p, d) {
  const NS = 'http://www.w3.org/2000/svg', P = p.panels || [p], W = 480, GAP = 14, H = P.length > 1 ? 400 : 270, L = p.panels ? 50 : 42, R = 14, T = 10, B = 42, h = (H - T - B - GAP * (P.length - 1)) / P.length, s = document.createElementNS(NS, 'svg'), col = p.names.length > 2 ? ['var(--axis)', 'var(--c1)', 'var(--c2)'] : ['var(--c1)', 'var(--c2)'];
  const add = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt) e.textContent = txt; s.append(e); return e; };
  const q = p.log ? Math.log10 : v => v, a = q(d.x[0]), b = q(d.x[d.x.length - 1]), X = v => L + (q(v) - a) / (b - a) * (W - L - R), top = k => T + k * (h + GAP), of = i => p.panels ? i : 0, Y = (v, k) => top(k) + (P[k].yr[1] - v) / (P[k].yr[1] - P[k].yr[0]) * h;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', p.names.join(', ') + ' against ' + p.x);
  P.forEach((f, k) => {
    add('rect', { x: L, y: top(k), width: W - L - R, height: h, style: 'fill:none;stroke:var(--frame)' });
    for (const v of f.yt) { add('line', { x1: L, x2: W - R, y1: Y(v, k), y2: Y(v, k), style: 'stroke:var(--grid)' }); add('text', { x: L - 6, y: Y(v, k) + 4, 'text-anchor': 'end' }, String(v).replace('-', '−') + (f.y === '°' ? '°' : v === f.yt[f.yt.length - 1] ? ' ' + f.y : '')); }
    for (const v of p.xt) add('line', { x1: X(v), x2: X(v), y1: top(k) + h, y2: top(k) + h - 5, style: 'stroke:var(--axis)' });
  });
  for (const v of p.xt) add('text', { x: X(v), y: H - B + 16, 'text-anchor': p.log && v === p.xt[p.xt.length - 1] ? 'end' : 'middle' }, p.log ? { 3: '1 k', 5: '100 k', 7: '10 M', 9: '1 G' }[Math.log10(v)] : String(v).replace('-', '−'));
  add('text', { x: (L + W - R) / 2, y: H - 8, 'text-anchor': 'middle' }, p.x);
  d.y.forEach((y, i) => add('polyline', { points: y.map((v, j) => X(d.x[j]).toFixed(1) + ',' + Y(v, of(i)).toFixed(1)).join(' '), style: 'fill:none;stroke:' + col[i], 'stroke-width': 1.6 }));
  p.names.forEach((n, i) => { add('text', { x: X(p.at[i][0]), y: Y(p.at[i][1], of(i)), style: 'fill:' + col[i] }, n); });
  return s;
}


route();
(window.requestIdleCallback || setTimeout)(() => warm().catch(() => {}));
