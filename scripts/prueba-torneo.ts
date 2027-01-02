/** La llave de los torneos, sin base ni servidor: npx tsx scripts/prueba-torneo.ts */
import assert from "node:assert/strict";
import { DEFAULT_CONFIG, THIRD, buildMatches, canRedo, dealGames, finalOf, fits, gameNow, gamesFor, groupRounds, inOrder, isOver, nextMatch, readConfig, realMatches, roundsOf, seedOrder, settle, standings, verdict, type TorneoConfig, type TorneoMatch } from "../lib/chests/torneo/bracket";
import { levelsFor } from "../lib/chests/torneo/nivel";

const rand = (n: number) => Math.floor(Math.random() * n);
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const set = (patch: Partial<TorneoConfig>) => readConfig({ ...DEFAULT_CONFIG, ...patch });

/** Juega todo. `strong` = gana siempre el mejor sembrado; si no, al azar. */
function play(matches: TorneoMatch[], strong: boolean, ties = 0) {
  let all = matches;
  let games = 0;
  for (let m = nextMatch(all); m; m = nextMatch(all)) {
    const who = m.slots.map((s) => s.id!);
    assert.equal(new Set(who).size, who.length, "alguien contra sí mismo");
    const order = strong ? [...who].sort((a, b) => a - b) : [...who].sort(() => Math.random() - 0.5);
    const even = Math.random() < ties;
    const done = { game: gameNow(m)!, table: null, places: order.map((id, i) => ({ id, place: even ? 1 : i + 1, score: 0 })) };
    all = settle(all.map((x) => (x.id === m!.id ? { ...x, plays: [...x.plays, done] } : x)));
    assert.ok((games += 1) < 5000, "nunca acaba");
  }
  return { all, games };
}

assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);

let checked = 0;
for (let n = 2; n <= 64; n += 1)
  for (const size of [2, 3, 4, 5, 6, 7, 8])
    for (const pass of size === 2 ? [null] : [null, 1, size - 1])
      for (const series of size === 2 ? [1, 3] : [1, 2]) {
        const config = set({ size, pass, series, finalSeries: 3, pick: "azar", sameRound: n % 2 === 0 });
        const matches = dealGames(buildMatches(ids(n), config), config, rand);
        const first = matches.filter((m) => m.round === 1);
        assert.deepEqual(first.flatMap((m) => m.slots.map((s) => s.id)).sort((a, b) => a! - b!), ids(n), "en la primera ronda están todos, una vez");
        for (const round of roundsOf(matches)) {
          const sizes = round.map((m) => m.slots.length);
          assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `grupos disparejos: ${sizes}`);
          assert.ok(Math.max(...sizes) <= size);
        }
        for (const m of realMatches(matches)) {
          assert.ok(m.slots.length > m.pass, "alguien se tiene que ir");
          for (const g of m.games) assert.ok(g && fits(g, m.slots.length), `${g} no sirve para ${m.slots.length}`);
        }
        if (size === 2) {
          // Los pases directos son de los primeros, y nadie pasa directo dos veces.
          const byes = first.filter((m) => m.slots.length === 1).map((m) => m.slots[0].id!);
          assert.deepEqual([...byes].sort((a, b) => a - b), ids(byes.length));
          assert.ok(matches.every((m) => m.round === 1 || m.slots.length === 2));
        }
        for (const strong of [true, false]) {
          const { all } = play(matches, strong, strong ? 0 : 0.1);
          assert.ok(isOver(all), `no acabó: ${n} personas, de ${size}`);
          const places = standings(all);
          assert.equal(places.size, n, "todos tienen lugar");
          assert.equal([...places.values()].filter((p) => p === 1).length, 1, "un solo campeón");
          if (strong) {
            assert.equal(places.get(1), 1);
            if (n > 1) assert.equal(places.get(2), 2, `el 2 no llegó a la final (${n} de ${size}, pasan ${pass})`);
            if (size === 2 && n >= 4) assert.deepEqual([places.get(3), places.get(4)], [3, 4]);
          }
          checked += 1;
        }
      }

// Quienes ya jugaron juntos se reparten lo más posible en los grupos de la ronda que sigue.
for (let n = 5; n <= 64; n += 1)
  for (const size of [3, 4, 6, 8]) {
    const rounds = roundsOf(buildMatches(ids(n), set({ size })));
    rounds.slice(1).forEach((round, i) => {
      const fair = Math.ceil(rounds[i][0].pass / round.length);
      for (const m of round) {
        const from = m.slots.map((s) => s.from!.match);
        for (const g of new Set(from)) assert.ok(from.filter((x) => x === g).length <= fair, `${n} de ${size}: se repiten rivales`);
      }
    });
  }

// Con 3: uno pasa directo y no hay partida por el tercer lugar.
assert.ok(!buildMatches(ids(3), set({})).some((m) => m.id === THIRD));
assert.ok(buildMatches(ids(4), set({})).some((m) => m.id === THIRD));
assert.ok(!buildMatches(ids(4), set({ third: false })).some((m) => m.id === THIRD));
// El tercer lugar va antes de la final.
assert.deepEqual(inOrder(buildMatches(ids(4), set({}))).map((m) => m.id), ["r1m1", "r1m2", "t", "r2m1"]);

// A 3 partidas: con dos ganadas ya se decidió; con 1 y 1, no.
const duel = (wins: number[]): TorneoMatch => ({ id: "x", round: 1, n: 1, slots: [{ id: 1 }, { id: 2 }], games: ["espadas", "espadas", "espadas"], plays: wins.map((w) => ({ game: "espadas", table: null, places: [{ id: w, place: 1, score: 0 }, { id: 3 - w, place: 2, score: 0 }] })), table: null, pass: 1, rank: null });
assert.deepEqual(verdict(duel([2, 2])).rank, [2, 1]);
assert.equal(verdict(duel([1, 2])).rank, null);
assert.deepEqual(verdict(duel([1, 2, 1])).rank, [1, 2]);

// En grupo, un empate justo en el corte pide otra partida; más abajo no importa.
const four = (places: number[]): TorneoMatch => ({ id: "g", round: 1, n: 1, slots: ids(4).map((id) => ({ id })), games: ["haki"], plays: [{ game: "haki", table: null, places: places.map((place, i) => ({ id: i + 1, place, score: 0 })) }], table: null, pass: 2, rank: null });
assert.deepEqual(verdict(four([1, 2, 2, 4])), { rank: null, tie: true });
assert.deepEqual(verdict(four([3, 1, 2, 3])), { rank: [2, 3, 1, 4], tie: false });

// Repetir una partida: solo si quien salió de ahí no ha jugado la que sigue.
const some = dealGames(buildMatches(ids(4), set({})), set({}), rand);
const one = settle(some.map((m) => (m.id === "r1m1" ? { ...m, plays: duel([1]).plays.map((p) => ({ ...p, places: [{ id: 1, place: 1, score: 0 }, { id: 4, place: 2, score: 0 }] })) } : m)));
assert.equal(finalOf(one)!.slots[0].id, 1);
assert.ok(canRedo(one, "r1m1"));

// Qué juegos sirven: nada de jefes ni de una persona; los de equipos, solo 1 contra 1.
assert.ok(!gamesFor([2]).includes("kizaru") && !gamesFor([2]).includes("tren") && !gamesFor([2]).includes("plaga"));
assert.ok(gamesFor([2]).includes("futbol") && !gamesFor([4]).includes("futbol"));
assert.ok(gamesFor([8]).includes("plaga") && !gamesFor([3, 4]).includes("plaga"));
console.log("Juegos que sirven →", [2, 4, 8].map((n) => `de ${n}: ${gamesFor([n]).length}`).join(" · "));

// Nivel: quien siempre gana queda arriba; quien nunca ha jugado, en medio.
const past = Array.from({ length: 12 }, () => ({ game: "espadas" as const, places: [{ id: 1, place: 1 }, { id: 2, place: 2 }] }));
const level = levelsFor([1, 2, 3], past, ["espadas"]);
assert.ok(level.get(1)!.level > level.get(3)!.level && level.get(3)!.level > level.get(2)!.level);

console.log("9 de a 4 →", JSON.stringify(groupRounds(9, { size: 4, pass: null })));
console.log(`${checked} torneos jugados completos: todo bien`);
