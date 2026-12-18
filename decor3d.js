// The rest of the room, so every direction is worth looking at: a low-poly fireplace with a flickering fire on the
// wall behind the camera, the door, a coat rack, a small bookcase, plants, a radiator under the window, the rug the
// cat sleeps on, a pendant lamp, ceiling beams and a dado rail. Free low-poly models (Poly Pizza, see CREDITS).
const M = "assets/3d/models/";

export default function decor(api, t) {
  const { THREE, scene } = t;
  const RX = 2.6, BZ = -2.2, FZ = 2.4, RH = 2.8;
  const dark = new THREE.MeshStandardMaterial({ color: "#3a281b", roughness: 0.8 });
  const stone = new THREE.MeshStandardMaterial({ color: "#6a5d4e", roughness: 0.95, flatShading: true });
  const soot = new THREE.MeshStandardMaterial({ color: "#120c09", roughness: 1 });
  const put = (url, o) => t.loadGLTF(M + url).then((m) => { const b = t.place(m, o); scene.add(m); t.invalidate(true); return [m, b]; })
    .catch((e) => console.warn("decor", url, e));
  const add = (o) => { scene.add(o); return o; };

  // ---------- dado and picture rails, ceiling beams ----------
  add(t.box(2 * RX, 0.04, 0.025, dark, 0, 0.9, BZ + 0.012));
  add(t.box(2 * RX, 0.04, 0.025, dark, 0, 0.9, FZ - 0.012));
  add(t.box(0.025, 0.04, FZ - BZ, dark, RX - 0.012, 0.9, (FZ + BZ) / 2));
  for (const [z0, z1] of [[BZ, -1.07], [-0.03, FZ]]) add(t.box(0.025, 0.04, z1 - z0, dark, -RX + 0.012, 0.9, (z0 + z1) / 2));
  add(t.box(2 * RX, 0.03, 0.02, dark, 0, 2.45, BZ + 0.01)); add(t.box(2 * RX, 0.03, 0.02, dark, 0, 2.45, FZ - 0.01));
  for (const z of [-1.3, 0.1, 1.5]) { const b = add(t.box(2 * RX, 0.13, 0.15, dark, 0, RH - 0.065, z)); b.castShadow = false; }

  // ---------- fireplace on the wall behind you ----------
  const FX = -0.15, F = new THREE.Group(); F.position.set(FX, 0, FZ); F.rotation.y = Math.PI; scene.add(F);
  const fb = (w, h, d, m, x, y, z) => { const o = t.box(w, h, d, m, x, y, z, 0.5); F.add(o); return o; };
  fb(0.28, 1.0, 0.36, stone, -0.66, 0.5, 0.18); fb(0.28, 1.0, 0.36, stone, 0.66, 0.5, 0.18);
  fb(1.6, 0.22, 0.36, stone, 0, 0.89, 0.18);
  fb(1.8, 0.07, 0.42, t.walnut, 0, 1.035, 0.2);                 // mantel shelf
  fb(1.7, 0.05, 0.62, stone, 0, 0.025, 0.3);                    // hearth
  fb(1.04, 0.78, 0.04, soot, 0, 0.39, 0.02); fb(1.04, 0.02, 0.34, soot, 0, 0.055, 0.18);
  fb(0.02, 0.78, 0.34, soot, -0.51, 0.39, 0.18); fb(0.02, 0.78, 0.34, soot, 0.51, 0.39, 0.18);
  fb(1.3, 1.7, 0.3, new THREE.MeshStandardMaterial({ color: "#3f4a42", roughness: 1 }), 0, 1.92, 0.12);   // chimney breast, wall-coloured
  const logM = new THREE.MeshStandardMaterial({ color: "#5a3a22", roughness: 0.9, flatShading: true });
  for (const [x, z, r] of [[-0.12, 0.16, 0.35], [0.12, 0.2, -0.3], [0, 0.12, 0.05]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.5, 6), logM); l.rotation.set(0, r, Math.PI / 2);
    l.position.set(x, 0.1 + (x === 0 ? 0.07 : 0), z); F.add(l);
  }
  const flames = [], fcol = ["#ffb347", "#ff7a1a", "#ffd27a", "#ff5a14", "#ffc04a"];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.06 + (i % 3) * 0.015, 0.3, 5),
      new THREE.MeshBasicMaterial({ color: fcol[i % 5], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    f.position.set(-0.27 + i * 0.09, 0.26, 0.15 + (i % 2) * 0.05); f.userData.k = Math.random() * 10; F.add(f); flames.push(f);
  }
  const fire = new THREE.PointLight("#ff9a40", 1.6, 4.5, 1.6); fire.position.set(0, 0.45, 0.45); F.add(fire);
  const glowM = new THREE.MeshBasicMaterial({ color: "#ff8a30", transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
  const ember = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.12), glowM); ember.rotation.x = -Math.PI / 2; ember.position.set(0, 0.07, 0.18); F.add(ember);
  // mantel things + a picture above
  F.updateMatrixWorld(true);
  const onMantel = (url, x, o) => { const p = new THREE.Vector3(x, 1.07, 0.2).applyMatrix4(F.matrixWorld); return put(url, { x: p.x, y: p.y, z: p.z, ...o }); };
  onMantel("../props/mantel_clock_01.glb", 0, { h: 0.26, ry: Math.PI });
  { const p = new THREE.Vector3(0, 1.5, 0.28).applyMatrix4(F.matrixWorld);
    put("../props/fancy_picture_frame_01.glb", { x: p.x, y: 1.32, z: p.z - 0.02, h: 0.55, ry: Math.PI }); }
  // fire flicker: only while you look its way (no endless loop when it is behind you)
  const fv = new THREE.Vector3(), cd = new THREE.Vector3();
  setInterval(() => {
    if (document.hidden || api.READING) return;
    t.camera.getWorldDirection(cd); fv.set(FX, 0.5, FZ).sub(t.camera.position).normalize();
    const now = performance.now() / 1000;
    fire.intensity = 1.5 + Math.sin(now * 7.3) * 0.35 + Math.sin(now * 13.1) * 0.25;
    if (cd.dot(fv) < 0.2) return;
    for (const f of flames) {
      const k = f.userData.k + now * 6;
      f.scale.set(1, 0.75 + 0.35 * Math.abs(Math.sin(k)) + 0.1 * Math.sin(k * 2.7), 1);
      f.position.y = 0.2 + f.scale.y * 0.15; f.rotation.z = Math.sin(k * 1.3) * 0.12;
    }
    glowM.opacity = 0.3 + 0.1 * Math.sin(now * 5);
    t.invalidate();
  }, 80);
  t.addObstacle(new THREE.Box3(new THREE.Vector3(FX - 0.9, 0, FZ - 0.62), new THREE.Vector3(FX + 0.9, 1.1, FZ)));

  // ---------- door, coat rack, small bookcase, plants ----------
  put("door.glb", { x: 1.62, z: FZ - 0.06, h: 2.1, ry: Math.PI });
  put("hatrack.glb", { x: 2.3, z: FZ - 0.3, h: 1.8, ry: 0.4 }).then((r) => r && t.addObstacle(r[0]));
  put("smallcase.glb", { x: -1.75, z: FZ - 0.22, h: 1.15, ry: Math.PI }).then((r) => r && t.addObstacle(r[0]));
  put("fig.glb", { x: -2.3, z: FZ - 0.35, h: 1.4, ry: 0.7 }).then((r) => r && t.addObstacle(r[0]));
  put("plant.glb", { x: 0.95, z: FZ - 0.28, h: 0.75 }).then((r) => r && t.addObstacle(r[0]));
  put("plant.glb", { x: 2.25, z: -0.95, h: 0.7, ry: 1.2 }).then((r) => r && t.addObstacle(r[0]));
  // radiator under the window
  put("radiator.glb", { x: -RX + 0.08, z: -0.55, w: 0.8, ry: Math.PI / 2 });
  // the rug in the middle of the floor (the cat sleeps on it)
  // a plain, quiet wool rug in the room's own colours: a bottle-green field a shade darker than the walls, a walnut
  // border and one thin dull-ochre line; drawn on a canvas with a little wool speckle, no fringe
  {
    const W = 512, H = 360, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    g.fillStyle = "#3d2c22"; g.fillRect(0, 0, W, H);                       // walnut border
    g.fillStyle = "#3b3c31"; g.fillRect(30, 30, W - 60, H - 60);           // field: muted olive
    g.strokeStyle = "#5a4e37"; g.lineWidth = 2; g.strokeRect(42, 42, W - 84, H - 84);   // thin ochre line
    g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 1; g.strokeRect(30.5, 30.5, W - 61, H - 61);
    const img = g.getImageData(0, 0, W, H), px = img.data;               // wool speckle
    for (let i = 0; i < px.length; i += 4) { const n = (Math.random() - 0.5) * 16; px[i] += n; px[i + 1] += n; px[i + 2] += n; }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const side = new THREE.MeshStandardMaterial({ color: "#3a2a1f", roughness: 1 });
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
    const rug = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.008, 1.4), [side, side, top, side, side, side]);
    rug.position.set(-0.3, 0.004, -0.35); rug.receiveShadow = true; rug.castShadow = false;
    scene.add(rug); t.invalidate(true);
  }
  // pendant lamp over the middle of the room, with a soft warm bounce light
  put("pendant.glb", { x: 0, y: RH - 0.55, z: -0.4, h: 0.55 });
  const pend = new THREE.PointLight("#ffd29a", 1.3, 6, 1.3); pend.position.set(0, RH - 0.65, -0.4); scene.add(pend);
  t.invalidate(true);
}
