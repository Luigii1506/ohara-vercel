/**
 * Juegos de Ohara chan — lo que comparten el servidor, la web pública y Studio (puro).
 *
 * Una partida (`ChestPlay`) sin jugar es una FICHA: sirve para el juego que el dueño tenga abierto, solo durante el live. Hay
 * juegos de una persona («Los dos cofres», «El expreso del tesoro») y de mesa, para varios a la vez (`table`: «Ohara chan
 * dice»; lib/chests/tables.ts). La compra que da la ficha, OBS y los premios son iguales para todos.
 *
 * «Los dos cofres»: cada ronda hay dos y uno trae la llave; el primero vacío termina la partida. Un juego de una persona lo gana
 * quien haga más EN ESE LIVE; el empate se resuelve con una partida de desempate, que no cambia el marcador.
 */

export type GameKey = "dice" | "tren" | "cofres";
export const isGameKey = (value: unknown): value is GameKey => value === "dice" || value === "tren" || value === "cofres";
export const gameOf = (value: unknown): GameKey => (isGameKey(value) ? value : "cofres");
type Text = { es: string; en: string };
export const GAMES: Record<GameKey, { name: Text; hint: Text; goal: Text; cover: string; score: (n: number) => Text; table?: { min: number; max: number } }> = {
  dice: {
    name: { es: "Ohara chan dice", en: "Ohara chan Says" },
    hint: { es: "Ohara chan baila y los cuatro repiten sus pasos. Se queda el último que no se equivoque.", en: "Ohara chan dances and all four copy her moves. The last one standing wins." },
    goal: { es: "Se juega entre 4 personas del live. Gana la última que quede en pie.", en: "Four people from the live play together. The last one standing wins." },
    cover: "/juegos/dice/portada.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "paso" : "pasos"}`, en: `${n} ${n === 1 ? "move" : "moves"}` }),
    table: { min: 2, max: 4 },
  },
  tren: {
    name: { es: "El expreso del tesoro", en: "Treasure Express" },
    hint: { es: "Maneja el tren y junta monedas: cada 10 son 1 berry. La vía dorada lleva a una carta de verdad.", en: "Drive the train and grab coins: every 10 make 1 berry. The golden track leads to a real card." },
    goal: { es: "Gana quien junte más berries en ese live. Cada nivel va más rápido, sin final. Y si terminas la ruta dorada sin chocar, la carta es tuya.", en: "Whoever grabs the most berries in that live wins. Every level gets faster, with no end. And if you finish the golden track without crashing, the card is yours." },
    cover: "/juegos/tren/portada.webp",
    score: (n) => ({ es: `${n.toLocaleString("es-MX")} ${n === 1 ? "berry" : "berries"}`, en: `${n.toLocaleString("en-US")} ${n === 1 ? "berry" : "berries"}` }),
  },
  cofres: {
    name: { es: "Los dos cofres", en: "Two Chests" },
    hint: { es: "Uno trae la llave. ¿Cuántos abres seguidos?", en: "One has the key. How many can you open in a row?" },
    goal: { es: "Gana quien abra más cofres en ese live.", en: "Whoever opens the most chests in that live wins." },
    cover: "/juegos/cofres/portada.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "cofre" : "cofres"}`, en: `${n} ${n === 1 ? "chest" : "chests"}` }),
  },
};
export const GAME_KEYS = Object.keys(GAMES) as GameKey[];
export const isTableGame = (game: GameKey) => Boolean(GAMES[game].table);

/** Berries por jugar (dueño 2026-12-25: «en cada juego yo puedo configurar»): de mesa = uno por lugar; los demás = por partida. */
export type GameBerries = Record<GameKey, number[]>;
export const MAX_BERRIES = 1000;
const DEFAULT_BERRIES: GameBerries = { dice: [30, 15, 10, 5], tren: [0], cofres: [0] };
export function readBerries(raw: unknown): GameBerries {
  const saved = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const read = (game: GameKey) =>
    DEFAULT_BERRIES[game].map((base, i) => {
      const n = Array.isArray(saved[game]) ? (saved[game] as unknown[])[i] : undefined;
      return typeof n === "number" && Number.isFinite(n) ? Math.min(MAX_BERRIES, Math.max(0, Math.trunc(n))) : base;
    });
  return { dice: read("dice"), tren: read("tren"), cofres: read("cofres") };
}
/** Cómo se juega «Ohara chan dice» (dueño 2026-12-25). El juego lo entiende en public/juegos/dice/dice-reglas.js. */
export type DiceOptions = {
  mode: "facil" | "dificil";
  /** Corazones de cada quien, también en los desempates. */
  lives: 1 | 2 | 3;
  /** Empieza sola cuando ya entraron todos; apagado = la empieza el dueño. */
  auto: boolean;
};
export const DICE_MODES: { value: DiceOptions["mode"]; label: string; hint: string }[] = [
  { value: "facil", label: "Fácil", hint: "Un solo patrón que crece un paso cada ronda. Sin límite: sigue hasta que quede uno." },
  { value: "dificil", label: "Difícil", hint: "Cada ronda es un patrón nuevo, cada vez más largo y más rápido. Sin límite." },
];
export type GameOptions = { dice: DiceOptions };
export function readOptions(raw: unknown): GameOptions {
  const dice = ((raw && typeof raw === "object" ? (raw as Record<string, unknown>).dice : null) ?? {}) as Record<string, unknown>;
  return { dice: { mode: dice.mode === "facil" ? "facil" : "dificil", lives: dice.lives === 1 || dice.lives === 2 ? dice.lives : 3, auto: dice.auto === true } };
}
/** Un color por lugar de la mesa (los mismos de public/juegos/motor/avatar.js). */
export const SEAT_COLORS = ["#e23b32", "#2f7fe0", "#1fa35c", "#8a4fd8"] as const;
/** Cómo se llama un lugar de la mesa de prueba mientras no se elija a nadie. */
export const testName = (color: number) => `Jugador ${color + 1}`;

/** La ruta de la carta en el tren: qué tan difícil (lo que cambia está en RUTA de tren-reglas.js). */
export type PrizeLevel = 1 | 2 | 3;
export const PRIZE_LEVELS: { value: PrizeLevel; label: string; hint: string }[] = [
  { value: 1, label: "Fácil", hint: "7 tramos sin chocar. La gana casi cualquiera que ya le agarró la onda." },
  { value: 2, label: "Normal", hint: "9 tramos, más rápido y con menos vista. Hay que ser bueno." },
  { value: 3, label: "Difícil", hint: "12 tramos, mucho más rápido. Solo los más rápidos." },
];
export const isPrizeLevel = (value: unknown): value is PrizeLevel => value === 1 || value === 2 || value === 3;
export const MAX_CHANCES = 3;
/** La carta que se ganó o por la que se jugó. */
export type PrizeCard = { name: string; code: string; image: string | null };

export type ChestModel = "nueva" | "primera";
export const CHEST_MODELS: { value: ChestModel; label: string }[] = [
  { value: "nueva", label: "Ohara chan nueva" },
  { value: "primera", label: "Ohara chan original" },
];
export const isChestModel = (value: unknown): value is ChestModel => value === "nueva" || value === "primera";

export type ChestSource = "purchase" | "extra" | "tiebreak";
export type ChestStatus = "READY" | "PLAYING" | "DONE";
export const isGiftSource = (value: unknown): value is "extra" | "tiebreak" => value === "extra" || value === "tiebreak";

/** Una ronda: qué cofre tocó (0 izq., 1 der.), dónde estaba la llave y cuántos segundos lo pensó. */
export type ChestPick = { i: 0 | 1; side: 0 | 1; wait: number };

export function readLog(value: unknown): ChestPick[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const r = (row ?? {}) as Record<string, unknown>;
    return { i: r.i === 1 ? 1 : 0, side: r.side === 1 ? 1 : 0, wait: Number(r.wait) || 0 };
  });
}

// Sin 0/O, 1/I/L: se dictan y se escriben sin confundirse.
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 8;
export const normalizeCode = (raw: unknown) => {
  const code = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === CODE_LENGTH ? code : null;
};
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Entrar desde el chat de Palmstreet (lib/chests/door.ts). */
export const DOOR_COMMAND = "!jugar";
export const DOOR_CODE_RE = /^\s*!\s*jugar\s*#?\s*(\d{4})(?!\d)/i;

/** La página de cada juego (public/juegos/): jugar con un código, ver una partida (Studio) o probar sin guardar. */
const page = (game: GameKey) => `/juegos/${game}/index.html`;
/** Una mesa: `token` dice quién juega o que solo mira (lib/chests/room.ts). */
export const tableHref = (game: GameKey, token: string) => `${page(game)}#m=${token}`;
export const playHref = (play: { game: GameKey; code: string }) => `${page(play.game)}#c=${play.code}`;
export const watchHref = (play: { game: GameKey; id: number }) => `${page(play.game)}#ver=${play.id}`;
export const diceDemoHref = (options: DiceOptions, watch = false) => `${page("dice")}#prueba=1&modo=${options.mode}&vidas=${options.lives}${watch ? "&ver=1&bucle=1" : ""}`;
export const demoHref = (game: GameKey, model: ChestModel, level: PrizeLevel) => `${page(game)}#prueba=1${game === "tren" ? `&n=${level}` : game === "cofres" ? `&m=${model}` : ""}`;

/** Partidas por unidad: el paquete da una por sobre («(3 Sobres) …» = 3); lo demás, 1. «OP18 Sobre» no son 18. */
export function playsPerUnit(productName: string) {
  const packs = Number(/(?:^|\()\s*(\d{1,2})\s*sobres?\b/i.exec(productName)?.[1] ?? 1);
  return Math.min(10, Math.max(1, packs));
}

/** Sigue con la página abierta (los cofres laten cada 15 s; el tren, cada segundo). */
export const PLAYING_NOW_MS = 40_000;
export const isPlayingNow = (play: { status: string; seenAt: string | Date | null }, now = Date.now()) =>
  play.status === "PLAYING" && Boolean(play.seenAt) && now - new Date(play.seenAt!).getTime() < PLAYING_NOW_MS;

export type RankablePlay = { customerId: number; source: string; status: string; keys: number; createdAt: string | Date };
export type ChestRow<P> = {
  customerId: number;
  /** Lugar (los empatados comparten); null = todavía no juega. */
  place: number | null;
  /** Su mejor partida (sin desempates); null = no ha jugado ninguna. */
  best: number | null;
  /** Desempates en orden: cofres, o null si falta jugarlo. */
  tiebreaks: (number | null)[];
  /** Partidas sin terminar. */
  pending: number;
  plays: P[];
};

const at = (list: (number | null)[], i: number) => list[i] ?? -1;
function compare(a: { best: number | null; tiebreaks: (number | null)[] }, b: { best: number | null; tiebreaks: (number | null)[] }) {
  const diff = (b.best ?? -1) - (a.best ?? -1);
  if (diff) return diff;
  for (let i = 0; i < Math.max(a.tiebreaks.length, b.tiebreaks.length); i += 1) {
    const d = at(b.tiebreaks, i) - at(a.tiebreaks, i);
    if (d) return d;
  }
  return 0;
}

/** Tabla de un live (partidas de UN juego): una fila por persona con su mejor partida. */
export function rankPlays<P extends RankablePlay>(plays: P[]) {
  const byCustomer = new Map<number, P[]>();
  for (const play of [...plays].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))) {
    const list = byCustomer.get(play.customerId);
    if (list) list.push(play);
    else byCustomer.set(play.customerId, [play]);
  }
  const rows: ChestRow<P>[] = Array.from(byCustomer, ([customerId, list]) => {
    const played = list.filter((p) => p.source !== "tiebreak" && p.status !== "READY");
    return {
      customerId,
      place: null,
      best: played.length ? Math.max(...played.map((p) => p.keys)) : null,
      tiebreaks: list.filter((p) => p.source === "tiebreak").map((p) => (p.status === "READY" ? null : p.keys)),
      pending: list.filter((p) => p.status !== "DONE").length,
      plays: list,
    };
  }).sort(compare);
  rows.forEach((row, i) => {
    if (!row.best) return; // sin cofres no hay lugar
    row.place = i && compare(rows[i - 1], row) === 0 ? rows[i - 1].place : i + 1;
  });

  const top = rows.filter((row) => row.place === 1 && (row.best ?? 0) > 0);
  const pending = rows.reduce((sum, row) => sum + row.pending, 0);
  return {
    rows,
    pending,
    /** Empatados en 1.er lugar (vacío = no hay empate). Con un desempate sin jugar todavía no se vuelve a ofrecer. */
    tied: top.length > 1 ? top : [],
    /** Solo cuando ya nadie tiene partidas por jugar. */
    winner: top.length === 1 && !pending ? top[0] : null,
  };
}

// ─── En OBS ───────────────────────────────────────────────────────────────

export const CHESTS_SCENE_ID = "chests";
/** El lienzo del overlay y la zona que Palmstreet nunca tapa (components/live-overlay/overlayTheme.ts). */
export const OVERLAY_SIZE = { width: 710, height: 1265 } as const;
/** Dónde y de qué tamaño se ven los juegos en el stream, en píxeles del overlay (dueño 2026-12-25: elegir tamaño y arrastrar). */
export type GameBox = { x: number; y: number; width: number; height: number };
export const GAME_BOX_MIN = { width: 260, height: 200 } as const;
export const DEFAULT_GAME_BOX: GameBox = { x: 82, y: 240, width: 526, height: 402 };
export const GAME_BOXES: { label: string; box: GameBox }[] = [
  { label: "Zona segura", box: DEFAULT_GAME_BOX },
  { label: "Más grande", box: { x: 20, y: 200, width: 664, height: 560 } },
  { label: "Vertical", box: { x: 105, y: 190, width: 500, height: 800 } },
  { label: "Abajo", box: { x: 82, y: 700, width: 526, height: 402 } },
  { label: "Completa", box: { x: 0, y: 0, width: 710, height: 1265 } },
];
export function fitGameBox(raw: unknown): GameBox {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const read = (key: keyof GameBox) => (typeof r[key] === "number" && Number.isFinite(r[key]) ? Math.round(r[key] as number) : DEFAULT_GAME_BOX[key]);
  const width = Math.min(OVERLAY_SIZE.width, Math.max(GAME_BOX_MIN.width, read("width")));
  const height = Math.min(OVERLAY_SIZE.height, Math.max(GAME_BOX_MIN.height, read("height")));
  return { width, height, x: Math.min(OVERLAY_SIZE.width - width, Math.max(0, read("x"))), y: Math.min(OVERLAY_SIZE.height - height, Math.max(0, read("y"))) };
}
/** Lo que guarda la escena "chests" del overlay (`visible` = hay una partida en pantalla). */
export type ChestsOnAir = {
  /** Cada partida que empieza sale sola, una tras otra. */
  auto: boolean;
  sound: boolean;
  box: GameBox;
  playId: number | null;
  /** Una mesa: su id y la llave para mirarla. */
  tableId: number | null;
  watch: string | null;
  game: GameKey;
  name: string;
  /** Salió sola: si la persona se va a media partida, deja su lugar a la que sigue. */
  queued: boolean;
  /** Hasta qué inicio de partida ya salieron: la siguiente es la primera que empezó después. */
  cursor: string | null;
};
export function readOnAir(raw: unknown): ChestsOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : null);
  return {
    auto: r.auto === true,
    sound: r.sound !== false,
    box: fitGameBox(r.box),
    playId: id(r.playId),
    tableId: id(r.tableId),
    watch: typeof r.watch === "string" ? r.watch : null,
    game: gameOf(r.game),
    name: typeof r.name === "string" ? r.name : "",
    queued: r.queued === true,
    cursor: typeof r.cursor === "string" ? r.cursor : null,
  };
}
/** El aviso «¡Les toca!» (lib/chests/notice.ts): a quién se llama o, sin nadie, la invitación a jugar. */
export const GAME_NOTICE_SCENE_ID = "gamecall";
export type GameNoticeOnAir = {
  /** Sale solo al darles acceso. */
  auto: boolean;
  game: GameKey;
  people: { name: string; avatar: string | null }[];
};
export function readNotice(raw: unknown): GameNoticeOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const people = Array.isArray(r.people) ? (r.people as Record<string, unknown>[]) : [];
  return {
    auto: r.auto !== false,
    game: gameOf(r.game),
    people: people.slice(0, 8).flatMap((p) => (typeof p?.name === "string" ? [{ name: p.name, avatar: typeof p.avatar === "string" ? p.avatar : null }] : [])),
  };
}
/** El juego dentro del overlay: sin botones, avisa cuando está listo y cuando terminó. */
export const obsHref = (token: string, onAir: Pick<ChestsOnAir, "playId" | "tableId" | "watch" | "game" | "sound" | "queued">) =>
  `${onAir.tableId ? tableHref(onAir.game, onAir.watch ?? "") : `${page(onAir.game)}#ver=${onAir.playId}`}&obs=${encodeURIComponent(token)}${onAir.sound ? "&s=1" : ""}${onAir.queued ? "&q=1" : ""}`;
