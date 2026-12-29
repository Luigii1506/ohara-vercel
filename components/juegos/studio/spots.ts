import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { GAMES, isTeamGame, levelOf, levelsOf, optionsOfMesa, sizesOf, type GameKey, type GameLevel, type MesaOwn, type Team } from "@/lib/chests/rules";
import type { MesaView, NextMesa, SalaBoard } from "@/lib/chests/sala";

/**
 * Todas las mesas que se pueden acomodar, con la misma forma (dueño 2026-12-27: «una forma sencilla de mover personas de lobby en lobby»): la que
 * se está llenando, los juegos rápidos y las que siguen. Lo que se hace con la gente vive aquí para que diga lo mismo en todos lados.
 */
export type SpotPerson = { customerId: number; name: string; avatarUrl: string | null; /** Lo puso el dueño. */ fixed: boolean; inside: boolean; /** Ya tiene el juego abierto (solo la que se llena). */ ready: boolean; away: boolean; /** Su equipo, en los de parejas (solo la que se llena). */ team?: Team | null };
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
  people: t.seats.flatMap((s) => (s.customerId === null ? [] : [{ customerId: s.customerId, name: s.name, avatarUrl: s.avatarUrl, fixed: s.fixed, inside: s.inside, ready: s.ready, away: s.away, team: s.team }])),
});
const ofNext = (m: NextMesa): Spot => ({ ...m, kind: "next", free: false, people: m.people.map((p) => ({ ...p, ready: false, away: false })) });
export const spotsOf = (board: SalaBoard | null): Spot[] => (board ? [...board.waiting.map(ofTable), ...board.next.map(ofNext)] : []);

/** Cuál está abierta: al empezar la de antes, la misma mesa cambia de `ref` pero no de número. */
export type SpotKey = { ref: string; mesaId: string | null; number: number };
export const keyOf = ({ ref, mesaId, number }: Spot): SpotKey => ({ ref, mesaId, number });
export const findSpot = (spots: Spot[], key: SpotKey | null) =>
  key ? (spots.find((s) => s.ref === key.ref && s.number === key.number) ?? (key.mesaId ? (spots.find((s) => s.mesaId === key.mesaId && s.number === key.number) ?? spots.find((s) => s.mesaId === key.mesaId)) : spots.find((s) => s.ref === key.ref)) ?? null) : null;

export const spotName = (s: Pick<Spot, "number">) => `Mesa ${s.number}`;
export const roomIn = (s: Spot) => Math.max(0, s.size - s.people.length);
export const sizesFor = (game: GameKey) => sizesOf(game);

/** Cómo se juega, en un renglón: «Normal · a 2 cartas · la llenas tú». Cuántos son ya se ve en sus lugares. */
export function rulesLine(s: Pick<Spot, "game" | "level" | "own">, rules: SalaBoard["rules"]) {
  const options = optionsOfMesa(s.game, rules.options, s.level, s.own);
  const n = s.game === "bombas" ? options.bombas.gana : s.game === "puente" ? options.puente.gana : s.game === "kaido" ? options.kaido.gana : s.game === "estampida" ? options.estampida.gana : s.game === "espadas" ? options.espadas.gana : s.game === "devuelvela" ? options.devuelvela.gana : s.game === "manotas" ? options.manotas.gana : options.coliseo.gana;
  return [
    levelsOf(s.game, options).find((l) => l.value === levelOf(s.game, options))?.label,
    s.game === "mueca" ? (options.mueca.caras === 1 ? "1 cara" : `${options.mueca.caras} caras`) : s.game === "mantra" ? `${options.mantra.cartas} cartas` : s.game === "carta" ? (options.carta.cartas === 1 ? "1 carta" : `a ${options.carta.cartas} cartas`) : s.game === "puente" ? (n === 1 ? "1 puente" : `a ${n} puentes`) : s.game === "kaido" ? (n === 1 ? "1 robo" : `a ${n} robos`) : s.game === "devuelvela" ? (n === 1 ? "1 punto" : `a ${n} puntos`) : s.game === "bombas" || s.game === "estampida" || s.game === "coliseo" || s.game === "espadas" || s.game === "manotas" ? (n === 1 ? "1 ronda" : `a ${n} rondas`) : s.game === "dice" ? (options.dice.lives === 1 ? "1 corazón" : `${options.dice.lives} corazones`) : "",
    s.own.manual ? "la llenas tú" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export const gameName = (game: GameKey) => GAMES[game].name.es;

/** Con 3 o 4 personas hay varias formas de armar las parejas; con 2, cada quien es un equipo. */
export const canSwap = (s: Spot) => isTeamGame(s.game) && s.kind !== "next" && s.people.length > 2;

type Who = Pick<SpotPerson, "customerId" | "name">;
type Seated = Who & { fixed?: boolean };
const waits = (who: Who) => `@${who.name} quedó en espera: no sale en el stream ni en las mesas. Conserva sus fichas.`;
/** Lo que se puede hacer con una persona. Cada cosa dice qué pasó y se puede deshacer. */
export function moves({ act }: Pick<SalaState, "act">) {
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
    /** Quitarla de ESA mesa. */
    kick: (who: Seated, from: Spot) =>
      act(
        { op: "out", ref: from.ref, customerId: who.customerId },
        {
          text: from.kind === "quick" ? `@${who.name} salió del juego rápido.` : `@${who.name} salió de la ${spotName(from)}. Si está en la fila, pasa a la que sigue.`,
          undo: who.fixed || from.kind === "quick" ? { op: "put", ref: from.ref, customerId: who.customerId } : { op: "out", ref: from.ref, customerId: who.customerId, back: true },
          more: { label: "Dejar en espera", body: { op: "rest", customerId: who.customerId, on: true }, text: waits(who), undo: { op: "rest", customerId: who.customerId, on: false } },
        },
      ),
    /** Otra forma de armar las parejas. */
    swap: (spot: Spot) => act({ op: "mesa_teams", ref: spot.ref }, { text: "Parejas nuevas. Toca otra vez para ver otra forma.", undo: { op: "mesa_teams", ref: spot.ref, back: true } }),
    /** El ojo: sus fichas en espera, o de regreso a la fila. */
    rest: (who: Who, on: boolean) =>
      act({ op: "rest", customerId: who.customerId, on }, { text: on ? waits(who) : `@${who.name} regresó a la fila de juegos.`, undo: { op: "rest", customerId: who.customerId, on: !on } }),
  };
}
