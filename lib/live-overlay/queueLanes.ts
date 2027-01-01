import type { LiveOverlayQueueSide, LiveOverlayQueueView } from "@/lib/live-overlay/types";

/**
 * Dónde cae cada fila del stream: la de compras, la de fichas (dueño 2026-12-29: «ambas filas sin que se interpongan, o una prendida y otra
 * apagada; si tengo apagada la de compras, la de fichas estará donde mismo») y el top de sobres (dueño 2027-01-01). Puro: lo usan el overlay y el
 * menú «En OBS».
 *
 *   · Una sola = exactamente donde iría la de compras.
 *   · Dos en columna (lista o avatares) = una de cada lado: la primera en el suyo, la otra enfrente. La tercera sale como franja mini.
 *   · En franja (mini o carrusel) = una debajo de la otra.
 *   · Una columna y una franja no se estorban: cada una en su lugar.
 *
 * Depende de las vistas elegidas, no de si una fila se quedó sin gente un momento: así nada brinca de lado a media transmisión.
 */
export const isColumn = (view: LiveOverlayQueueView | null | undefined) => view === "list" || view === "avatars";

export type QueueLaneKey = "purchases" | "fichas" | "sobres";
/** En este orden escogen lugar. */
export const QUEUE_LANES: QueueLaneKey[] = ["purchases", "fichas", "sobres"];
export type LanePlace = { view: LiveOverlayQueueView; side: LiveOverlayQueueSide };

/** Lo menos que debe quedar libre en medio para que quepan dos columnas (ahí van la carta y el stream). */
const CENTER_MIN = 150;

/**
 * Cómo y de qué lado sale cada una. `side` = el que eligió el dueño. `center` = lo que quedaría libre en medio con esas columnas: si no alcanza para la segunda, sale como
 * mini en vez de encimarse.
 */
export function placeLanes(
  side: LiveOverlayQueueSide,
  views: Partial<Record<QueueLaneKey, LiveOverlayQueueView | null>>,
  center: (columns: LiveOverlayQueueView[]) => number = () => Infinity
): Record<QueueLaneKey, LanePlace> {
  const columns: LiveOverlayQueueView[] = [];
  const place = (key: QueueLaneKey): LanePlace => {
    const view = views[key] ?? "off";
    if (!isColumn(view)) return { view, side };
    if (columns.length && (columns.length > 1 || center([...columns, view]) < CENTER_MIN)) return { view: "mini", side };
    columns.push(view);
    return { view, side: columns.length === 1 ? side : side === "right" ? "left" : "right" };
  };
  return { purchases: place("purchases"), fichas: place("fichas"), sobres: place("sobres") };
}
