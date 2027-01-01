import { lapText, type LapTrack } from "@/lib/chests/laps";
import { GAMES, isTableGame, levelName, type GameKey, type GameLevel } from "@/lib/chests/rules";

/**
 * Ranking de los juegos (dueño 2026-12-29: «una sección de rankings con el historial de las partidas, ranking global de cada juego, récords»).
 * Puro: de la lista de partidas terminadas saca la tabla, las marcas, los récords y la ficha de cada quien. Lo que lee la base y quién puede
 * salir en público está en rankingServer.ts.
 *
 *   · Los de mesa se ordenan por partidas GANADAS (no por puntos: el marcador de una mesa de 8 no se compara con el de una de 2). Con las mismas,
 *     quien ganó más de las que jugó. Una mesa donde solo quedó una persona no cuenta.
 *   · Los de una persona (tren, cofres), por su mejor marca.
 *   · «Mejor marca» solo donde el marcador dice qué tan bien jugaste. Donde es a tantas rondas siempre acaba en 2 o 3: ahí el récord es la racha.
 */
const MARKS = new Set<GameKey>(["dice", "domino", "lluvia", "haki", "cuerda", "mantra", "caceria", "saqueo", "foto", "mueca", "colores", "plaga", "crocodile", "libro", "castillo", "banquete", "pajaros", "impel", "dressrosa", "jala", "tren", "cofres"]);
export const hasMark = (game: GameKey) => MARKS.has(game);

export type TrenMode = "clasico" | "libre";
export type RankPlay = {
  id: number;
  who: number;
  game: GameKey;
  score: number;
  place: number | null;
  table: number | null;
  /** Cuándo terminó. */
  at: number;
  live: string | null;
  /** null = de antes de que se guardara. */
  level: GameLevel | null;
  mode: TrenMode | null;
  /** Duelo de espadas: su reacción más rápida, en milisegundos. */
  reflex: number | null;
  /** Carrera de wavers: su mejor vuelta en cada pista, en milisegundos. */
  laps: Partial<Record<LapTrack, number>> | null;
  /** De una sala privada («Invitar a jugar»). */
  guest: boolean;
  /** Se ve en el historial, pero no cuenta: la sacó el dueño, o se jugó con otra forma de contar. */
  out: boolean;
};

/** Una partida: la mesa completa, o la de una persona. `key` = "t138" (mesa) | "p242" (partida sola). */
export type Match = Pick<RankPlay, "game" | "at" | "live" | "level" | "mode" | "guest"> & { key: string; table: number | null; plays: RankPlay[] };

/** De la más nueva a la más vieja; en cada una, del primer lugar al último. */
export function matchesOf(plays: RankPlay[]): Match[] {
  const tables = new Map<string, Match>();
  for (const p of plays) {
    const key = p.table !== null && isTableGame(p.game) ? `t${p.table}` : `p${p.id}`;
    const match = tables.get(key);
    if (match) {
      match.plays.push(p);
      match.at = Math.max(match.at, p.at);
    } else tables.set(key, { key, table: p.table, game: p.game, at: p.at, live: p.live, level: p.level, mode: p.mode, guest: p.guest, plays: [p] });
  }
  const all = Array.from(tables.values());
  for (const m of all) m.plays.sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.score - a.score || a.id - b.id);
  return all.sort((a, b) => b.at - a.at || b.plays[0].id - a.plays[0].id);
}

/** De mesa y con alguien a quien ganarle. */
const contest = (m: Match) => isTableGame(m.game) && m.plays.filter((p) => p.place !== null).length > 1;

export type Mark = { play: number; score: number; level: GameLevel | null; mode: TrenMode | null; at: number };
export type Stand = { who: number; place: number; wins: number; games: number; /** Las más que ha ganado seguidas. */ streak: number; /** Las que lleva seguidas. */ now: number; best: Mark | null };

/** `skip` = quién juega pero no sale en la tabla (quien pidió no salir, quien no tiene usuario de Palmstreet). */
export function standings(matches: Match[], game: GameKey | null, skip: ReadonlySet<number> = new Set()): Stand[] {
  const solo = game !== null && !isTableGame(game);
  const all = new Map<number, Stand>();
  // De la más vieja a la más nueva, para las rachas.
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    if (game ? m.game !== game || (!solo && !contest(m)) : !contest(m)) continue;
    for (const p of m.plays) {
      if (p.out || skip.has(p.who) || (!solo && p.place === null)) continue;
      let s = all.get(p.who);
      if (!s) all.set(p.who, (s = { who: p.who, place: 0, wins: 0, games: 0, streak: 0, now: 0, best: null }));
      s.games += 1;
      const won = p.place === 1;
      s.wins += Number(won);
      s.now = won ? s.now + 1 : 0;
      s.streak = Math.max(s.streak, s.now);
      if (game && hasMark(game) && p.score > (s.best?.score ?? 0)) s.best = { play: p.id, score: p.score, level: p.level, mode: p.mode, at: p.at };
    }
  }
  const rows = Array.from(all.values());
  if (solo) rows.sort((a, b) => (b.best?.score ?? 0) - (a.best?.score ?? 0) || (a.best?.at ?? 0) - (b.best?.at ?? 0));
  // Con las mismas ganadas va arriba quien necesitó menos partidas; sin ninguna, quien más lo ha intentado.
  else rows.sort((a, b) => b.wins - a.wins || (a.wins ? a.games - b.games : b.games - a.games) || b.streak - a.streak || a.who - b.who);
  const same = (a: Stand, b: Stand) => (solo ? (a.best?.score ?? 0) === (b.best?.score ?? 0) : a.wins === b.wins && a.games === b.games);
  rows.forEach((s, i) => (s.place = i && same(s, rows[i - 1]) ? rows[i - 1].place : i + 1));
  return rows;
}

/** La mejor marca de cada quien, de la más alta a la más baja. Con la misma, quien la hizo primero. */
export const marksOf = (rows: Stand[]) =>
  rows.flatMap((s) => (s.best ? [{ who: s.who, ...s.best }] : [])).sort((a, b) => b.score - a.score || a.at - b.at);

/** Cada pareja que se ha enfrentado: cuántas veces quedó arriba uno y cuántas el otro. */
export type Pair = { a: number; b: number; over: number; under: number; times: number };
function pairsOf(matches: Match[], skip: ReadonlySet<number>) {
  const pairs = new Map<string, Pair>();
  for (const m of matches) {
    if (!contest(m)) continue;
    const plays = m.plays.filter((p) => p.place !== null && !p.out && !skip.has(p.who));
    for (const [i, p] of Array.from(plays.entries()))
      for (const q of plays.slice(i + 1)) {
        if (p.who === q.who) continue;
        const [x, y] = p.who < q.who ? [p, q] : [q, p];
        const key = `${x.who}-${y.who}`;
        const pair = pairs.get(key) ?? { a: x.who, b: y.who, over: 0, under: 0, times: 0 };
        pair.times += 1;
        if (x.place! < y.place!) pair.over += 1;
        else if (y.place! < x.place!) pair.under += 1;
        pairs.set(key, pair);
      }
  }
  return Array.from(pairs.values());
}

const LAP_TRACKS: readonly LapTrack[] = ["playa", "bosque", "tormenta"];
export type RecordKind = "mark" | LapTrack | "wins" | "streak" | "reflex" | "allround" | "played" | "duel" | "kamikaze" | "victim";
export type GameRecord = {
  kind: RecordKind;
  who: number;
  value: number;
  /** En «duel», contra quién y cuántas ganó. */
  rival?: number;
  rivalValue?: number;
  level?: GameLevel | null;
  mode?: TrenMode | null;
  at?: number;
  play?: number;
  /** Cuántos más tienen lo mismo. */
  tied: number;
};

export type Sacrifice = { table: number; game: GameKey; live: string | null; at: number; guest: boolean; killer: number; victim: number };

/** Alguien y cuántas veces; con las mismas, el mismo lugar. */
export type Times = { who: number; times: number; place: number };
/** Quién se llevó a quién, cuántas veces y cuándo fue la última. */
export type BoomPair = { killer: number; victim: number; times: number; at: number; game: GameKey };
const timesOf = (ids: number[]): Times[] => {
  const times = new Map<number, number>();
  for (const id of ids) times.set(id, (times.get(id) ?? 0) + 1);
  const rows = Array.from(times, ([who, n]) => ({ who, times: n, place: 0 })).sort((a, b) => b.times - a.times || a.who - b.who);
  rows.forEach((r, i) => (r.place = i && rows[i - 1].times === r.times ? rows[i - 1].place : i + 1));
  return rows;
};
/** Los sacrificios (dueño 2026-12-29: «quién más ha sacrificado, a quién han sacrificado y quién a quién»). En «quién a quién» salen todos; en las listas, no los de `skip`. */
export function boomsOf(sacrifices: Sacrifice[], game: GameKey | null, skip: ReadonlySet<number> = new Set()) {
  const booms = game ? sacrifices.filter((s) => s.game === game) : sacrifices;
  const pairs = new Map<string, BoomPair>();
  for (const { killer, victim, at, game: where } of booms) {
    const key = `${killer}-${victim}`;
    const pair = pairs.get(key);
    if (!pair) pairs.set(key, { killer, victim, times: 1, at, game: where });
    else {
      pair.times += 1;
      if (at > pair.at) Object.assign(pair, { at, game: where });
    }
  }
  return {
    total: booms.length,
    killers: timesOf(booms.map((s) => s.killer).filter((id) => !skip.has(id))),
    victims: timesOf(booms.map((s) => s.victim).filter((id) => !skip.has(id))),
    pairs: Array.from(pairs.values()).sort((a, b) => b.times - a.times || b.at - a.at),
  };
}

/** Los récords de un juego o, sin juego, los de todos juntos. Solo salen los que ya significan algo (ganar una vez no es récord, una racha de 1 no es racha). */
export function recordsOf(matches: Match[], game: GameKey | null, sacrifices: Sacrifice[], skip: ReadonlySet<number> = new Set()): GameRecord[] {
  const inGame = game ? matches.filter((m) => m.game === game) : matches;
  const rows = standings(matches, game, skip);
  const table = !game || isTableGame(game);
  const top = <T,>(kind: RecordKind, all: T[], value: (one: T) => number, who: (one: T) => number, min: number): GameRecord[] => {
    const best = Math.max(0, ...all.map(value));
    const first = all.filter((one) => value(one) === best);
    return best >= min ? [{ kind, who: who(first[0]), value: best, tied: first.length - 1 }] : [];
  };
  const count = (ids: number[]) => {
    const times = new Map<number, number>();
    for (const id of ids) if (!skip.has(id)) times.set(id, (times.get(id) ?? 0) + 1);
    return Array.from(times);
  };
  const marks = marksOf(rows);
  const reflexes = inGame.flatMap((m) => m.plays.filter((p) => p.reflex !== null && !p.out && !skip.has(p.who))).sort((a, b) => a.reflex! - b.reflex! || a.at - b.at);
  const wonGames = new Map<number, Set<GameKey>>();
  if (!game) for (const m of matches) if (contest(m)) for (const p of m.plays) if (p.place === 1 && !p.out && !skip.has(p.who)) wonGames.set(p.who, (wonGames.get(p.who) ?? new Set()).add(m.game));
  const duel = table ? pairsOf(inGame, skip).sort((a, b) => b.times - a.times || Math.abs(a.over - a.under) - Math.abs(b.over - b.under))[0] : undefined;
  const boom = sacrifices.filter((s) => !game || s.game === game);
  const reflex = reflexes[0] ? [{ kind: "reflex" as const, who: reflexes[0].who, value: reflexes[0].reflex!, level: reflexes[0].level, at: reflexes[0].at, play: reflexes[0].id, tied: 0 }] : [];
  const laps = game === "wavers" ? LAP_TRACKS.flatMap((kind): GameRecord[] => {
    const best = inGame.flatMap((m) => m.plays.filter((p) => p.laps?.[kind] && !p.out && !skip.has(p.who))).sort((a, b) => a.laps![kind]! - b.laps![kind]! || a.at - b.at)[0];
    return best ? [{ kind, who: best.who, value: best.laps![kind]!, level: best.level, at: best.at, play: best.id, tied: 0 }] : [];
  }) : [];
  return [
    ...laps,
    ...(marks[0] ? [{ kind: "mark" as const, who: marks[0].who, value: marks[0].score, level: marks[0].level, mode: marks[0].mode, at: marks[0].at, play: marks[0].play, tied: marks.filter((m) => m.score === marks[0].score).length - 1 }] : []),
    ...(game ? reflex : []),
    ...(table ? top("wins", rows, (s) => s.wins, (s) => s.who, 2) : []),
    ...(table ? top("streak", rows, (s) => s.streak, (s) => s.who, 2) : []),
    ...top("allround", Array.from(wonGames), ([, games]) => games.size, ([who]) => who, 2),
    ...top("played", rows, (s) => s.games, (s) => s.who, 2),
    ...(duel && duel.times >= 3 ? [duel.over >= duel.under ? { kind: "duel" as const, who: duel.a, value: duel.over, rival: duel.b, rivalValue: duel.under, tied: 0 } : { kind: "duel" as const, who: duel.b, value: duel.under, rival: duel.a, rivalValue: duel.over, tied: 0 }] : []),
    ...top("kamikaze", count(boom.map((s) => s.killer)), ([, n]) => n, ([who]) => who, 1),
    ...top("victim", count(boom.map((s) => s.victim)), ([, n]) => n, ([who]) => who, 2),
    ...(game ? [] : reflex),
  ];
}

export type Rival = { who: number; won: number; lost: number };
export type PlayerStats = {
  /** En todos los juegos de mesa juntos; null = nunca ha jugado uno. */
  all: Stand | null;
  games: (Stand & { game: GameKey })[];
  /** A quien más le ha ganado y quien más le ha ganado a esta persona. */
  prey: Rival | null;
  nemesis: Rival | null;
};
export function playerStats(matches: Match[], who: number, skip: ReadonlySet<number> = new Set()): PlayerStats {
  const mine = Array.from(new Set(matches.filter((m) => m.plays.some((p) => p.who === who && !p.out)).map((m) => m.game)));
  const of = (game: GameKey | null) => standings(matches, game, skip).find((s) => s.who === who) ?? null;
  const rivals = pairsOf(matches.filter((m) => m.plays.some((p) => p.who === who)), skip).flatMap((p): Rival[] => (p.a === who ? [{ who: p.b, won: p.over, lost: p.under }] : p.b === who ? [{ who: p.a, won: p.under, lost: p.over }] : []));
  const most = (of: (r: Rival) => number) => rivals.filter((r) => of(r) > 0).sort((a, b) => of(b) - of(a) || b.won + b.lost - a.won - a.lost)[0] ?? null;
  return {
    all: of(null),
    games: mine
      .flatMap((game) => {
        const s = of(game);
        return s ? [{ ...s, game }] : [];
      })
      .sort((a, b) => b.wins - a.wins || b.games - a.games || a.game.localeCompare(b.game)),
    prey: most((r) => r.won - r.lost),
    nemesis: most((r) => r.lost - r.won),
  };
}

type Text = { es: string; en: string };
const TITLES: Record<RecordKind, Text> = {
  mark: { es: "Mejor marca", en: "Best score" },
  reflex: { es: "El reflejo más rápido", en: "Fastest reflexes" },
  playa: { es: "Mejor vuelta · Playa Ángel", en: "Best lap · Angel Beach" },
  bosque: { es: "Mejor vuelta · Upper Yard", en: "Best lap · Upper Yard" },
  tormenta: { es: "Mejor vuelta · Tormenta de Enel", en: "Best lap · Enel's Storm" },
  wins: { es: "Más partidas ganadas", en: "Most wins" },
  streak: { es: "La racha más larga", en: "Longest streak" },
  allround: { es: "Gana en más juegos", en: "Wins the most games" },
  played: { es: "Quien más juega", en: "Plays the most" },
  duel: { es: "El pique más grande", en: "Biggest rivalry" },
  kamikaze: { es: "El más kamikaze", en: "Most kamikazes" },
  victim: { es: "A quien más se llevan", en: "Blown up the most" },
};
export const recordTitle = (kind: RecordKind) => TITLES[kind];
const many = (n: number, one: Text, more: Text): Text => (n === 1 ? { es: `1 ${one.es}`, en: `1 ${one.en}` } : { es: `${n} ${more.es}`, en: `${n} ${more.en}` });
export const winsText = (n: number) => many(n, { es: "ganada", en: "win" }, { es: "ganadas", en: "wins" });
export const gamesText = (n: number) => many(n, { es: "partida", en: "match" }, { es: "partidas", en: "matches" });
export const pct = (wins: number, games: number) => `${games ? Math.round((wins / games) * 100) : 0}\u00a0%`;
/** «3.º» / «#3». */
export const placeOf = (place: number, lang: keyof Text) => (lang === "es" ? `${place}.º` : `#${place}`);
const MODES: Record<TrenMode, Text> = { clasico: { es: "Clásico", en: "Classic" }, libre: { es: "Libre", en: "Free" } };
/** «Difícil», «Libre · Extremo». Vacío = de antes de que se guardara. */
export const levelText = ({ level, mode }: Pick<Mark, "level" | "mode">, lang: keyof Text) => [mode ? MODES[mode][lang] : "", level === null ? "" : levelName(level, lang)].filter(Boolean).join(" · ");
/** Lo que mide el récord: «149 carteles», «7 seguidas», «212 ms»… En un pique, «5 – 3». */
export function recordValue(r: Pick<GameRecord, "kind" | "value" | "rivalValue">, game: GameKey | null): Text {
  const n = r.value;
  switch (r.kind) {
    case "mark":
      return game ? GAMES[game].score(n) : { es: String(n), en: String(n) };
    case "playa":
    case "bosque":
    case "tormenta":
      return { es: lapText(n), en: lapText(n) };
    case "reflex":
      return { es: `${n} ms`, en: `${n} ms` };
    case "wins":
      return winsText(n);
    case "streak":
      return { es: `${n} ganadas seguidas`, en: `${n} wins in a row` };
    case "allround":
      return { es: `${n} juegos distintos`, en: `${n} different games` };
    case "played":
      return gamesText(n);
    case "duel":
      return { es: `${n} – ${r.rivalValue ?? 0}`, en: `${n} – ${r.rivalValue ?? 0}` };
    case "kamikaze":
      return many(n, { es: "sacrificio", en: "sacrifice" }, { es: "sacrificios", en: "sacrifices" });
    case "victim":
      return many(n, { es: "vez", en: "time" }, { es: "veces", en: "times" });
  }
}
