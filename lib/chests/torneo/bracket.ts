import { GAMES, GAME_KEYS, MAX_BERRIES, isBossGame, isGameKey, isTableGame, isTeamGame, type GameKey, type Text } from "@/lib/chests/rules";

/**
 * La llave de un torneo (dueño 2027-01-01: «que el bracket inicial tú lo puedas crear de una forma inteligente y justa»). Puro: lo usan el servidor, Studio, /juegos y el
 * overlay, y se prueba sin base (scripts/prueba-torneo.ts).
 *
 *   · Todos empiezan igual: en la primera ronda juegan TODOS (dueño 2027-01-01, con 40 personas 24 pasaban directo: «todos debería de empezar igual»). Solo si es 1 contra 1 y
 *     son impares alguien pasa directo: uno por ronda y nunca el mismo dos veces.
 *   · «Más justa» (`fairRounds`): con la gente que haya, prueba todas las formas de llegar a una final con juegos que sirvan y se queda con la más pareja.
 *   · Grupos parejos (nunca se llevan más de uno), repartidos en zigzag: los mejores se encuentran lo más tarde posible. Pasan los mejores de cada uno y, en la ronda que
 *     sigue, quienes ya jugaron juntos quedan en grupos distintos mientras se pueda.
 *   · Cada llave puede ser a una o a varias partidas: entre dos gana quien junte la mayoría; en grupo se suman puntos por lugar.
 *   · En equipos (dueño 2027-01-02, con 30 personas en La cuerda: «ponmelo de 4vs4 directo»): los equipos son fijos y pelean de dos en dos. En la llave cada equipo es UNA
 *     entrada, con su número en negativo (−3 = Equipo 3; `unitOf` / `membersOf`); quién va en cuál lo dice `team` de cada persona.
 *   · Las rondas se juegan una tras otra: si falta alguien, su partida se salta y se regresa a ella, en círculo, antes de pasar a la ronda que sigue (`turnsOf`).
 *   · A medio torneo la llave se puede cambiar (más gente, equipos, otro juego): lo jugado se queda en `before`.
 *   · Un empate nunca lo decide la suerte: se juega otra, o el dueño dice quién pasa.
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 64;
/** De cuántos puede ser cada partida. */
export const SIZES = [2, 3, 4, 5, 6, 7, 8] as const;
/** De cuántos puede ser un equipo; 0 = cada quien por su cuenta. */
export const TEAM_SIZES = [2, 3, 4] as const;
export type GamePick = "uno" | "azar" | "elige";
export type Seeding = "nivel" | "azar" | "mano";

export type TorneoConfig = {
  /** De qué live salió la gente (si se cayó y volvió, son varios); vacío = solo quien puso el dueño. */
  liveIds: string[];
  liveAt: string | null;
  /** El sistema escoge de cuántos es cada partida y cuántos pasan, según cuánta gente haya; apagado, lo dicen `size` y `pass`. */
  fair: boolean;
  /** Cuántos por partida: 2 = 1 contra 1. Con `fair`, la más grande que salió. */
  size: number;
  /** De cuántas personas es cada equipo; 0 = cada quien por su cuenta. En equipos siempre pelean dos (`size` 2). */
  team: number;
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
  /** A quiénes sacó el dueño al armarlo, por si regresan. */
  out: { id: number; name: string; avatarUrl: string | null }[];
  /** Se pasó lista: quién escribió «!torneo»; null = todavía no. */
  roll: Roll | null;
  /** Mientras se pasa lista, quien escriba «!torneo» y tenga ficha entra solo, aunque no esté en la lista. Sin live = torneo abierto: empieza vacío. */
  walkIn: boolean;
  /** Que salga en el stream a quién le toca y quién no ha entrado. */
  stream: boolean;
  /** Las llaves de antes, si se cambió a medio torneo: lo que ya se jugó, con quiénes. La más vieja primero. */
  before: Stage[];
};
export type Stage = { size: number; team: number; players: TorneoPlayer[]; matches: TorneoMatch[] };

/**
 * Pasar lista (dueño 2027-01-01: «hacer un comando !torneo… se pondrá verde para indicar que sí está la persona, y ya con los verdes hacer el verdadero bracket»).
 * `people` en el orden en que llegaron; también quien lo escribió sin estar en la lista («Quieren entrar»).
 */
export type Roll = { /** Se está viendo en el stream. */ open: boolean; /** Desde cuándo cuentan los mensajes. */ at: string; people: RollPerson[] };
export type RollPerson = { id: number; name: string; avatarUrl: string | null; /** Lo escribió en TikTok. */ tt?: true };

export const TORNEO_COMMAND = "!torneo";
// También «¡torneo» (el teclado en español lo pone fácil) y «!torneos».
const COMMAND_RE = /^\s*[!¡]\s*torneos?(?![a-zà-öø-ÿ0-9_])/i;
export const isTorneoCommand = (text: string | null | undefined) => COMMAND_RE.test(text ?? "");

export type TorneoPlayer = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** Cuántas fichas compró en ese live. */
  fichas: number;
  /** Lo agregó el dueño. */
  extra?: true;
  /** Entró solo, con «!torneo» y su ficha. */
  walk?: true;
  /** Es el dueño. */
  host?: true;
  /** En qué equipo va (1, 2, 3…), si es por equipos. */
  team?: number;
  /** La ficha que gastó para entrar. */
  ficha?: number;
  /** Qué tan bien juega (lib/chests/torneo/nivel.ts) y con cuántas partidas se sabe. */
  level: number;
  games: number;
  /** En qué lugar quedó, al terminar. */
  place?: number;
};

/** Un lugar de una partida: alguien (o un equipo, en negativo), o de dónde va a salir. */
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
  /** Desde cuándo los espera su mesa (hora en ms). */
  since?: number;
  /** El dueño canceló su mesa: no se llama sola. */
  held?: true;
  /** Se saltó porque faltaba alguien (hora en ms): le vuelve a tocar después de las demás de su ronda. */
  skipped?: number;
  /** Cuántos pasan. */
  pass: number;
  /** Cómo quedaron, del primero al último; null = todavía no se decide. */
  rank: number[] | null;
  /** La decidió el dueño, o pasó directo. */
  by?: "mano" | "pase";
};

export const THIRD = "t";

// ─── Ajustes ──────────────────────────────────────────────────────────────

export const DEFAULT_CONFIG: TorneoConfig = { liveIds: [], liveAt: null, fair: true, size: 2, team: 0, pass: null, series: 1, finalSeries: 3, third: true, pick: "uno", game: "espadas", pool: [], sameRound: true, seeding: "nivel", clean: true, spend: true, auto: true, berries: [50, 25, 15, 10], prizes: [], out: [], roll: null, walkIn: false, stream: true, before: [] };
/** A cuántas partidas: entre dos siempre impar. */
export const seriesOf = (size: number) => (size === 2 ? [1, 3, 5] : [1, 2, 3]);
const near = (list: readonly number[], raw: unknown, base: number) => (list.includes(raw as number) ? (raw as number) : list.includes(base) ? base : list[0]);

function readRoll(raw: unknown): Roll | null {
  const r = (raw && typeof raw === "object" ? raw : null) as Partial<Roll> | null;
  if (!r || typeof r.at !== "string" || !Array.isArray(r.people)) return null;
  return { open: r.open === true, at: r.at, people: r.people.filter((p) => Number.isInteger(p?.id) && typeof p.name === "string") };
}

export function readConfig(raw: unknown, base: TorneoConfig = DEFAULT_CONFIG): TorneoConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const flag = (key: "fair" | "third" | "sameRound" | "clean" | "spend" | "auto" | "stream" | "walkIn") => (typeof r[key] === "boolean" ? (r[key] as boolean) : base[key]);
  const team = near([0, ...TEAM_SIZES], r.team, base.team);
  const size = team ? 2 : near(SIZES, r.size, base.size);
  const pass = r.pass === null ? null : Number.isInteger(r.pass) ? (r.pass as number) : base.pass;
  const games = (value: unknown) => (Array.isArray(value) ? GAME_KEYS.filter((g) => value.includes(g)) : null);
  return {
    liveIds: Array.isArray(r.liveIds) ? r.liveIds.filter((id): id is string => typeof id === "string").slice(0, 10) : base.liveIds,
    liveAt: typeof r.liveAt === "string" || r.liveAt === null ? (r.liveAt as string | null) : base.liveAt,
    fair: !team && flag("fair"),
    size,
    team,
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
    out: Array.isArray(r.out) ? (r.out as TorneoConfig["out"]).filter((p) => Number.isInteger(p?.id) && typeof p.name === "string") : base.out,
    roll: r.roll === undefined ? base.roll : readRoll(r.roll),
    walkIn: flag("walkIn"),
    stream: flag("stream"),
    before: Array.isArray(r.before) ? (r.before as Stage[]).filter((s) => Array.isArray(s?.players) && Array.isArray(s.matches)) : base.before,
  };
}

// ─── Qué juegos sirven ────────────────────────────────────────────────────

/**
 * ¿Este juego sirve para una partida de `n`? Fuera los de una persona y los de uno contra todos (no es parejo); los de equipos, solo de 1 contra 1: en grupo ganarían varios
 * a la vez. `team` = en equipos de tantos: solo los de equipos donde quepan los dos.
 */
export function fits(game: GameKey, n: number, team = 0) {
  const table = GAMES[game].table;
  if (team) return Boolean(table) && isTeamGame(game) && n === 2 && table!.max >= team * 2;
  return Boolean(table) && isTableGame(game) && !isBossGame(game) && (n === 2 || !isTeamGame(game)) && table!.min <= n && n <= table!.max;
}
/** Los que sirven para TODOS los tamaños que va a haber. */
export const gamesFor = (sizes: number[], team = 0) => GAME_KEYS.filter((game) => sizes.every((n) => fits(game, n, team)));

/** No salen en el sorteo si el dueño no los marca: uno es pura suerte y el otro dura mucho. Escogidos a mano, sí. */
const NOT_DRAWN: GameKey[] = ["bigmom", "poker", "ruta", "ocho"];
export const drawable = (sizes: number[], pool: GameKey[], team = 0) => gamesFor(sizes, team).filter((g) => (pool.length ? pool.includes(g) : !NOT_DRAWN.includes(g)));

// ─── Equipos ──────────────────────────────────────────────────────────────

/** Cuántos equipos salen con esa gente: los más completos que se pueda (30 de a 4 = 8 equipos, dos de ellos con 3). Siempre al menos dos. */
export const teamCount = (people: number, team: number) => Math.max(2, Math.ceil(people / team));
/** Reparte en zigzag y en orden: el mejor al primero, el que sigue al segundo… y de regreso. Así quedan parejos y nunca se llevan más de una persona. */
function withTeams(players: TorneoPlayer[], team: number): TorneoPlayer[] {
  const count = teamCount(players.length, team);
  return players.map((p, i) => {
    const [row, col] = [Math.floor(i / count), i % count];
    return { ...p, team: (row % 2 ? count - 1 - col : col) + 1 };
  });
}
type Member = Pick<TorneoPlayer, "id" | "team">;
/** Cómo sale en la llave: su equipo o esa persona. */
export const unitOf = (p: Member) => (p.team ? -p.team : p.id);
/** Quiénes son: los del equipo, o esa persona sola. */
export const membersOf = <P extends Member>(players: P[], unit: number | null): P[] => (unit === null ? [] : players.filter((p) => unitOf(p) === unit));
export const teamName = (unit: number): Text => ({ es: `Equipo ${-unit}`, en: `Team ${-unit}` });
/** En qué color se sienta: en «El corte de Sanji» los dos primeros son un equipo; en los demás se van turnando (lib/chests/teams.ts). */
export const teamSeat = (game: GameKey, side: number, k: number) => (game === "corte" ? side * 2 + k : k * 2 + side);
/**
 * Cómo quedó cada equipo, con el lugar de cada persona. Gana el que tenga a más de los suyos en primero: si llegaron muy pocos de un lado, el juego empareja pasando a
 * alguien al otro equipo. Un equipo del que nadie jugó no tiene lugar.
 */
export function teamPlaces<P extends Member>(units: number[], players: P[], seats: { customerId: number | null; place: number | null; score: number }[]): PlayedGame["places"] {
  const all = units.map((id) => {
    const mine = membersOf(players, id).flatMap((p) => seats.find((s) => s.customerId === p.id && s.place !== null) ?? []);
    return { id, won: mine.length ? mine.filter((s) => s.place === 1).length / mine.length : -1, score: mine.reduce((sum, s) => sum + s.score, 0) };
  });
  return all.map(({ id, won, score }) => ({ id, place: won < 0 ? null : 1 + all.filter((x) => x.won > won).length, score }));
}

// ─── Armarla ──────────────────────────────────────────────────────────────

export type Round = { sizes: number[]; pass: number };
/** `n` personas en `count` partidas, lo más parejo que se puede: las más grandes primero. */
const share = (n: number, count: number) => Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));

/** Cuánta gente hay en cada grupo y cuántos pasan, ronda por ronda. La última es la final. */
export function groupRounds(n: number, { size, pass }: Pick<TorneoConfig, "size" | "pass">): Round[] {
  const rounds: Round[] = [];
  for (let left = n; ; ) {
    const count = Math.ceil(left / size);
    const sizes = share(left, count);
    if (count === 1) return [...rounds, { sizes, pass: 1 }];
    // Del grupo más chico siempre se va alguien: así pasar cuesta casi lo mismo en todos.
    const through = Math.max(1, Math.min(pass ?? Math.floor(size / 2), sizes.at(-1)! - 1));
    rounds.push({ sizes, pass: through });
    left = count * through;
  }
}

/**
 * La forma más justa de llegar a una final con `n` personas. Prueba todas: en cuántas partidas se reparte cada ronda y cuántos pasan. Lo que más pesa, en orden:
 *   1. que a nadie le toque más fácil: nadie pasa sin jugar y los grupos son iguales; cuenta más mientras más gente siga (en la primera ronda, todos);
 *   2. que una mala partida no saque a casi todos: que pase como la mitad;
 *   3. que no sean demasiadas partidas.
 * `ok` = hay un juego para esas partidas en esa ronda. null = con esos juegos no se puede.
 */
export function fairRounds(n: number, ok: (sizes: number[], round: number) => boolean): Round[] | null {
  type Plan = { cost: number; rounds: Round[] };
  const memo = new Map<string, Plan | null>();
  const best = (left: number, round: number): Plan | null => {
    const key = `${left}-${round}`;
    if (memo.has(key)) return memo.get(key)!;
    let top: Plan | null = null;
    const offer = (cost: number, rounds: Round[]) => {
      if (!top || cost < top.cost - 1e-9) top = { cost, rounds };
    };
    if (left <= 8 && ok([left], round)) offer(0.06 + Math.max(0, left - 4) * 0.06 + (round === 1 && left > 3 ? 0.3 : 0), [{ sizes: [left], pass: 1 }]);
    for (let count = 2; count <= Math.ceil(left / 2); count += 1) {
      const sizes = share(left, count);
      const [big, small] = [sizes[0], sizes.at(-1)!];
      if (big > 8 || !ok(Array.from(new Set(sizes)).filter((s) => s > 1), round)) continue;
      const uneven = big === small ? 0 : small === 1 ? 2 : 1 / big;
      for (let pass = 1; pass <= Math.max(1, small - 1); pass += 1) {
        const after = best(count * pass, round + 1);
        if (!after) continue;
        const [alive, chance] = [left / n, (pass * count) / left];
        offer(alive * uneven * 3 + alive * Math.max(0, 0.5 - chance) * 1.6 + (count / n) * 0.9 + 0.05 + after.cost, [{ sizes, pass }, ...after.rounds]);
      }
    }
    memo.set(key, top);
    return top;
  };
  return best(n, 1)?.rounds ?? null;
}

/** Cómo va a ser, ronda por ronda. null = con ese juego (o esos) no se puede con esta gente. `old` = la llave de antes: los juegos que el dueño ya le puso a una ronda mandan. */
export function roundsFor(n: number, config: TorneoConfig, old: TorneoMatch[] = []): Round[] | null {
  if (n < MIN_PLAYERS) return [];
  if (config.team) return groupRounds(teamCount(n, config.team), { size: 2, pass: null });
  if (!config.fair) return groupRounds(n, config);
  const { pick, game, pool, sameRound } = config;
  if (pick === "uno") return fairRounds(n, (sizes) => Boolean(game) && sizes.every((s) => fits(game!, s)));
  if (pick === "azar") return fairRounds(n, (sizes) => (sameRound ? drawable(sizes, pool).length > 0 : sizes.every((s) => drawable([s], pool).length > 0)));
  const chosen = new Map<number, GameKey[]>();
  for (const m of old) if (m.id !== THIRD && m.slots.length > 1) chosen.set(m.round, [...(chosen.get(m.round) ?? []), ...m.games.filter((g): g is GameKey => g !== null)]);
  return fairRounds(n, (sizes, round) => sizes.every((s) => (chosen.get(round) ?? []).every((g) => fits(g, s)))) ?? fairRounds(n, (sizes) => gamesFor(sizes).length > 0);
}

const blank = (id: string, round: number, n: number, slots: Slot[], pass = 1): TorneoMatch => ({ id, round, n, slots, games: [], plays: [], table: null, pass, rank: null });
const idOf = (round: number, n: number) => `r${round}m${n}`;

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

/** `gather` = quienes ya pasaron directo juegan entre ellos: solo si hace falta para que nadie pase así dos veces. */
function assemble(ids: number[], rounds: Round[], third: boolean, gather = false): TorneoMatch[] {
  let all: TorneoMatch[] = [];
  /** Quién entra a la ronda, del mejor al peor sembrado; `from` = de qué partida viene. */
  let coming: Slot[] = ids.map((id) => ({ id }));
  /** Cuántas veces pudo haber pasado directo quien salga de ahí, contando todo su camino. */
  const eased = new Map<string, number>();
  const easedOf = (s: Slot) => (s.from ? (eased.get(s.from.match) ?? 0) : 0);
  rounds.forEach(({ sizes, pass }, i) => {
    const round = i + 1;
    const made = sizes.map((_, n): Slot[] => (void n, []));
    // Impares en 1 contra 1: pasa directo quien menos veces haya podido pasar así y, entre ellos, el mejor sembrado.
    const bye = sizes.at(-1) === 1 && sizes.length > 1 ? [...coming].sort((a, b) => easedOf(a) - easedOf(b))[0] : null;
    if (bye) made[sizes.length - 1].push(bye);
    let rest = coming.filter((s) => s !== bye);
    let pairs = 0;
    if (gather && sizes[0] === 2) {
      const lucky = rest.filter((s) => easedOf(s) > 0);
      for (; pairs * 2 + 1 < lucky.length; pairs += 1) made[sizes.length - 1 - Number(Boolean(bye)) - pairs].push(lucky[pairs * 2], lucky[pairs * 2 + 1]);
      rest = rest.filter((s) => lucky.indexOf(s) < 0 || lucky.indexOf(s) >= pairs * 2);
    }
    const open = sizes.length - Number(Boolean(bye)) - pairs;
    rest
      .forEach((slot, k) => {
        // En zigzag: el 1 al primer grupo, el 2 al segundo… y de regreso.
        const [row, col] = [Math.floor(k / open), k % open];
        const turn = row % 2 ? open - 1 - col : col;
        const best = made
          .map((group, n) => ({ n, room: group.length < sizes[n], met: slot.from ? group.filter((s) => s.from?.match === slot.from!.match).length : 0, full: group.length, off: Math.abs(n - turn) }))
          .filter((g) => g.room)
          .sort((a, b) => a.met - b.met || a.full - b.full || a.off - b.off)[0];
        made[best.n].push(slot);
      });
    spread(made);
    const matches = made.map((slots, n) => blank(idOf(round, n + 1), round, n + 1, slots, slots.length === 1 ? 1 : pass));
    for (const m of matches) eased.set(m.id, Math.max(...m.slots.map(easedOf)) + Number(m.slots.length === 1));
    all.push(...matches);
    // Primero todos los primeros lugares, luego los segundos… Quien pasó directo va en su lugar de siembra, no al final.
    const order = bye ? [matches.at(-1)!, ...matches.slice(0, -1)] : matches;
    coming = Array.from({ length: pass }, (_, p) => order.filter((m) => p < m.pass).map((m): Slot => ({ id: null, from: { match: m.id, place: p + 1 } }))).flat();
  });
  if (!gather && Math.max(...Array.from(eased.values())) > 1) return assemble(ids, rounds, third, true);
  if (all.every((m) => m.pass === 1)) all = untangle(all);
  const end = all.at(-1);
  const semis = all.filter((m) => m.round === rounds.length - 1);
  // Si uno de los finalistas pasó directo, quien perdió la otra semifinal ya es tercer lugar.
  if (third && end?.slots.length === 2 && semis.length === 2 && semis.every((m) => m.slots.length > 1 && m.pass === 1)) all.push(blank(THIRD, rounds.length, 2, semis.map((m) => ({ id: null, from: { match: m.id, place: 2 } }))));
  return all;
}

/** Cuando solo pasa uno de cada partida es un árbol: se acomoda para que sus líneas no se crucen. */
function untangle(matches: TorneoMatch[]): TorneoMatch[] {
  const by = new Map(matches.map((m) => [m.id, m]));
  const rounds: TorneoMatch[][] = [];
  for (let level = matches.slice(-1); level.length; level = level.flatMap((m) => m.slots.flatMap((s) => (s.from ? [by.get(s.from.match)!] : [])))) rounds.unshift(level);
  const names = new Map(rounds.flatMap((round, i) => round.map((m, n) => [m.id, idOf(i + 1, n + 1)] as const)));
  return rounds.flatMap((round) => round.map((m, n) => ({ ...m, id: names.get(m.id)!, n: n + 1, slots: m.slots.map((s) => (s.from ? { ...s, from: { ...s.from, match: names.get(s.from.match)! } } : s)) })));
}

/** `ids` = la gente en orden de siembra (en equipos, entran los equipos). Todavía sin juegos (`dealGames`). Vacía = no se puede (`roundsFor`). */
export const buildMatches = (ids: number[], config: TorneoConfig, old: TorneoMatch[] = []): TorneoMatch[] => settle(assemble(config.team && ids.length >= MIN_PLAYERS ? Array.from({ length: teamCount(ids.length, config.team) }, (_, i) => -(i + 1)) : ids, roundsFor(ids.length, config, old) ?? [], config.third));

/**
 * La llave de nuevo, con lo que haya cambiado (gente, ajustes). Lo que ya se había elegido o sorteado se queda si todavía sirve. `fresh` = volver a sortear los juegos.
 * La usan el servidor y Studio, para que se vea cambiada desde que se toca.
 */
export function remake<T extends { config: TorneoConfig; players: TorneoPlayer[]; matches: TorneoMatch[] }>(t: T, rand: (n: number) => number, fresh = false): T {
  let players = t.players;
  if (t.config.seeding === "nivel") {
    players = [...players].sort((a, b) => b.level - a.level);
    // Si alguien tiene que pasar directo, que no sea quien nunca ha jugado.
    const first = players.find((p) => p.games > 0);
    if (first) players = [first, ...players.filter((p) => p !== first)];
  }
  players = t.config.team && players.length >= MIN_PLAYERS ? withTeams(players, t.config.team) : players.map(({ team: _team, ...p }) => p);
  const bare = buildMatches(players.map((p) => p.id), t.config, t.matches);
  const sizes = realMatches(bare).map((m) => m.slots.length);
  let { config } = t;
  if (config.fair) config = readConfig({ size: Math.max(2, ...sizes) }, config);
  // Cambió de cuántos es: si su juego ya no sirve, el primero que sí.
  else if (config.pick === "uno" && sizes.length && !(config.game && sizes.every((n) => fits(config.game!, n, config.team)))) config = { ...config, game: gamesFor(sizes, config.team)[0] ?? null };
  return { ...t, config, players, matches: dealGames(bare, config, rand, fresh ? [] : t.matches) };
}

/** Sin esas personas; quedan anotadas en `out`. */
export const withoutPeople = <T extends { config: TorneoConfig; players: TorneoPlayer[] }>(t: T, ids: number[]): T => {
  const gone = t.players.filter((p) => ids.includes(p.id));
  return { ...t, players: t.players.filter((p) => !ids.includes(p.id)), config: { ...t.config, out: [...t.config.out.filter((p) => !ids.includes(p.id)), ...gone.map(({ id, name, avatarUrl }) => ({ id, name, avatarUrl }))] } };
};

/** Cómo va la lista: quién confirmó, quién falta y quién quiere entrar sin estar en la lista. El dueño siempre está. */
export function rollOf<P extends Pick<TorneoPlayer, "id" | "host">>(t: { config: Pick<TorneoConfig, "roll">; players: P[] }) {
  const people = t.config.roll?.people ?? [];
  const said = new Set(people.map((p) => p.id));
  const here = (p: P) => Boolean(p.host) || said.has(p.id);
  return { here: t.players.filter(here), missing: t.players.filter((p) => !here(p)), asking: people.filter((p) => !t.players.some((x) => x.id === p.id)) };
}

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
    const good = drawable(sizes, config.pool, config.team);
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
    // Entre dos siempre impar: a 2 partidas quedarían 1 y 1.
    const long = m.id === end ? config.finalSeries : config.series;
    const count = m.slots.length === 2 && long % 2 === 0 ? long + 1 : long;
    const kept = before.get(m.id) ?? [];
    const games: (GameKey | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      if (config.pick === "uno") games.push(config.game && fits(config.game, m.slots.length, config.team) ? config.game : null);
      else if (config.pick === "elige") games.push([kept[i], ofRound(m.round, i), games[0]].find((g) => g && fits(g, m.slots.length, config.team)) ?? null);
      else {
        // Toda la ronda juega lo mismo: tiene que servir para todos sus grupos. El tercer lugar juega lo que la final.
        const key = `${m.round}-${i}`;
        const peers = matches.filter((x) => x.round === m.round && x.slots.length > 1).map((x) => x.slots.length);
        const ok = (g: GameKey | null | undefined): g is GameKey => Boolean(g && !games.includes(g) && drawable(config.sameRound ? peers : [m.slots.length], config.pool, config.team).includes(g));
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
    if (slots.length === 1) m = { ...m, rank: slots[0].id === null ? null : [slots[0].id], by: "pase" };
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
/** La ronda que se está jugando: la primera a la que le falta decidir algo. 0 = ya no falta nada. */
export const roundNow = (matches: TorneoMatch[]) => inOrder(matches).find((m) => m.rank === null)?.round ?? 0;
/**
 * Las que faltan de esta ronda, en el orden en que tocan (dueño 2027-01-02: «brincar a los siguientes y así consecutivamente en círculo»). Primero la que va a la mitad, luego
 * las que no se han intentado y, al final, las que se saltaron: la que lleva más tiempo esperando primero. Nunca salen las de la ronda que sigue.
 */
export function turnsOf(matches: TorneoMatch[]): TorneoMatch[] {
  const round = roundNow(matches);
  return inOrder(matches)
    .filter((m) => m.round === round && isReady(m))
    .sort((a, b) => (a.skipped ?? 0) - (b.skipped ?? 0) || Number(!a.plays.length) - Number(!b.plays.length));
}
/** La que sigue: la primera con su juego elegido que el dueño no haya quitado. */
export const nextMatch = (matches: TorneoMatch[]) => turnsOf(matches).find((m) => !m.held && gameNow(m)) ?? null;
/** A dónde van los que salen de aquí; si pasan directo una ronda, a la que sí juegan. */
export const nextOf = (matches: TorneoMatch[], id: string): TorneoMatch[] => matches.filter((m) => m.slots.some((s) => s.from?.match === id)).flatMap((m) => (m.slots.length === 1 ? nextOf(matches, m.id) : [m]));
/** ¿Alguien que sale de aquí ya jugó la que sigue? Entonces ya no se puede repetir. */
export const canRedo = (matches: TorneoMatch[], id: string) => nextOf(matches, id).every((m) => !m.plays.length && m.table === null && !m.calling && m.by !== "mano");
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

/** Quienes siguen en el torneo: no han perdido la partida que los saca. Quien todavía no juega también sigue. */
export function aliveOf<P extends Member>(players: P[], matches: TorneoMatch[]): P[] {
  const out = new Set(realMatches(matches).flatMap((m) => m.rank?.slice(m.pass) ?? []));
  return players.filter((p) => !out.has(unitOf(p)));
}

/** Todos los que han estado en el torneo, también quienes salieron antes de que cambiara la llave. */
export function everyoneOf(t: { config: Pick<TorneoConfig, "before">; players: TorneoPlayer[] }): TorneoPlayer[] {
  const all = new Map<number, TorneoPlayer>();
  for (const p of [...t.config.before.flatMap((s) => s.players), ...t.players]) all.set(p.id, p);
  return Array.from(all.values());
}
/** ¿Ya jugó algo en este torneo, aunque la llave haya cambiado? */
export const playedEver = (t: { config: Pick<TorneoConfig, "before">; players: TorneoPlayer[]; matches: TorneoMatch[] }, id: number) =>
  [...t.config.before, t].some((s) => s.players.some((p) => p.id === id && hasPlayed(s.matches, unitOf(p))));
/** Cambia en cuanto se decide o se juega algo: para saber si la llave que se está viendo sigue siendo la misma. */
export const markOf = (matches: TorneoMatch[]) => matches.map((m) => `${m.id}:${m.plays.length}:${m.rank?.join(".") ?? ""}:${m.slots.map((s) => s.id ?? "").join(".")}`).join("|");

/** Lo que se cambia a medio torneo. */
export type Change = { config: Partial<TorneoConfig>; /** Quiénes juegan, en el orden en que entran a la llave: con el mismo orden sale la misma. */ order: number[]; games: Record<string, (GameKey | null)[]> };
/**
 * La llave que sale de un cambio a medio torneo. Studio la enseña antes y el servidor arma la misma: el orden de la gente y los juegos ya vienen dichos. `known` = los datos de cada
 * quien. null = no alcanza la gente.
 */
export function reshaped(t: { config: TorneoConfig; players: TorneoPlayer[]; matches: TorneoMatch[] }, change: Change, known: Map<number, TorneoPlayer>) {
  const players = change.order.flatMap((id) => {
    const p = known.get(id);
    if (!p) return [];
    const { team: _team, place: _place, ...rest } = p;
    return [rest as TorneoPlayer];
  });
  if (players.length < MIN_PLAYERS) return null;
  const { team, size, fair, pass, series, finalSeries, third, pick, game, pool, sameRound } = change.config;
  const config = readConfig({ team, size, fair, pass, series, finalSeries, third, pick, game, pool, sameRound }, t.config);
  const made = remake({ config: { ...config, seeding: "mano" as const }, players, matches: [] as TorneoMatch[] }, () => 0);
  const matches = made.matches.map((m) => ({ ...m, games: m.games.map((g, i) => { const said = change.games[m.id]?.[i]; return isGameKey(said) && fits(said, m.slots.length, config.team) ? said : g; }) }));
  // Sin nada jugado no hay qué guardar.
  const played = t.matches.some((m) => m.plays.length || m.by === "mano");
  const stage: Stage = { size: t.config.size, team: t.config.team, players: t.players, matches: t.matches.map((m) => ({ ...m, table: null, calling: undefined })) };
  return { config: { ...made.config, seeding: t.config.seeding, before: played ? [...t.config.before, stage] : t.config.before }, players: made.players, matches };
}

// ─── Cómo se dice ─────────────────────────────────────────────────────────

const named = (es: string, en: string): Text => ({ es, en });
const FINAL = named("Final", "Final");
const SEMIFINAL = named("Semifinal", "Semifinal");
/** En 1 contra 1, por cuánta gente llega. */
const DUEL_ROUNDS: Record<number, Text> = { 8: named("Cuartos", "Quarterfinals"), 16: named("Octavos", "Round of 16"), 32: named("Dieciseisavos", "Round of 32"), 64: named("Ronda de 64", "Round of 64") };
/** «Final», «Semifinal», «Cuartos»… si llegan 8, 16 o 32 a jugar 1 contra 1; si no, «Ronda 1», «Ronda 2»… */
export function roundName(matches: TorneoMatch[], round: number): Text {
  const left = lastRound(matches) - round;
  if (left < 2) return left === 1 ? SEMIFINAL : FINAL;
  const mine = matches.filter((m) => m.round === round);
  const duel = mine.every((m) => m.slots.length === 2);
  return (duel ? DUEL_ROUNDS[mine.length * 2] : undefined) ?? named(`Ronda ${round}`, `Round ${round}`);
}
export function matchName(matches: TorneoMatch[], m: TorneoMatch): Text {
  if (m.id === THIRD) return { es: "Tercer lugar", en: "Third place" };
  const name = roundName(matches, m.round);
  // Se cuentan solo las que se juegan, no los pases directos.
  const peers = matches.filter((x) => x.round === m.round && x.id !== THIRD && x.slots.length > 1);
  if (peers.length < 2) return name;
  const n = peers.findIndex((x) => x.id === m.id) + 1;
  // «Cuartos 2»; los grupos y las rondas con número van con letra: «Ronda 1 A».
  const plain = !/\d$/.test(name.es) && m.slots.length === 2;
  const mark = plain ? `${n}` : peers.length > 26 ? `· ${n}` : String.fromCharCode(64 + n);
  return { es: `${name.es} ${mark}`, en: plain ? `${name.en.replace(/s$/, "")} #${n}` : `${name.en} ${mark}` };
}
const ORDINAL = ["", "1st", "2nd", "3rd"];
/** De dónde va a salir quien falta: «Gana Cuartos 2», «2.º de Ronda 1 C». */
export function slotText(matches: TorneoMatch[], slot: Slot): Text {
  const m = matches.find((x) => x.id === slot.from?.match);
  if (!m) return { es: "Por definir", en: "To be decided" };
  // Pasó directo: viene de una antes.
  if (m.slots.length === 1) return slotText(matches, m.slots[0]);
  const name = matchName(matches, m);
  if (m.slots.length <= 2) return slot.from!.place === 1 ? { es: `Gana ${name.es}`, en: `Winner of ${name.en}` } : { es: `Pierde ${name.es}`, en: `Loser of ${name.en}` };
  return { es: `${slot.from!.place}.º de ${name.es}`, en: `${ORDINAL[slot.from!.place] ?? `${slot.from!.place}th`} in ${name.en}` };
}
/** «4 contra 4». */
export const teamText = (team: number): Text => ({ es: `${team} contra ${team}`, en: `${team} vs ${team}` });
/** «1 contra 1», «4 contra 4» o «Todos contra todos, de hasta 4». */
export const formatText = (size: number, team = 0): Text => (team ? teamText(team) : size === 2 ? { es: "1 contra 1", en: "1 vs 1" } : { es: `Todos contra todos, de hasta ${size}`, en: `Free-for-all, up to ${size} players` });

/** «8 equipos: 6 de 4 y 2 de 3». */
export function teamsText(people: number, team: number): string {
  const sizes = share(people, teamCount(people, team));
  const kinds = Array.from(new Set(sizes)).map((size) => ({ size, count: sizes.filter((n) => n === size).length }));
  return `${sizes.length} equipos${kinds.length === 1 ? ` de ${sizes[0]}` : `: ${kinds.map((k) => `${k.count} de ${k.size}`).join(" y ")}`}`;
}
/** Lo mismo que `fairText`, en equipos. */
export function fairTeams(people: number, team: number): string {
  const count = teamCount(people, team);
  const short = people % count ? "Los equipos se llevan una persona como mucho. En «La cuerda» cuenta el promedio del equipo; en los demás, la computadora completa." : "Todos los equipos son iguales.";
  return groupRounds(count, { size: 2, pass: null }).some((r) => r.sizes.length > 1 && r.sizes.at(-1) === 1) ? `${short} Cuando quedan impares, un equipo pasa directo, nunca el mismo dos veces.` : `${short} Todos juegan desde la primera ronda.`;
}

/** Qué tan pareja quedó, en una línea. */
export function fairText(rounds: Round[]): string {
  const bye = rounds.findIndex((r) => r.sizes.length > 1 && r.sizes.at(-1) === 1);
  if (bye >= 0) return `${bye ? "Todos juegan desde la primera ronda. Después quedan" : "Son"} impares y es 1 contra 1: ${rounds.filter((r) => r.sizes.length > 1 && r.sizes.at(-1) === 1).length === 1 ? "una vez" : "en algunas rondas"} alguien pasa directo, nunca la misma persona.`;
  const even = (r: Round) => r.sizes[0] === r.sizes.at(-1);
  if (rounds.every(even)) return rounds.length > 1 ? "Todos juegan desde la primera ronda y en cada ronda los grupos son iguales." : "Todos juegan juntos.";
  return even(rounds[0]) ? "Todos empiezan igual. Más adelante, unos grupos llevan una persona más." : "Todos juegan desde la primera ronda. Por cuántos son, unos grupos llevan una persona más.";
}
