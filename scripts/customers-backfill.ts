/**
 * Crea un Cliente (lib/customers) para cada comprador que ya existe:
 * órdenes de Palmstreet, direcciones de envío, VIPs y compras de carpeta.
 * Convierte las uniones viejas de Ventas (SaleBuyerAlias) en uniones de cliente
 * y une solo "ps:name:<usuario>" con "ps:<userId>" del mismo usuario.
 *
 *   npm run customers:backfill            # crea y une
 *   npm run customers:backfill -- --dry   # solo cuenta
 *
 * Idempotente: se puede correr las veces que sea.
 */
import "dotenv/config";
import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { RESERVED_KEY_PREFIX } from "@/lib/lists/claims";
import { ensureCustomers, IdentityInput, mergeCustomers, unifyPalmstreetNames } from "@/lib/customers";

const PALMSTREET = "palmstreet";
const dry = process.argv.includes("--dry");

async function main() {
  const inputs: IdentityInput[] = [];
  const add = (key: string, label: string | null | undefined, avatarUrl?: string | null) =>
    inputs.push({ key, label: label || key.replace(/^(ps:|u:|g:)(name:)?/, ""), avatarUrl: avatarUrl ?? null });

  // 1 · Órdenes de Palmstreet (el nombre más nuevo manda: van de la más vieja a la más nueva).
  const orders = await prisma.liveStreamOrder.findMany({
    where: { platform: PALMSTREET, OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }] },
    select: { userId: true, username: true, avatarUrl: true },
    orderBy: { createdAt: "asc" },
  });
  const userIdByName = new Map<string, string>();
  for (const order of orders) if (order.userId) userIdByName.set(order.username.toLowerCase(), order.userId);
  const psOf = (row: { userId: string | null; username: string }) =>
    `ps:${viewerKeyOf({ userId: row.userId ?? userIdByName.get(row.username.toLowerCase()) ?? null, username: row.username })}`;
  for (const order of orders) add(psOf(order), order.username, order.avatarUrl);

  // 2 · Direcciones de envío.
  const addresses = await prisma.shippingAddress.findMany({
    where: { platform: PALMSTREET },
    select: { buyerKey: true, username: true, userId: true },
  });
  for (const row of addresses) add(`ps:${row.buyerKey}`, row.username);

  // 3 · VIPs.
  const vips = await prisma.liveStreamVip.findMany({ where: { platform: PALMSTREET }, select: { userId: true, username: true } });
  for (const vip of vips) add(psOf(vip), vip.username);

  // 4 · Carpeta (cuenta o invitado), sin las reservas del dueño.
  const claims = await prisma.userListClaim.findMany({
    where: { OR: [{ userId: { not: null } }, { guestKey: { not: null } }] },
    select: { userId: true, guestKey: true, name: true, user: { select: { name: true, image: true } } },
    orderBy: { createdAt: "asc" },
  });
  for (const claim of claims) {
    if (claim.userId) add(`u:${claim.userId}`, claim.name || claim.user?.name, claim.user?.image);
    else if (claim.guestKey && !claim.guestKey.startsWith(RESERVED_KEY_PREFIX)) add(`g:${claim.guestKey}`, claim.name);
  }

  // El último nombre visto manda: ensureCustomers usa el primero de cada llave, así que se invierte.
  const latest = new Map<string, IdentityInput>();
  for (const input of inputs.reverse()) {
    const prev = latest.get(input.key);
    latest.set(input.key, prev ? { ...prev, avatarUrl: prev.avatarUrl ?? input.avatarUrl } : input);
  }
  const existing = await prisma.customerIdentity.count({ where: { key: { in: Array.from(latest.keys()) } } });
  const aliases = await prisma.saleBuyerAlias.findMany();
  console.log(
    `Identidades: ${latest.size} (ya tienen cliente: ${existing}, nuevas: ${latest.size - existing}) · uniones viejas de Ventas: ${aliases.length}`
  );
  if (dry) return;

  const customerOf = await ensureCustomers(Array.from(latest.values()));
  console.log(`Clientes listos para ${customerOf.size} identidades.`);

  const unified = await unifyPalmstreetNames([...orders, ...addresses, ...vips]);
  console.log(`Unidos por usuario de Palmstreet (name: ↔ id): ${unified}`);

  let merged = 0;
  for (const alias of aliases) {
    const map = await ensureCustomers([{ key: alias.alias, label: alias.alias }, { key: alias.primary, label: alias.primary }]);
    const from = map.get(alias.alias);
    const into = map.get(alias.primary);
    if (!from || !into || from === into) continue;
    await mergeCustomers(from, into).catch((error) => console.warn(`No se unió ${alias.alias} → ${alias.primary}: ${error.message}`));
    merged += 1;
  }
  console.log(`Uniones de Ventas pasadas a clientes: ${merged}`);
  const total = await prisma.customer.count({ where: { mergedIntoId: null } });
  console.log(`Clientes vigentes: ${total}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
