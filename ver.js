// Loaded by pdfjs/web/viewer.html before the viewer. Reads ?c=<code>, decrypts f/<code>.bin with the key
// saved by the library page, and opens the bytes in PDF.js. No key: back to the library.
(function () {
  const code = new URLSearchParams(location.search).get("c");
  const saved = localStorage.getItem("k");
  if (!saved || !/^\d{3}$/.test(code || "")) { location.replace("../../"); return; }

  document.addEventListener("webviewerloaded", () => {
    PDFViewerApplicationOptions.set("defaultUrl", "");
    PDFViewerApplicationOptions.set("disablePreferences", true);
    PDFViewerApplicationOptions.set("sidebarViewOnLoad", 0);
    start();
  });

  const S = crypto.subtle;
  const ub = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const dec = (key, u) => S.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, key, u.slice(12));

  async function start() {
    const app = window.PDFViewerApplication;
    const key = await S.importKey("raw", ub(saved), "AES-GCM", false, ["decrypt"]);
    const cat = JSON.parse(new TextDecoder().decode(
      await dec(key, new Uint8Array(await (await fetch("../../i.bin")).arrayBuffer()))));
    const item = cat.items.find((x) => x.c === code);
    const title = item ? `${item.c} · ${item.o}` : code;
    document.title = title;

    await app.initializedPromise;
    const res = await fetch(`../../f/${code}.bin`);
    const total = Number(res.headers.get("content-length")) || 0;
    const rd = res.body.getReader(); const parts = []; let got = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      parts.push(value); got += value.length;
      if (total) app.progress(Math.round(got / total * 100));
    }
    const buf = new Uint8Array(got); let o = 0;
    for (const p of parts) { buf.set(p, o); o += p.length; }
    let pdf;
    try { pdf = new Uint8Array(await dec(key, buf)); }
    catch (e) { localStorage.removeItem("k"); location.replace("../../"); return; }

    app.eventBus.on("documentloaded", () => setTimeout(() => { document.title = title; }, 0));
    await app.open({ data: pdf, filename: item ? item.n : code + ".pdf" });
    document.title = title;
  }
})();
