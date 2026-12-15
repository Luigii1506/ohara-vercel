"use client";

import { useEffect, useState } from "react";
import type { JtGuidePayload } from "@/lib/shipping/address";

/**
 * Puente con la extensión de Chrome "Ohara Live" (v0.4+): su content script
 * en las páginas /admin marca <html data-ohara-ext="0.4.0"> y escucha
 * window.postMessage. Los datos van directo a la extensión (nada en la URL);
 * ella abre J&T y llena la guía.
 */

export const EXT_MIN_VERSION = "0.4.0";

export function extensionVersion(): string | null {
  if (typeof document === "undefined") return null;
  return document.documentElement.dataset.oharaExt ?? null;
}

const newer = (a: string, b: string) => {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return true;
};

export const extensionReady = (version: string | null) => Boolean(version && newer(version, EXT_MIN_VERSION));

/** Manda la guía a la extensión. Resuelve true si la extensión la recibió (abre J&T). */
export function sendGuideToExtension(payload: JtGuidePayload): Promise<boolean> {
  return new Promise((resolve) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(false);
    }, 2500);
    function onMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as { source?: string; type?: string; requestId?: string; ok?: boolean };
      if (data?.source !== "ohara-ext" || data.type !== "jt_fill_ack" || data.requestId !== requestId) return;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(Boolean(data.ok));
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "ohara-page", type: "jt_fill", requestId, payload }, window.location.origin);
  });
}

export const JT_ORDER_URL = "https://vip.jtjms-mx.com/singleOrder";

/** "Mandar link" necesita la 0.7.0 (abre el chat de Palmstreet y deja el mensaje escrito). */
export const EXT_MESSAGE_MIN_VERSION = "0.7.0";
export const extensionCanMessage = (version: string | null) => Boolean(version && newer(version, EXT_MESSAGE_MIN_VERSION));

/** La que hay que instalar: desde la 0.8.0 el puente también corre en Ohara Studio (/studio). */
export const EXT_LATEST_VERSION = "0.9.1";

/**
 * Abre el chat de Palmstreet del comprador con el mensaje ESCRITO (no enviado).
 * Resuelve true si la extensión lo recibió.
 */
export function sendPalmstreetMessage(input: { userId: string; username: string; text: string }): Promise<boolean> {
  return new Promise((resolve) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(false);
    }, 2500);
    function onMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as { source?: string; type?: string; requestId?: string; ok?: boolean };
      if (data?.source !== "ohara-ext" || data.type !== "ps_message_ack" || data.requestId !== requestId) return;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(Boolean(data.ok));
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "ohara-page", type: "ps_message", requestId, ...input }, window.location.origin);
  });
}

/** Excel de «Pedido múltiple» y «Revisar J&T ahora»: desde la 0.9.0. */
export const EXT_JT_BATCH_MIN_VERSION = "0.9.0";
export const extensionCanBatch = (version: string | null) => Boolean(version && newer(version, EXT_JT_BATCH_MIN_VERSION));

type AckResult = { ok: boolean; result: Record<string, unknown> | null };

function askExtension(type: "jt_batch" | "jt_sync", data: Record<string, unknown>, timeoutMs: number): Promise<AckResult> {
  return new Promise((resolve) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve({ ok: false, result: null });
    }, timeoutMs);
    function onMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data as { source?: string; type?: string; requestId?: string; ok?: boolean; result?: Record<string, unknown> | null };
      if (msg?.source !== "ohara-ext" || msg.type !== `${type}_ack` || msg.requestId !== requestId) return;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve({ ok: Boolean(msg.ok), result: msg.result ?? null });
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "ohara-page", type, requestId, ...data }, window.location.origin);
  });
}

/** Manda el .xls a la extensión: abre «Pedido múltiple» de J&T y lo sube solo. */
export async function sendBatchToExtension(file: { name: string; b64: string; count: number }): Promise<boolean> {
  const { ok } = await askExtension("jt_batch", file, 4000);
  return ok;
}

/** Le pide a la pestaña de J&T que lea «Pedidos en línea» ya (trae los números de guía). */
export async function syncJtNow(): Promise<{ ok: boolean; error?: string; shipped?: number; matched?: number }> {
  const { ok, result } = await askExtension("jt_sync", {}, 30000);
  return {
    ok,
    error: typeof result?.error === "string" ? result.error : ok ? undefined : "La extensión no respondió.",
    shipped: typeof result?.shipped === "number" ? result.shipped : undefined,
    matched: typeof result?.matched === "number" ? result.matched : undefined,
  };
}

/** Descarga el .xls (sin extensión, o además de ella como respaldo). */
export function downloadBase64File(name: string, b64: string, mime = "application/vnd.ms-excel") {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const JT_BATCH_URL = "https://vip.jtjms-mx.com/batchOrder";

/** Versión de la extensión en esta página (se vuelve a leer cuando la extensión avisa). */
export function useExtensionVersion() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setVersion(extensionVersion());
    read();
    const onMessage = (event: MessageEvent) => {
      if (event.source === window && (event.data as { source?: string })?.source === "ohara-ext") read();
    };
    window.addEventListener("message", onMessage);
    const t = window.setTimeout(read, 1500);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(t);
    };
  }, []);
  return version;
}
