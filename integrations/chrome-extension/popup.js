const DEFAULTS = { baseUrl: "https://www.oharatcg.com", key: "", enabled: true };
const $ = (id) => document.getElementById(id);

const fmt = (ms) => (ms ? new Date(ms).toLocaleTimeString() : "—");

function line(cls, text) {
  const span = document.createElement("span");
  if (cls) span.className = cls;
  span.textContent = text;
  $("status").appendChild(span);
}

function renderStatus(status = {}, note) {
  $("status").innerHTML = "";
  const ok = status.lastOkAt && (!status.lastErrorAt || status.lastOkAt > status.lastErrorAt);
  const tabs = Array.isArray(status.tabs) ? status.tabs : [];

  if (note) line(note.ok ? "ok" : "err", note.text);

  if (tabs.length === 0) {
    line("warn", "● No hay pestaña del broadcast abierta");
  } else if (ok) {
    line("ok", "● Leyendo y enviando a Ohara");
  } else if (status.lastErrorAt) {
    line("err", `● Error: ${status.lastError}`);
  } else {
    line("", "● Conectando…");
  }

  for (const tab of tabs) {
    let text = `Live ${tab.liveId.slice(0, 10)}…: ${tab.count} pestaña${tab.count > 1 ? "s" : ""}`;
    if (tab.count > 1) text += " (duplicados se eliminan)";
    if (tab.discarded) text += ` · ${tab.discarded} dormida — recárgala`;
    line(tab.discarded ? "err" : "", text);
  }
  if (tabs.length > 1) line("warn", "Hay varios lives abiertos a la vez.");

  line("", `Último envío OK: ${fmt(status.lastOkAt)}`);
  line(
    "",
    status.lastOrderListAt
      ? `Lista de órdenes: ${status.orderListCount ?? 0} · leída ${fmt(status.lastOrderListAt)}`
      : "Lista de órdenes: aún no leída (se lee sola cada ~2 min)"
  );
  if (status.lastStockAt) line("", `Stock de productos: ${status.stockCount ?? 0} · enviado ${fmt(status.lastStockAt)}`);
  if (status.lastShippingAt) line("", `Direcciones (Ready to ship): ${status.shippingCount ?? 0} · enviadas ${fmt(status.lastShippingAt)}`);
  if (status.lastOrderExportAt) line("", `Export de órdenes (teléfonos): ${status.orderExportRows ?? 0} filas, ${status.orderExportNew ?? 0} nuevas · ${fmt(status.lastOrderExportAt)}`);
  if (status.orderExportError && (status.orderExportErrorAt || 0) > (status.lastOrderExportAt || 0)) line("warn", `Export de órdenes: ${status.orderExportError}`);
  if (status.tiktokCheckAt && status.tiktokLive !== null && status.tiktokLive !== undefined) line("", `TikTok @${status.tiktokUser || "?"}: ${status.tiktokLive ? "EN VIVO · Ohara guardando el chat" : "no estás en vivo"} · ${fmt(status.tiktokCheckAt)}`);
  if (status.tiktokCaptureAt) line("", `TikTok Shop (aprender): ${status.tiktokCaptured ?? 0} respuestas guardadas · ${fmt(status.tiktokCaptureAt)}`);
  if (status.tiktokError && (status.tiktokErrorAt || 0) > Math.max(status.tiktokCheckAt && status.tiktokLive != null ? status.tiktokCheckAt : 0, status.tiktokCaptureAt || 0)) line("warn", `TikTok: ${status.tiktokError}`);
  if (status.lastStatsAt) line("", `Números de los lives: ${status.statsSent ?? 0} enviados · ${fmt(status.lastStatsAt)}`);
  if (status.lastBalanceAt) line("", `Saldo (Payout): ${status.balanceRows ?? 0} movimientos, ${status.balanceNew ?? 0} nuevos · ${fmt(status.lastBalanceAt)}`);
  if (status.lastJtSyncAt) line("", `Guías de J&T (OHARA-…): ${status.jtSyncCount ?? 0} · leídas ${fmt(status.lastJtSyncAt)}`);
  if (status.queue) line("warn", `Pendientes por enviar: ${status.queue}`);
  line("", `Compras: ${status.ordersFound || 0} · Votos: ${status.votesFound || 0} · v${status.version || "?"}`);
}

function load() {
  chrome.storage.local.get({ ...DEFAULTS, status: {} }, (cfg) => {
    $("baseUrl").value = cfg.baseUrl;
    $("key").value = cfg.key;
    $("enabled").checked = cfg.enabled;
    $("panel").href = `${cfg.baseUrl.replace(/\/+$/, "")}/studio/en-vivo`;
    renderStatus(cfg.status);
  });
}

function save(callback) {
  const baseUrl = $("baseUrl").value.trim().replace(/\/+$/, "") || DEFAULTS.baseUrl;
  chrome.storage.local.set({ baseUrl, key: $("key").value.trim(), enabled: $("enabled").checked }, () => {
    $("panel").href = `${baseUrl}/studio/en-vivo`;
    callback?.();
  });
}

$("save").addEventListener("click", () =>
  save(() => chrome.storage.local.get({ status: {} }, ({ status }) => renderStatus(status, { ok: true, text: "Guardado ✓" })))
);

$("test").addEventListener("click", () =>
  save(() =>
    chrome.runtime.sendMessage({ type: "test" }, (res) =>
      chrome.storage.local.get({ status: {} }, ({ status }) =>
        renderStatus(
          status,
          res?.ok ? { ok: true, text: "Conexión OK ✓ (la llave es válida)" } : { ok: false, text: `No conecta: ${res?.error || "sin respuesta"}` }
        )
      )
    )
  )
);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.status) renderStatus(changes.status.newValue);
});

load();
