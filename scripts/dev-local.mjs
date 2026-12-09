// Servidor LOCAL de pruebas: sirve /site en http://localhost:8000 y reenvia /api a la API (127.0.0.1:4010).
// Solo para tu computadora. No lo expongas a la red.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const RAIZ = process.env.SITIO_DIR || join(fileURLToPath(new URL(".", import.meta.url)), "..", "site");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    const p = http.request({ host: "127.0.0.1", port: 4010, path: req.url, method: req.method, headers: { ...req.headers, host: "localhost:8000" } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    p.on("error", () => { res.writeHead(502); res.end("API no disponible"); });
    return req.pipe(p);
  }
  let ruta = normalize(decodeURIComponent(req.url.split("?")[0]));
  if (ruta.endsWith("\\") || ruta.endsWith("/")) ruta += "index.html";
  try { const f = join(RAIZ, ruta); if (!f.startsWith(RAIZ)) throw 0; res.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); res.end(await readFile(f)); }
  catch { res.writeHead(404); res.end("No encontrado"); }
}).listen(8000, "127.0.0.1", () => console.log("Sitio local: http://localhost:8000"));
