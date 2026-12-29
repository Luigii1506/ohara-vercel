import type { LiveOverlayQueueSide, LiveOverlayQueueView } from "@/lib/live-overlay/types";

/**
 * Dónde cae cada fila del stream: la de compras y la de fichas (dueño 2026-12-29: «ambas filas sin que se interpongan, o una prendida y otra
 * apagada; si tengo apagada la de compras, la de fichas estará donde mismo»). Puro: lo usan el overlay y el menú «En OBS».
 *
 *   · Fichas sola = exactamente donde iría la de compras.
 *   · Las dos en columna (lista o avatares) = una de cada lado: compras en el suyo, fichas enfrente.
 *   · Las dos en franja (mini o carrusel) = una debajo de la otra.
 *   · Una columna y una franja no se estorban: cada una en su lugar.
 *
 * Depende de las vistas elegidas, no de si una fila se quedó sin gente un momento: así nada brinca de lado a media transmisión.
 */
export const isColumn = (view: LiveOverlayQueueView | null | undefined) => view === "list" || view === "avatars";

/** El lado de la fila de fichas. `side` = el de la fila de compras. */
export const fichasSide = (side: LiveOverlayQueueSide, purchases: LiveOverlayQueueView | null | undefined, fichas: LiveOverlayQueueView | null | undefined): LiveOverlayQueueSide =>
  isColumn(purchases) && isColumn(fichas) ? (side === "right" ? "left" : "right") : side;

/** Lo menos que debe quedar libre en medio para que quepan dos columnas (ahí van la carta y el stream). */
const CENTER_MIN = 150;
/** ¿Caben las dos columnas con todo lo demás? Si no, la de fichas sale como franja mini en vez de encimarse. */
export const columnsFit = (center: number) => center >= CENTER_MIN;
