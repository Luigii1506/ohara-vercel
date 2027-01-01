"use client";

import { useEffect } from "react";
import type { GameKey } from "@/lib/chests/rules";

/**
 * Mientras espera en /juegos sin abrir su juego, se va bajando por detrás (dueño 2027-01-01): al empezar se le abre solo y no debe perderse el principio por estar cargando.
 * Solo lo deja guardado en el navegador; si algo falla, el juego lo baja como siempre.
 */
const done = new Set<string>();
const bring = async (url: string) => {
  const res = await fetch(url, { priority: "low" } as RequestInit);
  if (!res.ok) throw new Error(url);
  return res;
};
const found = (text: string, re: RegExp) => Array.from(text.matchAll(re), (m) => m[1]);

async function warm(url: string): Promise<void> {
  if (done.has(url)) return;
  done.add(url);
  try {
    const res = await bring(url);
    // Ya publicado, el código viene junto: no hay más que seguir. Con `next dev`, cada archivo dice cuáles le faltan.
    if (!url.endsWith(".js") || url.startsWith("/juegos-listos/")) return void (await res.arrayBuffer());
    const next = found(await res.text(), /(?:from|import)\s*\(?\s*["'](\.[^"']+\.js)["']/g);
    await Promise.all(next.map((file) => warm(new URL(file, new URL(url, window.location.origin)).pathname)));
  } catch {
    done.delete(url);
  }
}

async function warmGame(game: GameKey) {
  const page = `/juegos/${game}/index.html`;
  const html = await (await bring(page)).text();
  // Publicado, la página trae la lista de todo lo que va a necesitar (scripts/juegos-build.mjs).
  const list = [...found(html, /<link rel="(?:module)?preload"[^>]*href="([^"]+)"/g), ...found(html, /<script[^>]+src="([^"]+)"/g)];
  await Promise.all([...(list.length > 3 ? [] : ["/juegos/motor/ohara-avatar.glb"]), ...list.map((file) => new URL(file, new URL(page, window.location.origin)).pathname)].map(warm));
}

export function useWarmGame(game: GameKey | null) {
  useEffect(() => {
    // Quien pidió ahorrar datos lo baja hasta que de verdad entre.
    if (!game || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    // Primero lo de la página.
    const timer = window.setTimeout(() => void warmGame(game).catch(() => null), 1500);
    return () => window.clearTimeout(timer);
  }, [game]);
}
