import { LIST_KEYS } from "@/lib/chests/fichaProducts";
import { productKey } from "@/lib/chests/rules";

/**
 * Top de sobres (dueño 2027-01-01: «una misma fila, pero en orden la gente que tiene más sobres, de mayor a menor, con el número de cada quien»).
 * Puro: cuántos sobres trae una compra y en qué orden van. Las compras las lee lib/live-stream/orderQueue.ts.
 */

/** «(3 Sobres) …» = 3, «Caja con 24 Sobres» = 24; «OP18 Sobre» y «OP 18 Sobre» no son 18. */
const COUNT = /(?<!(?:OP|EB|ST|PRB)[\s-]{0,2})(?<![\w-])(\d{1,3})\s*sobres?\b/i;

/**
 * Sobres de una unidad. Sin número, 1. Lo que no es un sobre (fichas, envío, Mystery Pack…) = 0; un producto que no dice «sobre» («EB05») cuenta si el dueño lo prendió
 * en Studio → Juegos → Personas → «Qué da ficha» (`products`).
 */
export function packsPerUnit(productName: string, products: Record<string, boolean> = {}) {
  const key = productKey(productName);
  if (/m[iy]ster/.test(key)) return 0;
  if (/sobre/.test(key)) return Math.max(1, Number(COUNT.exec(productName)?.[1] ?? 1));
  return products[key] && !LIST_KEYS.has(key) && !/ficha/.test(key) ? 1 : 0;
}

export type PackOrder = { productName: string; quantity: number; createdAt: Date };

/** De más a menos sobres; con los mismos, va primero quien llegó antes a ese número. */
export function rankPacks<T extends PackOrder>(orders: T[], who: (order: T) => string | number, products: Record<string, boolean> = {}) {
  const people = new Map<string | number, { packs: number; at: number; orders: T[] }>();
  for (const order of orders) {
    const packs = packsPerUnit(order.productName, products) * Math.max(1, order.quantity);
    if (!packs) continue;
    const key = who(order);
    const mine = people.get(key) ?? { packs: 0, at: 0, orders: [] };
    people.set(key, { packs: mine.packs + packs, at: Math.max(mine.at, order.createdAt.getTime()), orders: [...mine.orders, order] });
  }
  return Array.from(people, ([key, p]) => ({ key, ...p })).sort((a, b) => b.packs - a.packs || a.at - b.at);
}
