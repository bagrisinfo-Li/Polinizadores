// Copia consistente de la base (VACUUM INTO) con rotacion. Programa con cron, por ejemplo:
//   0 3 * * *  docker exec polinizadores-api node scripts/respaldo.js /datos/respaldos 14
// IMPORTANTE: el respaldo contiene correos CIFRADOS; guarda DATA_KEY por separado (gestor de contraseñas).
// Sin DATA_KEY los correos no se pueden recuperar.
import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { db } from "../src/db.js";

const dir = process.argv[2] || "./respaldos", conservar = +(process.argv[3] || 14);
mkdirSync(dir, { recursive: true });
const archivo = path.join(dir, `perfiles-${new Date().toISOString().slice(0, 10)}.db`);
try { unlinkSync(archivo); } catch {}
db.exec(`VACUUM INTO '${archivo.replace(/'/g, "''")}'`);
const viejos = readdirSync(dir).filter((f) => /^perfiles-.*\.db$/.test(f)).sort().slice(0, -conservar);
viejos.forEach((f) => unlinkSync(path.join(dir, f)));
console.log("Respaldo:", archivo, "| eliminados:", viejos.length);
