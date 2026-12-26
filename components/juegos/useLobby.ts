"use client";

import { useEffect, useRef } from "react";

const POLL_MS = 12_000;

/** Se entera al instante de que lo llamaron (aviso de la sala) y, por si acaso, vuelve a preguntar cada rato. */
export function useLobby(on: boolean, refresh: () => Promise<unknown>) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!on) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let soon = 0;
    const ask = () => document.visibilityState === "visible" && void latest.current();
    const connect = async () => {
      try {
        const { url } = (await (await fetch("/api/juegos/sala")).json()) as { url: string | null };
        if (!url || closed) return;
        ws = new WebSocket(`${url}/lobby/ws`);
        // Todos se enteran a la vez: cada quien pregunta en un momento distinto para no llegar de golpe.
        ws.onmessage = () => {
          window.clearTimeout(soon);
          soon = window.setTimeout(ask, Math.random() * 900);
        };
        ws.onclose = () => {
          if (!closed) retry = window.setTimeout(connect, 5000);
        };
      } catch {
        if (!closed) retry = window.setTimeout(connect, 10_000);
      }
    };
    void connect();
    const timer = window.setInterval(ask, POLL_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      closed = true;
      ws?.close();
      window.clearTimeout(retry);
      window.clearTimeout(soon);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [on]);
}
