"use client";

import { useEffect } from "react";
import type { GameKey } from "@/lib/chests/rules";

/**
 * Mientras espera en /juegos sin abrir su juego, se va bajando por detrás (dueño 2027-01-01): al empezar se le abre solo y no debe perderse el principio por estar cargando.
 * Solo lo deja guardado en el navegador; si algo falla, el juego lo baja como siempre.
 */
const done = new Set<string>();
async function warm(url: string): Promise<void> {
  if (done.has(url)) return;
  done.add(url);
  const res = await fetch(url, { priority: "low" } as RequestInit);
  if (!/\.(js|html)$/.test(url)) return void (await res.arrayBuffer());
  const text = await res.text();
  const next = Array.from(text.matchAll(url.endsWith(".html") ? /<script[^>]+src="([^"]+)"|import\s*["'](\.[^"']+)["']/g : /(?:from|import)\s*\(?\s*["'](\.[^"']+\.js)["']/g), (m) => new URL(m[1] ?? m[2], new URL(url, window.location.origin)));
  await Promise.all(next.filter((u) => u.origin === window.location.origin).map((u) => warm(u.pathname)));
}

export function useWarmGame(game: GameKey | null) {
  useEffect(() => {
    if (!game) return;
    // Primero lo de la página.
    const timer = window.setTimeout(() => void Promise.all(["/juegos/motor/ohara-avatar.glb", `/juegos/${game}/index.html`].map(warm)).catch(() => null), 1500);
    return () => window.clearTimeout(timer);
  }, [game]);
}
