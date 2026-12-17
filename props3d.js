// Real 3D pieces that replace flat panels: the window on the left wall (seasonal photo behind glass), the chess
// table (Poly Haven chess set; the chess game itself is still feat/chess.js, opened by tapping the board), the
// desk drawer (slides out when feat/drawer.js opens it) and the Christmas tree (1 Dec – 6 Jan).
const M = "assets/3d/models/";

export default function props(api, t) {
  const { THREE, scene, anchors } = t;
  const css = document.createElement("style");
  css.textContent = `
.d3 #wall [data-slot="window"], .d3 #wall [data-slot="chess"] { visibility:hidden !important; }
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
  t.windowGlass = glass;
  const winHit = add(new THREE.BoxGeometry(W + 0.2, H + 0.2, 0.3), new THREE.MeshBasicMaterial({ visible: false }), 0, 0, -0.05);
  winHit.castShadow = false;
  t.addStation("window", () => ({ target: anchors.windowWall.getWorldPosition(new THREE.Vector3()), theta: Math.PI / 2 + 0.15, phi: Math.PI / 2 - 0.05, r: 1.9 }));
  t.addPickable(winHit, { tap() {
    if (t.station !== "window") { t.flyTo("window"); return; }
    const cv = api.slot("window") && api.slot("window").querySelector("canvas"); if (cv) cv.click();
  } });

  // ---------- chess table ----------
  const CH = { x: -1.3, z: 0.55 };
  const chessHit = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 12), new THREE.MeshBasicMaterial({ visible: false }));
  chessHit.position.set(CH.x, 0.45, CH.z); scene.add(chessHit);
  Promise.all([t.loadGLTF(M + "gallinera_table.glb"), t.loadGLTF(M + "chess_set.glb")]).then(([tab, set]) => {
    const b = t.place(tab, { x: CH.x, z: CH.z, w: 0.75, ry: 0.4 }); scene.add(tab);
    t.blob(CH.x, 0, CH.z, 0.95, 0.75, 0.8);
    t.place(set, { x: CH.x, y: b.max.y, z: CH.z, w: 0.42, ry: 0.4 }); scene.add(set);
    t.chessSet = set;       // pieces are named piece_<kind>_<colour>_NN
    t.addStation("chess", () => ({ target: new THREE.Vector3(CH.x, b.max.y, CH.z), theta: 0.5, phi: 0.75, r: 1.0 }));
    t.invalidate(true);
  }).catch((e) => console.warn("chess 3d", e));
  t.addPickable(chessHit, { tap() {
    if (t.station !== "chess") { t.flyTo("chess"); return; }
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
  new MutationObserver(watch).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });

  // ---------- Christmas tree (1 Dec – 6 Jan) ----------
  const now = new Date();
  if (now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6)) {
    t.loadGLTF(M + "xmas_tree.glb").then((tree) => {
      const p = anchors.floorCorner.position;
      const b = t.place(tree, { x: p.x - 0.05, z: p.z + 0.05, h: 1.55, ry: 0.6 }); scene.add(tree);
      t.blob(p.x - 0.05, 0, p.z + 0.05, 0.9, 0.9, 0.85);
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
}
