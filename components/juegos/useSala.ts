"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/app/context/UserContext";
import type { GameSign } from "@/lib/chests";
import type { Entry } from "@/lib/chests/door";
import type { MySala } from "@/lib/chests/sala";

/**
 * Quién es este teléfono en los juegos y cómo va la sala para él (dueño 2026-12-27). Lo usan /juegos y el ícono de arriba: una sola consulta.
 * El teléfono guarda una llave (`ohara-juego-soy`) desde que puso su nombre; con su cuenta vinculada no hace falta.
 */
const KEY = "ohara-juego-soy";
const CHANGED = "ohara-juego-soy";
/** La llave de este teléfono o computadora; null = nunca ha puesto su nombre aquí. */
export const phoneKey = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
function save(key: string | null) {
  try {
    if (key) localStorage.setItem(KEY, key);
    else localStorage.removeItem(KEY);
  } catch {
    // Navegación privada: solo no se recuerda.
  }
  window.dispatchEvent(new Event(CHANGED));
}
/** undefined = todavía no se lee (en el servidor). */
export function usePhoneKey() {
  const [key, setKey] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const load = () => setKey(phoneKey());
    load();
    window.addEventListener(CHANGED, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(CHANGED, load);
      window.removeEventListener("storage", load);
    };
  }, []);
  return key;
}

export async function ask<T>(body: Record<string, unknown>, url = "/api/juegos/yo"): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: phoneKey(), ...body }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || String(res.status));
  return json as T;
}
/** «Sí, soy yo». */
export async function enterAs(name: string) {
  const entry = await ask<Entry>({ op: "enter", name });
  save(entry.key);
  return entry;
}
/** Entra a la sala privada de un link; `name` solo cuenta si este teléfono todavía no es nadie. */
export async function joinRoom(link: string, name: string) {
  const entry = await ask<{ key: string | null; in: boolean }>({ op: "join", link, name });
  if (entry.key && entry.key !== phoneKey()) save(entry.key);
  return entry.in;
}
export async function forgetMe() {
  await ask({ op: "leave" }).catch(() => null);
  save(null);
}

export type Me = { who: { name: string; avatarUrl: string | null; own: boolean; /** Solo es el nombre que puso al entrar con un link. */ guest: boolean } | null; sala: MySala | null; lobby: string | null };
export const ME_KEY = ["juego-yo"] as const;

export const useSign = (enabled: boolean, initial?: GameSign) =>
  useQuery({
    queryKey: ["juego-abierto"],
    queryFn: async () => {
      const res = await fetch("/api/juegos/abierto");
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as GameSign;
    },
    enabled,
    initialData: initial,
    staleTime: 30_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    retry: 1,
  }).data ?? null;

/** `every` = cada cuánto se vuelve a preguntar por si acaso (los cambios llegan al instante, `useLobby`). */
export function useMe(enabled: boolean, every: number) {
  const { userId, loading } = useUser();
  const key = usePhoneKey();
  const queryClient = useQueryClient();
  const known = enabled && !loading && key !== undefined && Boolean(userId || key);
  const { data } = useQuery({
    queryKey: [...ME_KEY, userId ?? null, key ?? null],
    queryFn: () => ask<Me>({}),
    enabled: known,
    staleTime: 5_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: every,
    retry: 1,
  });
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ME_KEY }), [queryClient]);
  return { me: known ? (data ?? null) : null, /** Ya se sabe si es alguien. */ ready: !loading && key !== undefined && (!known || data !== undefined), refresh };
}

const PING_MS = 8000;
/**
 * Está adentro de la sala: mientras esta página siga abierta, Ohara lo sabe y lo puede sentar. Cada cambio llega al instante. `url` trae quién es;
 * sin decir quién (`null` ya preguntado) solo se oye que algo cambió.
 */
export function useLobby(url: string | null, refresh: () => Promise<unknown>) {
  const latest = useRef({ url, refresh });
  latest.current = { url, refresh };
  // La llave cambia en cada pregunta; lo que importa es si hay a dónde conectarse.
  const on = url !== null;
  useEffect(() => {
    if (!on) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let soon = 0;
    const again = () => document.visibilityState === "visible" && void latest.current.refresh();
    const connect = () => {
      window.clearTimeout(retry);
      if (closed || !latest.current.url) return;
      const mine = new WebSocket(latest.current.url);
      ws = mine;
      mine.onmessage = (event) => {
        if (event.data === "p") return;
        window.clearTimeout(soon);
        // Se enteran todos a la vez: cada quien pregunta en un momento distinto para no llegar de golpe.
        soon = window.setTimeout(again, Math.random() * 700);
      };
      mine.onclose = (event) => {
        if (closed || mine !== ws) return;
        // Esa persona entró desde otro teléfono: aquí ya no es ella.
        if (event.code === 4005) again();
        retry = window.setTimeout(connect, 2500);
      };
    };
    const ping = () => {
      if (ws?.readyState === WebSocket.OPEN) ws.send("p");
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      // Al volver, el celular ya pudo haber cerrado la conexión sin avisar.
      if (!ws || ws.readyState > WebSocket.OPEN) connect();
      else ping();
      again();
    };
    const bye = () => ws?.close();
    connect();
    const timer = window.setInterval(ping, PING_MS);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pagehide", bye);
    return () => {
      closed = true;
      ws?.close();
      window.clearTimeout(retry);
      window.clearTimeout(soon);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pagehide", bye);
    };
  }, [on]);
}
