import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const AUTO = process.env.TEST_AUTOMATICA === "1";
const tmp = mkdtempSync(path.join(tmpdir(), "pub-"));
mkdirSync(path.join(tmp, "pub/data"), { recursive: true });
for (const f of ["taxonomia.json", "municipios.json"]) copyFileSync(new URL(`../../site/data/${f}`, import.meta.url), path.join(tmp, "pub/data", f));
process.env.PUBLIC_DIR = path.join(tmp, "pub"); process.env.DB_PATH = path.join(tmp, "t.db");
process.env.BASE_URL = "https://ejemplo.test"; process.env.DATA_KEY = Buffer.alloc(32, 5).toString("base64");
if (AUTO) process.env.MODERACION = "automatica"; process.env.ADMIN_EMAIL = "admin@ejemplo.org";

const { crearApp, enlaceNuevo } = await import("../src/server.js");
const { db } = await import("../src/db.js");
const { cifrar, hashCorreo } = await import("../src/seguridad.js");
const { exportarTodo, exportarActividades } = await import("../src/exportar.js");
const { bandeja } = await import("../src/correo.js");
const sharp = (await import("sharp")).default;
const app = crearApp(); await app.ready();
const act = () => JSON.parse(readFileSync(path.join(tmp, "pub/data/actividades.json"), "utf8"));
const galDir = path.join(tmp, "pub/fotos/galeria");
const ses = async (id) => { const t = new URL(await enlaceNuevo(id)).searchParams.get("t"); const r = await app.inject(`/api/sesion?t=${t}`); return { sid: r.cookies.find((x) => x.name === "sid").value }; };
const png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#58a" } }).png().toBuffer();
const mp = (buf, tipo = "image/png") => { const bd = "----z"; return { headers: { "content-type": `multipart/form-data; boundary=${bd}` }, payload: Buffer.concat([Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="f"; filename="a.png"\r\nContent-Type: ${tipo}\r\n\r\n`), buf, Buffer.from(`\r\n--${bd}--\r\n`)]) }; };
let A, B;
const futuro = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const ev = { titulo: "Taller de jardines polinizadores", tipo: "taller", modalidad: "presencial", fecha_inicio: futuro(30), estado: "Yucatán", lugar: "Mérida", descripcion: "Aprende a sembrar plantas nativas.", url: "https://ejemplo.org/taller" };

before(async () => {
  for (const [i, c, n, pub] of [["aaa1111111", "a@ejemplo.org", "Ana Prueba", 1], ["bbb2222222", "b@ejemplo.org", "Beto Prueba", 0], ["ccc3333333", "c@ejemplo.org", "Carla Prueba", 1]])
    db.prepare("INSERT INTO personas (id, correo_hash, correo_enc, nombre, publicar) VALUES (?,?,?,?,?)").run(i, hashCorreo(c), cifrar(c), n, pub);
  exportarTodo(); A = await ses("aaa1111111"); B = await ses("bbb2222222");
});

test("sin perfil publicado no se puede publicar nada", async () => {
  const r = await app.inject({ method: "POST", url: "/api/yo/eventos", cookies: B, payload: ev }); assert.equal(r.statusCode, 403);
});
test("evento: validaciones", async () => {
  for (const mal of [{ tipo: "fiesta" }, { modalidad: "x" }, { fecha_inicio: "2027-02-30" }, { fecha_fin: "2000-01-01" }, { url: "javascript:alert(1)" }, { url: "http://inseguro.mx" }, { titulo: "ab" }, { fecha_inicio: "2010-01-01" }]) {
    const r = await app.inject({ method: "POST", url: "/api/yo/eventos", cookies: A, payload: { ...ev, ...mal } }); assert.equal(r.statusCode, 400, JSON.stringify(mal));
  }
});
test(AUTO ? "automatica: se publica de inmediato" : "moderacion: queda pendiente, no se exporta, avisa al admin y al aprobar aparece", async () => {
  const n0 = bandeja.length;
  const r = await app.inject({ method: "POST", url: "/api/yo/eventos", cookies: A, payload: ev }); assert.equal(r.statusCode, 200);
  const id = r.json().id;
  if (AUTO) { assert.equal(r.json().estatus, "publicado"); assert.equal(act().eventos.length, 1); assert.equal(bandeja.length, n0); return; }
  assert.equal(r.json().estatus, "pendiente"); assert.equal(act().eventos.length, 0);
  assert.ok(bandeja.slice(n0).some((m) => m.to === "admin@ejemplo.org"));
  db.prepare("UPDATE eventos SET estatus='publicado' WHERE id=?").run(id); exportarActividades();
  const e = act().eventos[0]; assert.equal(e.titulo, ev.titulo); assert.equal(e.autor.nombre, "Ana Prueba"); assert.equal(JSON.stringify(act()).includes("a@ejemplo.org"), false);
});
test("enlaces: lista de hosts por tipo y URLs peligrosas", async () => {
  const ok = (p) => app.inject({ method: "POST", url: "/api/yo/enlaces", cookies: A, payload: p });
  assert.equal((await ok({ tipo: "video", titulo: "Abejas nativas", url: "https://www.youtube.com/watch?v=abc" })).statusCode, 200);
  assert.equal((await ok({ tipo: "red_social", titulo: "Mi Instagram", url: "https://instagram.com/colectivo" })).statusCode, 200);
  assert.equal((await ok({ tipo: "documento", titulo: "Guía", url: "https://ejemplo.org/guia.pdf" })).statusCode, 200);
  for (const p of [{ tipo: "video", url: "https://malo.com/v" }, { tipo: "video", url: "https://youtube.com.malo.com/v" }, { tipo: "sitio", url: "http://x.mx" }, { tipo: "sitio", url: "https://127.0.0.1/a" },
    { tipo: "sitio", url: "https://user:pw@ejemplo.org/" }, { tipo: "sitio", url: "https://localhost/a" }, { tipo: "sitio", url: "javascript:alert(1)" }, { tipo: "otro", url: "https://ejemplo.org" }])
    assert.equal((await ok({ titulo: "Titulo", ...p })).statusCode, 400, p.url);
});
let gid;
test("galeria: exige confirmacion, re-codifica (1600 px + miniatura) y rechaza no-imagenes", async () => {
  const sin = await app.inject({ method: "POST", url: "/api/yo/galeria?pie=x", cookies: A, ...mp(png) }); assert.equal(sin.statusCode, 400);
  const r = await app.inject({ method: "POST", url: "/api/yo/galeria?ok=1&pie=" + encodeURIComponent("Jornada en Mérida"), cookies: A, ...mp(png) }); assert.equal(r.statusCode, 200); gid = r.json().id;
  const g = await sharp(path.join(galDir, `${gid}.webp`)).metadata(), m = await sharp(path.join(galDir, `${gid}_m.webp`)).metadata();
  assert.deepEqual([g.format, g.width], ["webp", 1600]); assert.deepEqual([m.width, m.height], [480, 360]);
  const mala = await app.inject({ method: "POST", url: "/api/yo/galeria?ok=1", cookies: A, ...mp(Buffer.from("<svg onload=alert(1)>")) }); assert.equal(mala.statusCode, 400);
  if (!AUTO) { assert.equal(act().galeria.length, 0); db.prepare("UPDATE galeria SET estatus='publicado' WHERE id=?").run(gid); exportarActividades(); }
  assert.equal(act().galeria[0].pie, "Jornada en Mérida");
});
test("nadie puede borrar publicaciones ajenas", async () => {
  const C = await ses("ccc3333333");
  const r = await app.inject({ method: "DELETE", url: `/api/yo/galeria/${gid}`, cookies: C }); assert.equal(r.statusCode, 404); assert.ok(existsSync(path.join(galDir, `${gid}.webp`)));
});
test("al despublicar el perfil desaparecen sus actividades; al reactivarlo vuelven", async () => {
  const base = { nombre: "Ana Prueba", estados: ["Yucatán"] };
  await app.inject({ method: "PUT", url: "/api/yo", cookies: A, payload: { ...base, publicar: false } });
  const a = act(); assert.equal(a.eventos.length + a.galeria.length + a.enlaces.length, 0);
  await app.inject({ method: "PUT", url: "/api/yo", cookies: A, payload: { ...base, publicar: true } });
  assert.ok(act().eventos.length >= 1);
});
test("borrar la imagen propia elimina los archivos", async () => {
  const r = await app.inject({ method: "DELETE", url: `/api/yo/galeria/${gid}`, cookies: A }); assert.equal(r.statusCode, 200);
  assert.equal(existsSync(path.join(galDir, `${gid}.webp`)), false); assert.equal(existsSync(path.join(galDir, `${gid}_m.webp`)), false);
});
test("eliminar el perfil borra eventos, enlaces e imagenes", async () => {
  const r = await app.inject({ method: "POST", url: "/api/yo/galeria?ok=1", cookies: A, ...mp(png) }); const id = r.json().id; assert.ok(existsSync(path.join(galDir, `${id}.webp`)));
  await app.inject({ method: "DELETE", url: "/api/yo", cookies: A });
  assert.equal(existsSync(path.join(galDir, `${id}.webp`)), false);
  assert.equal(db.prepare("SELECT count(*) c FROM eventos WHERE persona_id='aaa1111111'").get().c, 0);
});
