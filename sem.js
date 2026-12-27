// SEM renderer from gdsview, packed by website-bake/bundle.py. Don't edit here.
(() => {
'use strict';
const {build, slice, union1, minus, both, bbox} = (() => {
// Polygon work: union of touching shapes, corner rounding, triangulation, and the exact 2D line cut used for sections.
// A shape is [outer, hole, ...]; a ring is a flat [x,y,...] array, outer counter-clockwise, holes clockwise.

const bbox = p => { let a = 1e99, b = 1e99, c = -1e99, d = -1e99; for (let i = 0; i < p.length; i += 2) { const x = p[i], y = p[i + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };

function inRing(p, x, y) {
  let s = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) s = !s;
  return s;
}

class Grid {
  constructor(boxes) {
    this.b = boxes; this.m = new Map();
    let s = 0;
    for (const b of boxes) s += Math.max(b[2] - b[0], b[3] - b[1]);
    this.s = Math.max(s / Math.max(boxes.length, 1) * 1.5, .05);
    this.big = [];
    boxes.forEach((b, i) => { if ((b[2] - b[0]) * (b[3] - b[1]) > 400 * this.s * this.s) this.big.push(i); else this.each(b, l => l.push(i), true); });
  }
  each(b, f, make) {
    const s = this.s;
    for (let x = Math.floor((b[0] - 1e-5) / s); x <= Math.floor((b[2] + 1e-5) / s); x++) for (let y = Math.floor((b[1] - 1e-5) / s); y <= Math.floor((b[3] + 1e-5) / s); y++) {
      const k = x * 4194304 + y; let l = this.m.get(k);
      if (!l && make) this.m.set(k, l = []);
      if (l) f(l);
    }
  }
}

function insideTest(polys) {
  const boxes = polys.map(bbox), g = new Grid(boxes);
  return (x, y) => {
    let hit = false;
    const t = i => { const b = boxes[i]; if (!hit && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRing(polys[i], x, y)) hit = true; };
    g.big.forEach(t);
    if (!hit) g.each([x, y, x, y], l => l.forEach(t));
    return hit;
  };
}

const manhattan = p => { for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (Math.abs(p[i] - p[j]) > 1e-6 && Math.abs(p[i + 1] - p[j + 1]) > 1e-6) return false; return true; };

function merge(polys) {
  if (polys.length > 150000) return polys.map(p => [p]);
  const boxes = polys.map(bbox), g = new Grid(boxes), up = polys.map((_, i) => i);
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const e = 1e-5, touch = (a, b) => a[0] <= b[2] + e && b[0] <= a[2] + e && a[1] <= b[3] + e && b[1] <= a[3] + e;
  const join = (i, j) => { if (i !== j && touch(boxes[i], boxes[j])) up[find(i)] = find(j); };
  for (const l of g.m.values()) for (let i = 1; i < l.length; i++) for (let j = 0; j < i; j++) join(l[i], l[j]);
  for (const i of g.big) for (let j = 0; j < polys.length; j++) join(i, j);
  const cl = new Map(), out = [];
  polys.forEach((p, i) => { const r = find(i); let l = cl.get(r); if (!l) cl.set(r, l = []); l.push(p); });
  for (const l of cl.values()) {
    const u = l.length > 1 && l.every(manhattan) ? union(l) : null;
    if (u) out.push(...u); else for (const p of l) out.push([p]);
  }
  return out;
}

const uniq = a => { a.sort((x, y) => x - y); const o = [a[0]]; for (const v of a) if (v - o[o.length - 1] > 1e-5) o.push(v); return Float64Array.from(o); };
const idx = (a, v) => { let l = 0, h = a.length - 1; while (l < h) { const m = (l + h) >> 1; if (a[m] < v - 5e-6) l = m + 1; else h = m; } return l; };

// Union of Manhattan polygons on the compressed coordinate grid, then trace the outline.
function union(polys) {
  const X = [], Y = [];
  for (const p of polys) for (let i = 0; i < p.length; i += 2) { X.push(p[i]); Y.push(p[i + 1]); }
  const xs = uniq(X), ys = uniq(Y), nx = xs.length - 1, ny = ys.length - 1;
  if (nx < 1 || ny < 1 || nx * ny > 8e6) return null;
  const W = nx + 2, f = new Uint8Array(W * (ny + 2));
  for (const p of polys) {
    const ev = [];
    let lo = 1e9, hi = -1;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (Math.abs(p[i] - p[j]) < 1e-6) {
      const a = idx(ys, Math.min(p[i + 1], p[j + 1])), b = idx(ys, Math.max(p[i + 1], p[j + 1]));
      if (b > a) { ev.push([idx(xs, p[i]), a, b]); lo = Math.min(lo, a); hi = Math.max(hi, b); }
    }
    ev.sort((a, b) => a[0] - b[0]);
    for (let y = lo; y < hi; y++) {
      let s = -1;
      for (const v of ev) if (v[1] <= y && y < v[2]) { if (s < 0) s = v[0]; else { f.fill(1, (y + 1) * W + s + 1, (y + 1) * W + v[0] + 1); s = -1; } }
    }
  }
  const C = (x, y) => f[(y + 1) * W + x + 1], N = nx + 1, seen = new Uint8Array(N * (ny + 1)), rings = [];
  // Directions 0 +x, 1 +y, 2 -x, 3 -y with the solid on the left.
  const has = (x, y, d) => d === 0 ? C(x, y) && !C(x, y - 1) : d === 1 ? C(x - 1, y) && !C(x, y) : d === 2 ? C(x - 1, y - 1) && !C(x - 1, y) : C(x, y - 1) && !C(x - 1, y - 1);
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  for (let y0 = 0; y0 <= ny; y0++) for (let x0 = 0; x0 <= nx; x0++) for (let d0 = 0; d0 < 4; d0 += 2) {
    if (!has(x0, y0, d0) || seen[y0 * N + x0] & (1 << d0)) continue;
    let x = x0, y = y0, d = d0, prev = -1;
    const r = [];
    do {
      seen[y * N + x] |= 1 << d;
      if (d !== prev) r.push(xs[x], ys[y]);
      prev = d; x += DX[d]; y += DY[d];
      const l = (d + 1) & 3, rr = (d + 3) & 3;
      d = has(x, y, l) ? l : has(x, y, d) ? d : rr;
    } while (x !== x0 || y !== y0 || d !== d0);
    if (prev === d0) r.splice(0, 2);
    rings.push(r);
  }
  const area = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
  const outs = [], holes = [];
  for (const r of rings) { const a = area(r); (a > 0 ? outs : holes).push({ r, a, b: bbox(r) }); }
  outs.sort((p, q) => p.a - q.a);
  const shapes = new Map(outs.map(o => [o, [o.r]]));
  for (const h of holes) {
    // A point just inside the solid next to the hole's first edge.
    const [ax, ay, bx, by] = h.r, L = Math.hypot(bx - ax, by - ay), px = (ax + bx) / 2 - (by - ay) / L * 2e-5, py = (ay + by) / 2 + (bx - ax) / L * 2e-5;
    const o = outs.find(o => px > o.b[0] && px < o.b[2] && py > o.b[1] && py < o.b[3] && inRing(o.r, px, py));
    if (o) shapes.get(o).push(h.r);
  }
  return [...shapes.values()];
}

// ---- resist-like outlines for SEM mode: rounded corners plus a few nm of edge roughness
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u - .5; };

function litho(ring, r, ler, seed) {
  const n = ring.length / 2, pt = [], N = [];
  const E = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = ring[2 * j] - ring[2 * i], dy = ring[2 * j + 1] - ring[2 * i + 1], l = Math.hypot(dx, dy) || 1e-9;
    E.push([dx / l, dy / l, l]);
  }
  let per = 0; for (const e of E) per += e[2];
  const step = Math.max(.04, per / 900);
  const cut = E.map((e, i) => {
    const p = E[(i + n - 1) % n], c = p[0] * e[0] + p[1] * e[1], s = p[0] * e[1] - p[1] * e[0];
    if (c > .999 || c < -.999) return null;
    const t = Math.tan(Math.acos(c) / 2), d = Math.min(r * t, .5 * p[2], .5 * e[2]);
    return { d, R: d / t, s: Math.sign(s), p, e };
  });
  for (let i = 0; i < n; i++) {
    const c = cut[i], x = ring[2 * i], y = ring[2 * i + 1], e = E[i];
    if (c) {
      const a = [c.p[1], -c.p[0]], b = [e[1], -e[0]], ax = x - c.p[0] * c.d, ay = y - c.p[1] * c.d;
      const cx = ax - c.s * a[0] * c.R, cy = ay - c.s * a[1] * c.R, m = r >= 1 ? 6 : 5;
      const A0 = Math.atan2(a[1], a[0]); let da = Math.atan2(b[1], b[0]) - A0;
      if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      for (let k = 0; k <= m; k++) { const q = A0 + da * k / m, X = Math.cos(q), Y = Math.sin(q); pt.push(cx + c.s * X * c.R, cy + c.s * Y * c.R); N.push(q); }
    } else { pt.push(x, y); N.push(Math.atan2(-e[0], e[1])); }
    if (!ler) continue;
    const s0 = c ? c.d : 0, s1 = e[2] - (cut[(i + 1) % n]?.d || 0), L = s1 - s0, k = Math.floor(L / step);
    for (let q = 1; q < k; q++) {
      const s = s0 + L * q / k, w = Math.min(1, 3 * Math.min(q, k - q) / k + .2), u = (x + y) * 3.7 + seed;
      const o = ler * w * (1.3 * noise(u + s * 9) + .9 * noise(u * 1.7 + s * 23));
      pt.push(x + e[0] * s + e[1] * o, y + e[1] * s - e[0] * o); N.push(Math.atan2(-e[0], e[1]) + noise(u * 2.3 + s * 21) * .35);
    }
  }
  return { ring: pt, ang: N };
}

// ---- buffers
function build(shapes, opt) {
  const V = [], I = [], E = [], tiles = [];
  let k = 0, tile = null, tk = null;
  // Big layers are ordered by tile so the renderer can skip what is off screen.
  const big = shapes.length > 3000; let key = () => 0;
  if (big) {
    let a = 1e99, b = 1e99, c = -1e99, d = -1e99; for (const [r] of shapes) { a = Math.min(a, r[0]); c = Math.max(c, r[0]); b = Math.min(b, r[1]); d = Math.max(d, r[1]); }
    const n = 14, w = (c - a) / n || 1, h = (d - b) / n || 1; key = s => Math.min(n - 1, Math.floor((s[0][1] - b) / h)) * n + Math.min(n - 1, Math.floor((s[0][0] - a) / w));
    shapes = shapes.map(s => [key(s), s]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
  }
  for (const s of shapes) {
    const kk = key(s); if (kk !== tk) { tk = kk; tiles.push(tile = { i: I.length, e: E.length / 6, b: [1e99, 1e99, -1e99, -1e99] }); }
    const sb = bbox(s[0]); for (let q = 0; q < 2; q++) { tile.b[q] = Math.min(tile.b[q], sb[q]); tile.b[q + 2] = Math.max(tile.b[q + 2], sb[q + 2]); }
    const rings = [], angs = [];
    for (const r of s) {
      if (opt) { const l = litho(r, opt.round, opt.ler, k++ * 13.7); rings.push(l.ring); angs.push(l.ang); } else { rings.push(r); angs.push(null); }
    }
    const base = V.length / 2, flat = [], holes = [];
    rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const v of r) flat.push(v); });
    for (const t of earcut(flat, holes)) I.push(base + t);
    for (const v of flat) V.push(v);
    rings.forEach((r, q) => {
      const n = r.length / 2, a = angs[q];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, x0 = r[2 * i], y0 = r[2 * i + 1], x1 = r[2 * j], y1 = r[2 * j + 1], A = Math.atan2(x0 - x1, y1 - y0);
        let p = A, z = A;
        if (a) { p = a[i]; z = a[j]; if (Math.abs(angd(p, A)) > .5) p = A; if (Math.abs(angd(z, A)) > .5) z = A; }
        E.push(x0, y0, x1, y1, p, z);
      }
    });
  }
  return { v: new Float32Array(V), i: new Uint32Array(I), e: new Float32Array(E), tiles };
}
const angd = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// Where the line {axis = c} runs through solid: merged [from, to] intervals along the other axis.
function slice(e, axis, c) {
  const h = [], o = 1 - axis;
  for (let i = 0; i < e.length; i += 6) {
    const a = e[i + axis], b = e[i + 2 + axis];
    if ((a <= c) !== (b <= c)) h.push([e[i + o] + (c - a) / (b - a) * (e[i + 2 + o] - e[i + o]), b > a ? 1 : -1]);
  }
  h.sort((p, q) => p[0] - q[0]);
  const out = []; let w = 0, s = 0;
  for (const [p, d] of h) { if (!w) s = p; w += d; if (!w && p > s) { const l = out[out.length - 1]; if (l && s - l[1] < 1e-4) l[1] = Math.max(l[1], p); else out.push([s, p]); } }
  return out;
}
function union1(a) {
  a = a.map(x => [...x]).sort((p, q) => p[0] - q[0]); const o = [];
  for (const i of a) { const l = o[o.length - 1]; if (l && i[0] <= l[1] + 1e-4) l[1] = Math.max(l[1], i[1]); else o.push(i); }
  return o;
}
function minus(a, b) {
  let o = a;
  for (const [s, t] of b) o = o.flatMap(([p, q]) => t <= p || s >= q ? [[p, q]] : [[p, s], [t, q]].filter(i => i[1] - i[0] > 1e-5));
  return o;
}
const both = (a, b) => minus(a, minus(a, b));

// ---- ear clipping with holes (after mapbox/earcut, ISC licence)
function earcut(d, holes) {
  const outer = holes.length ? holes[0] * 2 : d.length, t = [];
  if (outer === 8 && !holes.length && isConvex4(d)) return [0, 1, 2, 0, 2, 3];
  let n = list(d, 0, outer, true);
  if (!n || n.next === n.prev) return t;
  if (holes.length) {
    const q = holes.map((h, i) => { let l = list(d, h * 2, i < holes.length - 1 ? holes[i + 1] * 2 : d.length, false), p = l, m = l; if (l === l.next) l.st = true; do { if (p.x < m.x || (p.x === m.x && p.y < m.y)) m = p; p = p.next; } while (p !== l); return m; });
    q.sort((a, b) => a.x - b.x);
    for (const h of q) { const b = bridge(h, n); if (b) { const r = split(b, h); filter(r, r.next); n = filter(b, b.next); } }
  }
  ears(n, t, 0);
  return t;
}
const isConvex4 = d => { for (let i = 0; i < 4; i++) { const a = i * 2, b = (i + 1) % 4 * 2, c = (i + 2) % 4 * 2; if ((d[b] - d[a]) * (d[c + 1] - d[b + 1]) - (d[b + 1] - d[a + 1]) * (d[c] - d[b]) <= 0) return false; } return true; };
const node = (i, x, y) => ({ i, x, y, prev: null, next: null, st: false });
const ins = (i, x, y, l) => { const p = node(i, x, y); if (!l) { p.prev = p; p.next = p; } else { p.next = l.next; p.prev = l; l.next.prev = p; l.next = p; } return p; };
const del = p => { p.next.prev = p.prev; p.prev.next = p.next; };
const eq = (a, b) => a.x === b.x && a.y === b.y;
const ar = (p, q, r) => (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
function list(d, s, e, cw) {
  let a = 0, l = null;
  for (let i = s, j = e - 2; i < e; j = i, i += 2) a += (d[j] - d[i]) * (d[i + 1] + d[j + 1]);
  if (cw === a > 0) for (let i = s; i < e; i += 2) l = ins(i / 2, d[i], d[i + 1], l); else for (let i = e - 2; i >= s; i -= 2) l = ins(i / 2, d[i], d[i + 1], l);
  if (l && eq(l, l.next)) { del(l); l = l.next; }
  return l;
}
function filter(s, e) {
  if (!s) return s; if (!e) e = s;
  let p = s, again;
  do { again = false; if (!p.st && (eq(p, p.next) || ar(p.prev, p, p.next) === 0)) { del(p); p = e = p.prev; if (p === p.next) break; again = true; } else p = p.next; } while (again || p !== e);
  return e;
}
const inTri = (ax, ay, bx, by, cx, cy, x, y) => (cx - x) * (ay - y) >= (ax - x) * (cy - y) && (ax - x) * (by - y) >= (bx - x) * (ay - y) && (bx - x) * (cy - y) >= (cx - x) * (by - y);
function ears(e, t, pass) {
  if (!e) return;
  let stop = e;
  while (e.prev !== e.next) {
    const p = e.prev, n = e.next;
    if (ear(e)) { t.push(p.i, e.i, n.i); del(e); e = n.next; stop = n.next; continue; }
    e = n;
    if (e === stop) {
      if (!pass) ears(filter(e), t, 1);
      else if (pass === 1) { e = cure(filter(e), t); ears(e, t, 2); }
      else splitEars(e, t);
      break;
    }
  }
}
function ear(e) {
  const a = e.prev, b = e, c = e.next;
  if (ar(a, b, c) >= 0) return false;
  const x0 = Math.min(a.x, b.x, c.x), y0 = Math.min(a.y, b.y, c.y), x1 = Math.max(a.x, b.x, c.x), y1 = Math.max(a.y, b.y, c.y);
  for (let p = c.next; p !== a; p = p.next)
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && !(p.x === a.x && p.y === a.y) && inTri(a.x, a.y, b.x, b.y, c.x, c.y, p.x, p.y) && ar(p.prev, p, p.next) >= 0) return false;
  return true;
}
const sg = Math.sign, onS = (p, q, r) => q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
function cross(a, b, c, d) { const o1 = sg(ar(a, b, c)), o2 = sg(ar(a, b, d)), o3 = sg(ar(c, d, a)), o4 = sg(ar(c, d, b)); return (o1 !== o2 && o3 !== o4) || (!o1 && onS(a, c, b)) || (!o2 && onS(a, d, b)) || (!o3 && onS(c, a, d)) || (!o4 && onS(c, b, d)); }
function cure(s, t) {
  let p = s;
  do { const a = p.prev, b = p.next.next; if (!eq(a, b) && cross(a, p, p.next, b) && loc(a, b) && loc(b, a)) { t.push(a.i, p.i, b.i); del(p); del(p.next); p = s = b; } p = p.next; } while (p !== s);
  return filter(p);
}
function splitEars(s, t) {
  let a = s;
  do { for (let b = a.next.next; b !== a.prev; b = b.next) if (a.i !== b.i && valid(a, b)) { let c = split(a, b); a = filter(a, a.next); c = filter(c, c.next); ears(a, t, 0); ears(c, t, 0); return; } a = a.next; } while (a !== s);
}
function bridge(h, o) {
  let p = o, qx = -Infinity, m = null; const hx = h.x, hy = h.y;
  if (eq(h, p)) return p;
  do { if (eq(h, p.next)) return p.next; if (hy <= p.y && hy >= p.next.y && p.next.y !== p.y) { const x = p.x + (hy - p.y) * (p.next.x - p.x) / (p.next.y - p.y); if (x <= hx && x > qx) { qx = x; m = p.x < p.next.x ? p : p.next; if (x === hx) return m; } } p = p.next; } while (p !== o);
  if (!m) return null;
  const st = m, mx = m.x, my = m.y; let tm = Infinity; p = m;
  do { if (hx >= p.x && p.x >= mx && hx !== p.x && inTri(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.x, p.y)) { const tn = Math.abs(hy - p.y) / (hx - p.x); if (loc(p, h) && (tn < tm || (tn === tm && (p.x > m.x || (p.x === m.x && ar(m.prev, m, p.prev) < 0 && ar(p.next, m, m.next) < 0))))) { m = p; tm = tn; } } p = p.next; } while (p !== st);
  return m;
}
const loc = (a, b) => ar(a.prev, a, a.next) < 0 ? ar(a, b, a.next) >= 0 && ar(a, a.prev, b) >= 0 : ar(a, b, a.prev) < 0 || ar(a, a.next, b) < 0;
function valid(a, b) {
  if (a.next.i === b.i || a.prev.i === b.i) return false;
  let p = a; do { if (p.i !== a.i && p.next.i !== a.i && p.i !== b.i && p.next.i !== b.i && cross(p, p.next, a, b)) return false; p = p.next; } while (p !== a);
  if (!(loc(a, b) && loc(b, a))) return false;
  let ins = false; const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; p = a;
  do { if ((p.y > y) !== (p.next.y > y) && p.next.y !== p.y && x < (p.next.x - p.x) * (y - p.y) / (p.next.y - p.y) + p.x) ins = !ins; p = p.next; } while (p !== a);
  return ins && !!(ar(a.prev, a, b.prev) || ar(a, b.prev, b));
}
function split(a, b) { const c = node(a.i, a.x, a.y), d = node(b.i, b.x, b.y), n = a.next, p = b.prev; a.next = b; b.prev = a; c.next = n; n.prev = c; d.next = c; c.prev = d; p.next = d; d.prev = p; return d; }

return {build, slice, union1, minus, both, bbox};
})();
const {Renderer, V, SHADERS} = (() => {
// WebGL2 renderer. Each frame: geometry -> G-buffer (normal + layer id, depth) -> lighting -> accumulation.
// A still view is re-rendered with sub-pixel jitter and averaged, which gives clean edges, soft shadows and smooth occlusion.

const FRAMES = 48;

const GEO_COMMON = `
uniform mat4 uVP; uniform float uS,uBias; uniform vec2 uZ; uniform float uId,uCap;
out vec3 vP; out vec3 vN; flat out float vI;
void put(vec3 p,vec3 n,float id,float b){vP=p;vN=n;vI=id;gl_Position=uVP*vec4(p.xy,p.z*uS,1.);gl_Position.z-=b*gl_Position.w;}`;
const VS_TRI = `#version 300 es
precision highp float; layout(location=0) in vec2 a; uniform float uTop; ${GEO_COMMON}
void main(){put(vec3(a,uTop>.5?uZ.y:uZ.x),vec3(0,0,uTop>.5?1.:-1.),uId+uCap*128.,uBias);}`;
const VS_EDGE = `#version 300 es
precision highp float; layout(location=1) in vec4 e; layout(location=2) in vec2 n; ${GEO_COMMON}
void main(){int i=gl_VertexID;float t=(i==1||i==2||i==4)?1.:0.,s=(i==2||i==4||i==5)?1.:0.;float a=mix(n.x,n.y,t);
if(abs(n.x-n.y)>3.)a=n.x;put(vec3(mix(e.xy,e.zw,t),mix(uZ.x,uZ.y,s)),vec3(cos(a),sin(a),0),uId,0.);}`;
const VS_CAP = `#version 300 es
precision highp float; layout(location=3) in vec4 c; uniform int uAxis; uniform float uC,uSide; ${GEO_COMMON}
void main(){vec3 p=uAxis==0?vec3(uC,c.x,c.y):vec3(c.x,uC,c.y);vec3 n=uAxis==0?vec3(uSide,0,0):vec3(0,uSide,0);put(p,n,c.z+128.,c.w*uBias);}`;
const FS_GEO = `#version 300 es
precision highp float; in vec3 vP; in vec3 vN; flat in float vI; uniform vec3 uCut,uOn; uniform int uSkip; out vec4 o;
void main(){vec3 d=(vP-uCut)*uOn;if(uSkip!=0&&d.x>1e-5||uSkip!=1&&d.y>1e-5||uSkip!=2&&d.z>1e-5)discard;
o=vec4(normalize(vN)*.5+.5,floor(vI+.5)/255.);}`;
const VS_FULL = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}`;

const SHADE_COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform sampler2D tG,tD; uniform mat4 uIVP; uniform vec2 uR; uniform vec3 uEye,uFwd,uUp,uRight; uniform float uPersp,uPx,uSeed,uS;
uniform vec4 uCol[64]; uniform vec4 uMat[64]; uniform vec3 uBg0,uBg1; out vec4 o;
vec3 pos(ivec2 c){float d=texelFetch(tD,c,0).r;vec4 p=uIVP*vec4((vec2(c)+.5)/uR*2.-1.,d*2.-1.,1);return p.xyz/p.w;}
int idAt(ivec2 c){return int(texelFetch(tG,c,0).a*255.+.5);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 viewDir(vec3 p){return uPersp>.5?normalize(uEye-p):-uFwd;}`;

const FS_COLOR = `${SHADE_COMMON}
uniform sampler2DShadow tS; uniform mat4 uLVP; uniform vec3 uL; uniform float uShadow,uAO,uLine,uDark;
void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=ivec2(uR)-1;vec2 uv=gl_FragCoord.xy/uR;vec3 bg=mix(uBg1,uBg0,smoothstep(0.,1.,uv.y));
vec4 g=texelFetch(tG,c,0);int id=int(g.a*255.+.5);
if(id==0){o=vec4(bg,1);return;}
bool cap=id>127;int k=id&127;vec3 n=normalize(g.xyz*2.-1.),p=pos(c);vec4 col=uCol[k];vec3 base=col.rgb*col.rgb;
float px=uPersp>.5?uPx*dot(p-uEye,uFwd):uPx;
// lines: where layer, surface direction or surface level changes
float e=0.;int w=uLine>0.?1:0;
for(int i=0;i<4&&w>0;i++){ivec2 q=clamp(c+ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0),ivec2(0),m);int iq=idAt(q);
 if(iq==0){e=1.;continue;}vec3 nq=texelFetch(tG,q,0).xyz*2.-1.,v=pos(q)-p;float far=dot(v,uFwd);
 float nv=max(abs(dot(n,uFwd)),.12);
 if(far>-px*.5/nv&&(iq!=id||dot(nq,n)<.75||abs(dot(v,n))>px*2.5+.004))e=max(e,1.);}
float light;
if(cap){light=1.;}
else{
 float key=max(dot(n,uL),0.),sh=1.;
 if(uShadow>.5&&key>0.){vec4 s=uLVP*vec4(p+n*px*1.5,1);s.xyz=s.xyz*.5+.5;sh=texture(tS,vec3(s.xy,s.z-.0008));}
 float ao=0.,a0=h21(gl_FragCoord.xy+uSeed*17.3)*6.283;float R=clamp(uAO/px,6.,140.);
 for(int i=0;i<8&&uAO>0.;i++){float r=(float(i)+h21(gl_FragCoord.yx+uSeed*3.1+float(i)))/8.;float a=a0+float(i)*2.399;
  ivec2 q=c+ivec2(vec2(cos(a),sin(a))*R*r+.5);if(q.x<0||q.y<0||q.x>m.x||q.y>m.y||idAt(q)==0)continue;
  vec3 v=pos(q)-p;float d=length(v)+1e-6;ao+=max(dot(n,v)/d-.06,0.)/(1.+d*d/(uAO*uAO)*1.5);}
 ao=uAO>0.?1.-min(ao/8.*1.7,.85):1.;
 float sky=.5+.5*n.z,side=.5+.5*dot(n,uRight);
 light=(.34+.2*sky+.08*side)*ao+.62*key*sh*mix(ao,1.,.5);}
vec3 r=base*light;
if(!cap){vec3 h=normalize(uL+viewDir(p));r+=col.a*pow(max(dot(n,h),0.),40.)*.12;}
vec3 line=mix(base*.16,base*.1+vec3(.0),uDark);
r=mix(r,line,e*uLine*(cap?.8:.62));
o=vec4(sqrt(max(r,0.)),1);}`;

const FS_SEM = `${SHADE_COMMON}
uniform float uKV,uTopo;
void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=ivec2(uR)-1;vec4 g=texelFetch(tG,c,0);int id=int(g.a*255.+.5);
if(id==0){o=vec4(vec3(.035),1);return;}
bool cap=id>127;int k=id&127;vec3 n=normalize(g.xyz*2.-1.),p=pos(c),v=viewDir(p);vec4 mt=uMat[k];
float px=uPersp>.5?uPx*dot(p-uEye,uFwd):uPx;vec3 w=vec3(p.xy,p.z/uS);
// Secondary-electron yield: material, then ~1/cos(tilt), then extra escape at edges, minus shadowing in trenches.
float y=mt.x,nv=clamp(abs(dot(n,v)),.1,1.);
float tilt=min(pow(1./nv,.75),2.6);y*=cap?1.:.7*mix(1.,tilt,.55);
float lam=.0065*pow(uKV,1.05)+.01;float R=clamp(lam*2.6/px,2.2,46.),lpx=R/2.6;
float a0=h21(gl_FragCoord.xy+uSeed*17.3)*6.283,ed=0.,oc=0.,ws=0.;
for(int i=0;i<14;i++){float r=(float(i)+h21(gl_FragCoord.yx+uSeed*3.1+float(i)))/14.;float a=a0+float(i)*2.399;float d=max(R*r,1.);
 ivec2 q=clamp(c+ivec2(floor(vec2(cos(a),sin(a))*d+.5)),ivec2(0),m);float wt=exp(-d/lpx)*r;ws+=wt;
 if(idAt(q)==0){ed+=wt;continue;}float drop=dot(n,p-pos(q));float t=max(px*2.5,.006);
 ed+=wt*smoothstep(t,t+.05,drop);oc+=wt*smoothstep(t,t+.12,-drop);}
ed/=ws;oc/=ws;
float wide=0.;float R2=clamp(.7/px,10.,170.);
for(int i=0;i<8;i++){float r=(float(i)+h21(gl_FragCoord.yx+uSeed*5.7+float(i)))/8.;float a=a0*1.7+float(i)*2.399;
 ivec2 q=c+ivec2(vec2(cos(a),sin(a))*R2*sqrt(r));if(q.x<0||q.y<0||q.x>m.x||q.y>m.y||idAt(q)==0)continue;
 vec3 u=pos(q)-p;float d=length(u)+1e-6;wide+=max(dot(n,u)/d-.08,0.)/(1.+d*d*.6);}
wide=min(wide/8.*1.9,.86);
float edge=0.;
for(int i=0;i<4;i++){ivec2 q=clamp(c+ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0),ivec2(0),m);int iq=idAt(q);if(cap&&iq>127&&iq!=id)edge+=.25;}
if(cap){
 float along=abs(n.x)>.5?w.y:w.x;
 float cur=vn(vec3(along*26.,w.z*.35,3.))*.6+vn(vec3(along*90.,w.z*.5,7.))*.4-.5;
 if(abs(n.z)>.5)cur=(vn(vec3(w.x*3.+w.y*40.,w.y*2.,1.))-.5)*.5;
 y*=1.+cur*.09;y+=edge*.34*(.25+mt.x);y*=1.-.35*oc;y+=ed*.35*(.4+mt.x);
}else{
 y*=1.-wide*uTopo;y*=1.-.45*oc;y+=ed*(.3+.62*mt.x)*.82;
 y*=1.+.2*dot(n,normalize(uRight*.8+uUp*.7));
 // surface texture: metal grains, softer mottling elsewhere
 float gr=vn(w*vec3(9.,9.,14.))*.6+vn(w*vec3(27.,27.,40.)+5.)*.4-.5;y*=1.+gr*mt.y;
 if(abs(n.z)<.5){float a=w.x*n.y-w.y*n.x;y*=1.+(vn(vec3(a*42.,w.z*1.6,2.))-.5)*.2;y*=.92;}
}
o=vec4(vec3(max(y,0.)),1);}`;

const FS_OUT = `#version 300 es
precision highp float; uniform sampler2D tA; uniform float uSem,uGrain,uCon,uBri,uSeed,uDpr; uniform vec2 uR; out vec4 o;
float h(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float ga(vec2 c,float s){float a=h(vec3(c,s)),b=h(vec3(c+71.7,s+3.3));return sqrt(-2.*log(max(a,1e-5)))*cos(6.2832*b);}
void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=ivec2(uR)-1;vec4 a=texelFetch(tA,c,0);vec3 r=a.rgb/a.a;
if(uSem<.5){o=vec4(r+(h(vec3(gl_FragCoord.xy,1.))-.5)/255.,1);return;}
float s=0.,W=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);vec4 q=texelFetch(tA,clamp(c+ivec2(x,y),ivec2(0),m),0);s+=w*q.r/q.a;W+=w;}
s/=W;
vec2 cell=floor(gl_FragCoord.xy/max(1.,uDpr*.75));
float n=ga(cell,uSeed)*.75+ga(floor(cell/2.),uSeed+9.)*.35;
s+=n*uGrain*sqrt(max(s,.02));s+=ga(vec2(cell.y,4.),uSeed)*uGrain*.05;
s=(s*uBri-.42)*uCon+.42;s=s<.6?s:.6+.4*(1.-exp(-(s-.6)/.4));
vec2 u=gl_FragCoord.xy/uR-.5;
o=vec4(vec3(clamp(s,0.,1.)),1);}`;
const FS_PICK = `#version 300 es
precision highp float; uniform sampler2D tG,tD; uniform mat4 uIVP; uniform vec2 uR,uAt; out vec4 o;
void main(){ivec2 c=ivec2(uAt);float d=texelFetch(tD,c,0).r;vec4 p=uIVP*vec4((vec2(c)+.5)/uR*2.-1.,d*2.-1.,1);o=vec4(p.xyz/p.w,texelFetch(tG,c,0).a*255.);}`;

// ---- small matrix helpers (column-major)
const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); },
};
const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const look = (r, u, f, e) => [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -V.dot(r, e), -V.dot(u, e), V.dot(f, e), 1];
function invert(m) {
  const a = Array.from({ length: 4 }, (_, r) => [0, 1, 2, 3].map(c => m[c * 4 + r]).concat([0, 1, 2, 3].map(c => +(c === r))));
  for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;[a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d; for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; } }
  const o = new Float64Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
}
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser has no WebGL2.');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This GPU cannot render to float textures.');
    this.f32 = !!gl.getExtension('EXT_float_blend');
    this.P = { tri: this.prog(VS_TRI, FS_GEO), edge: this.prog(VS_EDGE, FS_GEO), cap: this.prog(VS_CAP, FS_GEO), color: this.prog(VS_FULL, FS_COLOR), sem: this.prog(VS_FULL, FS_SEM), out: this.prog(VS_FULL, FS_OUT), pick: this.prog(VS_FULL, FS_PICK) };
    this.none = gl.createVertexArray();
    this.capB = gl.createBuffer(); this.capV = gl.createVertexArray();
    gl.bindVertexArray(this.capV); gl.bindBuffer(gl.ARRAY_BUFFER, this.capB); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.SN = 2048;
    this.sT = this.tex(gl.DEPTH_COMPONENT24, this.SN, this.SN, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.sF = this.fbo([], this.sT);
    this.pT = this.tex(gl.RGBA32F, 1, 1, gl.RGBA, gl.FLOAT); this.pF = this.fbo([this.pT]);
    this.groups = []; this.capN = [0, 0]; this.frame = 0; this.w = 0;
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Shader: ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  tex(int, w, h, fmt, type, filt) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, type, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filt || gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t;
  }
  fbo(cols, depth) {
    const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    cols.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (!cols.length) gl.drawBuffers([gl.NONE]);
    return f;
  }
  resize(w, h) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl; for (const t of [this.gT, this.dT, this.aT]) t && gl.deleteTexture(t); for (const f of [this.gF, this.aF]) f && gl.deleteFramebuffer(f);
    this.w = this.cv.width = w; this.h = this.cv.height = h;
    this.gT = this.tex(gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE); this.dT = this.tex(gl.DEPTH_COMPONENT32F, w, h, gl.DEPTH_COMPONENT, gl.FLOAT);
    this.aT = this.f32 ? this.tex(gl.RGBA32F, w, h, gl.RGBA, gl.FLOAT) : this.tex(gl.RGBA16F, w, h, gl.RGBA, gl.HALF_FLOAT);
    this.gF = this.fbo([this.gT], this.dT); this.aF = this.fbo([this.aT]); this.frame = 0;
  }
  upload(m) {
    const gl = this.gl, b = [0, 1, 2].map(() => gl.createBuffer()), t = gl.createVertexArray(), e = gl.createVertexArray();
    gl.bindVertexArray(t); gl.bindBuffer(gl.ARRAY_BUFFER, b[0]); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
    gl.bindVertexArray(e); gl.bindBuffer(gl.ARRAY_BUFFER, b[2]); gl.bufferData(gl.ARRAY_BUFFER, m.e, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null); return { b, t, e, nt: m.i.length, ne: m.e.length / 6, tiles: m.tiles };
  }
  free(g) { const gl = this.gl; if (!g) return; g.b.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(g.t); gl.deleteVertexArray(g.e); }
  // caps: per axis (x, y) a list of [from, to, z0, z1, id, priority]
  setCaps(caps) {
    const gl = this.gl, a = []; this.capN = caps.map(l => l.length * 6);
    for (const l of caps) for (const [s, t, z, y, id, p] of l) a.push(s, z, id, p, t, z, id, p, t, y, id, p, s, z, id, p, t, y, id, p, s, y, id, p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.capB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW);
  }
  camera(c, jx, jy) {
    const { right, up, fwd, target, ppu } = c, W = this.w, H = this.h, hw = W / 2 / ppu, hh = H / 2 / ppu, R = c.radius;
    const dist = c.persp ? hh / Math.tan(c.fov / 2) : 0, eye = V.add(target, fwd, -dist);
    // bound depth by the scene box so precision stays high at any zoom
    let lo = 1e9, hi = -1e9; for (const p of c.corners) { const d = V.dot(V.add(p, eye, -1), fwd); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    lo -= R * .01 + .1; hi += R * .01 + .1; let pr;
    if (c.persp) { lo = Math.max(lo, dist * .02); hi = Math.max(hi, lo * 1.1); const n = 1 / Math.tan(c.fov / 2); pr = [n * H / W, 0, 0, 0, 0, n, 0, 0, 0, 0, (hi + lo) / (lo - hi), -1, 0, 0, 2 * hi * lo / (lo - hi), 0]; pr[8] = -(c.ox + jx) * 2 / W; pr[9] = -(c.oy + jy) * 2 / H; }
    else pr = [1 / hw, 0, 0, 0, 0, 1 / hh, 0, 0, 0, 0, -2 / (hi - lo), 0, (c.ox + jx) * 2 / W, (c.oy + jy) * 2 / H, -(hi + lo) / (hi - lo), 1];
    const vp = mul(pr, look(right, up, fwd, eye)); return { vp, ivp: invert(vp), eye, px: c.persp ? 1 / ppu / dist : 1 / ppu };
  }
  // Index and edge ranges of the tiles that can be on screen.
  ranges(g, vp, s) {
    const T = g.buf.tiles, end = [g.buf.nt, g.buf.ne]; if (T.length < 2) return [[0, end[0], 0, end[1]]];
    const o = []; T.forEach((t, k) => {
      let a = 9, b = 9, c = -9, d = -9; for (let q = 0; q < 8; q++) { const x = t.b[q & 1 ? 2 : 0], y = t.b[q & 2 ? 3 : 1], z = (q & 4 ? g.z1 : g.z0) * s.zs, w = Math.max(vp[3] * x + vp[7] * y + vp[11] * z + vp[15], 1e-6), X = (vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w, Y = (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w; a = Math.min(a, X); c = Math.max(c, X); b = Math.min(b, Y); d = Math.max(d, Y); }
      if (a > 1.02 || c < -1.02 || b > 1.02 || d < -1.02) return; const n = T[k + 1], i1 = n ? n.i : end[0], e1 = n ? n.e : end[1], l = o[o.length - 1];
      if (l && l[1] === t.i) { l[1] = i1; l[3] = e1; } else o.push([t.i, i1, t.e, e1]);
    }); return o;
  }
  tris(g, r) { const gl = this.gl; for (const [a, b] of r || [[0, g.buf.nt]]) gl.drawElements(gl.TRIANGLES, b - a, gl.UNSIGNED_INT, a * 4); }
  walls(g, r) {
    const gl = this.gl; if (r.length === 1 && !r[0][2]) { gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r[0][3]); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf.b[2]); const at = k => { gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, k * 24); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, k * 24 + 16); };
    for (const [, , a, b] of r) { at(a); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, b - a); } at(0);
  }
  geometry(vp, s, shadow) {
    const gl = this.gl, cut = s.cut, on = s.on, groups = s.groups.filter(g => !(on[2] > 0 && g.z0 > cut[2] || on[2] < 0 && g.z1 < cut[2]) && !(s.heavy && g.via && this.tiny)), R = new Map(groups.map(g => [g, this.ranges(g, vp, s)]));
    const use = p => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, vp); gl.uniform1f(p.u.uS, s.zs); gl.uniform3fv(p.u.uCut, cut); gl.uniform3fv(p.u.uOn, on); gl.uniform1i(p.u.uSkip, -1); return p.u; };
    let u = use(this.P.tri); gl.uniform1f(u.uCap, 0); gl.uniform1f(u.uBias, 0);
    for (const g of groups) {
      gl.uniform2f(u.uZ, g.z0, g.z1); gl.uniform1f(u.uId, g.id); gl.bindVertexArray(g.buf.t);
      gl.uniform1f(u.uTop, 1); this.tris(g, R.get(g));
      if (s.below) { gl.uniform1f(u.uTop, 0); this.tris(g, R.get(g)); }
    }
    if (on[2]) { // horizontal section: redraw everything the plane passes through, flat at the cut height
      gl.uniform1i(u.uSkip, 2); gl.uniform1f(u.uCap, 1); gl.uniform1f(u.uTop, on[2] > 0 ? 1 : 0); gl.uniform2f(u.uZ, cut[2], cut[2]);
      for (const g of s.zcaps) { gl.uniform1f(u.uBias, g.p * s.eps); gl.uniform1f(u.uId, g.id); gl.bindVertexArray(g.buf.t); gl.drawElements(gl.TRIANGLES, g.buf.nt, gl.UNSIGNED_INT, 0); }
    }
    u = use(this.P.edge); gl.uniform1f(u.uCap, 0);
    for (const g of groups) { gl.uniform2f(u.uZ, g.z0, g.z1); gl.uniform1f(u.uId, g.id); gl.bindVertexArray(g.buf.e); this.walls(g, R.get(g)); }
    if (this.capN[0] + this.capN[1]) {
      u = use(this.P.cap); gl.uniform1f(u.uBias, shadow ? 0 : s.eps); gl.bindVertexArray(this.capV);
      for (let a = 0, o = 0; a < 2; o += this.capN[a++]) if (this.capN[a]) { gl.uniform1i(u.uAxis, a); gl.uniform1i(u.uSkip, a); gl.uniform1f(u.uC, cut[a]); gl.uniform1f(u.uSide, on[a]); gl.drawArrays(gl.TRIANGLES, o, this.capN[a]); }
    }
    gl.bindVertexArray(null);
  }
  // Draws one more sample; returns true while the picture still improves.
  draw(cam, s, look2) {
    const gl = this.gl, max = s.heavy ? 12 : FRAMES;
    if (this.frame < max) {
      const f = this.frame, C = this.last = this.camera(cam, f ? halton(f, 2) - .5 : 0, f ? halton(f, 3) - .5 : 0), sem = look2.sem;
      let lvp = null, L = null; this.tiny = cam.ppu * .17 < 1.6;
      if (!sem) {
        const fl = V.norm([cam.fwd[0] * (Math.abs(cam.fwd[2]) > .999 ? 0 : 1), cam.fwd[1] * (Math.abs(cam.fwd[2]) > .999 ? 0 : 1), 0]), h = Math.abs(cam.fwd[2]) > .999 ? V.norm([-cam.up[0], -cam.up[1], 0]).map(x => -x) : fl;
        const q = 6.283 * halton(f + 1, 2), r = .085 * Math.sqrt(halton(f + 1, 3));
        L = V.norm(V.add(V.add(V.add([0, 0, 1.15], cam.right, -.55 + r * Math.cos(q)), h, -.5 + r * Math.sin(q)), [0, 0, 1], 0));
        const lr = V.norm(V.cross([0, 0, 1], L)), lu = V.cross(L, lr), vis = Math.hypot(this.w, this.h) / 2 / cam.ppu, flat = Math.max(.25, Math.abs(cam.fwd[2]));
        const cen = vis / flat < cam.radius ? cam.target : cam.center, rad = Math.min(cam.radius * 1.02, vis / flat + cam.height);
        let lo = 1e9, hi = -1e9; for (const p of cam.corners) { const d = V.dot(V.add(p, cen, -1), L); lo = Math.min(lo, d); hi = Math.max(hi, d); }
        const pr = [1 / rad, 0, 0, 0, 0, 1 / rad, 0, 0, 0, 0, -2 / (hi - lo + .2), 0, 0, 0, -(hi - lo + .2) / (hi - lo + .2), 1];
        lvp = mul(pr, look(lr, lu, L.map(x => -x), V.add(cen, L, hi + .1)));
      }
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0);
      const shadow = false; // no shadows in the colored picture: neither cast ones nor, with uAO 0, darkened corners
      if (shadow) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.sF); gl.viewport(0, 0, this.SN, this.SN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); this.geometry(lvp, s, true); gl.disable(gl.POLYGON_OFFSET_FILL); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.gF); gl.viewport(0, 0, this.w, this.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.geometry(C.vp, s, false);
      gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.aF); if (!f) gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const { p, u } = sem ? this.P.sem : this.P.color; gl.useProgram(p); this.bind(0, this.gT, u.tG); this.bind(1, this.dT, u.tD);
      gl.uniformMatrix4fv(u.uIVP, false, C.ivp); gl.uniform2f(u.uR, this.w, this.h); gl.uniform3fv(u.uEye, C.eye); gl.uniform3fv(u.uFwd, cam.fwd); gl.uniform3fv(u.uUp, cam.up); gl.uniform3fv(u.uRight, cam.right);
      gl.uniform1f(u.uPersp, cam.persp ? 1 : 0); gl.uniform1f(u.uPx, C.px); gl.uniform1f(u.uSeed, f + 1); gl.uniform1f(u.uS, s.zs); gl.uniform4fv(u.uCol, s.colors); gl.uniform4fv(u.uMat, s.mats); gl.uniform3fv(u.uBg0, look2.bg[0]); gl.uniform3fv(u.uBg1, look2.bg[1]);
      if (sem) { gl.uniform1f(u.uKV, look2.kv); gl.uniform1f(u.uTopo, .9); }
      else { this.bind(2, this.sT, u.tS); gl.uniformMatrix4fv(u.uLVP, false, lvp); gl.uniform3fv(u.uL, L); gl.uniform1f(u.uShadow, shadow ? 1 : 0); gl.uniform1f(u.uAO, 0); gl.uniform1f(u.uLine, look2.line); gl.uniform1f(u.uDark, look2.dark ? 1 : 0); }
      gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); this.frame++;
    }
    const { p, u } = this.P.out; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.useProgram(p); this.bind(0, this.aT, u.tA);
    gl.uniform1f(u.uSem, look2.sem ? 1 : 0); gl.uniform1f(u.uGrain, look2.grain); gl.uniform1f(u.uCon, look2.contrast); gl.uniform1f(u.uBri, look2.bright); gl.uniform1f(u.uSeed, look2.seed); gl.uniform1f(u.uDpr, look2.dpr); gl.uniform2f(u.uR, this.w, this.h);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3); return this.frame < max;
  }
  bind(i, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, i); }
  snap(x, y, r) {
    if (!this.last) return null; const gl = this.gl, n = 2 * r + 1, X = Math.round(x) - r, Y = this.h - 1 - Math.round(y) - r, d = new Uint8Array(n * n * 4); if (X < 0 || Y < 0 || X + n > this.w || Y + n > this.h) return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gF); gl.readPixels(X, Y, n, n, gl.RGBA, gl.UNSIGNED_BYTE, d); const id = (i, j) => { const k = (j * n + i) * 4; return d[k + 3] * 65536 + (d[k] >> 5) * 256 + (d[k + 1] >> 5) * 16 + (d[k + 2] >> 5); };
    let bx = null, by = null; for (let i = 0; i < n - 1; i++) { if (id(i, r) !== id(i + 1, r) && (bx === null || Math.abs(i + .5 - r) < Math.abs(bx - r))) bx = i + .5; if (id(r, i) !== id(r, i + 1) && (by === null || Math.abs(i + .5 - r) < Math.abs(by - r))) by = i + .5; }
    return [bx === null ? x : X + bx + .5, by === null ? y : this.h - (Y + by) - .5];
  }
  // World position (z scaled) and layer id under a device pixel.
  pick(x, y) {
    if (!this.last || x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const gl = this.gl, { p, u } = this.P.pick, o = new Float32Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pF); gl.viewport(0, 0, 1, 1); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p); this.bind(0, this.gT, u.tG); this.bind(1, this.dT, u.tD);
    gl.uniformMatrix4fv(u.uIVP, false, this.last.ivp); gl.uniform2f(u.uR, this.w, this.h); gl.uniform2f(u.uAt, Math.floor(x), Math.floor(this.h - 1 - y)); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, o); const id = Math.round(o[3]); return id ? { p: [o[0], o[1], o[2]], id: id & 127, cap: id > 127 } : null;
  }
}

const SHADERS = [[VS_TRI, FS_GEO], [VS_EDGE, FS_GEO], [VS_CAP, FS_GEO], [VS_FULL, FS_COLOR], [VS_FULL, FS_SEM], [VS_FULL, FS_OUT], [VS_FULL, FS_PICK]]; // for compiling ahead, see warm() in chip.js

return {Renderer, V, SHADERS};
})();
window.SEM = { build, slice, union1, minus, both, bbox, Renderer, V, SHADERS };
})();
