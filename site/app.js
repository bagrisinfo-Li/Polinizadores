"use strict";
(async function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CFG = window.CONFIG || {};
  const resp = await fetch("data/directorio.json");
  const DB = await resp.json();
  const P = DB.personas;
  if (DB.demo) $("#aviso-demo").hidden = false;
  const MUNI = {}; // cve -> {n, e, lat, lon}
  fetch("data/municipios.json").then((r) => r.json()).then((m) => { Object.entries(m).forEach(([e, l]) => l.forEach(([c, n, la, lo]) => (MUNI[c] = { n, e, lat: la, lon: lo }))); render(); }).catch(() => {});
  const muniNombre = (p) => (p.municipio && MUNI[p.municipio] ? MUNI[p.municipio].n : "");

  // Coordenadas aproximadas (centroide) por estado: SOLO nivel estatal, por privacidad.
  const GEO = {"Aguascalientes":[21.88,-102.29],"Baja California":[30.0,-115.0],"Baja California Sur":[25.0,-111.7],"Campeche":[18.9,-90.4],"Chiapas":[16.5,-92.5],"Chihuahua":[28.8,-106.4],"Ciudad de México":[19.43,-99.13],"Coahuila":[27.3,-102.0],"Colima":[19.1,-103.9],"Durango":[24.9,-104.9],"Guanajuato":[21.0,-101.0],"Guerrero":[17.6,-99.9],"Hidalgo":[20.5,-98.9],"Jalisco":[20.6,-103.6],"Estado de México":[19.4,-99.7],"Michoacán":[19.4,-101.9],"Morelos":[18.7,-99.1],"Nayarit":[21.8,-104.9],"Nuevo León":[25.6,-99.9],"Oaxaca":[17.0,-96.7],"Puebla":[19.0,-97.9],"Querétaro":[20.8,-99.9],"Quintana Roo":[19.6,-88.0],"San Luis Potosí":[22.6,-100.4],"Sinaloa":[25.0,-107.5],"Sonora":[29.6,-110.9],"Tabasco":[17.9,-92.6],"Tamaulipas":[24.3,-98.6],"Tlaxcala":[19.4,-98.2],"Veracruz":[19.4,-96.4],"Yucatán":[20.8,-89.0],"Zacatecas":[23.3,-102.7]};

  // ---------- filtros ----------
  const fill = (sel, items, fmt = (x) => x) => items.forEach((x) => sel.append(new Option(fmt(x), x)));
  fill($("#f-tema"), Object.keys(DB.temas), (k) => `${k}. ${DB.temas[k]}`);
  fill($("#f-red"), Object.keys(DB.redes), (k) => `Red ${k}: ${DB.redes[k]}`);
  fill($("#f-estado"), [...new Set(P.flatMap((p) => p.estados))].sort());
  fill($("#f-act"), [...new Set(P.flatMap((p) => p.actividades))].sort());
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  let TAB = "buscar";   // tema y "coordinar" solo filtran en Buscar; en Mapa y Red se ignoran
  const F = () => { const b = TAB === "buscar"; return { q: norm($("#q").value.trim()), tema: b ? $("#f-tema").value : "", red: $("#f-red").value, estado: $("#f-estado").value, act: $("#f-act").value, coord: b && $("#f-coord").checked, idx: +$("#f-idx").value }; };
  const match = (p, f) =>
    (!f.q || norm([p.nombre, p.institucion, p.descripcion, p.actividades.join(" "), p.temas.map((t) => DB.temas[t]).join(" ")].join(" ")).includes(f.q)) &&
    (!f.tema || p.temas.includes(+f.tema)) && (!f.red || p.redes.includes(+f.red)) &&
    (!f.estado || p.estados.includes(f.estado)) && (!f.act || p.actividades.includes(f.act)) &&
    (!f.coord || p.coordina) && p.indice >= f.idx;
  const filtered = () => { const f = F(); return P.filter((p) => match(p, f)); };

  // ---------- estrellas ----------
  const stars = (v) => { const n = Math.round(v); return "★".repeat(n) + "☆".repeat(5 - n); };
  const ratings = {}; // resumen de calificaciones entre pares (opcional)
  async function loadRatings() {
    if (!CFG.supabaseUrl) return;
    try {
      const r = await fetch(`${CFG.supabaseUrl}/rest/v1/resumen_calificaciones?select=*`, { headers: { apikey: CFG.supabaseAnonKey } });
      (await r.json()).forEach((x) => (ratings[x.persona_id] = x));
    } catch (e) { console.warn("Sin calificaciones entre pares", e); }
  }
  await loadRatings();

  // ---------- lista ----------
  function card(p) {
    const r = ratings[p.id];
    const peer = r ? ` · pares: ${(+r.promedio).toFixed(1)}★ (${r.n})` : "";
    const chips = p.redes.map((x) => `<span class="chip red">Red ${x}</span>`).join("") +
      p.temas.map((t) => `<span class="chip">${esc(DB.temas[t])}</span>`).join("");
    const ln = p.enlaces || {}, links = [ln.orcid && ["ORCID", "https://orcid.org/" + ln.orcid], ln.web && ["Sitio", ln.web], ln.linkedin && ["LinkedIn", ln.linkedin], ln.instagram && ["Instagram", ln.instagram]].filter(Boolean)
      .filter(([, u]) => /^https:\/\//.test(u)).map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${t}</a>`).join(" · ");
    const mun = muniNombre(p);
    return `<article class="card">${p.foto ? `<img class="foto" loading="lazy" alt="Foto de ${esc(p.nombre)}" src="${esc(p.foto)}">` : ""}<h3>${esc(p.nombre)}</h3><div class="inst">${esc(p.institucion)}${p.estados.length ? " · " + esc((mun ? mun + ", " : "") + p.estados.join(", ")) : ""}</div>
      <div class="stars" title="Índice de colaboración (ver docs/PUNTAJES.md)">${stars(p.indice)} <small>${p.indice}/5${peer}${p.coordina ? " · puede coordinar" : ""}</small></div>
      <div class="chips">${chips}</div>
      <div class="chips">${p.actividades.slice(0, 5).map((a) => `<span class="chip">${esc(a)}</span>`).join("")}</div>
      <p>${esc(p.descripcion.slice(0, 220))}${p.descripcion.length > 220 ? "…" : ""}</p>
      ${p.ofrezco ? `<p class="of"><b>Ofrece:</b> ${esc(p.ofrezco)}</p>` : ""}${p.busco ? `<p class="of"><b>Busca:</b> ${esc(p.busco)}</p>` : ""}${links ? `<p class="of">${links}</p>` : ""}
      <div class="acciones"><button data-contactar="${esc(p.id)}">Contactar</button>
      ${p.c_email ? `<button class="sec" data-mail="${esc(p.id)}">Correo</button>` : ""}
      ${p.c_wa ? `<button class="sec" data-wa="${esc(p.id)}">WhatsApp</button>` : ""}
      ${CFG.supabaseUrl ? `<button class="sec" data-rate="${esc(p.id)}">Calificar colaboración</button>` : ""}</div></article>`;
  }
  function render() {
    const L = filtered();
    $("#conteo").textContent = `${L.length} de ${P.length} personas`;
    $("#lista").innerHTML = L.length ? L.sort((a, b) => b.indice - a.indice).map(card).join("")
      : `<div class="vacio">${P.length ? "Sin resultados con esos filtros." : "Aún no hay perfiles publicados. Los perfiles aparecen cuando cada persona da su consentimiento (ver pestaña Privacidad)."}</div>`;
    if (mapa) drawMap(L);
    if (netBuilt) drawNet();
  }
  ["#q", "#f-tema", "#f-red", "#f-estado", "#f-act", "#f-coord", "#f-idx"].forEach((s) => $(s).addEventListener("input", render));
  $("#limpiar").onclick = () => { $("#q").value = ""; ["#f-tema", "#f-red", "#f-estado", "#f-act"].forEach((s) => ($(s).value = "")); $("#f-coord").checked = false; $("#f-idx").value = 0; render(); };

  // ---------- contacto ----------
  const byId = (id) => P.find((p) => p.id === id);
  const dec = (b) => atob(b);
  const dlg = $("#dlg"), dlgBody = $("#dlg-body");
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.dataset.mail) { const p = byId(t.dataset.mail); window.location.href = "mailto:" + dec(p.c_email) + "?subject=" + encodeURIComponent("Contacto desde el Directorio de Polinizadores"); }
    if (t.dataset.wa) { const p = byId(t.dataset.wa); window.open("https://wa.me/" + dec(p.c_wa) + "?text=" + encodeURIComponent("Hola, te escribo desde el Directorio de Polinizadores de México."), "_blank", "noopener,noreferrer"); }
    if (t.dataset.contactar) openContact(byId(t.dataset.contactar));
    if (t.dataset.rate) openRate(byId(t.dataset.rate));
  });
  function openContact(p) {
    if (DB.demo || !CFG.contactEndpoint) { dlgBody.innerHTML = `<h3>Contactar a ${esc(p.nombre)}</h3><p>${DB.demo ? "Esto es una demostración con perfiles ficticios; no se envían mensajes." : "El formulario de contacto aún no está configurado en este sitio (ver <code>docs/DESPLIEGUE.md</code>)."}</p><button value="x">Cerrar</button>`; dlg.showModal(); return; }
    dlgBody.innerHTML = `<h3>Contactar a ${esc(p.nombre)}</h3><p class="nota">Tu mensaje se reenvía sin mostrar el correo de la persona. Incluye tu correo para que pueda responderte.</p>
      <input name="de" type="email" placeholder="Tu correo" required style="width:100%;margin:.3rem 0"><input name="asunto" placeholder="Asunto" required style="width:100%;margin:.3rem 0">
      <textarea name="msg" placeholder="Cuéntale en qué podrían colaborar" required></textarea>
      <label><input type="checkbox" name="ok" required> Acepto que mis datos se usen solo para este mensaje.</label>
      <input name="web" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
      <div class="acciones" style="margin-top:.5rem"><button type="button" id="enviar">Enviar</button><button value="x" class="sec">Cancelar</button></div><p id="est"></p>`;
    dlg.showModal();
    $("#enviar").onclick = async () => {
      const f = new FormData(dlgBody);
      if (f.get("web")) return; // honeypot anti-bots
      if (!dlgBody.reportValidity()) return;
      try {
        const r = await fetch(CFG.contactEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destinatario: p.id, de: f.get("de"), asunto: f.get("asunto"), mensaje: f.get("msg") }) });
        $("#est").textContent = r.ok ? "✅ Mensaje enviado." : ((await r.json().catch(() => ({}))).error || "No se pudo enviar. Intenta más tarde.");
      } catch { $("#est").textContent = "Error de conexión."; }
    };
  }
  function openRate(p) {
    dlgBody.innerHTML = `<h3>Calificar colaboración con ${esc(p.nombre)}</h3><p class="nota">Solo personas verificadas que colaboraron realmente pueden calificar (ver docs/PUNTAJES.md).</p>
      <select name="e" style="width:100%">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${"★".repeat(n)}</option>`).join("")}</select>
      <textarea name="c" placeholder="Comentario breve (opcional, público)"></textarea>
      <div class="acciones"><button type="button" id="env">Enviar</button><button value="x" class="sec">Cancelar</button></div><p id="est"></p>`;
    dlg.showModal();
    $("#env").onclick = () => { $("#est").textContent = "Inicia sesión con tu enlace mágico (Supabase Auth) para calificar. Ver docs/PUNTAJES.md."; };
  }

  // ---------- mapa ----------
  let mapa, capa;
  function drawMap(L) {
    capa.clearLayers();
    const nivel = $("#map-nivel") ? $("#map-nivel").value : "estado";
    const dot = (xy, n, lbl, color, onclick) => { const m = L_.circleMarker(xy, { radius: 6 + Math.sqrt(n) * 3, color: "#2f6b3a", fillColor: color, fillOpacity: .75, weight: 2 }).addTo(capa); m.bindTooltip(`${esc(lbl)}: ${n}`); m.on("click", onclick); };
    if (nivel === "municipio") {
      const pm = {}, pe = {};
      L.forEach((p) => { if (p.municipio && MUNI[p.municipio]) (pm[p.municipio] = pm[p.municipio] || []).push(p); else p.estados.forEach((e) => (pe[e] = (pe[e] || 0) + 1)); });
      Object.entries(pm).forEach(([c, a]) => dot([MUNI[c].lat, MUNI[c].lon], a.length, `${MUNI[c].n}, ${MUNI[c].e}`, "#e0a30b", () => { $("#f-estado").value = MUNI[c].e; $("#q").value = ""; show("buscar"); render(); }));
      Object.entries(pe).forEach(([e, n]) => GEO[e] && dot(GEO[e], n, `${e} (sin municipio)`, "#bbb", () => { $("#f-estado").value = e; show("buscar"); render(); }));
      const sin = Object.values(pe).reduce((a, b) => a + b, 0); $("#map-nota").textContent = `Municipio: ${Object.keys(pm).length} municipios con personas; en gris, quienes solo indicaron estado (${sin}).`;
    } else {
      const cnt = {}; L.forEach((p) => p.estados.forEach((e) => (cnt[e] = (cnt[e] || 0) + 1)));
      Object.entries(cnt).forEach(([e, n]) => GEO[e] && dot(GEO[e], n, e, "#e0a30b", () => { $("#f-estado").value = e; show("buscar"); render(); }));
      $("#map-nota").textContent = "Ubicación a nivel de estado, nunca domicilios. Haz clic en un punto para filtrar.";
    }
  }
  const L_ = window.L;
  function initMap() {
    mapa = L_.map("mapa").setView([23.6, -102.5], 5);
    L_.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 9, referrerPolicy: "origin" }).addTo(mapa);
    capa = L_.layerGroup().addTo(mapa); drawMap(filtered());
  }

  // ---------- red ----------
  let netBuilt = false, sim;
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; A.forEach((x) => B.has(x) && i++); return i / (A.size + B.size - i || 1); };
  function drawNet() {
    const L = filtered().slice(0, 400), svg = d3.select("#grafo"); svg.selectAll("*").remove();
    const W = svg.node().clientWidth, H = 620, modo = $("#red-modo").value, col = $("#red-color").value;
    const nodes = L.map((p) => ({ ...p })), links = [];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j]; let w = 0;
      if (modo === "afinidad") w = .5 * jac(a.temas, b.temas) + .5 * jac(a.actividades, b.actividades);
      else if (modo === "inst") w = a.institucion && a.institucion.toLowerCase() === b.institucion.toLowerCase() ? 1 : 0;
      else w = a.estados.some((e) => b.estados.includes(e)) ? .6 : 0;
      if (w >= (modo === "afinidad" ? .5 : .5)) links.push({ source: i, target: j, w });
    }
    const color = d3.scaleOrdinal(d3.schemeTableau10);
    const key = (n) => (col === "red" ? "Red " + (n.redes[0] || "?") : n.estados[0] || "—");
    const claves = [...new Set(nodes.map(key))].sort();
    $("#red-leyenda").innerHTML = claves.map((k) => `<span class="ley"><i style="background:${color(k)}"></i>${esc(k)}</span>`).join("") + (col === "red" ? '<span class="nota"> (se colorea por la primera red de cada persona)</span>' : "") + `<span class="nota"> · ${nodes.length} personas, ${links.length} conexiones</span>`;
    const g = svg.append("g");
    svg.call(d3.zoom().scaleExtent([.3, 4]).on("zoom", (ev) => g.attr("transform", ev.transform)));
    const ln = g.selectAll("line").data(links).join("line").attr("stroke", "#bbb").attr("stroke-opacity", .5);
    const nd = g.selectAll("circle").data(nodes).join("circle").attr("r", (d) => 4 + d.indice * 2).attr("fill", (d) => color(key(d))).attr("stroke", "#fff")
      .call(d3.drag().on("start", (e, d) => { if (!e.active) sim.alphaTarget(.3).restart(); d.fx = d.x; d.fy = d.y; }).on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; }).on("end", (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = d.fy = null; }));
    nd.append("title").text((d) => `${d.nombre} (${d.indice}★) — ${d.institucion}`);
    nd.on("click", (e, d) => { $("#q").value = d.nombre; show("buscar"); render(); });
    sim = d3.forceSimulation(nodes).force("link", d3.forceLink(links).distance(40).strength((l) => l.w * .3)).force("charge", d3.forceManyBody().strength(-30)).force("center", d3.forceCenter(W / 2, H / 2)).force("collide", d3.forceCollide(10))
      .on("tick", () => { ln.attr("x1", (d) => d.source.x).attr("y1", (d) => d.source.y).attr("x2", (d) => d.target.x).attr("y2", (d) => d.target.y); nd.attr("cx", (d) => d.x).attr("cy", (d) => d.y); });
    netBuilt = true;
  }
  $("#map-nivel").addEventListener("input", () => mapa && drawMap(filtered()));
  ["#red-modo", "#red-color"].forEach((s) => $(s).addEventListener("input", drawNet));

  // ---------- panorama ----------
  function panorama() {
    const bars = (title, obj) => { const m = Math.max(1, ...Object.values(obj)); return `<h3>${title}</h3>` + Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bar"><span class="l">${esc(k)}</span><i style="width:${v / m * 260}px"></i> ${v}</div>`).join(""); };
    const c = (f) => { const o = {}; P.forEach((p) => f(p).forEach((x) => (o[x] = (o[x] || 0) + 1))); return o; };
    $("#panorama").innerHTML = bars("Personas por tema", c((p) => p.temas.map((t) => DB.temas[t]))) + bars("Personas por red", c((p) => p.redes.map((r) => "Red " + r))) + bars("Personas por estado", c((p) => p.estados));
  }

  // ---------- aprende ----------
  let aprendeListo = false;
  async function aprende() {
    if (aprendeListo) return; aprendeListo = true;
    const c = await fetch("data/contenido.json").then((r) => r.json());
    const cats = [...new Set(c.fichas.map((f) => f.categoria))];
    $("#ap-cat").innerHTML = '<option value="">Todos los temas</option>' + cats.map((x) => `<option>${esc(x)}</option>`).join("");
    const pintar = () => {
      const pub = $("#ap-pub").value, cat = $("#ap-cat").value;
      $("#ap-lista").innerHTML = c.fichas.filter((f) => (!pub || f.publico.includes(pub)) && (!cat || f.categoria === cat)).map((f) =>
        `<article class="card ficha"><span class="chip">${esc(f.categoria)}</span><h3>${esc(f.titulo)}</h3><p><i>${esc(f.resumen)}</i></p><p>${esc(f.cuerpo)}</p>
         <p class="of"><b>Fuentes:</b> ${f.fuentes.filter((x) => /^https:\/\//.test(x.url)).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.titulo)}</a>`).join("; ")}</p></article>`).join("");
    };
    ["#ap-pub", "#ap-cat"].forEach((x) => $(x).addEventListener("input", pintar)); pintar();
  }

  // ---------- pestañas ----------
  function show(t) {
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    document.querySelectorAll(".tab").forEach((s) => s.classList.toggle("on", s.id === "tab-" + t));
    TAB = t;
    $("#filtros").style.display = ["buscar", "mapa", "red"].includes(t) ? "flex" : "none";
    document.querySelectorAll(".solo-buscar").forEach((e) => (e.style.display = t === "buscar" ? "" : "none"));
    if (t === "buscar" || t === "mapa") render();
    document.dispatchEvent(new CustomEvent("pestana", { detail: t }));
    if (t === "aprende") aprende();
    if (t === "mapa") { if (!mapa) initMap(); setTimeout(() => mapa.invalidateSize(), 50); }
    if (t === "red") drawNet();
    if (t === "datos") panorama();
  }
  document.querySelectorAll("nav button").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  render();
})();
