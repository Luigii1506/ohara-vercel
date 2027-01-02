/** La llave de los torneos, sin base ni servidor: npx tsx scripts/prueba-torneo.ts */
import assert from "node:assert/strict";
import { DEFAULT_CONFIG, SIZES, THIRD, buildMatches, canRedo, dealGames, finalOf, fits, gameNow, gamesFor, groupRounds, inOrder, isOver, nextMatch, readConfig, realMatches, remake, roundName, roundsFor, roundsOf, settle, slotText, standings, verdict, withoutPeople, TEAM_SIZES, hasPlayed, membersOf, teamCount, teamPlaces, teamSeat, teamsText, unitOf, aliveOf, everyoneOf, isReady, markOf, playedEver, reshaped, roundNow, turnsOf, type TorneoConfig, type TorneoMatch, type TorneoPlayer } from "../lib/chests/torneo/bracket";
import { GAMES, GAME_KEYS } from "../lib/chests/rules";
import { championsOf, viewOf } from "../lib/chests/torneo/vista";
import { teamsOf } from "../lib/chests/teams";
import { levelsFor } from "../lib/chests/torneo/nivel";

const rand = (n: number) => Math.floor(Math.random() * n);
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const set = (patch: Partial<TorneoConfig>) => readConfig({ ...DEFAULT_CONFIG, fair: false, ...patch });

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


/** Pasa directo uno por ronda como mucho, solo si son impares en 1 contra 1, y nunca la misma persona dos veces. */
function byesOk(matches: TorneoMatch[]) {
  /** Cuántas veces pudo pasar directo alguien que llegue ahí. */
  const eased = new Map<string, number>();
  for (const round of roundsOf(matches)) {
    const byes = round.filter((m) => m.slots.length === 1);
    assert.ok(byes.length <= 1, "más de uno pasa directo");
    for (const m of byes) {
      assert.ok(round.every((x) => x === m || x.slots.length === 2));
    }
    for (const m of round) eased.set(m.id, Math.max(...m.slots.map((s) => (s.from ? eased.get(s.from.match)! : 0))) + Number(m.slots.length === 1));
  }
}
const mostByes = (n: number) => {
  const all = buildMatches(ids(n), set({}));
  const by = new Map(all.map((m) => [m.id, m]));
  const walk = (m: TorneoMatch): number => Number(m.slots.length === 1) + Math.max(...m.slots.map((s) => (s.from ? walk(by.get(s.from.match)!) : 0)));
  return walk(finalOf(all)!);
};
/** Las líneas de la llave: cada partida alimenta a una sola, en orden. */
function drawOk(matches: TorneoMatch[], config: TorneoConfig, n: number) {
  const view = viewOf({ id: 1, name: "", status: "DRAFT", at: "", config, players: ids(n).map((id) => ({ id, name: `${id}`, avatarUrl: null })), matches });
  view.rounds.forEach((round, i) => {
    if (i && view.tree) assert.deepEqual(round.matches.flatMap((m) => m.feeds), view.rounds[i - 1].matches.map((_, k) => k), "líneas cruzadas");
    round.matches.forEach((m) => m.slots.forEach((s) => assert.ok(s.who !== null || (s.from && !/definir|undefined/.test(s.from.es)))));
  });
}

for (const n of ids(64).slice(1)) assert.ok(mostByes(n) <= 1, `con ${n}, alguien podría pasar directo ${mostByes(n)} veces`);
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
        byesOk(matches);
        for (const strong of [true, false]) {
          const { all } = play(matches, strong, strong ? 0 : 0.1);
          assert.ok(isOver(all), `no acabó: ${n} personas, de ${size}`);
          const places = standings(all);
          assert.equal(places.size, n, "todos tienen lugar");
          assert.equal([...places.values()].filter((p) => p === 1).length, 1, "un solo campeón");
          if (strong) {
            assert.equal(places.get(1), 1);
            // Si en la semifinal son tres, pasa directo quien no lo ha hecho: ahí el 1 y el 2 se pueden topar.
            if (n > 1 && !(size === 2 && matches.some((m) => m.round > 1 && m.slots.length === 1))) assert.equal(places.get(2), 2, `el 2 no llegó a la final (${n} de ${size}, pasan ${pass})`);
            if (size === 2 && [4, 8, 16, 32, 64].includes(n)) assert.deepEqual([places.get(3), places.get(4)], [3, 4]);
          }
          checked += 1;
        }
      }

// «Más justa»: con cualquier juego y cualquier cantidad de gente que alcance, todos juegan la primera ronda y se llega a una final.
for (const game of GAME_KEYS.filter((g) => SIZES.some((n) => fits(g, n))))
  for (let n = 2; n <= 64; n += 1) {
    const config = set({ fair: true, game });
    const rounds = roundsFor(n, config);
    if (!rounds) {
      assert.ok(n < GAMES[game].table!.min, `${game} con ${n}: no encontró cómo`);
      continue;
    }
    const matches = dealGames(buildMatches(ids(n), config), config, rand);
    const first = matches.filter((m) => m.round === 1);
    assert.deepEqual(first.flatMap((m) => m.slots.map((s) => s.id)).sort((a, b) => a! - b!), ids(n));
    assert.ok(first.filter((m) => m.slots.length === 1).length <= (fits(game, 3) || fits(game, 5) ? 0 : n % 2), `${game} con ${n}: alguien empieza sin jugar`);
    for (const m of realMatches(matches)) for (const g of m.games) assert.equal(g, game);
    byesOk(matches);
    drawOk(matches, config, n);
    for (const strong of [true, false]) {
      const { all } = play(matches, strong, strong ? 0 : 0.1);
      assert.ok(isOver(all));
      assert.equal(standings(all).size, n);
      if (strong) assert.equal(standings(all).get(1), 1);
      checked += 1;
    }
  }

// Sacar y regresar gente antes de empezar: la llave siempre queda completa, con quienes están y nadie más.
const person = (id: number): TorneoPlayer => ({ id, name: `p${id}`, avatarUrl: null, fichas: 1, level: 1000 + ((id * 37) % 200) - 100, games: id % 3 ? id : 0 });
for (let k = 0; k < 300; k += 1) {
  const pick = (["uno", "azar", "elige"] as const)[k % 3];
  let t = remake({ config: set({ fair: k % 4 !== 3, pick, game: "caceria", size: 2 + rand(5), seeding: (["nivel", "azar", "mano"] as const)[rand(3)] }), players: ids(40).map(person), matches: [] as TorneoMatch[] }, rand);
  while (t.players.length > 2) {
    t = remake(withoutPeople(t, t.players.filter(() => Math.random() < 0.15).map((p) => p.id).slice(0, t.players.length - 2)), rand);
    const inside = t.matches.filter((m) => m.round === 1).flatMap((m) => m.slots.map((s) => s.id!));
    assert.deepEqual([...inside].sort((a, b) => a - b), t.players.map((p) => p.id).sort((a, b) => a - b));
    assert.equal(t.config.out.length + t.players.length, 40);
    if (pick !== "elige") assert.ok(t.matches.every((m) => m.slots.length < 2 || m.games.every(Boolean)));
    // Quien nunca ha jugado no pasa directo si alguien sí.
    const bye = t.matches.find((m) => m.round === 1 && m.slots.length === 1);
    if (bye && t.config.seeding === "nivel") assert.ok(t.players.find((p) => p.id === bye.slots[0].id)!.games > 0 || t.players.every((p) => !p.games));
    checked += 1;
  }
}
// El juego que el dueño ya le puso a la primera ronda no se pierde si todavía se puede.
const chosen = remake({ config: set({ fair: true, pick: "elige" }), players: ids(40).map(person), matches: [] as TorneoMatch[] }, rand);
const withGame = { ...chosen, matches: chosen.matches.map((m) => (m.round === 1 ? { ...m, games: m.games.map(() => "sumo" as const) } : m)) };
for (const gone of [1, 3, 8, 15]) assert.ok(remake(withoutPeople(withGame, ids(gone)), rand).matches.filter((m) => m.round === 1).every((m) => m.games[0] === "sumo"));

// Pasó directo una ronda: repetir su partida solo si no ha jugado la que sigue DESPUÉS del pase, y se dice de dónde sale.
const five = dealGames(buildMatches(ids(5), set({ third: false })), set({ third: false }), rand);
const jump = roundsOf(five)[1].find((m) => m.slots.length === 1)!;
assert.match(slotText(five, finalOf(five)!.slots.find((s) => s.from!.match === jump.id)!).es, /^Gana Ronda 1 [AB]$/);
const origin = jump.slots[0].from!.match;
const win = (all: TorneoMatch[], id: string) => settle(all.map((m) => (m.id === id ? { ...m, plays: m.games.map(() => ({ game: "espadas" as const, table: null, places: m.slots.map((s, i) => ({ id: s.id!, place: i + 1, score: 0 })) })) } : m)));
let step = five;
for (const m of inOrder(five).filter((m) => m.id !== finalOf(five)!.id)) step = win(step, m.id);
assert.ok(canRedo(step, origin));
assert.ok(!canRedo(win(step, finalOf(five)!.id), origin));

assert.deepEqual([40, 32, 16, 8, 6].map((n) => roundName(buildMatches(ids(n), set({})), 1).es), ["Ronda 1", "Dieciseisavos", "Octavos", "Cuartos", "Ronda 1"]);
console.log("40 personas →", JSON.stringify(["espadas", "caceria", "sumo"].map((game) => [game, roundsFor(40, set({ fair: true, game: game as "sumo" }))!.map((r) => `${r.sizes.length}x${r.sizes[0]}>${r.pass}`).join(" ")])));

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

// ─── En equipos (4 contra 4) ──────────────────────────────────────────────
{
  const folk = (n: number): TorneoPlayer[] => ids(n).map((id) => ({ id, name: `p${id}`, avatarUrl: null, fichas: 1, level: 1000 + rand(300), games: rand(3) }));
  const four = (n: number, patch: Partial<TorneoConfig> = {}) => remake({ config: set({ team: 4, game: "jala", ...patch }), players: folk(n), matches: [] as TorneoMatch[] }, rand);
  // El caso del dueño: 30 personas en La cuerda.
  const t30 = four(30);
  assert.equal(teamsText(30, 4), "8 equipos: 6 de 4 y 2 de 3");
  assert.deepEqual(roundsOf(t30.matches).map((r) => r.length), [4, 2, 1]);
  assert.ok(t30.matches.every((m) => m.games.every((g) => g === "jala")));
  for (const team of TEAM_SIZES)
    for (let n = 2; n <= 64; n += 1)
      for (const seeding of ["nivel", "azar", "mano"] as const) {
        const t = four(n, { team, seeding, finalSeries: 3 });
        const sizes = new Map<number, number>();
        for (const p of t.players) sizes.set(p.team!, (sizes.get(p.team!) ?? 0) + 1);
        const all = Array.from(sizes.values());
        assert.equal(all.length, teamCount(n, team));
        assert.equal(all.reduce((a, b) => a + b, 0), n);
        assert.ok(Math.max(...all) - Math.min(...all) <= 1 && Math.max(...all) <= team, "equipos disparejos");
        byesOk(t.matches);
        // Un color por persona, y el juego las ve en su equipo.
        const m = realMatches(t.matches)[0];
        for (const game of gamesFor([2], team)) {
          for (const turn of [0, 1]) {
            const seats = m.slots.flatMap((s, i) => membersOf(t.players, s.id).map((p, k) => ({ unit: s.id, side: (i + turn) % 2, color: teamSeat(game, (i + turn) % 2, k) }))).sort((a, b) => a.color - b.color);
            assert.equal(new Set(seats.map((s) => s.color)).size, seats.length);
            assert.ok(seats.every((s) => s.color < team * 2));
            assert.deepEqual(teamsOf(game, seats), seats.map((s) => s.side), `${game} ${n} de ${team}`);
          }
        }
        const { all: done } = play(t.matches, false, 0.1);
        assert.ok(isOver(done));
        const places = standings(done);
        const end = { ...t, matches: done, players: t.players.map((p) => ({ ...p, place: places.get(unitOf(p)) })), id: 1, name: "x", status: "DONE", at: "" };
        assert.ok(end.players.every((p) => p.place), "alguien sin lugar");
        const won = championsOf(viewOf(end));
        assert.equal(won.length, sizes.get(-finalOf(done)!.rank![0]));
      }
  // El mejor equipo no se lleva a todos los buenos.
  const even = remake({ config: set({ team: 4, game: "jala", seeding: "nivel" }), players: ids(32).map((id): TorneoPlayer => ({ id, name: `p${id}`, avatarUrl: null, fichas: 1, level: 2000 - id, games: 1 })), matches: [] as TorneoMatch[] }, rand);
  const sums = ids(8).map((k) => membersOf(even.players, -k).reduce((a, p) => a + p.level, 0));
  assert.equal(Math.max(...sums), Math.min(...sums));
  // Quién ganó, según los lugares de la mesa.
  const P = ids(8).map((id) => ({ id, team: id <= 4 ? 1 : 2 }));
  const seat = (customerId: number, place: number | null) => ({ customerId, place, score: 10 });
  assert.deepEqual(teamPlaces([-1, -2], P, P.map((p) => seat(p.id, p.team === 2 ? 1 : 2))).map((x) => x.place), [2, 1]);
  // Llegaron 4 contra 2: el juego pasa a la persona 4 al otro equipo. Cuenta su equipo de verdad.
  assert.deepEqual(teamPlaces([-1, -2], P, [1, 2, 3].map((x) => seat(x, 1)).concat([4, 5, 6].map((x) => seat(x, 2)))).map((x) => x.place), [1, 2]);
  assert.deepEqual(teamPlaces([-1, -2], P, [1, 2, 3].map((x) => seat(x, 2)).concat([4, 5, 6].map((x) => seat(x, 1)))).map((x) => x.place), [2, 1]);
  // Nadie de un equipo.
  assert.deepEqual(teamPlaces([-1, -2], P, [seat(1, 1), seat(2, 1), seat(3, 2), seat(4, 2)]).map((x) => x.place), [1, null]);
  // Cambiar a alguien de equipo, sacar gente y regresar a 1 contra 1.
  const hand = { ...t30, config: { ...t30.config, seeding: "mano" as const }, players: [...t30.players] };
  const other = hand.players.findIndex((p) => p.team !== hand.players[0].team);
  [hand.players[0], hand.players[other]] = [hand.players[other], hand.players[0]];
  const moved = remake(hand, rand);
  assert.equal(moved.players[0].team, t30.players[0].team);
  assert.equal(moved.players.filter((p, i) => p.id !== t30.players[i].id).length, 2);
  assert.equal(new Set(remake(withoutPeople(t30, [1, 2, 3, 4, 5, 6]), rand).players.map((p) => p.team)).size, 6);
  const solo = remake({ ...t30, config: readConfig({ fair: true, team: 0 }, t30.config) }, rand);
  assert.ok(solo.players.every((p) => !("team" in p)) && solo.matches.flatMap((m) => m.slots).every((s) => s.id === null || s.id > 0));
  assert.ok(!hasPlayed(t30.matches, -1));
  // Un juego que no es de equipos se cambia solo; «El corte» es de dos.
  assert.ok(["futbol", "jala"].includes(four(16, { game: "espadas" }).config.game!));
  assert.ok(!gamesFor([2], 4).includes("corte") && gamesFor([2], 2).includes("corte"));
  // Lo guardado antes de los equipos se lee igual.
  assert.equal(readConfig({ fair: true, size: 4 }).team, 0);
  console.log("equipos ✓");
}

// ─── Saltar a quien no llega, en círculo ──────────────────────────────────
{
  const jump = (all: TorneoMatch[], id: string, at: number) => all.map((m) => (m.id === id ? { ...m, skipped: at } : m));
  const end = (all: TorneoMatch[], m: TorneoMatch) => settle(all.map((x) => (x.id === m.id ? { ...x, skipped: undefined, plays: [...x.plays, { game: gameNow(m)!, table: null, places: m.slots.map((s, i) => ({ id: s.id!, place: i + 1, score: 0 })) }] } : x)));
  const config = set({ series: 1 });
  let all = dealGames(buildMatches(ids(8), config), config, rand);
  // A falta, B falta, C y D se juegan: regresa a A; A sigue faltando: B; luego otra vez A.
  all = jump(all, "r1m1", 1);
  assert.equal(nextMatch(all)!.id, "r1m2");
  all = jump(all, "r1m2", 2);
  for (const id of ["r1m3", "r1m4"]) {
    assert.equal(nextMatch(all)!.id, id);
    all = end(all, nextMatch(all)!);
  }
  assert.ok(all.some((m) => m.round === 2 && isReady(m)), "ya hay una semifinal con su gente…");
  assert.equal(roundNow(all), 1);
  assert.equal(nextMatch(all)!.id, "r1m1"); // …pero no se juega hasta acabar los cuartos
  all = jump(all, "r1m1", 3);
  assert.equal(nextMatch(all)!.id, "r1m2");
  all = end(all, nextMatch(all)!);
  assert.deepEqual(turnsOf(all).map((m) => m.id), ["r1m1"]);
  all = end(all, nextMatch(all)!);
  assert.equal(roundNow(all), 2);
  // Una serie a la mitad sigue antes que las demás; si se salta, va al final.
  const long = set({ series: 3 });
  let three = end(dealGames(buildMatches(ids(8), long), long, rand), { ...nextMatch(dealGames(buildMatches(ids(8), long), long, rand))!, id: "r1m3" });
  assert.equal(nextMatch(three)!.id, "r1m3");
  three = jump(three, "r1m3", 5);
  assert.deepEqual(turnsOf(three).map((m) => m.id), ["r1m1", "r1m2", "r1m4", "r1m3"]);
  // Saltando al azar, todo torneo acaba y nunca se adelanta una ronda.
  for (let k = 0; k < 2000; k += 1) {
    const c = set({ size: 2 + rand(4), series: 1, pick: "azar", team: k % 4 === 0 ? 2 + rand(3) : 0 });
    const t = remake({ config: c, players: ids(2 + rand(40)).map(person), matches: [] as TorneoMatch[] }, rand);
    let m = t.matches;
    let clock = 1;
    for (let step = 0; nextMatch(m); step += 1) {
      assert.ok(step < 3000);
      const now = nextMatch(m)!;
      assert.ok(m.every((x) => x.slots.length < 2 || x.round >= now.round || x.rank), "se adelantó una ronda");
      m = turnsOf(m).length > 1 && Math.random() < 0.5 ? jump(m, now.id, (clock += 1)) : end(m, now);
    }
    assert.ok(isOver(m));
  }
  console.log("saltar en círculo ✓");
}

// ─── Cambiar la llave a medio torneo ──────────────────────────────────────
{
  let changes = 0;
  for (let k = 0; k < 3000; k += 1) {
    type T = { config: TorneoConfig; players: TorneoPlayer[]; matches: TorneoMatch[] };
    let t: T = remake({ config: set({ fair: k % 3 === 0, pick: k % 5 ? "uno" : "azar", game: "sumo", finalSeries: 1 }), players: ids(4 + rand(36)).map(person), matches: [] as TorneoMatch[] }, rand);
    let fresh = 1000;
    for (let turn = 0; turn < 4 && !isOver(t.matches); turn += 1) {
      for (let n = rand(8); n > 0 && nextMatch(t.matches); n -= 1) {
        const m = nextMatch(t.matches)!;
        const order = m.slots.map((s) => s.id!).sort(() => Math.random() - 0.5);
        t = { ...t, matches: settle(t.matches.map((x) => (x.id === m.id ? { ...x, plays: [...x.plays, { game: gameNow(m)!, table: null, places: order.map((id, i) => ({ id, place: i + 1, score: 0 })) }] } : x))) };
      }
      if (isOver(t.matches)) break;
      const alive = aliveOf(t.players, t.matches);
      const added = Array.from({ length: rand(5) }, () => person((fresh += 1)));
      const people = [...alive.filter(() => Math.random() > 0.05), ...added];
      if (people.length < 2) continue;
      const team = people.length >= 4 ? [0, 2, 3, 4][rand(4)] : 0;
      const config = readConfig(team ? { team, fair: false, size: 2, pick: "uno", game: "jala" } : { team: 0, fair: Math.random() < 0.5, size: 2, pick: k % 5 ? "uno" : "azar", game: "sumo" }, t.config);
      // Lo que arma Studio…
      const seen = remake({ config: { ...config, seeding: "nivel" }, players: people.map(({ team: _t, ...p }) => p), matches: [] as TorneoMatch[] }, rand);
      // …y lo que arma el servidor con lo que Studio le manda.
      const known = new Map([...everyoneOf(t), ...added].map((p) => [p.id, p]));
      const next = reshaped(t, { config: seen.config, order: seen.players.map((p) => p.id), games: Object.fromEntries(seen.matches.map((m) => [m.id, m.games])) }, known)!;
      assert.equal(markOf(next.matches), markOf(seen.matches), "la llave que se vio no es la que queda");
      assert.deepEqual(next.matches.map((m) => m.games), seen.matches.map((m) => m.games));
      assert.deepEqual(next.players.map((p) => [p.id, p.team ?? 0]), seen.players.map((p) => [p.id, p.team ?? 0]));
      assert.ok(next.matches.every((m) => m.slots.length < 2 || m.games.every(Boolean)));
      // Nadie se pierde de la memoria, y quien ya jugó sigue contando como que jugó.
      const was = { ids: everyoneOf(t).map((p) => p.id), played: everyoneOf(t).filter((p) => playedEver(t, p.id)).map((p) => p.id) };
      const any = t.matches.some((m) => m.plays.length);
      t = { ...t, ...next };
      if (any) for (const id of was.ids) assert.ok(everyoneOf(t).some((p) => p.id === id));
      for (const id of was.played) assert.ok(playedEver(t, id));
      const view = viewOf({ id: 1, name: "", status: "ACTIVE", at: "", config: t.config, players: t.players, matches: t.matches });
      for (const old of view.before ?? []) assert.ok(old.rounds.every((r) => r.matches.length && r.matches.every((m) => m.state === "fin" && m.slots.every((s) => s.who !== null))));
      assert.deepEqual(readConfig(JSON.parse(JSON.stringify(t.config))).before.length, t.config.before.length);
      changes += 1;
    }
    const { all } = play(t.matches, false, 0);
    assert.ok(isOver(all));
    const places = standings(all);
    assert.ok(t.players.every((p) => places.has(unitOf(p))));
  }
  console.log(`${changes} cambios a medio torneo ✓`);
}
