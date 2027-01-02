import { phoneKey } from "@/components/juegos/useSala";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { GAMES, bossName, countText, hasEsconde, hasPublico, hasQuietos, hasSiempre, isBossGame, isTableGame, isTeamGame, ladoOf, levelOf, levelsOf, optionsOfMesa, publicoOn, sizesOf, type GameKey, type GameLevel, type MesaOwn, type Team } from "@/lib/chests/rules";
import type { MesaView, NextMesa, SalaBoard, Turn } from "@/lib/chests/sala";

/**
 * Todas las mesas que se pueden acomodar, con la misma forma (dueño 2026-12-27: «una forma sencilla de mover personas de lobby en lobby»): la que
 * se está llenando, los juegos rápidos y las que siguen. Lo que se hace con la gente vive aquí para que diga lo mismo en todos lados.
 */
export type SpotPerson = { customerId: number; name: string; avatarUrl: string | null; /** Lo puso el dueño. */ fixed: boolean; inside: boolean; /** Ya tiene el juego abierto (solo la que se llena). */ ready: boolean; /** Póker con apuesta: ya aceptó la entrada; null = no hay que aceptar nada. */ bet?: boolean | null; away: boolean; /** Eres tú: entras al tocar «Empezar». */ host?: boolean; /** Su equipo, en los de parejas (solo la que se llena). */ team?: Team | null; /** Va contra todos los demás; null = el juego no es de esos. */ boss?: boolean | null };
export type Spot = {
  ref: string;
  mesaId: string | null;
  number: number;
  game: GameKey;
  size: number;
  level: GameLevel | null;
  own: MesaOwn;
  kind: "now" | "quick" | "next";
  /** Juego rápido regalado: no da Berries. */
  free: boolean;
  /** La que se llena ahorita, otra vuelta. */
  repeat: boolean;
  prizes: MesaView["prizes"];
  people: SpotPerson[];
};

const ofTable = (t: MesaView): Spot => ({
  ...{ ref: t.ref, mesaId: t.mesaId, number: t.number, game: t.game, size: t.size, level: t.level, own: t.own, free: t.free, prizes: t.prizes },
  kind: t.mode === "fila" ? "now" : "quick",
  repeat: false,
  people: t.seats.flatMap((s) => (s.customerId === null ? [] : [{ customerId: s.customerId, name: s.name, avatarUrl: s.avatarUrl, fixed: s.fixed, inside: s.inside, ready: s.ready, bet: s.bet, away: s.away, host: s.host, team: s.team, boss: s.boss }])),
});
const ofNext = (m: NextMesa): Spot => ({ ...m, kind: "next", free: false, people: m.people.map((p) => ({ ...p, ready: false, away: false })) });
/** Las de un torneo no: su gente la dice la llave (Juegos → Torneos). */
export const spotsOf = (board: SalaBoard | null): Spot[] => (board ? [...board.waiting.filter((t) => !t.own.torneo).map(ofTable), ...board.next.map(ofNext)] : []);

/** Cuál está abierta: al empezar la de antes, la misma mesa cambia de `ref` pero no de número. */
export type SpotKey = { ref: string; mesaId: string | null; number: number };
export const keyOf = ({ ref, mesaId, number }: Spot): SpotKey => ({ ref, mesaId, number });
export const findSpot = (spots: Spot[], key: SpotKey | null) =>
  key ? (spots.find((s) => s.ref === key.ref && s.number === key.number) ?? (key.mesaId ? (spots.find((s) => s.mesaId === key.mesaId && s.number === key.number) ?? spots.find((s) => s.mesaId === key.mesaId)) : spots.find((s) => s.ref === key.ref)) ?? null) : null;

export const spotName = (s: Pick<Spot, "number">) => `Mesa ${s.number}`;
export const roomIn = (s: Spot) => Math.max(0, s.size - s.people.length);

/** Cómo se juega, en un renglón: «Normal · a 2 cartas · la llenas tú». Cuántos son ya se ve en sus lugares. */
export function rulesLine(s: Pick<Spot, "game" | "level" | "own">, rules: SalaBoard["rules"]) {
  const options = optionsOfMesa(s.game, rules.options, s.level, s.own);
  return [
    levelsOf(s.game, options).find((l) => l.value === levelOf(s.game, options))?.label,
    countText(s.game, options),
    ladoOf(s.game, options) ? (s.game === "estampida" ? "de lado" : "acostado") : "",
    hasQuietos(s.game) && options[s.game].quietos ? "quietos" : "",
    hasEsconde(s.game) && !options[s.game].esconde ? "el malo al azar" : "",
    hasSiempre(s.game) && !options[s.game].siempre ? "lo amarillo, antes de que te agarre" : "",
    hasPublico(s.game) && options.futbol.publico !== null ? (publicoOn(options) ? "el público avienta cosas" : "el público no avienta nada") : "",
    s.own.manual ? "la llenas tú" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export const gameName = (game: GameKey) => GAMES[game].name.es;

/** Con 3 personas o más hay varias formas de armar los equipos; con 2, cada quien es un equipo. */
export const canSwap = (s: Spot) => isTeamGame(s.game) && s.kind !== "next" && s.people.length > 2;

/**
 * El dueño se puede meter a cualquier mesa (dueño 2026-12-30: «puedo agregarme como jugador a cualquier juego»), también a los de una persona: sin gastar
 * ficha, y su partida cuenta. En un juego rápido, mientras el juego acepte a uno más; en las de la lista la fila llena los demás lugares y solo
 * estorba quien él puso a mano.
 */
const canJoin = (s: Spot) => !s.people.some((p) => p.host) && s.people.filter((p) => s.kind === "quick" || p.fixed).length < sizesOf(s.game).at(-1)!;
export type Way = { label: string; corre: boolean };
/** Cómo puede entrar el dueño. En los de uno contra todos escoge su lado (dueño 2026-12-29: «ser el jugador y no Imu»); ya sentado, sale el otro lado. */
export function waysIn(s: Spot): Way[] {
  if (!isBossGame(s.game)) return canJoin(s) ? [{ label: isTableGame(s.game) ? "Yo también juego" : "Lo juego yo", corre: false }] : [];
  const me = s.people.find((p) => p.host);
  if (!me && !canJoin(s)) return [];
  const sides = [{ label: `Yo soy ${bossName(s.game)}`, corre: false }, { label: `Jugar contra ${bossName(s.game)}`, corre: true }];
  return me ? sides.filter((side) => side.corre === Boolean(me.boss)) : sides;
}
export const seatName = (p: { name: string; host?: boolean }) => (p.host ? "Tú" : `@${p.name}`);

/** Ya hay dos Kizarus sentados. */
const two = (s: Pick<Spot, "people">) => s.people.filter((p) => p.boss).length > 1;
const sayWho = (host: boolean, who: Who) => (host ? "Tú" : `@${who.name}`);
type Who = Pick<SpotPerson, "customerId" | "name">;
type Seated = Who & { fixed?: boolean };
const waits = (who: Who) => `@${who.name} quedó en espera: no sale en el stream ni en las mesas. Conserva sus fichas.`;
/** Lo que se puede hacer con una persona. Cada cosa dice qué pasó y se puede deshacer. */
export function moves({ act, board }: Pick<SalaState, "act" | "board">) {
  return {
    /** Ponerla en una mesa. `from` = viene de otra; `instead` = en lugar de quién (si venía de otra, cambian de lugar). */
    put: (who: Seated, to: Spot, { from, instead, gives }: { from?: Spot | null; instead?: Seated; /** No tenía fichas: al ponerla se le da una. */ gives?: boolean } = {}) => {
      // Al deshacer, quien no estaba fijo vuelve a quedar suelto en la fila.
      const loose = [who, instead].flatMap((p) => (p && !p.fixed ? [p.customerId] : []));
      return act(
        { op: "put", ref: to.ref, customerId: who.customerId, from: from?.ref, instead: instead?.customerId },
        {
          text: (gives ? "Le diste 1 ficha: " : "") + (instead ? (from ? `@${who.name} y @${instead.name} cambiaron de mesa.` : `@${who.name} va en la ${spotName(to)}, en lugar de @${instead.name}.`) : `@${who.name} ${from ? "pasó a" : "va en"} la ${spotName(to)}.`),
          undo: from
            ? { op: "put", ref: from.ref, customerId: who.customerId, from: to.ref, instead: instead?.customerId, loose }
            : instead
              ? { op: "put", ref: to.ref, customerId: instead.customerId, instead: who.customerId, loose }
              : { op: "out", ref: to.ref, customerId: who.customerId, back: true },
        },
      );
    },
    /** «Yo también juego», «Yo soy Kizaru» o «Jugar contra Kizaru» (`corre`): el dueño toma un lugar o cambia de lado. */
    join: (spot: Spot, corre: boolean) => {
      const name = bossName(spot.game);
      const seated = spot.people.some((p) => p.host);
      const text = !isBossGame(spot.game) ? (spot.kind === "quick" ? "Ya estás en el juego." : `Juegas en la ${spotName(spot)}.`) : corre ? `Juegas contra ${name}, con los demás.` : `Tú eres ${name}, ${two(spot) ? "con otra persona" : "contra todos"}.`;
      return act({ op: "quick_me", ref: spot.ref, on: true, corro: corre, key: phoneKey() }, { text: `${text} Entras al tocar «Empezar».`, undo: { op: "quick_me", ref: spot.ref, on: seated, corro: !corre, boss: spot.people.filter((p) => p.boss && !p.host).at(-1)?.customerId, size: spot.size, key: phoneKey() } });
    },
    /** Quitarla de ESA mesa. */
    kick: (who: Seated, from: Spot) => {
      const me = from.people.find((p) => p.host && p.customerId === who.customerId);
      if (me) return act({ op: "quick_me", ref: from.ref, on: false }, { text: isTableGame(from.game) ? "Ya no juegas. Los demás siguen." : "Ya no lo juegas tú.", undo: { op: "quick_me", ref: from.ref, on: true, corro: me.boss === false, key: phoneKey() } });
      return act(
        { op: "out", ref: from.ref, customerId: who.customerId },
        {
          text: from.kind === "quick" ? `@${who.name} salió del juego rápido.` : `@${who.name} salió de la ${spotName(from)}. Si está en la fila, pasa a la que sigue.`,
          undo: who.fixed || from.kind === "quick" ? { op: "put", ref: from.ref, customerId: who.customerId } : { op: "out", ref: from.ref, customerId: who.customerId, back: true },
          more: { label: "Dejar en espera", body: { op: "rest", customerId: who.customerId, on: true }, text: waits(who), undo: { op: "rest", customerId: who.customerId, on: false } },
        },
      );
    },
    /** Otra forma de armar las parejas. */
    swap: (spot: Spot) => act({ op: "mesa_teams", ref: spot.ref }, { text: "Parejas nuevas. Toca otra vez para ver otra forma.", undo: { op: "mesa_teams", ref: spot.ref, back: true } }),
    /** Uno contra todos: que esa persona sea el jefe. Con dos Kizarus se va el segundo, o el otro si uno eres tú (la misma regla que `seatBoss`). */
    boss: (who: Who, spot: Spot) => {
      const before = two(spot) ? spot.people.filter((p) => p.boss && !p.host).at(-1) : spot.people.find((p) => p.boss);
      const name = bossName(spot.game);
      const host = spot.people.some((p) => p.host && p.customerId === who.customerId);
      const stays = two(spot) ? spot.people.find((p) => p.boss && p.customerId !== before?.customerId) : undefined;
      const text = stays ? `${sayWho(host, who)} y ${stays.host ? "tú" : `@${stays.name}`} son los dos Kizarus.` : host ? `Tú eres ${name}, contra todos.` : `@${who.name} es ${name}, contra todos.`;
      const undo = before && { op: "mesa_boss", ref: spot.ref, customerId: before.customerId, ...(two(spot) ? { instead: who.customerId, fixed: spot.people.filter((p) => p.fixed && !p.host).map((p) => p.customerId) } : {}) };
      return act({ op: "mesa_boss", ref: spot.ref, customerId: who.customerId }, { text, undo });
    },
    /** Quitar la mesa: si estaba en la lista, también de ahí. Su gente pasa a la que sigue. */
    drop: (spot: Spot) => {
      const at = spot.kind === "next" ? (board?.next.findIndex((m) => m.ref === spot.ref) ?? 0) : "now";
      const { mesaId: id, game, size, level, own } = spot;
      const mesa = { id, game, size, level, own, prizes: spot.prizes.map((p) => p.id), fixed: spot.people.filter((p) => p.fixed).map((p) => p.customerId), out: [] };
      return act(
        { op: "mesa_drop", ref: spot.ref },
        spot.kind === "quick" ? { text: "Juego rápido cancelado. Nadie perdió su ficha." } : { text: `Se quitó la ${spotName(spot)}. Nadie perdió su ficha.`, undo: { op: "mesa_back", mesa, at } },
      );
    },
    /** El ojo: sus fichas en espera, o de regreso a la fila. Si no lo había cerrado él, lo que se abre son las de otros lives y «Deshacer» deja en espera solo esas. */
    rest: (who: Who & Partial<Pick<Turn, "shut" | "rest">>, on: boolean) =>
      act({ op: "rest", customerId: who.customerId, on }, { text: on ? waits(who) : who.rest === false ? `También se usan las fichas de otros lives de @${who.name}.` : `@${who.name} regresó a la fila de juegos.`, undo: { op: "rest", customerId: who.customerId, on: !on, old: !on && who.shut === false } }),
  };
}
