import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DB_PATH } from "./config.js";

mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS personas (
  id TEXT PRIMARY KEY,
  correo_hash TEXT UNIQUE NOT NULL,
  correo_enc TEXT NOT NULL,
  telefono_enc TEXT,
  nombre TEXT NOT NULL,
  institucion TEXT DEFAULT '',
  estados TEXT DEFAULT '[]',
  municipio_cve TEXT DEFAULT '',
  redes TEXT DEFAULT '[]',
  temas TEXT DEFAULT '[]',
  actividades TEXT DEFAULT '[]',
  descripcion TEXT DEFAULT '',
  ofrezco TEXT DEFAULT '',
  busco TEXT DEFAULT '',
  enlaces TEXT DEFAULT '{}',
  coordina INTEGER DEFAULT 0,
  foto INTEGER DEFAULT 0,
  publicar INTEGER DEFAULT 0,
  mostrar_correo INTEGER DEFAULT 0,
  mostrar_whatsapp INTEGER DEFAULT 0,
  consentimiento_fecha TEXT,
  actualizado TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS tokens (
  hash TEXT PRIMARY KEY, persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  expira TEXT NOT NULL, creado TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sesiones (
  hash TEXT PRIMARY KEY, persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, expira TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS eventos (
  id TEXT PRIMARY KEY, persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL, tipo TEXT, fecha_inicio TEXT NOT NULL, fecha_fin TEXT, modalidad TEXT,
  estado_geo TEXT DEFAULT '', lugar TEXT DEFAULT '', descripcion TEXT DEFAULT '', url TEXT DEFAULT '',
  estatus TEXT NOT NULL DEFAULT 'pendiente', creado TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS galeria (
  id TEXT PRIMARY KEY, persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  pie TEXT DEFAULT '', estatus TEXT NOT NULL DEFAULT 'pendiente', creado TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS enlaces (
  id TEXT PRIMARY KEY, persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, titulo TEXT NOT NULL, url TEXT NOT NULL,
  estatus TEXT NOT NULL DEFAULT 'pendiente', creado TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS contactos_log (   -- solo conteo para limitar abuso; sin contenido de mensajes
  destinatario TEXT NOT NULL, fecha TEXT DEFAULT (datetime('now'))
);
`);

// Migracion: campos de la Red (tipo de actor, sector, polinizadores, participacion)
for (const [col, def] of [["tipo_actor", "''"], ["sector", "''"], ["polinizadores", "'[]'"], ["participacion", "'[]'"]]) {
  try { db.exec(`ALTER TABLE personas ADD COLUMN ${col} TEXT DEFAULT ${def}`); } catch { /* ya existe */ }
}
for (const col of ["costo", "publico"]) { try { db.exec(`ALTER TABLE eventos ADD COLUMN ${col} TEXT DEFAULT ''`); } catch { /* ya existe */ } }
