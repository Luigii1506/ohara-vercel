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
 *
 * 0.9.0: también sube el Excel de «Pedido múltiple» que arma Ohara y lee
 * «Pedidos en línea» para traer a Ohara el número de guía de cada OHARA-<id>.
 * 0.9.1: se vuelve a inyectar en las pestañas de J&T abiertas al actualizar.
 */
(() => {
  // Al actualizar la extensión el script viejo queda huérfano (chrome.runtime sin id) y
  // background lo vuelve a inyectar: solo se salta si el que ya está sigue vivo.
  const alive = () => {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  };
  if (typeof window.__oharaJtFill === "function" && window.__oharaJtFill()) return;
  window.__oharaJtFill = alive;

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
      banner.setAttribute("data-ohara-banner", "");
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
    if (!alive()) return;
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

  // ─── Pedido múltiple: el Excel de Ohara (0.9.0) ─────────────────────────
  // Ohara (Envíos → «Crear Excel J&T») manda el .xls; el service worker abre
  // /batchOrder y aquí se sube solo: «Importar Excel» → primera plantilla
  // («sin remitente») → «Cargar ahora». J&T enseña la tabla. «Realizar pedido»
  // lo aprieta el dueño.

  const buttonByText = (text, root = document) =>
    [...root.querySelectorAll("button")].find((b) => isVisible(b) && norm(b.textContent).includes(norm(text))) || null;

  function plainBanner(title, lines, color = "#38bdf8") {
    if (!banner) {
      banner = document.createElement("div");
      banner.setAttribute("data-ohara-banner", "");
      banner.style.cssText =
        "position:fixed;top:12px;right:12px;z-index:2147483647;width:360px;max-height:80vh;overflow:auto;" +
        "background:#0f172a;color:#f8fafc;border-radius:16px;padding:14px 16px;font:13px/1.45 system-ui,sans-serif;" +
        "box-shadow:0 12px 32px rgba(0,0,0,.35)";
      document.body.appendChild(banner);
    }
    banner.innerHTML = "";
    const head = document.createElement("div");
    head.style.cssText = `font-weight:800;font-size:14px;color:${color};margin-bottom:6px`;
    head.textContent = title;
    banner.appendChild(head);
    for (const line of lines) {
      const row = document.createElement("div");
      row.style.cssText = "margin:2px 0;color:#e2e8f0";
      row.textContent = line;
      banner.appendChild(row);
    }
    const close = document.createElement("button");
    close.textContent = "Cerrar";
    close.style.cssText = "margin-top:10px;border:0;border-radius:10px;padding:7px 12px;background:#334155;color:#f8fafc;cursor:pointer";
    close.onclick = () => {
      banner.remove();
      banner = null;
    };
    banner.appendChild(close);
  }

  function fileFromBase64(name, b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: "application/vnd.ms-excel" });
  }

  /** Si no se pudo subir solo: el Excel queda en Descargas para subirlo a mano. */
  function downloadBatch(batch) {
    try {
      const url = URL.createObjectURL(fileFromBase64(batch.name, batch.b64));
      const link = document.createElement("a");
      link.href = url;
      link.download = batch.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return true;
    } catch (_) {
      return false;
    }
  }

  let batchBusy = false;
  async function importBatch(batch) {
    if (batchBusy) return;
    batchBusy = true;
    try {
      plainBanner(`Ohara · subiendo ${batch.count || ""} guías a J&T…`.replace("  ", " "), [batch.name]);
      const open = await waitFor(() => buttonByText("Importar Excel"), 15000);
      if (!open) throw new Error("no encontré «Importar Excel»");
      // Recién cargada, J&T a veces ignora el primer clic (sigue armando la página): reintentar.
      await sleep(1500);
      let input = null;
      const findInput = () => {
        const dialog = [...document.querySelectorAll(".el-dialog__wrapper, .el-dialog")].find(
          (el) => isVisible(el) && el.querySelector("input[type=file].el-upload__input")
        );
        input = dialog ? dialog.querySelector("input[type=file].el-upload__input") : null;
        return Boolean(input);
      };
      for (let attempt = 0; attempt < 4 && !input; attempt++) {
        const button = buttonByText("Importar Excel");
        if (button) button.click();
        await waitFor(findInput, 3000);
      }
      if (!input) throw new Error("no se abrió la ventana de «Importar Excel»");
      const dt = new DataTransfer();
      dt.items.add(fileFromBase64(batch.name, batch.b64));
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(600);
      const dialog = input.closest(".el-dialog") || document;
      const load = await waitFor(() => buttonByText("Cargar ahora", dialog), 5000);
      if (!load) throw new Error("no encontré «Cargar ahora»");
      buttonByText("Cargar ahora", dialog).click();
      // Lo que respondió J&T («Se han importado N datos, N correctos, N con error»).
      let summary = "";
      await waitFor(() => {
        // El nodo más chico que lo dice (los contenedores de la página también lo «contienen»).
        const el = [...document.querySelectorAll("div, p, span")]
          .filter((node) => /se han importado/i.test(node.textContent || "") && isVisible(node) && !node.closest("[data-ohara-banner]"))
          .sort((a, b) => a.textContent.length - b.textContent.length)[0];
        summary = el ? el.textContent.replace(/\s+/g, " ").trim().slice(0, 240) : "";
        return Boolean(summary);
      }, 15000);
      const failed = /([1-9]\d*)\s*registros? con error/i.exec(summary);
      plainBanner(
        failed ? "Ohara · revisa la pestaña «Importación fallida»" : "Ohara · guías cargadas en J&T",
        [
          summary || "J&T no dijo cuántas cargó: revisa la tabla.",
          "Revisa la tabla y da «Realizar pedido». Ohara no lo aprieta por ti.",
          "Al hacerlo, los números de guía llegan solos a Ohara.",
        ],
        failed ? "#f59e0b" : "#22c55e"
      );
    } catch (error) {
      const saved = downloadBatch(batch);
      plainBanner("Ohara · no pude subir el Excel", [
        String(error && error.message ? error.message : error),
        saved
          ? `Súbelo a mano: «Importar Excel» → primera plantilla. Quedó en Descargas (${batch.name}).`
          : "Descárgalo desde Ohara y súbelo a mano: «Importar Excel» → primera plantilla.",
      ], "#f59e0b");
    } finally {
      batchBusy = false;
    }
  }

  let batchCheckedFor = null;
  async function checkBatch() {
    if (!alive()) return;
    if (!/batchOrder/i.test(location.pathname + location.hash)) {
      batchCheckedFor = null;
      return;
    }
    if (batchCheckedFor === location.href || batchBusy) return;
    if (!buttonByText("Importar Excel")) return;
    batchCheckedFor = location.href;
    let batch = null;
    try {
      batch = await chrome.runtime.sendMessage({ type: "jt_batch_pending" });
    } catch (_) {
      return;
    }
    if (batch && batch.b64) importBatch(batch);
  }
  setInterval(checkBatch, 1000);

  // ─── Guías hechas → Ohara (0.9.0) ───────────────────────────────────────
  // Lee «Pedidos en línea» con la sesión de la página (la misma consulta que la
  // tabla; el token nunca sale de aquí) y manda SOLO los pedidos OHARA-<id>: número
  // de pedido, guía, horas y costo. Nada de direcciones ni teléfonos.

  const pad = (n) => String(n).padStart(2, "0");
  const stamp = (d, end) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${end ? "23:59:59" : "00:00:00"}`;

  function jtToken() {
    const raw = localStorage.getItem("YL_TOKEN");
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "string") return parsed;
      return (parsed && (parsed.value || parsed.token)) || raw;
    } catch (_) {
      return raw;
    }
  }

  async function readOharaOrders() {
    const token = jtToken();
    if (!token) return null;
    const end = new Date();
    const start = new Date(end.getTime() - 45 * 24 * 60 * 60 * 1000);
    const out = [];
    for (let page = 1; page <= 10; page += 1) {
      const body = {
        current: page,
        size: 100,
        waybillType: 2,
        date: [stamp(start), stamp(end, true)],
        startdate: stamp(start),
        enddate: stamp(end, true),
        codes: [],
        receiverMobilePhone: "",
        tabTypeCode: "all",
        isVip: true,
      };
      const res = await fetch("https://vipgw.jtjms-mx.com/vip/order/list", {
        method: "POST",
        headers: { "Content-Type": "application/json;charset=UTF-8", authToken: token, routeName: "order", language: "ES", timezone: "GMT-8" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!json || json.code !== 1) return out.length ? out : null;
      const records = (json.data && json.data.records) || [];
      for (const r of records) {
        if (typeof r.customerOrderId !== "string" || !/^OHARA-\d+$/i.test(r.customerOrderId.trim())) continue;
        out.push({
          customerOrderId: r.customerOrderId.trim(),
          waybillNo: r.waybillNo || r.waybillId || null,
          inputTime: r.inputTime || null,
          printTime: r.printTime || null,
          pickTime: r.pickTime || null,
          cancelTime: r.cancelTime || null,
          totalFreight: r.totalFreight ?? null,
        });
      }
      if (records.length < body.size) break;
    }
    return out;
  }

  // Una sola lectura a la vez: «Revisar J&T» durante la automática espera a esa (antes regresaba vacío).
  let syncing = null;
  function syncOrders() {
    if (!alive() || document.visibilityState === "prerender") return Promise.resolve(null);
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        const records = await readOharaOrders();
        if (!records) return { ok: false, error: "J&T no respondió: revisa que la sesión siga iniciada." };
        return await chrome.runtime.sendMessage({ type: "jt_orders", records });
      } catch (_) {
        return null;
      }
    })().finally(() => {
      syncing = null;
    });
    return syncing;
  }

  // Al cargar, cada 2 min y justo después de «Realizar pedido» (J&T tarda unos segundos en dar la guía).
  setTimeout(syncOrders, 4000);
  setInterval(syncOrders, 120_000);
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target && event.target.closest ? event.target.closest("button") : null;
      if (!button || !/realizar pedido|cancelar pedido|imprimir/i.test(button.textContent || "")) return;
      for (const ms of [3000, 10000, 25000, 60000]) setTimeout(syncOrders, ms);
    },
    true
  );
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== "jt_sync_now") return false;
    syncOrders().then((res) => sendResponse(res || { ok: false, error: "No pude leer J&T (¿sesión iniciada?)" }));
    return true;
  });
})();
