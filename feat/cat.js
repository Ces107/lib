// Bakunin, the cat, in 3D: a tuxedo cat (assets/3d/cat.glb, 37 clips) about as long as 2–3 books are wide.
// He sleeps only where he covers no spine nor desk object: the top of the bookcase, the armchair,
// the floor by the armchair. A tap makes him purr and blink slowly; a second tap (or stroking him for long) wakes
// him: he stretches, jumps down, walks across the floor and jumps up to another spot. Left alone a long while he
// moves by himself. He is never on the shelves, so he never blocks a book.
import { GLTFLoader } from "three/addons/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/meshopt_decoder.module.js";

export default function init(api) {
  api.ready3d((t) => start(api, t).catch((e) => console.warn("cat3d", e)));
}

async function start(api, t) {
  const { THREE, scene } = t;
  const canSound = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("assets/3d/cat.glb");
  const cat = g.scene;
  cat.name = "Bakunin";
  cat.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
  const mixer = new THREE.AnimationMixer(cat);
  const CL = Object.fromEntries(g.animations.map((a) => [a.name, a]));
  let cur = null;
  // crossfaded clips: looping, or once (the promise resolves near its end)
  function play(name, { once = false, fade = 0.45, speed = 1 } = {}) {
    const clip = CL[name]; if (!clip) return Promise.resolve();
    const a = mixer.clipAction(clip);
    if (a === cur && !once) return Promise.resolve();
    a.reset(); a.setEffectiveTimeScale(speed); a.setEffectiveWeight(1);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once;
    if (cur && cur !== a && fade > 0) a.crossFadeFrom(cur, fade, true); else if (cur && cur !== a) cur.stop();
    a.play(); cur = a;
    return once ? new Promise((res) => setTimeout(res, Math.max(0, (clip.duration / speed - fade * 0.5) * 1000))) : Promise.resolve();
  }

  // ---------- ticking: full rate while he acts, slow while he sleeps ----------
  let fast = 0, offF = null, last = performance.now(), moving = null;
  const hidden = () => document.hidden || document.body.classList.contains("deep") || document.body.classList.contains("sidedeep");
  function step(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; mixer.update(dt); if (moving) moving(dt); }
  function busy(on) {
    fast = Math.max(0, fast + (on ? 1 : -1));
    if (fast > 0 && !offF) { last = performance.now(); offF = t.onFrame(step); }
    if (fast === 0 && offF) { offF(); offF = null; }
  }
  setInterval(() => { if (fast || hidden()) { last = performance.now(); return; } step(performance.now()); t.invalidate(); }, 110);

  // ---------- where he may be: none of them in front of a spine ----------
  const down = new THREE.Raycaster(), V = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
  function surfaceY(x, z, maxY) {
    down.set(V.set(x, maxY, z), DOWN);
    for (const h of down.intersectObjects(scene.children, true)) {
      let o = h.object, mine = false; if (!o.isMesh || !o.visible) continue;
      for (; o; o = o.parent) if (o === cat) mine = true;
      if (!mine) return h.point.y;
    }
    return 0;
  }
  const SPOTS = {
    top() { const b = t.bookcase, a = t.anchors.bookcaseTop.position; return { p: new THREE.Vector3(b.x - b.w / 2 + 0.24, a.y - 0.025, b.z + 0.02), ry: Math.PI / 2, pose: "sleep_idle" }; },
    chair() { const x = -1.82, z = -0.22; return { p: new THREE.Vector3(x, surfaceY(x, z, 0.62), z), ry: 0.9, pose: "sleep_idle" }; },
    rug() { return { p: new THREE.Vector3(-0.6, 0.012, -0.5), ry: -0.6, pose: "sleep_idle" }; },
  };
  // the floor point in front of a raised spot, from where he jumps
  function foot(s) {
    if (s.p.y < 0.05) return s.p.clone();
    const d = new THREE.Vector3(0, 0, 0.4).sub(s.p).setY(0).normalize().multiplyScalar(0.45);
    return s.p.clone().add(d).setY(0);
  }

  // ---------- movement ----------
  const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
  function turn(target, ms = 350) {
    return new Promise((res) => {
      const a0 = cat.rotation.y; let d = target - a0; d = Math.atan2(Math.sin(d), Math.cos(d));
      let k = 0;
      moving = (dt) => { k = Math.min(1, k + dt * 1000 / ms); cat.rotation.y = a0 + d * (1 - (1 - k) ** 2); if (k >= 1) { moving = null; res(); } };
    });
  }
  async function walk(to) {
    const from = cat.position.clone(), dist = from.distanceTo(to); if (dist < 0.03) return;
    play("walk", { fade: 0.35 });
    await turn(yawTo(from, to), 400);
    await new Promise((res) => {
      let s = 0;
      moving = (dt) => { s = Math.min(dist, s + dt * 0.42); cat.position.lerpVectors(from, to, s / dist); if (s >= dist) { moving = null; res(); } };
    });
  }
  async function jump(to) {
    const from = cat.position.clone();
    await turn(yawTo(from, to), 260);
    play("jump", { once: true, fade: 0.2 });
    await new Promise((r) => setTimeout(r, 160));
    const hop = 0.12 + Math.max(0, to.y - from.y) * 0.3, ms = 520;
    await new Promise((res) => {
      let k = 0;
      moving = (dt) => {
        k = Math.min(1, k + dt * 1000 / ms);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        cat.position.lerpVectors(from, to, e);
        cat.position.y = from.y + (to.y - from.y) * Math.sqrt(k) + hop * 4 * k * (1 - k);
        if (k >= 1) { moving = null; res(); }
      };
    });
    await play("idle", { fade: 0.3 });
  }
  let spot = null, going = false;
  async function goTo(name) {
    if (going || !SPOTS[name]) return; going = true; busy(true);
    try {
      const a = SPOTS[spot](), b = SPOTS[name]();
      await play("wake", { once: true });
      await play("stretch", { once: true });
      if (a.p.y > 0.05) await jump(foot(a));
      await walk(foot(b));
      if (b.p.y > 0.05) await jump(b.p); else await walk(b.p);
      await turn(b.ry, 500);
      spot = name; save();
      if (Math.random() < 0.5) await play("groom", { once: true });
      if (b.pose === "sleep_idle") await play("lie_down", { once: true });
      await play(b.pose, { fade: 0.8 });
    } finally { going = false; busy(false); t.invalidate(true); }
  }
  function settle(name) {
    const s = SPOTS[name](); spot = name;
    cat.position.copy(s.p); cat.rotation.y = s.ry; play(s.pose, { fade: 0 });
    t.invalidate(true);
  }
  const KEY = "cat3d.spot";
  const save = () => { try { localStorage.setItem(KEY, spot); } catch (e) { /* full */ } };
  const next = () => { const k = Object.keys(SPOTS).filter((k) => k !== spot); return k[Math.floor(Math.random() * k.length)]; };

  // ---------- purr: a low rumble pulsed about 24 times a second ----------
  let PURR = null, purrT = 0;
  function purr(ms = 1600) {
    clearTimeout(purrT); purrT = setTimeout(purrStop, ms);
    if (!canSound()) return;
    const a = api.ac && api.ac(); if (!a) return;
    if (PURR) { PURR.out.gain.setTargetAtTime(0.85, a.currentTime, 0.12); return; }
    try {
      const len = a.sampleRate, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260;
      const pk = a.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = 115; pk.gain.value = 9; pk.Q.value = 1.2;
      const am = a.createGain(); am.gain.value = 0.5;
      const lfo = a.createOscillator(); lfo.type = "triangle"; lfo.frequency.value = 24;
      const lg = a.createGain(); lg.gain.value = 0.48; lfo.connect(lg); lg.connect(am.gain);
      const out = a.createGain(); out.gain.value = 0.0001;
      src.connect(lp); lp.connect(pk); pk.connect(am); am.connect(out); out.connect(a.destination);
      const t0 = a.currentTime; src.start(t0); lfo.start(t0);
      out.gain.setTargetAtTime(0.85, t0, 0.15);
      PURR = { src, lfo, out };
    } catch (e) { PURR = null; }
  }
  function purrStop() {
    const P = PURR; if (!P) return; PURR = null;
    const a = api.ac(); if (!a) return; const t0 = a.currentTime;
    try { P.out.gain.setTargetAtTime(0.0001, t0, 0.25); P.src.stop(t0 + 1.3); P.lfo.stop(t0 + 1.3); } catch (e) { /* stopped */ }
  }

  // ---------- touch: tap = purr + slow blink; a second tap or a long stroke = he gets up and moves ----------
  let lastTap = 0, stroke = 0, blinking = false;
  async function blink() {
    if (blinking || going) return; blinking = true; busy(true);
    try { await play("slow_blink", { once: true, fade: 0.5 }); await play(SPOTS[spot]().pose, { fade: 0.8 }); }
    finally { blinking = false; busy(false); }
  }
  t.addPickable(cat, {
    tap() {
      if (going) return;
      const now = Date.now();
      if (now - lastTap < 4000) { lastTap = 0; purrStop(); goTo(next()); return; }
      lastTap = now; purr(); blink(); armIdle();
    },
    drag(phase) {
      if (going) return;
      if (phase === "start") stroke = 0;
      if (phase === "move") { stroke++; purr(900); if (stroke === 4) blink(); if (stroke > 160) { stroke = 0; purrStop(); goTo(next()); } }
      if (phase === "end" || phase === "cancel") armIdle();
    },
  });

  // left alone a long while, he moves by himself
  let idleT = 0;
  function armIdle() { clearTimeout(idleT); idleT = setTimeout(() => { if (!hidden() && !going) goTo(next()); armIdle(); }, (6 + Math.random() * 6) * 60e3); }

  scene.add(cat);
  try { spot = localStorage.getItem(KEY); } catch (e) { spot = null; }
  if (!SPOTS[spot]) spot = "top";
  const place = () => { if (!going) settle(spot); };
  place();
  api.on("books3d", place);              // the bookcase size depends on the books
  setTimeout(place, 2500);               // the armchair loads late
  armIdle();
  document.addEventListener("visibilitychange", () => { if (document.hidden) purrStop(); });
  api.BAKUNIN = { spot: () => spot, goTo, spots: Object.keys(SPOTS) };
}
