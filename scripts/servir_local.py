"""Servidor LOCAL de pruebas del sitio estatico, SIN cache (los cambios se ven al recargar).
Uso:  python scripts/servir_local.py            -> solo tu equipo (http://localhost:8000)
      python scripts/servir_local.py --red      -> tambien otros dispositivos de tu red (ej. tu telefono)
      python scripts/servir_local.py 8001       -> usar otro puerto (si el 8000 esta ocupado)
Con datos reales no uses --red."""
import http.server, os, socket, sys
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=RAIZ, **k)
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0"); super().end_headers()
red = "--red" in sys.argv
PUERTO = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8000)
host = "0.0.0.0" if red else "127.0.0.1"
if red:
    try: s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("8.8.8.8", 80)); print("Desde tu telefono: http://%s:%d" % (s.getsockname()[0], PUERTO))
    except Exception: pass
print("Sitio local sin cache: http://localhost:%d  (Ctrl+C para detener)" % PUERTO)
http.server.ThreadingHTTPServer((host, PUERTO), H).serve_forever()
