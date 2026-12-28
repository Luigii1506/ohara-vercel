import { missingSummary } from "./addressDoctor";
import type { BoardDestination } from "./board";
import { reviewTitle } from "./review";

/**
 * ¿Se puede mandar? UNA sola regla para la tabla de Generar guía, el panel de la guía, Envíos J&T, Direcciones y el servidor
 * (dueño 2026-12-28: «realmente mostrar en la tabla correctamente las que están completas o no»). Puro.
 *   ready = lista · review = hay que decidir cuál es la buena · missing = le falta un dato · none = no hay dirección
 */
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1).replace(": ", " ");
export type GuideState = "ready" | "review" | "missing" | "none";

export function guideStateOf(d: BoardDestination): GuideState {
  if (!d.address) return "none";
  if (d.review || d.conflict) return "review";
  return d.missing.length ? "missing" : "ready";
}

/** Lo que falta para mandarla a J&T, en una frase; null = se puede. Sin teléfono sí se puede: se escribe en J&T. */
export function guideBlock(d: BoardDestination): string | null {
  const state = guideStateOf(d);
  if (state === "none") return "Falta su dirección.";
  if (state === "review") return d.review ? "El cliente escribió algo nuevo: revísalo antes de mandarla." : "Tiene direcciones distintas: elige a cuál se manda.";
  const missing = d.missing.filter((field) => field !== "phone");
  return missing.length ? `Falta ${missingSummary(missing, d.address)}.` : null;
}

/** La etiqueta: verde = lista · ámbar = tú decides · rojo = le falta algo. */
export function guideLabel(d: BoardDestination): { tone: "success" | "warning" | "danger"; text: string; title?: string } {
  const state = guideStateOf(d);
  if (state === "none") return { tone: "danger", text: "Sin dirección" };
  if (state === "review") {
    if (d.review) return { tone: "warning", text: `Revisar: ${lower(reviewTitle(d.change))}`, title: "Lo escribió el cliente: acéptalo o deja lo de antes" };
    return d.conflict?.kind === "palmstreet_changed"
      ? { tone: "warning", text: "Revisar: Palmstreet cambió", title: "Elegiste otra dirección y después Palmstreet cambió la suya a otro lugar" }
      : { tone: "warning", text: "Revisar: 2 direcciones distintas", title: "Tenemos dos direcciones que llevan a lugares distintos: di a cuál se manda" };
  }
  if (state === "missing") return { tone: "danger", text: `Falta ${missingSummary(d.missing, d.address)}` };
  const from = d.chosen === "owner" ? "La que escribiste tú" : d.chosen === "saved" ? "La que llenó el cliente (tú la elegiste)" : d.source === "manual" ? "Escrita para este envío" : "La de su pedido en Palmstreet";
  return { tone: "success", text: "Lista", title: [from, ...(d.fixes ?? [])].join(" · ") };
}
