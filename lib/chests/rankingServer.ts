import prisma from "@/lib/prisma";
import { livesOf } from "@/lib/chests";
import { ChestError } from "@/lib/chests/errors";
import { boomsOf, matchesOf, marksOf, playerStats, recordsOf, standings, type GameRecord, type Match, type RankPlay, type Rival, type Sacrifice, type Stand, type Times } from "@/lib/chests/ranking";
import { GAME_KEYS, GUEST_MODE, gameOf, isGameKey, isTableGame, type GameKey, type GameLevel } from "@/lib/chests/rules";
import { whoIs } from "@/lib/chests/tables";
import { isTapLog, readTaps } from "@/lib/chests/taps";
import { foldName } from "@/lib/customers/names";
import { optOutKeys } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { shopWeekStart } from "@/lib/time/shopZone";

/**
 * De dónde sale el ranking de los juegos (el cálculo está en ranking.ts): las partidas TERMINADAS del live. No cuentan los links sin usuario, los
 * desempates, las mesas de prueba ni las compras canceladas; las salas privadas solo se ven en Studio.
 *
 * Público (/juegos → Ranking): solo el @ de Palmstreet y su foto de Palmstreet o la que subió. Nunca Berries, dinero ni ids. Quien pidió
 * `!olvidame` o no tiene cuenta de Palmstreet (su nombre puede ser el real) no sale en las tablas y en el historial dice «Alguien». La cuenta de la
 * tienda juega, pero no compite.
 */

type Row = { id: number; who: number; game: string; score: number; place: number | null; table: number | null; at: Date; live: string | null; tableLevel: number | null; mode: string | null; v: string | null; dif: string | null; ruta: string | null; reflex: number | null; unranked: boolean };
type Face = { id: number; name: string; avatarUrl: string | null; /** Puede salir con su nombre en público. */ shown: boolean; /** Sale en las tablas. */ ranked: boolean };

/** Menos que esto no es reaccionar: es atinarle. */
const REFLEX_MIN = 150;
/** El tren cambió su forma de contar: las marcas de antes no se comparan. */
const TREN_FROM = 4;

const levelOfRow = (r: Row): GameLevel | null => {
  const raw = r.game === "tren" ? r.dif : r.game === "cofres" ? (r.ruta ?? "0") : r.tableLevel;
  const n = raw === null ? NaN : Number(raw);
  return n >= 0 && n <= 4 ? (n as GameLevel) : null;
};

async function read() {
  const [rows, boom, hidden] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT p.id, p."customerId" AS who, p.game, p.keys AS score, p.place, p."tableId" AS "table", coalesce(p."endedAt", p."createdAt") AS at, p."liveId" AS live,
        t.level AS "tableLevel", t.mode, p.setup->>'v' AS v, p.setup->>'dif' AS dif, p.setup->>'level' AS ruta, p."unrankedAt" IS NOT NULL AS unranked,
        CASE WHEN p.game = 'espadas' AND jsonb_typeof(p.log->'t') = 'array'
          THEN (SELECT min(x::int) FROM jsonb_array_elements_text(p.log->'t') x WHERE x ~ '^[0-9]{1,6}$' AND x::int >= ${REFLEX_MIN}) END AS reflex
      FROM "ChestPlay" p LEFT JOIN "GameTable" t ON t.id = p."tableId"
      WHERE p.status = 'DONE' AND p."voidedAt" IS NULL AND p.source NOT IN ('link', 'tiebreak') AND (t.id IS NULL OR NOT t.test)`,
    prisma.gameSacrifice.findMany({ select: { tableId: true, game: true, liveId: true, guest: true, killerId: true, victimId: true, at: true }, orderBy: { id: "asc" } }),
    optOutKeys("palmstreet"),
  ]);
  const plays = rows.flatMap((r): RankPlay[] =>
    isGameKey(r.game)
      ? [{ id: r.id, who: r.who, game: r.game, score: r.score, place: r.place, table: r.table, at: r.at.getTime(), live: r.live, level: levelOfRow(r), mode: r.game === "tren" ? (Number(r.v) >= 5 ? "libre" : "clasico") : null, reflex: r.reflex, guest: r.mode === GUEST_MODE, out: r.unranked || (r.game === "tren" && Number(r.v ?? 1) < TREN_FROM) }]
      : [],
  );
  const sacrifices = boom.map((s): Sacrifice => ({ table: s.tableId, game: gameOf(s.game), live: s.liveId, at: s.at.getTime(), guest: s.guest, killer: s.killerId, victim: s.victimId }));
  const ids = Array.from(new Set([...plays.map((p) => p.who), ...sacrifices.flatMap((s) => [s.killer, s.victim])]));
  const customers = await prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } } });
  const faces = new Map(
    customers.map((c): [number, Face] => {
      const keys = c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => i.key.slice(3));
      const shown = keys.length > 0 && !keys.some((k) => hidden.has(k));
      return [c.id, { id: c.id, name: whoIs(c).name, avatarUrl: c.avatarUrl, shown, ranked: !keys.includes(PALMSTREET_SELLER_ID) }];
    }),
  );
  return { matches: matchesOf(plays), sacrifices, faces, unranked: new Set(rows.flatMap((r) => (r.unranked ? [r.id] : []))) };
}
type Data = Awaited<ReturnType<typeof read>>;

// Todo sale de la misma lectura: se guarda unos segundos para que mil personas viendo el ranking sean una sola consulta.
const KEEP_MS = 20_000;
const KEEP_STUDIO_MS = 3000;
let kept: { at: number; data: Promise<Data> } | null = null;
function load(keep = KEEP_MS) {
  if (kept && Date.now() - kept.at < keep) return kept.data;
  const data = read();
  kept = { at: Date.now(), data };
  data.catch(() => (kept = null));
  return data;
}

// ─── Qué partidas ─────────────────────────────────────────────────────────

/** Desde siempre, esta semana (lunes a domingo, hora de la tienda) o el último live. */
export type RankRange = "siempre" | "semana" | "live";
const readRange = (value: string | null): RankRange => (value === "semana" || value === "live" ? value : "siempre");
const readGame = (value: string | null): GameKey | null => (isGameKey(value) ? value : null);
type Span = { live: string | null; from: number; guest: boolean };
const inside = (span: Span) => (m: { live: string | null; at: number; guest: boolean }) => m.guest === span.guest && m.at >= span.from && (span.live === null || m.live === span.live);
const ALWAYS: Span = { live: null, from: 0, guest: false };
function spanOf(range: RankRange, data: Data): Span {
  if (range === "semana") return { ...ALWAYS, from: shopWeekStart().getTime() };
  if (range === "live") return { ...ALWAYS, live: data.matches.find((m) => m.live && !m.guest)?.live ?? "" };
  return ALWAYS;
}

const countGames = (matches: Match[]) => {
  const times = new Map<GameKey, number>();
  for (const m of matches) times.set(m.game, (times.get(m.game) ?? 0) + 1);
  return GAME_KEYS.flatMap((game) => (times.has(game) ? [{ game, times: times.get(game)! }] : [])).sort((a, b) => b.times - a.times);
};

// ─── Lo que se manda ──────────────────────────────────────────────────────

/** Alguien. `id` solo va a Studio; null = no quiere (o no puede) salir. */
export type RankFace = { id?: number; name: string; avatarUrl: string | null } | null;
export type RankMark = { score: number; level: GameLevel | null; mode: RankPlay["mode"]; at: string };
export type RankRow = { face: RankFace; place: number; wins: number; games: number; streak: number; now: number; best: RankMark | null };
/** `flag` (Studio) = cómo tocó hay que revisarlo. */
export type RankMarkRow = RankMark & { face: RankFace; place: number; play?: number; flag?: "revisar" | "maquina" };
export type RankRecord = Omit<GameRecord, "who" | "rival" | "at" | "play"> & { face: RankFace; rival?: RankFace; at?: string };
/** El récord de un juego: su mejor marca o, donde no hay, quién ha ganado más. */
export type RankHall = { game: GameKey; times: number; record: RankRecord | null };
/** Alguien y cuántas veces. */
export type RankTimes = { face: RankFace; times: number; place: number };
export type RankBooms = {
  total: number;
  /** Quien más se ha sacrificado y a quien más se han llevado. */
  killers: RankTimes[];
  victims: RankTimes[];
  /** Quién a quién; `at` y `game` = la última vez. */
  pairs: { killer: RankFace; victim: RankFace; times: number; at: string; game: GameKey }[];
};
export type RankBoard = {
  game: GameKey | null;
  games: { game: GameKey; times: number }[];
  total: number;
  people: RankRow[];
  marks: RankMarkRow[];
  records: RankRecord[];
  /** Solo en «Todos». */
  hall: RankHall[];
  /** Cuándo fue ese live. */
  liveAt: string | null;
};
export type PublicBoard = RankBoard & { sacrifices: RankBooms };
export type RankMatch = {
  key: string;
  table: number | null;
  game: GameKey;
  at: string;
  level: GameLevel | null;
  mode: RankPlay["mode"];
  guest?: boolean;
  players: { face: RankFace; place: number | null; score: number; play?: number; /** (Studio) la sacó el dueño. */ out?: boolean }[];
  sacrifices: { killer: RankFace; victim: RankFace }[];
};
export type RankMatches = { matches: RankMatch[]; more: boolean };
export type RankPlayer = {
  face: NonNullable<RankFace>;
  all: Omit<RankRow, "face"> | null;
  games: (Omit<RankRow, "face"> & { game: GameKey })[];
  prey: { face: RankFace; won: number; lost: number } | null;
  nemesis: { face: RankFace; won: number; lost: number } | null;
  /** Cuántas veces se sacrificó y a quién se llevó; cuántas se lo llevaron y quién. null = nunca. */
  sacrifices: { kills: number; killed: RankTimes[]; deaths: number; killedBy: RankTimes[] } | null;
};

const iso = (at: number) => new Date(at).toISOString();
/** Una foto de Google o Discord puede ser la real: en público, solo la de Palmstreet o la que subió. */
const publicPhoto = (url: string | null) => (url && !/googleusercontent|discord/i.test(url) ? url : null);
type Show = (id: number) => RankFace;
const publicly = (data: Data): Show => (id) => {
  const f = data.faces.get(id);
  return f?.shown ? { name: f.name, avatarUrl: publicPhoto(f.avatarUrl) } : null;
};
const inStudio = (data: Data): Show => (id) => {
  const f = data.faces.get(id);
  return { id, name: f?.name ?? "?", avatarUrl: f?.avatarUrl ?? null };
};
/** Quién juega y no compite. */
const skipped = (data: Data, open: boolean) => new Set(Array.from(data.faces.values()).flatMap((f) => (f.ranked && (f.shown || !open) ? [] : [f.id])));

const markOf = (b: NonNullable<Stand["best"]>): RankMark => ({ score: b.score, level: b.level, mode: b.mode, at: iso(b.at) });
const standOf = ({ place, wins, games, streak, now, best }: Stand): Omit<RankRow, "face"> => ({ place, wins, games, streak, now, best: best && markOf(best) });
const recordOf = (show: Show, { who, rival, at, play: _play, ...r }: GameRecord): RankRecord => ({ ...r, face: show(who), ...(rival === undefined ? {} : { rival: show(rival) }), ...(at === undefined ? {} : { at: iso(at) }) });

const PEOPLE = 300;
const TOP_MARKS = 10;
function boardOf(data: Data, game: GameKey | null, span: Span, show: Show, skip: Set<number>): RankBoard {
  const all = data.matches.filter(inside(span));
  const booms = data.sacrifices.filter(inside(span));
  const matches = game ? all.filter((m) => m.game === game) : all;
  const rows = standings(matches, game, skip);
  const games = countGames(all);
  const live = span.live && data.matches.filter((m) => m.live === span.live).at(-1);
  return {
    game,
    games,
    total: matches.length,
    people: rows.slice(0, PEOPLE).map((s) => ({ face: show(s.who), ...standOf(s) })),
    marks: game ? marksOf(rows).slice(0, TOP_MARKS).map(({ who, play, ...m }, i, list) => ({ face: show(who), place: 1 + list.findIndex((o) => o.score === m.score), ...markOf({ play, ...m }), play })) : [],
    records: recordsOf(matches, game, booms, skip).map((r) => recordOf(show, r)),
    hall: game
      ? []
      : games.map(({ game: g, times }) => {
          const first = recordsOf(all, g, [], skip).find((r) => r.kind === "mark" || r.kind === "wins");
          return { game: g, times, record: first ? recordOf(show, first) : null };
        }),
    liveAt: live ? iso(live.at) : null,
  };
}

const PAGE = 20;
/** `before` = la última que ya se ve. */
function pageOf(data: Data, matches: Match[], show: Show, before: string | null, studio: boolean): RankMatches {
  const from = before ? matches.findIndex((m) => m.key === before) + 1 : 0;
  const page = matches.slice(from, from + PAGE);
  return {
    matches: page.map((m) => ({
      key: m.key,
      table: m.table,
      game: m.game,
      at: iso(m.at),
      level: m.level,
      mode: m.mode,
      ...(studio && m.guest ? { guest: true } : {}),
      players: m.plays.map((p) => ({ face: show(p.who), place: p.place, score: p.score, ...(studio ? { play: p.id, out: data.unranked.has(p.id) } : {}) })),
      sacrifices: m.table === null || !isTableGame(m.game) ? [] : data.sacrifices.filter((s) => s.table === m.table).map((s) => ({ killer: show(s.killer), victim: show(s.victim) })),
    })),
    more: from + PAGE < matches.length,
  };
}

// ─── Público ──────────────────────────────────────────────────────────────

/** El @ exacto (sin importar mayúsculas ni signos) de alguien que sí sale. */
const byName = (data: Data, name: string | null) => {
  const q = foldName((name ?? "").replace(/^@+/, ""));
  const all = q ? Array.from(data.faces.values()).filter((f) => f.shown && foldName(f.name) === q) : [];
  return all.find((f) => f.name.toLowerCase() === name!.replace(/^@+/, "").toLowerCase()) ?? all[0] ?? null;
};

const TOP_BOOMS = 20;
const TOP_PAIRS = 60;
export async function publicRanking(game: string | null, range: string | null): Promise<PublicBoard> {
  const data = await load();
  const [key, span, show, skip] = [readGame(game), spanOf(readRange(range), data), publicly(data), skipped(data, true)];
  const board = boardOf(data, key, span, show, skip);
  const { total, killers, victims, pairs } = boomsOf(data.sacrifices.filter(inside(span)), key, skip);
  const top = (rows: Times[]) => rows.slice(0, TOP_BOOMS).map(({ who, ...t }) => ({ face: show(who), ...t }));
  return {
    ...board,
    marks: board.marks.map(({ play: _play, ...m }) => m),
    sacrifices: {
      total,
      killers: top(killers),
      victims: top(victims),
      // Sin los de quien no quiere salir: «Alguien se llevó a alguien» no dice nada.
      pairs: pairs
        .map((p) => ({ ...p, killer: show(p.killer), victim: show(p.victim), at: iso(p.at) }))
        .filter((p) => p.killer && p.victim)
        .slice(0, TOP_PAIRS),
    },
  };
}
export async function publicMatches(game: string | null, range: string | null, who: string | null, before: string | null): Promise<RankMatches> {
  const data = await load();
  const key = readGame(game);
  const person = who ? byName(data, who) : null;
  const matches = who && !person ? [] : data.matches.filter(inside(spanOf(readRange(range), data))).filter((m) => (!key || m.game === key) && (!person || m.plays.some((p) => p.who === person.id)));
  return pageOf(data, matches, publicly(data), before, false);
}
export async function publicPlayer(name: string): Promise<RankPlayer | null> {
  const data = await load();
  const person = byName(data, name);
  if (!person) return null;
  const show = publicly(data);
  const skip = skipped(data, true);
  // La cuenta de la tienda no compite, pero su ficha sí se puede ver.
  skip.delete(person.id);
  const stats = playerStats(data.matches.filter(inside(ALWAYS)), person.id, skip);
  if (!stats.games.length) return null;
  const rival = (r: Rival | null) => r && { face: show(r.who), won: r.won, lost: r.lost };
  const booms = data.sacrifices.filter(inside(ALWAYS));
  const [did, got] = [boomsOf(booms.filter((s) => s.killer === person.id), null), boomsOf(booms.filter((s) => s.victim === person.id), null)];
  const faces = (rows: Times[]) => rows.map(({ who, ...t }) => ({ face: show(who), ...t }));
  const sacrifices = did.total || got.total ? { kills: did.total, killed: faces(did.victims), deaths: got.total, killedBy: faces(got.killers) } : null;
  return { face: show(person.id)!, all: stats.all && standOf(stats.all), games: stats.games.map((g) => ({ game: g.game, ...standOf(g) })), prey: rival(stats.prey), nemesis: rival(stats.nemesis), sacrifices };
}

// ─── Studio ───────────────────────────────────────────────────────────────

/** `live` = "all" | "semana" | un live | "guest" (salas privadas). */
const studioSpan = (live: string | null, lives: { id: string }[]): [string, Span] =>
  live === "guest" ? ["guest", { ...ALWAYS, guest: true }] : live === "semana" ? ["semana", { ...ALWAYS, from: shopWeekStart().getTime() }] : lives.some((l) => l.id === live) ? [live!, { ...ALWAYS, live }] : ["all", ALWAYS];

export async function studioRanking(game: string | null, live: string | null) {
  const [data, { lives }] = await Promise.all([load(KEEP_STUDIO_MS), livesOf(null)]);
  const [chosen, span] = studioSpan(live, lives);
  const board = boardOf(data, readGame(game), span, inStudio(data), skipped(data, false));
  // El Dominó guarda cómo tocó cada quien: una marca rara se avisa aquí (nunca se quita sola).
  const marks = board.game === "domino" ? board.marks : [];
  const logs = marks.length ? await prisma.chestPlay.findMany({ where: { id: { in: marks.map((m) => m.play!) } }, select: { id: true, log: true } }) : [];
  const flags = new Map(logs.flatMap((p) => (isTapLog(p.log) ? [[p.id, readTaps(p.log).verdict] as const] : [])));
  const times = new Map<string, number>();
  for (const m of data.matches) if (m.live && !m.guest) times.set(m.live, (times.get(m.live) ?? 0) + 1);
  return {
    ...board,
    marks: board.marks.map((m) => {
      const flag = flags.get(m.play!);
      return flag === "revisar" || flag === "maquina" ? { ...m, flag } : m;
    }),
    live: chosen,
    lives: lives.flatMap((l) => (times.get(l.id) || l.id === chosen ? [{ ...l, plays: times.get(l.id) ?? 0 }] : [])),
    guests: data.matches.filter((m) => m.guest).length,
    /** Partidas que el dueño sacó del ranking. */
    out: data.unranked.size,
  };
}
export type StudioRanking = Awaited<ReturnType<typeof studioRanking>>;

export async function studioMatches(game: string | null, live: string | null, who: string | null, before: string | null): Promise<RankMatches> {
  const [data, { lives }] = await Promise.all([load(KEEP_STUDIO_MS), livesOf(null)]);
  const [, span] = studioSpan(live, lives);
  const key = readGame(game);
  const q = foldName((who ?? "").replace(/^@+/, ""));
  const is = new Set(q ? Array.from(data.faces.values()).flatMap((f) => (foldName(f.name).includes(q) ? [f.id] : [])) : []);
  return pageOf(data, data.matches.filter(inside(span)).filter((m) => (!key || m.game === key) && (!q || m.plays.some((p) => is.has(p.who)))), inStudio(data), before, true);
}

/** Sacar la partida de alguien del ranking (trampa, prueba…) o regresarla. No le quita Berries ni premios. */
export async function rankOut(playId: number, out: boolean) {
  const changed = await prisma.chestPlay.updateMany({ where: { id: playId, status: "DONE" }, data: { unrankedAt: out ? new Date() : null } });
  if (!changed.count) throw new ChestError("Esa partida ya no existe.");
  await load(0);
}
