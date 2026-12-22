"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Qué precio sale en el stream (dueño 2026-12-22: «quiero poder elegir Market o Median»): Market Price o Listed Median
 * de TCGplayer, para TODO lo que muestra una carta (Live Desk → Cartas, escáner con pedal / «Mostrar» y ¡HIT!).
 * Se elige en /studio/en-vivo → «En OBS» y se queda en este navegador (`localStorage`), compartido entre pestañas
 * (la mesa y el escáner se enteran al instante). Si la carta no tiene el elegido, sale el otro.
 */

export type OverlayPriceSource = "market" | "median";

export const OVERLAY_PRICE_KEY = "ohara-overlay-price";
/** Lo de siempre en el Live Desk. */
export const DEFAULT_OVERLAY_PRICE: OverlayPriceSource = "median";

export const OVERLAY_PRICE_LABEL: Record<OverlayPriceSource, string> = { market: "Market", median: "Median" };

type Prices = { marketPrice?: number | null; medianPrice?: number | null };

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** El precio elegido; si la carta no lo tiene, el otro. */
export const pickOverlayPrice = (card: Prices, source: OverlayPriceSource): number | null => {
  const market = num(card.marketPrice);
  const median = num(card.medianPrice);
  return source === "market" ? (market ?? median) : (median ?? market);
};

/** La carta con `price` = el elegido (solo si trae los dos precios; si no, se queda como viene: productos sellados). */
export const withOverlayPrice = <T extends Prices & { price?: number | null }>(card: T, source: OverlayPriceSource): T =>
  card.marketPrice === undefined && card.medianPrice === undefined ? card : { ...card, price: pickOverlayPrice(card, source) };

export const readOverlayPriceSource = (): OverlayPriceSource => {
  try {
    const saved = window.localStorage.getItem(OVERLAY_PRICE_KEY);
    return saved === "market" || saved === "median" ? saved : DEFAULT_OVERLAY_PRICE;
  } catch {
    return DEFAULT_OVERLAY_PRICE;
  }
};

/** La elección de este navegador; cambia en todas las pestañas a la vez. */
export function useOverlayPriceSource(): [OverlayPriceSource, (source: OverlayPriceSource) => void] {
  const [source, setSource] = useState<OverlayPriceSource>(DEFAULT_OVERLAY_PRICE);
  useEffect(() => {
    setSource(readOverlayPriceSource());
    const onStorage = (event: StorageEvent) => {
      if (event.key === OVERLAY_PRICE_KEY) setSource(readOverlayPriceSource());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const choose = useCallback((next: OverlayPriceSource) => {
    setSource(next);
    try {
      window.localStorage.setItem(OVERLAY_PRICE_KEY, next);
    } catch {}
  }, []);
  return [source, choose];
}
