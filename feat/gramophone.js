// The gramophone (item 17). A real gramophone stands on the side table. Every open book carries a record inside
// its front cover; pick it up and drag it: the gramophone comes to the corner of the desk. Drop the record on it
// and the browser reads the book aloud from the page you are on (a Spanish voice for Spanish text), turning the
// pages as it goes. Tap the gramophone (the needle lifts) or close the book to stop; the record goes back in the cover.
export default function init(api) {
  const synth = window.speechSynthesis;
  const DOCK_IMG = "assets/3d/previews/gramophone-dock.webp";
  let playing = null;          // { x, n, stop }
  let spin3d = null;           // (on) => 3D record shown/spinning

  // ---------- 3D: the gramophone on the side table, its record spins while it reads ----------
  api.ready3d((t) => {
    const { THREE } = t;
    Promise.all([t.loadGLTF("assets/3d/gramophone.glb"), t.loadGLTF("assets/3d/record.glb")]).then(([g, rec]) => {
      const inner = g;
      const b = t.place(inner, { x: 0, y: 0, z: 0, h: 0.46 });
      const size = b.getSize(new THREE.Vector3());
      // platter centre, measured on the model's top view (fractions of its box)
      const pc = new THREE.Vector3(b.min.x + size.x * 0.5445, 0, b.min.z + size.z * 0.5596), R = size.x * 0.119;
      const grp = new THREE.Group(); grp.add(inner); grp.name = "Gramophone";
      const ray = new THREE.Raycaster(new THREE.Vector3(pc.x, size.y * 0.55, pc.z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(inner, true)[0];
      const py = hit ? hit.point.y : size.y * 0.36;
      const rb = new THREE.Box3().setFromObject(rec), rs = rb.getSize(new THREE.Vector3());
      const disc = new THREE.Group(); disc.add(rec);
      rec.position.sub(rb.getCenter(new THREE.Vector3())).setY(-rb.min.y);
      disc.scale.setScalar((R * 1.92) / Math.max(rs.x, rs.z));
      disc.position.set(pc.x, py + 0.002, pc.z); disc.visible = false; grp.add(disc);
      t.scene.add(grp);
      const put = () => {
        const s = t.side; grp.position.set(s.x + 0.14, s.top, s.z - 0.08); grp.rotation.y = 0.6;
        t.blob(s.x + 0.14, s.top, s.z - 0.08, 0.36, 0.36, 0.6); t.invalidate(true);
      };
      put(); setTimeout(put, 2500);
      let off = null;
      spin3d = (on) => {
        disc.visible = on;
        if (on && !off) off = t.onFrame((now) => { disc.rotation.y = -now * 0.00352; });   // 33⅓ rpm
        if (!on && off) { off(); off = null; }
        t.invalidate(true);
      };
      t.addPickable(grp, { tap() { if (playing) stop(); else t.flyTo("side"); } });
    }).catch((e) => console.warn("gramophone", e));
  });

  // ---------- the record inside the front cover ----------
  const dock = document.createElement("div");
  dock.className = "gramo";
  dock.innerHTML = `<img src="${DOCK_IMG}" alt="" draggable="false"><b class="pl"><i class="disc"></i></b>`;
  document.body.append(dock);
  dock.addEventListener("click", () => { if (playing) stop(); });

  function addDisc() {
    const ep = api.PAGES && api.PAGES[1];
    if (!ep || ep.querySelector(".rec") || !synth) return;
    const d = document.createElement("i"); d.className = "rec";
    if (playing && playing.x === api.READING) d.classList.add("gone");
    ep.append(d);
    d.addEventListener("pointerdown", (e) => grab(e, d), { capture: true });
    for (const ev of ["mousedown", "touchstart"]) d.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }
  api.on("built", addDisc);

  function grab(e, d) {
    if (playing) return;
    e.stopPropagation(); e.preventDefault();
    const r = d.getBoundingClientRect();
    const fly = document.createElement("i"); fly.className = "rec fly";
    fly.style.width = r.width + "px"; fly.style.height = r.height + "px";
    document.body.append(fly); d.classList.add("gone");
    dock.classList.add("on");
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = (ev) => { fly.style.transform = `translate(${ev.clientX - dx}px, ${ev.clientY - dy}px)`; };
    mv(e);
    const up = (ev) => {
      removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      const dr = dock.getBoundingClientRect();
      const over = ev.type === "pointerup" && ev.clientX > dr.left && ev.clientX < dr.right && ev.clientY > dr.top && ev.clientY < dr.bottom;
      fly.remove();
      if (over) play(); else { d.classList.remove("gone"); dock.classList.remove("on"); }
    };
    addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }

  // ---------- reading aloud ----------
  const ES = /\b(que|los|las|del|para|una|por|con|pero|como)\b/gi, EN = /\b(the|and|of|that|with|for|which|is)\b/gi;
  function voiceFor(text) {
    const es = (text.match(ES) || []).length, en = (text.match(EN) || []).length;
    const lang = en > es * 1.3 ? "en" : "es";
    const vs = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
    return { lang: lang === "es" ? "es-ES" : "en-GB", voice: vs.find((v) => /es-ES|Spain|España/i.test(v.lang + v.name)) || vs[0] || null };
  }
  function chunks(text) {
    const out = []; let cur = "";
    for (const s of text.split(/(?<=[.!?;:])\s+/)) {
      if ((cur + " " + s).length > 220 && cur) { out.push(cur); cur = s; } else cur = cur ? cur + " " + s : s;
    }
    if (cur.trim()) out.push(cur);
    return out.flatMap((c) => c.length > 300 ? c.match(/.{1,280}(\s|$)/g) : [c]);
  }
  async function pageText(n) {
    const d = api.doc; if (!d || n < 1 || n > api.N) return null;
    const p = await d.getPage(n);
    const tc = await p.getTextContent();
    return tc.items.map((i) => i.str + (i.hasEOL ? " " : "")).join("").replace(/-\s+(?=[a-záéíóúñ])/g, "").replace(/\s+/g, " ").trim();
  }
  function firstVisible() { return Math.max(1, api.curIdx() - 1); }

  function play() {
    const x = api.READING; if (!x) return;
    dock.classList.add("on", "play");
    let alive = true;
    playing = { x, stop: () => { alive = false; } };
    if (spin3d) spin3d(true);
    if (synth.getVoices().length === 0) synth.addEventListener("voiceschanged", () => {}, { once: true });
    (async () => {
      let n = firstVisible(), V = null;
      while (alive && api.READING === x && n <= api.N) {
        // turn so page n is in view
        const idx = n + 1, cur = api.curIdx(), land = api.G && api.G.land;
        if (idx > cur + (land ? 1 : 0)) { api.flipTo(land && idx % 2 === 1 ? idx - 1 : idx); await wait(900); }
        const text = await pageText(n).catch(() => "");
        if (!alive) break;
        if (text) {
          V = V || voiceFor(text);
          for (const c of chunks(text)) { if (!alive) break; await say(c, V); }
        }
        n++;
      }
      if (alive) stop();
    })();
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function say(text, V) {
    return new Promise((res) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = V.lang; if (V.voice) u.voice = V.voice; u.rate = 0.98;
      u.onend = u.onerror = () => res();
      synth.speak(u);
    });
  }
  function stop() {
    if (!playing) return;
    playing.stop(); playing = null;
    try { synth.cancel(); } catch (e) { /* none */ }
    dock.classList.remove("play", "on");
    if (spin3d) spin3d(false);
    const ep = api.PAGES && api.PAGES[1], d = ep && ep.querySelector(".rec");
    if (d) d.classList.remove("gone");
  }
  api.on("close", stop);
  addEventListener("pagehide", stop);
  api.GRAMOPHONE = { stop, get playing() { return !!playing; } };
}
