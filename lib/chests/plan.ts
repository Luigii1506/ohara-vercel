import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { GAME_LEVELS, isGameKey, productKey, sizesOf, type GameKey, type GameLevel } from "@/lib/chests/rules";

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
  /** A quién puso y a quién quitó a mano (clientes). */
  fixed: number[];
  out: number[];
};
export type Sala = {
  open: boolean;
  mesas: PlanMesa[];
  /** Productos que él prendió o apagó (`givesFicha`). */
  products: Record<string, boolean>;
};

const MAX_MESAS = 20;
const ids = (raw: unknown) => (Array.isArray(raw) ? Array.from(new Set(raw.filter((n): n is number => Number.isInteger(n) && n > 0))).slice(0, 50) : []);

export const fitSize = (game: GameKey, raw: unknown) => (sizesOf(game).includes(raw as number) ? (raw as number) : sizesOf(game).at(-1)!);
export const fitLevel = (game: GameKey, raw: unknown) => (GAME_LEVELS[game].some((l) => l.value === raw) ? (raw as GameLevel) : null);

const readMesa = (raw: unknown): PlanMesa[] => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!isGameKey(r.game) || typeof r.id !== "string") return [];
  return [{ id: r.id, game: r.game, size: fitSize(r.game, r.size), level: fitLevel(r.game, r.level), fixed: ids(r.fixed), out: ids(r.out) }];
};
function parse(raw: unknown): Sala {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const products = Object.entries((r.products && typeof r.products === "object" ? r.products : {}) as Record<string, unknown>).filter((e): e is [string, boolean] => typeof e[1] === "boolean");
  return { open: r.open === true, mesas: (Array.isArray(r.mesas) ? r.mesas : []).flatMap(readMesa).slice(0, MAX_MESAS), products: Object.fromEntries(products) };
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

const editMesa = (id: unknown, change: (mesa: PlanMesa) => PlanMesa) =>
  changeSala((sala) => {
    if (!sala.mesas.some((m) => m.id === id)) throw new ChestError("Esa mesa ya no está en la lista.");
    return { ...sala, mesas: sala.mesas.map((m) => (m.id === id ? change(m) : m)) };
  });

export const newMesa = (raw: { game?: unknown; size?: unknown; level?: unknown }): PlanMesa => {
  if (!isGameKey(raw.game)) throw new ChestError("Elige el juego.");
  return { id: randomUUID().slice(0, 8), game: raw.game, size: fitSize(raw.game, raw.size), level: fitLevel(raw.game, raw.level), fixed: [], out: [] };
};
export const addMesa = (raw: { game?: unknown; size?: unknown; level?: unknown }) =>
  changeSala((sala) => {
    if (sala.mesas.length >= MAX_MESAS) throw new ChestError(`Máximo ${MAX_MESAS} mesas en la lista.`);
    return { ...sala, mesas: [...sala.mesas, newMesa(raw)] };
  });
export const setMesa = (id: unknown, raw: { game?: unknown; size?: unknown; level?: unknown }) =>
  editMesa(id, (m) => {
    const game = isGameKey(raw.game) ? raw.game : m.game;
    return { ...m, game, size: fitSize(game, raw.size ?? m.size), level: raw.level === undefined && game === m.game ? m.level : fitLevel(game, raw.level) };
  });
export const dropMesa = (id: unknown) => changeSala((sala) => ({ ...sala, mesas: sala.mesas.filter((m) => m.id !== id) }));
export const orderMesas = (order: unknown) =>
  changeSala((sala) => {
    const at = (m: PlanMesa) => (Array.isArray(order) ? order.indexOf(m.id) : -1);
    return { ...sala, mesas: [...sala.mesas].sort((a, b) => (at(a) < 0 ? 99 : at(a)) - (at(b) < 0 ? 99 : at(b))) };
  });

/** Poner a alguien a mano en una mesa que sigue: deja de estar puesto en las demás. */
export const fixInMesa = (id: unknown, customerId: number) =>
  changeSala((sala) => {
    const mesa = sala.mesas.find((m) => m.id === id);
    if (!mesa) throw new ChestError("Esa mesa ya no está en la lista.");
    if (mesa.fixed.filter((x) => x !== customerId).length >= mesa.size) throw new ChestError("Esa mesa ya está llena de personas que pusiste tú.");
    return { ...sala, mesas: sala.mesas.map((m) => ({ ...m, fixed: m.id === id ? [...m.fixed.filter((x) => x !== customerId), customerId] : m.fixed.filter((x) => x !== customerId), out: m.id === id ? m.out.filter((x) => x !== customerId) : m.out })) };
  });
export const outOfMesa = (id: unknown, customerId: number, back = false) =>
  editMesa(id, (m) => ({ ...m, fixed: m.fixed.filter((x) => x !== customerId), out: back ? m.out.filter((x) => x !== customerId) : Array.from(new Set([...m.out, customerId])) }));
/** Ya no está puesto a mano en ninguna de las que siguen. */
export const unfix = (customerId: number) => changeSala((sala) => ({ ...sala, mesas: sala.mesas.map((m) => ({ ...m, fixed: m.fixed.filter((x) => x !== customerId) })) }));

export const setProduct = (name: unknown, on: boolean) =>
  changeSala((sala) => {
    const key = productKey(String(name ?? ""));
    if (!key) throw new ChestError("Elige el producto.");
    return { ...sala, products: { ...sala.products, [key]: on } };
  });
