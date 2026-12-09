"use strict";
(async () => {
  const $ = (s) => document.querySelector(s);
  const api = (m, u, b) => fetch(u, { method: m, headers: b && !(b instanceof FormData) ? { "Content-Type": "application/json" } : undefined, body: b instanceof FormData ? b : b ? JSON.stringify(b) : undefined, credentials: "same-origin" });
  const params = new URLSearchParams(location.search);
  if (params.get("error")) $("#msg-error").textContent = "El enlace no es válido o ya venció.";

  const r = await api("GET", "/api/yo").catch(() => ({ ok: false, status: 0 }));
  if ([404, 501, 0].includes(r.status)) {   // sitio estatico sin API (demostracion)
    $("#demo").hidden = false; return;
  }
  if (!r.ok) { $("#pedir").hidden = false; $("#f-enlace").onsubmit = async (e) => { e.preventDefault(); const x = await api("POST", "/api/enlace", { correo: $("#correo").value }); $("#est-enlace").textContent = x.ok ? "Si el correo está registrado, recibirás un enlace en unos minutos." : "Intenta más tarde."; }; return; }
  let yo = await r.json();
  const [tax, muni] = await Promise.all([fetch("data/taxonomia.json").then((x) => x.json()), fetch("data/municipios.json").then((x) => x.json())]);
  $("#perfil").hidden = false;

  const checks = (cont, items, marcados, name) => { $(cont).innerHTML = ""; items.forEach(([v, t]) => { const l = document.createElement("label"), i = document.createElement("input"); i.type = "checkbox"; i.value = v; i.name = name; i.checked = marcados.map(String).includes(String(v)); l.append(i, " " + t); $(cont).append(l); }); };
  const vals = (name) => [...document.querySelectorAll(`input[name=${name}]:checked`)].map((i) => i.value);
  checks("#estados", [...Object.keys(muni), "Nacional", "Otro país"].map((e) => [e, e]), yo.estados, "estados");
  for (const [id, lista] of [["tipo_actor", tax.tipos_actor], ["sector", tax.sectores]]) lista.forEach((x) => $("#" + id).append(new Option(x, x)));
  checks("#polinizadores", tax.polinizadores.map((x) => [x, x]), yo.polinizadores || [], "polinizadores");
  checks("#participacion", tax.participacion.map((x) => [x, x]), yo.participacion || [], "participacion");
  checks("#redes", Object.entries(tax.redes).map(([k, t]) => [k, `Red ${k}: ${t}`]), yo.redes, "redes");
  checks("#temas", Object.entries(tax.temas).map(([k, t]) => [k, `${k}. ${t}`]), yo.temas, "temas");
  checks("#actividades", tax.actividades.map((a) => [a, a]), yo.actividades, "actividades");

  function llenarMunicipios() {
    const sel = $("#municipio"), actual = sel.value || yo.municipio_cve; sel.length = 1;
    vals("estados").filter((e) => muni[e]).forEach((e) => { const g = document.createElement("optgroup"); g.label = e; muni[e].forEach(([cve, n]) => g.append(new Option(n, cve))); sel.append(g); });
    sel.value = actual && [...sel.options].some((o) => o.value === actual) ? actual : "";
  }
  $("#estados").addEventListener("change", llenarMunicipios); llenarMunicipios();

  const set = (id, v) => { $(id).value = v ?? ""; };
  set("#tipo_actor", yo.tipo_actor); set("#sector", yo.sector); set("#nombre", yo.nombre); set("#institucion", yo.institucion); set("#descripcion", yo.descripcion); set("#ofrezco", yo.ofrezco); set("#busco", yo.busco);
  for (const k of ["orcid", "web", "linkedin", "instagram"]) set("#" + k, yo.enlaces[k]);
  for (const k of ["coordina", "publicar", "mostrar_correo", "mostrar_whatsapp"]) $("#" + k).checked = yo[k];
  if (yo.tiene_telefono) $("#telefono").placeholder = "Ya registrado (déjalo vacío para conservarlo)";
  const cont = () => ($("#c-desc").textContent = `${$("#descripcion").value.length}/700`); $("#descripcion").oninput = cont; cont();
  const mostrarFoto = () => { if (yo.foto) $("#foto-prev").src = `fotos/${yo.id}.webp?v=${Date.now()}`; };
  mostrarFoto();

  $("#foto").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 3 * 1024 * 1024) { $("#foto-est").textContent = "Pesa más de 3 MB."; return; }
    $("#foto-prev").src = URL.createObjectURL(f); $("#foto-est").textContent = "Subiendo…";
    const fd = new FormData(); fd.append("f", f); const x = await api("POST", "/api/yo/foto", fd);
    if (x.ok) { yo.foto = true; $("#foto-est").textContent = "✅ Foto guardada"; mostrarFoto(); } else $("#foto-est").textContent = (await x.json()).error || "No se pudo subir";
  };
  $("#foto-borrar").onclick = async () => { await api("DELETE", "/api/yo/foto"); yo.foto = false; $("#foto-prev").removeAttribute("src"); $("#foto-est").textContent = "Foto eliminada"; };

  $("#perfil").onsubmit = async (e) => {
    e.preventDefault();
    const body = { nombre: $("#nombre").value, institucion: $("#institucion").value, descripcion: $("#descripcion").value, ofrezco: $("#ofrezco").value, busco: $("#busco").value,
      tipo_actor: $("#tipo_actor").value, sector: $("#sector").value, polinizadores: vals("polinizadores"), participacion: vals("participacion"), estados: vals("estados"), municipio_cve: $("#municipio").value, redes: vals("redes"), temas: vals("temas"), actividades: vals("actividades"), coordina: $("#coordina").checked,
      enlaces: Object.fromEntries(["orcid", "web", "linkedin", "instagram"].map((k) => [k, $("#" + k).value.trim()])),
      publicar: $("#publicar").checked, mostrar_correo: $("#mostrar_correo").checked, mostrar_whatsapp: $("#mostrar_whatsapp").checked };
    if ($("#telefono").value.trim() || !yo.tiene_telefono) body.telefono = $("#telefono").value;
    const x = await api("PUT", "/api/yo", body), est = $("#guardar-est");
    if (x.ok) { yo = await x.json(); est.className = "ok"; est.textContent = yo.publicar ? "✅ Guardado. Tu perfil ya aparece en el directorio." : "✅ Guardado. Tu perfil NO es público todavía."; }
    else { est.className = "err"; est.textContent = (await x.json()).error || "No se pudo guardar"; }
  };
  $("#salir").onclick = async () => { await api("POST", "/api/salir"); location.href = "index.html"; };
  $("#borrar").onclick = async () => {
    if (!confirm("Se eliminarán tu perfil, tu foto y tus datos del directorio. Esta acción no se puede deshacer. ¿Continuar?")) return;
    const x = await api("DELETE", "/api/yo"); if (x.ok) { alert("Tu perfil fue eliminado."); location.href = "index.html"; }
  };
})();
