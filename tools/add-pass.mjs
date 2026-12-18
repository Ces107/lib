// Adds a password to the library without re-encrypting anything: unwraps the content key with a password that
// already works and wraps it again for the new one (one more slot in k.json).
// Usage: node tools/add-pass.mjs <a password that already works> <new password>
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webcrypto as wc } from "node:crypto";

const subtle = wc.subtle;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [oldPass, newPass] = process.argv.slice(2);
if (!oldPass || !newPass) { console.error("usage: node tools/add-pass.mjs <current password> <new password>"); process.exit(1); }

const file = join(root, "k.json");
const kj = JSON.parse(readFileSync(file, "utf8"));
const ub = (s) => new Uint8Array(Buffer.from(s, "base64"));
const b64 = (u8) => Buffer.from(u8).toString("base64");

async function kek(pass, salt, use) {
  const base = await subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", salt, iterations: kj.i, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, [use]);
}

let raw = null;
for (const w of kj.k) {
  const c = ub(w.c);
  try { raw = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: c.slice(0, 12) }, await kek(oldPass, ub(w.s), "decrypt"), c.slice(12))); break; }
  catch (e) { /* not this slot */ }
}
if (!raw) { console.error("That password does not open the library: nothing changed."); process.exit(2); }

for (const w of kj.k) {   // already there? then do nothing
  const c = ub(w.c);
  try { await subtle.decrypt({ name: "AES-GCM", iv: c.slice(0, 12) }, await kek(newPass, ub(w.s), "decrypt"), c.slice(12)); console.log("The new password already works: nothing changed."); process.exit(0); }
  catch (e) { /* next */ }
}

const salt = wc.getRandomValues(new Uint8Array(16)), iv = wc.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, await kek(newPass, salt, "encrypt"), raw));
const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
kj.k.push({ s: b64(salt), c: b64(out) });
writeFileSync(file, JSON.stringify(kj));
console.log(`Done: k.json now has ${kj.k.length} passwords.`);
