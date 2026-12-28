import prisma from "@/lib/prisma";

/**
 * Nombres que el dueño escribió a mano en la fila del live («+ Agregar») y que no son la cuenta de nadie («BigMOm» por @ROCIOBIGMOMDEOHARA).
 * Dueño 2026-12-28: «fueron órdenes que yo metía a mano, no deberían aparecer». Existen para que su ficha pueda jugar, pero no son clientes:
 * no salen en Clientes, Generar guía ni en los buscadores de Studio. En cuanto esa persona compra, escribe o deja su dirección, ya sale.
 */
const PREFIX = "ps:name:";
const PALMSTREET = "palmstreet";

export async function handTypedOnly(customers: { id: number; identities: { key: string }[] }[]): Promise<Set<number>> {
  const suspects = customers.filter((c) => c.identities.length > 0 && c.identities.every((i) => i.key.startsWith(PREFIX)));
  if (!suspects.length) return new Set();
  const namesOf = (c: (typeof suspects)[number]) => c.identities.map((i) => i.key.slice(PREFIX.length));
  const names = Array.from(new Set(suspects.flatMap(namesOf)));
  const viewerKeys = names.map((name) => `name:${name}`);
  const where = { platform: PALMSTREET, buyerKey: { in: viewerKeys } };

  const [orders, records, snapshots, addresses, viewers, vips] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform: PALMSTREET, userId: null, username: { in: names.flatMap((name) => [name, `@${name}`]), mode: "insensitive" } },
      select: { username: true, origin: true },
    }),
    prisma.platformOrderRecord.findMany({ where, select: { buyerKey: true }, distinct: ["buyerKey"] }),
    prisma.platformShippingSnapshot.findMany({ where, select: { buyerKey: true } }),
    prisma.shippingAddress.findMany({ where, select: { buyerKey: true } }),
    prisma.liveViewer.findMany({ where: { platform: PALMSTREET, viewerKey: { in: viewerKeys } }, select: { viewerKey: true } }),
    prisma.liveStreamVip.findMany({ where: { platform: PALMSTREET }, select: { username: true } }),
  ]);
  const keyOf = (username: string) => `name:${username.trim().replace(/^@+/, "").toLowerCase()}`;
  const real = new Set([...records, ...snapshots, ...addresses].map((row) => row.buyerKey).concat(viewers.map((row) => row.viewerKey), vips.map((row) => keyOf(row.username))));
  const typed = new Set<string>();
  for (const order of orders) {
    const key = keyOf(order.username);
    if (order.origin === "manual") typed.add(key);
    else real.add(key);
  }
  return new Set(
    suspects
      .filter((c) => {
        const keys = namesOf(c).map((name) => `name:${name}`);
        return keys.some((key) => typed.has(key)) && !keys.some((key) => real.has(key));
      })
      .map((c) => c.id)
  );
}
