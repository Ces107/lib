// The reader's page-turning engine. Replaces page-flip 2.0.7 and keeps the part of its API the reader and the
// features use: getCurrentPageIndex, flip, flipNext, flipPrev, getFlipController().stopMove, userStop, on, destroy,
// loadFromHTML, events "flip" and "changeState" (read, fold_corner, user_fold, flipping).
//
// A soft sheet is paper: while it moves it is drawn in WebGL (three.js) on an overlay that exists only then.
// It lies flat from the spine to a lift line, wraps round a cylinder of radius R through an angle a, and goes on
// straight (the cross-section is the same along the lift line, so the corner of a sheet pulled on the slant curls
// on the slant). The finger holds one point of the sheet; that point can never get further from the two spine
// corners than it is on the flat sheet (paper does not stretch). One parameter t (0 flat, 1 turned over) picks
// the lift line, the radius (big at first, tight as the sheet travels) and the angle; t is solved so the held
// point lands under the finger, perspective included. Released, the sheet keeps the finger's speed and settles
// on a damped spring. Covers are boards: CSS 3D rotation about the spine with a lit face, an edge and a shadow.
// At rest the DOM pages show, so text is exactly as sharp as before.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;

// ---------- paper shape ----------
// grab point P0 and finger F in sheet coordinates (u from the spine, v down); W, H sheet size. Returns the fold
// {lx, ly, nx, ny, R, a, t, xe} (lift line through (lx, ly), normal n towards the held side).
export function fold(P0u, P0v, Fu, Fv, W, H, soft = 1) {
  const dx = P0u - Fu, dy = P0v - Fv, D = Math.hypot(dx, dy);
  if (D < 0.05) return { lx: W * 2, ly: 0, nx: 1, ny: 0, R: 1e9, a: 0, t: 0, xe: 0, flat: true };
  const nx = dx / D, ny = dy / D;
  const lmax = Math.max(1e-3, Math.min(P0u * nx + P0v * ny, P0u * nx + (P0v - H) * ny));
  const Dm = Math.min(D, 2 * lmax * 0.99999);
  const at = (t) => {
    const l = lmax * (0.14 + 0.86 * Math.pow(ss(0, 0.62, t), 0.85)), a = PI * t;
    const c = Math.min(1, 1.25 * Math.pow(1 - t, 0.9)) * soft;
    const R = a > 1e-6 ? (c * l) / a : 1e9, Ra = R * a;
    const x = l <= Ra ? R * Math.sin(l / R) : R * Math.sin(a) + (l - Ra) * Math.cos(a);
    return { l, a, R, D: l - x, x };
  };
  let lo = 0, hi = 1, s = null;
  for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2; s = at(m); if (s.D < Dm) lo = m; else hi = m; }
  s = at((lo + hi) / 2);
  return { lx: P0u - nx * s.l, ly: P0v - ny * s.l, nx, ny, R: s.R, a: s.a, t: (lo + hi) / 2, xe: s.x, l: s.l };
}
// position of sheet point (u, v) under fold f: out = [u', v', z, Nu, Nv, Nz]
export function bend(u, v, f, out) {
  const s = (u - f.lx) * f.nx + (v - f.ly) * f.ny;
  if (s <= 0 || f.flat) { out[0] = u; out[1] = v; out[2] = 0; out[3] = 0; out[4] = 0; out[5] = 1; return out; }
  const R = f.R, a = f.a, Ra = R * a;
  let x, z, tx, tz;
  if (s <= Ra) { const th = s / R; x = R * Math.sin(th); z = R * (1 - Math.cos(th)); tx = Math.cos(th); tz = Math.sin(th); }
  else { const r = s - Ra, ca = Math.cos(a), sa = Math.sin(a); x = R * sa + r * ca; z = R * (1 - ca) + r * sa; tx = ca; tz = sa; }
  out[0] = u + f.nx * (x - s); out[1] = v + f.ny * (x - s); out[2] = z;
  out[3] = -tz * f.nx; out[4] = -tz * f.ny; out[5] = tx;
  return out;
}
// keep F where the held point can reach: no further from either spine corner than on the flat sheet
function reach(P0u, P0v, F, H) {
  const A = [[0, 0], [0, H]];
  const r = A.map(([ax, ay]) => Math.hypot(P0u - ax, P0v - ay));
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 2; k++) {
      const [ax, ay] = A[k], dx = F[0] - ax, dy = F[1] - ay, d = Math.hypot(dx, dy);
      if (d > r[k]) { F[0] = ax + (dx / d) * r[k]; F[1] = ay + (dy / d) * r[k]; }
    }
  }
  const ok = (k) => Math.hypot(F[0] - A[k][0], F[1] - A[k][1]) <= r[k] + 0.01;
  if (!ok(0) || !ok(1)) {   // both circles bind: their crossing on the far side of the spine from the sheet's u sign
    const d = H, a = (r[0] * r[0] - r[1] * r[1] + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r[0] * r[0] - a * a));
    F[1] = a; F[0] = F[0] >= 0 ? h : -h;
  }
  return F;
}

// ---------- shared WebGL overlay ----------
let THREE = null, GLP = null;
function loadGL() {
  if (!GLP) GLP = import("three").then((m) => { THREE = m; return makeGL(); }).catch((e) => { console.warn("flip gl", e); return null; });
  return GLP;
}
const VS = `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() { vUv = uv; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FS = `
uniform sampler2D uFront, uBack, uMask, uCut;
uniform float uHasBack, uMaskOn, uCutOn, uPass, uSide, uW, uH, uFoldOn, uXe, uFrontBlank, uBackBlank;
uniform vec3 uPaper, uLight;
uniform vec4 uFold;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
float gut(float u) {
  if (u < 0.07) return mix(0.3, 0.07, u / 0.07);
  if (u < 0.15) return mix(0.07, 0.0, (u - 0.07) / 0.08);
  if (u < 0.88) return 0.0;
  return mix(0.0, 0.08, (u - 0.88) / 0.12);
}
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  if (uMaskOn > 0.5 && texture2D(uMask, vUv).r < 0.5) discard;
  float edge = 1.0;
  if (uCutOn > 0.5) {
    vec4 c = texture2D(uCut, vUv);
    bool near = c.g < 0.995;
    float side = c.r > 0.5 ? 1.0 : -1.0;
    if (near) { if (side != uPass) discard; } else if (uPass < 0.0) discard;
    if (near && c.b > 0.5 && c.g < 0.004) discard;            // the open crack itself
    if (near && c.b > 0.5) edge = smoothstep(0.0, 0.016, c.g);   // fibres at a torn edge catch the light
  }
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  bool fr = dot(N, V) >= 0.0; if (!fr) N = -N;
  float u = vUv.x, v = vUv.y;
  float xf = uSide > 0.0 ? u : 1.0 - u;
  vec2 tf = vec2(xf, v), tb = vec2(1.0 - xf, v);
  float lift = smoothstep(0.0, 6.0, vW.z);
  vec3 cf = uFrontBlank > 0.5 ? uPaper : texture2D(uFront, tf).rgb;
  vec3 col;
  if (fr) {
    col = cf;
    if (uHasBack > 0.5 && uBackBlank < 0.5) col *= 1.0 - 0.07 * (1.0 - lum(texture2D(uBack, tb).rgb)) * lift;
  } else {
    if (uHasBack > 0.5) { col = uBackBlank > 0.5 ? uPaper : texture2D(uBack, tb).rgb; col *= 1.0 - 0.07 * (1.0 - lum(cf)) * lift; }
    else col = uPaper * (1.0 - 0.14 * (1.0 - lum(cf)));
    col *= 0.95;
  }
  col = mix(col, vec3(0.235, 0.157, 0.078), gut(u));
  vec3 L = normalize(uLight); vec3 Hh = normalize(L + V);
  float d = (0.62 + 0.38 * dot(N, L)) / (0.62 + 0.38 * L.z);
  float sp = pow(max(dot(N, Hh), 0.0), 22.0) - pow(max(Hh.z, 0.0), 22.0);
  float ao = 1.0;
  if (uFoldOn > 0.5) {
    float s = dot(vUv * vec2(uW, uH) - uFold.xy, uFold.zw);
    if (s < 0.0 && uXe < 0.0) ao -= 0.34 * clamp(-uXe / (0.5 * uW), 0.0, 1.0) * exp(s / max(10.0, -uXe * 0.55));
    if (s > 0.0) ao -= 0.10 * (1.0 - smoothstep(0.0, 0.25 * uW, vW.z)) * (fr ? 0.6 : 1.0);
  }
  col = col * d * ao + vec3(max(sp, 0.0) * 0.20);
  col = mix(col * 1.06 + 0.04, col, edge);
  gl_FragColor = vec4(col, 1.0);
}`;
const SVS = `
uniform vec2 uOff; uniform float uStr, uH0;
varying float vA; varying vec2 vUv;
void main() {
  vUv = uv; float z = max(position.z, 0.0);
  vec2 xy = position.xy + uOff * z;
  vA = uStr / (1.0 + z / uH0) * smoothstep(0.0, 4.0, z);
  gl_Position = projectionMatrix * viewMatrix * vec4(xy, -0.5, 1.0);
}`;
const BVS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BFS = `
uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
void main() {
  float a = texture2D(uTex, vUv).r * 0.2270;
  a += (texture2D(uTex, vUv + uDir * 1.3846).r + texture2D(uTex, vUv - uDir * 1.3846).r) * 0.3162;
  a += (texture2D(uTex, vUv + uDir * 3.2308).r + texture2D(uTex, vUv - uDir * 3.2308).r) * 0.0703;
  gl_FragColor = vec4(a, a, a, a);
}`;
const CVS = `void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const CFS = `uniform sampler2D uTex; uniform vec2 uRes;
void main() { float a = texture2D(uTex, gl_FragCoord.xy / uRes).r; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }`;
const SFS = `
uniform sampler2D uMask, uCut; uniform float uMaskOn, uCutOn;
varying float vA; varying vec2 vUv;
void main() {
  if (uMaskOn > 0.5 && texture2D(uMask, vUv).r < 0.5) discard;
  if (uCutOn > 0.5) { vec4 c = texture2D(uCut, vUv); if (c.g < 0.995 && c.r < 0.5) discard; }
  gl_FragColor = vec4(vA, vA, vA, vA);
}`;

function blankTex() { const c = document.createElement("canvas"); c.width = c.height = 2; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 2, 2); return c; }
function makeGL() {
  const canvas = document.createElement("canvas");
  canvas.className = "flipgl";
  Object.assign(canvas.style, { position: "absolute", pointerEvents: "none", zIndex: "6", display: "none" });
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true }); }
  catch (e) { console.warn("flip: no webgl", e); return null; }
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 10000);
  const tex = () => {
    const t = new THREE.Texture(blankTex()); t.flipY = false; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  const U = {
    uFront: { value: tex() }, uBack: { value: tex() }, uMask: { value: tex() }, uCut: { value: tex() },
    uHasBack: { value: 0 }, uMaskOn: { value: 0 }, uCutOn: { value: 0 }, uSide: { value: 1 }, uW: { value: 1 }, uH: { value: 1 },
    uFoldOn: { value: 0 }, uXe: { value: 0 }, uFold: { value: new THREE.Vector4() }, uFrontBlank: { value: 0 }, uBackBlank: { value: 0 },
    uPaper: { value: new THREE.Vector3(0.94, 0.9, 0.81) }, uLight: { value: new THREE.Vector3(0.32, 0.42, 1) },
  };
  U.uMask.value.generateMipmaps = false; U.uMask.value.minFilter = THREE.LinearFilter;
  U.uCut.value.generateMipmaps = false; U.uCut.value.minFilter = THREE.NearestFilter; U.uCut.value.magFilter = THREE.NearestFilter;
  const sheetMat = (pass) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
    uniforms: { ...U, uPass: { value: pass } } });
  const geoA = new THREE.BufferGeometry(), geoB = new THREE.BufferGeometry();
  const A = new THREE.Mesh(geoA, sheetMat(1)), B = new THREE.Mesh(geoB, sheetMat(-1));
  A.frustumCulled = B.frustumCulled = false; A.renderOrder = B.renderOrder = 10;
  scene.add(A, B);
  // shadow: the sheet's silhouette thrown along the light (fainter the higher it is) into a small target,
  // blurred twice, then laid on the page plane under the sheet
  const shadowScene = new THREE.Scene(), blurScene = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const smat = new THREE.ShaderMaterial({ vertexShader: SVS, fragmentShader: SFS, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendEquationAlpha: THREE.MaxEquation,
    uniforms: { uOff: { value: new THREE.Vector2(-0.2, -0.13) }, uStr: { value: 0.5 }, uH0: { value: 300 },
      uMask: U.uMask, uCut: U.uCut, uMaskOn: U.uMaskOn, uCutOn: U.uCutOn } });
  const smesh = new THREE.Mesh(geoA, smat); smesh.frustumCulled = false; shadowScene.add(smesh);
  const rtOpt = { depthBuffer: false, type: THREE.UnsignedByteType };
  const rtS = new THREE.WebGLRenderTarget(4, 4, rtOpt), rtT = new THREE.WebGLRenderTarget(4, 4, rtOpt);
  const bmat = new THREE.ShaderMaterial({ vertexShader: BVS, fragmentShader: BFS, depthTest: false, depthWrite: false,
    uniforms: { uTex: { value: null }, uDir: { value: new THREE.Vector2() } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bmat); quad.frustumCulled = false; blurScene.add(quad);
  const cmat = new THREE.ShaderMaterial({ vertexShader: CVS, fragmentShader: CFS, transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: { uTex: { value: rtS.texture }, uRes: { value: new THREE.Vector2(1, 1) } } });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cmat); plane.frustumCulled = false; plane.renderOrder = 1; scene.add(plane);
  const shadows = { smat, rtS, rtT, bmat, quad, plane, cmat, shadowScene, blurScene, ortho };
  return { THREE, canvas, renderer, scene, camera, U, A, B, geoA, geoB, shadows, grid: null, cw: 0, ch: 0, dist: 1, owner: null };
}
function grid(g, nx, ny) {
  if (g.grid && g.grid.nx === nx && g.grid.ny === ny) return g.grid;
  const n = (nx + 1) * (ny + 1), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i; uv[k * 2] = i / nx; uv[k * 2 + 1] = j / ny; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const T = g.THREE, uvA = new T.BufferAttribute(uv, 2), ix = new T.BufferAttribute(new Uint32Array(idx), 1);
  for (const geo of [g.geoA, g.geoB]) {
    geo.setIndex(ix); geo.setAttribute("uv", uvA);
    geo.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("normal", new T.BufferAttribute(new Float32Array(n * 3), 3));
  }
  return (g.grid = { nx, ny, n });
}

function render(g) {
  const r = g.renderer, S = g.shadows, bw = 1 / S.rtS.width, bh = 1 / S.rtS.height;
  r.setRenderTarget(S.rtS); r.setClearColor(0x000000, 0); r.clear(); r.render(S.shadowScene, g.camera);
  S.bmat.uniforms.uTex.value = S.rtS.texture; S.bmat.uniforms.uDir.value.set(bw * 1.6, 0);
  r.setRenderTarget(S.rtT); r.clear(); r.render(S.blurScene, S.ortho);
  S.bmat.uniforms.uTex.value = S.rtT.texture; S.bmat.uniforms.uDir.value.set(0, bh * 1.6);
  r.setRenderTarget(S.rtS); r.clear(); r.render(S.blurScene, S.ortho);
  r.setRenderTarget(null); r.render(g.scene, g.camera);
}

// ---------- the book ----------
export class Book {
  constructor(block, o) {
    this.block = block; this.o = o;
    this.W = o.width; this.H = o.height; this.land = !o.portrait;
    this.spineX = this.land ? this.W : 0;
    this.pages = []; this.cur = 0; this.state = "read"; this.ev = {};
    this.turn = null; this.press = null; this.queue = null; this.raf = 0; this.dead = false; this.gl = null; this.shown = new Map();
    block.classList.add("stf__parent", "fbk");
    Object.assign(block.style, { touchAction: "none", perspective: Math.round(this.W * 5) + "px", perspectiveOrigin: `${this.spineX}px 50%` });
    this._h = {
      down: (e) => this._down(e), move: (e) => this._move(e), up: (e) => this._up(e), leave: () => this._leave(),
    };
    block.addEventListener("mousedown", this._h.down);
    block.addEventListener("touchstart", this._h.down, { passive: true });
    block.addEventListener("mouseleave", this._h.leave);
    addEventListener("mousemove", this._h.move);
    addEventListener("touchmove", this._h.move, { passive: false });
    addEventListener("mouseup", this._h.up);
    addEventListener("touchend", this._h.up);
    addEventListener("touchcancel", this._h.up);
    loadGL().then((g) => { if (!this.dead && g) { this.gl = g; this._warm(); } });
    this.ctl = { stopMove: () => this._stopMove() };
  }
  // ----- API used by the reader -----
  on(name, fn) { (this.ev[name] ||= []).push(fn); return this; }
  _emit(name, data) { for (const f of this.ev[name] || []) { try { f({ data }); } catch (e) { console.error(e); } } }
  _state(s) { if (this.state !== s) { this.state = s; this._emit("changeState", s); } }
  getCurrentPageIndex() { return this.cur; }
  getFlipController() { return this.ctl; }
  getPageCount() { return this.pages.length; }
  loadFromHTML(pages) {
    this.pages = pages;
    for (const el of pages) {
      Object.assign(el.style, { position: "absolute", top: "0px", width: this.W + "px", height: this.H + "px", display: "none" });
      this.block.append(el);
    }
    this.cur = this._norm(this.o.startPage || 0);
    this._layout();
  }
  flipNext() { this._auto(+1, null); }
  flipPrev() { this._auto(-1, null); }
  flip(i) { i = clamp(i | 0, 0, this.pages.length - 1); const t = this._norm(i); if (t !== this.cur) this._auto(t > this.cur ? 1 : -1, t); }
  userStop(pos, cancel) {
    this.press = null;
    if (this.turn && this.turn.phase === "drag") this._release(true);
  }
  refresh() { if (!this.turn) this._layout(); }
  destroy() {
    this.dead = true; cancelAnimationFrame(this.raf);
    const b = this.block;
    b.removeEventListener("mousedown", this._h.down); b.removeEventListener("touchstart", this._h.down); b.removeEventListener("mouseleave", this._h.leave);
    removeEventListener("mousemove", this._h.move); removeEventListener("touchmove", this._h.move);
    removeEventListener("mouseup", this._h.up); removeEventListener("touchend", this._h.up); removeEventListener("touchcancel", this._h.up);
    this._glHide();
    if (this.o.sound) this.o.sound("stop", 0);
  }

  // ----- spreads -----
  _norm(i) {
    const T = this.pages.length; i = clamp(i, 0, Math.max(0, T - 1));
    if (!this.land || i === 0) return i;
    return i % 2 === 1 ? i : i - 1;
  }
  _hard(i) { const p = this.pages[i]; return !!(p && p.dataset.density === "hard"); }
  _plan(dir, target) {
    const T = this.pages.length, c = this.cur;
    if (this.land) {
      if (dir > 0) {
        const t = target != null ? target : c === 0 ? 1 : c + 2;
        if (t <= c || t > T - 1 || (c > 0 && c + 1 >= T)) return null;
        return { dir, side: 1, t, front: c === 0 ? 0 : c + 1, back: t, under: t + 1 < T ? t + 1 : null, keep: c === 0 ? null : c, rev: false };
      }
      if (c === 0) return null;
      const t = target != null ? target : c === 1 ? 0 : c - 2;
      if (t >= c || t < 0) return null;
      return { dir, side: -1, t, front: c, back: t === 0 ? 0 : t + 1, under: t === 0 ? null : t, keep: c + 1 < T ? c + 1 : null, rev: false };
    }
    if (dir > 0) {
      const t = target != null ? target : c + 1;
      if (t <= c || t > T - 1) return null;
      return { dir, side: 1, t, front: c, back: null, under: t, keep: null, rev: false };
    }
    const t = target != null ? target : c - 1;
    if (t >= c || t < 0) return null;
    return { dir, side: 1, t, front: t, back: null, under: c, keep: null, rev: true };
  }
  // what lies under a page that is torn or has holes, a few sheets deep
  _stack(i, step) {
    const out = [];
    for (let k = 0; i != null && i >= 0 && i < this.pages.length && k < 4; k++) {
      out.push(i);
      const el = this.pages[i], o = this.o;
      if (!(o.isTorn && o.isTorn(el)) && !(o.holed && o.holed(el))) break;
      i += step;
    }
    return out;
  }
  _show(list) {
    // list: [{i, x, cls, z, tf}]
    const want = new Map(list.map((s) => [s.i, s]));
    for (const [i] of this.shown) if (!want.has(i)) { const el = this.pages[i]; if (el) { el.style.display = "none"; el.style.transform = ""; el.style.backfaceVisibility = ""; el.classList.remove("--left", "--right"); } }
    for (const s of list) {
      const el = this.pages[s.i]; if (!el) continue;
      el.style.display = "block"; el.style.left = s.x + "px"; el.style.zIndex = String(s.z || 1);
      el.classList.toggle("--left", s.cls === "L"); el.classList.toggle("--right", s.cls === "R");
      if (!s.tf) { el.style.transform = ""; el.style.backfaceVisibility = ""; el.style.transformOrigin = ""; }
    }
    this.shown = want;
  }
  _slot(i, pos, step, base, out) {
    if (i == null) return;
    const st = this._stack(i, step), x = pos === "L" ? 0 : this.land ? this.W : 0;
    st.forEach((j, k) => out.push({ i: j, x, cls: pos, z: base - k }));
  }
  _layout(extra) {
    const out = [], c = this.cur;
    const lstep = -2, rstep = this.land ? 2 : 1;
    if (!this.turn) {
      if (this.land) { if (c === 0) this._slot(0, "R", rstep, 4, out); else { this._slot(c, "L", lstep, 4, out); this._slot(c + 1 < this.pages.length ? c + 1 : null, "R", rstep, 4, out); } }
      else this._slot(c, "R", rstep, 4, out);
    } else {
      const tn = this.turn;
      const sheetPos = tn.side > 0 ? "R" : "L", other = sheetPos === "R" ? "L" : "R";
      this._slot(tn.keep, other, other === "L" ? lstep : rstep, 4, out);
      this._slot(tn.under, this.land ? sheetPos : "R", sheetPos === "L" ? lstep : rstep, 4, out);
      if (extra) out.push(...extra);
    }
    this._show(out);
  }

  // ----- input -----
  _pt(e) {
    const t = e.changedTouches ? e.changedTouches[0] : e, r = this.block.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top, cx: t.clientX, cy: t.clientY, touch: !!e.changedTouches, n: e.touches ? e.touches.length : 1 };
  }
  _local(side, x) { return side * (x - this.spineX); }   // book x -> distance from the spine on a sheet of that side
  _mouseAfterTouch(e) { if (e.changedTouches) { this.lastTouch = performance.now(); return false; } return performance.now() - (this.lastTouch || -9e9) < 900; }
  _down(e) {
    if (this.dead || (e.button != null && e.button > 0) || this._mouseAfterTouch(e)) return;
    const p = this._pt(e);
    if (p.touch && p.n > 1) { this.press = null; return; }
    if (p.x < 0 || p.y < 0 || p.y > this.H || p.x > (this.land ? 2 * this.W : this.W)) return;
    this.press = { ...p, t: performance.now(), moved: false, off: null };
    if (this.o.sound) this.o.sound("wake", 0);
  }
  _corner(p) {   // within the corner zone of an outer corner of the page under p?
    const W = this.W, H = this.H, z = Math.min(W * 0.2, 110);
    const side = this.land ? (p.x < this.spineX ? -1 : 1) : 1;
    const u = this._local(side, p.x);
    return u > W - z && u <= W + 2 && (p.y < z || p.y > H - z) ? side : 0;
  }
  _move(e) {
    if (this.dead || this._mouseAfterTouch(e)) return;
    const p = this._pt(e), pr = this.press;
    if (pr && !pr.moved) {
      const dx = p.x - pr.x, dy = p.y - pr.y;
      if (Math.hypot(dx, dy) > 7) {
        pr.moved = true;
        const corner = this._corner(pr);
        if (corner || Math.abs(dx) > Math.abs(dy) * 1.43) this._grab(pr, p, dx);
        else pr.vertical = true;
      }
    }
    const tn = this.turn;
    if (tn && tn.phase === "drag") {
      if (e.cancelable && p.touch) e.preventDefault();
      this._drag(p);
      return;
    }
    if (!pr && !p.touch && e.buttons === 0 && (this.state === "read" || this.state === "fold_corner")) this._hover(p);
  }
  _up(e) {
    if (this.dead || this._mouseAfterTouch(e)) return;
    const pr = this.press; this.press = null;
    const tn = this.turn;
    if (tn && tn.phase === "drag") { this._release(false); return; }
    if (pr && !pr.moved && !pr.vertical && performance.now() - pr.t < 600) {
      const p = this._pt(e);
      if (Math.hypot(p.x - pr.x, p.y - pr.y) > 9) return;
      let dir;
      if (this.land) dir = pr.x < this.spineX ? -1 : 1;
      else dir = pr.x < this.W * 0.33 ? -1 : 1;
      if (tn && tn.phase === "hover") { if (tn.dir === dir) { this._fromHover(); this._goPath(tn, 1, 0); } return; }
      this._auto(dir, null, pr.y);
    }
  }
  _leave() { const tn = this.turn; if (tn && tn.phase === "hover") { tn.Ft = [tn.P0[0], tn.P0[1]]; this._loop(); } }
  _hover(p) {
    const side = this._corner(p), tn = this.turn;
    if (tn && tn.phase === "hover") {
      const u = this._local(tn.side, p.x);
      const C = tn.P0, inside = side === tn.side && Math.hypot(u - C[0], p.y - C[1]) < Math.min(this.W * 0.24, 130);
      if (!inside) { tn.Ft = [C[0], C[1]]; this._loop(); return; }
      this._hoverTarget(tn, u, p.y); this._loop(); return;
    }
    if (tn || !side) return;
    const dir = this.land ? side : 1;
    const plan = this._plan(dir, null); if (!plan || plan.rev) return;
    const tn2 = this._begin(plan, "hover"); if (!tn2) return;
    const C = [this.W, p.y < this.H / 2 ? 0 : this.H];
    tn2.P0 = C; tn2.F = [C[0], C[1]]; tn2.V = [0, 0]; tn2.phi = 0; tn2.vphi = 0;
    this._hoverTarget(tn2, this._local(tn2.side, p.x), p.y);
    this._state("fold_corner");
    this._loop();
  }
  _hoverTarget(tn, u, y) {
    const C = tn.P0, m = Math.min(this.W * 0.13, 58);
    let dx = (u - C[0]) * 0.6, dy = (y - C[1]) * 0.6; const d = Math.hypot(dx, dy);
    if (d > m) { dx *= m / d; dy *= m / d; }
    dx = Math.min(dx, -6); dy = C[1] === 0 ? Math.max(dy, 4) : Math.min(dy, -4);
    tn.Ft = [C[0] + dx, C[1] + dy]; tn.phiT = 0.16;
  }
  _hoverRest(tn) { return tn.hard ? !(tn.Ft && tn.Ft[0] < tn.P0[0] - 0.5) : Math.hypot(tn.Ft[0] - tn.P0[0], tn.Ft[1] - tn.P0[1]) < 0.5; }
  _fromHover() { const tn = this.turn; if (tn) tn.phase = "anim"; }
  _grab(pr, p, dx) {
    let tn = this.turn;
    let side, dir;
    if (this.land) { side = pr.x < this.spineX ? -1 : 1; dir = side; }
    else { side = 1; dir = dx > 0 && pr.x < this.W * 0.82 ? -1 : 1; }
    if (tn && tn.phase === "hover" && tn.dir === dir) {
      tn.phase = "drag";
    } else {
      if (tn) return;   // a turn is still running
      const plan = this._plan(dir, null); if (!plan) return;
      tn = this._begin(plan, "drag"); if (!tn) return;
    }
    const W = this.W, H = this.H;
    const du = this._local(tn.side, pr.x);
    tn.down = [pr.x, pr.y]; tn.hist = [];
    if (tn.rev) {   // portrait, going back: the previous page comes in from the left
      tn.P0 = [W, clamp(pr.y, 0, H)];
      tn.map = (q) => [-W + clamp((q.x - pr.x) / (W * 0.8), 0, 1.05) * 2 * W, tn.P0[1] + (q.y - pr.y)];
      if (!tn.F) { tn.F = [-W, tn.P0[1]]; tn.phi = PI; }
    } else if (du > W * 0.82 || this._corner(pr)) {
      if (!tn.P0 || tn.phase !== "drag" || !tn.F) tn.P0 = [clamp(du, 0, W), clamp(pr.y, 0, H)];
      const off = tn.F ? [tn.F[0] - du, tn.F[1] - pr.y] : [0, 0];
      tn.map = (q) => { const k = Math.max(0, 1 - (performance.now() - tn.t0) / 160); return [this._local(tn.side, q.x) + off[0] * k, q.y + off[1] * k]; };
      tn.t0 = performance.now();
    } else {
      tn.P0 = [W, clamp(pr.y, 0, H)];
      const g = (2 * W) / (du + W);
      tn.map = (q) => [W + (this._local(tn.side, q.x) - du) * g, tn.P0[1] + (q.y - pr.y)];
    }
    if (!tn.F) { tn.F = [tn.P0[0], tn.P0[1]]; tn.phi = 0; }
    tn.V = [0, 0]; tn.vphi = 0;
    this._state("user_fold");
    this._drag(p);
  }
  _drag(p) {
    const tn = this.turn, now = performance.now();
    const tgt = tn.map(p);
    // up/down while turning: the held point follows only a little (soft rubber band), so the fold stays sane
    if (!tn.hard && tn.P0) { const lim = this.H * 0.1, d = tgt[1] - tn.P0[1]; tgt[1] = tn.P0[1] + lim * Math.tanh(d / lim); }
    tn.hist.push([now, tgt[0], tgt[1]]); while (tn.hist.length > 6 || (tn.hist.length > 2 && now - tn.hist[0][0] > 90)) tn.hist.shift();
    if (tn.hard) {
      tn.phi = Math.acos(clamp(tgt[0] / this.W, -1, 1));
    } else {
      // the finger should cover the held point as seen, with the sheet lifted towards the eye: correct F twice
      const F = reach(tn.P0[0], tn.P0[1], [tgt[0], tgt[1]], this.H);
      if (this.gl && !tn.rev) {
        for (let k = 0; k < 2; k++) {
          const f = fold(tn.P0[0], tn.P0[1], F[0], F[1], this.W, this.H, tn.soft), o = bend(tn.P0[0], tn.P0[1], f, [0, 0, 0, 0, 0, 0]);
          const s = this._proj(tn, o[0], o[1], o[2]);
          F[0] += tgt[0] - s[0]; F[1] += tgt[1] - s[1];
          reach(tn.P0[0], tn.P0[1], F, this.H);
        }
      }
      tn.F = F;
    }
    this._sched();
  }
  _vel(tn) {
    const h = tn.hist; if (!h || h.length < 2) return [0, 0];
    const a = h[0], b = h[h.length - 1], dt = Math.max(16, b[0] - a[0]) / 1000;
    return [(b[1] - a[1]) / dt, (b[2] - a[2]) / dt];
  }
  _release(cancel) {
    const tn = this.turn; if (!tn) return;
    const v = cancel ? [0, 0] : this._vel(tn);   // sheet coordinates, px/s
    // where would the sheet be in a moment at this speed: past half way, it goes over
    let p0, pv;
    if (tn.hard) { p0 = tn.phi / PI; pv = -v[0] / Math.max(1, this.W * Math.sin(Math.max(0.2, tn.phi))) / PI; }
    else { p0 = (tn.P0[0] - tn.F[0]) / (2 * tn.P0[0]); pv = -v[0] / (2 * tn.P0[0]); }
    // a flick decides by itself (either way); a slow release goes where the sheet would be in a quarter second
    const fwd = (tn.rev ? -pv : pv) * this.W, pred = tn.rev ? 1 - (p0 + pv * 0.25) : p0 + pv * 0.25;
    const over = fwd > 420 ? true : fwd < -420 ? false : pred > 0.5;
    tn.phase = "anim"; tn.done = over;
    const toFlat = tn.rev ? over : !over;
    if (tn.hard) { tn.phiT = toFlat ? 0 : PI; tn.vphi = pv * PI; }
    else { tn.Ft = toFlat ? [tn.P0[0], tn.P0[1]] : [-tn.P0[0], tn.P0[1]]; tn.V = [v[0], v[1]]; }
    tn.omega = 12;
    this._state("flipping");
    this._loop();
  }
  _stopMove() {
    this.press = null;
    const tn = this.turn; if (!tn || tn.custom) return;
    if (tn.phase === "drag") this._release(true);
    else if (tn.phase === "hover") { tn.Ft = [tn.P0[0], tn.P0[1]]; tn.phiT = 0; this._loop(); }
  }

  // ----- turns -----
  _begin(plan, phase) {
    const hard = this._hard(plan.front) || (plan.back != null && this._hard(plan.back)) || !this.gl;
    const tn = { ...plan, phase, hard, soft: 1, P0: null, F: null, Ft: null, V: [0, 0], phi: plan.rev ? PI : 0, vphi: 0, phiT: 0, last: performance.now(), hist: [] };
    this.turn = tn;
    if (!hard) {
      if (!this._glBegin(tn)) { tn.hard = true; }
    }
    if (tn.hard) this._hardBegin(tn); else this._layout();
    if (this.o.sound) this.o.sound("lift", 0);
    return tn;
  }
  _auto(dir, target, y) {
    if (this.turn) {
      if (this.turn.phase === "hover" && !target) { const tn = this.turn; if (tn.dir === dir) { tn.phase = "anim"; this._goPath(tn, 1, y); return; } }
      this.queue = [dir, target]; return;
    }
    const plan = this._plan(dir, target); if (!plan) return;
    const tn = this._begin(plan, "anim"); if (!tn) return;
    this._goPath(tn, 1, y);
  }
  // an automatic turn: the hand takes the sheet by its edge near the bottom (or where tapped) and carries it over
  _goPath(tn, to, y) {
    const W = this.W, H = this.H;
    if (!tn.P0) {
      const yy = y != null ? y : H * 0.82;
      tn.P0 = [W, clamp(yy, H * 0.1, H * 0.9)];
    }
    const sgn = tn.P0[1] > H / 2 ? -1 : 1;
    const start = tn.F ? [tn.F[0], tn.F[1]] : tn.rev ? [-W, tn.P0[1]] : [tn.P0[0], tn.P0[1]];
    const end = tn.rev ? [tn.P0[0], tn.P0[1]] : [-tn.P0[0], tn.P0[1]];
    tn.path = (s) => {
      const k = tn.rev ? 1 - s : s;
      const x = start[0] + (end[0] - start[0]) * s, yv = start[1] + (end[1] - start[1]) * s + sgn * H * 0.1 * Math.sin(PI * k);
      return [x, yv];
    };
    tn.s = 0; tn.vs = 0; tn.done = true; tn.phase = "anim"; tn.auto = true; tn.omega = 8.5;
    if (tn.hard) { tn.phiT = tn.rev ? 0 : PI; tn.vphi = 0; }
    this._state("flipping");
    this._loop();
  }
  _sched() { if (!this.raf) this.raf = requestAnimationFrame((t) => { this.raf = 0; this._tick(t); }); }
  _loop() { this._sched(); }
  _tick(now) {
    const tn = this.turn; if (!tn || this.dead || tn.custom) return;
    const dt = clamp((now - (tn.last || now)) / 1000, 0.001, 1 / 30); tn.last = now;
    let moving = tn.phase === "drag", speed = 0;
    if (tn.phase === "anim" || tn.phase === "hover") {
      const w = tn.omega || 14, z = tn.phase === "hover" ? 0.9 : 1;
      if (tn.hard) {
        const target = tn.phase === "hover" ? (tn.Ft && tn.Ft[0] >= tn.P0[0] - 0.5 ? 0 : tn.phiT) : tn.phiT;
        const a = w * w * (target - tn.phi) - 2 * z * w * tn.vphi;
        tn.vphi += a * dt; tn.phi += tn.vphi * dt; tn.phi = clamp(tn.phi, 0, PI);
        speed = Math.abs(tn.vphi) * this.W;
        moving = Math.abs(target - tn.phi) > 0.002 || Math.abs(tn.vphi) > 0.02;
        if (!moving) tn.phi = target;
      } else if (tn.path) {
        const a = w * w * (1 - tn.s) - 2 * w * tn.vs;
        tn.vs += a * dt; tn.s = Math.min(1, tn.s + tn.vs * dt);
        const prev = tn.F ? tn.F.slice() : null;
        tn.F = reach(tn.P0[0], tn.P0[1], tn.path(tn.s), this.H);
        if (prev) speed = Math.hypot(tn.F[0] - prev[0], tn.F[1] - prev[1]) / dt;
        moving = 1 - tn.s > 0.0008;
      } else {
        const T = tn.Ft;
        for (let k = 0; k < 2; k++) {
          const a = w * w * (T[k] - tn.F[k]) - 2 * z * w * tn.V[k];
          tn.V[k] += a * dt; tn.F[k] += tn.V[k] * dt;
        }
        const before = tn.F.slice();
        reach(tn.P0[0], tn.P0[1], tn.F, this.H);
        if (before[0] !== tn.F[0] || before[1] !== tn.F[1]) { tn.V[0] *= 0.5; tn.V[1] *= 0.5; }
        speed = Math.hypot(tn.V[0], tn.V[1]);
        const d = Math.hypot(T[0] - tn.F[0], T[1] - tn.F[1]);
        moving = d > 0.35 || speed > 12;
      }
    } else if (tn.phase === "drag") {
      const h = tn.hist; if (h.length > 1) { const v = this._vel(tn); speed = Math.hypot(v[0], v[1]); }
    }
    if (this.o.sound && tn.phase !== "hover") this.o.sound("move", speed);
    this._draw(tn);
    if (tn.phase === "drag") return;   // the next move schedules the next frame
    if (moving) { this._sched(); return; }
    if (tn.phase === "hover" && !this._hoverRest(tn)) return;   // corner held up: no frames until the mouse moves
    this._finish(tn, speed);
  }
  _finish(tn, speed) {
    if (tn.phase === "hover") {   // corner back down
      this._end(false); return;
    }
    const done = tn.done;
    if (this.o.sound) { this.o.sound("move", 0); this.o.sound("land", done ? 1 : 0.5); }
    this._end(done);
  }
  _end(done) {
    const tn = this.turn; this.turn = null;
    if (tn && tn.hard) this._hardEnd(tn);
    this._glHide();
    if (done && tn) this.cur = tn.t;
    this._layout();
    this._state("read");
    if (done && tn) this._emit("flip", this.cur);
    const q = this.queue; this.queue = null;
    if (q) setTimeout(() => { if (!this.dead) this._auto(q[0], q[1]); }, 0);
  }

  // ----- drawing -----
  _draw(tn) {
    if (tn.hard) this._hardDraw(tn);
    else this._glDraw(tn);
  }
  _proj(tn, u, v, z) {   // sheet point -> book coords as seen through the overlay camera
    const g = this.gl; if (!g) return [u, v];
    const bx = this.spineX + tn.side * u, X = g.ox + bx, Y = g.oy + v, k = g.dist / (g.dist - z);
    const sx = g.cw / 2 + (X - g.cw / 2) * k, sy = g.ch / 2 + (Y - g.ch / 2) * k;
    return [this._local(tn.side, sx - g.ox), sy - g.oy];
  }
  _warm() {
    // compile the shaders while the reader is idle so the first touch does not wait
    const g = this.gl; if (!g || g.warm) return;
    g.warm = true;
    const go = () => { try { grid(g, 8, 8); g.renderer.setSize(4, 4, false); g.renderer.compile(g.scene, g.camera); } catch (e) { /* later */ } };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 900 }); else setTimeout(go, 400);
  }
  _glBegin(tn) {
    const g = this.gl; if (!g) return false;
    const r = this.block.getBoundingClientRect(), cw = innerWidth, ch = innerHeight;
    g.owner = this; g.cw = cw; g.ch = ch; g.ox = r.left; g.oy = r.top;
    const cam = g.camera; cam.fov = 17; cam.aspect = cw / ch; g.dist = (ch / 2) / Math.tan((cam.fov * PI) / 360);
    cam.near = 1; cam.far = g.dist * 4; cam.position.set(cw / 2, -ch / 2, g.dist); cam.lookAt(cw / 2, -ch / 2, 0); cam.updateProjectionMatrix();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    g.renderer.setPixelRatio(dpr); g.renderer.setSize(cw, ch, false);
    const S = g.shadows, sw = Math.max(8, Math.round(cw / 4)), sh = Math.max(8, Math.round(ch / 4));
    S.rtS.setSize(sw, sh); S.rtT.setSize(sw, sh);
    S.cmat.uniforms.uRes.value.set(cw * dpr, ch * dpr);
    S.plane.scale.set(cw * 3, ch * 3, 1); S.plane.position.set(cw / 2, -ch / 2, -0.5);
    Object.assign(g.canvas.style, { left: -r.left + "px", top: -r.top + "px", width: cw + "px", height: ch + "px", display: "block" });
    if (g.canvas.parentNode !== this.block) this.block.append(g.canvas);
    const nx = innerWidth < 700 ? 44 : 60, ny = Math.round(nx * (this.H / this.W) * 0.8);
    grid(g, nx, ny);
    this._faces(tn);
    g.B.visible = false; g.U.uCutOn.value = 0;
    return true;
  }
  _faces(tn) {
    const g = this.gl, U = g.U, o = this.o;
    const fEl = this.pages[tn.front], bEl = tn.back != null ? this.pages[tn.back] : null;
    // a texture keeps the size it was first given on the GPU: one that changes size is let go and made anew
    const put = (t, img) => { const o0 = t.image; if (o0 && (o0.width !== img.width || o0.height !== img.height)) t.dispose(); t.image = img; t.needsUpdate = true; };
    const set = (t, el, blankU) => {
      const c = el && o.face ? o.face(el) : null;
      if (!c || !c.width) { blankU.value = 1; return; }
      blankU.value = 0; put(t, c);
    };
    set(U.uFront.value, fEl, U.uFrontBlank);
    U.uHasBack.value = bEl ? 1 : 0;
    if (bEl) set(U.uBack.value, bEl, U.uBackBlank);
    const m = (o.mask && (o.mask(fEl) || (bEl && o.mask(bEl)))) || null;
    U.uMaskOn.value = m ? 1 : 0;
    if (m) put(U.uMask.value, m);
    const pc = o.paper ? o.paper() : [239, 229, 207];
    U.uPaper.value.set(pc[0] / 255, pc[1] / 255, pc[2] / 255);
    U.uSide.value = tn.side; U.uW.value = this.W; U.uH.value = this.H;
    g.shadows.smat.uniforms.uH0.value = this.W * 0.5;
  }
  _glDraw(tn) {
    const g = this.gl; if (!g || g.owner !== this) return;
    const W = this.W, H = this.H, gr = g.grid, pos = g.geoA.attributes.position.array, nrm = g.geoA.attributes.normal.array;
    const F = tn.F || tn.P0;
    const f = fold(tn.P0[0], tn.P0[1], F[0], F[1], W, H, tn.soft);
    const o = [0, 0, 0, 0, 0, 0], sx = tn.side, X0 = g.ox + this.spineX, Y0 = g.oy;
    for (let j = 0, k = 0; j <= gr.ny; j++) {
      const v = (j / gr.ny) * H;
      for (let i = 0; i <= gr.nx; i++, k += 3) {
        bend((i / gr.nx) * W, v, f, o);
        pos[k] = X0 + sx * o[0]; pos[k + 1] = -(Y0 + o[1]); pos[k + 2] = o[2];
        nrm[k] = sx * o[3]; nrm[k + 1] = -o[4]; nrm[k + 2] = o[5];
      }
    }
    g.geoA.attributes.position.needsUpdate = true; g.geoA.attributes.normal.needsUpdate = true;
    const U = g.U;
    U.uFoldOn.value = f.flat ? 0 : 1; U.uFold.value.set(f.lx, f.ly, f.nx, f.ny); U.uXe.value = f.xe || 0;
    g.A.visible = true;
    render(g);
  }
  _glHide() {
    const g = this.gl; if (!g || g.owner !== this) return;
    g.canvas.style.display = "none"; g.owner = null;
  }

  // ----- boards (covers), and every sheet when there is no WebGL -----
  _hardBegin(tn) {
    const W = this.W, sheetPos = tn.side > 0 ? "R" : "L";
    const fx = sheetPos === "R" ? (this.land ? W : 0) : 0, bx = sheetPos === "R" ? (this.land ? 0 : -W) : W;
    const extra = [{ i: tn.front, x: fx, cls: sheetPos, z: 8, tf: true }];
    if (tn.back != null) extra.push({ i: tn.back, x: bx, cls: sheetPos === "R" ? "L" : "R", z: 8, tf: true });
    this._layout(extra);
    const fe = this.pages[tn.front], be = tn.back != null ? this.pages[tn.back] : null;
    fe.style.transformOrigin = sheetPos === "R" ? "0 50%" : "100% 50%"; fe.style.backfaceVisibility = "hidden";
    if (be) { be.style.transformOrigin = sheetPos === "R" ? "100% 50%" : "0 50%"; be.style.backfaceVisibility = "hidden"; }
    const mk = (cls) => { const d = document.createElement("i"); d.className = cls; return d; };
    tn.lf = mk("fx-lt"); fe.append(tn.lf);
    if (be) { tn.lb = mk("fx-lt"); be.append(tn.lb); }
    tn.edge = mk("fx-edge"); tn.sh = mk("fx-hs"); tn.sh2 = mk("fx-hs");
    const th = Math.max(2, Math.round(W * 0.008));
    Object.assign(tn.edge.style, { width: th + "px", height: this.H + "px", left: "0px", top: "0px" });
    tn.th = th;
    this.block.append(tn.edge, tn.sh, tn.sh2);
    tn.fe = fe; tn.be = be;
    this._hardDraw(tn);
  }
  _hardDraw(tn) {
    const W = this.W, H = this.H, phi = tn.phase === "hover" && tn.phiT == null ? 0 : tn.phi, deg = (phi * 180) / PI, s = tn.side;
    if (tn.fe) tn.fe.style.transform = `rotateY(${(-s * deg).toFixed(2)}deg)`;
    if (tn.be) tn.be.style.transform = `rotateY(${(s * (180 - deg)).toFixed(2)}deg)`;
    const lit = Math.sin(phi);
    if (tn.lf) tn.lf.style.opacity = (0.5 * lit * (phi < PI / 2 ? 0.55 : 1)).toFixed(3);
    if (tn.lb) tn.lb.style.opacity = (0.5 * lit * (phi > PI / 2 ? 0.55 : 1)).toFixed(3);
    // the board's edge: a strip standing at the outer edge, square to the board
    const ex = this.spineX;
    tn.edge.style.transformOrigin = "0 50%";
    tn.edge.style.transform = `translateX(${ex}px) rotateY(${(-s * deg).toFixed(2)}deg) translateX(${s * W - (s < 0 ? tn.th : 0)}px) rotateY(${s * 90}deg)`;
    tn.edge.style.opacity = (Math.abs(Math.sin(phi)) > 0.08 ? 1 : 0).toString();
    // shadow the board throws on the page under it (its own side while it rises, the other side as it lands)
    const near = phi < PI / 2, wv = W * Math.abs(Math.cos(phi)) * 0.55 + 6, op = 0.55 * Math.sin(phi);
    const put = (el, toRight, w, o) => Object.assign(el.style, {
      left: (toRight ? ex : ex - w) + "px", width: w + "px", height: H + "px", top: "0px", opacity: o.toFixed(3),
      background: `linear-gradient(${toRight ? 90 : 270}deg, rgba(0,0,0,.55), rgba(0,0,0,.18) 45%, transparent)`,
    });
    const sheetRight = s > 0;
    put(tn.sh, near ? sheetRight : !sheetRight, wv, op);
    put(tn.sh2, near ? !sheetRight : sheetRight, Math.max(4, W * 0.06 * Math.sin(phi)), 0.35 * Math.sin(phi));
  }
  _hardEnd(tn) {
    for (const el of [tn.lf, tn.lb, tn.edge, tn.sh, tn.sh2]) if (el) el.remove();
    for (const el of [tn.fe, tn.be]) if (el) { el.style.transform = ""; el.style.backfaceVisibility = ""; el.style.transformOrigin = ""; }
  }

  // ----- a sheet drawn by someone else (tearing) -----
  // Lifts the page at index i into the overlay: the page under it shows in the book. The caller fills positions.
  sheet(i) {
    if (this.dead || this.turn || !this.gl) return null;
    let side, keep, under;
    const T = this.pages.length;
    if (this.land) {
      if (i === this.cur && i > 0) { side = -1; keep = i + 1 < T ? i + 1 : null; under = i - 2 >= 0 ? i - 2 : null; }
      else if (i === this.cur + 1 || (this.cur === 0 && i === 0)) { side = 1; keep = this.cur > 0 ? this.cur : null; under = i + 2 < T ? i + 2 : null; }
      else return null;
    } else { if (i !== this.cur) return null; side = 1; keep = null; under = i + 1 < T ? i + 1 : null; }
    const back = this.land ? (side > 0 ? i + 1 : i - 1) : null;
    const tn = { custom: true, phase: "custom", side, front: i, back: back != null && back >= 0 && back < T ? back : null, under, keep, hard: false };
    this.turn = tn;
    if (!this._glBegin(tn)) { this.turn = null; return null; }
    this._layout();
    this._state("flipping");
    const g = this.gl, W = this.W, H = this.H, gr = g.grid, me = this;
    const X0 = g.ox + this.spineX, Y0 = g.oy;
    const put = (geo, P, N) => {
      const pos = geo.attributes.position.array, nrm = geo.attributes.normal.array;
      for (let k = 0, q = 0; k < gr.n; k++, q += 3) {
        pos[q] = X0 + side * P[q]; pos[q + 1] = -(Y0 + P[q + 1]); pos[q + 2] = P[q + 2];
        nrm[q] = side * N[q]; nrm[q + 1] = -N[q + 1]; nrm[q + 2] = N[q + 2];
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    };
    let cutTex = null;
    return {
      W, H, side, nx: gr.nx, ny: gr.ny, n: gr.n,
      draw(PA, NA, PB, NB, cut) {
        if (me.turn !== tn) return;
        put(g.geoA, PA, NA);
        g.A.visible = true; g.B.visible = !!PB;
        if (PB) put(g.geoB, PB, NB);
        if (cut) {
          if (!cutTex || cutTex.image.width !== cut.w || cutTex.image.height !== cut.h) {
            cutTex = new g.THREE.DataTexture(cut.data, cut.w, cut.h, g.THREE.RGBAFormat);
            cutTex.flipY = false; cutTex.minFilter = cutTex.magFilter = g.THREE.LinearFilter; cutTex.generateMipmaps = false;   // smooth: the side flips half way between texels
          }
          cutTex.image.data = cut.data; cutTex.needsUpdate = true;
          g.U.uCut.value = cutTex; g.U.uCutOn.value = 1;
        } else g.U.uCutOn.value = 0;
        g.U.uFoldOn.value = 0;
        render(g);
      },
      // book coords of a sheet point lifted to height z (to place things that leave the overlay)
      toBook(u, v) { return [me.spineX + side * u, v]; },
      proj(u, v, z) { const s = me._proj(tn, u, v, z); return [me.spineX + side * s[0], s[1]]; },
      end() {
        if (me.turn !== tn) return;
        g.U.uCutOn.value = 0; g.B.visible = false;
        me.turn = null; me._glHide(); me._layout(); me._state("read");
      },
    };
  }
}
