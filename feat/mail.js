// The pigeon: drag a sheet or a stapled bundle onto it and it carries the PDF away
// (share sheet with the file; else download + mail client). A delivered sheet goes back into its book.
export default function init(api) {
  const { SFX } = api;
  const pigeon = document.getElementById("pigeon");
  let HELD = null;

  api.target({ el: pigeon, accept: () => !HELD, drop: (o) => give(o) });

  pigeon.addEventListener("click", () => {
    api.ac();
    if (HELD && HELD.job.blob && !pigeon.classList.contains("fly")) { send(); return; }
    if (!HELD) { SFX.coo(); pigeon.classList.remove("peck"); void pigeon.getBoundingClientRect(); pigeon.classList.add("peck"); }
  });
  api.on("side", ({ on }) => {
    if (!on && HELD) { api.unhide(HELD.o.id); HELD = null; pigeon.className = "pigeon"; }
  });

  function give(o) {
    const job = api.prebuild(o); if (!job) return;
    HELD = { o, job };
    api.hide(o.id);
    pigeon.classList.add("hold"); SFX.coo();
    if (job.blob) { send(); return; }   // still inside the drop gesture, so the share sheet may open
    job.p.then(() => { if (HELD && HELD.job === job) { pigeon.classList.add("ready"); SFX.coo(); } },
      () => { if (HELD && HELD.job === job) giveBack(true); });
  }
  function giveBack(failed) {
    if (HELD) api.unhide(HELD.o.id);
    HELD = null;
    pigeon.className = "pigeon" + (failed ? " no" : "");
  }
  function fileName(ids) {
    const t = api.items.find((x) => x.id === ids[0]);
    if (ids.length === 1 && t && t.c && t.p) return `${t.c}-p${t.p}.pdf`;
    const d = new Date(), z = (n) => String(n).padStart(2, "0");
    return `grapado-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.pdf`;
  }
  function send() {
    const { o, job } = HELD, ids = api.idsOf(o), name = fileName(ids);
    const text = ids.map((i) => api.label(api.items.find((y) => y.id === i))).filter(Boolean).join("\n");
    const file = new File([job.blob], name, { type: "application/pdf" });
    pigeon.classList.remove("ready"); pigeon.classList.add("fly", "flap"); SFX.flap();
    let shared = null;
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) shared = navigator.share({ files: [file], title: "Páginas", text });
    } catch (e) { shared = null; }
    if (shared) {
      shared.then(() => delivered(o, job), (err) => {
        if (err && err.name === "AbortError") comeBack();
        else { mailFallback(job.blob, name, text); delivered(o, job); }
      });
    } else {
      mailFallback(job.blob, name, text);
      delivered(o, job);
    }
  }
  function delivered(o) {
    HELD = null;
    api.emit("sent", { o, ids: api.idsOf(o) });
    api.dropItem(o);
    setTimeout(() => pigeon.classList.remove("hold"), 1200);
    setTimeout(() => pigeon.classList.remove("fly"), 2200);
    setTimeout(() => pigeon.classList.remove("flap"), 3400);
  }
  function comeBack() {
    pigeon.classList.remove("fly");
    setTimeout(() => { pigeon.classList.remove("flap"); giveBack(false); }, 1200);
  }
  function mailFallback(blob, name, text) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setTimeout(() => {
      location.href = `mailto:?subject=${encodeURIComponent("Páginas")}&body=${encodeURIComponent(text + "\n\n(adjunto: " + name + ")")}`;
    }, 400);
  }
}
