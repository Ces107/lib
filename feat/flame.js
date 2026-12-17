// Item 12: the candle flame flickers (its light and shadow move with it) and dust motes drift in the window light.
// The candle itself belongs to feat/books.js (it burns down with today's minutes); this only animates any mesh
// whose material is named like "flame" and the PointLight nearest to it. api.FLAME.attach(mesh, light) adds more.
export default function init(api) {
  api.ready3d((t) => {
    const { THREE, scene } = t;
    const flames = new Map();     // mesh -> { light, base, last, s0 }
    function attach(mesh, light) {
      if (!mesh || flames.has(mesh)) return;
      const m = new THREE.MeshBasicMaterial({ color: "#ffcf7a", transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
        map: mesh.material && mesh.material.map || null, alphaMap: mesh.material && mesh.material.alphaMap || null, side: THREE.DoubleSide });
      mesh.material = m; mesh.castShadow = false;
      flames.set(mesh, { light, base: light ? light.intensity : 0, last: -1, s0: mesh.scale.clone(), p0: light ? light.position.clone() : null });
    }
    function scan() {
      const lights = [];
      scene.traverse((o) => { if (o.isPointLight) lights.push(o); });
      scene.traverse((o) => {
        if (!o.isMesh || flames.has(o) || !o.material || !/flame/i.test(o.material.name || "")) return;
        const w = o.getWorldPosition(new THREE.Vector3());
        let best = null, bd = 0.6;
        for (const l of lights) { const d = l.getWorldPosition(new THREE.Vector3()).distanceTo(w); if (d < bd) { bd = d; best = l; } }
        attach(o, best);
      });
    }
    api.on("books3d", () => setTimeout(scan, 500)); api.on("desk3d", () => setTimeout(scan, 500));
    setTimeout(scan, 3000); setTimeout(scan, 8000);

    // ---------- dust motes in the window light ----------
    const N = 140, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    const cv = document.createElement("canvas"); cv.width = cv.height = 32;
    { const c = cv.getContext("2d"), g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,245,220,1)"); g.addColorStop(1, "rgba(255,245,220,0)"); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.012, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.3,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    dust.frustumCulled = false; scene.add(dust);
    // a slanted shaft from the window hole into the room (window anchor: left wall, facing +x)
    const W = new THREE.Vector3(), seed = () => Math.random();
    function respawn(i) {
      const a = t.anchors.windowWall; a.getWorldPosition(W);
      const k = seed();
      pos[i * 3] = W.x + 0.05 + k * 1.3; pos[i * 3 + 1] = W.y + (seed() - 0.5) * 0.9 - k * 0.6; pos[i * 3 + 2] = W.z + (seed() - 0.5) * 0.9;
      vel[i * 3] = (seed() - 0.5) * 0.004; vel[i * 3 + 1] = (seed() - 0.6) * 0.003; vel[i * 3 + 2] = (seed() - 0.5) * 0.004;
    }
    for (let i = 0; i < N; i++) respawn(i);
    const BOX = new THREE.Box3();

    // ---------- the tick: about 14 times a second, only while the room is drawn ----------
    const hidden = () => document.hidden || document.body.classList.contains("deep") || document.body.classList.contains("sidedeep");
    let n = 0;
    setInterval(() => {
      if (hidden()) return;
      n++;
      const now = performance.now() / 1000;
      for (const [m, f] of flames) {
        if (!m.parent) { flames.delete(m); continue; }
        const fl = 0.82 + 0.1 * Math.sin(now * 9.1) + 0.07 * Math.sin(now * 23.7 + 1.3) + 0.06 * (Math.random() - 0.5);
        m.scale.set(f.s0.x * (0.95 + 0.08 * Math.sin(now * 13)), f.s0.y * fl * 1.05, f.s0.z);
        m.rotation.z = 0.05 * Math.sin(now * 5.3);
        m.material.opacity = 0.75 + 0.2 * fl;
        if (f.light) {
          if (f.light.intensity !== f.last) f.base = f.light.intensity;      // books.js set a new level
          f.light.intensity = f.last = f.base * fl;
          if (!f.p0 || f.p0.distanceTo(f.light.position) > 0.02) f.p0 = f.light.position.clone();
          f.light.position.set(f.p0.x + 0.006 * Math.sin(now * 7.7), f.p0.y, f.p0.z + 0.006 * Math.cos(now * 6.1));
        }
      }
      // dust
      const a = t.anchors.windowWall; a.getWorldPosition(W);
      BOX.min.set(W.x - 0.05, W.y - 1.3, W.z - 0.6); BOX.max.set(W.x + 1.6, W.y + 0.6, W.z + 0.6);
      for (let i = 0; i < N; i++) {
        pos[i * 3] += vel[i * 3] + 0.0008 * Math.sin(now * 0.7 + i); pos[i * 3 + 1] += vel[i * 3 + 1]; pos[i * 3 + 2] += vel[i * 3 + 2];
        const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
        if (px < BOX.min.x || px > BOX.max.x || py < BOX.min.y || py > BOX.max.y || pz < BOX.min.z || pz > BOX.max.z) respawn(i);
      }
      geo.attributes.position.needsUpdate = true;
      t.invalidate(n % 6 === 0 && flames.size > 0);
    }, 70);

    api.FLAME = { attach };
  });
}
