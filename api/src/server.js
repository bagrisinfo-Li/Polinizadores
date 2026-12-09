import Fastify from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import sharp from "sharp";
import { mkdirSync, unlinkSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { db } from "./db.js";
import { BASE_URL, PORT, HOST, PUBLIC_DIR, TOKEN_DIAS, SESION_HORAS, TAXONOMIA } from "./config.js";
import { cifrar, descifrar, hashCorreo, hashToken, nuevoToken, idPublico } from "./seguridad.js";
import { aPerfil, exportarDirectorio, exportarTodo, borrarArchivosGaleria } from "./exportar.js";
import { registrarPublicaciones } from "./publicaciones.js";
import { enviar } from "./correo.js";

const FOTOS = path.join(PUBLIC_DIR, "fotos");
mkdirSync(FOTOS, { recursive: true });
const sumar = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const esCorreo = (s) => typeof s === "string" && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const solo = (arr, validos) => [...new Set((Array.isArray(arr) ? arr : []).filter((x) => validos.includes(x)))];
const txt = (s, n) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);

export function crearApp() {
  const app = Fastify({ logger: { level: "warn", redact: ["req.headers.cookie"] }, bodyLimit: 64 * 1024, trustProxy: true });
  app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "same-site" } });
  app.register(cookie);
  app.register(rateLimit, { global: true, max: 120, timeWindow: "1 minute" });
  app.register(multipart, { limits: { fileSize: 3 * 1024 * 1024, files: 1 } });

  // Proteccion CSRF: en peticiones que modifican datos, el Origin debe ser el del sitio
  app.addHook("onRequest", async (req, reply) => {
    if (["POST", "PUT", "DELETE"].includes(req.method)) {
      const o = req.headers.origin;
      if (o && o !== BASE_URL) return reply.code(403).send({ error: "Origen no permitido" });
    }
  });

  const sesion = (req) => {
    const t = req.cookies?.sid; if (!t) return null;
    return db.prepare("SELECT p.* FROM sesiones s JOIN personas p ON p.id = s.persona_id WHERE s.hash = ? AND s.expira > ?").get(hashToken(t), new Date().toISOString()) || null;
  };
  const requiere = async (req, reply) => { const p = sesion(req); if (!p) return reply.code(401).send({ error: "Sesion vencida. Pide un nuevo enlace." }); req.persona = p; };

  app.get("/api/salud", async () => ({ ok: true }));

  // 1) El enlace del correo -> cookie de sesion HttpOnly; se retira el token de la URL
  app.get("/api/sesion", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const t = String(req.query.t || "");
    const fila = t && db.prepare("SELECT persona_id FROM tokens WHERE hash = ? AND expira > ?").get(hashToken(t), new Date().toISOString());
    if (!fila) return reply.redirect("/perfil.html?error=enlace", 302);
    const sid = nuevoToken();
    db.prepare("INSERT INTO sesiones (hash, persona_id, expira) VALUES (?,?,?)").run(hashToken(sid), fila.persona_id, sumar(SESION_HORAS));
    reply.setCookie("sid", sid, { httpOnly: true, secure: BASE_URL.startsWith("https"), sameSite: "strict", path: "/", maxAge: SESION_HORAS * 3600 });
    reply.header("Referrer-Policy", "no-referrer").redirect("/perfil.html", 302);
  });

  // 2) Pedir un enlace nuevo (respuesta siempre igual: no revela si el correo existe)
  app.post("/api/enlace", { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } }, async (req) => {
    const correo = req.body?.correo;
    if (esCorreo(correo)) {
      const p = db.prepare("SELECT id, nombre FROM personas WHERE correo_hash = ?").get(hashCorreo(correo));
      if (p) await enviarEnlace(p, correo);
    }
    return { ok: true, mensaje: "Si el correo esta registrado, recibiras un enlace para editar tu perfil." };
  });

  // 2b) Registro abierto: crea un perfil NO publico y envia el enlace personal (verifica que el correo es de quien se registra)
  app.post("/api/registro", { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } }, async (req, reply) => {
    const b = req.body || {}, T = TAXONOMIA, resp = { ok: true, mensaje: "Si el correo es valido, recibiras un enlace para completar tu perfil. Revisa tambien tu carpeta de spam." };
    if (b.web) return resp;   // honeypot
    if (!b.ok) return reply.code(400).send({ error: "Debes aceptar el aviso de privacidad para registrarte." });
    const nombre = txt(b.nombre, 120);
    if (nombre.length < 2 || !esCorreo(b.correo)) return reply.code(400).send({ error: "Escribe tu nombre y un correo valido." });
    const h = hashCorreo(b.correo);
    let p = db.prepare("SELECT id, nombre FROM personas WHERE correo_hash = ?").get(h);
    if (!p) {
      const id = idPublico(), estados = solo([b.estado], [...Object.keys(await estadosValidos()), "Nacional", "Otro país"]);
      db.prepare("INSERT INTO personas (id, correo_hash, correo_enc, nombre, estados, tipo_actor, sector) VALUES (?,?,?,?,?,?,?)")
        .run(id, h, cifrar(String(b.correo).trim().toLowerCase()), nombre, JSON.stringify(estados), T.tipos_actor.includes(b.tipo_actor) ? b.tipo_actor : "", T.sectores.includes(b.sector) ? b.sector : "");
      p = { id, nombre };
    }
    await enviarEnlace(p, String(b.correo).trim());
    return resp;
  });

  app.get("/api/yo", { preHandler: requiere }, async (req) => aPerfil(req.persona));

  app.put("/api/yo", { preHandler: requiere }, async (req, reply) => {
    const b = req.body || {}, T = TAXONOMIA, p = req.persona;
    const enlaces = {};
    for (const k of ["orcid", "web", "linkedin", "instagram", "x"]) {
      const v = txt(b.enlaces?.[k], 200); if (!v) continue;
      if (k === "orcid" ? !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(v) : !/^https:\/\/[^\s]+$/.test(v)) return reply.code(400).send({ error: `Enlace invalido: ${k}` });
      enlaces[k] = v;
    }
    let telefono = p.telefono_enc;
    if ("telefono" in b) { const d = String(b.telefono || "").replace(/\D/g, "").slice(-10); telefono = d.length === 10 ? cifrar(d) : d === "" ? null : (() => { throw Object.assign(new Error("Telefono invalido (10 digitos)"), { statusCode: 400 }); })(); }
    const publicar = b.publicar ? 1 : 0, mc = publicar && b.mostrar_correo ? 1 : 0, mw = publicar && b.mostrar_whatsapp && telefono ? 1 : 0;
    const cons = publicar ? (p.consentimiento_fecha || new Date().toISOString()) : null;
    db.prepare(`UPDATE personas SET nombre=?, institucion=?, estados=?, municipio_cve=?, redes=?, temas=?, actividades=?, descripcion=?, ofrezco=?, busco=?, enlaces=?, tipo_actor=?, sector=?, polinizadores=?, participacion=?,
      coordina=?, telefono_enc=?, publicar=?, mostrar_correo=?, mostrar_whatsapp=?, consentimiento_fecha=?, actualizado=datetime('now') WHERE id=?`).run(
      txt(b.nombre, 120) || p.nombre, txt(b.institucion, 160), JSON.stringify(solo(b.estados, [...Object.keys(await estadosValidos()), "Nacional", "Otro país"])),
      /^\d{5}$/.test(b.municipio_cve || "") ? b.municipio_cve : "", JSON.stringify(solo(b.redes?.map(String), Object.keys(T.redes)).map(Number)),
      JSON.stringify(solo(b.temas?.map(String), Object.keys(T.temas)).map(Number)), JSON.stringify(solo(b.actividades, T.actividades)),
      txt(b.descripcion, 700), txt(b.ofrezco, 300), txt(b.busco, 300), JSON.stringify(enlaces),
      T.tipos_actor.includes(b.tipo_actor) ? b.tipo_actor : "", T.sectores.includes(b.sector) ? b.sector : "", JSON.stringify(solo(b.polinizadores, T.polinizadores)), JSON.stringify(solo(b.participacion, T.participacion)),
      b.coordina ? 1 : 0, telefono, publicar, mc, mw, cons, p.id);
    exportarTodo();
    return aPerfil(db.prepare("SELECT * FROM personas WHERE id=?").get(p.id));
  });

  app.post("/api/yo/foto", { preHandler: requiere }, async (req, reply) => {
    const parte = await req.file();
    if (!parte) return reply.code(400).send({ error: "Falta el archivo" });
    const buf = await parte.toBuffer();
    if (parte.file.truncated) return reply.code(413).send({ error: "La foto pesa mas de 3 MB" });
    try {   // re-codifica: valida que sea imagen real y elimina EXIF/GPS
      const salida = await sharp(buf, { limitInputPixels: 40e6 }).rotate().resize(480, 480, { fit: "cover" }).webp({ quality: 80 }).toBuffer();
      writeFileSync(path.join(FOTOS, `${req.persona.id}.webp`), salida);
    } catch { return reply.code(400).send({ error: "El archivo no es una imagen valida (usa JPG, PNG o WebP)" }); }
    db.prepare("UPDATE personas SET foto=1, actualizado=datetime('now') WHERE id=?").run(req.persona.id);
    exportarDirectorio();
    return { ok: true };
  });

  app.delete("/api/yo/foto", { preHandler: requiere }, async (req) => {
    const f = path.join(FOTOS, `${req.persona.id}.webp`); if (existsSync(f)) unlinkSync(f);
    db.prepare("UPDATE personas SET foto=0 WHERE id=?").run(req.persona.id); exportarDirectorio(); return { ok: true };
  });

  // Derecho de cancelacion: borra todo
  app.delete("/api/yo", { preHandler: requiere }, async (req, reply) => {
    const f = path.join(FOTOS, `${req.persona.id}.webp`); if (existsSync(f)) unlinkSync(f);
    const gal = db.prepare("SELECT id FROM galeria WHERE persona_id=?").all(req.persona.id);
    db.prepare("DELETE FROM personas WHERE id=?").run(req.persona.id);   // cascada: tokens, sesiones, eventos, galeria, enlaces
    gal.forEach((g) => borrarArchivosGaleria(g.id));
    exportarTodo(); reply.clearCookie("sid", { path: "/" }); return { ok: true };
  });

  app.post("/api/salir", async (req, reply) => {
    if (req.cookies?.sid) db.prepare("DELETE FROM sesiones WHERE hash=?").run(hashToken(req.cookies.sid));
    reply.clearCookie("sid", { path: "/" }); return { ok: true };
  });

  // Contacto con reenvio: el remitente nunca ve el correo del destinatario
  app.post("/api/contacto", { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } }, async (req, reply) => {
    const b = req.body || {};
    if (b.web) return { ok: true };                                    // honeypot
    if (!esCorreo(b.de) || !txt(b.asunto, 120) || txt(b.mensaje, 2000).length < 10) return reply.code(400).send({ error: "Revisa los campos" });
    const dest = db.prepare("SELECT id, nombre, correo_enc FROM personas WHERE id=? AND publicar=1").get(String(b.destinatario || ""));
    if (!dest) return reply.code(404).send({ error: "Perfil no disponible" });
    const n = db.prepare("SELECT count(*) c FROM contactos_log WHERE destinatario=? AND fecha > datetime('now','-1 day')").get(dest.id).c;
    if (n >= 5) return reply.code(429).send({ error: "Esta persona ya recibio varios mensajes hoy. Intenta manana." });
    db.prepare("INSERT INTO contactos_log (destinatario) VALUES (?)").run(dest.id);
    await enviar({ to: descifrar(dest.correo_enc), replyTo: b.de, subject: `[Directorio de Polinizadores] ${txt(b.asunto, 120)}`,
      text: `Hola ${dest.nombre},\n\nAlguien te escribio desde el Directorio de Polinizadores de Mexico (${BASE_URL}). Puedes responder directamente a este correo (${b.de}).\n\n----\n${txt(b.mensaje, 2000)}\n----\n\nNo compartimos tu correo con quien te escribe. Para dejar de recibir mensajes o retirar tu perfil, usa tu enlace personal o escribe a quien administra el directorio.` });
    return { ok: true };
  });

  registrarPublicaciones(app, requiere);

  app.setErrorHandler((err, req, reply) => {
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    req.log.error(err); reply.code(500).send({ error: "Error interno" });
  });
  return app;
}

let _estados;
async function estadosValidos() { return (_estados ??= Object.fromEntries(Object.keys(JSON.parse((await import("node:fs")).readFileSync(path.join(PUBLIC_DIR, "data", "municipios.json"), "utf8"))).map((k) => [k, 1]))); }

export async function enlaceNuevo(personaId) {
  const t = nuevoToken();
  db.prepare("INSERT INTO tokens (hash, persona_id, expira) VALUES (?,?,?)").run(hashToken(t), personaId, sumar(TOKEN_DIAS * 24));
  return `${BASE_URL}/api/sesion?t=${t}`;
}
export async function enviarEnlace(p, correo) {
  const enlace = await enlaceNuevo(p.id);
  await enviar({ to: correo, subject: "Tu perfil en la Red de Polinizadores de México", text:
`Hola ${p.nombre},

Este enlace personal te permite revisar y completar tu perfil en la Red de Polinizadores de México: agregar una fotografía, tus temas, lo que ofreces y buscas, y decidir qué información se hace pública. Nada se publica sin tu autorización.

${enlace}

El enlace es personal (no lo reenvíes) y vence en ${TOKEN_DIAS} días. Si no lo solicitaste, ignora este mensaje.` });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = crearApp();
  exportarTodo();
  app.listen({ port: PORT, host: HOST }).then(() => console.log(`API en http://${HOST}:${PORT}`));
}
