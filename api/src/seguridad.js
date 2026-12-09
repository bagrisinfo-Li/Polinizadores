import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { KEY_ENC, KEY_MAC } from "./config.js";

export function cifrar(texto) {                       // AES-256-GCM: iv(12) | tag(16) | datos
  if (texto == null || texto === "") return null;
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", KEY_ENC, iv);
  const enc = Buffer.concat([c.update(String(texto), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
export function descifrar(b64) {
  if (!b64) return null;
  const b = Buffer.from(b64, "base64"), d = createDecipheriv("aes-256-gcm", KEY_ENC, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
export const hashCorreo = (correo) => createHmac("sha256", KEY_MAC).update(String(correo).trim().toLowerCase()).digest("hex");
export const hashToken = (t) => createHash("sha256").update(t).digest("hex");
export const nuevoToken = () => randomBytes(32).toString("base64url");
export const idPublico = () => randomBytes(5).toString("hex");
export function iguales(a, b) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }
