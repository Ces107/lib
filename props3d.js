// Real 3D pieces that replace flat panels: the window on the left wall (seasonal photo behind glass), the chess
// table (Poly Haven chess set; the chess game itself is still feat/chess.js, opened by tapping the board), the
// desk drawer (slides out when feat/drawer.js opens it) and the Christmas tree (1 Dec – 6 Jan).
const M = "assets/3d/models/";

export default function props(api, t) {
  const { THREE, scene, anchors } = t;
  const css = document.createElement("style");
  css.textContent = `
.d3 #wall, .d3 #wall * { visibility:hidden !important; }
.d3 #mesa .pile { visibility:hidden; }
.d3 .dw-dkey { opacity:0 !important; pointer-events:none !important; }
.d3 .dw-esc > svg { opacity:0; }
.d3 .ss-desk { display:none !important; }
.d3 #desk.m3d { pointer-events:none !important; }
.d3 #desk > * { pointer-events:auto; }
.d3 .dw-front { --fh:70px; width:300px !important; height:70px !important; bottom:0 !important; background:none !important; box-shadow:none !important; transition:none !important; }
.d3 .dw-front.open { transform:translateX(-50%) !important; }
.d3 .dw-front .dw-gap { display:none; }`;
  document.head.append(css);
  const wood = t.walnut;

  // ---------- window ----------
  const W = 1.0, H = 1.2, win = new THREE.Group();
  anchors.windowWall.add(win);
  const frameM = new THREE.MeshStandardMaterial({ color: "#e9e2d2", roughness: 0.55 });
  const revealM = new THREE.MeshStandardMaterial({ color: "#56625a", roughness: 0.9 });
  const sillM = new THREE.MeshStandardMaterial({ color: "#d9d3c6", roughness: 0.35, metalness: 0.02 });
  const add = (g, m, x, y, z, parent = win) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const D = 0.22;     // wall thickness the window sits in
  add(B(0.02, H, D), revealM, -W / 2 - 0.01, 0, -D / 2); add(B(0.02, H, D), revealM, W / 2 + 0.01, 0, -D / 2);
  add(B(W + 0.04, 0.02, D), revealM, 0, H / 2 + 0.01, -D / 2);
  const f = 0.06, fz = -0.08;   // frame set back in the reveal
  add(B(f, H, 0.06), frameM, -W / 2 + f / 2, 0, fz); add(B(f, H, 0.06), frameM, W / 2 - f / 2, 0, fz);
  add(B(W, f, 0.06), frameM, 0, H / 2 - f / 2, fz); add(B(W, f, 0.06), frameM, 0, -H / 2 + f / 2, fz);
  add(B(0.04, H - 2 * f, 0.05), frameM, 0, 0, fz);
  add(B(W - 2 * f, 0.03, 0.04), frameM, 0, H * 0.18, fz);
  const handle = add(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), new THREE.MeshStandardMaterial({ color: "#c9a45c", metalness: 0.9, roughness: 0.3 }), 0.035, 0, fz + 0.045);
  handle.castShadow = false;
  add(B(W + 0.16, 0.035, D + 0.09), sillM, 0, -H / 2 - 0.0175, -D / 2 + 0.045);       // marble sill, sticks out into the room
  const glass = add(new THREE.PlaneGeometry(W - 2 * f, H - 2 * f), new THREE.MeshPhysicalMaterial({
    color: "#ffffff", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, envMapIntensity: 2 }), 0, 0, fz - 0.005);
  glass.castShadow = false;
  // the view: a photo some way behind the glass, so it moves a little with the camera
  const photo = (() => {
    const d = new Date(), m = d.getMonth(), h = d.getHours();
    const season = m === 11 || m < 2 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
    const time = h < 7 || h >= 20 ? "night" : h < 9 || h >= 18 ? "dusk" : "day";
    const have = { winter: { day: "winter-day", dusk: "winter-dusk", night: "winter-night-snow" } };
    return "assets/window/" + ((have[season] && have[season][time]) || `${season}-${time}`) + ".jpg";
  })();
  const viewM = new THREE.MeshBasicMaterial({ map: t.texture(photo, { srgb: true }), toneMapped: false, color: "#e8e8e8" });
  const view = add(new THREE.PlaneGeometry(2.2, 1.76), viewM, 0, 0.05, -0.9); view.castShadow = view.receiveShadow = false;
  t.windowView = view;   // the window stream may swap view.material.map (photos, rain on the glass)
  // weather on the glass (feat/window.js sets api.WEATHER): drops running down when it rains, flakes when it snows
  const wxC = document.createElement("canvas"); wxC.width = 256; wxC.height = 512;
  const wxT = new THREE.CanvasTexture(wxC); wxT.colorSpace = THREE.SRGBColorSpace; wxT.wrapT = THREE.RepeatWrapping;
  const wxM = new THREE.MeshBasicMaterial({ map: wxT, transparent: true, depthWrite: false, opacity: 0.9 });
  const wxP = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, H - 0.12), wxM); wxP.position.set(0, 0, -0.082); wxP.visible = false; win.add(wxP);
  wxT.repeat.set(1, 0.5);
  let wxKind = "", wxTick = 0;
  function drawWx(kind) {
    const g = wxC.getContext("2d"); g.clearRect(0, 0, 256, 512);
    const r = api.rnd(7);
    if (kind === "rain") for (let i = 0; i < 140; i++) {
      const x = r() * 256, y = r() * 512, s = 1 + r() * 2.6;
      g.fillStyle = "rgba(220,235,255,.45)"; g.beginPath(); g.ellipse(x, y, s * 0.8, s, 0, 0, 7); g.fill();
      g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(x - s * 0.3, y - s * 0.5, 1, 1);
      if (r() < 0.25) { g.strokeStyle = "rgba(220,235,255,.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + (r() - 0.5) * 3, y - s - 10 - r() * 30); g.stroke(); }
    } else for (let i = 0; i < 110; i++) {
      const x = r() * 256, y = r() * 512, s = 0.8 + r() * 2.2;
      g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.4})`; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    }
    wxT.needsUpdate = true;
  }
  setInterval(() => {
    const w = api.WEATHER, kind = w && w.snow ? "snow" : w && w.wet ? "rain" : "";
    if (kind !== wxKind) { wxKind = kind; wxP.visible = !!kind; if (kind) drawWx(kind); t.invalidate(); }
    if (!kind || document.hidden || api.READING) return;
    const c = t.camera.getWorldDirection(new THREE.Vector3());
    if (c.x > -0.3) return;     // the window is on the left wall: only move while you look that way
    wxT.offset.y += kind === "snow" ? 0.004 : 0.0015 + (++wxTick % 7 === 0 ? 0.01 : 0); t.invalidate();
  }, 100);
  t.windowGlass = glass;
  const winHit = add(new THREE.BoxGeometry(W + 0.2, H + 0.2, 0.3), new THREE.MeshBasicMaterial({ visible: false }), 0, 0, -0.05);
  winHit.castShadow = false;
  t.addStation("window", () => ({ target: anchors.windowWall.getWorldPosition(new THREE.Vector3()), theta: Math.PI / 2 + 0.15, phi: Math.PI / 2 - 0.05, r: 1.9 }));
  t.addPickable(winHit, { tap() {
    const cv = api.slot("window") && api.slot("window").querySelector("canvas"); if (cv) cv.click();
  } });

  // ---------- chess table ----------
  const CH = { x: -1.3, z: 0.55 };
  const chessHit = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 12), new THREE.MeshBasicMaterial({ visible: false }));
  chessHit.position.set(CH.x, 0.45, CH.z); scene.add(chessHit);
  Promise.all([t.loadGLTF(M + "gallinera_table.glb"), t.loadGLTF(M + "chess_set.glb")]).then(([tab, set]) => {
    const b = t.place(tab, { x: CH.x, z: CH.z, w: 0.75, ry: 0.4 }); scene.add(tab);
    t.blob(CH.x, 0, CH.z, 0.95, 0.75, 0.8); t.addObstacle(tab);
    t.place(set, { x: CH.x, y: b.max.y, z: CH.z, w: 0.42, ry: 0.4 }); scene.add(set);
    t.chessSet = set;       // pieces are named piece_<kind>_<colour>_NN
    try { chessBoard(set); } catch (e) { console.warn("chess pieces", e); }
    t.addStation("chess", () => ({ target: new THREE.Vector3(CH.x, b.max.y, CH.z), theta: 0.5, phi: 0.75, r: 1.0 }));
    t.invalidate(true);
  }).catch((e) => console.warn("chess 3d", e));
  t.addPickable(chessHit, { tap() {
    const s = api.slot("chess"); if (s) s.click();
  } });

  // ---------- the desk drawer ----------
  const drawer = new THREE.Group(); scene.add(drawer);
  const DW = 0.29, DH = 0.066, DD = 0.42;
  add(B(DW, DH, 0.02), wood, 0, 0, -0.01, drawer);                                   // front
  add(B(DW - 0.03, DH - 0.012, 0.012), t.walnut, 0, 0, 0.0005, drawer).scale.set(1, 1, 0.1);   // raised panel line
  add(B(0.012, DH - 0.01, DD), wood, -DW / 2 + 0.02, -0.003, -0.02 - DD / 2, drawer);
  add(B(0.012, DH - 0.01, DD), wood, DW / 2 - 0.02, -0.003, -0.02 - DD / 2, drawer);
  add(B(DW - 0.04, 0.008, DD), wood, 0, -DH / 2 + 0.006, -0.02 - DD / 2, drawer);
  add(B(DW - 0.04, DH - 0.01, 0.012), wood, 0, -0.003, -0.02 - DD, drawer);
  // brass keyhole plate on the front (the DOM one stays only as the invisible drop target for the key)
  { const brass = new THREE.MeshStandardMaterial({ color: "#c9a04e", metalness: 0.9, roughness: 0.3 });
    const pl = add(new THREE.CylinderGeometry(0.014, 0.014, 0.003, 20), brass, 0, 0.004, 0.0015, drawer); pl.rotation.x = Math.PI / 2; pl.scale.set(0.8, 1, 1.1);
    const kh = add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.002, 12), new THREE.MeshBasicMaterial({ color: "#120c07" }), 0, 0.007, 0.0032, drawer); kh.rotation.x = Math.PI / 2;
    const sl = add(B(0.0026, 0.009, 0.002), kh.material, 0, 0.0015, 0.0032, drawer); pl.castShadow = kh.castShadow = sl.castShadow = false; }
  const papers = add(B(0.2, 0.025, 0.28), new THREE.MeshStandardMaterial({ color: "#ece3cc", roughness: 0.9 }), 0, -DH / 2 + 0.022, -0.2, drawer);
  papers.castShadow = false;
  const dark = add(B(DW + 0.006, DH + 0.006, 0.004), new THREE.MeshBasicMaterial({ color: "#0b0705" }), 0, 0, -0.021);  // the slot in the apron
  scene.add(dark);
  let out = 0, closedZ = 0;
  function placeDrawer() {
    const d = t.desk;
    closedZ = d.z + d.d / 2 + 0.003;
    drawer.position.set(d.x, d.top - 0.0605, closedZ + out);
    dark.position.set(d.x, d.top - 0.0605, closedZ - 0.004);
    t.invalidate(true);
  }
  function slide(to) {
    if (Math.abs(to - out) < 0.001) return;
    out = to;
    const d = t.desk;
    t.animate(drawer, { pos: new THREE.Vector3(d.x, d.top - 0.0605, closedZ + to), rot: new THREE.Euler() }, 650);
  }
  api.on("desk3d", placeDrawer);
  placeDrawer();
  const watch = () => {
    const open = !!document.querySelector(".dw-view") && getComputedStyle(document.querySelector(".dw-view")).display !== "none";
    const ajar = !!document.querySelector(".dw-front.open");
    slide(open ? 0.24 : ajar ? 0.012 : 0);
  };
  // only the body's children (the drawer view) and the drawer front's class: never the CSS3D-driven styles
  new MutationObserver(watch).observe(document.body, { childList: true });
  const hookFront = () => { const f = document.querySelector(".dw-front"); if (f) { new MutationObserver(watch).observe(f, { attributes: true, attributeFilter: ["class"] }); watch(); } else setTimeout(hookFront, 1000); };
  hookFront();

  // ---------- Christmas tree (1 Dec – 6 Jan) ----------
  const now = new Date();
  if (now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6)) {
    t.loadGLTF(M + "xmas_tree.glb").then((tree) => {
      const p = anchors.floorCorner.position;
      const b = t.place(tree, { x: p.x - 0.05, z: p.z + 0.05, h: 1.55, ry: 0.6 }); scene.add(tree);
      t.blob(p.x - 0.05, 0, p.z + 0.05, 0.9, 0.9, 0.85); t.addObstacle(tree, -0.15);
      // a string of small bulbs spiralling up the cone, twinkling
      const cols = ["#ffd27a", "#ff6a4a", "#8ad0ff", "#fff1c9", "#ffb347"], bulbs = [];
      const g = new THREE.SphereGeometry(0.011, 8, 6), c = b.getCenter(new THREE.Vector3());
      const y0 = b.min.y + (b.max.y - b.min.y) * 0.22, y1 = b.max.y - 0.16, R = Math.min(b.max.x - b.min.x, b.max.z - b.min.z) * 0.46;
      const n = 46;
      for (let i = 0; i < n; i++) {
        const k = i / n, y = y0 + (y1 - y0) * k, r = R * (1 - k) * 0.95 + 0.03, a = i * 2.4;
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cols[i % cols.length], toneMapped: false }));
        m.position.set(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r); scene.add(m); bulbs.push(m);
      }
      const glow = new THREE.PointLight("#ffbe73", 0.8, 2.2, 1.8); glow.position.set(c.x, (y0 + y1) / 2, c.z + 0.1); scene.add(glow);
      t.xmasTree = tree;
      t.invalidate(true);
      let k = 0;
      setInterval(() => {
        if (document.hidden || api.READING) return;
        k++;
        bulbs.forEach((m, i) => { const on = ((i * 7 + k) % 5) !== 0; m.material.color.set(on ? cols[i % cols.length] : "#3a2a1a"); });
        glow.intensity = 0.7 + ((k % 3) * 0.1);
        t.invalidate();
      }, 520);
    }).catch((e) => console.warn("tree", e));
  }
  t.invalidate(true);

  // ---------- the chess pieces follow the saved game (feat/chess.js writes localStorage "chess.game") ----------
  function chessBoard(set) {
    set.updateMatrixWorld(true);
    const P = {};   // "pw" (white pawn) → [objects]
    const L = { pawn: "p", rook: "r", knight: "n", bishop: "b", queen: "q", king: "k" };
    set.traverse((o) => {
      const m = /^piece_([a-z]+)_(white|black)/.exec(o.name || "");
      if (!m || !L[m[1]] || (o.parent && /^piece_/.test(o.parent.name || ""))) return;
      const k = (m[2] === "white" ? "w" : "b") + L[m[1]];
      (P[k] ||= []).push(o);
    });
    const wp = (o) => o.getWorldPosition(new THREE.Vector3());
    if (!P.wr || P.wr.length < 2 || !P.br || !P.wq) return;
    const q = wp(P.wq[0]);
    let [a1, h1] = P.wr.map(wp).sort((a, b) => a.distanceTo(q) - b.distanceTo(q));
    const a8 = P.br.map(wp).sort((a, b) => a.distanceTo(a1) - b.distanceTo(a1))[0];
    const fv = h1.clone().sub(a1).divideScalar(7), rv = a8.clone().sub(a1).divideScalar(7);
    const sq = (f, r) => a1.clone().addScaledVector(fv, f).addScaledVector(rv, r);
    const home = new Map();
    for (const list of Object.values(P)) for (const o of list) home.set(o, { y: wp(o).y, q: o.quaternion.clone() });
    let last = "";
    function apply(fen, animate) {
      const rows = fen.split(" ")[0].split("/");
      const want = [];   // [key, f, r]
      rows.forEach((row, i) => {
        let f = 0;
        for (const ch of row) {
          if (/\d/.test(ch)) { f += +ch; continue; }
          want.push([(ch === ch.toUpperCase() ? "w" : "b") + ch.toLowerCase(), f, 7 - i]); f++;
        }
      });
      const free = {}; for (const k in P) free[k] = P[k].slice();
      const placed = new Set();
      const put = (o, w) => {
        const v = o.parent.worldToLocal(new THREE.Vector3(w.x, home.get(o).y, w.z));
        if (animate) t.animate(o, { pos: v, rot: new THREE.Euler().setFromQuaternion(o.quaternion), lift: 0.03 }, 500);
        else o.position.copy(v);
        placed.add(o);
      };
      // keep pieces already on their square, then move the rest by nearest distance
      const todo = [];
      for (const [k, f, r] of want) {
        const target = sq(f, r), pool = free[k] && free[k].length ? free[k] : free[k[0] + "p"] || [];
        if (!pool.length) continue;
        pool.sort((a, b) => wp(a).distanceTo(target) - wp(b).distanceTo(target));
        todo.push([pool.shift(), target]);
      }
      for (const [o, w] of todo) put(o, w);
      // captured pieces stand in a row beside the board, on their owner's side
      let cw = 0, cb = 0;
      for (const list of Object.values(P)) for (const o of list) {
        if (placed.has(o)) continue;
        const white = /white/.test(o.name);
        const w = white ? sq(-1.4 - Math.floor(cw / 8) * 0.8, (cw++ % 8)) : sq(8.4 + Math.floor(cb / 8) * 0.8, 7 - (cb++ % 8));
        put(o, w);
      }
      t.invalidate(true);
    }
    const read = () => {
      let g = null; try { g = JSON.parse(localStorage.getItem("chess.game")); } catch (e) { /* bad */ }
      const fen = g && typeof g.fen === "string" ? g.fen : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w";
      if (fen === last) return;
      const first = !last; last = fen;
      try { apply(fen, !first); } catch (e) { console.warn("chess fen", e); }
    };
    read();
    setInterval(() => { if (!document.hidden && !api.READING) read(); }, 1200);
  }

  // ---------- the cork board on the wall above the desk (feat/board.js data, localStorage "board.all") ----------
  const BW = 3200, BH = 2200, CWm = 0.95, k = CWm / BW, CHm = BH * k;
  const board = new THREE.Group(); scene.add(board);
  const corkM = new THREE.MeshStandardMaterial({ map: t.texture("assets/tex/cork.jpg", { srgb: true, repeat: [2.5, 1.7] }), roughness: 0.95 });
  add(B(CWm, CHm, 0.012), corkM, 0, 0, 0.006, board);
  const fr = 0.045;
  add(B(CWm + 2 * fr, fr, 0.03), wood, 0, CHm / 2 + fr / 2, 0.015, board); add(B(CWm + 2 * fr, fr, 0.03), wood, 0, -CHm / 2 - fr / 2, 0.015, board);
  add(B(fr, CHm, 0.03), wood, -CWm / 2 - fr / 2, 0, 0.015, board); add(B(fr, CHm, 0.03), wood, CWm / 2 + fr / 2, 0, 0.015, board);
  const cards = new THREE.Group(); board.add(cards);
  // things pinned for good: a postcard, a strike poster, a tram ticket, a pressed leaf (the notes go on top)
  { const deco = new THREE.Group(); board.add(deco);
    const cvTex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; };
    const pinned = (map, w, h, x, y, rz, pinC = "#b8231c", alpha = false) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.85, transparent: alpha }));
      m.position.set(x, y, 0.0128); m.rotation.z = rz; m.receiveShadow = true; deco.add(m);
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), new THREE.MeshStandardMaterial({ color: pinC, roughness: 0.3 }));
      pin.position.set(x + Math.sin(-rz) * h * 0.42, y + Math.cos(rz) * h * 0.42, 0.021); pin.castShadow = true; deco.add(pin);
    };
    // postcard: one of the window photos with a white border
    const img = new Image(); img.src = "assets/window/summer-dusk.jpg";
    const pc = cvTex(300, 200, (g) => { g.fillStyle = "#f4efe2"; g.fillRect(0, 0, 300, 200); });
    img.onload = () => { const g = pc.image.getContext("2d"); g.drawImage(img, 0, img.height * 0.15, img.width, img.height * 0.7, 10, 10, 280, 180); pc.needsUpdate = true; t.invalidate(); };
    pinned(pc, 0.16, 0.107, -CWm / 2 + 0.12, CHm / 2 - 0.1, 0.08, "#2d5a92");
    // strike poster
    pinned(cvTex(200, 280, (g, w, h) => {
      g.fillStyle = "#e6d9b8"; g.fillRect(0, 0, w, h); g.fillStyle = "#b3261e"; g.fillRect(0, 0, w, 120);
      g.fillStyle = "#1c1a18"; g.beginPath(); g.moveTo(0, 120); g.lineTo(w, 60); g.lineTo(w, 120); g.fill();
      g.fillStyle = "#f1e6cc"; g.font = "bold 44px Georgia, serif"; g.textAlign = "center"; g.fillText("HUELGA", w / 2, 60);
      g.fillStyle = "#1c1a18"; g.font = "bold 30px Georgia, serif"; g.fillText("GENERAL", w / 2, 165);
      g.font = "italic 17px Georgia, serif"; g.fillText("pan, trabajo", w / 2, 205); g.fillText("y libertad", w / 2, 227);
      g.fillStyle = "#b3261e"; g.font = "bold 15px Georgia, serif"; g.fillText("1 DE MAYO", w / 2, 262);
    }), 0.11, 0.154, CWm / 2 - 0.1, CHm / 2 - 0.12, -0.05);
    // tram ticket
    pinned(cvTex(240, 100, (g, w, h) => {
      g.fillStyle = "#d9c47a"; g.fillRect(0, 0, w, h); g.strokeStyle = "#6b5a2a"; g.setLineDash([4, 3]); g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = "#3a2f16"; g.font = "bold 20px Georgia, serif"; g.fillText("TRANVÍAS", 18, 36);
      g.font = "14px Georgia, serif"; g.fillText("Billete sencillo · 15 cts.", 18, 62); g.font = "bold 22px Courier New, monospace"; g.fillText("Nº 048213", 18, 88);
    }), 0.09, 0.0375, -CWm / 2 + 0.12, -CHm / 2 + 0.08, -0.12, "#c8961e");
    // pressed leaf
    pinned(cvTex(160, 220, (g) => {
      g.clearRect(0, 0, 160, 220); g.fillStyle = "#a4572a"; g.beginPath(); g.moveTo(80, 10);
      for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI * 2, r = i % 2 ? 50 : 72; g.lineTo(80 + Math.cos(a) * r * 0.9, 100 + Math.sin(a) * r); }
      g.closePath(); g.fill(); g.strokeStyle = "#6e3414"; g.lineWidth = 2;
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.7; g.beginPath(); g.moveTo(80, 120); g.lineTo(80 + Math.cos(a) * 60, 120 + Math.sin(a) * 70); g.stroke(); }
      g.beginPath(); g.moveTo(80, 120); g.lineTo(84, 210); g.stroke();
    }, ), 0.08, 0.11, CWm / 2 - 0.14, -CHm / 2 + 0.1, 0.35, "#ece4d2", true);
  }
  const PINC = ["#b8231c", "#b8231c", "#b8231c", "#c8961e", "#2d5a92", "#2f6e46", "#ece4d2"];
  const paperM = new THREE.MeshStandardMaterial({ color: "#efe5cf", roughness: 0.9 });
  const threadM = new THREE.MeshStandardMaterial({ color: "#a8231a", roughness: 0.7 });
  let boardKey = "";
  function cardTex(s, w, h) {
    const c = document.createElement("canvas"), sc = 1.6; c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    const g = c.getContext("2d"); g.scale(sc, sc);
    g.fillStyle = "#f1e8d2"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#2b241d"; g.font = '16px "EB Garamond", Georgia, serif';
    const words = String(s.t).split(/\s+/); let line = "", y = 30;
    for (const wd of words) {
      if (g.measureText(line + " " + wd).width > w - 26 && line) { g.fillText(line, 13, y); y += 21; line = wd; if (y > h - 24) break; }
      else line = line ? line + " " + wd : wd;
    }
    if (y <= h - 24) g.fillText(line, 13, y);
    g.fillStyle = "#7a6a55"; g.font = 'italic 11px "EB Garamond", serif';
    g.fillText([s.a, s.o ? String(s.o).slice(0, 40) : "", s.p ? "p. " + s.p : ""].filter(Boolean).join(" · "), 13, h - 10);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  }
  function renderBoard() {
    let B0 = null; try { B0 = JSON.parse(localStorage.getItem("board.all")); } catch (e) { /* bad */ }
    const S = (B0 && Array.isArray(B0.s) ? B0.s : []).filter((x) => x && typeof x.t === "string" && isFinite(x.x) && isFinite(x.y)).slice(0, 60);
    const Ls = B0 && Array.isArray(B0.l) ? B0.l : [];
    const key = JSON.stringify([S, Ls]); if (key === boardKey) return; boardKey = key;
    for (const o of [...cards.children]) { o.traverse((m) => { if (m.material && m.material.map && m.material !== corkM) m.material.map.dispose(); if (m.geometry) m.geometry.dispose(); }); cards.remove(o); }
    const at = (x, y) => new THREE.Vector3((x - BW / 2) * k, (BH / 2 - y) * k, 0.012);
    const pins = {};
    for (const s of S) {
      const w = s.w || (s.t.length < 60 ? 210 : s.t.length < 140 ? 250 : 290);
      const lines = Math.max(1, Math.ceil(s.t.length * 7.4 / (w - 26))), h = 26 + lines * 21 + 29;
      const g = new THREE.BoxGeometry(w * k, h * k, 0.0006);
      const m = new THREE.Mesh(g, [paperM, paperM, paperM, paperM, new THREE.MeshStandardMaterial({ map: cardTex(s, w, h), roughness: 0.9 }), paperM]);
      const p = at(s.x, s.y - 12 + h / 2); m.position.set(p.x, p.y, 0.0125 + 0.0003);
      m.rotation.z = -((s.r || 0) * Math.PI) / 180; m.castShadow = m.receiveShadow = true; cards.add(m);
      const pin = new THREE.Group(), pc = PINC[api.hash(s.id) % PINC.length];
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 12, 8), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.3 }));
      head.position.z = 0.009; head.castShadow = true; pin.add(head);
      const pp = at(s.x, s.y); pin.position.copy(pp); cards.add(pin); pins[s.id] = pp.clone().setZ(0.02);
    }
    for (const l of Ls) {
      const a = pins[l[0]], b = pins[l[1]]; if (!a || !b) continue;
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= Math.min(0.06, a.distanceTo(b) * 0.08); mid.z = 0.022;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 16, 0.0011, 5), threadM);
      tube.castShadow = true; cards.add(tube);
    }
    t.invalidate(true);
  }
  function placeBoard() {
    const d = t.desk;
    board.position.set(d.x - 0.08, d.top + 0.62 + CHm / 2, (t.bookcase.z || -2.2) + 0.006);
    t.invalidate(true);
  }
  placeBoard(); api.on("desk3d", placeBoard);
  api.ready(renderBoard);
  setInterval(() => { if (!document.hidden && !api.READING) renderBoard(); }, 1500);
  const boardHit = add(B(CWm + 0.1, CHm + 0.1, 0.06), new THREE.MeshBasicMaterial({ visible: false }), 0, 0, 0.03, board);
  t.addStation("cork", () => ({ target: board.getWorldPosition(new THREE.Vector3()), theta: 0, phi: Math.PI / 2, r: 1.25 }));
  t.addPickable(boardHit, { tap() {
    const w = document.querySelector(".bd-wall"); if (w) w.click();
  } });

  // ---------- torn pages on the side table: real sheets ----------
  const pile = new THREE.Group(); scene.add(pile);
  const sheetM = new THREE.MeshStandardMaterial({ map: t.texture("assets/tex/paper.jpg", { srgb: true }), color: "#f3ead6", roughness: 0.92, side: THREE.DoubleSide });
  function sheetGeo(curl) {
    const g = new THREE.PlaneGeometry(0.148, 0.21, 10, 1); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.074, u = Math.max(0, x - 0.1); p.setY(i, curl * u * u * 40); }
    g.computeVertexNormals(); return g;
  }
  // what is written on each sheet: the page thumbnail the side table already keeps (made here if missing, for the
  // top few sheets only), a typed sheet's text, else plain paper. One small texture per item, cached.
  const FACES = new Map();
  let making = false;
  const queue = [];
  function faceM(it) {
    if (!it) return sheetM;
    const th = it.th || it.tb, key = it.id + "|" + (th ? th.length : 0) + "|" + (it.text ? it.text.length : 0);
    if (FACES.has(key)) return FACES.get(key);
    let mat = sheetM;
    if (th) {
      const tex = new THREE.TextureLoader().load(th, () => t.invalidate(true)); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide });
    } else if (it.text) {
      const c = document.createElement("canvas"); c.width = 181; c.height = 256;
      const g = c.getContext("2d"); g.fillStyle = "#f3ead6"; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#2a2522"; g.font = "9px Courier New, monospace";
      String(it.text).split("\n").slice(0, 24).forEach((l, i) => g.fillText(l.slice(0, 30), 12, 18 + i * 9.6));
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide });
    } else if ((it.k || "page") === "page" && it.c && it.p) {
      if (!queue.includes(it)) queue.push(it);
      setTimeout(makeThumbs, 400);
      return sheetM;
    }
    FACES.set(key, mat);
    return mat;
  }
  async function makeThumbs() {
    if (making) return; making = true;
    let did = false;
    while (queue.length) {
      const it = queue.shift();
      if (it.th) continue;
      try {
        const page = await (await api.pjsDoc(it.c)).getPage(it.p);
        const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 200 / v1.width });
        const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        await page.render({ canvas: c, viewport: vp }).promise;
        it.th = c.toDataURL("image/jpeg", 0.7); did = true;
      } catch (e) { console.warn("sheet face", e); }
    }
    making = false;
    if (did) { try { api.saveItems(); } catch (e) { /* full */ } renderPile(); }
  }
  // tap the pile: the side table, where the sheets are read, stapled and given to the pigeon
  const pileHit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.32), new THREE.MeshBasicMaterial({ visible: false }));
  scene.add(pileHit);
  t.addPickable(pileHit, { tap() { const m = document.getElementById("mesa"); if (m) m.click(); } });
  function renderPile() {
    pileHit.position.set(t.side.x, t.side.top + 0.03, t.side.z); pileHit.visible = (api.items || []).length > 0;
    for (const o of [...pile.children]) { o.geometry.dispose(); pile.remove(o); }
    const n = Math.min((api.items || []).length, 24), sd = t.side;
    for (let i = 0; i < n; i++) {
      const it = api.items[api.items.length - n + i], r = api.rnd(api.hash((it && it.id) || String(i)));
      const m = new THREE.Mesh(sheetGeo(i === n - 1 ? 0.5 : r() * 0.25), i >= n - 6 ? faceM(it) : sheetM);
      m.position.set(sd.x + (r() - 0.5) * 0.05, sd.top + 0.001 + i * 0.0011, sd.z + (r() - 0.5) * 0.05);
      m.rotation.y = (r() - 0.5) * 0.8; m.castShadow = m.receiveShadow = true; pile.add(m);
    }
    t.invalidate(true);
  }
  const mp = document.querySelector("#mesa .pile");
  if (mp) new MutationObserver(renderPile).observe(mp, { childList: true });
  api.on("desk3d", renderPile); api.ready(renderPile); api.on("items", renderPile);

  // ---------- the drawer key lying on the desk (feat/drawer.js still decides everything) ----------
  const brassM = new THREE.MeshStandardMaterial({ color: "#c9a04e", metalness: 0.9, roughness: 0.3 });
  const key = new THREE.Group(); scene.add(key);
  { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.003, 8, 20), brassM); bow.rotation.x = Math.PI / 2; bow.position.x = -0.03; key.add(bow);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 8), brassM); sh.rotation.z = Math.PI / 2; sh.position.x = 0.0; key.add(sh);
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.002, 0.009), brassM); bit.position.set(0.02, 0, 0.006); key.add(bit);
    key.traverse((m) => { m.castShadow = true; }); }
  const keyHit = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.05), new THREE.MeshBasicMaterial({ visible: false })); key.add(keyHit);
  const keyHome = () => { const d = t.desk; return new THREE.Vector3(d.x + 0.24, d.top + 0.004, d.z + d.d / 2 - 0.07); };
  const dk = () => document.querySelector(".dw-dkey"), escEl = () => document.querySelector(".dw-esc");
  const keyShown = () => { const e = dk(); return !!e && e.style.display !== "none"; };
  function syncKey() { key.visible = keyShown(); if (!KDRAG) { key.position.copy(keyHome()); key.rotation.set(0, 0.5, 0); } t.invalidate(true); }
  let KDRAG = null;
  const plane = new THREE.Plane();
  t.addPickable(keyHit, { drag(phase, { ray, x, y }) {
    if (!key.visible) return;
    if (phase === "start") { const d = t.desk; plane.set(new THREE.Vector3(0, 1, 0), -(d.top + 0.03)); KDRAG = { x, y }; return; }
    if (phase === "move") {
      const v = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, v)) { key.position.copy(v); key.rotation.set(0.4, 0.2, 0); }
      // over the drawer front: the key hangs in front of the keyhole
      const e = escEl(); if (e) { const r = e.getBoundingClientRect(); KDRAG.near = x > r.left - 30 && x < r.right + 30 && y > r.top - 40 && y < r.bottom + 30; }
      return;
    }
    const near = KDRAG && KDRAG.near; KDRAG = null;
    if (phase === "end" && near) {
      // hand the drop to feat/drawer.js: its key travels to the keyhole and goes in
      const a = dk(), e = escEl(); if (a && e) {
        const ra = a.getBoundingClientRect(), re = e.getBoundingClientRect();
        const ev = (type, cx, cy) => a.dispatchEvent(new PointerEvent(type, { pointerId: 991, clientX: cx, clientY: cy, bubbles: true, button: 0, pointerType: "mouse" }));
        const sx = ra.left + ra.width / 2, sy = ra.top + ra.height / 2;
        ev("pointerdown", sx, sy); ev("pointermove", sx + (re.left + re.width / 2 - sx) / 2, sy + (re.top + re.height / 2 - sy) / 2);
        ev("pointermove", re.left + re.width / 2 - ra.width / 2 + ra.width / 2, re.top + re.height / 2); ev("pointerup", re.left + re.width / 2, re.top + re.height / 2);
      }
    }
    syncKey();
  } });
  api.on("desk3d", syncKey);
  const hookKey = () => { const e = dk(); if (e) { new MutationObserver(() => { if (key.visible !== keyShown()) syncKey(); }).observe(e, { attributes: true, attributeFilter: ["style"] }); syncKey(); } else setTimeout(hookKey, 1000); };
  hookKey();
  t.invalidate(true);
}
