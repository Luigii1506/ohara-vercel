"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * El sonido de los juegos se prende en la SALA (dueño 2026-12-27: «que siempre tengan la música»). Los teléfonos solo dejan sonar después de un
 * toque, y el iPhone pide que sea en la misma página que lo prendió: por eso se prende aquí, con cualquier toque de /juegos, y cada juego que se
 * abre adentro (`GameFrame`) usa este mismo sonido (`contexto()` de public/juegos/motor/sonido.js), aunque se abra solo mucho después.
 */
type Prestado = { ctx: AudioContext; salida: GainNode };
type Ventana = Window & { oharaSonido?: () => Prestado | null; webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;
const salidas = new Set<GainNode>();
const oyentes = new Set<() => void>();
const avisa = () => oyentes.forEach((fn) => fn());

/** Va en cualquier toque: el primero lo prende, y los demás lo regresan si el teléfono lo pausó. */
function prende() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as Ventana).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    ctx.addEventListener("statechange", avisa);
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => null);
}

/** Cada juego sale por su propia salida, para callarlo por completo al cerrarlo. */
function presta(): Prestado | null {
  if (!ctx) return null;
  const salida = ctx.createGain();
  salida.connect(ctx.destination);
  salidas.add(salida);
  return { ctx, salida };
}

/** Se cerró el juego. */
export function callaJuego() {
  salidas.forEach((salida) => salida.disconnect());
  salidas.clear();
}

const TOQUES = ["pointerup", "touchend", "click", "keydown"] as const;

/** Mientras /juegos está abierto. */
export function useSonidoDeLaSala() {
  useEffect(() => {
    // La pausa cuando te sales a otra app y la regresa al volver (el juego abierto adentro no la toca).
    const alVolver = () => {
      if (!ctx) return;
      if (document.hidden) void ctx.suspend().catch(() => null);
      else prende();
    };
    (window as Ventana).oharaSonido = presta;
    // Llegó tocando un link de Ohara: en Android ya se puede.
    if (navigator.userActivation?.hasBeenActive) prende();
    TOQUES.forEach((kind) => window.addEventListener(kind, prende, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      delete (window as Ventana).oharaSonido;
      TOQUES.forEach((kind) => window.removeEventListener(kind, prende, { capture: true }));
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);
}

/** ¿Ya puede sonar un juego sin otro toque? */
export const useSonidoListo = () =>
  useSyncExternalStore(
    (fn) => {
      oyentes.add(fn);
      return () => oyentes.delete(fn);
    },
    () => ctx?.state === "running",
    () => false,
  );
