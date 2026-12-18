// Tearing a page by pulling it. Where the paper gives way is worked out, not drawn in advance:
//
// The sheet is a grid of paper cells held by the binding (the column at the spine) and by the finger (the cells
// under it, moved with the finger). Each frame the in-plane displacement of every other cell relaxes to the
// average of the cells it is still joined to (a membrane: Laplace with free edges), so the paper between the
// finger and the binding is stretched and the strain peaks where it is pulled hardest. A crack starts on a free
// edge (page edge, an earlier hole or crack) where the tension, divided by the paper's strength there, is highest
// and passes a threshold. It then grows step by step: each step goes the way that opens against the largest
// normal stress (so across the pull), with a pull of its own along the grain and towards the weak line of the
// binding, a little inertia, and fibre noise so the edge is jagged. The crack cuts the links between cells, so
// the field changes with it and the next steps follow the new tension; turning the finger bends the crack.
// It only grows while the finger keeps pulling (each step spends finger travel), so it stops when the finger
// stops. When it reaches another free edge and the part under the finger is no longer joined to the binding,
// that part is the piece: its outline is traced on a fine grid and it comes loose.
//
// Units: sheet coordinates x (from the spine, 0..1 of the page width) and y (0..A, A = height / width), so
// distances are isotropic. Polygons and cracks are stored as page fractions (x, y / A).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash2 = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y, s) {   // smooth value noise, 0..1
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function inPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function polyArea(poly) { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]); return Math.abs(a) / 2; }
function segX(ax, ay, bx, by, cx, cy, dx, dy) {   // do segments ab and cd cross?
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

export const TUNE = {
  NX: 30,            // grid cells across the page
  T0: 0.16,          // tension/strength that starts a crack on an edge
  T1: 0.085,         // ... that keeps one growing
  grip: 0.075,       // radius held by the finger
  hold: 0.32,        // the book (its curve, the other hand) holds the page down: how far a pull reaches across it
  step: 0.022,       // crack step
  perTravel: 1.35,   // crack length per unit of finger travel
  weakX: 0.045, weakW: 0.02, weak: 0.62,    // the binding's weak line (glue, stitching)
  shear: 0.8,        // how much sliding counts next to opening
  grain: 0.14,       // tearing along the grain (down the page) is easier
  noise: 0.22, jitter: 0.16,
};

export class Paper {
  // A: height/width; removed: polygons already gone (page fractions); cracks: earlier cracks (page fractions)
  constructor(A, removed = [], cracks = [], seed = 1) {
    const T = TUNE;
    this.A = A; this.seed = seed;
    this.removed = removed.map((p) => p.map(([x, y]) => [x, y * A]));
    const NX = T.NX, h = 1 / NX, NY = Math.max(4, Math.round(A / h));
    this.NX = NX; this.NY = NY; this.h = h; this.hy = A / NY;
    const n = NX * NY;
    this.alive = new Uint8Array(n); this.R = new Uint8Array(n); this.D = new Uint8Array(n);
    this.ux = new Float32Array(n); this.uy = new Float32Array(n); this.role = new Uint8Array(n);   // 1 binding, 2 finger
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const c = j * NX + i, [x, y] = this.center(i, j); this.alive[c] = this.paper(x, y) ? 1 : 0; }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const c = j * NX + i; if (!this.alive[c]) continue;
      if (i + 1 < NX && this.alive[c + 1]) this.R[c] = 1;
      if (j + 1 < NY && this.alive[c + NX]) this.D[c] = 1;
      if (i === 0) this.role[c] = 1;
    }
    this.cracks = cracks.map((cr) => cr.map(([x, y]) => [x, y * A]));
    for (const cr of this.cracks) for (let k = 1; k < cr.length; k++) this.cut(cr[k - 1], cr[k]);
    this.active = null;     // the crack growing now
    this.budget = 0; this.free = null; this.len = 0;
  }
  center(i, j) { return [(i + 0.5) * this.h, (j + 0.5) * this.hy]; }
  paper(x, y) {
    if (x < 0 || x > 1 || y < 0 || y > this.A) return false;
    for (const p of this.removed) if (inPoly(x, y, p)) return false;
    return true;
  }
  cell(x, y) { const i = clamp(Math.floor(x / this.h), 0, this.NX - 1), j = clamp(Math.floor(y / this.hy), 0, this.NY - 1); return j * this.NX + i; }
  strength(x, y) {
    const T = TUNE, w = Math.exp(-(((x - T.weakX) / T.weakW) ** 2));
    const n = vnoise(x * 34, y * 34, this.seed) * 0.6 + vnoise(x * 90, y * 90, this.seed + 7) * 0.4;
    return (1 - T.weak * w) * (1 + T.noise * (n - 0.5) * 2);
  }
  // cut every link whose centre-to-centre line crosses segment a-b
  cut(a, b) {
    const { NX, NY, h, hy } = this;
    const i0 = clamp(Math.floor(Math.min(a[0], b[0]) / h) - 1, 0, NX - 1), i1 = clamp(Math.floor(Math.max(a[0], b[0]) / h) + 1, 0, NX - 1);
    const j0 = clamp(Math.floor(Math.min(a[1], b[1]) / hy) - 1, 0, NY - 1), j1 = clamp(Math.floor(Math.max(a[1], b[1]) / hy) + 1, 0, NY - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * NX + i, [x, y] = this.center(i, j);
      if (this.R[c] && segX(a[0], a[1], b[0], b[1], x, y, x + h, y)) this.R[c] = 0;
      if (this.D[c] && segX(a[0], a[1], b[0], b[1], x, y, x, y + hy)) this.D[c] = 0;
    }
  }
  // the finger holds the paper round g (sheet units) and has moved it by d
  hold(g) {
    this.g = g; const T = TUNE;
    for (let c = 0; c < this.role.length; c++) if (this.role[c] === 2) this.role[c] = 0;
    for (let j = 0; j < this.NY; j++) for (let i = 0; i < this.NX; i++) {
      const c = j * this.NX + i, [x, y] = this.center(i, j);
      if (this.alive[c] && this.role[c] !== 1 && Math.hypot(x - g[0], y - g[1]) < T.grip) this.role[c] = 2;
    }
    if (![...this.role].some((r) => r === 2)) { const c = this.cell(g[0], g[1]); if (this.alive[c] && this.role[c] !== 1) this.role[c] = 2; }
  }
  relax(d, iters = 30) {
    this.d = d;
    const { NX, NY, alive, R, D, ux, uy, role } = this;
    for (let c = 0; c < role.length; c++) { if (role[c] === 2) { ux[c] = d[0]; uy[c] = d[1]; } else if (role[c] === 1) { ux[c] = 0; uy[c] = 0; } }
    const kf = (this.h / TUNE.hold) ** 2;
    for (let it = 0; it < iters; it++) {
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const c = j * NX + i; if (!alive[c] || role[c]) continue;
        let sx = 0, sy = 0, k = 0;
        if (R[c]) { sx += ux[c + 1]; sy += uy[c + 1]; k++; }
        if (i > 0 && R[c - 1]) { sx += ux[c - 1]; sy += uy[c - 1]; k++; }
        if (D[c]) { sx += ux[c + NX]; sy += uy[c + NX]; k++; }
        if (j > 0 && D[c - NX]) { sx += ux[c - NX]; sy += uy[c - NX]; k++; }
        if (k) { ux[c] = sx / (k + kf); uy[c] = sy / (k + kf); }
      }
    }
  }
  // strain tensor at a cell from the links it still has: [exx, exy, eyy]
  strain(c) {
    const { NX, R, D, ux, uy, h, hy } = this, i = c % NX, j = (c / NX) | 0;
    const dx = (f) => { const r = R[c] ? f[c + 1] - f[c] : null, l = i > 0 && R[c - 1] ? f[c] - f[c - 1] : null; return r != null && l != null ? (r + l) / (2 * h) : r != null ? r / h : l != null ? l / h : 0; };
    const dy = (f) => { const r = D[c] ? f[c + NX] - f[c] : null, l = j > 0 && D[c - NX] ? f[c] - f[c - NX] : null; return r != null && l != null ? (r + l) / (2 * hy) : r != null ? r / hy : l != null ? l / hy : 0; };
    const a = dx(ux), b = dy(uy), s = (dy(ux) + dx(uy)) / 2;
    return [a, s, b];
  }
  static principal([a, s, b]) {   // largest principal value and its direction (unit)
    const m = (a + b) / 2, r = Math.hypot((a - b) / 2, s), th = 0.5 * Math.atan2(2 * s, a - b);
    return [m + r, Math.cos(th), Math.sin(th)];
  }
  // traction on a crack face running along (tx, ty): opening (normal) plus sliding (shear); paper gives to both
  traction(e, tx, ty) {
    const nx = -ty, ny = tx;
    const sn = nx * nx * e[0] + 2 * nx * ny * e[1] + ny * ny * e[2];
    const st = tx * nx * e[0] + (tx * ny + ty * nx) * e[1] + ty * ny * e[2];
    return Math.sqrt(Math.max(0, sn) ** 2 + (TUNE.shear * st) ** 2);
  }
  edge(c) {   // a free edge? (page border except the binding, a hole, or a crack face)
    const { NX, NY, R, D, alive, role } = this, i = c % NX, j = (c / NX) | 0;
    if (!alive[c] || role[c]) return null;
    const out = [];
    if (j === 0 || !D[c - NX]) out.push([0, -1]);
    if (j === NY - 1 || !D[c]) out.push([0, 1]);
    if (i === NX - 1 || !R[c]) out.push([1, 0]);
    if (i > 0 && !R[c - 1]) out.push([-1, 0]);
    return out.length ? out : null;
  }
  // grow the crack by as much as `travel` (finger travel, sheet units) buys; returns "grew" | "loose" | ""
  grow(travel, rnd) {
    const T = TUNE;
    this.budget = Math.min(this.budget + travel * T.perTravel, T.step * 6);
    let did = "";
    if (!this.active) {
      // where does it start? the free-edge cell and inward direction where the traction on a crack face,
      // against the paper's strength there, is highest
      let best = null;
      for (let c = 0; c < this.alive.length; c++) {
        const e = this.edge(c); if (!e) continue;
        const [x, y] = this.center(c % this.NX, (c / this.NX) | 0);
        if (Math.hypot(x - this.g[0], y - this.g[1]) < T.grip * 1.15) continue;
        const st = this.strain(c), str = this.strength(x, y);
        for (const [ox, oy] of e) {
          const base = Math.atan2(-oy, -ox);
          for (let k = -4; k <= 4; k++) {
            const th = base + (k * Math.PI) / 12, v = this.traction(st, Math.cos(th), Math.sin(th)) / str * (1 + T.grain * Math.abs(Math.sin(th)));
            if (!best || v > best.v) best = { c, v, x, y, th, e: [ox, oy] };
          }
        }
      }
      this.why = best ? "edge " + best.v.toFixed(3) : "no edge";
      if (!best || best.v < T0()) return "";
      // start on the edge itself
      const [ox, oy] = best.e;
      const p0 = [best.x + ox * this.h * 0.55, best.y + oy * this.hy * 0.55];
      const tx = Math.cos(best.th), ty = Math.sin(best.th);
      // carry on an earlier crack if this is its end
      let cr = null;
      for (const k of this.cracks) for (const end of [0, k.length - 1]) if (!cr && Math.hypot(k[end][0] - best.x, k[end][1] - best.y) < this.h * 1.6) { cr = k; if (end === 0) { k.reverse(); this.relaid = true; } }
      if (cr) { const a = cr[cr.length - 2] || cr[0], b = cr[cr.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.active = { pts: cr, dx: (b[0] - a[0]) / L, dy: (b[1] - a[1]) / L, old: true }; }
      else { this.active = { pts: [[p0[0] - ox * this.h, p0[1] - oy * this.hy], p0], dx: tx, dy: ty }; this.cracks.push(this.active.pts); }
      did = "grew";
    }
    const cr = this.active;
    while (this.budget >= T.step) {
      const tip = cr.pts[cr.pts.length - 1];
      const eTip = this.strain(this.cell(tip[0], tip[1]));
      const base = Math.atan2(cr.dy, cr.dx);
      let best = null;
      for (let k = -4; k <= 4; k++) {
        const th = base + (k * Math.PI) / 12, tx = Math.cos(th), ty = Math.sin(th), nx = -ty, ny = tx;
        // the paper just ahead in that direction (or at the tip, if that is the last of it before an edge)
        const ax = tip[0] + tx * this.h, ay = tip[1] + ty * this.hy, ac = this.cell(ax, ay);
        const sEff = Math.max(this.traction(eTip, tx, ty), this.paper(ax, ay) && this.alive[ac] ? this.traction(this.strain(ac), tx, ty) : 0);
        const q = [tip[0] + tx * T.step, tip[1] + ty * T.step];
        if (Math.hypot(q[0] - this.g[0], q[1] - this.g[1]) < T.grip) continue;
        const sc = (sEff / this.strength(q[0], q[1])) * (1 + T.grain * Math.abs(ty)) * (1 + 0.22 * Math.cos(th - base));
        if (!best || sc > best.sc) best = { sc, th };
      }
      if (!best || best.sc < T1()) { this.why = "tip " + (best ? best.sc.toFixed(3) : "-"); break; }
      const th = best.th + (rnd() - 0.5) * 2 * T.jitter, L = T.step * (0.7 + rnd() * 0.6);
      cr.dx = Math.cos(th); cr.dy = Math.sin(th);
      const q = [tip[0] + cr.dx * L, tip[1] + cr.dy * L];
      this.budget -= L; this.len += L;
      // reached a free edge (outside the paper, or another crack)?
      let hit = !this.paper(q[0], q[1]);
      if (!hit) for (const k of this.cracks) { if (k === cr.pts) continue; for (let s = 1; s < k.length && !hit; s++) if (segX(tip[0], tip[1], q[0], q[1], k[s - 1][0], k[s - 1][1], k[s][0], k[s][1])) hit = true; }
      if (!hit) for (let s = 1; s < cr.pts.length - 2 && !hit; s++) if (segX(tip[0], tip[1], q[0], q[1], cr.pts[s - 1][0], cr.pts[s - 1][1], cr.pts[s][0], cr.pts[s][1])) hit = true;
      if (hit) {
        const out = [q[0] + cr.dx * this.h * 0.8, q[1] + cr.dy * this.hy * 0.8];
        cr.pts.push(q, out); this.cut(tip, q); this.cut(q, out);
        this.active = null; did = "grew";
        if (this.loose()) return "loose";
        this.why = "edge reached, still held";
        break;
      }
      cr.pts.push(q); this.cut(tip, q); did = "grew";
      if (this.loose()) { this.finish(cr); this.active = null; return "loose"; }
    }
    return did;
  }
  // how well the paper under the finger is still held (the conductance of the field between finger and binding);
  // 1 - conduct / conduct at the start = how free the piece is
  conduct() {
    const { NX, R, D, role, ux, uy, g } = this, d = this.d || [0, 0], dd = d[0] * d[0] + d[1] * d[1];
    if (dd < 1e-8) return null;
    let s = 0;
    const link = (q) => { if (role[q] !== 2) s += ((d[0] - ux[q]) * d[0] + (d[1] - uy[q]) * d[1]) / dd; };
    for (let c = 0; c < role.length; c++) if (role[c] === 2) {
      const i = c % NX;
      if (R[c]) link(c + 1);
      if (i > 0 && R[c - 1]) link(c - 1);
      if (D[c]) link(c + NX);
      if (c >= NX && D[c - NX]) link(c - NX);
    }
    return s;
  }
  // the grid says the piece is free but the crack stops just short of an edge: run it out to the nearest edge
  finish(cr) {
    const tip = cr.pts[cr.pts.length - 1];
    let best = null;
    for (let k = 0; k < 16; k++) {
      const th = (k * Math.PI) / 8, dx = Math.cos(th), dy = Math.sin(th), bias = 1 - 0.3 * (dx * cr.dx + dy * cr.dy);
      for (let d = this.h * 0.25; d < this.h * 4; d += this.h * 0.25) if (!this.paper(tip[0] + dx * d, tip[1] + dy * d)) { const v = d * bias; if (!best || v < best.v) best = { v, d, dx, dy }; break; }
    }
    if (!best) return;
    const q = [tip[0] + best.dx * (best.d + this.h * 0.6), tip[1] + best.dy * (best.d + this.h * 0.6)];
    cr.pts.push(q); this.cut(tip, q);
  }
  // is the paper under the finger cut off from the binding?
  loose() {
    const { NX, R, D, role, alive } = this, seen = new Uint8Array(alive.length), st = [];
    for (let c = 0; c < role.length; c++) if (role[c] === 2) { seen[c] = 1; st.push(c); }
    while (st.length) {
      const c = st.pop(); if (role[c] === 1) return false;
      const i = c % NX;
      const nb = [R[c] ? c + 1 : -1, i > 0 && R[c - 1] ? c - 1 : -1, D[c] ? c + NX : -1, c >= NX && D[c - NX] ? c - NX : -1];
      for (const q of nb) if (q >= 0 && !seen[q]) { seen[q] = 1; st.push(q); }
    }
    return true;
  }
  // the loose piece: traced on a fine grid (page fractions)
  piece(res = 200) {
    const A = this.A, FW = res, FH = Math.round(res * A), px = 1 / FW;
    const m = new Uint8Array(FW * FH), blk = new Uint8Array(FW * FH);
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) if (this.paper((i + 0.5) * px, (j + 0.5) * px)) m[j * FW + i] = 1;
    const r = 0.8 * px;
    for (const k of this.cracks) for (let s = 1; s < k.length; s++) {
      const [ax, ay] = k[s - 1], [bx, by] = k[s], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9;
      const i0 = clamp(Math.floor(Math.min(ax, bx) / px) - 2, 0, FW - 1), i1 = clamp(Math.ceil(Math.max(ax, bx) / px) + 2, 0, FW - 1);
      const j0 = clamp(Math.floor(Math.min(ay, by) / px) - 2, 0, FH - 1), j1 = clamp(Math.ceil(Math.max(ay, by) / px) + 2, 0, FH - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * px, y = (j + 0.5) * px, t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, 0, 1);
        if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < r) blk[j * FW + i] = 1;
      }
    }
    const P = new Uint8Array(FW * FH), st = [];
    const gi = clamp(Math.floor(this.g[0] / px), 0, FW - 1), gj = clamp(Math.floor(this.g[1] / px), 0, FH - 1);
    let s0 = -1;
    for (let rr = 0; rr < 12 && s0 < 0; rr++) for (let dj = -rr; dj <= rr && s0 < 0; dj++) for (let di = -rr; di <= rr && s0 < 0; di++) {
      const i = gi + di, j = gj + dj; if (i >= 0 && j >= 0 && i < FW && j < FH && m[j * FW + i] && !blk[j * FW + i]) s0 = j * FW + i;
    }
    if (s0 < 0) return null;
    P[s0] = 1; st.push(s0);
    while (st.length) {
      const c = st.pop(), i = c % FW;
      if (i === 0) return null;   // leaked to the binding: not loose after all
      for (const q of [i + 1 < FW ? c + 1 : -1, i > 0 ? c - 1 : -1, c + FW < FW * FH ? c + FW : -1, c - FW]) if (q >= 0 && !P[q] && m[q] && !blk[q]) { P[q] = 1; st.push(q); }
    }
    // the piece takes the cut line next to it, so piece and hole meet without a gap
    for (let c = 0; c < P.length; c++) if (blk[c] && m[c] && !P[c]) { const i = c % FW; if ((i + 1 < FW && P[c + 1] === 1) || (i > 0 && P[c - 1] === 1) || P[c + FW] === 1 || P[c - FW] === 1) P[c] = 2; }
    const poly = trace(P, FW, FH);
    if (!poly || poly.length < 3) return null;
    return simplify(poly.map(([i, j]) => [i * px, (j * px) / A]), 0.6 / FW);
  }
}
const T0 = () => TUNE.T0, T1 = () => TUNE.T1;

// outline of the set pixels (Moore neighbour tracing), as pixel corners
function trace(P, W, H) {
  const at = (i, j) => i >= 0 && j >= 0 && i < W && j < H && P[j * W + i] > 0;
  let s = -1;
  for (let c = 0; c < P.length && s < 0; c++) if (P[c]) s = c;
  if (s < 0) return null;
  // walk the pixel-edge boundary keeping the inside on the right
  const si = s % W, sj = (s / W) | 0;
  let x = si, y = sj, dir = 0;   // at corner (x, y), moving +x along the top edge of pixel (si, sj)
  const pts = [[x, y]], D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let n = 0; n < W * H * 4; n++) {
    // pixels ahead-left and ahead-right of the current edge direction
    const [dx, dy] = D[dir];
    const L = at(x + (dx === 1 ? 0 : dx === -1 ? -1 : dy === 1 ? 0 : -1), y + (dy === 1 ? 0 : dy === -1 ? -1 : dx === 1 ? -1 : 0));
    const Rr = at(x + (dx === 1 ? 0 : dx === -1 ? -1 : dy === 1 ? -1 : 0), y + (dy === 1 ? 0 : dy === -1 ? -1 : dx === 1 ? 0 : -1));
    if (L && Rr) dir = (dir + 3) % 4; else if (!L && !Rr) dir = (dir + 1) % 4;
    const [ex, ey] = D[dir]; x += ex; y += ey;
    if (x === si && y === sj) break;
    pts.push([x, y]);
  }
  return pts;
}
function simplify(pts, eps) {   // Ramer-Douglas-Peucker on a closed ring
  if (pts.length < 8) return pts;
  const rdp = (a, b, out) => {
    let md = 0, mi = -1; const [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { rdp(a, mi, out); rdp(mi, b, out); } else out.push(pts[b]);
  };
  const half = pts.length >> 1, out = [pts[0]];
  rdp(0, half, out); rdp(half, pts.length - 1, out);
  return out;
}

// ---------- the tear as you see it: the sheet lifted into the page engine's overlay ----------
// Two copies of the sheet are drawn, one per side of each crack, each moved by the field seen from its side.
export class TearView {
  constructor(ctrl, paper, W, H) {
    this.c = ctrl; this.p = paper; this.W = W; this.H = H;
    const n = ctrl.n; this.PA = new Float32Array(n * 3); this.NA = new Float32Array(n * 3); this.PB = new Float32Array(n * 3); this.NB = new Float32Array(n * 3);
    this.CW = 256; this.CH = Math.round(256 * paper.A);
    this.cut = { w: this.CW, h: this.CH, data: new Uint8Array(this.CW * this.CH * 4) };
    this.dist = new Float32Array(this.CW * this.CH).fill(9);
    this.done = new Map();   // crack -> segments already laid in the cut texture
    this.cut.data.fill(255);
  }
  // lay the cracks into the side/distance texture (only segments not laid yet)
  lay() {
    const p = this.p, A = p.A, CW = this.CW, CH = this.CH, band = p.h * 1.6, d = this.cut.data;
    if (p.relaid) { p.relaid = false; d.fill(255); this.dist.fill(9); this.done.clear(); }
    for (const k of p.cracks) {
      const from = Math.max(1, this.done.get(k) || 1);
      for (let s = from; s < k.length; s++) {
        const [ax, ay] = k[s - 1], [bx, by] = k[s], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9;
        const i0 = clamp(Math.floor((Math.min(ax, bx) - band) * CW), 0, CW - 1), i1 = clamp(Math.ceil((Math.max(ax, bx) + band) * CW), 0, CW - 1);
        const j0 = clamp(Math.floor(((Math.min(ay, by) - band) / A) * CH), 0, CH - 1), j1 = clamp(Math.ceil(((Math.max(ay, by) + band) / A) * CH), 0, CH - 1);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) / CW, y = ((j + 0.5) / CH) * A, tr = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, t = clamp(tr, 0, 1);
          if ((tr > 1 && s === k.length - 1) || (tr < 0 && s === 1)) continue;   // beyond the tip: still joined
          const dd = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)), q = j * CW + i;
          if (dd >= band || dd >= this.dist[q]) continue;
          this.dist[q] = dd;
          const side = (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0;
          d[q * 4] = side ? 255 : 0; d[q * 4 + 1] = Math.round((dd / band) * 250); d[q * 4 + 2] = 255;
        }
      }
      this.done.set(k, k.length);
    }
  }
  sideAt(x, y, inner = 1) {   // +1 / -1 near a crack (within inner x the band), 0 elsewhere
    const i = clamp(Math.floor(x * this.CW), 0, this.CW - 1), j = clamp(Math.floor((y / this.p.A) * this.CH), 0, this.CH - 1), q = j * this.CW + i;
    if (this.cut.data[q * 4 + 1] > Math.min(252, 250 * inner)) return 0;
    return this.cut.data[q * 4] > 127 ? 1 : -1;
  }
  draw(vis, lift) {
    const p = this.p, c = this.c, W = this.W, nx = c.nx, ny = c.ny, A = p.A, NX = p.NX, NY = p.NY;
    this.lay();
    // side of every cell centre
    if (!this.cs || this.cs.length !== NX * NY) this.cs = new Int8Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const [x, y] = p.center(i, j); this.cs[j * NX + i] = this.sideAt(x, y); }
    const sample = (x, y, ex, out) => {   // the field at (x, y), leaving out the cells on side ex of a crack
      const fx = x / p.h - 0.5, fy = y / p.hy - 0.5, i0 = clamp(Math.floor(fx), 0, NX - 1), j0 = clamp(Math.floor(fy), 0, NY - 1);
      const i1 = Math.min(NX - 1, i0 + 1), j1 = Math.min(NY - 1, j0 + 1), ax = clamp(fx - i0, 0, 1), ay = clamp(fy - j0, 0, 1);
      let sx = 0, sy = 0, sw = 0;
      for (const [i, j, w] of [[i0, j0, (1 - ax) * (1 - ay)], [i1, j0, ax * (1 - ay)], [i0, j1, (1 - ax) * ay], [i1, j1, ax * ay]]) {
        const q = j * NX + i; if (!p.alive[q] || (ex && this.cs[q] === ex) || w <= 0) continue;
        sx += p.ux[q] * w; sy += p.uy[q] * w; sw += w;
      }
      if (sw > 1e-6) { out[0] = sx / sw; out[1] = sy / sw; return; }
      let best = 9, bq = j0 * NX + i0;
      for (let j = Math.max(0, j0 - 2); j <= Math.min(NY - 1, j0 + 3); j++) for (let i = Math.max(0, i0 - 2); i <= Math.min(NX - 1, i0 + 3); i++) {
        const q = j * NX + i; if (!p.alive[q] || (ex && this.cs[q] === ex)) continue;
        const d = (i - fx) ** 2 + (j - fy) ** 2; if (d < best) { best = d; bq = q; }
      }
      out[0] = p.ux[bq]; out[1] = p.uy[bq];
    };
    // Each copy is drawn where the cut texture says its side is (and the other one away from cracks). A vertex
    // close to a crack follows the copy's own side, so a triangle across the crack stays whole on that side;
    // further out every vertex follows the side it is on, the same in both copies, so the copies meet without seams.
    const o = [0, 0], fill = (P, s) => {
      for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k += 3) {
        const x = i / nx, y = (j / ny) * A, vs = this.sideAt(x, y), close = vs && this.sideAt(x, y, 0.5);
        sample(x, y, close ? -s : vs ? -vs : 0, o);
        // paper hardly stretches: what the pull does not move in the plane it lifts (a tent from the binding to
        // the finger); the more the piece is freed, the more it follows the finger in the plane
        const dx = o[0] * vis, dy = o[1] * vis, m = Math.hypot(o[0], o[1]);
        P[k] = (x + dx) * W; P[k + 1] = (y + dy) * W; P[k + 2] = Math.min(0.22, m * lift * (1 - 0.6 * vis)) * W;
      }
    };
    fill(this.PA, 1); fill(this.PB, -1);
    normals(this.PA, this.NA, nx, ny); normals(this.PB, this.NB, nx, ny);
    c.draw(this.PA, this.NA, this.PB, this.NB, this.cut);
  }
}
function normals(P, N, nx, ny) {
  const at = (i, j) => (clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)) * 3;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), k = at(i, j);
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
    // sheet coords have v pointing down the page, so u x v points into the page: flip it
    let x = -(uy * vz - uz * vy), y = -(uz * vx - ux * vz), z = -(ux * vy - uy * vx);
    const L = Math.hypot(x, y, z) || 1; x /= L; y /= L; z /= L;
    if (z < 0) { x = -x; y = -y; z = -z; }
    N[k] = x; N[k + 1] = y; N[k + 2] = z;
  }
}
