// Eventos, galeria y enlaces publicados por integrantes (requieren perfil publicado y, por defecto, moderacion).
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "./db.js";
import { PUBLIC_DIR, MODERACION, ADMIN_EMAIL, BASE_URL } from "./config.js";
import { idPublico } from "./seguridad.js";
import { exportarActividades, borrarArchivosGaleria } from "./exportar.js";
import { enviar } from "./correo.js";

const GAL = path.join(PUBLIC_DIR, "fotos", "galeria");
mkdirSync(GAL, { recursive: true });

export const TIPOS_EVENTO = ["taller", "curso", "congreso", "jornada", "monitoreo", "charla", "convocatoria", "voluntariado", "oportunidad", "reunion", "otro"];
export const MODALIDADES = ["presencial", "virtual", "mixta"];
export const TIPOS_ENLACE = ["video", "red_social", "documento", "sitio"];
const HOSTS = {
  video: ["youtube.com", "youtu.be", "vimeo.com", "facebook.com", "fb.watch", "tiktok.com"],
  red_social: ["facebook.com", "instagram.com", "x.com", "twitter.com", "linkedin.com", "tiktok.com", "youtube.com", "threads.net", "bsky.app"],
};
const LIMITES = { eventos: 30, galeria: 12, enlaces: 20 };
const txt = (s, n) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);
const fechaOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const err = (code, msg) => Object.assign(new Error(msg), { statusCode: code });

export function urlSegura(u, tipo) {
  let x; try { x = new URL(String(u).trim()); } catch { return null; }
  const h = x.hostname.toLowerCase();
  if (x.protocol !== "https:" || x.username || x.password || String(u).length > 300) return null;
  if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || /(^|\.)(localhost|local|internal)$/.test(h)) return null;
  const permitidos = HOSTS[tipo];
  if (permitidos && !permitidos.some((d) => h === d || h.endsWith("." + d))) return null;
  return x.toString();
}

const estatusInicial = () => (MODERACION === "automatica" ? "publicado" : "pendiente");
async function avisarAdmin(que, persona) {
  if (MODERACION === "automatica" || !ADMIN_EMAIL) return;
  await enviar({ to: ADMIN_EMAIL, subject: "[Red de Polinizadores] Contenido pendiente de revisar", text: `${persona.nombre} propuso ${que}.\n\nRevisa con:\n  docker exec polinizadores-api node scripts/moderar.js listar\n\nSitio: ${BASE_URL}` }).catch(() => {});
}
const cuenta = (t, pid) => db.prepare(`SELECT count(*) c FROM ${t} WHERE persona_id=? AND estatus <> 'rechazado'`).get(pid).c;

export function registrarPublicaciones(app, requiere) {
  const publicado = async (req, reply) => { if (!req.persona.publicar) return reply.code(403).send({ error: "Primero autoriza publicar tu perfil en la página Mi perfil." }); };
  const pre = { preHandler: [requiere, publicado] };

  app.get("/api/yo/actividades", { preHandler: requiere }, async (req) => {
    const p = req.persona.id, q = (t) => db.prepare(`SELECT * FROM ${t} WHERE persona_id=? ORDER BY creado DESC`).all(p);
    return { moderacion: MODERACION, publicable: !!req.persona.publicar, eventos: q("eventos"), galeria: q("galeria"), enlaces: q("enlaces") };
  });

  app.post("/api/yo/eventos", pre, async (req, reply) => {
    const b = req.body || {};
    const titulo = txt(b.titulo, 120), tipo = b.tipo, mod = b.modalidad, ini = String(b.fecha_inicio || ""), fin = b.fecha_fin ? String(b.fecha_fin) : "";
    if (titulo.length < 4) throw err(400, "Escribe un título (mínimo 4 caracteres)");
    if (!TIPOS_EVENTO.includes(tipo) || !MODALIDADES.includes(mod)) throw err(400, "Tipo o modalidad no válidos");
    if (!fechaOk(ini) || (fin && (!fechaOk(fin) || fin < ini))) throw err(400, "Fechas no válidas (AAAA-MM-DD; el fin no puede ser anterior al inicio)");
    const hoy = new Date(), min = new Date(hoy - 365 * 864e5).toISOString().slice(0, 10), max = new Date(+hoy + 730 * 864e5).toISOString().slice(0, 10);
    if (ini < min || ini > max) throw err(400, "La fecha debe estar entre hace un año y dentro de dos años");
    let url = ""; if (b.url) { url = urlSegura(b.url); if (!url) throw err(400, "El enlace debe ser https:// válido"); }
    if (cuenta("eventos", req.persona.id) >= LIMITES.eventos) throw err(429, "Alcanzaste el máximo de eventos");
    const id = idPublico(), st = estatusInicial();
    db.prepare("INSERT INTO eventos (id, persona_id, titulo, tipo, fecha_inicio, fecha_fin, modalidad, estado_geo, lugar, descripcion, url, costo, publico, estatus) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(id, req.persona.id, titulo, tipo, ini, fin || null, mod, txt(b.estado, 40), txt(b.lugar, 120), txt(b.descripcion, 600), url, txt(b.costo, 60), txt(b.publico, 100), st);
    exportarActividades(); await avisarAdmin(`el evento "${titulo}"`, req.persona);
    return { ok: true, id, estatus: st };
  });

  app.post("/api/yo/enlaces", pre, async (req) => {
    const b = req.body || {}, tipo = b.tipo, titulo = txt(b.titulo, 120);
    if (!TIPOS_ENLACE.includes(tipo) || titulo.length < 3) throw err(400, "Indica el tipo y un título");
    const url = urlSegura(b.url, tipo);
    if (!url) throw err(400, tipo in HOSTS ? `Para "${tipo}" usa un enlace https de: ${HOSTS[tipo].join(", ")}` : "El enlace debe ser https:// válido");
    if (cuenta("enlaces", req.persona.id) >= LIMITES.enlaces) throw err(429, "Alcanzaste el máximo de enlaces");
    const id = idPublico(), st = estatusInicial();
    db.prepare("INSERT INTO enlaces (id, persona_id, tipo, titulo, url, estatus) VALUES (?,?,?,?,?,?)").run(id, req.persona.id, tipo, titulo, url, st);
    exportarActividades(); await avisarAdmin(`el enlace "${titulo}"`, req.persona);
    return { ok: true, id, estatus: st };
  });

  // Galeria: ?pie=...&ok=1 en la URL; ok=1 = confirma que es autoria propia y que las personas que aparecen aceptaron
  app.post("/api/yo/galeria", pre, async (req) => {
    if (req.query.ok !== "1") throw err(400, "Debes confirmar que la imagen es tuya y que las personas que aparecen están de acuerdo");
    const parte = await req.file({ limits: { fileSize: 5 * 1024 * 1024 } });
    if (!parte) throw err(400, "Falta la imagen");
    const buf = await parte.toBuffer();
    if (parte.file.truncated) throw err(413, "La imagen pesa más de 5 MB");
    if (cuenta("galeria", req.persona.id) >= LIMITES.galeria) throw err(429, "Alcanzaste el máximo de imágenes");
    const id = idPublico();
    try {   // re-codifica: confirma que es imagen real y elimina EXIF/GPS
      const img = sharp(buf, { limitInputPixels: 50e6 }).rotate();
      writeFileSync(path.join(GAL, `${id}.webp`), await img.clone().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer());
      writeFileSync(path.join(GAL, `${id}_m.webp`), await img.clone().resize(480, 360, { fit: "cover" }).webp({ quality: 75 }).toBuffer());
    } catch { throw err(400, "El archivo no es una imagen válida (usa JPG, PNG o WebP)"); }
    const st = estatusInicial();
    db.prepare("INSERT INTO galeria (id, persona_id, pie, estatus) VALUES (?,?,?,?)").run(id, req.persona.id, txt(req.query.pie, 140), st);
    exportarActividades(); await avisarAdmin("una imagen para la galería", req.persona);
    return { ok: true, id, estatus: st };
  });

  for (const t of ["eventos", "enlaces", "galeria"]) {
    app.delete(`/api/yo/${t}/:id`, { preHandler: requiere }, async (req, reply) => {
      const f = db.prepare(`SELECT id FROM ${t} WHERE id=? AND persona_id=?`).get(String(req.params.id), req.persona.id);
      if (!f) return reply.code(404).send({ error: "No encontrado" });
      db.prepare(`DELETE FROM ${t} WHERE id=?`).run(f.id);
      if (t === "galeria") borrarArchivosGaleria(f.id);
      exportarActividades(); return { ok: true };
    });
  }
}
