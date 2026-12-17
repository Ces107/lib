// Real models for the small things that used to be flat drawings: the hourglass on the desk (its sand runs with
// feat/timer.js), the magnifying glass and the scissors on the desk, the stapler on the side table. The tools in
// the reader's tray and the stapler of the side-table view show a picture of the same models (one small offscreen
// render each, then that renderer is thrown away). Behaviour stays in timer.js, lens.js, cut.js and app.js.
export default function init(api) {
  api.ready3d((t) => start(api, t));
}

const M = "assets/3d/models/", P = "assets/3d/props/";

function start(api, t) {
  const { THREE } = t;
  const css = document.createElement("style");
  css.textContent = `
.d3 [data-slot="desk-l"], .d3 [data-slot="desk-r"] { visibility:hidden !important; }
.d3 [data-slot="desk-l"] *, .d3 [data-slot="desk-r"] * { visibility:hidden !important; pointer-events:none !important; }
.snap-img { display:block; width:100%; height:100%; object-fit:contain; pointer-events:none; user-select:none; -webkit-user-drag:none; }`;
  document.head.append(css);

  // ---------- pictures of a model (for the 2D tray / side-table view) ----------
  let SR = null, SS = null, idle = 0;
  function snap(obj, { w = 256, h = 256, dir = [0, 1, 0.2], pad = 1.08 } = {}) {
    if (!SR) {
      SR = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      SR.outputColorSpace = THREE.SRGBColorSpace; SR.toneMapping = THREE.ACESFilmicToneMapping; SR.toneMappingExposure = 1.1;
      SS = new THREE.Scene();
      SS.add(new THREE.HemisphereLight("#fff4e0", "#3a2a1c", 1.6));
      const d = new THREE.DirectionalLight("#fff1d8", 2.4); d.position.set(1, 3, 2); SS.add(d);
      if (t.scene.environment) SS.environment = t.scene.environment;
    }
    clearTimeout(idle); idle = setTimeout(() => { SR.dispose(); SR.forceContextLoss(); SR = null; }, 3000);
    SR.setSize(w, h, false);
    const holder = new THREE.Group(); holder.add(obj); SS.add(holder);
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3()), r = b.getBoundingSphere(new THREE.Sphere()).radius;
    const cam = new THREE.PerspectiveCamera(24, w / h, r / 20, r * 40);
    const v = new THREE.Vector3(...dir).normalize();
    const dist = (r * pad) / Math.sin(THREE.MathUtils.degToRad(12)) / Math.min(1, w / h);
    cam.position.copy(c).addScaledVector(v, dist); cam.up.set(0, Math.abs(v.y) > 0.95 ? 0 : 1, Math.abs(v.y) > 0.95 ? -1 : 0); cam.lookAt(c);
    SR.render(SS, cam);
    const url = SR.domElement.toDataURL("image/png");
    SS.remove(holder);
    return url;
  }
  const img = (url, cls = "snap-img") => { const i = new Image(); i.src = url; i.className = cls; i.alt = ""; i.draggable = false; return i; };
  const svgImg = (svg, url, w, h) => {
    const im = document.createElementNS("http://www.w3.org/2000/svg", "image");
    im.setAttribute("href", url); im.setAttribute("width", w); im.setAttribute("height", h); im.setAttribute("preserveAspectRatio", "xMidYMid meet");
    return im;
  };

  const sitOnDesk = (o, fx, dz, opt) => { const d = t.desk; return t.place(o, { x: d.x + d.w * fx, y: d.top, z: d.z + dz, ...opt }); };
  // a small "picked up and put down" for things whose real use is in the reader
  function lift(o) {
    if (o.userData.busy) return; o.userData.busy = true;
    const y0 = o.position.y, r0 = o.rotation.z; let k = 0;
    const off = t.onFrame(() => {
      k += 0.045; const s = Math.sin(Math.min(1, k) * Math.PI);
      o.position.y = y0 + 0.07 * s; o.rotation.z = r0 + 0.25 * s;
      if (k >= 1) { o.position.y = y0; o.rotation.z = r0; off(); o.userData.busy = false; t.invalidate(true); }
    });
  }

  // lying flat on the desk: find its thin axis and lay that one vertical
  const flat = (x) => {
    x.updateMatrixWorld(true);
    const s = new THREE.Box3().setFromObject(x).getSize(new THREE.Vector3());
    const thin = s.x < s.y && s.x < s.z ? "x" : s.z < s.y ? "z" : "y";
    const g = new THREE.Group(); g.add(x);
    if (thin === "z") x.rotation.x = -Math.PI / 2; else if (thin === "x") x.rotation.z = Math.PI / 2;
    return g;
  };

  // ---------- the hourglass ----------
  t.loadGLTF(M + "hourglass.glb").then((o) => {
    let glass = null, sandOld = null;
    o.traverse((m) => {
      if (!m.isMesh) return;
      const n = m.material.name;
      if (n === "lambert3SG") glass = m;
      else if (n === "lambert4SG") sandOld = m;
      else { m.material = new THREE.MeshStandardMaterial({ color: "#6b3c1f", roughness: 0.45, metalness: 0.05 }); m.geometry.deleteAttribute("color"); m.geometry.computeVertexNormals(); }
    });
    if (sandOld) sandOld.visible = false;
    if (glass) {
      glass.material = new THREE.MeshPhysicalMaterial({ color: "#eaf3f2", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false, envMapIntensity: 1.5 });
      glass.geometry.deleteAttribute("color"); glass.geometry.computeVertexNormals();
      glass.castShadow = false; glass.renderOrder = 2;
    }
    // sand, in the model's own units (glass: y -1.04 … 5.04, neck at 2.0, radius 1.37)
    const parent = glass ? glass.parent : o;
    const sm = new THREE.MeshStandardMaterial({ color: "#d9b878", roughness: 0.95 });
    const topG = new THREE.ConeGeometry(1.12, 2.3, 28, 1); topG.rotateX(Math.PI); topG.translate(0, 1.15, 0);   // apex at 0, opens upwards
    const botG = new THREE.ConeGeometry(1.2, 1.55, 28, 1); botG.translate(0, 0.775, 0);                          // base at 0, apex up
    const top = new THREE.Mesh(topG, sm), bot = new THREE.Mesh(botG, sm);
    const NECK = 2.02, FLOOR = -0.98;
    top.position.y = NECK; bot.position.y = FLOOR;
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), sm);
    for (const m of [top, bot, stream]) { m.castShadow = false; parent.add(m); }
    function sand() {
      const ft = api.TIMER ? api.TIMER.sand() : 0, fb = 1 - ft, run = ft > 0;
      const a = Math.cbrt(ft), b = Math.cbrt(fb);
      top.visible = ft > 0.004; top.scale.setScalar(Math.max(a, 0.001));
      bot.visible = fb > 0.004; bot.scale.set(Math.max(b, 0.001), Math.max(b, 0.001) * (run ? 1 : 0.92), Math.max(b, 0.001));
      const pile = FLOOR + 1.55 * b * (run ? 1 : 0.92);
      stream.visible = run;
      const len = NECK - pile; stream.scale.set(0.8 + Math.random() * 0.5, Math.max(0.01, len), 0.8 + Math.random() * 0.5);
      stream.position.y = pile + len / 2;
    }
    const pivot = new THREE.Group(); pivot.add(o); t.scene.add(pivot);
    let H = 0.17;
    const put = () => {
      const d = t.desk, x = d.x + d.w * 0.36, z = d.z + 0.06;
      t.place(o, { x: 0, y: 0, z: 0, h: H, ry: 0.4 });
      o.position.y -= H / 2; pivot.position.set(x, d.top + H / 2, z);
      t.blob(x, d.top, z, 0.12, 0.12, 0.6); t.invalidate(true);
    };
    put(); setTimeout(put, 2500); api.on("desk3d", put);
    sand();
    // sand moves only while it runs and the room is on screen
    let tk = 0;
    const loop = () => {
      clearTimeout(tk); tk = 0;
      sand(); t.invalidate();
      if (api.TIMER && api.TIMER.running() && !document.hidden) tk = setTimeout(loop, api.READING || api.SIDE ? 5000 : 700);
    };
    document.addEventListener("visibilitychange", loop);
    const hook = () => { if (api.TIMER) { api.TIMER.on(loop); loop(); } else setTimeout(hook, 500); };
    hook();
    let turning = false;
    t.addPickable(pivot, { tap() {
      if (turning || !api.TIMER) return; turning = true;
      api.TIMER.flip();
      const y0 = pivot.position.y; let k = 0;
      const off = t.onFrame(() => {
        k = Math.min(1, k + 0.028); const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        pivot.rotation.z = Math.PI * e; pivot.position.y = y0 + 0.05 * Math.sin(Math.PI * k);
        if (k >= 1) { off(); pivot.rotation.z = 0; pivot.position.y = y0; turning = false; loop(); t.invalidate(true); }
      });
    } });
  }).catch((e) => console.warn("hourglass3d", e));

  // ---------- magnifying glass (desk + tray picture) ----------
  t.loadGLTF(P + "magnifying_glass_01.glb").then((o) => {
    o.traverse((m) => { if (m.isMesh && /lense/.test(m.material.name)) m.castShadow = false; });
    const lo = flat(o);
    const put = () => { sitOnDesk(lo, 0.3, t.desk.d / 2 - 0.15, { w: 0.2, ry: -0.7 }); t.invalidate(true); };
    t.scene.add(lo); put(); setTimeout(put, 2500); api.on("desk3d", put);
    t.addPickable(lo, { tap() { lift(lo); } });
    t.loadGLTF(P + "magnifying_glass_01.glb").then((c) => {
      const g = flat(c); g.rotation.y = Math.PI * 0.75;
      const url = snap(g, { w: 192, h: 192, dir: [0, 1, 0.02] });
      const spot = document.querySelector(".lens-spot svg"); if (!spot) return;
      const gg = spot.querySelector(".g"); if (!gg) return;
      gg.replaceChildren(svgImg(spot, url, 48, 48));
    });
  }).catch((e) => console.warn("lens3d", e));

  // ---------- scissors (desk + tray picture) ----------
  t.loadGLTF(M + "scissors.glb").then((o) => {
    const dress = (x) => x.traverse((m) => {
      if (!m.isMesh) return;
      if (m.material.name === "arms") m.material = new THREE.MeshStandardMaterial({ color: "#1c1a18", roughness: 0.35 });
      else if (m.material.name === "Blades") m.material = new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 0.95, roughness: 0.22 });
    });
    dress(o);
    const so = flat(o);
    const put = () => { sitOnDesk(so, -0.4, 0.14, { w: 0.19, ry: 0.5 }); t.invalidate(true); };
    t.scene.add(so); put(); setTimeout(put, 2500); api.on("desk3d", put);
    t.addPickable(so, { tap() { lift(so); } });
    t.loadGLTF(M + "scissors.glb").then((c) => {
      dress(c);
      const g = flat(c); g.rotation.y = -0.6;
      const url = snap(g, { w: 192, h: 192, dir: [0, 1, 0.02] });
      const svg = document.querySelector(".cut-tool svg"); if (!svg) return;
      for (const k of svg.querySelectorAll(":scope > *")) k.style.display = "none";
      svg.append(svgImg(svg, url, 64, 64));
    });
  }).catch((e) => console.warn("scissors3d", e));

  // ---------- stapler (side table + side-table view picture) ----------
  t.loadGLTF(P + "vintage_stapler.glb").then((o) => {
    const put = () => { const s = t.side; t.place(o, { x: s.x + 0.05, y: s.top, z: s.z + 0.2, w: 0.15, ry: 0.3 }); t.invalidate(true); };
    t.scene.add(o); put(); setTimeout(put, 2500);
    t.addPickable(o, { tap() { lift(o); const m = document.getElementById("mesa"); if (m) m.click(); } });
    t.loadGLTF(P + "vintage_stapler.glb").then((c) => {
      c.updateMatrixWorld(true);
      const s = new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3());
      if (s.z > s.x) c.rotation.y = Math.PI / 2;     // long side across the picture
      const url = snap(c, { w: 420, h: 180, dir: [0, 0.18, 1], pad: 1.0 });
      const st = document.getElementById("stapler"); if (!st) return;
      const arm = document.createElementNS("http://www.w3.org/2000/svg", "g"); arm.setAttribute("class", "arm");
      arm.append(svgImg(st, url, 140, 60));
      st.replaceChildren(arm);
    });
  }).catch((e) => console.warn("stapler3d", e));

  api.SNAP = snap;
}
