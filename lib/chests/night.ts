/**
 * Qué fichas son de ESTE live (dueño 2027-01-01: «las fichas compradas en otros lives se mantienen en espera, para saber cuáles se compraron este live»).
 * Puro: lo usa lib/chests/sala.ts.
 */
export type NightLive = { liveId: string; firstSeenAt: Date; lastSeenAt: Date; endedAt: Date | null };
/** `key` = el primer live de la noche: con eso se sabe si los ojos que tocó el dueño son de hoy. `since` = cuándo acabó el de antes. */
export type Night = { key: string | null; ids: string[]; since: Date | null };

/** Si se cae el live y vuelve a empezar antes de esto, es el mismo para las fichas. */
const SAME_NIGHT_MS = 3600_000;

const endOf = (l: NightLive) => l.endedAt ?? l.lastSeenAt;

/** El live `current` y los que se cayeron justo antes. */
export function nightOf(lives: NightLive[], current: string | null): Night {
  const now = lives.find((l) => l.liveId === current);
  if (!current || !now) return { key: current, ids: current ? [current] : [], since: null };
  const night = [now];
  let since: Date | null = null;
  for (const live of lives.filter((l) => l !== now && l.firstSeenAt <= now.firstSeenAt).sort((a, b) => b.firstSeenAt.getTime() - a.firstSeenAt.getTime())) {
    if (night.at(-1)!.firstSeenAt.getTime() - endOf(live).getTime() >= SAME_NIGHT_MS) {
      since = endOf(live);
      break;
    }
    night.push(live);
  }
  return { key: night.at(-1)!.liveId, ids: night.map((l) => l.liveId), since };
}

/** Comprada en este live; si se la dio el dueño o la ganó en un sorteo, dada desde que acabó el anterior. */
export const isFresh = (ficha: { orderId: number | null; liveId: string | null; createdAt: Date }, night: Night) =>
  ficha.orderId ? night.ids.includes(ficha.liveId ?? "") : !night.since || ficha.createdAt >= night.since;

/** Lo que el dueño hizo con los ojos: vale para un live. En el que sigue, lo de otros lives vuelve a estar en espera solo. */
export type Eyes = { rest: number[]; awake: number[]; night: string | null };
export const eyesOf = (eyes: Eyes, night: Night): Eyes => (eyes.night === night.key ? eyes : { rest: [], awake: [], night: night.key });

/**
 * Tocar el ojo. Cerrar = todas sus fichas en espera, también si compró hoy. Abrir = lo que él cerró; si ya estaba abierto (o no le queda ninguna de hoy), también las de
 * otros lives. `old` = volver a dejar en espera solo las de otros lives («Deshacer»).
 */
export function touchEye(eyes: Eyes, id: number, on: boolean, { old = false, fresh = false }: { old?: boolean; fresh?: boolean } = {}): Eyes {
  const without = (list: number[]) => list.filter((x) => x !== id);
  if (on) return old ? { ...eyes, awake: without(eyes.awake) } : { ...eyes, rest: [...without(eyes.rest), id] };
  const closed = eyes.rest.includes(id);
  return { ...eyes, rest: without(eyes.rest), awake: closed && fresh ? eyes.awake : [...without(eyes.awake), id] };
}

/** De sus fichas, cuáles puede usar la fila. */
export const readyOf = <T extends Parameters<typeof isFresh>[0]>(fichas: T[], id: number, eyes: Eyes, night: Night) =>
  eyes.rest.includes(id) ? [] : eyes.awake.includes(id) ? fichas : fichas.filter((f) => isFresh(f, night));
