import list from "@/lib/chests/fichas-productos.json";
import { givesFicha, playsPerUnit, productKey } from "@/lib/chests/rules";

/**
 * Cuántas fichas da una compra (dueño 2026-12-31: «que sea una lista fija… que después modificaremos»). La lista vive en `fichas-productos.json`; lo que no
 * está ahí sigue la regla de siempre: los que dicen «sobre» o «ficha» (`givesFicha`). Lo que el dueño prende o apaga en Studio → Juegos → Personas manda.
 *
 * Palmstreet no dice el nombre de la opción («5 fichas»), pero cada opción tiene su propio id de producto: con ese se sabe cuál compraron.
 */

type Option = { ids?: string[]; precio?: number; fichas: number };
type Product = { nombre: string; fichas: number; opciones?: Option[] };
/** Lo que se necesita saber de la compra. */
export type Bought = { productName: string; productId?: string | null; /** De toda la orden. */ priceCents?: number | null; quantity: number; createdAt: Date };

const PRODUCTS: Product[] = list.productos;
/** Los que están en la lista. */
export const LIST_KEYS = new Set(PRODUCTS.map((p) => productKey(p.nombre)));
const SINCE = new Date(list.desde);
const MAX_PER_ORDER = 60;

/** Lo que dice la lista; null = ese producto no está. */
function listed({ productName, productId, priceCents, quantity }: Omit<Bought, "createdAt">): number | null {
  const named = PRODUCTS.filter((p) => productKey(p.nombre) === productKey(productName));
  // El id manda, aunque le hayan cambiado el nombre al producto.
  const byId = productId ? PRODUCTS.flatMap((p) => p.opciones ?? []).find((o) => o.ids?.includes(productId)) : undefined;
  if (byId) return byId.fichas;
  if (!named.length) return null;
  const each = (priceCents ?? 0) / Math.max(1, quantity) / 100;
  return (named[0].opciones?.find((o) => o.precio === each) ?? named[0]).fichas;
}

/** Fichas por cada unidad; 0 = no da. `products` = lo que el dueño prendió o apagó a mano. */
export function fichasPerUnit(order: Bought, products: Record<string, boolean> = {}): number {
  const mine = products[productKey(order.productName)];
  if (mine === false) return 0;
  const fixed = order.createdAt >= SINCE ? listed(order) : null;
  if (fixed !== null) return mine ? Math.max(1, fixed) : fixed;
  return givesFicha(order.productName, products) ? playsPerUnit(order.productName) : 0;
}
/** Fichas de toda la orden. */
export const fichasOf = (order: Bought, products: Record<string, boolean> = {}) => Math.min(MAX_PER_ORDER, Math.max(1, order.quantity) * fichasPerUnit(order, products));

/** La lista, para enseñarla: cada producto con lo que puede dar. */
export const listedProducts = () => PRODUCTS.map((p) => ({ name: p.nombre, gives: Array.from(new Set(p.opciones?.map((o) => o.fichas) ?? [p.fichas])).sort((a, b) => a - b) }));
