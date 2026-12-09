import { readFileSync } from "node:fs";
import { hkdfSync } from "node:crypto";
import path from "node:path";

const env = process.env;
export const PUBLIC_DIR = path.resolve(env.PUBLIC_DIR || "../site");
export const DB_PATH = env.DB_PATH || "./data/perfiles.db";
export const BASE_URL = (env.BASE_URL || "http://localhost:8000").replace(/\/$/, "");
export const PORT = +(env.PORT || 4010);
export const HOST = env.HOST || "127.0.0.1";
export const TOKEN_DIAS = +(env.TOKEN_DIAS || 30);
export const SESION_HORAS = 2;
export const TAXONOMIA = JSON.parse(readFileSync(path.join(PUBLIC_DIR, "data", "taxonomia.json"), "utf8"));

// Clave maestra (32 bytes en base64). Genera una con: openssl rand -base64 32
const master = env.DATA_KEY ? Buffer.from(env.DATA_KEY, "base64") : null;
if (!master || master.length !== 32) {
  if (env.NODE_ENV === "production") throw new Error("DATA_KEY invalida: usa 32 bytes en base64 (openssl rand -base64 32)");
  console.warn("[aviso] DATA_KEY no definida: usando clave de DESARROLLO. No usar en produccion.");
}
const base = master || Buffer.alloc(32, 7);
export const KEY_ENC = Buffer.from(hkdfSync("sha256", base, "", "polinizadores-enc", 32));
export const KEY_MAC = Buffer.from(hkdfSync("sha256", base, "", "polinizadores-mac", 32));
export const SMTP = env.SMTP_HOST ? { host: env.SMTP_HOST, port: +(env.SMTP_PORT || 465), secure: (env.SMTP_SECURE ?? "true") === "true", auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : null;
export const MAIL_FROM = env.MAIL_FROM || "Directorio de Polinizadores <no-reply@localhost>";

// Moderacion de contenido publicado por integrantes (eventos, galeria, enlaces):
//   manual (por defecto): queda "pendiente" hasta que la administracion lo apruebe (scripts/moderar.js)
//   automatica: se publica de inmediato y se retira despues si hace falta
export const MODERACION = env.MODERACION === "automatica" ? "automatica" : "manual";
export const ADMIN_EMAIL = env.ADMIN_EMAIL || "";
