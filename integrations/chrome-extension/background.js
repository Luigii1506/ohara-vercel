/*
 * Ohara Live — service worker.
 *
 * Recibe cada frame de las pestañas del broadcast y lo manda a Ohara:
 * - Dedupe entre pestañas: si el mismo live está abierto en 2 pestañas, el
 *   mismo frame llega 2 veces; solo se manda una (hash, ventana de 60 s). El
 *   servidor además es idempotente (otras computadoras, reintentos).
 * - Cola persistente (chrome.storage.session): si el service worker se
 *   reinicia o se cae internet, no se pierde lo pendiente.
 * - Lotes de máx. ~512 KB, reintentos con espera creciente (1 s → 30 s).
 * - Latido cada 30 s con chrome.alarms (no depende de los timers de la
 *   pestaña, que Chrome congela en segundo plano): cuenta pestañas abiertas
 *   por live, marca las pestañas como no descartables (ahorro de memoria) y
 *   avisa a Ohara que se sigue leyendo.
 * - Al instalar/actualizar, se reinyecta en las pestañas ya abiertas.
 * - La lista de órdenes del live (inject.js la lee cada ~2 min) va en la misma
 *   cola como frame "orders": Ohara crea las órdenes que falten.
 * - Repeticiones (link del video de cada live pasado, inject.js lo lee en el
 *   portal): pendientes en storage.local, se mandan aparte y se reintentan en
 *   cada latido.
 *
 * Config (chrome.storage.local): baseUrl, key, enabled.
 */

const VERSION = chrome.runtime.getManifest().version;
const PLATFORM = "palmstreet";
const BROADCAST_URLS = ["https://seller.palmstreet.com/seller/broadcast*"];
const DEFAULTS = { baseUrl: "https://www.oharatcg.com", key: "", enabled: true };

const MAX_QUEUE = 3000;
const MAX_BATCH_BYTES = 512 * 1024;
const DEDUPE_WINDOW_MS = 60_000;
const FLUSH_DELAY_MS = 300;
const MAX_BACKOFF_MS = 30_000;
const AUTH_ERROR_RETRY_MS = 60_000;

let queue = []; // [{ liveId, frame: { type, t, data } }]
let queueLoaded = false;
const seen = new Map(); // hash → timestamp
let flushTimer = null;
let persistTimer = null;
let inflight = false;
let retryCount = 0;
let retryAt = 0;
const stats = { framesIn: 0, framesDuplicated: 0, framesSent: 0, sendErrors: 0, droppedFull: 0 };

// ── Config y estado ──────────────────────────────────────────────────────

const getConfig = () =>
  new Promise((resolve) => chrome.storage.local.get(DEFAULTS, (cfg) => resolve({ ...DEFAULTS, ...cfg })));

const endpoint = (baseUrl) => `${String(baseUrl).replace(/\/+$/, "")}/api/live/stream/ingest`;

async function setStatus(patch) {
  const { status = {} } = await chrome.storage.local.get("status");
  const next = { ...status, ...patch, queue: queue.length, version: VERSION };
  await chrome.storage.local.set({ status: next });
  const ok = next.lastOkAt && (!next.lastErrorAt || next.lastOkAt > next.lastErrorAt);
  const reading = (next.tabs || []).length > 0;
  chrome.action.setBadgeText({ text: !reading ? "" : ok ? "ON" : next.lastErrorAt ? "ERR" : "…" });
  chrome.action.setBadgeBackgroundColor({ color: ok ? "#16a34a" : "#dc2626" });
}

// ── Cola persistente ─────────────────────────────────────────────────────

async function ensureQueueLoaded() {
  if (queueLoaded) return;
  queueLoaded = true;
  try {
    const { queue: saved = [] } = await chrome.storage.session.get("queue");
    if (Array.isArray(saved) && saved.length) queue = saved.concat(queue).slice(-MAX_QUEUE);
  } catch (_) {}
}

function persistQueueSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    chrome.storage.session.set({ queue: queue.slice(-MAX_QUEUE) }).catch(() => {});
  }, 500);
}

async function hashOf(text) {
  const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes).slice(0, 10), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function enqueue(liveId, frame) {
  await ensureQueueLoaded();
  stats.framesIn += 1;
  const key = await hashOf(`${liveId}|${frame.type}|${typeof frame.data === "string" ? frame.data : JSON.stringify(frame.data)}`);
  const now = Date.now();
  if (frame.type === "ws") {
    const prev = seen.get(key);
    if (prev && now - prev < DEDUPE_WINDOW_MS) {
      stats.framesDuplicated += 1; // mismo frame desde otra pestaña
      return;
    }
    seen.set(key, now);
    if (seen.size > 3000) {
      for (const [k, t] of seen) if (now - t > DEDUPE_WINDOW_MS) seen.delete(k);
    }
  }
  queue.push({ liveId, frame });
  if (queue.length > MAX_QUEUE) {
    stats.droppedFull += queue.length - MAX_QUEUE;
    queue = queue.slice(-MAX_QUEUE);
  }
  persistQueueSoon();
  scheduleFlush(FLUSH_DELAY_MS);
}

function scheduleFlush(delay) {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
  }, Math.max(0, delay));
}

/** Arma un lote del mismo live, en orden, hasta MAX_BATCH_BYTES. */
function takeBatch() {
  if (!queue.length) return null;
  const liveId = queue[0].liveId;
  const items = [];
  let bytes = 0;
  for (const item of queue) {
    if (item.liveId !== liveId) continue;
    const size = JSON.stringify(item.frame).length;
    if (items.length && bytes + size > MAX_BATCH_BYTES) break;
    items.push(item);
    bytes += size;
    if (items.length >= 400) break;
  }
  return { liveId, items };
}

async function post(payload) {
  const cfg = await getConfig();
  if (!cfg.enabled) return { ok: false, paused: true, error: "Extensión apagada" };
  if (!cfg.baseUrl || !cfg.key) return { ok: false, paused: true, error: "Falta URL o llave" };
  try {
    const res = await fetch(endpoint(cfg.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ platform: PLATFORM, extVersion: VERSION, stats, ...payload }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, json };
    return { ok: false, status: res.status, error: json.error || `HTTP ${res.status}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function flush() {
  await ensureQueueLoaded();
  if (inflight || !queue.length) return;
  const wait = retryAt - Date.now();
  if (wait > 0) return scheduleFlush(wait);

  const batch = takeBatch();
  if (!batch) return;
  inflight = true;
  const result = await post({ liveId: batch.liveId, frames: batch.items.map((item) => item.frame) });
  inflight = false;

  if (result.ok) {
    const sent = new Set(batch.items);
    queue = queue.filter((item) => !sent.has(item));
    stats.framesSent += batch.items.length;
    retryCount = 0;
    retryAt = 0;
    const { status = {} } = await chrome.storage.local.get("status");
    await setStatus({
      lastOkAt: Date.now(),
      lastError: null,
      ordersFound: (status.ordersFound || 0) + (result.json.orders || 0),
      votesFound: (status.votesFound || 0) + (result.json.votes || 0),
    });
    persistQueueSoon();
    if (queue.length) scheduleFlush(0);
    chatReady(batch.liveId).catch(() => {});
    return;
  }

  stats.sendErrors += 1;
  if (result.status === 400 || result.status === 413) {
    // Lote inválido: descartarlo para no trabar la cola para siempre.
    const bad = new Set(batch.items);
    queue = queue.filter((item) => !bad.has(item));
    persistQueueSoon();
  }
  if (result.paused || result.status === 401 || result.status === 503) {
    retryAt = Date.now() + AUTH_ERROR_RETRY_MS; // mal configurado: reintento lento
  } else {
    retryCount += 1;
    retryAt = Date.now() + Math.min(MAX_BACKOFF_MS, 1000 * 2 ** retryCount);
  }
  await setStatus({ lastErrorAt: Date.now(), lastError: result.error });
  scheduleFlush(retryAt - Date.now());
}

/** Ohara ya guardó lo nuevo de este live: el chat junto (ps-chat.js) lo pide en ese momento, sin esperar su vuelta. */
async function chatReady(liveId) {
  for (const tab of await broadcastTabs()) {
    if (liveIdFromUrl(tab.url) === liveId) chrome.tabs.sendMessage(tab.id, { type: "chat_ready", liveId }).catch(() => {});
  }
}

// ── Pestañas del broadcast y latido ──────────────────────────────────────

const liveIdFromUrl = (url) => {
  try {
    const u = new URL(url);
    const id = u.pathname.includes("/broadcast") ? u.searchParams.get("live_id") : null;
    return id && /^[A-Za-z0-9_-]{1,120}$/.test(id) ? id : null;
  } catch (_) {
    return null;
  }
};

async function broadcastTabs() {
  try {
    return await chrome.tabs.query({ url: BROADCAST_URLS });
  } catch (_) {
    return [];
  }
}

let heartbeatRunning = false;
async function heartbeat() {
  if (heartbeatRunning) return;
  heartbeatRunning = true;
  try {
    const tabs = await broadcastTabs();
    const byLive = new Map();
    for (const tab of tabs) {
      const liveId = liveIdFromUrl(tab.url);
      if (!liveId) continue;
      const entry = byLive.get(liveId) || { liveId, count: 0, discarded: 0 };
      entry.count += 1;
      if (tab.discarded) entry.discarded += 1;
      byLive.set(liveId, entry);
      // Que el ahorro de memoria de Chrome no duerma la pestaña del live.
      if (tab.autoDiscardable !== false) chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {});
    }
    await setStatus({ tabs: [...byLive.values()] });
    for (const entry of byLive.values()) {
      const result = await post({ liveId: entry.liveId, frames: [], tabs: { count: entry.count, discarded: entry.discarded } });
      if (result.ok) await setStatus({ lastOkAt: Date.now() });
      else await setStatus({ lastErrorAt: Date.now(), lastError: result.error });
    }
    flush();
    flushRecordings();
    flushStock();
    flushShowStats();
    flushBalance();
  } finally {
    heartbeatRunning = false;
  }
}

async function ensureAlarm() {
  const existing = await chrome.alarms.get("heartbeat");
  if (!existing) chrome.alarms.create("heartbeat", { periodInMinutes: 0.5 });
}

/** Tras instalar/actualizar: engancharse a las pestañas que ya estaban abiertas. */
async function reinjectOpenTabs() {
  for (const tab of await broadcastTabs()) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["inject.js"], world: "MAIN" });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js", "ps-relay.js", "ps-chat.js", "ps-obs.js"] });
    } catch (_) {
      // pestaña dormida o sin permiso: se engancha al recargarla
    }
  }
}

async function injectJtScript(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["jt-fill.js"] });
    return true;
  } catch (_) {
    return false; // pestaña dormida o en otra página: se engancha al recargarla
  }
}

// Pestañas de TikTok ya abiertas al instalar/actualizar: aviso y «modo aprender» sin recargar (el hook solo ve lo
// que la página pida de aquí en adelante).
async function reinjectTikTokTabs() {
  const manifest = chrome.runtime.getManifest();
  const hook = manifest.content_scripts.find((c) => c.js.includes("tiktok-hook.js"));
  const relay = manifest.content_scripts.find((c) => c.js.includes("tiktok-content.js"));
  if (!hook || !relay) return;
  const hookTabs = new Set((await chrome.tabs.query({ url: hook.matches })).map((tab) => tab.id));
  for (const tab of await chrome.tabs.query({ url: relay.matches })) {
    try {
      if (hookTabs.has(tab.id)) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["tiktok-hook.js"], world: "MAIN" });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["tiktok-content.js"] });
    } catch (_) {
      // pestaña dormida o sin permiso: se engancha al recargarla
    }
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureAlarm();
  await reinjectOpenTabs();
  for (const tab of await chrome.tabs.query({ url: "https://vip.jtjms-mx.com/*" })) await injectJtScript(tab.id);
  await reinjectTikTokTabs();
  heartbeat();
});
chrome.runtime.onStartup.addListener(ensureAlarm);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "heartbeat") {
    heartbeat();
    ttLiveTick().catch(() => {});
    relayEnsure().catch(() => {});
  }
});
ensureAlarm();

// ── Guías de J&T ─────────────────────────────────────────────────────────
// El panel de Envíos (ohara-page.js) manda la guía; se guarda en
// chrome.storage.session (memoria, se borra al cerrar Chrome) unos minutos y se
// abre J&T. jt-fill.js la pide al cargar /singleOrder (también después de
// iniciar sesión) y la llena. Se entrega una sola vez.
const JT_ORIGIN = "https://vip.jtjms-mx.com";
const JT_ORDER_URL = `${JT_ORIGIN}/singleOrder`;
const JT_PENDING_TTL_MS = 15 * 60_000;
// /admin y Ohara Studio (/studio, desde la 0.8.0: ahí viven Pedidos y Envíos).
const OHARA_ADMIN_RE = /^(https:\/\/(www\.)?oharatcg\.com|https:\/\/[^/]+\.vercel\.app|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)\/(admin|studio)\//;

const isOharaAdmin = (sender) => Boolean(sender && sender.url && OHARA_ADMIN_RE.test(sender.url));

async function openJtWithGuide(payload) {
  await chrome.storage.session.set({ jtPending: { payload, at: Date.now() } });
  const tabs = await chrome.tabs.query({ url: `${JT_ORIGIN}/*` });
  const reuse = tabs.find((tab) => tab.url && tab.url.includes("singleOrder")) || tabs[0];
  if (reuse && reuse.id) {
    await chrome.tabs.update(reuse.id, { url: JT_ORDER_URL, active: true });
    if (reuse.windowId) await chrome.windows.update(reuse.windowId, { focused: true }).catch(() => {});
  } else {
    await chrome.tabs.create({ url: JT_ORDER_URL, active: true });
  }
}

async function takePendingGuide() {
  const { jtPending } = await chrome.storage.session.get("jtPending");
  if (!jtPending || Date.now() - jtPending.at > JT_PENDING_TTL_MS) return null;
  await chrome.storage.session.remove("jtPending");
  return jtPending.payload;
}

// ── Pedido múltiple (0.9.0): Excel de Ohara → /batchOrder ─────────────────
// El .xls viaja en memoria (storage.session) y jt-fill.js lo sube a «Importar Excel».
const JT_BATCH_URL = `${JT_ORIGIN}/batchOrder`;

async function openJtWithBatch(batch) {
  await chrome.storage.session.set({ jtBatch: { ...batch, at: Date.now() } });
  const tabs = await chrome.tabs.query({ url: `${JT_ORIGIN}/*` });
  const reuse = tabs.find((tab) => tab.url && tab.url.includes("batchOrder")) || tabs[0];
  if (reuse && reuse.id) {
    await chrome.tabs.update(reuse.id, { url: JT_BATCH_URL, active: true });
    if (reuse.windowId) await chrome.windows.update(reuse.windowId, { focused: true }).catch(() => {});
  } else {
    await chrome.tabs.create({ url: JT_BATCH_URL, active: true });
  }
}

async function takePendingBatch() {
  const { jtBatch } = await chrome.storage.session.get("jtBatch");
  if (!jtBatch || Date.now() - jtBatch.at > JT_PENDING_TTL_MS) return null;
  await chrome.storage.session.remove("jtBatch");
  return jtBatch;
}

// ── Guías hechas en J&T → Ohara (0.9.0) ─────────────────────────────────────
// jt-fill.js lee «Pedidos en línea» y manda solo los OHARA-<id> (pedido, guía,
// horas, costo). Se manda si cambió algo o cada 30 min.
const JT_RESEND_MS = 30 * 60_000;

async function sendJtOrders(records, force) {
  const sig = JSON.stringify(records);
  const { jtOrdersSent } = await chrome.storage.session.get("jtOrdersSent");
  if (!force && jtOrdersSent && jtOrdersSent.sig === sig && Date.now() - jtOrdersSent.at < JT_RESEND_MS) {
    return { ok: true, unchanged: true, count: records.length };
  }
  const result = await post({ jtOrders: { records } });
  if (result.ok) {
    await chrome.storage.session.set({ jtOrdersSent: { sig, at: Date.now() } });
    await setStatus({ lastJtSyncAt: Date.now(), jtSyncCount: records.length }).catch(() => {});
    return { ok: true, count: records.length, ...(result.json && result.json.jtOrders ? result.json.jtOrders : {}) };
  }
  return { ok: false, error: result.error || "No se pudo mandar a Ohara" };
}

/** «Revisar J&T ahora» desde Ohara: le pide a una pestaña de J&T abierta que lea sus pedidos. */
async function syncJtNow() {
  const tabs = await chrome.tabs.query({ url: `${JT_ORIGIN}/*` });
  if (!tabs.length) return { ok: false, error: "Abre J&T (vip.jtjms-mx.com) con tu sesión y vuelve a intentar." };
  await chrome.storage.session.remove("jtOrdersSent");
  let lastError = null;
  for (const tab of tabs) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await chrome.tabs.sendMessage(tab.id, { type: "jt_sync_now" });
        if (res && res.ok) return res;
        if (res && res.error) lastError = res.error;
        break;
      } catch (_) {
        // Pestaña abierta antes de actualizar la extensión (script huérfano): inyectarlo y reintentar.
        if (attempt || !(await injectJtScript(tab.id))) break;
      }
    }
  }
  return { ok: false, error: lastError || "No pude leer J&T: recarga su pestaña y revisa que la sesión siga iniciada." };
}

// ── Repeticiones: pendientes en storage hasta que Ohara las recibe ─────────
async function queueRecording(message) {
  const { recPending = [] } = await chrome.storage.local.get("recPending");
  const item = { url: message.url, title: message.title || null, startedAt: message.startedAt || null, endedAt: message.endedAt || null };
  const next = recPending.filter((r) => r.url !== item.url).concat(item).slice(-200);
  await chrome.storage.local.set({ recPending: next });
  flushRecordings();
}

let recFlushing = false;
async function flushRecordings() {
  if (recFlushing) return;
  recFlushing = true;
  try {
    const { recPending = [] } = await chrome.storage.local.get("recPending");
    if (!recPending.length) return;
    const batch = recPending.slice(0, 50);
    const result = await post({ recordings: batch });
    if (!result.ok) return; // se reintenta en el siguiente latido
    const sent = new Set(batch.map((r) => r.url));
    const { recPending: now = [] } = await chrome.storage.local.get("recPending");
    await chrome.storage.local.set({ recPending: now.filter((r) => !sent.has(r.url)) });
    await setStatus({ lastRecordingAt: Date.now(), recordingsSent: ((await chrome.storage.local.get("status")).status?.recordingsSent || 0) + batch.length });
  } finally {
    recFlushing = false;
  }
}

// ── Números de cada live: pendientes en storage (uno por live) hasta que Ohara los recibe ──
async function queueShowStats(message) {
  const { statsPending = [] } = await chrome.storage.local.get("statsPending");
  const item = {
    liveId: message.liveId,
    title: message.title || null,
    startedAt: message.startedAt || null,
    endedAt: message.endedAt || null,
    isLive: message.isLive === true,
    stats: message.stats,
    money: message.money,
  };
  const next = statsPending.filter((r) => r.liveId !== item.liveId).concat(item).slice(-200);
  await chrome.storage.local.set({ statsPending: next });
  flushShowStats();
}

let statsFlushing = false;
async function flushShowStats() {
  if (statsFlushing) return;
  statsFlushing = true;
  try {
    const { statsPending = [] } = await chrome.storage.local.get("statsPending");
    if (!statsPending.length) return;
    const batch = statsPending.slice(0, 50);
    const result = await post({ showStats: batch });
    if (!result.ok) return; // se reintenta en el siguiente latido
    const sent = new Map(batch.map((r) => [r.liveId, r]));
    const { statsPending: now = [] } = await chrome.storage.local.get("statsPending");
    // Solo se quita si no llegó una lectura más nueva del mismo live mientras se mandaba.
    await chrome.storage.local.set({ statsPending: now.filter((r) => JSON.stringify(r) !== JSON.stringify(sent.get(r.liveId))) });
    await setStatus({ lastStatsAt: Date.now(), statsSent: ((await chrome.storage.local.get("status")).status?.statsSent || 0) + batch.length });
  } finally {
    statsFlushing = false;
  }
}

// ── Historial del saldo: solo la lectura más reciente, hasta que Ohara la recibe ──
async function queueBalance(data) {
  await chrome.storage.local.set({ balancePending: { at: Date.now(), data } });
  flushBalance();
}

let balanceFlushing = false;
async function flushBalance() {
  if (balanceFlushing) return;
  balanceFlushing = true;
  try {
    const { balancePending } = await chrome.storage.local.get("balancePending");
    if (!balancePending) return;
    const result = await post({ balance: balancePending.data });
    if (!result.ok) return; // se reintenta en el siguiente latido
    const { balancePending: now } = await chrome.storage.local.get("balancePending");
    if (now && now.at === balancePending.at) await chrome.storage.local.remove("balancePending");
    const report = result.json && result.json.balance ? result.json.balance : null;
    await setStatus({ lastBalanceAt: Date.now(), balanceRows: balancePending.data.rows.length, balanceNew: report ? report.created ?? 0 : 0 });
  } finally {
    balanceFlushing = false;
  }
}

// ── Stock de los productos: solo la lectura más reciente, hasta que Ohara la recibe ──
async function queueStock(data) {
  await chrome.storage.local.set({ stockPending: { at: Date.now(), data } });
  flushStock();
}

let stockFlushing = false;
async function flushStock() {
  if (stockFlushing) return;
  stockFlushing = true;
  try {
    const { stockPending } = await chrome.storage.local.get("stockPending");
    if (!stockPending) return;
    const result = await post({ stock: stockPending.data });
    if (!result.ok) return; // se reintenta en el siguiente latido
    const { stockPending: now } = await chrome.storage.local.get("stockPending");
    if (now && now.at === stockPending.at) await chrome.storage.local.remove("stockPending");
    const count = Array.isArray(stockPending.data.products) ? stockPending.data.products.length : 0;
    await setStatus({ lastStockAt: Date.now(), stockCount: count });
  } finally {
    stockFlushing = false;
  }
}

// ── Direcciones de «Ready to ship»: solo la lectura más reciente ──────────
async function queueShipping(data) {
  await chrome.storage.local.set({ shippingPending: { at: Date.now(), data } });
  flushShipping();
}

let shippingFlushing = false;
async function flushShipping() {
  if (shippingFlushing) return;
  shippingFlushing = true;
  try {
    const { shippingPending } = await chrome.storage.local.get("shippingPending");
    if (!shippingPending) return;
    const result = await post({ shippingAddresses: shippingPending.data });
    if (!result.ok) return; // se reintenta con la siguiente lectura
    const { shippingPending: now } = await chrome.storage.local.get("shippingPending");
    if (now && now.at === shippingPending.at) await chrome.storage.local.remove("shippingPending");
    const count = Array.isArray(shippingPending.data.buyers) ? shippingPending.data.buyers.length : 0;
    await setStatus({ lastShippingAt: Date.now(), shippingCount: count });
  } finally {
    shippingFlushing = false;
  }
}

// ── Export de órdenes (teléfonos + historial): el link firmado vence pronto, va directo ──
async function sendOrderExport(url) {
  const result = await post({ orderExport: { url } });
  const report = result.ok && result.json ? result.json.orderExport : null;
  await setStatus(
    report
      ? { lastOrderExportAt: Date.now(), orderExportRows: report.rows ?? 0, orderExportNew: report.created ?? 0, orderExportError: null }
      : { orderExportError: result.error || "No se pudo mandar", orderExportErrorAt: Date.now() }
  );
}

// ── TikTok (0.12.0, dueño 2026-12-24) ────────────────────────────────────────
// «Que todo sea automático, como Palmstreet»: el plugin le pregunta a TikTok cada minuto si tu cuenta está en vivo (la
// misma consulta que hace la página de TikTok, desde tu navegador: gratis, sin gastar Eulerstream). En cuanto empiezas
// avisa a Ohara (`{ tiktokLive }`) y el worker se conecta y guarda el chat. Tu @ lo da Ohara (Studio → Ajustes →
// TikTok, «Conectar sola»). Además manda lo que tiktok-hook.js copió y limpió en TikTok Shop («modo aprender»).
const TT_HOST_RE = /^(seller(-[a-z]{2})?\.tiktok\.com|seller\.tiktokglobalshop\.com|seller\.tiktokshop\.com|shop\.tiktok\.com|livecenter\.tiktok\.com|www\.tiktok\.com)$/;
const TT_CHECK_EVERY_MS = 60_000;
const TT_CONFIG_EVERY_MS = 15 * 60_000;
// Mientras está en vivo se repite el aviso (el worker no hace nada si ya está conectado; si se cayó, se reconecta).
const TT_LIVE_REPEAT_MS = 2 * 60_000;
const TT_FLUSH_MS = 5_000;
const TT_MAX_QUEUE = 60;
let ttQueue = [];
let ttTimer = null;
const ttSent = new Set();
let ttChecking = false;

function isTikTokPage(sender) {
  try {
    return TT_HOST_RE.test(new URL(sender.url).hostname);
  } catch (_) {
    return false;
  }
}

/** Tu @ de TikTok y si «Conectar sola» está prendido (lo dice Ohara; se pide cada 15 min). */
async function ttConfig() {
  const { ttCfg } = await chrome.storage.local.get("ttCfg");
  if (ttCfg && Date.now() - ttCfg.at < TT_CONFIG_EVERY_MS) return ttCfg;
  const cfg = await getConfig();
  if (!cfg.enabled || !cfg.baseUrl || !cfg.key) return ttCfg || null;
  try {
    const res = await fetch(endpoint(cfg.baseUrl), { headers: { Authorization: `Bearer ${cfg.key}` } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return ttCfg || null;
    const next = { at: Date.now(), username: (json.tiktok && json.tiktok.username) || null, watch: Boolean(json.tiktok && json.tiktok.watch) };
    await chrome.storage.local.set({ ttCfg: next });
    return next;
  } catch (_) {
    return ttCfg || null;
  }
}

/**
 * ¿Está en vivo? `www.tiktok.com/api-live/user/room` (la que usa la página del perfil). liveRoom.status 2 = en vivo.
 * Regresa { live, roomId } o { error }.
 */
async function ttIsLive(username) {
  const params = new URLSearchParams({ aid: "1988", app_name: "tiktok_web", device_platform: "web_pc", sourceType: "54", uniqueId: username });
  try {
    const res = await fetch(`https://www.tiktok.com/api-live/user/room/?${params}`, { credentials: "include" });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_) {}
    if (!res.ok || !json) return { error: `TikTok respondió ${res.status}${json ? "" : " sin datos"}` };
    const data = json.data || {};
    const status = Number((data.liveRoom && data.liveRoom.status) ?? (data.user && data.user.status));
    const roomId = String((data.user && data.user.roomId) || (data.liveRoom && data.liveRoom.roomId) || "") || null;
    if (!Number.isFinite(status)) {
      // Cuenta sin live o no encontrada: TikTok manda statusCode ≠ 0 sin datos del cuarto.
      if (json.statusCode !== undefined && json.statusCode !== 0) return { live: false, roomId: null };
      return { error: "TikTok no dijo si estás en vivo" };
    }
    return { live: status === 2, roomId: roomId && roomId !== "0" ? roomId : null };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** Cada minuto (desde el latido): si empezaste tu live de TikTok, avisar a Ohara. */
async function ttLiveTick() {
  if (ttChecking) return;
  const { ttLive = {} } = await chrome.storage.session.get("ttLive");
  if (Date.now() - (ttLive.checkedAt || 0) < TT_CHECK_EVERY_MS) return;
  ttChecking = true;
  try {
    const cfg = await ttConfig();
    if (!cfg || !cfg.watch || !cfg.username) return;
    const result = await ttIsLive(cfg.username);
    const next = { ...ttLive, checkedAt: Date.now() };
    if (result.error) {
      next.error = result.error;
      await chrome.storage.session.set({ ttLive: next });
      await setStatus({ tiktokCheckAt: Date.now(), tiktokLive: null, tiktokError: result.error, tiktokErrorAt: Date.now() });
      return;
    }
    next.error = null;
    const started = result.live && !ttLive.live;
    if (result.live && (started || Date.now() - (ttLive.notifiedAt || 0) >= TT_LIVE_REPEAT_MS)) {
      const sent = await post({ tiktokLive: { username: cfg.username, roomId: result.roomId } });
      if (sent.ok) next.notifiedAt = Date.now();
    }
    next.live = result.live;
    await chrome.storage.session.set({ ttLive: next });
    await setStatus({ tiktokCheckAt: Date.now(), tiktokLive: result.live, tiktokUser: cfg.username, tiktokError: null });
  } finally {
    ttChecking = false;
  }
}

function ttHash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return `${text.length}:${h}`;
}

function ttQueueCapture(item) {
  let text;
  try {
    text = JSON.stringify(item);
  } catch (_) {
    return;
  }
  if (!text || text.length > 60_000) return;
  const key = ttHash(String(item.url) + JSON.stringify(item.data));
  if (ttSent.has(key)) return;
  ttSent.add(key);
  if (ttSent.size > 2000) ttSent.clear();
  ttQueue.push(item);
  if (ttQueue.length > TT_MAX_QUEUE) ttQueue = ttQueue.slice(-TT_MAX_QUEUE);
  if (!ttTimer) ttTimer = setTimeout(ttFlush, TT_FLUSH_MS);
}

async function ttFlush() {
  ttTimer = null;
  if (!ttQueue.length) return;
  const items = ttQueue.splice(0, 30);
  const result = await post({ tiktokCapture: items });
  if (result.ok) {
    const { status = {} } = await chrome.storage.local.get("status");
    const saved = (result.json && result.json.tiktokCapture && result.json.tiktokCapture.saved) || 0;
    await setStatus({ tiktokCaptureAt: Date.now(), tiktokCaptured: (status.tiktokCaptured || 0) + saved, tiktokError: null });
  } else if (!result.paused) {
    // No se reintenta: es solo para aprender y la página lo vuelve a pedir sola.
    await setStatus({ tiktokError: result.error || "No se pudo mandar", tiktokErrorAt: Date.now() });
  }
  if (ttQueue.length && !ttTimer) ttTimer = setTimeout(ttFlush, TT_FLUSH_MS);
}

// ── Mensaje con el link de envío (panel «Por confirmar» → chat de Palmstreet) ──
// Abre el chat del comprador y ps-message.js DEJA ESCRITO el mensaje. Nunca lo
// envía: el dueño lo revisa y presiona Enter.
const PS_MESSAGE_TTL_MS = 3 * 60_000;
const PS_MESSAGE_URL = "https://seller.palmstreet.com/seller/message/index?user_id=";

async function openPalmstreetChat(message) {
  const userId = String(message.userId || "");
  const text = String(message.text || "");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(userId) || !text || text.length > 1000) throw new Error("Datos inválidos");
  await chrome.storage.session.set({
    psMessagePending: { userId, username: String(message.username || "").slice(0, 80), text, at: Date.now() },
  });
  await chrome.tabs.create({ url: PS_MESSAGE_URL + encodeURIComponent(userId), active: true });
}

async function takePalmstreetMessage(userId) {
  const { psMessagePending: pending } = await chrome.storage.session.get("psMessagePending");
  if (!pending || Date.now() - pending.at > PS_MESSAGE_TTL_MS) return null;
  if (userId && pending.userId !== userId) return null;
  await chrome.storage.session.remove("psMessagePending");
  return pending;
}

let helloTimer = null;
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "frame" && typeof message.data === "string" && message.liveId) {
    getConfig().then((cfg) => {
      if (cfg.enabled) enqueue(message.liveId, { type: "ws", t: message.t || Date.now(), data: message.data });
    });
    return false;
  }
  if (message.type === "summary" && message.data && message.liveId) {
    getConfig().then((cfg) => {
      if (cfg.enabled) enqueue(message.liveId, { type: "summary", t: message.t || Date.now(), data: message.data });
    });
    return false;
  }
  if (message.type === "orders" && message.data && message.liveId) {
    getConfig().then((cfg) => {
      if (!cfg.enabled) return;
      enqueue(message.liveId, { type: "orders", t: message.t || Date.now(), data: message.data });
      const count = Array.isArray(message.data.orders) ? message.data.orders.length : 0;
      setStatus({ lastOrderListAt: Date.now(), orderListCount: count }).catch(() => {});
    });
    return false;
  }
  // Repetición de un live pasado (link del video): aparte de la cola del chat.
  if (message.type === "recording" && typeof message.url === "string" && sender.url?.startsWith("https://seller.palmstreet.com/")) {
    queueRecording(message).catch(() => {});
    return false;
  }
  // Números de cada live (resumen del Seller Hub): aparte de la cola del chat.
  if (message.type === "show_stats" && typeof message.liveId === "string" && sender.url?.startsWith("https://seller.palmstreet.com/")) {
    getConfig().then((cfg) => {
      if (cfg.enabled) queueShowStats(message).catch(() => {});
    });
    return false;
  }
  // Historial del saldo (Earnings → Payout): aparte de la cola del chat.
  if (message.type === "balance" && message.data && Array.isArray(message.data.rows) && sender.url?.startsWith("https://seller.palmstreet.com/")) {
    getConfig().then((cfg) => {
      if (cfg.enabled) queueBalance(message.data).catch(() => {});
    });
    return false;
  }
  // Stock de los productos (Listings del portal): aparte de la cola del chat.
  if (message.type === "stock" && message.data && Array.isArray(message.data.products) && sender.url?.startsWith("https://seller.palmstreet.com/")) {
    getConfig().then((cfg) => {
      if (cfg.enabled) queueStock(message.data).catch(() => {});
    });
    return false;
  }
  // Direcciones de «Ready to ship» (portal): aparte de la cola del chat.
  if (message.type === "shipping" && message.data && Array.isArray(message.data.buyers) && sender.url?.startsWith("https://seller.palmstreet.com/")) {
    getConfig().then((cfg) => {
      if (cfg.enabled) queueShipping(message.data).catch(() => {});
    });
    return false;
  }
  // Export de órdenes del Seller Hub (link firmado del .xlsx; Ohara lo baja).
  if (
    message.type === "order_export" &&
    typeof message.url === "string" &&
    message.url.startsWith("https://storage.googleapis.com/export-signed-file/seller_hub/orders/") &&
    sender.url?.startsWith("https://seller.palmstreet.com/")
  ) {
    getConfig().then((cfg) => {
      if (cfg.enabled) sendOrderExport(message.url).catch(() => {});
    });
    return false;
  }
  // ── Link de envío por el chat de Palmstreet (panel → ps-message.js) ─────────
  if (message.type === "ps_message" && isOharaAdmin(sender)) {
    openPalmstreetChat(message)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message ? error.message : error) }));
    return true;
  }
  if (message.type === "ps_message_take" && sender.url && sender.url.startsWith("https://seller.palmstreet.com/seller/message")) {
    takePalmstreetMessage(typeof message.userId === "string" ? message.userId : null).then(sendResponse);
    return true;
  }
  // ── Guías de J&T (panel de Envíos → jt-fill.js) ──────────────────────────
  if (message.type === "jt_fill" && message.payload && isOharaAdmin(sender)) {
    openJtWithGuide(message.payload)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message ? error.message : error) }));
    return true;
  }
  if (message.type === "jt_pending" && sender.url && sender.url.startsWith(JT_ORIGIN)) {
    takePendingGuide().then(sendResponse);
    return true;
  }
  if (message.type === "jt_batch" && typeof message.b64 === "string" && isOharaAdmin(sender)) {
    const name = typeof message.name === "string" && /^[\w.-]{1,80}\.xlsx?$/.test(message.name) ? message.name : "ohara-jt.xls";
    openJtWithBatch({ name, b64: message.b64, count: Number(message.count) || null })
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message ? error.message : error) }));
    return true;
  }
  if (message.type === "jt_batch_pending" && sender.url && sender.url.startsWith(JT_ORIGIN)) {
    takePendingBatch().then(sendResponse);
    return true;
  }
  if (message.type === "jt_orders" && Array.isArray(message.records) && sender.url && sender.url.startsWith(JT_ORIGIN)) {
    const records = message.records.slice(0, 2000);
    getConfig().then((cfg) => {
      if (!cfg.enabled) return sendResponse({ ok: false, error: "Extensión apagada" });
      sendJtOrders(records, false).then(sendResponse);
    });
    return true;
  }
  if (message.type === "jt_sync" && isOharaAdmin(sender)) {
    syncJtNow().then(sendResponse);
    return true;
  }
  // Comentarios de TikTok → chat de Palmstreet (ps-relay.js): qué escribir ahora. Solo desde la página del broadcast.
  // Con el aviso instantáneo conectado (relayWs) no se pregunta: los comentarios llegan solos (relay_push).
  if (message.type === "relay_take" && sender.url && sender.url.startsWith("https://seller.palmstreet.com/seller/broadcast")) {
    if (relayOpen()) {
      sendResponse({ ok: true, json: { enabled: true, message: null, waitMs: 5000, push: true } });
      return false;
    }
    getConfig().then(async (cfg) => {
      if (!cfg.enabled || !cfg.baseUrl || !cfg.key) return sendResponse({ ok: false });
      try {
        const res = await fetch(`${String(cfg.baseUrl).replace(/\/+$/, "")}/api/live/stream/relay`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
          body: JSON.stringify({
            liveId: typeof message.liveId === "string" ? message.liveId.slice(0, 120) : null,
            extVersion: VERSION,
            pushedUntil: (await relayCovered()) || null,
          }),
        });
        const json = await res.json().catch(() => ({}));
        sendResponse({ ok: res.ok, json });
        // Prendido en Ohara: pasarse al aviso instantáneo del worker (si está configurado).
        if (res.ok && json.enabled && json.relayUrl) {
          await saveRelayUrl(json.relayUrl);
          relayEnsure().catch(() => {});
        }
      } catch (_) {
        sendResponse({ ok: false });
      }
    });
    return true; // respuesta asíncrona
  }
  // El chat junto de ps-chat.js (la llave se queda aquí, nunca pasa a la página).
  if (message.type === "chat_read" && sender.url && sender.url.startsWith("https://seller.palmstreet.com/seller/broadcast")) {
    getConfig().then(async (cfg) => {
      if (!cfg.baseUrl || !cfg.key) return sendResponse({ ok: false, off: true });
      try {
        const query = new URLSearchParams({ liveId: String(message.liveId || ""), after: String(Number(message.after) || 0) });
        const res = await fetch(`${String(cfg.baseUrl).replace(/\/+$/, "")}/api/live/stream/chat?${query}`, {
          headers: { Authorization: `Bearer ${cfg.key}` },
          signal: AbortSignal.timeout(10_000),
        });
        sendResponse({ ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) });
      } catch (_) {
        sendResponse({ ok: false });
      }
    });
    return true; // respuesta asíncrona
  }
  if (message.type === "tt_capture" && message.item && typeof message.item === "object" && isTikTokPage(sender)) {
    ttQueueCapture(message.item);
    return false;
  }
  if (message.type === "hello") {
    if (sender.tab?.id) chrome.tabs.update(sender.tab.id, { autoDiscardable: false }).catch(() => {});
    clearTimeout(helloTimer);
    helloTimer = setTimeout(heartbeat, 1500);
    return false;
  }
  if (message.type === "test") {
    getConfig().then(async (cfg) => {
      if (!cfg.baseUrl || !cfg.key) return sendResponse({ ok: false, error: "Falta URL o llave" });
      try {
        const res = await fetch(endpoint(cfg.baseUrl), { headers: { Authorization: `Bearer ${cfg.key}` } });
        const json = await res.json().catch(() => ({}));
        sendResponse(res.ok ? { ok: true } : { ok: false, error: json.error || `HTTP ${res.status}` });
        if (res.ok) {
          retryAt = 0; // config corregida: reintentar ya
          heartbeat();
        }
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
    return true; // respuesta asíncrona
  }
  return false;
});

// ── Comentarios de TikTok → chat de Palmstreet: aviso al instante (0.14.0, dueño 2026-12-24) ─────────────────
// El worker de Cloudflare recibe cada comentario de TikTok y, por su canal /relay, nos lo avisa al momento (con el
// freno de 2/4/8 s ya aplicado y juntando los que lleguen en medio). Aquí se pasa a la pestaña del live, que lo
// escribe (ps-relay.js). El socket vive en el service worker (los mensajes que llegan lo mantienen despierto; un ping
// cada 20 s) y la alarma de 30 s lo reabre si se cae. Mientras no está abierto, ps-relay.js sigue preguntando.
// La dirección (firmada por Ohara, vale 24 h) llega con cada respuesta de /api/live/stream/relay.
let relayWs = null;
let relayPing = null;
let relayAttempt = 0;
let relayRetryAt = 0;

const relayOpen = () => Boolean(relayWs && relayWs.readyState === WebSocket.OPEN);

/**
 * Hora del último mensaje que llegó por el aviso del worker: todo comentario de TikTok anterior ya salió por ahí (o el
 * worker lo descartó). Al volver a preguntarle a Ohara se le manda, para que no los repita; lo que el worker tenía
 * esperando turno al cerrarse es posterior y lo recoge Ohara. En storage porque Chrome puede dormir este proceso.
 */
let relayCoveredUntil = 0;
function markRelayCovered() {
  relayCoveredUntil = Date.now();
  chrome.storage.local.set({ relayCoveredUntil }).catch(() => {});
}
async function relayCovered() {
  if (relayCoveredUntil) return relayCoveredUntil;
  const { relayCoveredUntil: saved } = await chrome.storage.local.get("relayCoveredUntil");
  return Number(saved) || 0;
}

async function saveRelayUrl(url) {
  if (typeof url !== "string" || !/^wss?:\/\//.test(url)) return;
  let expMs = 0;
  try {
    expMs = Number(new URL(url).searchParams.get("exp")) * 1000;
  } catch (_) {
    return;
  }
  await chrome.storage.local.set({ relayUrl: { url, expMs } });
}

async function relayUrlNow() {
  const { relayUrl } = await chrome.storage.local.get("relayUrl");
  return relayUrl && relayUrl.url && relayUrl.expMs - Date.now() > 10 * 60_000 ? relayUrl.url : null;
}

async function relayEnsure() {
  // Uno que se quedó «cerrando» (la red se cayó sin aviso) no debe tapar al siguiente.
  if (relayWs && relayWs.readyState >= WebSocket.CLOSING) {
    clearInterval(relayPing);
    relayPing = null;
    relayWs = null;
  }
  if (relayWs || Date.now() < relayRetryAt) return;
  const cfg = await getConfig();
  if (!cfg.enabled) return;
  if (!(await broadcastTabs()).some((tab) => liveIdFromUrl(tab.url))) return;
  const url = await relayUrlNow();
  if (!url) return;
  let ws;
  try {
    ws = new WebSocket(url);
  } catch (_) {
    return;
  }
  relayWs = ws;
  ws.onopen = () => {
    relayAttempt = 0;
    clearInterval(relayPing);
    relayPing = setInterval(() => {
      try {
        ws.send("ping");
      } catch (_) {}
    }, 20_000);
    setStatus({ relayPush: true, relayPushAt: Date.now() }).catch(() => {});
  };
  ws.onmessage = (event) => {
    let msg = null;
    try {
      msg = JSON.parse(event.data);
    } catch (_) {
      return;
    }
    if (msg && msg.type === "relay" && typeof msg.message === "string") {
      markRelayCovered();
      relayDeliver(msg.message.slice(0, 400)).catch(() => {});
    }
  };
  ws.onerror = () => {};
  ws.onclose = () => {
    clearInterval(relayPing);
    relayPing = null;
    if (relayWs === ws) relayWs = null;
    relayAttempt += 1;
    relayRetryAt = Date.now() + Math.min(30_000, 2000 * 2 ** Math.min(relayAttempt, 4));
    // Varios rechazos seguidos (firma vencida o el worker sin el canal): olvidarla; la siguiente respuesta trae otra.
    if (relayAttempt >= 3) chrome.storage.local.remove("relayUrl").catch(() => {});
    setStatus({ relayPush: false }).catch(() => {});
  };
}

/** Lo escribe la pestaña del live (la última que usaste, si hay varias). */
async function relayDeliver(message) {
  const tabs = (await broadcastTabs())
    .filter((tab) => liveIdFromUrl(tab.url) && !tab.discarded)
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  for (const tab of tabs) {
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: "relay_push", message });
      if (res && res.ok) return;
    } catch (_) {
      // pestaña sin ps-relay.js (recargar) o dormida: la siguiente
    }
  }
}
