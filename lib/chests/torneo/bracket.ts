import { GAMES, GAME_KEYS, MAX_BERRIES, isBossGame, isGameKey, isTableGame, isTeamGame, type GameKey, type Text } from "@/lib/chests/rules";

/**
 * La llave de un torneo (dueño 2027-01-01: «que el bracket inicial tú lo puedas crear de una forma inteligente y justa»). Puro: lo usan el servidor, Studio, /juegos y el
 * overlay, y se prueba sin base (scripts/prueba-torneo.ts).
 *
 *   · 1 contra 1: llave de eliminación con siembra clásica (1 contra el último, 1 y 2 solo se ven en la final). Si no son 4, 8, 16…, los primeros pasan directo.
 *   · Todos contra todos (3 a 8 por partida): grupos parejos (nunca se llevan más de uno), repartidos en zigzag; pasan los mejores de cada uno y, en la ronda que sigue, quienes
 *     ya jugaron juntos quedan en grupos distintos mientras se pueda.
 *   · Cada llave puede ser a una o a varias partidas: entre dos gana quien junte la mayoría; en grupo se suman puntos por lugar.
 *   · Un empate nunca lo decide la suerte: se juega otra, o el dueño dice quién pasa.
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 64;
/** De cuántos puede ser cada partida. */
export const SIZES = [2, 3, 4, 5, 6, 7, 8] as const;
export type GamePick = "uno" | "azar" | "elige";
export type Seeding = "nivel" | "azar" | "mano";

export type TorneoConfig = {
  /** De qué live salió la gente (si se cayó y volvió, son varios); vacío = solo quien puso el dueño. */
  liveIds: string[];
  liveAt: string | null;
  /** Cuántos por partida: 2 = 1 contra 1. */
  size: number;
  /** Cuántos pasan de cada grupo; null = la mitad. */
  pass: number | null;
  /** A cuántas partidas es cada llave, y la final. */
  series: number;
  finalSeries: number;
  /** Partida por el tercer lugar (1 contra 1). */
  third: boolean;
  pick: GamePick;
  /** El juego, si es uno para todo el torneo. */
  game: GameKey | null;
  /** De cuáles se sortea; vacío = de todos los que sirven. */
  pool: GameKey[];
  /** Al azar: el mismo juego para toda la ronda. */
  sameRound: boolean;
  seeding: Seeding;
  /** Sin Kamikaze ni Maldad: nadie queda fuera por el destino. */
  clean: boolean;
  /** Entrar cuesta una ficha (a quien tenga). */
  spend: boolean;
  /** Al terminar una partida, llama sola a la que sigue. */
  auto: boolean;
  /** Berries del 1.º al 4.º lugar. */
  berries: number[];
  prizes: { id: number; place: number }[];
};

export type TorneoPlayer = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** Cuántas fichas compró en ese live. */
  fichas: number;
  /** Lo agregó el dueño. */
  extra?: true;
  /** Es el dueño. */
  host?: true;
  /** La ficha que gastó para entrar. */
  ficha?: number;
  /** Qué tan bien juega (lib/chests/torneo/nivel.ts) y con cuántas partidas se sabe. */
  level: number;
  games: number;
  /** En qué lugar quedó, al terminar. */
  place?: number;
};

/** Un lugar de una partida: alguien, o de dónde va a salir. */
export type Slot = { id: number | null; from?: { match: string; place: number } };
export type PlayedGame = { game: GameKey; table: number | null; places: { id: number; place: number | null; score: number }[] };
export type TorneoMatch = {
  /** "r2m1" = ronda 2, partida 1; "t" = por el tercer lugar. */
  id: string;
  round: number;
  n: number;
  slots: Slot[];
  /** Un juego por cada partida de la serie; null = falta elegirlo. */
  games: (GameKey | null)[];
  plays: PlayedGame[];
  /** La mesa que la está jugando o esperando. */
  table: number | null;
  /** Se está preparando su mesa (hora en ms). */
  calling?: number;
  /** El dueño canceló su mesa: no se llama sola. */
  held?: true;
  /** Cuántos pasan. */
  pass: number;
  /** Cómo quedaron, del primero al último; null = todavía no se decide. */
  rank: number[] | null;
  /** La decidió el dueño, o pasó directo. */
  by?: "mano" | "pase";
};

export const THIRD = "t";

// ─── Ajustes ──────────────────────────────────────────────────────────────

export const DEFAULT_CONFIG: TorneoConfig = { liveIds: [], liveAt: null, size: 2, pass: null, series: 1, finalSeries: 3, third: true, pick: "uno", game: "espadas", pool: [], sameRound: true, seeding: "nivel", clean: true, spend: true, auto: true, berries: [50, 25, 15, 10], prizes: [] };
/** A cuántas partidas: entre dos siempre impar. */
export const seriesOf = (size: number) => (size === 2 ? [1, 3, 5] : [1, 2, 3]);
const near = (list: readonly number[], raw: unknown, base: number) => (list.includes(raw as number) ? (raw as number) : list.includes(base) ? base : list[0]);

export function readConfig(raw: unknown, base: TorneoConfig = DEFAULT_CONFIG): TorneoConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const flag = (key: "third" | "sameRound" | "clean" | "spend" | "auto") => (typeof r[key] === "boolean" ? (r[key] as boolean) : base[key]);
  const size = near(SIZES, r.size, base.size);
  const pass = r.pass === null ? null : Number.isInteger(r.pass) ? (r.pass as number) : base.pass;
  const games = (value: unknown) => (Array.isArray(value) ? GAME_KEYS.filter((g) => value.includes(g)) : null);
  return {
    liveIds: Array.isArray(r.liveIds) ? r.liveIds.filter((id): id is string => typeof id === "string").slice(0, 10) : base.liveIds,
    liveAt: typeof r.liveAt === "string" || r.liveAt === null ? (r.liveAt as string | null) : base.liveAt,
    size,
    pass: pass === null || pass < 1 || pass >= size ? null : pass,
    series: near(seriesOf(size), r.series, base.series),
    finalSeries: near(seriesOf(size), r.finalSeries, base.finalSeries),
    third: flag("third"),
    pick: r.pick === "uno" || r.pick === "azar" || r.pick === "elige" ? r.pick : base.pick,
    game: isGameKey(r.game) ? r.game : r.game === null ? null : base.game,
    pool: games(r.pool) ?? base.pool,
    sameRound: flag("sameRound"),
    seeding: r.seeding === "nivel" || r.seeding === "azar" || r.seeding === "mano" ? r.seeding : base.seeding,
    clean: flag("clean"),
    spend: flag("spend"),
    auto: flag("auto"),
    berries: [0, 1, 2, 3].map((i) => {
      const n = Array.isArray(r.berries) ? Number(r.berries[i]) : NaN;
      return Number.isFinite(n) ? Math.min(MAX_BERRIES, Math.max(0, Math.trunc(n))) : (base.berries[i] ?? 0);
    }),
    prizes: Array.isArray(r.prizes) ? (r.prizes as { id: number; place: number }[]).filter((p) => Number.isInteger(p?.id) && p.place >= 1 && p.place <= 4).slice(0, 20) : base.prizes,
  };
}

// ─── Qué juegos sirven ────────────────────────────────────────────────────

/**
 * ¿Este juego sirve para una partida de `n`? Fuera los de una persona y los de uno contra todos (no es parejo); los de equipos, solo de 1 contra 1: en grupo ganarían varios
 * a la vez.
 */
export function fits(game: GameKey, n: number) {
  const table = GAMES[game].table;
  return Boolean(table) && isTableGame(game) && !isBossGame(game) && (n === 2 || !isTeamGame(game)) && table!.min <= n && n <= table!.max;
}
/** Los que sirven para TODOS los tamaños que va a haber. */
export const gamesFor = (sizes: number[]) => GAME_KEYS.filter((game) => sizes.every((n) => fits(game, n)));

/** No salen en el sorteo si el dueño no los marca: uno es pura suerte y el otro dura mucho. Escogidos a mano, sí. */
const NOT_DRAWN: GameKey[] = ["bigmom", "poker"];
export const drawable = (sizes: number[], pool: GameKey[]) => gamesFor(sizes).filter((g) => (pool.length ? pool.includes(g) : !NOT_DRAWN.includes(g)));

// ─── Armarla ──────────────────────────────────────────────────────────────

/** Dónde va cada sembrado en una llave de `size` (4 → 1, 4, 2, 3): los mejores se encuentran lo más tarde posible. */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) order = order.flatMap((s) => [s, order.length * 2 + 1 - s]);
  return order;
}

/** Cuánta gente hay en cada grupo y cuántos pasan, ronda por ronda. La última es la final. */
export function groupRounds(n: number, { size, pass }: Pick<TorneoConfig, "size" | "pass">): { sizes: number[]; pass: number }[] {
  const rounds: { sizes: number[]; pass: number }[] = [];
  for (let left = n; ; ) {
    const count = Math.ceil(left / size);
    const sizes = Array.from({ length: count }, (_, i) => Math.floor(left / count) + (i < left % count ? 1 : 0));
    if (count === 1) return [...rounds, { sizes, pass: 1 }];
    // Del grupo más chico siempre se va alguien: así pasar cuesta casi lo mismo en todos.
    const through = Math.max(1, Math.min(pass ?? Math.floor(size / 2), sizes.at(-1)! - 1));
    rounds.push({ sizes, pass: through });
    left = count * through;
  }
}

const blank = (id: string, round: number, n: number, slots: Slot[], pass = 1): TorneoMatch => ({ id, round, n, slots, games: [], plays: [], table: null, pass, rank: null });
const idOf = (round: number, n: number) => `r${round}m${n}`;

function duels(ids: number[], third: boolean): TorneoMatch[] {
  const rounds = Math.ceil(Math.log2(ids.length));
  const order = seedOrder(2 ** rounds);
  const all: TorneoMatch[] = [];
  for (let i = 0; i < order.length; i += 2) all.push(blank(idOf(1, i / 2 + 1), 1, i / 2 + 1, [order[i], order[i + 1]].flatMap((seed) => (seed <= ids.length ? [{ id: ids[seed - 1] }] : []))));
  for (let round = 2; round <= rounds; round += 1)
    for (let n = 1; n <= 2 ** (rounds - round); n += 1) all.push(blank(idOf(round, n), round, n, [2 * n - 1, 2 * n].map((m) => ({ id: null, from: { match: idOf(round - 1, m), place: 1 } }))));
  const semis = all.filter((m) => m.round === rounds - 1);
  // Con 3 personas uno de los dos pasó directo: quien perdió la otra ya es tercer lugar.
  if (third && semis.length === 2 && semis.every((m) => m.slots.length === 2)) all.push(blank(THIRD, rounds, 2, semis.map((m) => ({ id: null, from: { match: m.id, place: 2 } }))));
  return all;
}

/** Si aun así quedaron dos que ya jugaron juntos, se cambian por alguien del mismo lugar de otro grupo. */
function spread(made: Slot[][]) {
  const met = (group: Slot[]) => group.reduce((sum, a, i) => sum + group.slice(i + 1).filter((b) => a.from && a.from.match === b.from?.match).length, 0);
  for (let again = true; again; ) {
    again = false;
    for (const a of made)
      for (const b of made)
        for (let i = 0; a !== b && i < a.length; i += 1)
          for (let j = 0; j < b.length; j += 1) {
            if (a[i].from?.place !== b[j].from?.place) continue;
            const before = met(a) + met(b);
            [a[i], b[j]] = [b[j], a[i]];
            if (met(a) + met(b) < before) again = true;
            else [a[i], b[j]] = [b[j], a[i]];
          }
  }
}

function groups(ids: number[], config: TorneoConfig): TorneoMatch[] {
  const all: TorneoMatch[] = [];
  /** Quién entra a la ronda, del mejor al peor sembrado; `from` = de qué grupo viene. */
  let coming: Slot[] = ids.map((id) => ({ id }));
  groupRounds(ids.length, config).forEach(({ sizes, pass }, i) => {
    const round = i + 1;
    const made = sizes.map((_, n): Slot[] => (void n, []));
    coming.forEach((slot, k) => {
      // En zigzag: el 1 al primer grupo, el 2 al segundo… y de regreso.
      const [row, col] = [Math.floor(k / sizes.length), k % sizes.length];
      const turn = row % 2 ? sizes.length - 1 - col : col;
      const best = made
        .map((group, n) => ({ n, room: group.length < sizes[n], met: slot.from ? group.filter((s) => s.from?.match === slot.from!.match).length : 0, full: group.length, off: Math.abs(n - turn) }))
        .filter((g) => g.room)
        .sort((a, b) => a.met - b.met || a.full - b.full || a.off - b.off)[0];
      made[best.n].push(slot);
    });
    spread(made);
    const matches = made.map((slots, n) => blank(idOf(round, n + 1), round, n + 1, slots, pass));
    all.push(...matches);
    // Primero todos los primeros lugares, luego los segundos…
    coming = Array.from({ length: pass }, (_, p) => matches.map((m): Slot => ({ id: null, from: { match: m.id, place: p + 1 } }))).flat();
  });
  return all;
}

/** `ids` = la gente en orden de siembra. Todavía sin juegos (`dealGames`). */
export const buildMatches = (ids: number[], config: TorneoConfig): TorneoMatch[] => (ids.length < MIN_PLAYERS ? [] : settle(config.size === 2 ? duels(ids, config.third) : groups(ids, config)));

export const lastRound = (matches: TorneoMatch[]) => Math.max(0, ...matches.map((m) => m.round));
export const finalOf = (matches: TorneoMatch[]) => matches.find((m) => m.round === lastRound(matches) && m.id !== THIRD) ?? null;
/** Las que de verdad se juegan (no los pases directos). */
export const realMatches = (matches: TorneoMatch[]) => matches.filter((m) => m.slots.length > 1);
export const roundsOf = (matches: TorneoMatch[]) => Array.from({ length: lastRound(matches) }, (_, i) => matches.filter((m) => m.round === i + 1 && m.id !== THIRD));

/**
 * El juego de cada partida. `rand(n)` = un número de 0 a n−1 (en el servidor, `crypto.randomInt`). `old` = la llave de antes: lo que ya se había elegido o sorteado se
 * queda si todavía sirve. Al azar no se repite un juego hasta que salieron todos.
 */
export function dealGames(matches: TorneoMatch[], config: TorneoConfig, rand: (n: number) => number, old: TorneoMatch[] = []): TorneoMatch[] {
  const end = finalOf(matches)?.id;
  const before = new Map(old.map((m) => [m.id, m.games]));
  /** Elegidos a mano: una partida nueva toma el de su ronda, si es el mismo para todas. */
  const ofRound = (round: number, i: number) => {
    const all = new Set(old.filter((m) => m.round === round && m.slots.length > 1 && m.id !== THIRD && i < m.games.length).map((m) => m.games[i]));
    return all.size === 1 ? Array.from(all)[0] : null;
  };
  const used = new Map<GameKey, number>();
  const draw = (sizes: number[], not: GameKey[]): GameKey | null => {
    const good = drawable(sizes, config.pool);
    const fresh = good.filter((g) => !not.includes(g));
    const list = fresh.length ? fresh : good;
    if (!list.length) return null;
    const least = Math.min(...list.map((g) => used.get(g) ?? 0));
    const few = list.filter((g) => (used.get(g) ?? 0) === least);
    const game = few[rand(few.length)];
    used.set(game, least + 1);
    return game;
  };
  const shared = new Map<string, GameKey | null>();
  return matches.map((m) => {
    if (m.slots.length < 2) return { ...m, games: [] };
    const count = m.id === end ? config.finalSeries : config.series;
    const kept = before.get(m.id) ?? [];
    const games: (GameKey | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      if (config.pick === "uno") games.push(config.game && fits(config.game, m.slots.length) ? config.game : null);
      else if (config.pick === "elige") games.push([kept[i], ofRound(m.round, i), games[0]].find((g) => g && fits(g, m.slots.length)) ?? null);
      else {
        // Toda la ronda juega lo mismo: tiene que servir para todos sus grupos. El tercer lugar juega lo que la final.
        const key = `${m.round}-${i}`;
        const peers = matches.filter((x) => x.round === m.round && x.slots.length > 1).map((x) => x.slots.length);
        const ok = (g: GameKey | null | undefined): g is GameKey => Boolean(g && !games.includes(g) && drawable(config.sameRound ? peers : [m.slots.length], config.pool).includes(g));
        if (config.sameRound && shared.has(key)) games.push(shared.get(key)!);
        else {
          const game = ok(kept[i]) ? kept[i] : draw(config.sameRound ? peers : [m.slots.length], games.filter((g): g is GameKey => g !== null));
          if (ok(kept[i])) used.set(kept[i]!, (used.get(kept[i]!) ?? 0) + 1);
          if (config.sameRound) shared.set(key, game);
          games.push(game);
        }
      }
    }
    return { ...m, games };
  });
}

// ─── Jugarla ──────────────────────────────────────────────────────────────

/** Quién ganó esa partida, si alguien quedó solo en primer lugar. */
const winnerOf = (play: PlayedGame) => {
  const first = play.places.filter((p) => p.place === 1);
  return first.length === 1 ? first[0].id : null;
};
/** Lo que lleva cada quien en esa llave: partidas ganadas (1 contra 1) o puntos (grupo: el último 1, el que sigue 2…; quien no jugó, 0). */
export function tally(match: TorneoMatch): Map<number, { points: number; wins: number; last: number }> {
  const sum = new Map(match.slots.flatMap((s): [number, { points: number; wins: number; last: number }][] => (s.id === null ? [] : [[s.id, { points: 0, wins: 0, last: 99 }]])));
  const duel = match.slots.length === 2;
  for (const play of match.plays) {
    const won = winnerOf(play);
    for (const p of play.places) {
      const row = sum.get(p.id);
      if (!row) continue;
      row.points += duel ? Number(won === p.id) : p.place ? match.slots.length - p.place + 1 : 0;
      row.wins += Number(won === p.id);
      row.last = p.place ?? 99;
    }
  }
  return sum;
}

type Verdict = { rank: number[] | null; /** Hay que jugar otra: quedaron iguales justo donde se decide. */ tie: boolean };
/** ¿Ya se decidió? */
export function verdict(match: TorneoMatch): Verdict {
  const sum = tally(match);
  const order = match.slots.flatMap((s) => (s.id === null ? [] : [s.id]));
  if (match.slots.length === 2) {
    const need = Math.ceil(Math.max(1, match.games.length) / 2);
    const won = order.find((id) => sum.get(id)!.wins >= need);
    return { rank: won === undefined ? null : [won, ...order.filter((id) => id !== won)], tie: won === undefined && match.plays.length >= match.games.length };
  }
  if (match.plays.length < Math.max(1, match.games.length)) return { rank: null, tie: false };
  const by = (a: number, b: number) => {
    const [x, y] = [sum.get(a)!, sum.get(b)!];
    return y.points - x.points || y.wins - x.wins || x.last - y.last;
  };
  const rank = [...order].sort(by);
  // Nadie pasa (ni gana) por ir antes en la lista.
  const tie = match.pass < rank.length && by(rank[match.pass - 1], rank[match.pass]) === 0;
  return { rank: tie ? null : rank, tie };
}

/** Pone al día la llave: quién pasó directo, quién ganó y a dónde va. */
export function settle(matches: TorneoMatch[]): TorneoMatch[] {
  const done = new Map<string, TorneoMatch>();
  for (const old of [...matches].sort((a, b) => a.round - b.round)) {
    const slots = old.slots.map((s) => (s.from ? { ...s, id: done.get(s.from.match)?.rank?.[s.from.place - 1] ?? null } : s));
    let m: TorneoMatch = { ...old, slots };
    if (slots.length === 1) m = { ...m, rank: [slots[0].id!], by: "pase" };
    else if (m.by !== "mano") m = { ...m, rank: slots.every((s) => s.id !== null) && m.plays.length ? verdict(m).rank : null };
    done.set(m.id, m);
  }
  return matches.map((m) => done.get(m.id)!);
}

/** El juego que le toca a esa llave; si hay que desempatar, otra vez el último. */
export const gameNow = (m: TorneoMatch): GameKey | null => m.games[Math.min(m.plays.length, m.games.length - 1)] ?? null;
export const isReady = (m: TorneoMatch) => m.slots.length > 1 && m.rank === null && m.slots.every((s) => s.id !== null);
/** En qué orden se juegan: por ronda, y el tercer lugar antes de la final. */
export const inOrder = (matches: TorneoMatch[]) => [...realMatches(matches)].sort((a, b) => a.round - b.round || Number(b.id === THIRD) - Number(a.id === THIRD) || a.n - b.n);
/** La que sigue: la primera con su gente completa y su juego elegido. */
export const nextMatch = (matches: TorneoMatch[]) => inOrder(matches).find((m) => isReady(m) && !m.held && gameNow(m)) ?? null;
/** ¿Alguien que sale de aquí ya jugó la que sigue? Entonces ya no se puede repetir. */
export const canRedo = (matches: TorneoMatch[], id: string) => matches.every((m) => !m.slots.some((s) => s.from?.match === id) || (!m.plays.length && m.table === null && !m.calling && m.by !== "mano"));
export const isOver = (matches: TorneoMatch[]) => matches.length > 0 && matches.every((m) => m.rank !== null);

/** En qué lugar va (o quedó) cada quien: quien llegó más lejos, antes. Los que cayeron en la misma ronda comparten lugar. */
export function standings(matches: TorneoMatch[]): Map<number, number> {
  const places = new Map<number, number>();
  const final = finalOf(matches);
  if (!final?.rank) return places;
  const put = (ids: number[], place: number) => ids.forEach((id) => places.has(id) || places.set(id, place));
  final.rank.forEach((id, i) => put([id], i + 1));
  const third = matches.find((m) => m.id === THIRD);
  third?.rank?.forEach((id) => put([id], places.size + 1));
  for (let round = final.round - 1; round > 0; round -= 1) put(matches.filter((m) => m.round === round).flatMap((m) => m.rank?.slice(m.pass) ?? []), places.size + 1);
  return places;
}

/** Cambia a alguien por otra persona en toda la llave (antes de terminar su primera partida). */
export const swapPerson = (matches: TorneoMatch[], out: number, into: number) => settle(matches.map((m) => ({ ...m, slots: m.slots.map((s) => (s.id === out ? { ...s, id: into } : s)) })));
export const hasPlayed = (matches: TorneoMatch[], id: number) => matches.some((m) => m.slots.length > 1 && m.slots.some((s) => s.id === id) && (m.plays.length > 0 || m.by === "mano"));

// ─── Cómo se dice ─────────────────────────────────────────────────────────

const DUEL_ROUNDS: Text[] = [{ es: "Final", en: "Final" }, { es: "Semifinal", en: "Semifinal" }, { es: "Cuartos", en: "Quarterfinals" }, { es: "Octavos", en: "Round of 16" }, { es: "Dieciseisavos", en: "Round of 32" }, { es: "Ronda de 64", en: "Round of 64" }];
/** «Final», «Semifinal», «Cuartos»…; en grupos, «Ronda 1» hasta llegar a la semifinal. */
export function roundName(matches: TorneoMatch[], round: number): Text {
  const left = lastRound(matches) - round;
  const duel = matches.every((m) => m.slots.length <= 2);
  return duel ? (DUEL_ROUNDS[left] ?? { es: `Ronda ${round}`, en: `Round ${round}` }) : left < 2 && round > 0 ? DUEL_ROUNDS[left] : { es: `Ronda ${round}`, en: `Round ${round}` };
}
export function matchName(matches: TorneoMatch[], m: TorneoMatch): Text {
  if (m.id === THIRD) return { es: "Tercer lugar", en: "Third place" };
  const name = roundName(matches, m.round);
  // Se cuentan solo las que se juegan, no los pases directos.
  const peers = matches.filter((x) => x.round === m.round && x.id !== THIRD && x.slots.length > 1);
  if (peers.length < 2) return name;
  const n = peers.findIndex((x) => x.id === m.id) + 1;
  // Los grupos van con letra: «Ronda 1 A».
  return matches.some((x) => x.slots.length > 2) ? { es: `${name.es} ${String.fromCharCode(64 + n)}`, en: `${name.en} ${String.fromCharCode(64 + n)}` } : { es: `${name.es} ${n}`, en: `${name.en.replace(/s$/, "")} #${n}` };
}
const ORDINAL = ["", "1st", "2nd", "3rd"];
/** De dónde va a salir quien falta: «Gana Cuartos 2», «2.º de Ronda 1 C». */
export function slotText(matches: TorneoMatch[], slot: Slot): Text {
  const m = matches.find((x) => x.id === slot.from?.match);
  if (!m) return { es: "Por definir", en: "To be decided" };
  const name = matchName(matches, m);
  if (m.slots.length <= 2) return slot.from!.place === 1 ? { es: `Gana ${name.es}`, en: `Winner of ${name.en}` } : { es: `Pierde ${name.es}`, en: `Loser of ${name.en}` };
  return { es: `${slot.from!.place}.º de ${name.es}`, en: `${ORDINAL[slot.from!.place] ?? `${slot.from!.place}th`} in ${name.en}` };
}
/** «1 contra 1» o «Todos contra todos, de 4». */
export const formatText = (size: number): Text => (size === 2 ? { es: "1 contra 1", en: "1 vs 1" } : { es: `Todos contra todos, de ${size}`, en: `Free-for-all, ${size} players` });
