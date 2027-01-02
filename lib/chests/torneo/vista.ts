import { isGameKey, type GameKey, type Text } from "@/lib/chests/rules";
import { THIRD, gameNow, isReady, matchName, membersOf, roundName, roundsOf, slotText, tally, turnsOf, type TorneoConfig, type TorneoMatch, type TorneoPlayer } from "@/lib/chests/torneo/bracket";

/**
 * La llave lista para dibujarse. Puro: la misma para Studio, /juegos → Bracket y el stream. La gente va por su número en `players` (nunca el id de cliente).
 */

export type ViewPlayer = { name: string; avatarUrl: string | null; place: number | null };
export type ViewSlot = {
  /** Quién, por su número en `players`; null = todavía no se sabe. */
  who: number | null;
  /** En equipos: cuál es (Equipo 3) y quiénes van, por su número en `players`. `who` es el primero. */
  team?: { n: number; members: number[] };
  /** «Gana Semifinal 1», mientras no se sepa. */
  from: Text | null;
  /** Partidas ganadas (o puntos, en grupo) cuando la llave es a varias. */
  score: number | null;
  /** Cómo quedó en esa partida. */
  rank: number | null;
  /** Pasó a la que sigue (en la final: ganó el torneo). */
  through: boolean;
};
/** falta = todavía no se sabe quiénes · lista = se puede jugar · llamada = su mesa los espera · jugando · fin · pase = pasó directo. */
export type ViewState = "falta" | "lista" | "llamada" | "jugando" | "fin" | "pase";
export type ViewMatch = { id: string; name: Text; state: ViewState; /** El que toca ahorita (o el último que se jugó). */ game: GameKey | null; games: (GameKey | null)[]; played: number; slots: ViewSlot[]; pass: number; byHand: boolean; third: boolean; /** Es la que sigue. */ next: boolean; /** Se saltó porque faltaba alguien: se juega antes de pasar a la otra ronda. */ skipped?: true; /** De cuáles de la ronda anterior sale su gente, por su lugar en la ronda. */ feeds: number[] };
export type ViewRound = { name: Text; matches: ViewMatch[] };
export type TorneoStatus = "DRAFT" | "ACTIVE" | "DONE";
export type TorneoView = { id: number; name: string; status: TorneoStatus; /** Cuándo empezó o terminó. */ at: string; size: number; /** De cuántos es cada equipo; sin él, cada quien por su cuenta. */ team?: number; players: ViewPlayer[]; rounds: ViewRound[]; third: ViewMatch | null; /** Qué ronda se está jugando. */ now: number; /** Solo pasa uno de cada partida: se dibuja con líneas. */ tree: boolean; /** Lo que se jugó antes de cambiar la llave: solo las partidas que acabaron. */ before?: TorneoView[] };

type Person = Pick<TorneoPlayer, "id" | "name" | "avatarUrl" | "place" | "team">;
type Old = { size: number; team: number; players: Person[]; matches: TorneoMatch[] };
type Source = { id: number; name: string; status: string; at: string; config: Pick<TorneoConfig, "size" | "team"> & { before?: Old[] }; players: Person[]; matches: TorneoMatch[] };

/** `playing` = las mesas que ya empezaron (las demás esperan a su gente). */
export function viewOf(t: Source, playing: number[] = []): TorneoView {
  const index = new Map(t.players.map((p, i) => [p.id, i]));
  const all = t.matches;
  const next = turnsOf(all).find((m) => m.table === null)?.id;
  const draw = (m: TorneoMatch): ViewMatch => {
    const sum = tally(m);
    const long = m.games.length > 1 || m.plays.length > 1;
    const state: ViewState = m.slots.length === 1 ? "pase" : m.rank ? "fin" : m.table !== null ? (playing.includes(m.table) ? "jugando" : "llamada") : isReady(m) ? "lista" : "falta";
    return {
      id: m.id,
      name: matchName(all, m),
      state,
      game: m.rank && m.plays.length ? m.plays.at(-1)!.game : gameNow(m),
      games: m.games,
      played: m.plays.length,
      pass: m.pass,
      feeds: Array.from(new Set(m.slots.flatMap((s) => (s.from && m.id !== THIRD ? [roundsOf(all)[m.round - 2].findIndex((x) => x.id === s.from!.match)] : [])))),
      byHand: m.by === "mano",
      third: m.id === THIRD,
      next: m.id === next && t.status === "ACTIVE",
      ...(m.skipped && state === "lista" ? { skipped: true as const } : {}),
      // En un grupo que ya terminó, del primero al último; entre dos, cada quien se queda en su lugar de la llave.
      slots: m.slots.map((s): ViewSlot => {
        const rank = s.id !== null && m.rank ? m.rank.indexOf(s.id) + 1 : 0;
        const members = membersOf(t.players, s.id).map((p) => index.get(p.id)!);
        return { who: members[0] ?? null, ...(t.config.team && s.id !== null ? { team: { n: -s.id, members } } : {}), from: s.id === null ? slotText(all, s) : null, score: long && m.plays.length && s.id !== null ? (sum.get(s.id)?.points ?? 0) : null, rank: rank || null, through: m.slots.length > 1 && rank > 0 && rank <= m.pass };
      }).sort((a, b) => (m.slots.length > 2 ? (a.rank ?? 99) - (b.rank ?? 99) : 0)),
    };
  };
  const rounds = roundsOf(all).map((matches, i): ViewRound => ({ name: roundName(all, i + 1), matches: matches.map(draw) }));
  const third = all.find((m) => m.id === THIRD);
  const now = rounds.findIndex((r) => r.matches.some((m) => m.state !== "fin" && m.state !== "pase"));
  return {
    id: t.id,
    name: t.name,
    status: t.status as TorneoStatus,
    at: t.at,
    size: t.config.size,
    ...(t.config.team ? { team: t.config.team } : {}),
    players: t.players.map((p) => ({ name: p.name, avatarUrl: p.avatarUrl, place: p.place ?? null })),
    rounds,
    third: third ? draw(third) : null,
    tree: all.every((m) => m.pass === 1),
    now: now < 0 ? Math.max(0, rounds.length - 1) : now,
    ...(t.config.before?.length ? { before: t.config.before.map((s) => playedView(t, s)) } : {}),
  };
}
/** Una llave de antes: solo las partidas que se acabaron. */
function playedView(t: Source, s: Old): TorneoView {
  const view = viewOf({ ...t, status: "DONE", config: { size: s.size, team: s.team }, players: s.players, matches: s.matches });
  return { ...view, third: view.third?.state === "fin" ? view.third : null, rounds: view.rounds.map((r) => ({ ...r, matches: r.matches.filter((m) => m.state === "fin") })).filter((r) => r.matches.length) };
}
export const matchesOfView = (v: TorneoView) => [...v.rounds.flatMap((r) => r.matches), ...(v.third ? [v.third] : [])];
/** Quien ganó el torneo; en equipos, todos los de ese equipo. */
export const championsOf = (v: Pick<TorneoView, "players">) => v.players.filter((p) => p.place === 1);
/** ¿Esa persona va en ese lugar? */
export const isIn = (slot: ViewSlot, who: number) => slot.who === who || Boolean(slot.team?.members.includes(who));

// ─── En el stream ─────────────────────────────────────────────────────────

export type StreamPerson = { name: string; avatarUrl: string | null };
/**
 * Lo que sale solo en el stream (lib/chests/torneo/envivo.ts; scenes/Torneo.tsx), aparte de la llave:
 *   lista → «Escribe !torneo» con quién ya confirmó (el más nuevo primero) y quién falta
 *   duelo → a quién le toca, y quién no ha entrado a la sala (`here` null = no se sabe)
 */
export type TorneoOnStream =
  | { kind: "lista"; id: number; name: string; total: number; count: number; people: StreamPerson[]; missing: StreamPerson[]; /** Entra quien tenga ficha, aunque no esté en la lista. */ open: boolean }
  | { kind: "duelo"; id: number; name: string; match: string; of: string; game: GameKey | null; /** «Partida 2 de 3». */ part: string; people: (StreamPerson & { here: boolean | null; score: number | null; /** De qué lado va, en equipos. */ side?: number })[]; /** Los dos equipos. */ teams?: { name: string; score: number | null }[] };
export const normalizeTorneoOnStream = (raw: unknown): TorneoOnStream | null => {
  const t = raw as TorneoOnStream | null | undefined;
  return t && typeof t === "object" && (t.kind === "lista" || t.kind === "duelo") && Array.isArray(t.people) ? t : null;
};

export const BRACKET_SCENE_ID = "gamebracket";
export type BracketOnAir = { view: TorneoView | null };
/** Lo guarda y lo lee solo Ohara. */
export function readBracket(raw: unknown): BracketOnAir {
  const view = (raw && typeof raw === "object" ? (raw as Partial<BracketOnAir>).view : null) ?? null;
  return { view: view && Array.isArray(view.rounds) && Array.isArray(view.players) && view.rounds.every((r) => r.matches.every((m) => m.game === null || isGameKey(m.game))) ? view : null };
}
