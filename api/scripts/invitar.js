// Genera enlaces personales de invitacion.
//   node scripts/invitar.js                 -> escribe ../data/private/invitaciones.csv (para combinar correspondencia)
//   node scripts/invitar.js --enviar        -> envia el correo por SMTP (requiere variables SMTP_*)
//   node scripts/invitar.js --enviar --limite 20 --solo-pendientes
import { writeFileSync } from "node:fs";
import { db } from "../src/db.js";
import { descifrar } from "../src/seguridad.js";
import { enlaceNuevo, enviarEnlace } from "../src/server.js";

const args = process.argv.slice(2), enviar = args.includes("--enviar");
const limite = +(args[args.indexOf("--limite") + 1] || 1e9);
const filas = db.prepare(`SELECT id, nombre, correo_enc FROM personas WHERE publicar = 0 ${args.includes("--solo-pendientes") ? "AND consentimiento_fecha IS NULL" : ""} LIMIT ?`).all(limite);
const csv = ["nombre,correo,enlace"];
for (const p of filas) {
  const correo = descifrar(p.correo_enc);
  if (enviar) { await enviarEnlace(p, correo); await new Promise((r) => setTimeout(r, 1500)); }   // 1 correo cada 1.5 s
  else csv.push(`"${p.nombre.replace(/"/g, "'")}",${correo},${await enlaceNuevo(p.id)}`);
}
if (!enviar) { writeFileSync("../data/private/invitaciones.csv", csv.join("\n")); console.log(`${filas.length} enlaces en data/private/invitaciones.csv (NO subir a git)`); }
else console.log(`${filas.length} correos enviados`);
process.exit(0);
