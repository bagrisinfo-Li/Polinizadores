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
  fill($("#f-estado"), [...new Set([...Object.keys(GEO), ...P.flatMap((p) => p.estados)])].sort());
  fill($("#f-act"), [...new Set(P.flatMap((p) => p.actividades))].sort());
  const TAX = DB.tax || {};
  fill($("#f-actor"), TAX.tipos_actor || []); fill($("#f-sector"), TAX.sectores || []); fill($("#f-poliz"), TAX.polinizadores || []); fill($("#f-part"), TAX.participacion || []);
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  let TAB = "inicio";   // tema, coordinar, ofrece y busca solo filtran en Comunidad; en Mapa y Conexiones se ignoran
  const F = () => { const b = TAB === "comunidad"; return { q: norm($("#q").value.trim()), tema: b ? $("#f-tema").value : "", red: $("#f-red").value, estado: $("#f-estado").value, act: $("#f-act").value, coord: b && $("#f-coord").checked, idx: +$("#f-idx").value,
    actor: $("#f-actor").value, sector: $("#f-sector").value, poliz: $("#f-poliz").value, part: $("#f-part").value, ofrece: b ? norm($("#f-ofrece").value.trim()) : "", busca: b ? norm($("#f-busca").value.trim()) : "" }; };
  const match = (p, f) =>
    (!f.q || norm([p.nombre, p.institucion, p.descripcion, p.actividades.join(" "), p.temas.map((t) => DB.temas[t]).join(" ")].join(" ")).includes(f.q)) &&
    (!f.tema || p.temas.includes(+f.tema)) && (!f.red || p.redes.includes(+f.red)) &&
    (!f.estado || p.estados.includes(f.estado)) && (!f.act || p.actividades.includes(f.act)) &&
    (!f.coord || p.coordina) && p.indice >= f.idx &&
    (!f.actor || p.tipo_actor === f.actor) && (!f.sector || p.sector === f.sector) && (!f.poliz || (p.polinizadores || []).includes(f.poliz)) && (!f.part || (p.participacion || []).includes(f.part)) &&
    (!f.ofrece || norm(p.ofrezco || "").includes(f.ofrece)) && (!f.busca || norm(p.busco || "").includes(f.busca));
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
    const chips = (p.tipo_actor ? `<span class="chip actor">${esc(p.tipo_actor)}</span>` : "") + (p.sector ? `<span class="chip sector">${esc(p.sector)}</span>` : "") +
      (p.polinizadores || []).map((x) => `<span class="chip poliz">${esc(x)}</span>`).join("") +
      p.redes.map((x) => `<span class="chip red">Red ${x}</span>`).join("") + p.temas.map((t) => `<span class="chip">${esc(DB.temas[t])}</span>`).join("");
    const ln = p.enlaces || {}, links = [ln.orcid && ["ORCID", "https://orcid.org/" + ln.orcid], ln.web && ["Sitio", ln.web], ln.linkedin && ["LinkedIn", ln.linkedin], ln.instagram && ["Instagram", ln.instagram]].filter(Boolean)
      .filter(([, u]) => /^https:\/\//.test(u)).map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${t}</a>`).join(" · ");
    const mun = muniNombre(p);
    return `<article class="card">${p.foto ? `<img class="foto" loading="lazy" alt="Foto de ${esc(p.nombre)}" src="${esc(p.foto)}">` : ""}<h3>${esc(p.nombre)}</h3><div class="inst">${esc(p.institucion)}${p.estados.length ? " · " + esc((mun ? mun + ", " : "") + p.estados.join(", ")) : ""}</div>
      <div class="stars" title="Índice de colaboración (ver docs/PUNTAJES.md)">${stars(p.indice)} <small>${p.indice}/5${peer}${p.coordina ? " · puede coordinar" : ""}</small></div>
      <div class="chips">${chips}</div>
      <div class="chips">${p.actividades.slice(0, 5).map((a) => `<span class="chip">${esc(a)}</span>`).join("")}</div>
      <p>${esc(p.descripcion.slice(0, 220))}${p.descripcion.length > 220 ? "…" : ""}</p>
      ${p.ofrezco ? `<p class="of"><b>Puede aportar:</b> ${esc(p.ofrezco)}</p>` : ""}${p.busco ? `<p class="of"><b>Busca:</b> ${esc(p.busco)}</p>` : ""}${links ? `<p class="of">${links}</p>` : ""}
      <div class="acciones"><span class="badge">Perfil público autorizado</span><button data-contactar="${esc(p.id)}">Contactar</button><button class="sec" data-propuesta="${esc(p.id)}">Proponer colaboración</button>
      ${p.c_email ? `<button class="sec" data-mail="${esc(p.id)}">Correo</button>` : ""}
      ${p.c_wa ? `<button class="sec" data-wa="${esc(p.id)}">WhatsApp</button>` : ""}
      ${CFG.supabaseUrl ? `<button class="sec" data-rate="${esc(p.id)}">Calificar colaboración</button>` : ""}</div></article>`;
  }
  function render() {
    const L = filtered();
    $("#conteo").textContent = `${L.length} de ${P.length} personas`;
    $("#lista").innerHTML = L.length ? L.sort((a, b) => b.indice - a.indice).map(card).join("")
      : `<div class="vacio">${P.length ? (F().estado ? `Esta región todavía tiene poca representación en la red. ¿Te gustaría contribuir a visibilizar a los actores que trabajan aquí? <br><button class="grande" data-ir="participa">Súmate a la red</button>` : "Sin resultados con esos filtros.") : "Aún no hay perfiles publicados. Los perfiles aparecen cuando cada persona da su consentimiento (ver Acerca de la red)."}</div>`;
    if (mapa) drawMap(L);
    if (netBuilt && TAB === "conexiones") drawNet();
  }
  ["#q", "#f-tema", "#f-red", "#f-estado", "#f-act", "#f-coord", "#f-idx", "#f-actor", "#f-sector", "#f-poliz", "#f-part", "#f-ofrece", "#f-busca"].forEach((s) => $(s).addEventListener("input", render));
  $("#limpiar").onclick = () => { ["#q", "#f-ofrece", "#f-busca"].forEach((s) => ($(s).value = "")); ["#f-tema", "#f-red", "#f-estado", "#f-act", "#f-actor", "#f-sector", "#f-poliz", "#f-part"].forEach((s) => ($(s).value = "")); $("#f-coord").checked = false; $("#f-idx").value = 0; render(); };

  // ---------- contacto ----------
  const byId = (id) => P.find((p) => p.id === id);
  const dec = (b) => atob(b);
  const dlg = $("#dlg"), dlgBody = $("#dlg-body");
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.dataset.mail) { const p = byId(t.dataset.mail); window.location.href = "mailto:" + dec(p.c_email) + "?subject=" + encodeURIComponent("Contacto desde el Directorio de Polinizadores"); }
    if (t.dataset.wa) { const p = byId(t.dataset.wa); window.open("https://wa.me/" + dec(p.c_wa) + "?text=" + encodeURIComponent("Hola, te escribo desde el Directorio de Polinizadores de México."), "_blank", "noopener,noreferrer"); }
    if (t.dataset.contactar) openContact(byId(t.dataset.contactar));
    if (t.dataset.propuesta) openContact(byId(t.dataset.propuesta), true);
    if (t.dataset.ir) { e.preventDefault(); show(t.dataset.ir === "privacidad" ? "acerca" : t.dataset.ir); if (t.dataset.ir === "privacidad") $("#privacidad").scrollIntoView(); }
    if (t.dataset.perfil) { const p = byId(t.dataset.perfil); show("comunidad"); $("#q").value = p.nombre; render(); }
    if (t.dataset.rate) openRate(byId(t.dataset.rate));
  });
  function openContact(p, colab) {
    if (DB.demo || !CFG.contactEndpoint) { dlgBody.innerHTML = `<h3>Contactar a ${esc(p.nombre)}</h3><p>${DB.demo ? "Esto es una demostración con perfiles ficticios; no se envían mensajes." : "El formulario de contacto aún no está configurado en este sitio (ver <code>docs/DESPLIEGUE.md</code>)."}</p><button value="x">Cerrar</button>`; dlg.showModal(); return; }
    dlgBody.innerHTML = `<h3>Contactar a ${esc(p.nombre)}</h3><p class="nota">Tu mensaje se reenvía sin mostrar el correo de la persona. Incluye tu correo para que pueda responderte.</p>
      <input name="de" type="email" placeholder="Tu correo" required style="width:100%;margin:.3rem 0"><input name="asunto" placeholder="Asunto" required style="width:100%;margin:.3rem 0" value="${colab ? "Propuesta de colaboración" : ""}">
      <textarea name="msg" placeholder="${colab ? "Cuéntale qué buscas, qué puedes aportar y qué tipo de colaboración propones" : "Cuéntale en qué podrían colaborar"}" required></textarea>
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
      Object.entries(pm).forEach(([c, a]) => dot([MUNI[c].lat, MUNI[c].lon], a.length, `${MUNI[c].n}, ${MUNI[c].e}`, "#e0a30b", () => { $("#f-estado").value = MUNI[c].e; $("#q").value = ""; show("comunidad"); render(); }));
      Object.entries(pe).forEach(([e, n]) => GEO[e] && dot(GEO[e], n, `${e} (sin municipio)`, "#bbb", () => { $("#f-estado").value = e; show("comunidad"); render(); }));
      const sin = Object.values(pe).reduce((a, b) => a + b, 0); $("#map-nota").textContent = `Municipio: ${Object.keys(pm).length} municipios con personas; en gris, quienes solo indicaron estado (${sin}).`;
    } else {
      const cnt = {}; L.forEach((p) => p.estados.forEach((e) => (cnt[e] = (cnt[e] || 0) + 1)));
      Object.entries(cnt).forEach(([e, n]) => GEO[e] && dot(GEO[e], n, e, "#e0a30b", () => { $("#f-estado").value = e; show("comunidad"); render(); }));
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
    nd.on("click", (e, d) => { $("#q").value = d.nombre; show("comunidad"); render(); });
    sim = d3.forceSimulation(nodes).force("link", d3.forceLink(links).distance(40).strength((l) => l.w * .3)).force("charge", d3.forceManyBody().strength(-30)).force("center", d3.forceCenter(W / 2, H / 2)).force("collide", d3.forceCollide(10))
      .on("tick", () => { ln.attr("x1", (d) => d.source.x).attr("y1", (d) => d.source.y).attr("x2", (d) => d.target.x).attr("y2", (d) => d.target.y); nd.attr("cx", (d) => d.x).attr("cy", (d) => d.y); });
    netBuilt = true;
  }
  $("#map-nivel").addEventListener("input", () => mapa && drawMap(filtered()));
  ["#red-modo", "#red-color"].forEach((s) => $(s).addEventListener("input", drawNet));

  // ---------- inicio ----------
  let inicioListo = false;
  async function inicio() {
    if (inicioListo) return; inicioListo = true;
    const [act, cont] = await Promise.all([fetch("data/actividades.json").then((r) => r.json()).catch(() => ({ eventos: [] })), fetch("data/contenido.json").then((r) => r.json()).catch(() => ({ fichas: [] }))]);
    const hoy = new Date().toISOString().slice(0, 10), prox = (act.eventos || []).filter((e) => (e.fecha_fin || e.fecha_inicio) >= hoy).sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
    const orgs = [...new Set(P.map((p) => (p.institucion || "").trim()).filter(Boolean))].sort();
    const est = {}; P.forEach((p) => p.estados.forEach((e) => (est[e] = (est[e] || 0) + 1)));
    const kpi = (n, t) => `<div class="kpi"><b>${n}</b>${t}</div>`;
    $("#ini-kpi").innerHTML = kpi(P.length, "integrantes con perfil público") + kpi(Object.keys(est).length, "estados con presencia") + kpi(orgs.length, "organizaciones e instituciones") + kpi(prox.length, "actividades próximas");
    const m = Math.max(1, ...Object.values(est));
    $("#ini-estados").innerHTML = Object.entries(est).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([k, v]) => `<div class="bar"><span class="l">${esc(k)}</span><i style="width:${v / m * 160}px"></i> ${v}</div>`).join("") || '<p class="nota">Aún no hay perfiles públicos. <a href="#" data-ir="participa">Sé la primera persona en sumarte.</a></p>';
    $("#ini-agenda").innerHTML = prox.slice(0, 3).map((e) => `<div class="card"><b>${esc(e.titulo)}</b><br><span class="nota">${esc(e.fecha_inicio)} · ${esc(e.modalidad)}</span></div>`).join("") || '<p class="nota">No hay actividades próximas. <a href="publicar.html">Publica la primera.</a></p>';
    $("#ini-recursos").innerHTML = (cont.fichas || []).slice(0, 2).map((f) => `<div class="card"><span class="chip">${esc(f.categoria)}</span> <b>${esc(f.titulo)}</b><br><span class="nota">${esc(f.resumen)}</span></div>`).join("");
    $("#ini-orgs").innerHTML = orgs.slice(0, 30).map((o) => `<span class="chip">${esc(o)}</span>`).join("") || '<span class="nota">Aún no hay organizaciones registradas.</span>';
  }

  // ---------- lista accesible de conexiones ----------
  $("#ver-lista").onclick = () => {
    const vis = $("#red-lista").hidden;
    $("#red-lista").hidden = !vis; $("#grafo").style.display = vis ? "none" : ""; $("#ver-lista").textContent = vis ? "Ver como visualización" : "Ver como lista accesible";
    if (!vis) return;
    const L = filtered().slice(0, 200);
    $("#red-lista").innerHTML = L.map((p) => {
      const afines = L.filter((q) => q.id !== p.id).map((q) => ({ q, w: .5 * jac(p.temas, q.temas) + .5 * jac(p.actividades, q.actividades) })).filter((x) => x.w >= .3).sort((x, y) => y.w - x.w).slice(0, 3);
      return `<div class="card"><b>${esc(p.nombre)}</b> <span class="nota">${esc(p.institucion)}</span><br>${afines.length ? "Afín con: " + afines.map((x) => `<button class="enlace" data-perfil="${esc(x.q.id)}">${esc(x.q.nombre)}</button>`).join(", ") : '<span class="nota">Sin afinidades fuertes con el resto de este filtro.</span>'}</div>`;
    }).join("") || '<p class="nota">No hay integrantes con estos filtros.</p>';
  };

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
    $("#filtros").style.display = ["comunidad", "mapa", "conexiones"].includes(t) ? "" : "none";
    document.querySelectorAll(".solo-comunidad").forEach((e) => (e.style.display = t === "comunidad" ? "" : "none"));
    if (t === "comunidad" || t === "mapa") render();
    document.dispatchEvent(new CustomEvent("pestana", { detail: t }));
    if (t === "conocimiento") aprende();
    if (t === "inicio") inicio();
    if (t === "mapa") { if (!mapa) initMap(); setTimeout(() => mapa.invalidateSize(), 50); }
    if (t === "conexiones") drawNet();
    document.querySelectorAll("nav button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.tab === t));
    window.scrollTo(0, 0);
  }
  document.querySelectorAll("nav button").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  document.querySelectorAll(".sub button").forEach((b) => (b.onclick = () => { document.querySelectorAll(".sub button").forEach((x) => x.classList.toggle("on", x === b)); document.querySelectorAll(".subsec").forEach((s) => (s.hidden = s.id !== "sub-" + b.dataset.sub)); }));
  show("inicio");
})();
