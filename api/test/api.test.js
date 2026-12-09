import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const tmp = mkdtempSync(path.join(tmpdir(), "pol-"));
mkdirSync(path.join(tmp, "pub/data"), { recursive: true });
for (const f of ["taxonomia.json", "municipios.json"]) copyFileSync(new URL(`../../site/data/${f}`, import.meta.url), path.join(tmp, "pub/data", f));
process.env.PUBLIC_DIR = path.join(tmp, "pub"); process.env.DB_PATH = path.join(tmp, "t.db");
process.env.BASE_URL = "https://ejemplo.test"; process.env.DATA_KEY = Buffer.alloc(32, 9).toString("base64");

const { crearApp, enlaceNuevo } = await import("../src/server.js");
const { db } = await import("../src/db.js");
const { cifrar, hashCorreo } = await import("../src/seguridad.js");
const { bandeja } = await import("../src/correo.js");
const { exportarDirectorio } = await import("../src/exportar.js");
const app = crearApp(); await app.ready();
const pub = () => JSON.parse(readFileSync(path.join(tmp, "pub/data/directorio.json"), "utf8"));
let cookie, id = "abc1234567", id2 = "def1234567";
const png = await (await import("sharp")).default({ create: { width: 800, height: 600, channels: 3, background: "#4a8" } }).png().toBuffer();

before(async () => {
  for (const [i, c] of [[id, "ana@ejemplo.org"], [id2, "luis@ejemplo.org"]])
    db.prepare("INSERT INTO personas (id, correo_hash, correo_enc, nombre) VALUES (?,?,?,?)").run(i, hashCorreo(c), cifrar(c), i === id ? "Ana Prueba" : "Luis Prueba");
  exportarDirectorio();
});

test("enlace invalido no inicia sesion", async () => {
  const r = await app.inject("/api/sesion?t=falso"); assert.equal(r.statusCode, 302); assert.match(r.headers.location, /error=enlace/);
  assert.equal((await app.inject("/api/yo")).statusCode, 401);
});
test("enlace valido -> cookie HttpOnly y sin token en la URL", async () => {
  const link = await enlaceNuevo(id), t = new URL(link).searchParams.get("t");
  const r = await app.inject(`/api/sesion?t=${t}`);
  assert.equal(r.headers.location, "/perfil.html");
  const c = r.cookies.find((x) => x.name === "sid"); assert.ok(c.httpOnly && c.secure && c.sameSite === "Strict"); cookie = { sid: c.value };
});
test("nadie publicado por defecto; guardar sin consentimiento no publica", async () => {
  assert.equal(pub().personas.length, 0);
  const r = await app.inject({ method: "PUT", url: "/api/yo", cookies: cookie, payload: { nombre: "Ana Prueba", temas: [1, 9, 99], estados: ["Yucatán", "Atlantida"], municipio_cve: "31001", actividades: ["Apicultura", "x"], descripcion: "Meliponicultura con comunidades mayas en Yucatán.", publicar: false, mostrar_correo: true } });
  assert.equal(r.statusCode, 200); const p = r.json();
  assert.deepEqual(p.temas, [1, 9]); assert.deepEqual(p.estados, ["Yucatán"]); assert.equal(p.mostrar_correo, false);
  assert.equal(pub().personas.length, 0);
});
test("foto: se re-codifica a 480x480 webp", async () => {
  const bd = "----x", body = Buffer.concat([Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="f"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`), png, Buffer.from(`\r\n--${bd}--\r\n`)]);
  const r = await app.inject({ method: "POST", url: "/api/yo/foto", cookies: cookie, headers: { "content-type": `multipart/form-data; boundary=${bd}` }, payload: body });
  assert.equal(r.statusCode, 200);
  const m = await (await import("sharp")).default(path.join(tmp, "pub/fotos", `${id}.webp`)).metadata(); assert.deepEqual([m.format, m.width, m.height], ["webp", 480, 480]);
});
test("archivo que no es imagen se rechaza", async () => {
  const bd = "----y", body = Buffer.concat([Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="f"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`), Buffer.from("<script>alert(1)</script>"), Buffer.from(`\r\n--${bd}--\r\n`)]);
  const r = await app.inject({ method: "POST", url: "/api/yo/foto", cookies: cookie, headers: { "content-type": `multipart/form-data; boundary=${bd}` }, payload: body });
  assert.equal(r.statusCode, 400);
});
test("con consentimiento se publica; correo/whatsapp solo si se autoriza y no hay datos de mas", async () => {
  const r = await app.inject({ method: "PUT", url: "/api/yo", cookies: cookie, payload: { nombre: "Ana Prueba", estados: ["Yucatán"], temas: [9], publicar: true, mostrar_correo: false, mostrar_whatsapp: true, telefono: "55 1234 5678", enlaces: { orcid: "0000-0002-1825-0097", web: "https://ejemplo.org" } } });
  assert.equal(r.statusCode, 200);
  const j = pub(); assert.equal(j.personas.length, 1); const p = j.personas[0];
  assert.ok(p.foto.startsWith("fotos/")); assert.equal(p.c_email, undefined); assert.equal(Buffer.from(p.c_wa, "base64").toString(), "525512345678");
  assert.equal(JSON.stringify(j).includes("ana@ejemplo.org"), false); assert.equal(JSON.stringify(j).includes("5512345678"), false);
});
test("enlaces no https o ORCID mal formado se rechazan", async () => {
  for (const enlaces of [{ web: "javascript:alert(1)" }, { orcid: "123" }, { web: "http://inseguro.mx" }]) {
    const r = await app.inject({ method: "PUT", url: "/api/yo", cookies: cookie, payload: { nombre: "Ana", enlaces, publicar: true } }); assert.equal(r.statusCode, 400);
  }
});
test("CSRF: origen distinto se bloquea", async () => {
  const r = await app.inject({ method: "PUT", url: "/api/yo", cookies: cookie, headers: { origin: "https://malo.test" }, payload: { nombre: "x" } });
  assert.equal(r.statusCode, 403);
});
test("contacto: reenvia sin exponer el correo, anti-spam y honeypot", async () => {
  const antes = bandeja.length;
  const ok = await app.inject({ method: "POST", url: "/api/contacto", payload: { destinatario: id, de: "visitante@correo.mx", asunto: "Colaboracion", mensaje: "Hola, me interesa colaborar en meliponicultura." } });
  assert.equal(ok.statusCode, 200); assert.equal(bandeja.length, antes + 1);
  assert.equal(bandeja.at(-1).to, "ana@ejemplo.org"); assert.equal(bandeja.at(-1).replyTo, "visitante@correo.mx"); assert.equal(JSON.stringify(ok.json()).includes("ana@"), false);
  const bot = await app.inject({ method: "POST", url: "/api/contacto", payload: { web: "x", destinatario: id, de: "b@b.mx", asunto: "a", mensaje: "spam spam spam spam" } });
  assert.equal(bandeja.length, antes + 1);
  const noPub = await app.inject({ method: "POST", url: "/api/contacto", payload: { destinatario: id2, de: "v@c.mx", asunto: "Hola", mensaje: "mensaje de prueba largo" } });
  assert.equal(noPub.statusCode, 404);
});
test("/api/enlace responde igual exista o no el correo", async () => {
  const a = await app.inject({ method: "POST", url: "/api/enlace", payload: { correo: "luis@ejemplo.org" } });
  const b = await app.inject({ method: "POST", url: "/api/enlace", payload: { correo: "nadie@ejemplo.org" } });
  assert.deepEqual(a.json(), b.json()); assert.ok(bandeja.some((m) => m.to === "luis@ejemplo.org" && m.text.includes("/api/sesion?t=")));
});
test("los datos sensibles estan cifrados en la base", () => {
  const r = db.prepare("SELECT correo_enc, telefono_enc FROM personas WHERE id=?").get(id);
  assert.ok(!r.correo_enc.includes("ana@") && !Buffer.from(r.correo_enc, "base64").toString("latin1").includes("ana@ejemplo"));
});
test("cancelacion: borra perfil, foto y desaparece del directorio", async () => {
  const r = await app.inject({ method: "DELETE", url: "/api/yo", cookies: cookie }); assert.equal(r.statusCode, 200);
  assert.equal(pub().personas.length, 0); assert.equal(existsSync(path.join(tmp, "pub/fotos", `${id}.webp`)), false);
  assert.equal(db.prepare("SELECT count(*) c FROM personas WHERE id=?").get(id).c, 0);
  assert.equal((await app.inject({ method: "GET", url: "/api/yo", cookies: cookie })).statusCode, 401);
});

test("registro abierto: crea perfil NO publico, envia enlace y no revela si ya existia", async () => {
  const antes = bandeja.length;
  const mal = await app.inject({ method: "POST", url: "/api/registro", payload: { nombre: "Nuevo", correo: "nuevo@ejemplo.org" } });
  assert.equal(mal.statusCode, 400);                       // sin aceptar privacidad
  const r = await app.inject({ method: "POST", url: "/api/registro", payload: { nombre: "Nueva Persona", correo: "nueva@ejemplo.org", tipo_actor: "Ciudadanía", sector: "Comunitario", estado: "Oaxaca", ok: true } });
  assert.equal(r.statusCode, 200); assert.equal(bandeja.length, antes + 1);
  const fila = db.prepare("SELECT * FROM personas WHERE correo_hash = ?").get(hashCorreo("nueva@ejemplo.org"));
  assert.equal(fila.publicar, 0); assert.equal(fila.tipo_actor, "Ciudadanía"); assert.equal(fila.sector, "Comunitario");
  assert.ok(!pub().personas.some((p) => p.nombre === "Nueva Persona"));
  const r2 = await app.inject({ method: "POST", url: "/api/registro", payload: { nombre: "Otro nombre", correo: "nueva@ejemplo.org", ok: true } });
  assert.equal(r2.statusCode, 200); assert.equal(r2.json().mensaje, r.json().mensaje);   // misma respuesta
  assert.equal(db.prepare("SELECT COUNT(*) n FROM personas WHERE correo_hash = ?").get(hashCorreo("nueva@ejemplo.org")).n, 1);
  const bot = await app.inject({ method: "POST", url: "/api/registro", payload: { nombre: "Bot", correo: "bot@ejemplo.org", ok: true, web: "x" } });
  assert.equal(bot.statusCode, 200); assert.equal(db.prepare("SELECT COUNT(*) n FROM personas WHERE correo_hash = ?").get(hashCorreo("bot@ejemplo.org")).n, 0);
});
test("campos de la red: se validan contra la taxonomia y se exportan solo si el perfil es publico", async () => {
  const id = "zzz1234567"; db.prepare("INSERT INTO personas (id, correo_hash, correo_enc, nombre) VALUES (?,?,?,?)").run(id, hashCorreo("zeta@ejemplo.org"), cifrar("zeta@ejemplo.org"), "Zeta Prueba");
  const t = new URL(await enlaceNuevo(id)).searchParams.get("t"), c = (await app.inject(`/api/sesion?t=${t}`)).cookies.find((k) => k.name === "sid"), cookie = { sid: c.value };
  const x = await app.inject({ method: "PUT", url: "/api/yo", cookies: cookie, payload: { nombre: "Zeta Prueba", tipo_actor: "Empresa", sector: "Inventado", polinizadores: ["Mariposas", "Dragones"], participacion: ["Asesoría"], publicar: true } });
  assert.equal(x.statusCode, 200); const j = x.json();
  assert.equal(j.tipo_actor, "Empresa"); assert.equal(j.sector, ""); assert.deepEqual(j.polinizadores, ["Mariposas"]);
  const p = pub().personas.find((q) => q.id === id); assert.equal(p.tipo_actor, "Empresa"); assert.deepEqual(p.participacion, ["Asesoría"]);
  assert.ok(pub().tax.sectores.includes("Academia"));
});
