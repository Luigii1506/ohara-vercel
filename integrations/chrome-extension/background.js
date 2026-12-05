/*
 * Ohara Live — service worker. Hace los POST a Ohara (el content script no
 * puede por CORS) y guarda el estado para el popup y el badge.
 *
 * Config (chrome.storage.local): baseUrl, key, enabled (true), domFallback (false).
 */

const DEFAULTS = { baseUrl: "https://www.oharatcg.com", key: "", enabled: true, domFallback: false };

const getConfig = () =>
  new Promise((resolve) => chrome.storage.local.get(DEFAULTS, (cfg) => resolve({ ...DEFAULTS, ...cfg })));

const endpoint = (baseUrl) => `${String(baseUrl).replace(/\/+$/, "")}/api/live/stream/ingest`;

async function setStatus(patch) {
  const { status = {} } = await chrome.storage.local.get("status");
  const next = { ...status, ...patch };
  await chrome.storage.local.set({ status: next });
  const ok = next.lastOkAt && (!next.lastErrorAt || next.lastOkAt > next.lastErrorAt);
  chrome.action.setBadgeText({ text: ok ? "ON" : next.lastErrorAt ? "ERR" : "" });
  chrome.action.setBadgeBackgroundColor({ color: ok ? "#16a34a" : "#dc2626" });
}

async function ingest(payload) {
  const cfg = await getConfig();
  if (!cfg.enabled) return { ok: false, disabled: true, error: "Extensión apagada" };
  if (!cfg.baseUrl || !cfg.key) return { ok: false, disabled: true, error: "Falta URL o llave" };

  try {
    const res = await fetch(endpoint(cfg.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = json.error || `HTTP ${res.status}`;
      await setStatus({ lastErrorAt: Date.now(), lastError: error });
      // 401/503 = mal configurado: no tiene caso reintentar el mismo lote.
      return { ok: false, disabled: res.status === 401 || res.status === 503, error };
    }
    const { status = {} } = await chrome.storage.local.get("status");
    await setStatus({
      lastOkAt: Date.now(),
      liveId: payload.liveId,
      framesSent: (status.framesSent || 0) + (payload.frames?.length || 0),
      ordersFound: (status.ordersFound || 0) + (json.orders || 0),
      votesFound: (status.votesFound || 0) + (json.votes || 0),
    });
    return { ok: true, ...json };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await setStatus({ lastErrorAt: Date.now(), lastError: message });
    return { ok: false, error: message };
  }
}

async function testConnection() {
  const cfg = await getConfig();
  if (!cfg.baseUrl || !cfg.key) return { ok: false, error: "Falta URL o llave" };
  try {
    const res = await fetch(endpoint(cfg.baseUrl), { headers: { Authorization: `Bearer ${cfg.key}` } });
    const json = await res.json().catch(() => ({}));
    return res.ok ? { ok: true } : { ok: false, error: json.error || `HTTP ${res.status}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "ingest") {
    ingest(message.payload).then(sendResponse);
    return true; // respuesta asíncrona
  }
  if (message?.type === "test") {
    testConnection().then(sendResponse);
    return true;
  }
  return false;
});
