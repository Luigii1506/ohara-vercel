import { equipo, puestoDe, reparte } from "@/public/juegos/corte/corte-reglas.js";
import { reparte as bandos } from "@/public/juegos/futbol/futbol-reglas.js";
import { reparte as cuerda } from "@/public/juegos/jala/jala-reglas.js";
import { isBossGame, isTeamGame, type GameKey, type Team } from "@/lib/chests/rules";

/**
 * Los juegos de equipos. Quién va con quién sale del lugar de cada persona en la mesa: en «El corte de Sanji» (dueño 2026-12-28) 1 y 2 son el equipo rojo y 3 y 4 el azul;
 * en «Futbol pirata» y «La cuerda de Enies Lobby» (hasta 4 contra 4) se van turnando, para que siempre queden parejos. La cuenta es la MISMA que hace el juego (`reparte`): lo que se ve en Studio es lo que se juega.
 */

/** El equipo de cada lugar, en el mismo orden; null = el juego no es de equipos. */
export function teamsOf(game: GameKey, seats: { color: number }[]): (Team | null)[] {
  if (!isTeamGame(game)) return seats.map(() => null);
  if (game === "futbol") return bandos(seats.length, seats.map((s) => s.color)) as Team[];
  if (game === "jala") return cuerda(seats.length, seats.map((s) => s.color)) as Team[];
  const spots = reparte(seats.length, seats.map((s) => s.color));
  return seats.map((_, i) => equipo(puestoDe(spots, i)) as Team);
}

/** Otra forma de armar los equipos: el primero se queda y los demás rotan (con 4 lugares son 3 formas; con 8, 7, y vuelve a empezar). `back` = la de antes. */
export function turnTeams<T extends { color: number }>(seats: T[], size: number, back = false): T[] {
  const places = Math.max(size, ...seats.map((s) => s.color + 1));
  const first = places > 3 ? 1 : 0;
  const n = places - first;
  return seats.map((s) => (s.color < first ? s : { ...s, color: first + ((s.color - first + (back ? n - 1 : 1)) % n) })).sort((a, b) => a.color - b.color);
}

/**
 * Los de uno contra todos («La luz de Imu» y «Kizaru dispara», dueño 2026-12-29: «donde yo pueda seleccionar quién será»). El jefe es SIEMPRE quien está en el lugar 1; así lo
 * entienden también las reglas del juego. Cambiar de jefe = cambiar de lugar con él. Con dos Kizarus (dueño 2026-12-31) son los dos primeros lugares; cuántos son lo
 * dice `bossesIn` (rules.ts) y aquí llega como `count`.
 */

/** Un lugar. `host` = es el dueño; `corre` = juega contra el jefe y nunca le toca serlo. */
type Spot = { color: number; host?: true; corre?: true };
const byColor = (a: Spot, b: Spot) => a.color - b.color;
/** El primero que puede ser el jefe; Infinity = todavía nadie. */
const firstOf = (seats: Spot[]) => Math.min(...seats.filter((s) => !s.corre).map((s) => s.color));

/** Los lugares de los jefes, en orden. */
const chiefsOf = (seats: Spot[], count: number) => seats.filter((s) => !s.corre).map((s) => s.color).sort((a, b) => a - b).slice(0, count);

/** Si es el jefe (o uno de los `count`) cada lugar, en el mismo orden; null = el juego no es de esos. */
export function bossesOf(game: GameKey, seats: Spot[], count = 1): (boolean | null)[] {
  if (!isBossGame(game)) return seats.map(() => null);
  const chiefs = chiefsOf(seats, count);
  return seats.map((s) => chiefs.includes(s.color));
}

/**
 * El lugar 1 nunca se queda vacío. `who` = el lugar de quien va a ser el jefe: si no es el dueño, él corre con los demás. Sin `who`, el que ya lo era o el
 * que sigue, nunca el dueño que quiso jugar contra el jefe (dueño 2026-12-29: «ser el jugador y no Imu»).
 * Con dos jefes, el nuevo entra primero y se va el segundo (o el otro, si el segundo es `keep`: el dueño se queda). `instead` = en lugar de quién exactamente.
 */
export function seatBoss<T extends Spot>(game: GameKey, seats: T[], who?: number, { count = 1, keep = seats.find((s) => s.host)?.color, instead }: { count?: number; keep?: number; instead?: number } = {}): T[] {
  if (!isBossGame(game)) return seats;
  const first = who ?? firstOf(seats);
  if (!seats.some((s) => s.color === first)) return seats;
  // A dónde va cada quien; los que no están aquí no se mueven.
  const to = new Map<number, number>([[first, 0], [0, first]]);
  const chiefs = who === undefined ? [] : chiefsOf(seats, count);
  if (count > 1 && chiefs.length > 1) {
    if (chiefs.includes(first)) return seats;
    const out = instead !== undefined && chiefs.includes(instead) ? instead : chiefs.filter((c) => c !== keep).at(-1)!;
    const stay = chiefs.find((c) => c !== out)!;
    to.clear();
    to.set(first, 0).set(stay, 1);
    // El que sale, y quien estuviera en los dos primeros lugares sin ser jefe, toman los que se desocuparon.
    const free = [first, stay, out].filter((c) => c > 1);
    [out, ...[0, 1].filter((c) => ![first, stay, out].includes(c))].forEach((c, i) => to.set(c, free[i]));
  }
  const next = seats.map((s) => (to.has(s.color) && to.get(s.color) !== s.color ? { ...s, color: to.get(s.color)! } : s)).sort(byColor);
  return who === undefined ? next : next.map((s) => (s.host ? sideOf(s, s.color >= count) : s));
}
/** El lugar del dueño, del lado que escogió. */
export function sideOf<T extends Spot>({ corre: _corre, ...seat }: T, corre: boolean) {
  return (corre ? { ...seat, corre } : seat) as T;
}
/** Quien juega contra el jefe va en el último lugar: al empezar, el jefe es el primero de los que sí llegaron, y así nunca es él. */
export function seatLast<T extends Spot>(seats: T[], size: number): T[] {
  const mine = seats.find((s) => s.corre);
  const last = size - 1;
  if (!mine || mine.color === last) return seats;
  return seats.map((s) => (s === mine ? { ...s, color: last } : s.color === last ? { ...s, color: mine.color } : s)).sort(byColor);
}
