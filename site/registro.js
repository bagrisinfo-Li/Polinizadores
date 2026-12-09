"use strict";
(async () => {
  const $ = (s) => document.querySelector(s);
  const tax = await fetch("data/taxonomia.json").then((r) => r.json()), muni = await fetch("data/municipios.json").then((r) => r.json());
  tax.tipos_actor.forEach((x) => $("#tipo").append(new Option(x, x))); tax.sectores.forEach((x) => $("#sector").append(new Option(x, x)));
  [...Object.keys(muni), "Nacional", "Otro país"].forEach((x) => $("#estado").append(new Option(x, x)));
  $("#f").onsubmit = async (e) => {
    e.preventDefault(); const m = $("#msg");
    try {
      const r = await fetch("/api/registro", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ nombre: $("#nombre").value, correo: $("#correo").value, tipo_actor: $("#tipo").value, sector: $("#sector").value, estado: $("#estado").value, ok: $("#ok").checked, web: $("#web").value }) });
      if (r.status === 404 || r.status === 501) { m.className = "err"; m.textContent = "Esta es una demostración: el registro solo funciona en el sitio oficial."; return; }
      const j = await r.json().catch(() => ({}));
      m.className = r.ok ? "ok" : "err"; m.textContent = r.ok ? j.mensaje : (j.error || "No se pudo completar el registro.");
      if (r.ok) $("#f").reset();
    } catch { m.className = "err"; m.textContent = "No hay conexión con el servidor (¿es la demostración?)."; }
  };
})();
