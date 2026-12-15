/*
 * Ohara Live — en vip.jtjms-mx.com (J&T Express México).
 *
 * Cuando el panel de Envíos de Ohara manda una guía ("Generar guía"), el
 * service worker abre /singleOrder y este script llena el DESTINATARIO y la
 * MERCANCÍA (el remitente ya lo trae J&T). NUNCA aprieta "Realizar pedido":
 * eso lo hace el dueño después de revisar.
 *
 * La página es Vue 2 + Element UI: no basta con poner el texto; hay que avisar
 * con eventos `input`/`change` y elegir las opciones de los menús con clics.
 * Los campos se encuentran por el `for` de su etiqueta (receiverName,
 * receiverPostalCode, goods, payment…). Lo que no se pudo llenar se marca en
 * amarillo y se explica en el aviso de arriba.
 */
(() => {
  if (window.__oharaJtFill) return;
  window.__oharaJtFill = true;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const norm = (value) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\b(col|colonia|fracc|fraccionamiento|barrio|residencial|u\s*h)\b\.?/g, " ")
      .replace(/[^a-z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const itemOf = (forId) => {
    const label = document.querySelector(`label[for="${forId}"]`);
    return label ? label.closest(".el-form-item") : null;
  };
  const fieldOf = (forId) => {
    const item = itemOf(forId);
    return item ? item.querySelector("textarea, input:not([type=hidden]):not([type=checkbox])") : null;
  };
  const isVisible = (el) => el && el.style.display !== "none" && el.getClientRects().length > 0;

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function closePoppers() {
    document.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    document.body.click();
  }

  /** Escribe en un campo de texto (o número). */
  async function type(forId, value) {
    const el = fieldOf(forId);
    if (!el) return "missing";
    if (el.disabled || el.readOnly) return "locked";
    el.focus();
    setNativeValue(el, String(value));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    await sleep(60);
    el.blur();
    await sleep(40);
    return "ok";
  }

  function bestOption(items, wanted, fuzzy) {
    const target = norm(wanted);
    if (!target) return null;
    const scored = items.map((li) => {
      const text = norm(li.textContent);
      let score = 0;
      if (text === target) score = 100;
      else if (fuzzy && (text.includes(target) || target.includes(text)) && text.length > 2) {
        score = 60 + 30 * (Math.min(text.length, target.length) / Math.max(text.length, target.length));
      } else if (fuzzy) {
        const a = new Set(text.split(" "));
        const b = new Set(target.split(" "));
        const common = [...a].filter((w) => b.has(w) && w.length > 2).length;
        score = common ? (50 * common) / Math.max(a.size, b.size) : 0;
      }
      return { li, score };
    });
    scored.sort((x, y) => y.score - x.score);
    const top = scored[0];
    return top && top.score >= (fuzzy ? 25 : 100) ? top.li : null;
  }

  /** Elige una opción de un menú de Element (el-select). */
  async function pick(forId, wanted, { fuzzy = false, timeout = 5000 } = {}) {
    const item = itemOf(forId);
    const select = item && item.querySelector(".el-select");
    if (!select) return "missing";
    const input = select.querySelector("input");
    if (input && input.disabled) return "locked";
    // Que se termine de cerrar el menú anterior (Element lo oculta con animación).
    await waitFor(() => ![...document.querySelectorAll(".el-select-dropdown")].some(isVisible), 800);
    const before = new Set([...document.querySelectorAll(".el-select-dropdown")].filter(isVisible));
    select.click();
    const started = Date.now();
    let options = [];
    let dropdown = null;
    while (Date.now() - started < timeout) {
      // Solo el menú que se abrió ahora (nunca uno que ya estaba abierto).
      dropdown = [...document.querySelectorAll(".el-select-dropdown")].filter(isVisible).find((d) => !before.has(d)) || null;
      options = dropdown ? [...dropdown.querySelectorAll(".el-select-dropdown__item:not(.is-disabled)")] : [];
      if (options.length) break;
      await sleep(150);
    }
    if (!options.length) {
      closePoppers();
      return "no-options";
    }
    const option = bestOption(options, wanted, fuzzy);
    if (!option) {
      closePoppers();
      return "no-match";
    }
    option.click();
    await waitFor(() => !isVisible(dropdown), 800);
    await sleep(80);
    return "ok";
  }

  async function waitFor(check, timeout) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (check()) return true;
      await sleep(200);
    }
    return false;
  }

  // ─── Aviso arriba de la página ──────────────────────────────────────────

  let banner = null;
  function showBanner(payload, lines, state) {
    if (!banner) {
      banner = document.createElement("div");
      banner.style.cssText =
        "position:fixed;top:12px;right:12px;z-index:2147483647;width:360px;max-height:80vh;overflow:auto;" +
        "background:#0f172a;color:#f8fafc;border-radius:16px;padding:14px 16px;font:13px/1.45 system-ui,sans-serif;" +
        "box-shadow:0 12px 32px rgba(0,0,0,.35)";
      document.body.appendChild(banner);
    }
    const color = state === "ok" ? "#22c55e" : state === "warn" ? "#f59e0b" : "#38bdf8";
    banner.innerHTML = "";
    const title = document.createElement("div");
    title.style.cssText = `font-weight:800;font-size:14px;color:${color};margin-bottom:4px`;
    title.textContent =
      state === "working" ? `Ohara · llenando la guía de @${payload.username}…` : `Ohara · guía de @${payload.username}`;
    banner.appendChild(title);
    if (payload.summary) {
      const summary = document.createElement("div");
      summary.style.cssText = "color:#cbd5e1;margin-bottom:8px";
      summary.textContent = payload.summary;
      banner.appendChild(summary);
    }
    for (const line of lines) {
      const row = document.createElement("div");
      row.style.cssText = `margin:2px 0;color:${line.warn ? "#fbbf24" : "#e2e8f0"}`;
      row.textContent = `${line.warn ? "⚠️" : "✓"} ${line.text}`;
      banner.appendChild(row);
    }
    if (state !== "working") {
      const tip = document.createElement("div");
      tip.style.cssText = "margin-top:8px;font-weight:700";
      tip.textContent = "Revisa todo y da «Realizar pedido». Ohara no lo aprieta por ti.";
      banner.appendChild(tip);
      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;gap:8px;margin-top:10px";
      const again = document.createElement("button");
      again.textContent = "Volver a llenar";
      again.style.cssText = "flex:1;border:0;border-radius:10px;padding:7px;background:#1e293b;color:#f8fafc;font-weight:700;cursor:pointer";
      again.onclick = () => fill(payload);
      const close = document.createElement("button");
      close.textContent = "Cerrar";
      close.style.cssText = "border:0;border-radius:10px;padding:7px 12px;background:#334155;color:#f8fafc;cursor:pointer";
      close.onclick = () => {
        banner.remove();
        banner = null;
      };
      actions.append(again, close);
      banner.appendChild(actions);
    }
  }

  function mark(forId, ok) {
    const item = itemOf(forId);
    if (!item) return;
    item.style.outline = ok ? "" : "3px solid #f59e0b";
    item.style.outlineOffset = ok ? "" : "2px";
    item.style.borderRadius = "6px";
  }

  // ─── Llenar ─────────────────────────────────────────────────────────────

  const LABELS = {
    receiverName: "Nombre",
    receiverMobilePhone: "Teléfono",
    receiverEmail: "Correo",
    receiverPostalCode: "C.P.",
    receiverAreaName: "Colonia",
    receiverDetailedAddress: "Dirección 1",
    receiverAlternateAddress: "Dirección 2",
    goods: "Tipo de artículo",
    goodsName: "Contenido",
    packageNumber: "Piezas",
    netWeight: "Peso neto",
    packageTotalWeight: "Peso del paquete",
    packageLength: "Largo",
    packageWide: "Ancho",
    packageHigh: "Alto",
    payment: "Tipo de cobro",
    expressType: "Tipo de servicio",
    customerOrderId: "Número de pedido",
    insured: "Seguro",
    remarks: "Observaciones",
  };
  const PROBLEM = {
    missing: "no encontré el campo",
    locked: "el campo está bloqueado",
    "no-options": "J&T no mostró opciones",
    "no-match": "no está en la lista de J&T: elígela a mano",
  };

  let filling = false;
  async function fill(payload) {
    if (filling) return;
    filling = true;
    const lines = [];
    const note = (forId, result, value) => {
      const ok = result === "ok";
      mark(forId, ok);
      if (!ok) lines.push({ warn: true, text: `${LABELS[forId] || forId}: ${PROBLEM[result] || result}${value ? ` («${value}»)` : ""}` });
      showBanner(payload, lines, "working");
      return ok;
    };
    try {
      // Avisos del panel (p. ej. "dirección de Palmstreet sin confirmar").
      for (const text of payload.notes || []) lines.push({ warn: true, text });
      showBanner(payload, lines, "working");
      const r = payload.receiver;
      note("receiverName", await type("receiverName", r.receiverName), r.receiverName);
      // Sin teléfono (dirección de Palmstreet): se deja vacío y en amarillo para que el dueño lo escriba.
      if (r.receiverMobilePhone) note("receiverMobilePhone", await type("receiverMobilePhone", r.receiverMobilePhone), r.receiverMobilePhone);
      else mark("receiverMobilePhone", false);
      if (r.receiverEmail) note("receiverEmail", await type("receiverEmail", r.receiverEmail));

      // C.P. → J&T llena estado y ciudad, y carga las colonias.
      note("receiverPostalCode", await type("receiverPostalCode", r.receiverPostalCode), r.receiverPostalCode);
      const stateField = fieldOf("receiverProvinceName");
      const recognized = await waitFor(() => stateField && stateField.value.trim(), 10000);
      if (!recognized) {
        lines.push({ warn: true, text: `J&T no reconoció el C.P. ${r.receiverPostalCode}: revisa estado, ciudad y colonia` });
      } else if (r.state && !norm(stateField.value).includes(norm(r.state).split(" ")[0])) {
        lines.push({ warn: true, text: `Estado: J&T puso «${stateField.value}» y el cliente escribió «${r.state}»` });
      }
      if (r.receiverAreaName) {
        note("receiverAreaName", await pick("receiverAreaName", r.receiverAreaName, { fuzzy: true, timeout: 6000 }), r.receiverAreaName);
      } else mark("receiverAreaName", false);
      note("receiverDetailedAddress", await type("receiverDetailedAddress", r.receiverDetailedAddress));
      if (r.receiverAlternateAddress) note("receiverAlternateAddress", await type("receiverAlternateAddress", r.receiverAlternateAddress));

      const g = payload.goods;
      note("goods", await pick("goods", g.goods), g.goods);
      note("goodsName", await type("goodsName", g.goodsName));
      note("packageNumber", await type("packageNumber", g.packageNumber));
      note("netWeight", await type("netWeight", g.netWeight));
      note("packageTotalWeight", await type("packageTotalWeight", g.packageTotalWeight));
      for (const key of ["packageLength", "packageWide", "packageHigh"]) if (g[key]) note(key, await type(key, g[key]));
      note("payment", await pick("payment", g.payment), g.payment);
      note("expressType", await pick("expressType", g.expressType), g.expressType);
      if (g.customerOrderId) note("customerOrderId", await type("customerOrderId", g.customerOrderId));
      note("insured", await pick("insured", g.insured), g.insured);
      if (g.remarks) note("remarks", await type("remarks", g.remarks));
      closePoppers();

      lines.unshift({ warn: false, text: lines.length ? "Llené lo demás." : "Todo lleno." });
      showBanner(payload, lines, lines.some((l) => l.warn) ? "warn" : "ok");
      const first = document.querySelector('[style*="outline: 3px solid"]');
      if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
      // Sin teléfono: el cursor queda ahí para escribirlo de una vez.
      if (!r.receiverMobilePhone) {
        const phone = fieldOf("receiverMobilePhone");
        if (phone) phone.focus();
      }
    } catch (error) {
      lines.push({ warn: true, text: `Se detuvo: ${error && error.message ? error.message : error}` });
      showBanner(payload, lines, "warn");
    } finally {
      filling = false;
    }
  }

  // ─── Esperar el formulario y pedir la guía pendiente ────────────────────

  let handledFor = null;
  async function check() {
    if (!/singleOrder/i.test(location.pathname + location.hash)) return;
    if (!itemOf("receiverName")) return;
    const pageKey = location.href + "|" + (document.querySelector("form") ? "form" : "");
    if (handledFor === pageKey) return;
    handledFor = pageKey;
    let payload = null;
    try {
      payload = await chrome.runtime.sendMessage({ type: "jt_pending" });
    } catch (_) {
      return;
    }
    if (!payload || !payload.receiver) return;
    // J&T termina de cargar sus valores por defecto (remitente, cobro, servicio).
    const senderName = fieldOf("senderName");
    await waitFor(() => senderName && senderName.value.trim(), 3000);
    await sleep(700);
    fill(payload);
  }

  setInterval(check, 800);
  check();
})();
