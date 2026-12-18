// The study in 3D (three.js). The DOM room of app.js stays underneath, invisible, so every feature that reads
// #case / #desk keeps working; the parts features draw into (#wall, desk slots, #desk front, the mat, the
// side-table hit area) are mounted on 3D surfaces with CSS3DRenderer. Books are meshes built from api.ORDER.
// Renders on demand: nothing runs while nothing moves. Extension API: api.three (see feat/API.md, "3D").
import * as THREE from "three";
import { GLTFLoader } from "three/addons/GLTFLoader.js";
import { CSS3DRenderer, CSS3DObject } from "three/addons/CSS3DRenderer.js";
import { RoomEnvironment } from "three/addons/RoomEnvironment.js";
import { MeshoptDecoder } from "three/addons/meshopt_decoder.module.js";

const A = "assets/3d/";
// room box (metres, y up). Back wall z = BZ, the bookcase stands against it.
const RX = 2.6, BZ = -2.2, FZ = 2.4, RH = 2.8;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default async function init(api) {
  const probe = document.createElement("canvas");
  if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return null;

  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ antialias: !small || devicePixelRatio < 2, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1 : 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;          // shadows are redrawn only when something moved
  const cv = renderer.domElement; cv.id = "gl";
  document.body.prepend(cv);

  const css = new CSS3DRenderer();
  css.setSize(innerWidth, innerHeight);
  css.domElement.id = "css3d";
  cv.after(css.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0d0f0d");
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;
  const FRAME = new Set(), ANIM = new Set();
  let raf = 0, dirty = true;
  const stations = {};
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.03, 30);

  // ---------- loaders ----------
  const texL = new THREE.TextureLoader(), gltfL = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const TEX = new Map();
  function texture(url, { srgb = false, repeat = null } = {}) {
    const k = url + srgb;
    let t = TEX.get(k);
    if (!t) {
      const clones = [];
      t = texL.load(url, () => { for (const c of clones) c.needsUpdate = true; clones.length = 0; invalidate(true); });
      t.userData.clones = clones;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      TEX.set(k, t);
    }
    if (repeat) {      // a copy sharing the image; until it has loaded it must not ask for an upload (three warns)
      const c = new THREE.Texture(); c.source = t.source; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.anisotropy = t.anisotropy; c.colorSpace = t.colorSpace;
      c.repeat.set(repeat[0], repeat[1]);
      if (t.image) c.needsUpdate = true; else if (t.userData.clones) t.userData.clones.push(c);
      t = c;
    }
    return t;
  }
  const GL = new Map();
  function loadGLTF(url) {
    if (!GL.has(url)) GL.set(url, gltfL.loadAsync(url));
    return GL.get(url).then((g) => {
      const o = g.scene.clone(true);
      o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      return o;
    });
  }
  // sit a model on a surface: bottom of its box at y, centred on x/z, scaled to a given height or width
  function place(o, { x = 0, y = 0, z = 0, h = 0, w = 0, ry = 0 } = {}) {
    o.rotation.y = ry; o.scale.setScalar(1); o.position.set(0, 0, 0); o.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3());
    const k = h ? h / s.y : w ? w / Math.max(s.x, s.z) : 1;
    o.scale.setScalar(k); o.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(o);
    const c = b.getCenter(new THREE.Vector3());
    o.position.set(x - c.x, y - b.min.y, z - c.z);
    o.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(o);
  }

  // ---------- materials (PBR maps: ambientCG, CC0) ----------
  const mat = (n, col, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({
    map: texture(A + `tex/${n}_col.jpg`, { srgb: true }), normalMap: texture(A + `tex/${n}_nor.jpg`),
    roughnessMap: texture(A + `tex/${n}_rough.jpg`), color: col }, extra));
  const walnut = mat("walnut", "#b07a52", { normalScale: new THREE.Vector2(0.6, 0.6) });
  const walnutDark = mat("walnut", "#6b4a33");
  const floorM = mat("floor", "#8a6a4c", { aoMap: texture(A + "tex/floor_ao.jpg") });
  const wallM = mat("plaster", "#4e5a50", { normalScale: new THREE.Vector2(0.5, 0.5) });
  const leatherM = new THREE.MeshStandardMaterial({ map: texture("assets/tex/leather.jpg", { srgb: true }),
    normalMap: texture(A + "tex/leather_nor.jpg"), roughnessMap: texture(A + "tex/leather_rough.jpg"), color: "#9fb6a3",
    emissive: new THREE.Color("#ffcf80"), emissiveIntensity: 0 });

  // world-space UVs so tiled maps keep their scale on any box (1 tile = `tile` metres)
  function worldUV(g, tile) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      const [u, v] = ax > 0.5 ? [p.getZ(i), p.getY(i)] : ay > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv.setXY(i, u / tile, v / tile);
    }
    g.setAttribute("uv1", uv.clone());
    return g;
  }
  function box(w, h, d, m, x, y, z, tile = 0.8) {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); worldUV(g, tile);
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true;
    return o;
  }
  // soft dark ellipse under things standing on a surface (cheap contact shadow)
  const blobTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d"), gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,.75)"); gr.addColorStop(0.55, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  function blob(x, y, z, w, d, op = 1) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: op, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.002, z); m.renderOrder = 1;
    scene.add(m); return m;
  }

  // ---------- the room ----------
  const room = new THREE.Group(); scene.add(room);
  const floor = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(2 * RX, FZ - BZ).rotateX(-Math.PI / 2).translate(0, 0, (FZ + BZ) / 2), 1.6), floorM);
  floor.receiveShadow = true; room.add(floor);
  const wallG = (w, h) => worldUV(new THREE.PlaneGeometry(w, h), 1.4);
  const back = new THREE.Mesh(wallG(2 * RX, RH), wallM); back.position.set(0, RH / 2, BZ);
  // the left wall has a hole for the window (props3d.js builds the window in it)
  const HOLE = { z: -0.55, y: 1.45, w: 1.0, h: 1.2 };
  const left = new THREE.Group();
  const lpiece = (z0, z1, y0, y1) => {
    const m = new THREE.Mesh(wallG(z1 - z0, y1 - y0), wallM); m.rotation.y = Math.PI / 2;
    m.position.set(-RX, (y0 + y1) / 2, (z0 + z1) / 2); m.receiveShadow = true; left.add(m);
  };
  lpiece(BZ, HOLE.z - HOLE.w / 2, 0, RH); lpiece(HOLE.z + HOLE.w / 2, FZ, 0, RH);
  lpiece(HOLE.z - HOLE.w / 2, HOLE.z + HOLE.w / 2, 0, HOLE.y - HOLE.h / 2);
  lpiece(HOLE.z - HOLE.w / 2, HOLE.z + HOLE.w / 2, HOLE.y + HOLE.h / 2, RH);
  const right = new THREE.Mesh(wallG(FZ - BZ, RH), wallM); right.rotation.y = -Math.PI / 2; right.position.set(RX, RH / 2, (FZ + BZ) / 2);
  const front = new THREE.Mesh(wallG(2 * RX, RH), wallM); front.rotation.y = Math.PI; front.position.set(0, RH / 2, FZ);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * RX, FZ - BZ), new THREE.MeshStandardMaterial({ color: "#4a443c", roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, RH, (FZ + BZ) / 2);
  for (const w of [back, left, right, front]) { w.receiveShadow = true; room.add(w); }
  room.add(ceil);
  // skirting boards
  room.add(box(2 * RX, 0.12, 0.02, walnutDark, 0, 0.06, BZ + 0.01));
  room.add(box(0.02, 0.12, FZ - BZ, walnutDark, -RX + 0.01, 0.06, (FZ + BZ) / 2));
  room.add(box(0.02, 0.12, FZ - BZ, walnutDark, RX - 0.01, 0.06, (FZ + BZ) / 2));

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight("#d8d0c0", "#3a2616", 0.6));
  const win = new THREE.DirectionalLight("#cfdcf0", 0.9);   // daylight through the window on the left wall
  win.position.set(-RX + 0.1, 2.3, 0.2); win.target.position.set(0.3, 0.4, -1.6);
  win.castShadow = true; win.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024);
  Object.assign(win.shadow.camera, { left: -3, right: 3, top: 2.5, bottom: -1.5, near: 0.1, far: 8 });
  win.shadow.bias = -0.0008; win.shadow.normalBias = 0.02; win.shadow.radius = 4;
  scene.add(win, win.target);
  // the light through the window follows the real hour: cold morning, warm low sun at dusk, blue moonlight at night
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  function sky() {
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    const K = h < 6.5 || h >= 21 ? ["#5d78b8", 0.35, "#8c98b8"] : h < 8.5 ? ["#ffc9a0", 0.7, "#d8c8b8"] : h < 17.5 ? ["#fff3e0", 1.0, "#d8d0c0"]
      : h < 19.5 ? ["#ffb070", 0.8, "#e0c0a0"] : ["#8a7ab8", 0.5, "#a49cb8"];
    win.color.set(K[0]); win.intensity = K[1]; if (hemi) hemi.color.set(K[2]);
    invalidate();
  }
  sky(); setInterval(sky, 5 * 60 * 1000);
  const lamp = new THREE.SpotLight("#ffc77a", 14, 4.5, 0.95, 0.65, 1.6);
  lamp.castShadow = true; lamp.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024);
  lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.015; lamp.shadow.radius = 5;
  const glow = new THREE.PointLight("#ffb766", 1.6, 3.2, 1.6);
  scene.add(lamp, lamp.target, glow);
  const fill = new THREE.PointLight("#ffd9a8", 1.1, 6, 1.4); fill.position.set(0.3, 2.2, 1.2); scene.add(fill);

  // ---------- the bookcase (built to fit the books) ----------
  const BK = { x: -0.55, d: 0.34, side: 0.03, top: 0.04, plinth: 0.09, plank: 0.025, rowH: 0.32, pad: 0.02 };
  const caseG = new THREE.Group(); scene.add(caseG);
  const booksG = new THREE.Group(); scene.add(booksG);
  const BOOKS = new Map();       // code → mesh
  const SLOTS = new Map();       // code → {pos, rot}
  let caseW = 1.8, caseH = 2.1, built = "";

  const bookDims = (x) => {     // same rules as app.js dims(): thickness from pages, height from page height
    const n = x.p ? x.p[0] : 40, hp = x.p ? x.p[2] : 700, hh = api.hash(x.c);
    const t = (10 + Math.sqrt(n) * 3.4) * 0.00105;
    const h = (118 + (api.clamp(hp, 380, 860) - 380) / 480 * 72 + ((hh >>> 11) % 9) - 4) * 0.00135;
    return { t, h, d: Math.min(0.25, h * 0.72) };
  };
  const clothImg = new Image(); clothImg.src = "assets/tex/cloth.jpg";
  const clothReady = new Promise((r) => { clothImg.onload = r; clothImg.onerror = r; });
  const COVER = new Map();
  const coverMat = (col) => {
    if (!COVER.has(col)) COVER.set(col, new THREE.MeshStandardMaterial({ color: col, map: texture("assets/tex/cloth.jpg", { srgb: true }), roughness: 0.82 }));
    return COVER.get(col);
  };
  const pagesMat = (() => {
    const c = document.createElement("canvas"); c.width = 8; c.height = 64;
    const x = c.getContext("2d"); x.fillStyle = "#e8dcbf"; x.fillRect(0, 0, 8, 64);
    for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(120,95,60,${0.08 + (i % 6) * 0.02})`; x.fillRect(0, i, 8, 1); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  })();

  function spineTexture(x, t, h) {
    const H = 512, W = Math.max(16, Math.round(H * t / h));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), [bg, ink] = api.COL[x.c] || ["#6e2a26", "#d9b86a"];
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (clothImg.naturalWidth) { g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.6; g.drawImage(clothImg, 0, 0, 256, 256, 0, 0, W * 3, H); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
    const sh = g.createLinearGradient(0, 0, W, 0);
    sh.addColorStop(0, "rgba(0,0,0,.45)"); sh.addColorStop(0.25, "rgba(255,255,255,.12)"); sh.addColorStop(0.55, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.5)");
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
    const v = (api.hash(x.c) >>> 7) % 3;
    g.strokeStyle = ink; g.globalAlpha = 0.75; g.lineWidth = 2;
    for (const y of [26, 34, H - 34, H - 26]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.globalAlpha = 1;
    const fs = Math.max(9, Math.min(W * 0.55, 34));
    let title = api.short(x.o);
    g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2);
    g.font = `600 ${fs}px "EB Garamond", Georgia, serif`;
    const maxL = H - 120;
    while (g.measureText(title).width > maxL && title.length > 4) title = title.slice(0, -2).trimEnd() + "…";
    const tw = g.measureText(title).width;
    if (v === 1) { g.fillStyle = "rgba(0,0,0,.36)"; g.fillRect(-tw / 2 - 10, -fs * 0.62, tw + 20, fs * 1.24); }
    if (v === 2) { g.fillStyle = "#e8dcc0"; g.fillRect(-tw / 2 - 10, -fs * 0.62, tw + 20, fs * 1.24); }
    g.fillStyle = v === 2 ? "#2a2018" : ink; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(title, 0, fs * 0.05);
    g.restore();
    if (W >= 26) { g.fillStyle = ink; g.globalAlpha = 0.85; g.font = `600 ${Math.min(16, W * 0.32)}px "EB Garamond", serif`; g.textAlign = "center"; g.fillText(x.c, W / 2, 62); g.globalAlpha = 1; }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    return tx;
  }

  function makeBook(x) {
    const { t, h, d } = bookDims(x), [bg] = api.COL[x.c] || ["#6e2a26"];
    const g = new THREE.BoxGeometry(t, h, d); g.translate(0, h / 2, -d / 2);   // origin: bottom of the spine
    // regroup the six faces into three draw calls (covers → material 0, edges → 2, spine → 4); indices stay 0..5
    { const idx = g.index.array, per = idx.length / 6, out = new idx.constructor(idx.length); let o = 0;
      for (const f of [0, 1, 2, 3, 5, 4]) { out.set(idx.subarray(f * per, (f + 1) * per), o); o += per; }
      g.setIndex(new THREE.BufferAttribute(out, 1)); g.clearGroups();
      g.addGroup(0, 2 * per, 0); g.addGroup(2 * per, 3 * per, 2); g.addGroup(5 * per, per, 4); }
    const cover = coverMat(bg);
    const spineM = new THREE.MeshStandardMaterial({ map: spineTexture(x, t, h), roughness: 0.75, metalness: 0.05 });
    const m = new THREE.Mesh(g, [cover, cover, pagesMat, pagesMat, spineM, pagesMat]);
    m.castShadow = m.receiveShadow = true;
    m.userData = { book: x.c, t, h, d };
    return m;
  }

  function buildCase() {
    const order = api.ORDER || [];
    const key = order.map((x) => (x ? x.c : "|")).join(",");
    if (key === built && BOOKS.size) return;
    built = key;
    for (const m of BOOKS.values()) { m.material[4].map.dispose(); m.material[4].dispose(); m.geometry.dispose(); }
    BOOKS.clear(); SLOTS.clear(); booksG.clear(); caseG.clear();
    // inner width so the books fill five or six shelves
    let sum = 0; for (const x of order) sum += x ? bookDims(x).t + 0.002 : 0.03;
    const inner = api.clamp(sum / 4.8 + 0.06, 1.2, 1.9);
    const rows = []; let row = [], used = 0;
    for (const x of order) {
      if (x === null && !row.length) continue;
      const w = (x ? bookDims(x).t : 0.026) + 0.002;
      if (used + w > inner - 2 * BK.pad && row.length) { rows.push(row); row = []; used = 0; if (x === null) continue; }
      row.push(x); used += w;
    }
    if (row.length) rows.push(row);
    while (rows.length < 5) rows.push([]);
    caseW = inner + 2 * BK.side;
    caseH = BK.plinth + rows.length * BK.rowH + BK.top;
    const X = BK.x, Z0 = BZ + 0.005, ZC = Z0 + BK.d / 2;
    caseG.add(box(BK.side, caseH, BK.d, walnut, X - caseW / 2 + BK.side / 2, caseH / 2, ZC));
    caseG.add(box(BK.side, caseH, BK.d, walnut, X + caseW / 2 - BK.side / 2, caseH / 2, ZC));
    caseG.add(box(caseW + 0.05, BK.top, BK.d + 0.03, walnut, X, caseH - BK.top / 2, ZC + 0.012));
    caseG.add(box(caseW + 0.02, 0.025, BK.d + 0.02, walnut, X, caseH + 0.0125, ZC + 0.01));          // cornice
    caseG.add(box(caseW, BK.plinth, BK.d, walnutDark, X, BK.plinth / 2, ZC + 0.008));
    caseG.add(box(inner, caseH - BK.plinth - BK.top, 0.012, walnutDark, X, (caseH + BK.plinth - BK.top) / 2, Z0 + 0.006));
    rows.forEach((r, i) => {
      const y0 = caseH - BK.top - (i + 1) * BK.rowH;     // shelf surface
      if (i < rows.length - 1) caseG.add(box(inner, BK.plank, BK.d - 0.015, walnut, X, y0 - BK.plank / 2 + BK.plank, ZC + 0.005));
      const top = i < rows.length - 1 ? y0 + BK.plank : BK.plinth;
      let cx = X - inner / 2 + BK.pad;
      for (const x of r) {
        if (!x) {    // bookend
          const be = box(0.008, 0.11, 0.12, new THREE.MeshStandardMaterial({ color: "#2a2826", metalness: 0.7, roughness: 0.4 }), cx + 0.01, top + 0.055, Z0 + BK.d - 0.1);
          caseG.add(be); cx += 0.028; continue;
        }
        const { t } = bookDims(x), m = makeBook(x);
        const pos = new THREE.Vector3(cx + t / 2, top, Z0 + BK.d - 0.012);
        m.position.copy(pos); SLOTS.set(x.c, { pos: pos.clone(), rot: new THREE.Euler() });
        if (api.READING && api.READING.c === x.c) toMatPose(m);
        booksG.add(m); BOOKS.set(x.c, m);
        cx += t + 0.002;
      }
    });
    caseG.traverse((o) => { if (o.isMesh) o.userData.station = "bookcase"; });
    blob(X, 0, ZC + 0.05, caseW + 0.25, BK.d + 0.3, 0.9);
    addObstacle(new THREE.Box3(new THREE.Vector3(X - caseW / 2, 0, BZ), new THREE.Vector3(X + caseW / 2, caseH, Z0 + BK.d)));
    anchors.bookcaseTop.position.set(X, caseH + 0.025, ZC);
    placeWall();
    stations.bookcase = fitStation(new THREE.Vector3(X, caseH / 2 + 0.05, ZC), caseW + 0.1, caseH + 0.1, 0, Math.PI / 2 - 0.04);
    renderer.shadowMap.needsUpdate = true;
    api.emit("books3d", {});
    invalidate();
  }

  // ---------- furniture (Poly Haven, CC0) ----------
  const DESK = { x: 1.02, z: BZ + 0.4, top: 0.8, w: 1.13, d: 0.7 };
  const SIDE = { x: -2.0, z: -1.25, top: 0.55 };
  const anchors = {
    bookcaseTop: new THREE.Object3D(), deskLeft: new THREE.Object3D(), deskRight: new THREE.Object3D(), deskCenter: new THREE.Object3D(),
    windowWall: new THREE.Object3D(), floorCorner: new THREE.Object3D(), wallRight: new THREE.Object3D(), sideTable: new THREE.Object3D(),
    wallAboveDesk: new THREE.Object3D(),
  };
  for (const a of Object.values(anchors)) scene.add(a);
  anchors.windowWall.position.set(-RX, HOLE.y, HOLE.z); anchors.windowWall.rotation.y = Math.PI / 2;
  anchors.floorCorner.position.set(RX - 0.45, 0, BZ + 0.45);
  anchors.wallRight.position.set(RX - 0.01, 1.5, -0.6); anchors.wallRight.rotation.y = -Math.PI / 2;
  anchors.wallAboveDesk.position.set(DESK.x, 1.55, BZ + 0.01);
  const setDesk = () => {
    anchors.deskCenter.position.set(DESK.x, DESK.top, DESK.z + 0.04);
    anchors.deskLeft.position.set(DESK.x - DESK.w * 0.36, DESK.top, DESK.z + 0.02);
    anchors.deskRight.position.set(DESK.x + DESK.w * 0.2, DESK.top, DESK.z + 0.02);
    anchors.sideTable.position.set(SIDE.x, SIDE.top, SIDE.z);
  };
  setDesk();
  const deskHit = new THREE.Mesh(new THREE.BoxGeometry(DESK.w, 0.05, DESK.d), new THREE.MeshBasicMaterial({ visible: false }));
  deskHit.userData.station = "desk"; deskHit.userData.desk = true; scene.add(deskHit);
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.006, 0.34), leatherM);
  matMesh.receiveShadow = true; matMesh.userData.station = "desk"; matMesh.userData.desk = true; scene.add(matMesh);
  const sideHit = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 16), new THREE.MeshBasicMaterial({ visible: false }));
  sideHit.userData.station = "side"; scene.add(sideHit);

  function layoutDesk() {
    deskHit.position.set(DESK.x, DESK.top - 0.02, DESK.z);
    matMesh.position.set(DESK.x - 0.04, DESK.top + 0.003, DESK.z + 0.04);
    sideHit.position.set(SIDE.x, SIDE.top / 2, SIDE.z);
    setDesk(); placeDeskDom();
    stations.desk = fitStation(new THREE.Vector3(DESK.x, DESK.top, DESK.z + 0.02), DESK.w + 0.1, 0.55, 0, 0.92);
    stations.side = fitStation(new THREE.Vector3(SIDE.x + 0.05, SIDE.top, SIDE.z), 0.9, 0.6, 0.55, 0.95);
  }
  const furniture = Promise.all([
    loadGLTF(A + "models/wooden_table_02.glb").then((o) => {
      const b = place(o, { x: DESK.x, z: DESK.z, w: DESK.w }); scene.add(o);
      DESK.top = b.max.y; DESK.d = b.max.z - b.min.z; DESK.z = (b.max.z + b.min.z) / 2;
      blob(DESK.x, 0, DESK.z, DESK.w + 0.3, DESK.d + 0.3, 0.8); addObstacle(o);
      o.traverse((m) => { m.userData.station = "desk"; m.userData.desk = true; });
    }),
    loadGLTF(A + "models/dining_chair_02.glb").then((o) => {
      place(o, { x: DESK.x - 0.05, z: DESK.z + 0.42, h: 0.97, ry: Math.PI + 0.12 }); scene.add(o);   // pushed in under the desk, out of the way
      blob(DESK.x - 0.05, 0, DESK.z + 0.42, 0.6, 0.6, 0.75); addObstacle(o);
      o.traverse((m) => { m.userData.station = "desk"; });
    }),
    loadGLTF(A + "models/side_table_01.glb").then((o) => {
      const b = place(o, { x: SIDE.x, z: SIDE.z, h: 0.56, ry: 0.3 }); scene.add(o);
      SIDE.top = b.max.y; blob(SIDE.x, 0, SIDE.z, 0.7, 0.7, 0.8); addObstacle(o);
      o.traverse((m) => { m.userData.station = "side"; });
    }),
    loadGLTF(A + "models/ArmChair_01.glb").then((o) => {
      place(o, { x: -1.85, z: -0.25, h: 1.0, ry: Math.PI / 2 + 0.35 }); scene.add(o);
      blob(-1.85, 0, -0.25, 1.05, 1.05, 0.8); addObstacle(o);
      o.traverse((m) => { m.userData.station = "side"; });
    }),
  ]).then(async () => {
    layoutDesk();
    const o = await loadGLTF(A + "models/desk_lamp_arm_01.glb");
    const b = place(o, { x: DESK.x + DESK.w * 0.38, y: DESK.top, z: DESK.z - 0.12, h: 0.5, ry: -Math.PI / 2 - 0.5 }); scene.add(o);
    blob(DESK.x + DESK.w * 0.38, DESK.top, DESK.z - 0.1, 0.3, 0.22, 0.7);
    const head = new THREE.Vector3(DESK.x + DESK.w * 0.22, b.max.y - 0.06, DESK.z - 0.02);
    lamp.position.copy(head); lamp.target.position.set(DESK.x - 0.05, DESK.top, DESK.z + 0.06);
    glow.position.copy(head).add(new THREE.Vector3(0, -0.05, 0.05));
    o.traverse((m) => { m.userData.station = "desk"; m.userData.desk = true; });
    // tap the lamp: switch it off / on (remembered)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: "#fff2c8", toneMapped: false }));
    bulb.position.copy(head).add(new THREE.Vector3(0, -0.02, 0.02)); scene.add(bulb);
    const setLamp = (on) => { lamp.visible = glow.visible = bulb.visible = on; try { localStorage.setItem("lamp3d", on ? "1" : "0"); } catch (e) { /* full */ } invalidate(true); };
    setLamp(localStorage.getItem("lamp3d") !== "0");
    PICK.set(o, { tap() { setLamp(!lamp.visible); } });
  }).catch((e) => console.warn("3d furniture", e)).finally(() => { layoutDesk(); renderer.shadowMap.needsUpdate = true; invalidate(); });

  // ---------- DOM surfaces (CSS3D): features keep drawing into the same elements ----------
  const PX = 0.001;   // metres per CSS pixel on 3D surfaces
  const mounted = [];
  function mount(el, { at = null, w = 300, h = 200, size = null, flat = false } = {}) {
    el.style.width = w + "px"; el.style.height = h + "px";
    el.classList.add("m3d");
    const o = new CSS3DObject(el);
    o.scale.setScalar(size ? size / w : PX);
    if (flat) o.rotation.x = -Math.PI / 2;
    (at || scene).add(o);
    mounted.push(o);
    invalidate();
    return o;
  }
  const wallEl = document.getElementById("wall");
  const wallObj = mount(wallEl, { w: 1120, h: 250 });
  wallObj.userData.off = true;    // its window, chess and cork are real 3D objects now (props3d.js)
  const WALLW = 2.3;
  function placeWall() {
    const k = WALLW / 1120, h = 250 * k;
    wallObj.scale.setScalar(k);
    wallObj.position.set(BK.x + 0.15, Math.min(RH - 0.06 - h / 2, caseH + 0.1 + h / 2), BZ + 0.012);
  }
  const deskEl = document.getElementById("desk"), matEl = deskEl.querySelector(".mat"), mesaEl = document.getElementById("mesa");
  const slotL = deskEl.querySelector('[data-slot="desk-l"]'), slotR = deskEl.querySelector('[data-slot="desk-r"]');
  // features that looked the mat up inside #desk find a stand-in; app.js keeps the real one
  const stand = document.createElement("div"); stand.className = "mat stand"; deskEl.prepend(stand);
  const matObj = mount(matEl, { w: 500, h: 340, flat: true });
  const mesaObj = mount(mesaEl, { w: 400, h: 400, flat: true });
  const lObj = mount(slotL, { w: 300, h: 220, flat: true });
  const rObj = mount(slotR, { w: 260, h: 220, flat: true });
  const deskObj = mount(deskEl, { w: 1100, h: 150 });
  function placeDeskDom() {
    matObj.position.set(DESK.x - 0.04, DESK.top + 0.007, DESK.z + 0.04);
    mesaObj.position.set(SIDE.x, SIDE.top + 0.004, SIDE.z); mesaObj.scale.setScalar(0.42 / 400);
    lObj.position.set(DESK.x - DESK.w * 0.36, DESK.top + 0.004, DESK.z + 0.03);
    rObj.position.set(DESK.x + DESK.w * 0.2, DESK.top + 0.004, DESK.z + 0.07);
    deskObj.scale.setScalar((DESK.w - 0.1) / 1100);
    deskObj.position.set(DESK.x, DESK.top - 0.023, DESK.z + DESK.d / 2 + 0.004);
    api.emit("desk3d", {});
  }

  // ---------- camera: you stand in the centre of the room. Drag looks around (360°, up/down), wheel/pinch zooms
  // (FOV). Nothing moves you by itself. On a computer WASD/arrows walk (you stay where you stop), R or Home goes back
  // to the centre; phones never walk. Stations stay as data only (other code may read them).
  function fitStation(target, w, h, theta, phi) {
    const a = camera.aspect, tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const r = Math.max(h / 2 / tv, w / 2 / (tv * a)) * 1.06;
    return { target: target.clone(), theta, phi, r };
  }
  const EYE = 1.6, CENTRE = { x: 0.1, z: 0.75, yaw: 0, pitch: -0.1 }   // back of the room: nothing stands between you and the room;
  const ME = { ...CENTRE, eye: EYE, fov: innerWidth < innerHeight ? 72 : 60 };
  const ROOMR = 0.28;   // the body's radius for collisions
  (() => { const v = api.keep("view3d3", null); if (v && [v.x, v.z, v.yaw, v.pitch, v.fov, v.eye].every(isFinite)) Object.assign(ME, v); })();
  if (matchMedia("(pointer:coarse)").matches) Object.assign(ME, { x: CENTRE.x, z: CENTRE.z, eye: EYE });
  function setFov() { camera.fov = ME.fov; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  setFov();
  stations.home = () => fitStation(new THREE.Vector3(0.0, 1.15, -1.5), 4.2, 2.5, 0, 1.47);
  stations.window = () => fitStation(anchors.windowWall.position.clone(), 1.2, 1.4, Math.PI / 2, Math.PI / 2);
  const stationOf = (n) => { const s = stations[n]; return typeof s === "function" ? s() : s; };
  // obstacles: boxes on the floor (x/z) the body cannot enter
  const OBST = [];
  function addObstacle(o, pad = 0) {
    const b = o.isBox3 ? o.clone() : new THREE.Box3().setFromObject(o);
    if (b.isEmpty() || b.min.y > 1.4) return;
    OBST.push({ x0: b.min.x - pad, x1: b.max.x + pad, z0: b.min.z - pad, z1: b.max.z + pad });
  }
  function collide(x, z) {
    x = THREE.MathUtils.clamp(x, -RX + ROOMR, RX - ROOMR); z = THREE.MathUtils.clamp(z, BZ + ROOMR, FZ - ROOMR);
    for (let k = 0; k < 2; k++) for (const o of OBST) {
      const cx = THREE.MathUtils.clamp(x, o.x0, o.x1), cz = THREE.MathUtils.clamp(z, o.z0, o.z1);
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= ROOMR) continue;
      if (d > 1e-5) { x = cx + dx / d * ROOMR; z = cz + dz / d * ROOMR; }
      else {   // inside the box: out by the nearest side
        const m = [[x - o.x0, -1, 0], [o.x1 - x, 1, 0], [z - o.z0, 0, -1], [o.z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        if (m[1]) x = m[1] < 0 ? o.x0 - ROOMR : o.x1 + ROOMR; else z = m[2] < 0 ? o.z0 - ROOMR : o.z1 + ROOMR;
      }
    }
    return [THREE.MathUtils.clamp(x, -RX + ROOMR, RX - ROOMR), THREE.MathUtils.clamp(z, BZ + ROOMR, FZ - ROOMR)];
  }
  let saveT = 0;
  const saveView = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem("view3d3", JSON.stringify(ME)); } catch (e) { /* full */ } }, 400); };
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
  function applyCam() {
    camera.position.set(ME.x, ME.eye, ME.z);
    camera.rotation.set(ME.pitch, ME.yaw, 0, "YXZ");
    if (Math.abs(camera.fov - ME.fov) > 0.01) setFov();
    camera.updateMatrixWorld(); scene.updateMatrixWorld();
    camera.getWorldDirection(camDir);
    for (const o of mounted) {     // CSS objects behind the camera would be drawn mirrored: hide them
      if (o.userData.off) { o.visible = false; continue; }
      o.getWorldPosition(tmp); tmp.sub(camera.position);
      o.visible = tmp.dot(camDir) > 0.05 && sane(o);
    }
  }
  // a CSS3D plane with a corner behind (or nearly at) the camera is drawn huge and skewed: hide it then
  const cv4 = new THREE.Vector3();
  function sane(o) {
    const w = parseFloat(o.element.style.width) || 0, h = parseFloat(o.element.style.height) || 0;
    for (const [x, y] of [[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2]]) {
      cv4.set(x, y, 0).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (cv4.z > -0.15) return false;
      cv4.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(cv4.x) > 3 || Math.abs(cv4.y) > 3) return false;
    }
    return true;
  }
  const KEYS = new Set();
  const VEL = { x: 0, z: 0 };
  let lastT = 0;
  function stepWalk(now) {
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
    let ix = 0, iz = 0;
    if (KEYS.has("w") || KEYS.has("arrowup")) iz -= 1;
    if (KEYS.has("s") || KEYS.has("arrowdown")) iz += 1;
    if (KEYS.has("a") || KEYS.has("arrowleft")) ix -= 1;
    if (KEYS.has("d") || KEYS.has("arrowright")) ix += 1;
    const run = KEYS.has("shift") ? 2.6 : 1.4;
    let tx = 0, tz = 0;
    if (ix || iz) {
      const l = Math.hypot(ix, iz), sy = Math.sin(ME.yaw), cy = Math.cos(ME.yaw);
      tx = (ix * cy + iz * sy) / l * run; tz = (-ix * sy + iz * cy) / l * run;
    }
    const a = 1 - Math.exp(-dt * 9);          // smooth acceleration and stop
    VEL.x += (tx - VEL.x) * a; VEL.z += (tz - VEL.z) * a;
    const eyeT = KEYS.has("c") || KEYS.has("q") ? 0.95 : KEYS.has("e") ? 1.75 : EYE;
    ME.eye += (eyeT - ME.eye) * a;
    let busy = Math.abs(eyeT - ME.eye) > 0.003;
    if (Math.abs(VEL.x) + Math.abs(VEL.z) > 0.002) {
      [ME.x, ME.z] = collide(ME.x + VEL.x * dt, ME.z + VEL.z * dt);
      saveView(); busy = true;
    } else VEL.x = VEL.z = 0;
    busy = busy || KEYS.size > 0;
    if (!busy) lastT = 0;
    return busy;
  }
  const CUR = "free";
  // kept for other code: the camera never moves by itself any more, so this does nothing
  function flyTo() {}
  const typing = (e) => e.target && e.target.closest && e.target.closest("input, textarea, [contenteditable]");
  const WALK = new Set(["w", "a", "s", "d", "q", "e", "c", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
  // a full-screen view (book, side table, a feature's view) is open: keys belong to it
  const VIEWS_OPEN = () => !!(history.state && (history.state.view || history.state.side || history.state.read));
  addEventListener("keydown", (e) => {
    if (typing(e) || VIEWS_OPEN() || api.READING || api.SIDE) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "r" || k === "home") { Object.assign(ME, CENTRE, { eye: EYE }); VEL.x = VEL.z = 0; saveView(); invalidate(); return; }
    if (!WALK.has(k)) return;
    if (k.startsWith("arrow")) e.preventDefault();
    KEYS.add(k); invalidate();
  });
  addEventListener("keyup", (e) => { KEYS.delete(e.key.toLowerCase()); invalidate(); });
  addEventListener("blur", () => KEYS.clear());

  // ---------- render on demand ----------
  function invalidate(shadows) { if (shadows) renderer.shadowMap.needsUpdate = true; dirty = true; if (!raf) raf = requestAnimationFrame(loop); }
  const hidden = () => document.hidden || document.body.classList.contains("deep") || document.body.classList.contains("sidedeep");
  function loop(now) {
    raf = 0;
    if (hidden()) { if (FRAME.size || KEYS.size || ANIM.size) setTimeout(() => invalidate(), 400); return; }
    const flying = stepWalk(now);
    const anim = stepAnims(now);
    for (const f of FRAME) { try { f(now); } catch (e) { console.error(e); FRAME.delete(f); } }
    applyCam();
    const t0 = performance.now();
    renderer.render(scene, camera);
    css.render(scene, camera);
    adapt(performance.now() - t0, now);
    dirty = false;
    if (flying || anim || FRAME.size) raf = requestAnimationFrame(loop);
  }
  // adaptive resolution: slow frames drop the pixel ratio (down to 0.75), quick ones raise it back to the cap
  const PRMAX = Math.min(devicePixelRatio || 1, small ? 1 : 1.5);
  let PR = PRMAX, slow = 0, quick = 0, lastF = 0;
  function adapt(cost, now) {
    const gap = lastF ? now - lastF : 16; lastF = now;
    const ms = Math.max(cost, gap > 60 ? 0 : gap);      // a frame after an idle pause says nothing
    if (ms > 20) { slow++; quick = 0; } else if (ms < 12) { quick++; slow = 0; } else { slow = quick = 0; }
    let to = PR;
    if (slow >= 4 && PR > 0.6) to = Math.max(0.6, PR - 0.2);
    if (quick >= 90 && PR < PRMAX) to = Math.min(PRMAX, PR + 0.25);
    if (to !== PR) { PR = to; slow = quick = 0; renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight); dirty = true; }
  }
  function animate(obj, to, dur = 600, done) {
    const a = { obj, t0: performance.now(), dur, done, fp: obj.position.clone(), fq: obj.quaternion.clone(),
      tp: to.pos.clone(), tq: new THREE.Quaternion().setFromEuler(to.rot), lift: to.lift || 0 };
    for (const b of ANIM) if (b.obj === obj) ANIM.delete(b);
    ANIM.add(a); invalidate();
  }
  function stepAnims(now) {
    if (!ANIM.size) return false;
    for (const a of ANIM) {
      const k = Math.min(1, (now - a.t0) / a.dur), e = ease(k);
      a.obj.position.lerpVectors(a.fp, a.tp, e); a.obj.position.y += Math.sin(Math.PI * e) * a.lift;
      a.obj.quaternion.slerpQuaternions(a.fq, a.tq, e);
      if (k >= 1) { ANIM.delete(a); renderer.shadowMap.needsUpdate = true; if (a.done) try { a.done(); } catch (err) { console.error(err); } }
    }
    return true;
  }

  // ---------- picking, orbit, books ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const PICK = new Map();     // object → {tap, drag, hover}
  function rayAt(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray; }
  function hitAt(x, y) {
    rayAt(x, y);
    const objs = [booksG, caseG, deskHit, matMesh, sideHit, ...PICK.keys()];
    scene.traverse((o) => { if (o.userData && o.userData.station && o.isMesh && !objs.includes(o)) objs.push(o); });
    const hits = ray.intersectObjects(objs, true).filter((h) => h.object.visible !== false && !(DR && DR.mesh === h.object));
    return hits[0] || null;
  }
  const pickOf = (o) => { for (let p = o; p; p = p.parent) if (PICK.has(p)) return { obj: p, h: PICK.get(p) }; return null; };
  const bookOf = (o) => (o && o.userData && o.userData.book ? o : null);
  const stationOfHit = (o) => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.station) return p.userData.station; return null; };
  const deskOfHit = (o) => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.desk) return true; return false; };

  function screenRect(obj) {
    const b = new THREE.Box3().setFromObject(obj), v = new THREE.Vector3();
    let l = 1e9, t = 1e9, r = -1e9, btm = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); btm = Math.max(btm, y);
    }
    return { left: l, top: t, right: r, bottom: btm, width: r - l, height: btm - t, x: l, y: t };
  }

  const P = new Map();   // active pointers
  let G0 = null, DR = null, CARD = null, HOV = null;
  const reading = () => !!api.READING || api.BUSY || api.SIDE;
  function cardFor(m) { CARD = m.userData.book; api.card.show(CARD, screenRect(m)); }
  function cardOff() { if (CARD) { CARD = null; api.card.hide(); } }
  function setHover(m) {
    if (HOV === m) return;
    if (HOV && !DR) { const s = SLOTS.get(HOV.userData.book); if (s && !ANIM.size) { HOV.position.copy(s.pos); } }
    HOV = m;
    if (m) { const s = SLOTS.get(m.userData.book); if (s) m.position.set(s.pos.x, s.pos.y + 0.012, s.pos.z + 0.02); }
    invalidate();
  }

  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    if (reading()) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (P.size === 2) { const [a, b] = [...P.values()]; G0 = { pinch: Math.hypot(a.x - b.x, a.y - b.y), fov: ME.fov }; clearTimeout(DR && DR.timer); if (DR && !DR.lifted) DR = null; return; }
    const h = hitAt(e.clientX, e.clientY);
    const touch = e.pointerType !== "mouse";
    G0 = { x: e.clientX, y: e.clientY, yaw: ME.yaw, pitch: ME.pitch, moved: false, hit: h, touch, t: performance.now() };
    const pk = h && pickOf(h.object);
    if (pk && pk.h.drag) { DR = { pick: pk, id: e.pointerId }; pk.h.drag("start", { ray: rayAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY, hit: h, e }); return; }
    const m = h && bookOf(h.object);
    if (m && api.BY[m.userData.book] && !(api.READING && api.READING.c === m.userData.book)) {
      DR = { mesh: m, id: e.pointerId, lifted: false, touch };
      if (touch) DR.timer = setTimeout(() => { if (DR && !DR.lifted && !G0.moved) liftBook(e.clientX, e.clientY); }, 230);
    }
  });
  addEventListener("pointermove", (e) => {
    if (!P.has(e.pointerId)) {
      if (e.pointerType === "mouse" && !reading() && e.target === cv) {
        const h = hitAt(e.clientX, e.clientY), m = h && bookOf(h.object);
        setHover(m); cv.style.cursor = m || (h && (pickOf(h.object) || stationOfHit(h.object))) ? "pointer" : "grab";
        if (m && CARD !== m.userData.book) cardFor(m); else if (!m && CARD) cardOff();
      }
      return;
    }
    const p = P.get(e.pointerId); p.x = e.clientX; p.y = e.clientY;
    if (P.size === 2 && G0 && G0.pinch) {
      const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      ME.fov = THREE.MathUtils.clamp(G0.fov * G0.pinch / Math.max(20, d), 25, 75);
      saveView(); invalidate(); return;
    }
    if (!G0) return;
    const dx = e.clientX - G0.x, dy = e.clientY - G0.y, dist = Math.hypot(dx, dy);
    if (DR && DR.pick) { DR.pick.h.drag("move", { ray: rayAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY, e }); invalidate(); return; }
    if (DR && DR.mesh && !DR.lifted) {
      // pulling a spine down (or any drag with the mouse) takes the book out
      if (!DR.touch ? dist > 5 : dist > 10 && dy > Math.abs(dx) * 1.3) { clearTimeout(DR.timer); liftBook(e.clientX, e.clientY); }
      else if (DR.touch && dist > 10) { clearTimeout(DR.timer); DR = null; }
    }
    if (DR && DR.lifted) { moveBook(e.clientX, e.clientY); return; }
    if (dist > 4) G0.moved = true;
    if (G0.moved) {
      cardOff();
      const k = 2.6 / Math.max(innerHeight, 400);
      // grab the world: the room follows the hand; scaled by the zoom so it feels the same at any FOV
      const kk = k * 1.1 * ME.fov / 60;
      ME.yaw = G0.yaw + dx * kk;
      ME.pitch = THREE.MathUtils.clamp(G0.pitch + dy * kk, -1.4, 1.4);
      saveView();
      invalidate();
    }
  });
  function endPointer(e, cancel) {
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId);
    if (P.size) { G0 = null; return; }
    const g = G0; G0 = null;
    const d = DR; DR = null;
    if (d && d.pick) { d.pick.h.drag(cancel ? "cancel" : "end", { ray: rayAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY, e }); invalidate(); return; }
    if (d && d.mesh) clearTimeout(d.timer);
    if (d && d.lifted) { dropBook(d, e.clientX, e.clientY, cancel); return; }
    if (!g || g.moved || cancel) return;
    const h = g.hit;
    if (!h) { cardOff(); return; }
    const pk = pickOf(h.object);
    if (pk && pk.h.tap) { try { pk.h.tap(h, e); } catch (err) { console.error(err); } invalidate(); return; }
    const m = bookOf(h.object);
    if (m) {
      if (CARD === m.userData.book && g.touch) { cardOff(); return; }
      cardFor(m); return;
    }
    cardOff();
    const s = stationOfHit(h.object);
    if (s === "side") { openSide(); return; }
  }
  addEventListener("pointerup", (e) => endPointer(e, false));
  addEventListener("pointercancel", (e) => endPointer(e, true));
  cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !P.size) { setHover(null); cardOff(); } });
  cv.addEventListener("wheel", (e) => {
    if (reading()) return;
    e.preventDefault();
    ME.fov = THREE.MathUtils.clamp(ME.fov * Math.exp(e.deltaY * 0.0012), 25, 75); saveView(); cardOff(); invalidate();
  }, { passive: false });

  function openSide() {
    // app.js opens the side table from the (invisible) hit area over the 3D table
    mesaEl.click();
  }

  // a held book floats in front of the camera and follows the finger
  const dragPlane = new THREE.Plane();
  // while a book is held (computer), the desk lights up: a warm glow over it, stronger when the book is over it
  const deskGlow = new THREE.PointLight("#ffcf8a", 0, 1.9, 1.6); scene.add(deskGlow);
  let glowTo = 0, glowRaf = 0;
  function deskShine(to) {
    glowTo = to; if (glowRaf) return;
    const step = () => {
      deskGlow.intensity += (glowTo - deskGlow.intensity) * 0.25;
      if (Math.abs(glowTo - deskGlow.intensity) < 0.02) { deskGlow.intensity = glowTo; glowRaf = 0; } else glowRaf = requestAnimationFrame(step);
      invalidate();
    };
    glowRaf = requestAnimationFrame(step);
  }
  function liftBook(x, y) {
    const d = DR; if (!d || d.lifted) return;
    d.lifted = true; cardOff(); setHover(null);
    const m = d.mesh;
    for (const a of ANIM) if (a.obj === m) ANIM.delete(a);
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const p = m.getWorldPosition(new THREE.Vector3()).addScaledVector(dir, -0.25);
    dragPlane.setFromNormalAndCoplanarPoint(dir.clone().negate(), p);
    d.q = m.quaternion.clone();
    api.shelf.busy(m.userData.book, true);
    if (!d.touch) { deskGlow.position.set(DESK.x, DESK.top + 0.55, DESK.z + 0.1); deskShine(1.6); }
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) { /* not allowed */ }
    moveBook(x, y);
  }
  function overDesk(x, y) {
    if (y > innerHeight * 0.88) return true;      // pulled to the bottom of the screen = towards the desk
    rayAt(x, y);
    const hs = ray.intersectObjects([deskHit, matMesh], true);
    return hs.length > 0;
  }
  function moveBook(x, y) {
    const d = DR, m = d.mesh, r = rayAt(x, y), p = new THREE.Vector3();
    if (!r.ray.intersectPlane(dragPlane, p)) return;
    p.y -= m.userData.h * 0.5;
    m.position.copy(p);
    const tilt = THREE.MathUtils.clamp((x - (d.lx ?? x)) * 0.02, -0.4, 0.4);
    d.lx = x;
    m.rotation.set(0.1, 0, (m.rotation.z * 0.8) + tilt * 0.2);
    if (d.touch) { invalidate(); return; }
    const hot = overDesk(x, y);
    leatherM.emissiveIntensity = hot ? 0.6 : 0.2;
    deskShine(hot ? 4.5 : 1.6);
    invalidate();
  }
  function matPose(m) {
    const { t, h, d } = m.userData;
    return { pos: new THREE.Vector3(DESK.x - 0.04 + h / 2, DESK.top + 0.006 + t / 2 + 0.002, DESK.z + 0.04 - d / 2 + 0.02),
      rot: new THREE.Euler(0, 0, Math.PI / 2, "XYZ"), lift: 0.06 };
  }
  // the book lies on the mat, cover up, spine towards the reader
  function toMatPose(m) { const p = matPose(m); m.position.copy(p.pos); m.rotation.copy(p.rot); }
  function home(m, dur = 650) {
    const s = SLOTS.get(m.userData.book); if (!s) return;
    animate(m, { pos: s.pos, rot: s.rot, lift: 0.08 }, dur, () => { api.shelf.busy(m.userData.book, false); invalidate(true); });
  }
  function dropBook(d, x, y, cancel) {
    const m = d.mesh, c = m.userData.book;
    leatherM.emissiveIntensity = 0; deskShine(0);
    if (!cancel && (d.touch || overDesk(x, y)) && !reading() && api.BY[c]) {
      animate(m, matPose(m), 420, () => { api.openBook(api.BY[c]); });
    } else home(m, 450);
  }
  api.on("open", ({ x }) => { const m = x && BOOKS.get(x.c); if (m && !ANIM.size) { toMatPose(m); invalidate(true); } });
  api.on("close", () => { document.body.classList.remove("sidedeep"); invalidate(); });
  api.on("closed", ({ x }) => { const m = x && BOOKS.get(x.c); if (m) setTimeout(() => home(m, 700), 60); invalidate(true); });
  api.on("side", ({ on }) => { invalidate(); if (on) setTimeout(() => { if (api.SIDE) document.body.classList.add("sidedeep"); }, 760); else document.body.classList.remove("sidedeep"); });

  // ---------- resize ----------
  let rz = 0;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      renderer.setSize(innerWidth, innerHeight); css.setSize(innerWidth, innerHeight); setFov();
      if (stations.bookcase) stations.bookcase = fitStation(stations.bookcase.target, caseW + 0.1, caseH + 0.1, 0, Math.PI / 2 - 0.04);
      layoutDesk();
      invalidate();
    }, 120);
  });
  document.addEventListener("visibilitychange", () => invalidate());

  // ---------- public API ----------
  const three = {
    THREE, scene, camera, renderer, css, anchors, stations, BOOKS, SLOTS,
    loadGLTF, texture, place, box, blob, mount, screenRect, invalidate, animate,
    get station() { return CUR; },
    flyTo: (n, o) => flyTo(n, o),
    addStation(name, s) { stations[name] = s; },
    addObstacle, get me() { return { ...ME }; },
    addPickable(obj, h = {}) { PICK.set(obj, h); invalidate(); return () => PICK.delete(obj); },
    removePickable(obj) { PICK.delete(obj); },
    onFrame(f) { FRAME.add(f); invalidate(); return () => FRAME.delete(f); },
    spineMesh: (c) => BOOKS.get(c) || null,
    ray: (x, y) => rayAt(x, y),
    hit: (x, y) => hitAt(x, y),
    get desk() { return { ...DESK }; }, get bookcase() { return { x: BK.x, z: BZ, w: caseW, h: caseH, d: BK.d }; },
    get side() { return { ...SIDE }; },
    walnut, leather: leatherM,
  };
  api.three = three;
  try { (await import("./props3d.js" + new URL(import.meta.url).search)).default(api, three); } catch (e) { console.warn("props3d", e); }
  try { (await import("./decor3d.js" + new URL(import.meta.url).search)).default(api, three); } catch (e) { console.warn("decor3d", e); }

  document.documentElement.classList.add("d3");
  await document.fonts.load('600 30px "EB Garamond"').catch(() => {});
  await clothReady;
  layoutDesk();
  stations.bookcase = fitStation(new THREE.Vector3(BK.x, 1.05, BZ + 0.17), caseW, caseH, 0, Math.PI / 2 - 0.04);
  [ME.x, ME.z] = collide(ME.x, ME.z);
  api.ready(() => buildCase());
  api.on("layout", () => { if (api.CAT) buildCase(); });
  placeWall();
  renderer.shadowMap.needsUpdate = true;
  invalidate();
  api.emit("three", three);
  furniture.then(() => invalidate(true));
  return three;
}
