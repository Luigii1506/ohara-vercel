import { equipo, puestoDe, reparte } from "@/public/juegos/corte/corte-reglas.js";
import { isBossGame, isTeamGame, type GameKey, type Team } from "@/lib/chests/rules";

/**
 * Los juegos de parejas («El corte de Sanji», dueño 2026-12-28). Quién va con quién sale del lugar de cada persona en la mesa: 1 y 2 son el equipo rojo,
 * 3 y 4 el azul. La cuenta es la MISMA que hace el juego (`reparte`): lo que se ve en Studio es lo que se juega.
 */

/** El equipo de cada lugar, en el mismo orden; null = el juego no es de parejas. */
export function teamsOf(game: GameKey, seats: { color: number }[]): (Team | null)[] {
  if (!isTeamGame(game)) return seats.map(() => null);
  const spots = reparte(seats.length, seats.map((s) => s.color));
  return seats.map((_, i) => equipo(puestoDe(spots, i)) as Team);
}

/** Otra forma de armar las parejas: con 4 lugares el primero se queda y los demás rotan (son 3 formas y vuelve a empezar). `back` = la de antes. */
export function turnTeams<T extends { color: number }>(seats: T[], size: number, back = false): T[] {
  const places = Math.max(size, ...seats.map((s) => s.color + 1));
  const first = places > 3 ? 1 : 0;
  const n = places - first;
  return seats.map((s) => (s.color < first ? s : { ...s, color: first + ((s.color - first + (back ? n - 1 : 1)) % n) })).sort((a, b) => a.color - b.color);
}

/**
 * Los de uno contra todos («La luz de Imu» y «Kizaru dispara», dueño 2026-12-29: «donde yo pueda seleccionar quién será»). El jefe es SIEMPRE quien está en el lugar 1; así lo
 * entienden también las reglas del juego. Cambiar de jefe = cambiar de lugar con él.
 */

/** Si es el jefe cada lugar, en el mismo orden; null = el juego no es de esos. */
export function bossesOf(game: GameKey, seats: { color: number }[]): (boolean | null)[] {
  if (!isBossGame(game)) return seats.map(() => null);
  const first = Math.min(...seats.map((s) => s.color));
  return seats.map((s) => s.color === first);
}

/** El lugar 1 nunca se queda vacío: `who` = el lugar de quien va a ser el jefe (sin eso, el que ya lo era o el que sigue). */
export function seatBoss<T extends { color: number }>(game: GameKey, seats: T[], who = Math.min(...seats.map((s) => s.color))): T[] {
  if (!isBossGame(game) || !who || !seats.some((s) => s.color === who)) return seats;
  return seats.map((s) => (s.color === who ? { ...s, color: 0 } : s.color === 0 ? { ...s, color: who } : s)).sort((a, b) => a.color - b.color);
}
