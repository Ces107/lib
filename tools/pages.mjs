// Adds page data to the encrypted catalogue without touching the PDFs: p = [pages, width pt, height pt].
// pages.json is made with PyMuPDF from the plain PDFs (see the comment in build.mjs).
// Usage: node tools/pages.mjs <pages.json> <password>
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webcrypto as wc } from "node:crypto";

const subtle = wc.subtle;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [pagesFile, pw] = process.argv.slice(2);
const pages = JSON.parse(readFileSync(pagesFile, "utf8"));
const ub = (s) => new Uint8Array(Buffer.from(s, "base64"));
const open = (key, u) => subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, key, u.slice(12));

const kj = JSON.parse(readFileSync(join(root, "k.json"), "utf8"));
const base = await subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
let raw = null;
for (const w of kj.k) {
  const kek = await subtle.deriveKey({ name: "PBKDF2", salt: ub(w.s), iterations: kj.i, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  try { raw = new Uint8Array(await open(kek, ub(w.c))); break; } catch (e) { /* next wrap */ }
}
if (!raw) throw new Error("wrong password");
const key = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
const cat = JSON.parse(new TextDecoder().decode(await open(key, new Uint8Array(readFileSync(join(root, "i.bin"))))));
for (const x of cat.items) {
  if (!Array.isArray(pages[x.c])) throw new Error("no page data for " + x.c);
  x.p = pages[x.c];
}
const iv = wc.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(cat))));
const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
writeFileSync(join(root, "i.bin"), out);
console.log(cat.items.length + " items with pages");
