import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { ensureCustomers } from "./index";
import { BIRTHDAY_HINT_RE, parseBirthday, validBirthday, type Birthday } from "./birthday";

/**
 * Cumpleaños guardados en el cliente (`Customer.birthMonth/birthDay`). Llegan solos del chat (ingest y backfill) o los
 * pone el dueño en la ficha. Lo del dueño manda: el chat ya no lo cambia. Del chat, lo último que dijo manda.
 */

export type BirthdayMessage = {
  userId: string | null;
  username: string | null;
  avatarUrl?: string | null;
  text: string | null;
  at: Date;
  liveId?: string | null;
};

/** Revisa mensajes del chat y guarda los cumpleaños que la gente dice de sí misma. Devuelve cuántos guardó. */
export async function saveBirthdaysFromChat(messages: BirthdayMessage[], opts: { dry?: boolean } = {}) {
  const found = new Map<string, { msg: BirthdayMessage; birthday: Birthday }>();
  for (const msg of messages) {
    if (!msg.username || !msg.text || !BIRTHDAY_HINT_RE.test(msg.text)) continue;
    if (msg.userId === PALMSTREET_SELLER_ID || msg.liveId === LIVE_SANDBOX_LIVE_ID) continue;
    const parsed = parseBirthday(msg.text, msg.at);
    if (!parsed) continue;
    const key = `ps:${viewerKeyOf(msg)}`;
    const prev = found.get(key);
    if (!prev || prev.msg.at <= msg.at) found.set(key, { msg, birthday: { month: parsed.month, day: parsed.day } });
  }
  if (!found.size) return { saved: 0, found: [] as { username: string; birthday: Birthday }[] };
  const list = Array.from(found.entries()).map(([key, value]) => ({ key, ...value }));
  if (opts.dry) return { saved: 0, found: list.map((f) => ({ username: f.msg.username!, birthday: f.birthday })) };

  const ids = await ensureCustomers(list.map((f) => ({ key: f.key, label: f.msg.username!, avatarUrl: f.msg.avatarUrl ?? null })));
  let saved = 0;
  for (const f of list) {
    const id = ids.get(f.key);
    if (!id) continue;
    const res = await prisma.customer.updateMany({
      where: {
        id,
        AND: [
          { OR: [{ birthdaySource: null }, { birthdaySource: { not: "owner" } }] },
          { OR: [{ birthdayAt: null }, { birthdayAt: { lte: f.msg.at } }] },
        ],
      },
      data: {
        birthMonth: f.birthday.month,
        birthDay: f.birthday.day,
        birthdaySource: "chat",
        birthdayText: f.msg.text!.slice(0, 200),
        birthdayAt: f.msg.at,
      },
    });
    saved += res.count;
  }
  return { saved, found: list.map((f) => ({ username: f.msg.username!, birthday: f.birthday })) };
}

/** El dueño lo pone o lo borra (`null`) desde la ficha. */
export async function setCustomerBirthday(id: number, input: { month?: unknown; day?: unknown } | null) {
  if (!input) {
    await prisma.customer.update({
      where: { id },
      data: { birthMonth: null, birthDay: null, birthdaySource: "owner", birthdayText: null, birthdayAt: new Date() },
    });
    return;
  }
  const month = Number(input.month);
  const day = Number(input.day);
  if (!validBirthday(month, day)) throw new Error("Fecha inválida");
  await prisma.customer.update({
    where: { id },
    data: { birthMonth: month, birthDay: day, birthdaySource: "owner", birthdayText: null, birthdayAt: new Date() },
  });
}

/** Cumpleaños de los clientes de estas cuentas de Palmstreet (`viewerKeyOf`) → viewerKey → fecha. */
export async function birthdaysByViewerKey(viewerKeys: string[]): Promise<Map<string, Birthday>> {
  const result = new Map<string, Birthday>();
  if (!viewerKeys.length) return result;
  const rows = await prisma.customerIdentity.findMany({
    where: { key: { in: viewerKeys.map((k) => `ps:${k}`) }, customer: { birthMonth: { not: null }, birthDay: { not: null } } },
    select: { key: true, customer: { select: { birthMonth: true, birthDay: true } } },
  });
  for (const row of rows) result.set(row.key.slice(3), { month: row.customer.birthMonth!, day: row.customer.birthDay! });
  return result;
}
