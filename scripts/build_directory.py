#!/usr/bin/env python3
"""Construye el directorio a partir del xlsx de la ENCUSP.

Uso:
    python scripts/build_directory.py RUTA/directorio.xlsx          # datos reales (privados)
    python scripts/build_directory.py --demo                        # datos ficticios para probar el sitio

Salidas:
    data/private/personas_completo.json   -> NUNCA se sube a GitHub (esta en .gitignore)
    data/private/consentimientos.csv      -> plantilla para registrar consentimientos
    site/data/directorio.json             -> unico archivo publico; solo incluye a quien
                                              tenga consentimiento de publicacion = si
"""
import argparse, csv, hashlib, json, os, random, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRIV = ROOT / "data" / "private"
PUB = ROOT / "site" / "data" / "directorio.json"

TEMAS = {
    1: "Abejas melíferas y apicultura", 2: "Agricultura y polinizadores",
    3: "Comunicación, educación y concientización", 4: "Conocimientos tradicionales",
    5: "Conocimiento, investigación e innovación", 6: "Jardines y huertos para polinizadores",
    7: "Monitoreo de polinizadores", 8: "Normatividad y regulación",
    9: "Polinizadores nativos", 10: "Plaguicidas",
}
REDES = {1: "Conservación de hábitat y polinizadores nativos",
         2: "Agricultura y polinizadores",
         3: "Conocimiento, monitoreo participativo y difusión"}

ESTADOS = ["Aguascalientes","Baja California","Baja California Sur","Campeche","Chiapas","Chihuahua",
 "Ciudad de México","Coahuila","Colima","Durango","Guanajuato","Guerrero","Hidalgo","Jalisco",
 "Estado de México","Michoacán","Morelos","Nayarit","Nuevo León","Oaxaca","Puebla","Querétaro",
 "Quintana Roo","San Luis Potosí","Sinaloa","Sonora","Tabasco","Tamaulipas","Tlaxcala","Veracruz",
 "Yucatán","Zacatecas"]
ALIAS = {"cdmx":"Ciudad de México","cd. mx.":"Ciudad de México","df":"Ciudad de México",
 "edo de mexico":"Estado de México","edo. mex":"Estado de México","edomex":"Estado de México",
 "merida":"Yucatán","orizaba":"Veracruz","ver.":"Veracruz",
 "michoacan de ocampo":"Michoacán","coahuila de zaragoza":"Coahuila",
 "veracruz de ignacio de la llave":"Veracruz","bolivia":"Bolivia"}

def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip(" .")

NORM_ESTADOS = {norm(e): e for e in ESTADOS}

def parse_estados(raw):
    if not raw: return []
    t = norm(raw)
    if t in ("todo mexico", "nacional"): return ["Nacional"]
    if t == "mexico": return ["Estado de México"]
    found = []
    for k, v in sorted({**NORM_ESTADOS, **ALIAS}.items(), key=lambda kv: -len(kv[0])):
        if re.search(r"(?<![a-z])" + re.escape(k) + r"(?![a-z])", t) and v not in found:
            found.append(v)
    return found

def clean(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()

def split_multi(s):
    return [clean(x) for x in str(s or "").split(";") if clean(x)]

def tema_id(label):
    m = re.match(r"\s*(\d+)", label)
    return int(m.group(1)) if m and int(m.group(1)) in TEMAS else None

def red_num(sheet):
    m = re.search(r"RED (\d)", sheet.upper()); return int(m.group(1)) if m else None

def load_real(xlsx):
    import openpyxl
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    people = {}
    def get(email, name):
        key = email.lower().strip()
        p = people.setdefault(key, dict(email=key, nombre=clean(name), institucion="", estados=[],
            redes=set(), temas=set(), actividades=set(), descripcion="", sinergias=[], coordina=False, telefono=""))
        if len(clean(name)) > len(p["nombre"]): p["nombre"] = clean(name)
        return p
    for ws in wb:
        n = red_num(ws.title); forms = "forms" in ws.title.lower()
        for r in ws.iter_rows(values_only=True):
            if not isinstance(r[0], int): continue
            if forms:
                nombre, inst, email, tel, accion, otras = (r + (None,)*8)[2:8]
                if not email or "@" not in str(email): continue
                p = get(str(email), nombre)
                p["institucion"] = p["institucion"] or clean(inst)
                p["redes"].add(n)
                if tel: p["telefono"] = re.sub(r"\D", "", str(tel))[-10:]
                if clean(accion) and clean(accion) not in p["descripcion"]:
                    p["descripcion"] = (p["descripcion"] + " " + clean(accion)).strip()
                if clean(otras): p["sinergias"].append(clean(otras))
            else:
                email = r[5]
                if not email or "@" not in str(email): continue
                p = get(str(email), r[3])
                p["institucion"] = p["institucion"] or clean(r[4])
                for e in parse_estados(r[6]):
                    if e not in p["estados"]: p["estados"].append(e)
                p["redes"].add(n)
                for t in split_multi(r[8]):
                    tid = tema_id(t)
                    if tid: p["temas"].add(tid)
                for a in split_multi(r[10]):
                    if norm(a) not in ("ninguno anterior","ninguna","no"): p["actividades"].add(a)
                d = clean(r[11])
                if d and d not in p["descripcion"]: p["descripcion"] = (p["descripcion"] + " " + d).strip()
                if clean(r[12]).lower().startswith("s"): p["coordina"] = True
                if len(r) > 14 and r[14]: p["telefono"] = re.sub(r"\D", "", str(r[14]))[-10:]
    out = []
    for p in people.values():
        p["redes"] = sorted(x for x in p["redes"] if x)
        p["temas"] = sorted(p["temas"]); p["actividades"] = sorted(p["actividades"])
        out.append(p)
    return sorted(out, key=lambda p: norm(p["nombre"]))

def load_demo():
    random.seed(7)
    nombres = ["Ana","Luis","Marisol","Carlos","Itzel","Jorge","Paola","Raúl","Daniela","Emilio","Xóchitl","Mateo",
               "Regina","Hugo","Citlali","Andrés","Valeria","Iván","Camila","Tadeo"]
    apell = ["Ejemplo","Demo","Ficticio","Prueba","Muestra"]
    insts = ["Universidad Ficticia A","Instituto Demo de Ecología","Centro de Pruebas Agroecológicas",
             "Colectivo Abejas Demo","Reserva Ejemplo","Escuela Preparatoria Demo"]
    acts = ["Jardines para polinizadores","Difusión y comunicación","Educación ambiental",
            "Conservación o restauración de hábitat","Investigación científica","Apicultura",
            "Monitoreo de polinizadores","Ciencia ciudadana","Meliponicultura",
            "Uso y manejo de semillas nativas","Uso responsable o reducción de plaguicidas","Regulación o normatividad"]
    out = []
    try: mun = json.loads((ROOT / "site" / "data" / "municipios.json").read_text(encoding="utf-8"))
    except FileNotFoundError: mun = {}
    for i in range(60):
        tx = json.loads((ROOT / "site" / "data" / "taxonomia.json").read_text(encoding="utf-8"))
        out.append(dict(email=f"demo{i}@example.org", nombre=f"{random.choice(nombres)} {random.choice(apell)} {i+1} (DEMO)",
            institucion=random.choice(insts), estados=random.sample(ESTADOS, random.choice([1,1,2])),
            redes=sorted(random.sample([1,2,3], random.choice([1,2,3]))),
            temas=sorted(random.sample(list(TEMAS), random.randint(1,4))),
            actividades=sorted(random.sample(acts, random.randint(2,5))),
            descripcion="Perfil ficticio generado para probar el sitio. No corresponde a ninguna persona real.",
            sinergias=[], coordina=random.random() < .25, telefono="5500000000",
            tipo_actor=random.choice(tx["tipos_actor"]), sector=random.choice(tx["sectores"]),
            polinizadores=random.sample(tx["polinizadores"], random.randint(1,3)), participacion=random.sample(tx["participacion"], random.randint(1,3)),
            ofrezco=random.choice(["Capacitación y talleres","Identificación de especies","Asesoría técnica","Sitios para monitoreo",""]),
            busco=random.choice(["Aliados para un proyecto de monitoreo","Capacitación sobre abejas nativas","Financiamiento","Colaboración con comunidades",""])))
        e0 = out[-1]["estados"][0]
        if mun.get(e0) and random.random() < .6: out[-1]["municipio"] = random.choice(mun[e0])[0]
    return out

TAX = json.loads((ROOT / "site" / "data" / "taxonomia.json").read_text(encoding="utf-8"))

def pid(email, salt):
    return hashlib.sha256((salt + email).encode()).hexdigest()[:10]

def indice(p):
    """Indice de colaboracion 0-5, transparente y calculado SOLO con datos del perfil (ver docs/PUNTAJES.md)."""
    s = 0.0
    s += min(len(p["redes"]), 3) / 3 * 1.0            # participa en varias redes
    s += min(len(p["actividades"]), 6) / 6 * 1.5      # diversidad de actividades
    s += min(len(p["temas"]), 4) / 4 * 1.0            # diversidad tematica
    s += 1.0 if p["coordina"] else 0                  # disposicion a coordinar
    s += 0.5 if len(p["descripcion"]) > 60 else 0     # perfil descrito
    return round(min(s, 5), 1)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("xlsx", nargs="?"); ap.add_argument("--demo", action="store_true")
    a = ap.parse_args()
    if not a.demo and not a.xlsx: ap.error("indica el xlsx o usa --demo")
    people = load_demo() if a.demo else load_real(a.xlsx)
    PRIV.mkdir(parents=True, exist_ok=True)
    salt = os.environ.get("DIRECTORIO_SALT", "cambia-esta-sal-en-tu-entorno")
    if not a.demo:
        (PRIV / "personas_completo.json").write_text(json.dumps(people, ensure_ascii=False, indent=1), encoding="utf-8")
        cons = PRIV / "consentimientos.csv"
        if not cons.exists():
            with cons.open("w", newline="", encoding="utf-8") as f:
                w = csv.writer(f); w.writerow(["email","publicar_perfil","mostrar_correo","mostrar_whatsapp","fecha_consentimiento","evidencia"])
                for p in people: w.writerow([p["email"], "no", "no", "no", "", ""])
    consent = {}
    cons = PRIV / "consentimientos.csv"
    if a.demo:
        consent = {p["email"]: dict(publicar_perfil=True, mostrar_correo=False, mostrar_whatsapp=False) for p in people}
    elif cons.exists():
        for row in csv.DictReader(cons.open(encoding="utf-8")):
            consent[row["email"].lower().strip()] = {k: row[k].strip().lower() in ("si","sí","yes","1","true")
                for k in ("publicar_perfil","mostrar_correo","mostrar_whatsapp")}
    pub = []
    for p in people:
        c = consent.get(p["email"], {})
        if not c.get("publicar_perfil"): continue
        rec = dict(id=pid(p["email"], salt), nombre=p["nombre"], institucion=p["institucion"], estados=p["estados"],
                   redes=p["redes"], temas=p["temas"], actividades=p["actividades"], descripcion=p["descripcion"],
                   coordina=p["coordina"], indice=indice(p))
        if p.get("municipio"): rec["municipio"] = p["municipio"]
        if a.demo and int(hashlib.sha256(p["email"].encode()).hexdigest(), 16) % 10 < 7:   # ~70% con foto ilustrada ficticia
            rec["foto"] = f"demo/fotos/a{int(hashlib.sha256(p['email'].encode()).hexdigest(), 16) % 12 + 1}.webp"
        for k in ("tipo_actor", "sector", "polinizadores", "participacion", "ofrezco", "busco"):
            if p.get(k): rec[k] = p[k]
        # Contacto directo solo con opt-in explicito, ofuscado (anti-rastreo basico, NO es cifrado)
        if c.get("mostrar_correo"): rec["c_email"] = __import__("base64").b64encode(p["email"].encode()).decode()
        if c.get("mostrar_whatsapp") and len(p["telefono"]) == 10:
            rec["c_wa"] = __import__("base64").b64encode(("52" + p["telefono"]).encode()).decode()
        pub.append(rec)
    PUB.parent.mkdir(parents=True, exist_ok=True)
    PUB.write_text(json.dumps(dict(demo=a.demo, temas=TEMAS, redes=REDES, tax={k: TAX[k] for k in ('tipos_actor','sectores','polinizadores','participacion')}, personas=pub), ensure_ascii=False), encoding="utf-8")
    print(f"Personas procesadas: {len(people)} | publicadas (con consentimiento): {len(pub)} -> {PUB}")
    if not a.demo: print("Datos completos (privados):", PRIV / "personas_completo.json")

if __name__ == "__main__":
    main()
