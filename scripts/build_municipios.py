#!/usr/bin/env python3
"""Genera site/data/municipios.json (catalogo de municipios con un punto representativo)
a partir del Catalogo de localidades del INEGI (xlsx). Solo se conserva un punto por
municipio: la localidad mas poblada (normalmente la cabecera). No se guardan localidades.

Uso: python scripts/build_municipios.py RUTA/Localidades_INEGI.xlsx
"""
import json, sys
from pathlib import Path
import openpyxl

import sys as _s, unicodedata
_s.path.insert(0, str(Path(__file__).resolve().parent))
from build_directory import ESTADOS, norm
_N = {norm(e): e for e in ESTADOS}
_N.update({"mexico": "Estado de México", "coahuila de zaragoza": "Coahuila", "michoacan de ocampo": "Michoacán",
           "veracruz de ignacio de la llave": "Veracruz"})
def estado(n):
    return _N[norm(n)]

def num(x):
    try: return int(str(x).replace(",", ""))
    except ValueError: return 0

ws = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True).active
rows = ws.iter_rows(values_only=True); h = next(rows); ix = {k: i for i, k in enumerate(h)}
best = {}
for r in rows:
    if not r[ix["CVEGEO"]]: continue
    lat, lon = r[ix["LAT_DECIMAL"]], r[ix["LON_DECIMAL"]]
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)): continue
    key = (r[ix["CVE_ENT"]], r[ix["CVE_MUN"]])
    pop = num(r[ix["POB_TOTAL"]])
    if key not in best or pop > best[key][0]:
        best[key] = (pop, estado(r[ix["NOM_ENT"]]), str(r[ix["NOM_MUN"]]).strip().title(), round(lat, 4), round(lon, 4))
out = {}
for (ent, mun), (_, est, nom, lat, lon) in sorted(best.items()):
    out.setdefault(est, []).append([ent + mun, nom, lat, lon])
dest = Path(__file__).resolve().parent.parent / "site" / "data" / "municipios.json"
dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(out), "estados,", sum(len(v) for v in out.values()), "municipios ->", dest, dest.stat().st_size // 1024, "KB")
