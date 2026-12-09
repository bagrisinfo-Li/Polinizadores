"use strict";
(async () => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = (m, u, b) => fetch(u, { method: m, headers: b && !(b instanceof FormData) ? { "Content-Type": "application/json" } : undefined, body: b instanceof FormData ? b : b ? JSON.stringify(b) : undefined, credentials: "same-origin" });
  const dicho = (t, ok) => { const m = $("#msg"); m.textContent = t; m.className = ok ? "ok" : "err"; };

  const r = await api("GET", "/api/yo/actividades").catch(() => ({ ok: false, status: 0 }));
  if ([404, 501, 0].includes(r.status)) { $("#demo").hidden = false; return; }
  if (!r.ok) { $("#sinsesion").hidden = false; return; }
  let D = await r.json();
  $("#app").hidden = false;
  if (!D.publicable) $("#nopub").hidden = false;
  $("#modnota").textContent = D.moderacion === "automatica" ? "Tus publicaciones aparecen de inmediato." : "Tus publicaciones se revisan antes de aparecer (normalmente en pocos días).";
  try { const m = await fetch("data/municipios.json").then((x) => x.json()); $("#ev-estado").innerHTML += Object.keys(m).map((e) => `<option>${esc(e)}</option>`).join(""); } catch {}

  async function recargar() { const x = await api("GET", "/api/yo/actividades"); if (x.ok) D = await x.json(); pintar(); }
  function pintar() {
    const fila = (t, id, html, est) => `<div class="fila"><span>${html} <span class="est ${est}">${est}</span></span><button type="button" class="sec" data-t="${t}" data-id="${id}">Eliminar</button></div>`;
    const l = [
      ...D.eventos.map((e) => fila("eventos", e.id, `<b>${esc(e.titulo)}</b> · ${esc(e.fecha_inicio)}`, e.estatus)),
      ...D.galeria.map((g) => fila("galeria", g.id, `<img src="fotos/galeria/${g.id}_m.webp" alt="" onerror="this.style.visibility='hidden'"> ${esc(g.pie)}`, g.estatus)),
      ...D.enlaces.map((e) => fila("enlaces", e.id, `${esc(e.tipo)}: ${esc(e.titulo)}`, e.estatus))];
    $("#mis").innerHTML = l.join("") || '<p class="nota">Aún no has enviado nada.</p>';
    document.querySelectorAll("#mis button").forEach((b) => (b.onclick = async () => {
      if (!confirm("¿Eliminar esta publicación?")) return;
      const x = await api("DELETE", `/api/yo/${b.dataset.t}/${b.dataset.id}`);
      dicho(x.ok ? "Eliminado." : "No se pudo eliminar.", x.ok); recargar();
    }));
  }
  const enviar = async (p, ok, form) => {
    const x = await p; const j = await x.json().catch(() => ({}));
    if (x.ok) { dicho(j.estatus === "pendiente" ? "Recibido. Aparecerá cuando sea revisado." : "Publicado.", true); form.reset(); recargar(); }
    else dicho(j.error || j.message || "No se pudo guardar.", false);
    void ok;
  };
  $("#f-ev").onsubmit = (e) => { e.preventDefault(); enviar(api("POST", "/api/yo/eventos", { titulo: $("#ev-titulo").value, tipo: $("#ev-tipo").value, modalidad: $("#ev-mod").value, fecha_inicio: $("#ev-ini").value, fecha_fin: $("#ev-fin").value, estado: $("#ev-estado").value, costo: $("#ev-costo").value, publico: $("#ev-publico").value, lugar: $("#ev-lugar").value, descripcion: $("#ev-desc").value, url: $("#ev-url").value }), 0, e.target); };
  $("#f-en").onsubmit = (e) => { e.preventDefault(); enviar(api("POST", "/api/yo/enlaces", { tipo: $("#en-tipo").value, titulo: $("#en-titulo").value, url: $("#en-url").value }), 0, e.target); };
  $("#f-ga").onsubmit = (e) => {
    e.preventDefault(); if (!$("#ga-ok").checked) return dicho("Debes confirmar la declaración de autoría y consentimiento.", false);
    const f = $("#ga-file").files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) return dicho("La imagen pesa más de 5 MB.", false);
    const fd = new FormData(); fd.append("file", f);
    enviar(api("POST", "/api/yo/galeria?ok=1&pie=" + encodeURIComponent($("#ga-pie").value), fd), 0, e.target);
  };
  pintar();
})();
