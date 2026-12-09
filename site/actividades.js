(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const https = (u) => /^https:\/\//.test(u || "");
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const fmt = (d) => { if (!d) return ""; const [y, m, dd] = d.split("-"); return `${+dd} ${MES[+m - 1]} ${y}`; };
  const hoy = () => new Date().toISOString().slice(0, 10);
  const ICONO = { video: "Video", red_social: "Red social", documento: "Documento", sitio: "Sitio" };
  let D = null, listo = false;

  async function cargar() {
    if (listo) return; listo = true;
    try { D = await fetch("data/actividades.json").then((r) => r.json()); } catch { D = { eventos: [], galeria: [], enlaces: [] }; }
    let fijas = { eventos: [] };
    try { fijas = await fetch("data/eventos.json").then((r) => r.json()); } catch {}
    $("#ac-demo").hidden = !D.demo;
    const est = [...new Set(D.eventos.map((e) => e.estado).filter(Boolean))].sort();
    $("#ac-estado").innerHTML += est.map((x) => `<option>${esc(x)}</option>`).join("");
    ["#ac-q", "#ac-tipo", "#ac-estado", "#ac-pasados"].forEach((x) => $(x).addEventListener("input", eventos));
    $("#en-tipo").addEventListener("input", enlaces);
    $("#ac-fijas").innerHTML = fijas.eventos.map((e) => `<div class="card"><b>${esc(e.titulo)}</b> · ${esc(e.fecha || e.recurrente || "")}<br>${esc(e.descripcion || "")} ${https(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Más información</a>` : ""}</div>`).join("");
    eventos(); galeria(); enlaces();
  }

  function eventos() {
    const q = $("#ac-q").value.toLowerCase(), t = $("#ac-tipo").value, s = $("#ac-estado").value, pas = $("#ac-pasados").checked, h = hoy();
    const l = D.eventos.filter((e) => (pas || (e.fecha_fin || e.fecha_inicio) >= h) && (!t || e.tipo === t) && (!s || e.estado === s) &&
      (!q || (e.titulo + " " + (e.descripcion || "") + " " + (e.lugar || "") + " " + e.autor.nombre).toLowerCase().includes(q)))
      .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
    $("#ac-lista").innerHTML = l.length ? l.map((e) => `<article class="card"><span class="fecha">${fmt(e.fecha_inicio)}${e.fecha_fin ? " – " + fmt(e.fecha_fin) : ""}</span><span class="chip">${esc(e.tipo)}</span> <span class="chip">${esc(e.modalidad)}</span>
      <h3>${esc(e.titulo)}</h3><p>${esc(e.descripcion || "")}</p><p class="nota">${esc([e.lugar, e.estado].filter(Boolean).join(", "))} · Organiza: ${esc(e.autor.nombre)}${e.autor.institucion ? " (" + esc(e.autor.institucion) + ")" : ""}</p>
      ${https(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Más información</a> · ` : ""}<a href="#" data-ics="${esc(e.id)}">Agregar al calendario (.ics)</a></article>`).join("") : '<p class="nota">No hay actividades próximas con estos filtros.</p>';
    document.querySelectorAll("[data-ics]").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); ics(D.eventos.find((e) => e.id === a.dataset.ics)); }));
  }

  function ics(e) {
    const d = (x) => x.replace(/-/g, "");
    const fin = new Date((e.fecha_fin || e.fecha_inicio) + "T00:00:00Z"); fin.setUTCDate(fin.getUTCDate() + 1);
    const t = (x) => String(x || "").replace(/[\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Polinizadores MX//ES", "BEGIN:VEVENT", "UID:" + e.id + "@polinizadores-mx", "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d+/g, ""),
      "DTSTART;VALUE=DATE:" + d(e.fecha_inicio), "DTEND;VALUE=DATE:" + fin.toISOString().slice(0, 10).replace(/-/g, ""), "SUMMARY:" + t(e.titulo), "LOCATION:" + t(e.lugar), "DESCRIPTION:" + t(e.descripcion), "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = "evento.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function galeria() {
    $("#ga-grid").innerHTML = D.galeria.length ? D.galeria.map((g, i) => `<button data-i="${i}" aria-label="Abrir imagen: ${esc(g.pie)}"><img loading="lazy" src="${esc(g.miniatura)}" alt="${esc(g.pie)}"></button>`).join("") : '<p class="nota">Aún no hay imágenes.</p>';
    document.querySelectorAll("#ga-grid button").forEach((b) => (b.onclick = () => {
      const g = D.galeria[+b.dataset.i];
      $("#dlg-body").innerHTML = `<div class="lb"><img src="${esc(g.imagen)}" alt="${esc(g.pie)}"><p>${esc(g.pie)}</p><p class="nota">Por ${esc(g.autor.nombre)}${g.autor.institucion ? " · " + esc(g.autor.institucion) : ""}</p></div><button value="x">Cerrar</button>`;
      $("#dlg").showModal();
    }));
  }

  function enlaces() {
    const t = $("#en-tipo").value;
    const l = D.enlaces.filter((e) => https(e.url) && (!t || e.tipo === t));
    // Sin iframes ni miniaturas de terceros: solo un enlace saliente (privacidad).
    $("#en-lista").innerHTML = l.length ? l.map((e) => `<div class="card"><span class="chip">${ICONO[e.tipo] || "Enlace"}</span> <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(e.titulo)}</a><br><span class="nota">${esc(new URL(e.url).hostname)} · compartido por ${esc(e.autor.nombre)}</span></div>`).join("") : '<p class="nota">Aún no hay enlaces.</p>';
  }

  document.addEventListener("pestana", (e) => { if (e.detail === "actividades" || e.detail === "galeria") cargar(); });
})();
