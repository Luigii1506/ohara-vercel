/*
 * Ohara Live — «modo aprender» en TikTok Shop (Seller Center / LIVE Manager), mundo MAIN (0.12.0, dueño 2026-12-24).
 *
 * Copia las respuestas JSON de ÓRDENES y del LIVE que la propia página ya pidió (no hace pedidos nuevos ni usa la
 * sesión) para que Ohara aprenda su forma y después meta las compras de TikTok a la fila. Antes de salir de la página
 * se LIMPIAN: se tiran dirección, teléfono, correo, pagos, tokens y sesión (mismas reglas que lib/tiktok/sanitize.ts)
 * y solo viaja la ruta (sin ?query). Las rutas de login, pagos y finanzas ni se leen.
 * Pasa a tiktok-content.js con window.postMessage (mundo aislado → background → Ohara).
 */
(() => {
  if (window.__oharaTikTokHook) return;
  window.__oharaTikTokHook = true;

  const TAG = "__ohara_tiktok__";
  const SENSITIVE_KEY_RE =
    /(address|addr_|street|zip|postal|post_code|postcode|district|town|city|state_name|province|region_name|geo|latitude|longitude|lat_lng|phone|mobile|tel_|telephone|email|e_mail|mail_addr|recipient|receiver|consignee|contact|real_name|full_name|first_name|last_name|id_number|id_card|identity|passport|tax|rfc|curp|card|bank|iban|clabe|account_no|payment_method|pay_method|cvv|cookie|token|secret|password|passwd|signature|csrf|authorization|ip_addr|device_id)/i;
  const BLOCKED_PATH_RE = /(login|logout|passport|auth|captcha|verify|account|security|payment|finance|bank|wallet|settle|payout|withdraw|tax|invoice|kyc)/i;
  const CAPTURE_PATH_RE = /(order|live|room|stream|product|sku|fulfil|package|trade|showcase|campaign)/i;
  const EMAIL_VALUE_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const PHONE_VALUE_RE = /(\+\d{1,3}[\s-]?)?\(?\d{2,3}\)?[\s-]\d{3,4}[\s-]\d{4}/g;
  const LIMITS = { depth: 9, arrayItems: 40, stringChars: 300, totalChars: 40000 };
  const MAX_RESPONSE_CHARS = 1500000; // respuestas enormes no se leen
  const SAME_PATH_GAP_MS = 20000; // la misma ruta, como mucho una vez cada 20 s

  const lastByPath = new Map();

  function pathOf(url) {
    let path;
    try {
      const parsed = new URL(url, location.href);
      if (!/(^|\.)(tiktok|tiktokv|tiktokglobalshop|tiktokshop)\.(com|us)$/.test(parsed.hostname)) return null;
      path = parsed.pathname.slice(0, 200);
    } catch (_) {
      return null;
    }
    if (BLOCKED_PATH_RE.test(path) || !CAPTURE_PATH_RE.test(path)) return null;
    return path;
  }

  function sanitize(value, depth) {
    if (value == null || typeof value === "number" || typeof value === "boolean") return value;
    if (typeof value === "string") {
      return value.replace(EMAIL_VALUE_RE, "[correo]").replace(PHONE_VALUE_RE, "[tel]").slice(0, LIMITS.stringChars);
    }
    if (depth >= LIMITS.depth) return "[…]";
    if (Array.isArray(value)) {
      const items = value.slice(0, LIMITS.arrayItems).map((item) => sanitize(item, depth + 1));
      if (value.length > LIMITS.arrayItems) items.push(`[+${value.length - LIMITS.arrayItems} más]`);
      return items;
    }
    if (typeof value === "object") {
      const out = {};
      for (const key of Object.keys(value)) {
        if (SENSITIVE_KEY_RE.test(key)) continue;
        out[key.slice(0, 80)] = sanitize(value[key], depth + 1);
      }
      return out;
    }
    return null;
  }

  function emit(url, text) {
    const path = pathOf(url);
    if (!path || typeof text !== "string" || !text || text.length > MAX_RESPONSE_CHARS) return;
    if (!/^\s*[[{]/.test(text)) return;
    const now = Date.now();
    if (now - (lastByPath.get(path) || 0) < SAME_PATH_GAP_MS) return;
    let json;
    try {
      json = JSON.parse(text);
    } catch (_) {
      return;
    }
    let data = sanitize(json, 0);
    let out = JSON.stringify(data);
    if (!out || out === "{}" || out === "[]" || out === "null") return;
    if (out.length > LIMITS.totalChars) data = { truncated: true, preview: out.slice(0, LIMITS.totalChars) };
    lastByPath.set(path, now);
    window.postMessage({ [TAG]: "capture", host: location.hostname, url: path, at: now, data }, location.origin);
  }

  // fetch
  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function (...args) {
      const promise = originalFetch.apply(this, args);
      try {
        const input = args[0];
        const url = typeof input === "string" ? input : input && typeof input.url === "string" ? input.url : String(input || "");
        if (pathOf(url)) {
          promise
            .then((response) => {
              const type = (response.headers && response.headers.get("content-type")) || "";
              if (!response.ok || !type.includes("json")) return;
              return response
                .clone()
                .text()
                .then((text) => emit(url, text));
            })
            .catch(() => {});
        }
      } catch (_) {}
      return promise;
    };
  }

  // XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    try {
      this.__oharaUrl = String(url);
    } catch (_) {}
    return originalOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    const url = this.__oharaUrl;
    if (url && pathOf(url)) {
      this.addEventListener("load", () => {
        try {
          if (this.status < 200 || this.status >= 300) return;
          if (this.responseType === "" || this.responseType === "text") emit(url, this.responseText);
          else if (this.responseType === "json" && this.response) emit(url, JSON.stringify(this.response));
        } catch (_) {}
      });
    }
    return originalSend.apply(this, args);
  };
})();
