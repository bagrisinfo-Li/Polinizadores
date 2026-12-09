# 🐝 Directorio de Investigadores de Polinizadores de México

Sitio abierto para que cualquier persona interesada pueda **encontrar a investigadores y actores clave en polinizadores** por tema, red, estado o actividad, **conectar** con ellos y **visualizar las redes de colaboración**. Nace del *Directorio de las Redes por los Polinizadores* de la ENCUSP.

> **Demo con datos ficticios:** `python scripts/build_directory.py --demo` y abre `site/index.html` con un servidor local (ver más abajo).

## Qué incluye

| Función | Estado |
|---|---|
| Búsqueda por texto, tema (10 temas ENCUSP), red (1–3), estado, actividad, disposición a coordinar | ✅ |
| Mapa por estado (nunca domicilios) | ✅ |
| Grafo de interacciones (afinidad, misma institución, mismo estado) | ✅ |
| Índice de colaboración de 0 a 5 estrellas, con fórmula pública | ✅ ([docs/PUNTAJES.md](docs/PUNTAJES.md)) |
| Contacto por formulario con reenvío (sin exponer correos) | ✅ requiere configurar endpoint |
| Correo / WhatsApp directo, solo con opt-in de la persona | ✅ |
| Calificaciones entre pares tras una colaboración verificada | 🧩 esquema listo ([supabase/schema.sql](supabase/schema.sql)) |
| Panorama estadístico | ✅ |

Ideas adicionales en [docs/HOJA_DE_RUTA.md](docs/HOJA_DE_RUTA.md).

## ⚠️ Privacidad primero

Este repositorio es **público**, por lo que **no contiene correos, teléfonos ni datos personales**.

- El archivo original (xlsx) y los datos completos viven **solo** en `data/private/` (ignorado por git).
- Solo se publica a las personas con **consentimiento expreso** registrado en `data/private/consentimientos.csv`.
- Correo y WhatsApp solo se muestran si la persona marca esa opción.
- Detalles y aviso de privacidad: [docs/PRIVACIDAD.md](docs/PRIVACIDAD.md).

## Uso rápido

```bash
pip install openpyxl
# 1) Datos reales (se procesan en tu equipo, nada se sube)
python scripts/build_directory.py RUTA/Directorio_Redes.xlsx
#    -> crea data/private/consentimientos.csv; cambia a "si" quien haya autorizado
python scripts/build_directory.py RUTA/Directorio_Redes.xlsx   # vuelve a ejecutar para publicar solo a quienes autorizaron
# 2) Probar localmente
cd site && python -m http.server 8000     # http://localhost:8000
```

Despliegue: activa **Settings → Pages → Source: GitHub Actions**; el flujo `.github/workflows/pages.yml` publica la carpeta `site/`.

## Estructura

```
site/        sitio estático (HTML/JS, sin build; Leaflet y D3 incluidos en vendor/)
scripts/     ETL: xlsx -> JSON normalizado, con filtro de consentimiento
supabase/    esquema opcional (calificaciones, solicitudes de contacto) con RLS
docs/        privacidad, puntajes, hoja de ruta
data/private/  (ignorado) datos completos y consentimientos
```

## Licencia
Código: MIT. Los datos de personas **no** forman parte del repositorio y pertenecen a quienes los proporcionaron.
