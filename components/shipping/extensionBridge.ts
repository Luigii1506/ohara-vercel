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
export const EXT_LATEST_VERSION = "0.8.0";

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
