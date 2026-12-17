// books: real spines (period fonts, gilt, one binding per author) with reading marks (ribbon, worn strip,
// finished fleuron); the old PC on top of the bookcase that shows the plain reading list; reading stats as
// objects (a candle that burns with today's minutes, finished books stacked on the floor, a wall calendar).
const K = "books.min";            // { "YYYY-MM-DD": minutes }
const FONTS = [
  ["IM Fell English", "im-fell-english-latin-400-normal", "400", "normal"],
  ["IM Fell English", "im-fell-english-latin-400-italic", "400", "italic"],
  ["Cormorant Garamond", "cormorant-garamond-latin-700-normal", "700", "normal"],
  ["Cormorant Garamond", "cormorant-garamond-latin-500-italic", "500", "italic"],
  ["Libre Caslon Text", "libre-caslon-text-latin-700-normal", "700", "normal"],
  ["Libre Caslon Text", "libre-caslon-text-latin-400-normal", "400", "normal"],
];
const CLOTHS = ["#5e1f1c", "#1f3a2b", "#1d2840", "#7a5a22", "#3b2418", "#4a1f33", "#2c3a3a", "#6b3a1e"];
const STYLES = [
  { font: '400 F "IM Fell English"', bands: "double", label: null },
  { font: '700 F "Cormorant Garamond"', bands: "raised", label: "#1a1210", caps: true },
  { font: '700 F "Libre Caslon Text"', bands: "single", label: "#e6d9b8", ink: "#2a2018" },
  { font: 'italic 500 F "Cormorant Garamond"', bands: "half", label: null },
  { font: 'italic 400 F "IM Fell English"', bands: "raised", label: null },
];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function init(api) {
  const mins = (() => { try { const o = JSON.parse(localStorage.getItem(K) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } })();
  const saveMins = () => { try { localStorage.setItem(K, JSON.stringify(mins)); } catch (e) {} };

  // ---- reading minutes: counted only while a book is open and the page is visible ----
  let tick = null, last = 0, stats = () => {};
  const count = () => {
    const now = Date.now();
    if (api.READING && !document.hidden && last) { const k = day(); mins[k] = Math.round(((mins[k] || 0) + Math.min(now - last, 60000) / 60000) * 100) / 100; saveMins(); }
    last = now;
  };
  api.on("open", () => { last = Date.now(); clearInterval(tick); tick = setInterval(count, 15000); });
  api.on("close", () => { count(); clearInterval(tick); tick = null; last = 0; stats(); });
  document.addEventListener("visibilitychange", () => { if (tick) { if (document.hidden) count(); else last = Date.now(); } });

  // ---- the plain list (old page) shown by the computer ----
  const list = document.createElement("div");
  list.id = "bk-list"; list.hidden = true;
  document.body.append(list);
  let listClose = null, listWasOpen = false;
  const ordered = () => {
    const cat = api.CAT; if (!cat) return [];
    const order = [...new Set((cat.stages || []).flatMap((s) => s.codes))].map((c) => api.BY[c]).filter(Boolean);
    return [...order, ...cat.items.filter((x) => !order.includes(x))];
  };
  const row = (x, i) => {
    const n = (x.p && x.p[0]) || 0, p = api.POS[x.c] || 0, rd = api.READ.has(x.c);
    return `<div class="qit${rd ? " read" : ""}" data-c="${api.esc(x.c)}"><span class="qmk"></span><span class="qcd">${i + 1}</span>
      <div><a class="qti" href="#">${api.esc(x.o)}</a><div class="qau">${api.esc(x.a || "")} <em>· ${api.esc(x.y || "")}</em></div>
      ${x.l ? `<div class="qrd">${api.esc(x.l)}</div>` : ""}</div><span class="qpg">${!rd && p > 0 && n ? `p. ${p}/${n}` : ""}</span></div>`;
  };
  function showList() {
    list.innerHTML = `<div class="qwrap"><header><h1>Lecturas <small>${ordered().length} libros</small></h1></header>${ordered().map(row).join("")}</div>`;
    list.hidden = false; list.scrollTop = 0;
    if (!listClose) listClose = api.openView(() => { listClose = null; list.hidden = true; listWasOpen = false; });
  }
  list.addEventListener("click", (e) => {
    const a = e.target.closest(".qti"); if (!a) return;
    e.preventDefault();
    const x = api.BY[a.closest(".qit").dataset.c]; if (!x) return;
    list.hidden = true; listWasOpen = true;
    api.openBook(x);
  });
  api.on("closed", () => { if (listWasOpen && listClose) { listWasOpen = false; showList(); } });

  api.ready3d((t) => {
    const { THREE } = t;
    t.renderer.localClippingEnabled = true;

    // ---- fonts, then spines ----
    const fontsReady = Promise.all(FONTS.map(([fam, file, w, s]) => {
      const f = new FontFace(fam, `url(assets/fonts/${file}.woff2)`, { weight: w, style: s });
      return f.load().then((ff) => document.fonts.add(ff)).catch(() => {});
    }));

    const styleOf = (x) => { const h = api.hash(x.a || x.c) >>> 0; return { s: STYLES[h % STYLES.length], cloth: CLOTHS[(h >>> 5) % CLOTHS.length] }; };
    const COVERS = new Map(), clothTex = t.texture("assets/tex/cloth.jpg", { srgb: true });
    const cloth = new Image(); cloth.src = "assets/tex/cloth.jpg";
    const coverMat = (col) => {
      if (!COVERS.has(col)) {
        COVERS.set(col, new THREE.MeshStandardMaterial({ color: col, roughness: 0.8, map: clothTex }));
      }
      return COVERS.get(col);
    };
    const gilt = (g, x0, x1) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, "#8a6a2a"); gr.addColorStop(0.35, "#f3dc94"); gr.addColorStop(0.6, "#c9a14e"); gr.addColorStop(1, "#7d5e24"); return gr; };

    function drawSpine(m) {
      const c = m.userData.book, x = api.BY[c]; if (!x) return;
      const tex = m.material[4].map, cv = tex.image, g = cv.getContext("2d"), W = cv.width, H = cv.height;
      const { s, cloth: bg } = styleOf(x);
      g.clearRect(0, 0, W, H); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      if (cloth.naturalWidth) { g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.55; g.drawImage(cloth, 0, 0, 256, 256, 0, 0, W * 3, H); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
      if (s.bands === "half") { g.fillStyle = "rgba(20,10,6,.55)"; g.fillRect(0, 0, W, H * 0.16); g.fillRect(0, H * 0.84, W, H * 0.16); }
      // rounded spine shading
      const sh = g.createLinearGradient(0, 0, W, 0);
      sh.addColorStop(0, "rgba(0,0,0,.5)"); sh.addColorStop(0.3, "rgba(255,240,210,.13)"); sh.addColorStop(0.6, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.55)");
      g.fillStyle = sh; g.fillRect(0, 0, W, H);
      // bands
      const gold = gilt(g, 0, W);
      const line = (y, w = 1.6) => { g.fillStyle = gold; g.fillRect(0, y, W, w); };
      if (s.bands === "double") for (const y of [22, 28, H - 30, H - 24]) line(y);
      if (s.bands === "single") { line(26, 2.2); line(H - 28, 2.2); }
      if (s.bands === "half") { line(H * 0.16, 2); line(H * 0.84 - 2, 2); }
      if (s.bands === "raised") for (const y of [H * 0.12, H * 0.27, H * 0.73, H * 0.88]) {
        const r = g.createLinearGradient(0, y - 5, 0, y + 5); r.addColorStop(0, "rgba(0,0,0,.45)"); r.addColorStop(0.45, "rgba(255,230,190,.28)"); r.addColorStop(1, "rgba(0,0,0,.5)");
        g.fillStyle = r; g.fillRect(0, y - 5, W, 10); line(y - 6, 1); line(y + 5, 1);
      }
      // title
      const fs = Math.max(9, Math.min(W * 0.56, 32));
      let title = api.short(x.o); if (s.caps) title = title.toUpperCase();
      g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2);
      g.font = s.font.replace("F", fs + "px") + ", Georgia, serif";
      const maxL = H * (s.bands === "raised" ? 0.4 : 0.62);
      while (g.measureText(title).width > maxL && title.length > 4) title = title.slice(0, -2).trimEnd() + "…";
      const tw = g.measureText(title).width;
      if (s.label) {
        g.fillStyle = s.label; g.fillRect(-tw / 2 - 9, -fs * 0.66, tw + 18, fs * 1.32);
        g.strokeStyle = s.ink ? "rgba(60,40,20,.5)" : gilt(g, -tw / 2, tw / 2); g.lineWidth = 1; g.strokeRect(-tw / 2 - 6, -fs * 0.56, tw + 12, fs * 1.12);
      }
      g.textAlign = "center"; g.textBaseline = "middle";
      if (s.ink) { g.fillStyle = s.ink; }
      else { g.fillStyle = "rgba(0,0,0,.55)"; g.fillText(title, 0.8, fs * 0.05 + 1); g.fillStyle = gilt(g, -tw / 2, tw / 2); }
      g.fillText(title, 0, fs * 0.05);
      g.restore();
      // author surname at the head, code at the foot
      if (W >= 24) {
        const sur = String(x.a || "").split(/[,;]/)[0].trim().split(/\s+/).pop() || "";
        g.save(); g.translate(W / 2, s.bands === "raised" ? H * 0.195 : 56); g.rotate(-Math.PI / 2);
        g.font = `italic 400 ${Math.min(15, W * 0.4)}px "IM Fell English", Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = gilt(g, -30, 30); g.fillText(sur.slice(0, 14), 0, 0); g.restore();
        g.font = `700 ${Math.min(13, W * 0.32)}px "Libre Caslon Text", serif`; g.textAlign = "center"; g.fillStyle = gilt(g, 0, W);
        g.fillText(x.c, W / 2, H - (s.bands === "raised" ? H * 0.06 : 42));
      }
      // reading marks
      const n = (x.p && x.p[0]) || 0, pos = api.POS[c] || 0, done = api.READ.has(c);
      const prog = done ? 1 : n ? Math.min(1, pos / n) : 0;
      if (prog > 0) {   // worn strip: rubbed cloth along the fore edge, growing up from the foot with progress
        const wh = H * prog, wx = W * 0.78;
        const wg = g.createLinearGradient(wx, 0, W, 0); wg.addColorStop(0, "rgba(230,210,170,0)"); wg.addColorStop(0.5, "rgba(230,210,170,.38)"); wg.addColorStop(1, "rgba(230,210,170,.12)");
        g.fillStyle = wg; g.fillRect(wx, H - wh, W - wx, wh);
        g.fillStyle = "rgba(240,225,190,.35)";
        for (let i = 0; i < wh; i += 3) g.fillRect(wx + ((api.hash(c + i) >>> 3) % Math.max(2, W - wx)), H - i, 1, 2);
      }
      if (done) {     // finished: a gilt fleuron stamped at the foot, the spine faded a little
        g.fillStyle = "rgba(255,245,220,.07)"; g.fillRect(0, 0, W, H);
        g.save(); g.translate(W / 2, H - (s.bands === "raised" ? H * 0.17 : 78)); g.font = `${Math.min(20, W * 0.6)}px "IM Fell English", Georgia, serif`;
        g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = gilt(g, -8, 8); g.fillText("❦", 0, 0); g.restore();
      }
      tex.needsUpdate = true;
      const cm = coverMat(bg); m.material[0] = m.material[1] = cm;
      ribbon(m, prog > 0 && !done);
    }

    const ribbonMat = new THREE.MeshStandardMaterial({ color: "#8e1d22", roughness: 0.55, side: THREE.DoubleSide });
    function ribbon(m, on) {
      let r = m.getObjectByName("bk-ribbon");
      if (!on) { if (r) m.remove(r); return; }
      if (r) return;
      const { t: th, h, d } = m.userData, w = Math.min(0.007, th * 0.5);
      r = new THREE.Group(); r.name = "bk-ribbon";
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0008, d * 0.55), ribbonMat); top.position.set(th * 0.18, h + 0.0005, -d * 0.27);
      const hang = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.0008), ribbonMat); hang.position.set(th * 0.18, h - 0.027, 0.0006);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, 0.008, 3), ribbonMat); tail.rotation.z = Math.PI; tail.position.set(th * 0.18, h - 0.058, 0.0006);
      for (const o of [top, hang, tail]) { o.castShadow = true; r.add(o); }
      m.add(r);
    }

    const redrawAll = () => { for (const m of t.BOOKS.values()) { try { drawSpine(m); } catch (e) { console.warn("books spine", e); } } t.invalidate(true); };
    const redrawOne = (c) => { const m = t.spineMesh(c); if (m) { drawSpine(m); t.invalidate(); } };
    fontsReady.then(() => { cloth.decode ? cloth.decode().catch(() => {}).then(redrawAll) : redrawAll(); });
    api.on("books3d", () => { fontsReady.then(() => { redrawAll(); placeAll(); }); });
    api.on("closed", ({ x }) => { if (x) setTimeout(() => redrawOne(x.c), 900); });
    api.on("flip", ({ x }) => { if (x && api.POS[x.c] === 2) redrawOne(x.c); });

    // ---- the computer on top of the bookcase ----
    const screenCv = document.createElement("canvas"); screenCv.width = 512; screenCv.height = 384;
    const screenTex = new THREE.CanvasTexture(screenCv); screenTex.colorSpace = THREE.SRGBColorSpace;
    function drawScreen() {
      const g = screenCv.getContext("2d"); g.fillStyle = "#f4f4f0"; g.fillRect(0, 0, 512, 384);
      g.fillStyle = "#c8c8c8"; g.fillRect(0, 0, 512, 22); g.fillStyle = "#1a1a1a"; g.font = "bold 14px Arial, sans-serif"; g.fillText("Lecturas", 10, 16);
      g.font = "bold 22px Arial, sans-serif"; g.fillText("Lecturas", 24, 58); g.fillRect(24, 68, 464, 2);
      ordered().slice(0, 10).forEach((x, i) => {
        const y = 96 + i * 28;
        g.strokeStyle = "#888"; g.strokeRect(24, y - 12, 12, 12); if (api.READ.has(x.c)) { g.fillStyle = "#1a1a1a"; g.fillRect(24, y - 12, 12, 12); }
        g.fillStyle = "#777"; g.font = "13px Arial, sans-serif"; g.fillText(String(i + 1), 46, y);
        g.fillStyle = api.READ.has(x.c) ? "#777" : "#1d3f73"; g.font = "bold 14px Arial, sans-serif"; g.fillText(api.short(x.o).slice(0, 44), 72, y);
        g.fillStyle = "#e2e2e2"; g.fillRect(24, y + 8, 464, 1);
      });
      screenTex.needsUpdate = true;
    }
    let pc = null;
    // the screen's UVs in the GLB collapse to one point after quantization: lay a planar UV over its face
    function planarUV(geo) {
      geo.computeBoundingBox();
      const b = geo.boundingBox, p = geo.attributes.position, sz = b.getSize(new THREE.Vector3());
      const ax = ["x", "y", "z"].sort((a, c) => sz[c] - sz[a]);
      const ua = ax.includes("x") && ax.indexOf("x") < 2 ? "x" : "z", va = ax[0] === ua ? ax[1] : ax[0];
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i);
        uv[i * 2] = (v[ua] - b.min[ua]) / (sz[ua] || 1); uv[i * 2 + 1] = (v[va] - b.min[va]) / (sz[va] || 1);
      }
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    }
    t.loadGLTF("assets/3d/computer.glb").then((o) => {
      pc = o; t.scene.add(o);
      const scr = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
      o.traverse((n) => { if (/^Screen/.test(n.name)) n.traverse((m) => { if (m.isMesh) { m.material = scr; planarUV(m.geometry); } }); });
      t.addPickable(o, { tap() { try { showList(); } catch (e) { console.error(e); } } });
      placeAll();
    }).catch((e) => console.warn("books pc", e));

    // ---- candle on the desk: burns down with today's minutes (60 min = burnt to the socket) ----
    let candle = null, wax = null, flame = null, light = null, clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10), cBase = 0, cScale = 1;
    t.loadGLTF("assets/3d/candle.glb").then((o) => {
      candle = o; t.scene.add(o);
      o.traverse((m) => {
        if (!m.isMesh) return;
        if (/flame/i.test(m.material.name)) {
          flame = m; m.castShadow = false;
          m.material = m.material.clone(); m.material.transparent = true; m.material.blending = THREE.AdditiveBlending; m.material.depthWrite = false; m.material.emissive = new THREE.Color("#ffb347"); m.material.emissiveIntensity = 1.4;
        } else { m.material = m.material.clone(); m.material.clippingPlanes = [clip]; m.material.clipShadows = true; wax = m; }
      });
      light = new THREE.PointLight("#ffb35c", 0.6, 2.2, 1.6); light.castShadow = false; t.scene.add(light);
      placeAll();
    }).catch((e) => console.warn("books candle", e));
    function burn() {
      if (!candle) return;
      const m = mins[day()] || 0, f = Math.min(1, m / 60);
      const yCut = 0.36 - (0.36 - 0.2) * f, top = cBase + yCut * cScale;
      clip.constant = top;
      if (flame) {   // the flame card sits at the original wick: drop it by the burnt length (local units)
        flame.visible = f < 1;
        const sy = flame.parent.getWorldScale(new THREE.Vector3()).y || 1;
        if (flame.userData.y0 === undefined) flame.userData.y0 = flame.position.y;
        flame.position.y = flame.userData.y0 - ((0.36 - yCut) * cScale) / sy;
      }
      if (light) { light.position.set(candle.position.x, top + 0.03, candle.position.z); light.intensity = f < 1 ? 0.6 : 0; }
    }

    // ---- finished books stacked on the floor ----
    const stack = new THREE.Group(); t.scene.add(stack);
    function buildStack() {
      for (const o of [...stack.children]) { o.geometry.dispose(); stack.remove(o); }
      const done = ordered().filter((x) => api.READ.has(x.c)).slice(0, 30);
      let y = 0;
      done.forEach((x, i) => {
        const r = api.rnd(api.hash(x.c));
        const w = 0.15 + r() * 0.06, dd = 0.21 + r() * 0.06, th = 0.018 + ((x.p && x.p[0]) || 200) / 20000;
        const { cloth: bg } = styleOf(x);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, th, dd), [coverMat(bg), coverMat(bg), coverMat(bg), coverMat(bg), coverMat(bg), coverMat(bg)]);
        b.material[2] = b.material[3] = new THREE.MeshStandardMaterial({ color: "#e4d6b4", roughness: 0.95 });
        b.position.set((r() - 0.5) * 0.03, y + th / 2, (r() - 0.5) * 0.03); b.rotation.y = (r() - 0.5) * 0.5 + i * 0.07;
        b.castShadow = b.receiveShadow = true; stack.add(b); y += th;
      });
    }

    // ---- wall calendar with a cross on each day read ----
    const calCv = document.createElement("canvas"); calCv.width = 360; calCv.height = 500;
    const calTex = new THREE.CanvasTexture(calCv); calTex.colorSpace = THREE.SRGBColorSpace; calTex.anisotropy = 4;
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.375), new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.9 }));
    cal.receiveShadow = true;
    const nail = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 6), new THREE.MeshStandardMaterial({ color: "#3a332c", metalness: 0.8, roughness: 0.4 }));
    nail.position.set(0, 0.2, 0.004); cal.add(nail);
    function drawCal() {
      const g = calCv.getContext("2d"), now = new Date(), Y = now.getFullYear(), M = now.getMonth();
      g.fillStyle = "#efe5cf"; g.fillRect(0, 0, 360, 500);
      g.fillStyle = "#7a2a24"; g.fillRect(0, 0, 360, 10);
      g.fillStyle = "#2a2018"; g.textAlign = "center";
      g.font = '400 46px "IM Fell English", Georgia, serif'; g.fillText(MESES[M], 180, 120);
      g.font = '400 22px "IM Fell English", Georgia, serif'; g.fillText(String(Y), 180, 150);
      const L = ["l", "m", "x", "j", "v", "s", "d"], cw = 46, x0 = 180 - cw * 3.5, y0 = 200;
      g.font = 'italic 400 18px "IM Fell English", Georgia, serif'; g.fillStyle = "#6b5a48";
      L.forEach((l, i) => g.fillText(l, x0 + cw * i + cw / 2, y0 - 12));
      const first = (new Date(Y, M, 1).getDay() + 6) % 7, nd = new Date(Y, M + 1, 0).getDate();
      const readDays = new Set(Object.keys(mins).filter((k) => mins[k] >= 1));
      for (const c of Object.keys(api.SEEN || {})) { const s = api.SEEN[c]; if (s) readDays.add(day(new Date(s))); }
      for (let d = 1; d <= nd; d++) {
        const i = first + d - 1, cx = x0 + (i % 7) * cw + cw / 2, cy = y0 + 20 + Math.floor(i / 7) * 44;
        g.fillStyle = i % 7 === 6 ? "#8a2a22" : "#2a2018"; g.font = '700 21px "Libre Caslon Text", Georgia, serif'; g.fillText(String(d), cx, cy + 7);
        if (readDays.has(day(new Date(Y, M, d)))) {
          const r = api.rnd(d * 7 + M); g.strokeStyle = "rgba(150,25,25,.85)"; g.lineWidth = 3; g.lineCap = "round"; g.beginPath();
          g.moveTo(cx - 14 + r() * 3, cy - 12 + r() * 3); g.lineTo(cx + 13 - r() * 3, cy + 14 - r() * 3);
          g.moveTo(cx + 13 - r() * 3, cy - 13 + r() * 3); g.lineTo(cx - 13 + r() * 3, cy + 13 - r() * 3); g.stroke();
        }
        if (d === now.getDate()) { g.strokeStyle = "rgba(42,32,24,.5)"; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, 19, 0, 7); g.stroke(); }
      }
      calTex.needsUpdate = true;
    }

    function placeAll() {
      const bc = t.bookcase, dk = t.desk;
      if (pc && bc.h) {
        const a = t.anchors.bookcaseTop.position;
        t.place(pc, { x: a.x + bc.w / 2 - 0.27, y: a.y, z: a.z + 0.02, w: 0.5 });
        if (!pc.userData.blob) { pc.userData.blob = 1; t.blob(a.x + bc.w / 2 - 0.27, a.y + 0.001, a.z + 0.02, 0.6, 0.38, 0.7); }
      }
      if (candle) {
        const x = dk.x - dk.w / 2 + 0.12, z = dk.z - dk.d / 2 + 0.12;
        const b = t.place(candle, { x, y: dk.top, z, h: 0.37 });
        cBase = b.min.y; cScale = (b.max.y - b.min.y) / 0.37;
        burn();
      }
      const fc = t.anchors.floorCorner.position; stack.position.set(fc.x + 0.22, 0, fc.z - 0.1); buildStack();
      if (!cal.parent) t.anchors.wallRight.add(cal);
      cal.position.set(0.25, -0.08, 0.006);
      drawCal(); drawScreen(); t.invalidate(true);
    }
    stats = function () { burn(); buildStack(); drawCal(); drawScreen(); t.invalidate(true); };
    api.on("closed", () => stats());
    api.on("start", () => { drawScreen(); });
    fontsReady.then(() => { placeAll(); });
  });
}
