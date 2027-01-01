import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { GAME_LEVELS, isBossGame, isGameKey, isTableGame, productKey, readOwn, sizesOf, type GameKey, type GameLevel, type MesaOwn } from "@/lib/chests/rules";

/**
 * Lo que el dueño deja listo antes de que entre la gente (dueño 2026-12-27; `ChestGameSettings.sala`): si la sala está abierta y la lista de
 * mesas, cada una con su juego, para cuántas personas y su dificultad. Se guarda para el próximo live. La mesa que se está llenando sale de
 * aquí (se vuelve una `GameTable`) y se forma al final: la lista se repite.
 */
export type PlanMesa = {
  id: string;
  game: GameKey;
  /** 1 en los juegos de una persona, 2–4 en los demás. */
  size: number;
  /** null = la dificultad de siempre. */
  level: GameLevel | null;
  /** Lo demás que tiene distinto a las reglas de siempre. */
  own: MesaOwn;
  /** Premios (`GamePrize`) apartados para su primer lugar. */
  prizes: number[];
} & Hand;
/** A quién puso y a quién quitó a mano de una mesa (clientes). */
export type Hand = { fixed: number[]; out: number[] };
export type Sala = {
  open: boolean;
  mesas: PlanMesa[];
  /**
   * Los ojos de la fila (dueño 2026-12-29), por cliente: `rest` = los cerró él (sus fichas en espera: ni salen en el stream ni la fila lo sienta) · `awake` = abrió las de otros
   * lives, que están en espera solas (dueño 2027-01-01). Valen para el live `night`; se leen con `eyesOf` (lib/chests/night.ts).
   */
  rest: number[];
  awake: number[];
  night: string | null;
  /** El dueño juega en todas las mesas (dueño 2026-12-31): con qué cliente. Vale hasta que lo apague. null = solo donde él se meta. */
  yo: number | null;
  /** Productos que él prendió o apagó (`givesFicha`). */
  products: Record<string, boolean>;
};

const MAX_MESAS = 20;
const ids = (raw: unknown, max = 50) => (Array.isArray(raw) ? Array.from(new Set(raw.filter((n): n is number => Number.isInteger(n) && n > 0))).slice(0, max) : []);

export const fitSize = (game: GameKey, raw: unknown) => (sizesOf(game).includes(raw as number) ? (raw as number) : sizesOf(game).at(-1)!);
export const fitLevel = (game: GameKey, raw: unknown) => (GAME_LEVELS[game].some((l) => l.value === raw) ? (raw as GameLevel) : null);

const readMesa = (raw: unknown): PlanMesa[] => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!isGameKey(r.game) || typeof r.id !== "string") return [];
  return [{ id: r.id, game: r.game, size: fitSize(r.game, r.size), level: fitLevel(r.game, r.level), own: readOwn(r.game, r.own), prizes: ids(r.prizes), fixed: ids(r.fixed), out: ids(r.out) }];
};
function parse(raw: unknown): Sala {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const products = Object.entries((r.products && typeof r.products === "object" ? r.products : {}) as Record<string, unknown>).filter((e): e is [string, boolean] => typeof e[1] === "boolean");
  return { open: r.open === true, mesas: (Array.isArray(r.mesas) ? r.mesas : []).flatMap(readMesa).slice(0, MAX_MESAS), rest: ids(r.rest, 1000), awake: ids(r.awake, 1000), night: typeof r.night === "string" ? r.night : null, yo: ids([r.yo])[0] ?? null, products: Object.fromEntries(products) };
}

export const readSala = async () => parse((await prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { sala: true } }))?.sala);

/** Un cambio a la vez: dos toques seguidos no se pisan. */
export async function changeSala(change: (sala: Sala, tx: Prisma.TransactionClient) => Sala | Promise<Sala>) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('game-sala'))`;
    const row = await tx.chestGameSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {}, select: { sala: true } });
    const next = await change(parse(row.sala), tx);
    await tx.chestGameSettings.update({ where: { id: 1 }, data: { sala: next as unknown as Prisma.InputJsonValue } });
    return next;
  });
}

export const editMesa = (id: unknown, change: (mesa: PlanMesa) => PlanMesa) =>
  changeSala((sala) => {
    if (!sala.mesas.some((m) => m.id === id)) throw new ChestError("Esa mesa ya no está en la lista.");
    // Con otro juego, el dueño que juega en todas también juega ese.
    const edit = (m: PlanMesa) => {
      const next = change(m);
      return next.game === m.game ? next : withMe(next, sala.yo);
    };
    return { ...sala, mesas: sala.mesas.map((m) => (m.id === id ? edit(m) : m)) };
  });

/**
 * «Yo juego en todas»: el dueño toma un lugar de esa mesa. No en los juegos de una persona (nadie más podría jugarlos) ni donde ya llenó todo a mano y el juego no
 * acepta a uno más.
 */
export const withMe = <T extends Pick<PlanMesa, "game" | "size" | "own" | "fixed">>(m: T, yo: number | null): T => {
  if (!yo || m.own.yo || !isTableGame(m.game)) return m;
  const full = m.fixed.filter((id) => id !== yo).length >= m.size;
  if (full && !sizesOf(m.game).includes(m.size + 1)) return m;
  return { ...m, size: full ? m.size + 1 : m.size, own: readOwn(m.game, { ...m.own, yo }) };
};
export const withoutMe = <T extends Pick<PlanMesa, "game" | "own">>(m: T): T => (m.own.yo ? { ...m, own: readOwn(m.game, { ...m.own, yo: undefined }) } : m);

export const newMesa = (raw: { game?: unknown; size?: unknown; level?: unknown }): PlanMesa => {
  if (!isGameKey(raw.game)) throw new ChestError("Elige el juego.");
  return { id: randomUUID().slice(0, 8), game: raw.game, size: fitSize(raw.game, raw.size), level: fitLevel(raw.game, raw.level), own: {}, prizes: [], fixed: [], out: [] };
};
export const addMesa = (raw: { game?: unknown; size?: unknown; level?: unknown }) =>
  changeSala((sala) => {
    if (sala.mesas.length >= MAX_MESAS) throw new ChestError(`Máximo ${MAX_MESAS} mesas en la lista.`);
    return { ...sala, mesas: [...sala.mesas, withMe(newMesa(raw), sala.yo)] };
  });
/** Cambiar cualquier cosa de una mesa. Con otro juego empieza con las reglas de siempre de ese juego; su gente (también el dueño, si juega) y su premio se quedan. */
export type MesaChange = { game?: unknown; size?: unknown; level?: unknown; own?: unknown };
export const changed = <T extends Pick<PlanMesa, "game" | "size" | "level" | "own">>(m: T, raw: MesaChange): T => {
  const game = isGameKey(raw.game) ? raw.game : m.game;
  const same = game === m.game;
  return {
    ...m,
    game,
    size: fitSize(game, raw.size ?? (same ? m.size : undefined)),
    level: raw.level === undefined ? (same ? m.level : null) : fitLevel(game, raw.level),
    own: raw.own === undefined ? (same ? m.own : readOwn(game, { manual: m.own.manual, yo: m.own.yo })) : readOwn(game, raw.own),
  };
};
/**
 * Lo que se queda para cuando la mesa se repita. Que juegue el dueño vale para una vuelta (la de `before`), menos en los de uno contra todos. Si juega en todas
 * (`always`), salirse de una tampoco lo saca de la vuelta que sigue.
 */
export const nextLap = (game: GameKey, own: MesaOwn, before: MesaOwn = {}, always = false): MesaOwn => (isBossGame(game) && (own.yo || !always) ? own : readOwn(game, { ...own, yo: before.yo, corro: before.corro }));
export const setMesa = (id: unknown, raw: MesaChange) => editMesa(id, (m) => changed(m, raw));
export const dropMesa = (id: unknown) =>
  changeSala(async (sala, tx) => {
    await freePrizes(tx, sala.mesas.find((m) => m.id === id)?.prizes ?? []);
    return { ...sala, mesas: sala.mesas.filter((m) => m.id !== id) };
  });
/** «Deshacer» de quitarla: regresa a su lugar como estaba. */
export const mesaBack = (raw: unknown, at: unknown) =>
  changeSala(async (sala, tx) => {
    const [mesa] = readMesa(raw);
    if (!mesa || sala.mesas.some((m) => m.id === mesa.id)) return sala;
    if (sala.mesas.length >= MAX_MESAS) throw new ChestError(`Máximo ${MAX_MESAS} mesas en la lista.`);
    const next = { ...mesa, prizes: await holdPrizes(tx, mesa.prizes) };
    const place = Math.min(sala.mesas.length, Math.max(0, Math.floor(Number(at)) || 0));
    return { ...sala, mesas: [...sala.mesas.slice(0, place), next, ...sala.mesas.slice(place)] };
  });

/** Los premios de una mesa que todavía no se llena quedan apartados: nadie más los puede ganar ni elegir. Regresa los que sí se pudieron. */
export async function holdPrizes(tx: Prisma.TransactionClient, prizes: number[]) {
  const held: number[] = [];
  for (const id of prizes) if ((await tx.gamePrize.updateMany({ where: { id, status: "AVAILABLE" }, data: { status: "HELD" } })).count) held.push(id);
  return held;
}
export const freePrizes = (tx: Prisma.TransactionClient, prizes: number[]) => tx.gamePrize.updateMany({ where: { id: { in: prizes }, status: "HELD", tableId: null, playId: null }, data: { status: "AVAILABLE" } });
export const mesaPrize = (id: unknown, rawPrize: unknown, add: boolean) =>
  changeSala(async (sala, tx) => {
    const mesa = sala.mesas.find((m) => m.id === id);
    if (!mesa) throw new ChestError("Esa mesa ya no está en la lista.");
    const prize = Math.floor(Number(rawPrize)) || 0;
    if (add && !(await holdPrizes(tx, [prize])).length) throw new ChestError("Ese premio ya no está libre.");
    if (!add) await freePrizes(tx, mesa.prizes.filter((x) => x === prize));
    return { ...sala, mesas: sala.mesas.map((m) => (m === mesa ? { ...m, prizes: add ? [...m.prizes, prize] : m.prizes.filter((x) => x !== prize) } : m)) };
  });
export const orderMesas = (order: unknown) =>
  changeSala((sala) => {
    const at = (m: PlanMesa) => (Array.isArray(order) ? order.indexOf(m.id) : -1);
    return { ...sala, mesas: [...sala.mesas].sort((a, b) => (at(a) < 0 ? 99 : at(a)) - (at(b) < 0 ? 99 : at(b))) };
  });

// Lo que se hace a mano con la gente de una mesa.
export const pin = <T extends Hand>(h: T, id: number): T => ({ ...h, fixed: [...h.fixed.filter((x) => x !== id), id], out: h.out.filter((x) => x !== id) });
export const unpin = <T extends Hand>(h: T, id: number): T => ({ ...h, fixed: h.fixed.filter((x) => x !== id) });
export const kick = <T extends Hand>(h: T, id: number): T => ({ ...h, fixed: h.fixed.filter((x) => x !== id), out: [...h.out.filter((x) => x !== id), id] });

/** Se unieron dos clientes: lo que estaba a nombre de uno queda a nombre del otro. */
export async function joinInSala(from: number, into: number) {
  const sala = await readSala();
  if (![sala.rest, sala.awake, sala.yo ? [sala.yo] : [], ...sala.mesas.flatMap((m) => [m.fixed, m.out, m.own.yo ? [m.own.yo] : []])].some((list) => list.includes(from))) return;
  const swap = (list: number[]) => Array.from(new Set(list.map((id) => (id === from ? into : id))));
  await changeSala((now) => ({ ...now, rest: swap(now.rest), awake: swap(now.awake), yo: now.yo === from ? into : now.yo, mesas: now.mesas.map((m) => ({ ...m, fixed: swap(m.fixed), out: swap(m.out), own: m.own.yo === from ? { ...m.own, yo: into } : m.own })) }));
}

export const setProduct = (name: unknown, on: boolean) =>
  changeSala((sala) => {
    const key = productKey(String(name ?? ""));
    if (!key) throw new ChestError("Elige el producto.");
    return { ...sala, products: { ...sala.products, [key]: on } };
  });
