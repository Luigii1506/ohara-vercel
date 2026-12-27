/**
 * Quién va en la siguiente tanda (dueño 2026-12-27: «las primeras 4 órdenes llenan en automático la tanda… cada que se mueve la fila se
 * actualiza»). Puro: lo usan Studio (la que se está armando) y el servidor (la que ya tiene acceso).
 *
 *   · Los lugares son de los primeros de la fila; si la fila se mueve, cambian solos. Quien se queda no cambia de lugar ni de color.
 *   · `keep` = no se mueve solo: lo puso el dueño a mano o ya entró a la sala.
 *   · `out` = el dueño lo quitó: no vuelve hasta la siguiente tanda.
 */
export type TandaPlace = { id: number; keep?: boolean } | null;

export function fillTanda({
  places,
  line,
  out,
  size,
  hold = false,
}: {
  /** Quién está ahorita en cada lugar. */
  places: TandaPlace[];
  /** La fila, en orden (una vez cada persona). */
  line: number[];
  out: number[];
  size: number;
  /** Ya tiene acceso: quien salió de la fila conserva su lugar mientras nadie más lo necesite. */
  hold?: boolean;
}): TandaPlace[] {
  const seen = new Set<number>(out);
  const now: TandaPlace[] = Array.from({ length: size }, (_, i) => {
    const place = places[i] ?? null;
    if (!place || seen.has(place.id)) return null;
    seen.add(place.id);
    return place;
  });
  const kept = new Set(now.flatMap((p) => (p?.keep ? [p.id] : [])));
  const next = line.filter((id) => !out.includes(id) && !kept.has(id)).slice(0, size - kept.size);
  let spare = hold ? size - kept.size - next.length : 0;
  const result = now.map((place): TandaPlace => {
    if (!place || place.keep || next.includes(place.id)) return place;
    if (spare <= 0) return null;
    spare -= 1;
    return place;
  });
  const entering = next.filter((id) => !result.some((p) => p?.id === id));
  return result.map((place) => {
    if (place) return place;
    const id = entering.shift();
    return id === undefined ? null : { id };
  });
}
