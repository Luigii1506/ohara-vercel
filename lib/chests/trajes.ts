import prisma from "@/lib/prisma";

/**
 * Trajes de una sola persona (dueño 2026-12-30: «cuando ellos jueguen cualquier juego, siempre tendrán esa vestimenta»). El dibujo está en
 * `TRAJES` de public/juegos/motor/ropa.js. Se guarda por el id de su cuenta de Palmstreet, que no cambia aunque cambie de nombre, y vale para
 * todas sus cuentas unidas en Clientes. Otro traje especial = dibujarlo allá y ponerle aquí su cuenta.
 */
const TRAJE_DE: Record<string, string> = {
  "ps:Fw7GIXEPyfY5n52ZHPB8R6nq5312": "verdusaurio", // RoyVerduras
  "ps:cnOcfqDY9PQxvsifZ3gpaSpzsk02": "cabra", // belze_deuz
};

/** Cliente → su traje. Solo trae a quien tiene uno; si la base falla, se juega con la ropa de siempre. */
export async function trajesOf(customerIds: (number | null)[]): Promise<Map<number, string>> {
  const ids = customerIds.filter((id): id is number => id !== null);
  if (!ids.length) return new Map();
  const rows = await prisma.customerIdentity
    .findMany({ where: { key: { in: Object.keys(TRAJE_DE) }, customerId: { in: ids } }, select: { key: true, customerId: true } })
    .catch((error) => (console.error("[juegos] trajes", error), []));
  return new Map(rows.map((r) => [r.customerId, TRAJE_DE[r.key]]));
}
