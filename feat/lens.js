// A brass magnifying glass. Drag it from the tray over the open book: the glass shows that spot about 2.5 times
// bigger and sharp (the first time it goes over a page, that page is drawn again at high resolution, on its
// paper, with any pencil marks and sticky notes), bent a little at the rim like real glass, with a glint.
// Left on the book it stays there and follows the page turns; let go of it off the book and it goes back to
// the tray. WebGL draws the glass; without WebGL a plain 2D copy is used.
export default function init(api) {
  const { clamp } = api;
  const reader = api.rooms.reader, box = api.rooms.box;
  const MAG = 2.5, BARREL = 0.3;
  let OUT = false, DR = null, TAP = null, C = { x: 0, y: 0 }, D = 160, DPR = 1, TOK = 0, homing = null;

  // ---------- the glass in the tray ----------
  const spot = document.createElement("div");
  spot.className = "lens-spot";
  spot.setAttribute("aria-label", "Lupa");
  spot.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">
<defs>
<linearGradient id="lens-b1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4dd9c"/><stop offset=".45" stop-color="#b48c3e"/><stop offset=".7" stop-color="#6f5424"/><stop offset="1" stop-color="#d9b86a"/></linearGradient>
<radialGradient id="lens-g1" cx=".62" cy=".34" r=".8"><stop offset="0" stop-color="#eef4f0" stop-opacity=".55"/><stop offset=".55" stop-color="#9fb4b4" stop-opacity=".2"/><stop offset="1" stop-color="#2f3b3b" stop-opacity=".35"/></radialGradient>
<linearGradient id="lens-w1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a4524"/><stop offset="1" stop-color="#2e180b"/></linearGradient>
</defs>
<g class="groove"><circle cx="19" cy="19" r="13.4"/><path d="M28 28 L42.5 42.5" stroke-width="6" stroke-linecap="round"/></g>
<g class="g">
<path d="M30 30 L42.5 42.5" stroke="url(#lens-w1)" stroke-width="5.4" stroke-linecap="round"/>
<path d="M27.4 27.4 L31.2 31.2" stroke="url(#lens-b1)" stroke-width="6"/>
<circle cx="19" cy="19" r="11.2" fill="url(#lens-g1)"/>
<circle cx="19" cy="19" r="11.8" fill="none" stroke="url(#lens-b1)" stroke-width="3"/>
<path d="M21.5 10.6 Q26 11.6 27.6 15.6" stroke="rgba(255,255,255,.75)" stroke-width="1.3" fill="none" stroke-linecap="round"/>
</g></svg>`;
  api.tray.add(spot, 3);

  // ---------- the glass in the hand: shadow, glass (canvas), brass rim and handle ----------
  const obj = document.createElement("div");
  obj.className = "lens-obj";
  const handle = (fill) => `<g transform="rotate(45 50 50)">` +
    `<rect x="103" y="43" width="12" height="14" rx="2" fill="${fill || "url(#lens-bv)"}"/>` +
    `<rect x="115" y="45" width="4" height="10" fill="${fill || "url(#lens-bv)"}"/>` +
    `<rect x="118" y="43.5" width="51" height="13" rx="6.5" fill="${fill || "url(#lens-wv)"}"/>` +
    (fill ? "" : `<path d="M124 46.6 H162" stroke="rgba(255,232,196,.22)" stroke-width="1.6" stroke-linecap="round"/>`) +
    `<rect x="167" y="45.5" width="5" height="9" rx="2" fill="${fill || "url(#lens-bv)"}"/></g>`;
  obj.innerHTML = `<svg class="lens-sh" viewBox="-8 -8 190 190" aria-hidden="true">
<circle cx="50" cy="50" r="50" fill="rgba(0,0,0,.16)" stroke="rgba(0,0,0,.55)" stroke-width="8"/>${handle("rgba(0,0,0,.55)")}</svg>
<canvas class="lens-cv"></canvas>
<svg class="lens-rim" viewBox="-8 -8 190 190" aria-hidden="true">
<defs>
<linearGradient id="lens-b2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e3a4"/><stop offset=".35" stop-color="#c89c48"/><stop offset=".6" stop-color="#7a5c26"/><stop offset=".85" stop-color="#e2c27a"/><stop offset="1" stop-color="#8d6b2c"/></linearGradient>
<linearGradient id="lens-bv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d998"/><stop offset=".5" stop-color="#b48a3c"/><stop offset="1" stop-color="#6e5222"/></linearGradient>
<linearGradient id="lens-wv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#83502c"/><stop offset=".55" stop-color="#4d2a14"/><stop offset="1" stop-color="#2a160a"/></linearGradient>
</defs>
<g class="grab">${handle("")}</g>
<circle class="grab" cx="50" cy="50" r="50" fill="none" stroke="url(#lens-b2)" stroke-width="8"/>
<circle cx="50" cy="50" r="46.2" fill="none" stroke="rgba(40,28,10,.55)" stroke-width=".9"/>
<circle cx="50" cy="50" r="53.8" fill="none" stroke="rgba(40,28,10,.5)" stroke-width=".7"/>
<path d="M58.7 .8 A50 50 0 0 1 97 32.9" fill="none" stroke="rgba(255,246,214,.75)" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;
  let cv = obj.querySelector(".lens-cv");

  // ---------- WebGL ----------
  let gl = null, g2 = null, U = {}, BLANK = null, MAXT = 2048;
  const VS = "attribute vec2 a; varying vec2 v; void main() { v = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }";
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform sampler2D uT0, uT1;
uniform vec4 uR0, uR1;
uniform vec2 uHas, uSd, uC;
uniform float uRad, uMag, uK, uPx;
uniform vec3 uBg;
vec3 shade(vec3 col, float u, float side) {
  float e = side > 0. ? u : 1. - u;
  float a = e < .07 ? mix(.3, .07, e / .07) : e < .15 ? mix(.07, 0., (e - .07) / .08) : e > .88 ? mix(0., .08, (e - .88) / .12) : 0.;
  return mix(col, vec3(.235, .157, .078), a);
}
vec3 look(vec2 p) {
  vec2 u = (p - uR0.xy) / uR0.zw;
  if (uHas.x > .5 && u.x >= 0. && u.y >= 0. && u.x <= 1. && u.y <= 1.) return shade(texture2D(uT0, u).rgb, u.x, uSd.x);
  u = (p - uR1.xy) / uR1.zw;
  if (uHas.y > .5 && u.x >= 0. && u.y >= 0. && u.x <= 1. && u.y <= 1.) return shade(texture2D(uT1, u).rgb, u.x, uSd.y);
  return uBg;
}
void main() {
  vec2 d = v * 2. - 1.;
  float r = length(d);
  vec2 o = d * uRad / uMag * (1. + uK * r * r);
  vec3 col = vec3(look(uC + o * 1.008).r, look(uC + o).g, look(uC + o * .992).b);
  col *= 1. - .3 * smoothstep(.78, 1., r);
  vec2 g = d - vec2(.36, -.42);
  float gt = dot(g, vec2(.7071, .7071)), gr = dot(g, vec2(.7071, -.7071));
  col += vec3(1., .97, .9) * exp(-(gt * gt * 7. + gr * gr * 34.)) * .36;
  float arc = smoothstep(.8, .91, r) * (1. - smoothstep(.91, .99, r)) * smoothstep(.15, .9, (d.y - d.x) * -.7071);
  col += vec3(1., .92, .75) * arc * .16;
  float al = 1. - smoothstep(1. - uPx * 1.5, 1., r);
  gl_FragColor = vec4(col * al, al);
}`;
  function setupGL() {
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    U = {};
    for (const n of ["uT0", "uT1", "uR0", "uR1", "uHas", "uSd", "uC", "uRad", "uMag", "uK", "uPx", "uBg"]) U[n] = gl.getUniformLocation(p, n);
    gl.uniform1i(U.uT0, 0); gl.uniform1i(U.uT1, 1);
    MAXT = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048);
    BLANK = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, BLANK);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([80, 52, 30, 255]));
  }
  function freshCanvas() {
    const n = document.createElement("canvas");
    n.className = "lens-cv"; n.width = cv.width; n.height = cv.height;
    cv.replaceWith(n); cv = n;
  }
  function context() {
    if (gl || g2) return;
    try { gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }) || null; } catch (e) { gl = null; }
    if (gl) {
      try {
        setupGL();
        cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost(); });
        return;
      } catch (e) { console.warn("lens gl", e); gl = null; freshCanvas(); }
    }
    g2 = cv.getContext("2d");
  }
  function lost() {
    gl = null; BLANK = null;
    TEX.clear(); QUEUE = []; TOK++;
    freshCanvas(); g2 = cv.getContext("2d");
    draw();
  }

  // ---------- page pictures ----------
  const TEX = new Map();    // "code:page" -> {tex | src, own, hi, mr}
  const MREV = new Map();   // "code:page" -> pencil / note edits, so the picture is redrawn
  let QUEUE = [], JOB = null;
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  function visible() {
    if (!api.pf || !api.READING || !api.G) return [];
    const cur = api.curIdx(), out = [];
    for (const i of api.G.land ? [cur, cur + 1] : [cur]) {
      const el = api.PAGES[i];
      if (el && el.dataset.pdf && !el.classList.contains("torn")) out.push(i);
    }
    return out;
  }
  function pageRect(idx) {
    const G = api.G, rb = box.getBoundingClientRect(), cur = api.curIdx();
    return { left: G.land && idx !== cur ? rb.left + G.pw : rb.left, top: rb.top, w: G.pw, h: G.ph };
  }
  const keyOf = (idx) => api.READING.c + ":" + api.PAGES[idx].dataset.pdf;
  function put(e, c, own) {
    if (gl) {
      if (!e.tex) e.tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (own) c.width = 0;
    } else {
      if (e.src && e.own && e.src !== c) e.src.width = 0;
      e.src = c; e.own = own;
    }
  }
  function entry(idx) {
    const el = api.PAGES[idx], key = keyOf(idx), mr = MREV.get(key) || 0;
    let e = TEX.get(key);
    if (!e) {   // meanwhile, the page as it is drawn in the book
      const pc = el.querySelector("canvas");
      if (pc && pc.width > 0) { e = { hi: false, mr: -1 }; try { put(e, pc, false); TEX.set(key, e); } catch (err) { e = null; } }
    }
    if ((!e || !e.hi || e.mr !== mr) && !QUEUE.some((q) => q.key === key) && !(JOB && JOB.key === key)) {
      QUEUE.push({ key, n: Number(el.dataset.pdf), mr });
      pumpJobs();
    }
    return e;
  }
  async function pumpJobs() {
    if (JOB) return;
    while (QUEUE.length) {
      const q = QUEUE.shift(), tok = TOK;
      if (!api.doc || !api.READING) { QUEUE = []; break; }
      JOB = q;
      try { await hiRes(q, tok); } catch (e) { console.warn("lens", e); }
      JOB = null;
      if (tok !== TOK) break;
      draw();
    }
  }
  async function hiRes(q, tok) {
    const x = api.READING, doc = api.doc;
    const page = await doc.getPage(q.n);
    if (tok !== TOK) return;
    const v1 = page.getViewport({ scale: 1 });
    const lim = gl ? Math.min(MAXT, 3000) : 2400;
    let tw = Math.round(api.G.pw * MAG * DPR);
    tw = Math.max(200, Math.min(tw, lim, Math.floor((lim * v1.width) / v1.height)));
    const vp = page.getViewport({ scale: tw / v1.width });
    const off = mk(Math.ceil(vp.width), Math.ceil(vp.height));
    await page.render({ canvas: off, viewport: vp }).promise;
    if (tok !== TOK) { off.width = 0; return; }
    const fin = mk(off.width, off.height);
    api.paperize(fin, off, x, q.n);
    off.width = 0;
    const g = fin.getContext("2d");
    try { if (api.penDraw) api.penDraw(g, x.c, q.n, fin.width, fin.height); } catch (e) { console.warn(e); }
    try { if (api.notesDraw) api.notesDraw(g, x.c, q.n, fin.width, fin.height); } catch (e) { console.warn(e); }
    if (tok !== TOK) { fin.width = 0; return; }
    let e = TEX.get(q.key);
    if (!e) { e = {}; TEX.set(q.key, e); }
    put(e, fin, true);
    e.hi = true; e.mr = q.mr;
    trim();
  }
  function forget(k) {
    const e = TEX.get(k); if (!e) return;
    if (gl && e.tex) gl.deleteTexture(e.tex);
    if (e.src && e.own) e.src.width = 0;
    TEX.delete(k);
  }
  function trim() {
    const keep = new Set(api.READING ? visible().map(keyOf) : []);
    for (const k of [...TEX.keys()]) if (TEX.size > 4 && !keep.has(k)) forget(k);
  }
  function freeAll() { for (const k of [...TEX.keys()]) forget(k); QUEUE = []; TOK++; }

  // ---------- drawing the glass (only when something changed: no loop) ----------
  let rq = 0;
  const draw = () => { if (!rq && OUT) rq = requestAnimationFrame(paint); };
  function paint() {
    rq = 0;
    if (!OUT) return;
    try {
      context();
      const W = cv.width, R = D / 2, cur = api.curIdx(), pages = [];
      for (const idx of visible()) {
        const e = entry(idx);
        if (e) pages.push({ e, r: pageRect(idx), side: api.G.land && idx === cur ? -1 : 1 });
      }
      if (gl) {
        gl.viewport(0, 0, W, W);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        for (let k = 0; k < 2; k++) {
          const p = pages[k];
          gl.activeTexture(k ? gl.TEXTURE1 : gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, p && p.e.tex ? p.e.tex : BLANK);
          gl.uniform4f(k ? U.uR1 : U.uR0, p ? p.r.left : 0, p ? p.r.top : 0, p ? p.r.w : 1, p ? p.r.h : 1);
        }
        gl.uniform2f(U.uHas, pages[0] && pages[0].e.tex ? 1 : 0, pages[1] && pages[1].e.tex ? 1 : 0);
        gl.uniform2f(U.uSd, pages[0] ? pages[0].side : 1, pages[1] ? pages[1].side : 1);
        gl.uniform2f(U.uC, C.x, C.y);
        gl.uniform1f(U.uRad, R); gl.uniform1f(U.uMag, MAG); gl.uniform1f(U.uK, BARREL); gl.uniform1f(U.uPx, 1 / (R * DPR));
        gl.uniform3f(U.uBg, 0.31, 0.2, 0.12);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return;
      }
      const g = g2; if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, W);
      g.save();
      g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); g.clip();
      g.fillStyle = "#4f3320"; g.fillRect(0, 0, W, W);
      const k = MAG * DPR;
      for (const p of pages) {
        if (p.e.src && p.e.src.width) g.drawImage(p.e.src, (p.r.left - C.x) * k + W / 2, (p.r.top - C.y) * k + W / 2, p.r.w * k, p.r.h * k);
      }
      const v = g.createRadialGradient(W / 2, W / 2, W * 0.39, W / 2, W / 2, W / 2);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.3)");
      g.fillStyle = v; g.fillRect(0, 0, W, W);
      const gl2 = g.createRadialGradient(W * 0.68, W * 0.29, 0, W * 0.68, W * 0.29, W * 0.2);
      gl2.addColorStop(0, "rgba(255,248,230,.38)"); gl2.addColorStop(1, "rgba(255,248,230,0)");
      g.fillStyle = gl2; g.fillRect(0, 0, W, W);
      g.restore();
    } catch (e) { console.error(e); }
  }

  // ---------- picking it up, moving it, putting it back ----------
  function size() {
    const G = api.G;
    D = Math.round(clamp((G ? G.pw : 400) * 0.42, 120, 230));
    DPR = Math.min(2, window.devicePixelRatio || 1);
    obj.style.setProperty("--D", D + "px");
    const px = Math.round(D * DPR);
    if (cv.width !== px) { cv.width = px; cv.height = px; }
  }
  const placeObj = () => { obj.style.transform = `translate3d(${(C.x - D / 2).toFixed(1)}px, ${(C.y - D / 2).toFixed(1)}px, 0)`; };
  function onBook() {
    if (!api.READING || !api.pf || !api.G) return false;
    const G = api.G, rb = box.getBoundingClientRect(), cur = api.curIdx(), total = api.PAGES.length;
    let L = rb.left, R = rb.left + G.bw;
    if (G.land && cur <= 0) L = rb.left + G.pw; else if (G.land && cur >= total - 1) R = rb.left + G.pw;
    return C.x >= L && C.x <= R && C.y >= rb.top && C.y <= rb.top + G.ph;
  }
  function grab(e, ox, oy) {
    DR = { pid: e.pointerId, ox, oy };
    api.hold("lens"); api.ac();
    api.tone(2600, 2450, 0.07, 0.02, "sine");
    obj.classList.add("up");
    C = { x: e.clientX + ox, y: e.clientY + oy };
    placeObj(); draw();
  }
  spot.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    if (OUT) { TAP = { pid: e.pointerId }; return; }
    if (!api.READING || !api.pf || DR) return;
    try {
      api.emit("tool", { name: "lens" });
      if (homing) { homing.cancel(); homing = null; }
      OUT = true;
      size();
      reader.append(obj);
      spot.classList.add("out");
      const off = D * 0.67;   // held by the handle
      grab(e, -off, -off);
      obj.animate([{ scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 170, easing: "ease-out" });
      try { spot.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    } catch (err) { console.error(err); home(true); }
  });
  obj.addEventListener("pointerdown", (e) => {
    if (!OUT || DR || e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    grab(e, C.x - e.clientX, C.y - e.clientY);
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  });
  addEventListener("pointermove", (e) => {
    if (!DR || e.pointerId !== DR.pid) return;
    C = { x: e.clientX + DR.ox, y: e.clientY + DR.oy };
    placeObj(); draw();
  });
  const up = (e) => {
    if (TAP && e.pointerId === TAP.pid) { TAP = null; if (e.type === "pointerup") home(); return; }
    if (!DR || e.pointerId !== DR.pid) return;
    DR = null;
    obj.classList.remove("up");
    api.release("lens");
    if (onBook()) api.burst({ dur: 0.05, type: "lowpass", f: 650, vol: 0.07 });
    else home();
  };
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);

  function home(instant) {
    if (!OUT) return;
    OUT = false; DR = null; TAP = null;
    api.release("lens");
    obj.classList.remove("up");
    cancelAnimationFrame(rq); rq = 0;
    const t = spot.getBoundingClientRect();
    if (instant || !t.width || !obj.isConnected) { obj.remove(); spot.classList.remove("out"); return; }
    homing = obj.animate([{ translate: "0 0", scale: 1, opacity: 1 }, { translate: `${t.left + t.width / 2 - C.x}px ${t.top + t.height / 2 - C.y}px`, scale: 0.2, opacity: 0.3 }],
      { duration: 280, easing: "cubic-bezier(.4,0,.6,1)" });
    homing.onfinish = () => { homing = null; if (!OUT) obj.remove(); spot.classList.remove("out"); };
  }

  // ---------- events ----------
  api.on("flip", () => { if (OUT) draw(); });
  api.on("drawn", () => { if (OUT) draw(); });
  api.on("built", () => { if (OUT) { size(); placeObj(); draw(); } });
  api.on("marks", ({ c, n }) => { const k = c + ":" + n; MREV.set(k, (MREV.get(k) || 0) + 1); if (OUT) draw(); });
  api.on("tear", () => { if (OUT) draw(); });
  api.on("close", () => { home(true); freeAll(); });
  api.on("tool", ({ name }) => { if (name === "pen") home(); });
  let rzT = 0;
  addEventListener("resize", () => { clearTimeout(rzT); rzT = setTimeout(() => { if (OUT) { size(); placeObj(); draw(); } }, 300); });
}
