import type { GameKey } from "@/lib/chests/rules";

/**
 * Qué tan bien juega cada quien, para sembrar parejo (puro). Es un Elo: en cada partida se compara a cada persona con las demás de su mesa; ganarle a alguien bueno suma más.
 * Cuenta sobre todo cómo le va en los juegos del torneo y, si ahí ha jugado poco, también en los demás. Quien nunca ha jugado empieza en medio.
 */
export type OldMatch = { game: GameKey; places: { id: number; place: number }[] };
export type Level = { level: number; games: number };
export const START = 1000;
const STEP = 32;
/** Con estas partidas ya pesa más lo de esos juegos que lo de todos. */
const ENOUGH = 5;

/** `matches` en el orden en que se jugaron. */
export function elo(matches: OldMatch[]): Map<number, Level> {
  const all = new Map<number, Level>();
  for (const { places } of matches) {
    if (places.length < 2) continue;
    const before = places.map((p) => all.get(p.id)?.level ?? START);
    places.forEach((me, i) => {
      let gain = 0;
      places.forEach((other, j) => {
        if (i === j) return;
        const won = me.place < other.place ? 1 : me.place === other.place ? 0.5 : 0;
        gain += won - 1 / (1 + 10 ** ((before[j] - before[i]) / 400));
      });
      all.set(me.id, { level: before[i] + (STEP * gain) / (places.length - 1), games: (all.get(me.id)?.games ?? 0) + 1 });
    });
  }
  return all;
}

/** El nivel de cada persona para un torneo de esos juegos (vacío = de todos). */
export function levelsFor(ids: number[], matches: OldMatch[], games: GameKey[]): Map<number, Level> {
  const general = elo(matches);
  const special = games.length ? elo(matches.filter((m) => games.includes(m.game))) : general;
  return new Map(
    ids.map((id) => {
      const [here, all] = [special.get(id) ?? { level: START, games: 0 }, general.get(id) ?? { level: START, games: 0 }];
      const level = (here.level * here.games + all.level * ENOUGH) / (here.games + ENOUGH);
      return [id, { level: Math.round(games.length ? level : all.level), games: all.games }];
    }),
  );
}
