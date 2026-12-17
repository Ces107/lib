// Encrypts a plain text file into f/<code>.bin with the library's content key (unwrapped with one of the
// library passwords), so the drawer can read it like the books.
// Usage: node tools/seal-text.mjs <file.txt> <code> <password>
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webcrypto as wc } from "node:crypto";

const subtle = wc.subtle, root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [file, code, pass] = process.argv.slice(2);
if (!file || !code || !pass) throw new Error("usage: seal-text.mjs <file.txt> <code> <password>");
const K = JSON.parse(readFileSync(join(root, "k.json"), "utf8"));
const u8 = (b) => new Uint8Array(Buffer.from(b, "base64"));
const base = await subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
let raw = null;
for (const w of K.k) {
  const kek = await subtle.deriveKey({ name: "PBKDF2", salt: u8(w.s), iterations: K.i, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const c = u8(w.c);
  try { raw = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: c.slice(0, 12) }, kek, c.slice(12))); break; }
  catch (e) { /* another password's slot */ }
}
if (!raw) throw new Error("wrong password");
const key = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const iv = wc.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, key, readFileSync(file)));
const out = new Uint8Array(12 + ct.length);
out.set(iv); out.set(ct, 12);
writeFileSync(join(root, "f", code + ".bin"), out);
console.log("f/" + code + ".bin", out.length, "bytes");
