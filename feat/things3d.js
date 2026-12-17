// Real models for things that used to be flat: the typewriter stands on the side table (tap = sit at it,
// feat/type.js does the rest) and a pigeon waits on the window sill (tap = the side table, where feat/mail.js
// sends sheets with it). Behaviour stays in those features; this only puts the objects in the room.
export default function init(api) {
  api.ready3d((t) => {
    const { THREE } = t;
    t.loadGLTF("assets/3d/models/typewriter.glb").then((o) => {
      const put = () => { const s = t.side; t.place(o, { x: s.x - 0.16, y: s.top, z: s.z + 0.06, w: 0.3, ry: 0.9 }); t.blob(s.x - 0.16, s.top, s.z + 0.06, 0.3, 0.26, 0.6); t.invalidate(true); };
      t.scene.add(o); put(); setTimeout(put, 2500);
      t.addPickable(o, { tap() { const m = document.querySelector(".tw-mini"); if (m) m.click(); } });
    }).catch((e) => console.warn("typewriter3d", e));

    t.loadGLTF("assets/3d/models/pigeon.glb").then((o) => {
      const a = t.anchors.windowWall, P = new THREE.Vector3();
      const put = () => {
        a.getWorldPosition(P);
        t.place(o, { x: P.x + 0.12, y: P.y - 0.6, z: P.z + 0.25, h: 0.2, ry: Math.PI / 2 - 0.4 });
        t.invalidate(true);
      };
      t.scene.add(o); put(); setTimeout(put, 2500);
      // a small head bob now and then
      let busy = false;
      const bob = () => {
        if (busy || document.hidden) return; busy = true;
        const y0 = o.rotation.x; let k = 0;
        const off = t.onFrame(() => { k += 0.08; o.rotation.x = y0 + 0.12 * Math.sin(k * Math.PI) ; if (k >= 2) { o.rotation.x = y0; off(); busy = false; t.invalidate(); } });
      };
      setInterval(() => { if (Math.random() < 0.4) bob(); }, 7000);
      t.addPickable(o, { tap() { bob(); const m = document.getElementById("mesa"); if (m) m.click(); } });
    }).catch((e) => console.warn("pigeon3d", e));
  });
}
