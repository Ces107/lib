// Builds the encrypted library: k.json (content key wrapped once per password),
// i.bin (encrypted catalogue) and f/<code>.bin (encrypted PDFs).
// Usage: node tools/build.mjs <folder with PDFs + rows-v7.json> <annex H markdown> pass1 [pass2 ...]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webcrypto as wc } from "node:crypto";

const subtle = wc.subtle;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [src, annex, ...passwords] = process.argv.slice(2);
if (!src || !annex || passwords.length === 0) throw new Error("usage: build.mjs <src> <annex.md> pass...");

const ITER = 250000;
const b64 = (u8) => Buffer.from(u8).toString("base64");
const rand = (n) => wc.getRandomValues(new Uint8Array(n));

async function seal(key, data) {
  const iv = rand(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, key, data));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return out;
}

const raw = rand(32);
const key = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);

const wrapped = [];
for (const p of passwords) {
  const salt = rand(16);
  const base = await subtle.importKey("raw", new TextEncoder().encode(p), "PBKDF2", false, ["deriveKey"]);
  const kek = await subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  wrapped.push({ s: b64(salt), c: b64(await seal(kek, raw)) });
}
writeFileSync(join(root, "k.json"), JSON.stringify({ i: ITER, k: wrapped }));

// Catalogue
const rows = JSON.parse(readFileSync(join(src, "rows-v7.json"), "utf8"));
const pdfs = readdirSync(src).filter((f) => f.endsWith(".pdf"));
const md = readFileSync(annex, "utf8").replace(/\r\n/g, "\n");
// pages.json (optional, same folder): {code: [pages, width pt, height pt]}, made with PyMuPDF:
// python -c "import pymupdf,glob,json; ..." (see tools/pages.mjs to add it to an existing build)
const pagesPath = join(src, "pages.json");
const pageData = pdfs.length && readdirSync(src).includes("pages.json") ? JSON.parse(readFileSync(pagesPath, "utf8")) : {};

// Theme intros (first paragraph under each ### H.n heading)
const themes = [];
for (const m of md.matchAll(/^### (H\.(\d+)) (.+)\n\n([^\n]+)/gm)) {
  const n = Number(m[2]);
  if (n >= 3 && n <= 11) themes.push({ id: m[1], name: m[3].trim() });
}

// Reading order from H.12
const h12 = md.split("### H.12 Orden de lectura")[1].split("\n## ")[0];
const stages = [];
for (const m of h12.matchAll(/^\d+\. ([^:]+):(.+)$/gm)) {
  const codes = [...m[2].matchAll(/\((\d{3})\)/g)].map((x) => x[1]);
  stages.push({ name: m[1].replace(/, unas seis horas$/, "").trim(), codes });
}

rmSync(join(root, "f"), { recursive: true, force: true });
mkdirSync(join(root, "f"));
const items = [];
for (const r of rows) {
  const file = pdfs.find((f) => f.startsWith(r.code + " "));
  if (!file) throw new Error("missing PDF for " + r.code);
  const data = readFileSync(join(src, file));
  writeFileSync(join(root, "f", r.code + ".bin"), await seal(key, data));
  items.push({
    c: r.code, a: r.autor, o: r.obra, y: r.fecha, t: r.apartado.split(" ")[0],
    l: r.leer, u: Array.isArray(r.url) ? r.url[0] : r.url, n: file, b: data.length, p: pageData[r.code],
  });
}
const cat = { themes, stages, items };
writeFileSync(join(root, "i.bin"), await seal(key, new TextEncoder().encode(JSON.stringify(cat))));
console.log(`${items.length} texts, ${themes.length} themes, ${stages.length} stages, ${passwords.length} keys`);
