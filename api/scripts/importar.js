// Importa data/private/personas_completo.json (generado por scripts/build_directory.py) a la base de la API.
// Nadie queda publicado: publicar=0 hasta que cada persona lo autorice desde su enlace personal.
// Uso: node scripts/importar.js ../data/private/personas_completo.json
import { readFileSync } from "node:fs";
import { db } from "../src/db.js";
import { cifrar, hashCorreo, idPublico } from "../src/seguridad.js";
import { PUBLIC_DIR } from "../src/config.js";
import path from "node:path";

const validos = new Set([...Object.keys(JSON.parse(readFileSync(path.join(PUBLIC_DIR, "data", "municipios.json"), "utf8"))), "Nacional"]);
const personas = JSON.parse(readFileSync(process.argv[2], "utf8"));
const ins = db.prepare(`INSERT OR IGNORE INTO personas (id, correo_hash, correo_enc, telefono_enc, nombre, institucion, estados, redes, temas, actividades, descripcion, coordina)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
let nuevos = 0;
for (const p of personas) {
  const estados = [...new Set(p.estados.map((e) => (validos.has(e) ? e : "Otro país")))];
  const r = ins.run(idPublico(), hashCorreo(p.email), cifrar(p.email), p.telefono?.length === 10 ? cifrar(p.telefono) : null, p.nombre, p.institucion || "",
    JSON.stringify(estados), JSON.stringify(p.redes), JSON.stringify(p.temas), JSON.stringify(p.actividades), p.descripcion || "", p.coordina ? 1 : 0);
  nuevos += r.changes;
}
console.log(`Importadas ${nuevos} personas nuevas de ${personas.length} (las existentes no se tocan). Ninguna esta publicada.`);
