// Moderacion de eventos, imagenes y enlaces enviados por integrantes.
//   node scripts/moderar.js listar
//   node scripts/moderar.js aprobar todo | aprobar evento|galeria|enlace ID
//   node scripts/moderar.js rechazar evento|galeria|enlace ID      (tambien sirve para retirar algo ya publicado)
import { db } from "../src/db.js";
import { exportarActividades, borrarArchivosGaleria } from "../src/exportar.js";

const T = { evento: "eventos", galeria: "galeria", enlace: "enlaces" };
const [, , cmd, a, b] = process.argv;
const desc = { eventos: (r) => `${r.fecha_inicio} · ${r.tipo} · ${r.titulo} · ${r.url}`, galeria: (r) => `imagen · "${r.pie}"`, enlaces: (r) => `${r.tipo} · ${r.titulo} · ${r.url}` };

if (cmd === "listar") {
  let n = 0;
  for (const t of Object.values(T)) for (const r of db.prepare(`SELECT x.*, p.nombre FROM ${t} x JOIN personas p ON p.id = x.persona_id WHERE x.estatus='pendiente' ORDER BY x.creado`).all()) {
    console.log(`[${t.replace(/s$/, "").replace("galeri", "galeria")}] ${r.id}  de ${r.nombre}\n    ${desc[t](r)}`); n++;
  }
  console.log(n ? `\n${n} pendientes.` : "No hay contenido pendiente.");
} else if (cmd === "aprobar" && a === "todo") {
  let n = 0; for (const t of Object.values(T)) n += db.prepare(`UPDATE ${t} SET estatus='publicado' WHERE estatus='pendiente'`).run().changes;
  console.log(`${n} aprobados`, exportarActividades());
} else if ((cmd === "aprobar" || cmd === "rechazar") && T[a] && b) {
  const t = T[a], r = db.prepare(`UPDATE ${t} SET estatus=? WHERE id=?`).run(cmd === "aprobar" ? "publicado" : "rechazado", b);
  if (cmd === "rechazar" && t === "galeria") borrarArchivosGaleria(b);
  console.log(r.changes ? "Listo" : "No se encontró ese ID", exportarActividades());
} else console.log("Uso: listar | aprobar todo | aprobar|rechazar evento|galeria|enlace ID");
process.exit(0);
