import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { normalizePhone } from "@/lib/shipping/address";
import { ownerAddressOf } from "@/lib/shipping/merge";
import { IDENTITY_KEY_RE } from ".";
import { pairKey, type CustomerFacts } from "./matching";

/**
 * Los datos con los que se reconoce a una persona (lib/customers/matching.ts), de TODO lo que tenemos: su dirección de Palmstreet, la que
 * nos dio, la que anotó el dueño y la de antes, a nombre de quién iban sus pedidos (export), su cuenta web, los @ que ha tenido y el
 * contacto que dejó en una carpeta. Solo ADMIN: nunca sale de Studio ni le llega a Muse.
 */

/** Cuenta web que todavía no tiene ficha en Clientes. */
export type WebAccount = { key: string; name: string; avatarUrl: string | null; facts: CustomerFacts };

type Draft = { aliases: Set<string>; people: Set<string>; phones: Set<string>; emails: Set<string>; addresses: Map<string, CustomerFacts["addresses"][number]> };
const blank = (): Draft => ({ aliases: new Set(), people: new Set(), phones: new Set(), emails: new Set(), addresses: new Map() });
const done = (d: Draft): CustomerFacts => ({
  aliases: Array.from(d.aliases),
  people: Array.from(d.people),
  phones: Array.from(d.phones),
  emails: Array.from(d.emails),
  addresses: Array.from(d.addresses.values()),
});

type AnyAddress = {
  recipientName?: string | null;
  phone?: string | null;
  email?: string | null;
  street?: string | null;
  interior?: string | null;
  postalCode?: string | null;
  city?: string | null;
};
const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

function addAddress(d: Draft, a: AnyAddress) {
  const person = clean(a.recipientName);
  if (person.length >= 3) d.people.add(person);
  const phone = normalizePhone(a.phone ?? "");
  if (phone.length === 10) d.phones.add(phone);
  const email = clean(a.email).toLowerCase();
  if (email) d.emails.add(email);
  const street = clean(a.street);
  if (!street) return;
  const address = { street, interior: clean(a.interior) || null, postalCode: clean(a.postalCode), city: clean(a.city) };
  d.addresses.set(`${street}|${address.interior ?? ""}|${address.postalCode}`.toLowerCase(), address);
}

export async function customerFacts(
  customers: { id: number; identities: { key: string }[] }[]
): Promise<{ facts: Map<number, CustomerFacts>; web: WebAccount[] }> {
  const [snapshots, saved, orders, viewers, users, claims] = await Promise.all([
    prisma.platformShippingSnapshot.findMany({
      select: { buyerKey: true, recipientName: true, phone: true, street: true, line2: true, postalCode: true, city: true },
    }),
    prisma.shippingAddress.findMany({
      select: {
        buyerKey: true, recipientName: true, phone: true, email: true, street: true, interior: true, postalCode: true, city: true, previous: true, ownerAddress: true,
      },
    }),
    prisma.platformOrderRecord.groupBy({ by: ["buyerKey", "recipientName"], where: { recipientName: { not: null } } }),
    prisma.liveViewer.findMany({ select: { platform: true, viewerKey: true, aliases: true } }),
    prisma.user.findMany({ select: { id: true, name: true, email: true, image: true } }),
    prisma.userListClaim.findMany({
      where: { contact: { not: null } },
      select: { userId: true, guestKey: true, contact: true },
      distinct: ["userId", "guestKey", "contact"],
    }),
  ]);

  const drafts = new Map<string, Draft>();
  const of = (key: string) => {
    const kept = drafts.get(key);
    if (kept) return kept;
    const made = blank();
    drafts.set(key, made);
    return made;
  };
  for (const row of snapshots) addAddress(of(`ps:${row.buyerKey}`), { ...row, interior: row.line2 });
  for (const row of saved) {
    const d = of(`ps:${row.buyerKey}`);
    addAddress(d, row);
    for (const json of [row.previous, row.ownerAddress]) {
      const other = ownerAddressOf(json);
      if (other) addAddress(d, other);
    }
  }
  for (const row of orders) if (clean(row.recipientName).length >= 3) of(`ps:${row.buyerKey}`).people.add(clean(row.recipientName));
  for (const row of viewers) {
    const d = of(`${row.platform === "tiktok" ? "tt" : "ps"}:${row.viewerKey}`);
    for (const alias of row.aliases) d.aliases.add(alias);
  }
  for (const row of claims) {
    const contact = clean(row.contact);
    const d = row.userId ? of(`u:${row.userId}`) : row.guestKey ? of(`g:${row.guestKey}`) : null;
    if (!d || !contact) continue;
    const phone = normalizePhone(contact);
    if (phone.length === 10) d.phones.add(phone);
    else if (contact.includes("@") && /\.[a-z]{2,}$/i.test(contact)) d.emails.add(contact.toLowerCase());
    else d.aliases.add(contact.replace(/^@+/, ""));
  }
  for (const user of users) {
    const d = of(`u:${user.id}`);
    if (user.email) d.emails.add(user.email.toLowerCase());
    if (clean(user.name).length >= 3) d.people.add(clean(user.name));
  }

  const facts = new Map<number, CustomerFacts>();
  const owned = new Set<string>();
  for (const customer of customers) {
    const all = blank();
    for (const { key } of customer.identities) {
      owned.add(key);
      const d = drafts.get(key);
      if (!d) continue;
      d.aliases.forEach((v) => all.aliases.add(v));
      d.people.forEach((v) => all.people.add(v));
      d.phones.forEach((v) => all.phones.add(v));
      d.emails.forEach((v) => all.emails.add(v));
      d.addresses.forEach((v, k) => all.addresses.set(k, v));
    }
    facts.set(customer.id, done(all));
  }
  const web = users
    .filter((user) => !owned.has(`u:${user.id}`))
    .map((user) => ({ key: `u:${user.id}`, name: clean(user.name) || user.email || "Cuenta web", avatarUrl: user.image, facts: done(drafts.get(`u:${user.id}`) ?? blank()) }));
  return { facts, web };
}

// ─── «No son la misma» ──────────────────────────────────────────────────────
export async function notSameKeys(): Promise<string[]> {
  try {
    const rows = await prisma.customerNotSame.findMany({ select: { aKey: true, bKey: true } });
    return rows.map((row) => pairKey(row.aKey, row.bKey));
  } catch (error) {
    // La tabla todavía no existe en esta base (antes de `npm run prisma:push`): Clientes abre igual.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return [];
    throw error;
  }
}

/** Guarda (o quita, para «Deshacer») parejas de cuentas que no son la misma persona. */
export async function setNotSame(raw: unknown, on: boolean): Promise<number> {
  const pairs = (Array.isArray(raw) ? raw : [])
    .filter((p): p is [string, string] => Array.isArray(p) && p.length === 2 && p.every((k) => typeof k === "string" && IDENTITY_KEY_RE.test(k)) && p[0] !== p[1])
    .slice(0, 500)
    .map(([a, b]) => (a < b ? { aKey: a, bKey: b } : { aKey: b, bKey: a }));
  if (!pairs.length) return 0;
  const done = on
    ? await prisma.customerNotSame.createMany({ data: pairs, skipDuplicates: true })
    : await prisma.customerNotSame.deleteMany({ where: { OR: pairs } });
  return done.count;
}
