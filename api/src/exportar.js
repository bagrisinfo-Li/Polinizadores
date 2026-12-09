import { writeFileSync, renameSync, existsSync, unlinkSync } from "node:fs";
import path from "node:path";
import { db } from "./db.js";
import { descifrar } from "./seguridad.js";
import { PUBLIC_DIR, TAXONOMIA } from "./config.js";

const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export function indice(p) {   // misma formula que scripts/build_directory.py (docs/PUNTAJES.md)
  let s = Math.min(p.redes.length, 3) / 3 + Math.min(p.actividades.length, 6) / 6 * 1.5 + Math.min(p.temas.length, 4) / 4;
  if (p.coordina) s += 1;
  if ((p.descripcion || "").length > 60) s += 0.5;
  return Math.round(Math.min(s, 5) * 10) / 10;
}

export function aPerfil(r) {
  return { id: r.id, nombre: r.nombre, institucion: r.institucion, estados: J(r.estados, []), municipio_cve: r.municipio_cve,
    redes: J(r.redes, []), temas: J(r.temas, []), actividades: J(r.actividades, []), descripcion: r.descripcion,
    ofrezco: r.ofrezco, busco: r.busco, tipo_actor: r.tipo_actor || "", sector: r.sector || "", polinizadores: J(r.polinizadores, []), participacion: J(r.participacion, []), enlaces: J(r.enlaces, {}), coordina: !!r.coordina, foto: !!r.foto,
    publicar: !!r.publicar, mostrar_correo: !!r.mostrar_correo, mostrar_whatsapp: !!r.mostrar_whatsapp,
    tiene_telefono: !!r.telefono_enc };
}

export function exportarDirectorio() {
  const rows = db.prepare("SELECT * FROM personas WHERE publicar = 1 ORDER BY nombre COLLATE NOCASE").all();
  const personas = rows.map((r) => {
    const p = aPerfil(r);
    const out = { id: p.id, nombre: p.nombre, institucion: p.institucion, estados: p.estados, redes: p.redes, temas: p.temas,
      actividades: p.actividades, descripcion: p.descripcion, ofrezco: p.ofrezco, busco: p.busco, tipo_actor: p.tipo_actor, sector: p.sector, polinizadores: p.polinizadores, participacion: p.participacion, enlaces: p.enlaces,
      coordina: p.coordina, indice: indice(p) };
    if (r.municipio_cve) out.municipio = r.municipio_cve;
    if (r.foto && existsSync(path.join(PUBLIC_DIR, "fotos", `${r.id}.webp`))) out.foto = `fotos/${r.id}.webp?v=${Date.parse(r.actualizado) || 0}`;
    if (r.mostrar_correo) out.c_email = Buffer.from(descifrar(r.correo_enc)).toString("base64");
    const tel = r.mostrar_whatsapp && descifrar(r.telefono_enc);
    if (tel) out.c_wa = Buffer.from("52" + tel).toString("base64");
    return out;
  });
  const destino = path.join(PUBLIC_DIR, "data", "directorio.json"), tmp = destino + ".tmp";
  writeFileSync(tmp, JSON.stringify({ demo: false, temas: TAXONOMIA.temas, redes: TAXONOMIA.redes, tax: { tipos_actor: TAXONOMIA.tipos_actor, sectores: TAXONOMIA.sectores, polinizadores: TAXONOMIA.polinizadores, participacion: TAXONOMIA.participacion }, personas }));
  renameSync(tmp, destino);                       // escritura atomica
  return personas.length;
}

export function exportarActividades() {
  const base = `FROM {t} x JOIN personas p ON p.id = x.persona_id WHERE x.estatus = 'publicado' AND p.publicar = 1`;
  const autor = (r) => ({ id: r.persona_id, nombre: r.autor_nombre, institucion: r.autor_inst });
  const eventos = db.prepare(`SELECT x.*, p.nombre autor_nombre, p.institucion autor_inst ${base.replace("{t}", "eventos")} ORDER BY x.fecha_inicio`).all().map((r) => ({
    id: r.id, titulo: r.titulo, tipo: r.tipo, fecha_inicio: r.fecha_inicio, fecha_fin: r.fecha_fin || undefined, modalidad: r.modalidad,
    estado: r.estado_geo || undefined, lugar: r.lugar || undefined, descripcion: r.descripcion, url: r.url || undefined, costo: r.costo || undefined, publico: r.publico || undefined, autor: autor(r) }));
  const galeria = db.prepare(`SELECT x.*, p.nombre autor_nombre, p.institucion autor_inst ${base.replace("{t}", "galeria")} ORDER BY x.creado DESC`).all().map((r) => ({
    id: r.id, imagen: `fotos/galeria/${r.id}.webp`, miniatura: `fotos/galeria/${r.id}_m.webp`, pie: r.pie, fecha: r.creado.slice(0, 10), autor: autor(r) }));
  const enlaces = db.prepare(`SELECT x.*, p.nombre autor_nombre, p.institucion autor_inst ${base.replace("{t}", "enlaces")} ORDER BY x.creado DESC`).all().map((r) => ({
    id: r.id, tipo: r.tipo, titulo: r.titulo, url: r.url, fecha: r.creado.slice(0, 10), autor: autor(r) }));
  const destino = path.join(PUBLIC_DIR, "data", "actividades.json"), tmp = destino + ".tmp";
  writeFileSync(tmp, JSON.stringify({ demo: false, eventos, galeria, enlaces }));
  renameSync(tmp, destino);
  return { eventos: eventos.length, galeria: galeria.length, enlaces: enlaces.length };
}
export function exportarTodo() { exportarActividades(); return exportarDirectorio(); }
export function borrarArchivosGaleria(id) {
  for (const f of [`${id}.webp`, `${id}_m.webp`]) { const p = path.join(PUBLIC_DIR, "fotos", "galeria", f); if (existsSync(p)) unlinkSync(p); }
}
