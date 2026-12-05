const DEFAULTS = { baseUrl: "https://www.oharatcg.com", key: "", enabled: true, domFallback: false };
const $ = (id) => document.getElementById(id);

const fmt = (ms) => (ms ? new Date(ms).toLocaleTimeString() : "—");

function renderStatus(status = {}, note) {
  const ok = status.lastOkAt && (!status.lastErrorAt || status.lastOkAt > status.lastErrorAt);
  $("status").innerHTML = "";
  const lines = [
    note ? [note.ok ? "ok" : "err", note.text] : null,
    [ok ? "ok" : status.lastErrorAt ? "err" : "", ok ? "● Enviando a Ohara" : status.lastErrorAt ? `● Error: ${status.lastError}` : "● Sin actividad todavía"],
    ["", `Último envío OK: ${fmt(status.lastOkAt)}`],
    ["", `Live: ${status.liveId || "—"}`],
    ["", `Frames enviados: ${status.framesSent || 0} · Compras: ${status.ordersFound || 0} · Votos: ${status.votesFound || 0}`],
  ].filter(Boolean);
  for (const [cls, text] of lines) {
    const span = document.createElement("span");
    if (cls) span.className = cls;
    span.textContent = text;
    $("status").appendChild(span);
  }
}

function load() {
  chrome.storage.local.get({ ...DEFAULTS, status: {} }, (cfg) => {
    $("baseUrl").value = cfg.baseUrl;
    $("key").value = cfg.key;
    $("enabled").checked = cfg.enabled;
    $("domFallback").checked = cfg.domFallback;
    $("panel").href = `${cfg.baseUrl.replace(/\/+$/, "")}/admin/live-stream`;
    renderStatus(cfg.status);
  });
}

function save(callback) {
  const baseUrl = $("baseUrl").value.trim().replace(/\/+$/, "") || DEFAULTS.baseUrl;
  chrome.storage.local.set(
    { baseUrl, key: $("key").value.trim(), enabled: $("enabled").checked, domFallback: $("domFallback").checked },
    () => {
      $("panel").href = `${baseUrl}/admin/live-stream`;
      callback?.();
    }
  );
}

$("save").addEventListener("click", () =>
  save(() => chrome.storage.local.get({ status: {} }, ({ status }) => renderStatus(status, { ok: true, text: "Guardado ✓" })))
);

$("test").addEventListener("click", () =>
  save(() =>
    chrome.runtime.sendMessage({ type: "test" }, (res) =>
      chrome.storage.local.get({ status: {} }, ({ status }) =>
        renderStatus(status, res?.ok ? { ok: true, text: "Conexión OK ✓ (la llave es válida)" } : { ok: false, text: `No conecta: ${res?.error || "sin respuesta"}` })
      )
    )
  )
);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.status) renderStatus(changes.status.newValue);
});

load();
