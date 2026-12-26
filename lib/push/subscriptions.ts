import prisma from "@/lib/prisma";
import { validDeliveryKey } from "@/lib/push/send";
import { isTimeZone } from "@/lib/time/shopZone";
import { cleanTopics, deviceOf, isPushEndpoint, isPushKey, PUSH_TOPICS, type PushTopic } from "@/lib/push/rules";

/**
 * Guardar / quitar el teléfono de alguien (rutas públicas /api/push/*). El teléfono se reconoce por su `endpoint`.
 * Con sesión se liga a su cuenta (para las Berries); sin sesión queda sin cuenta (solo mensajes de Studio).
 */

export class PushInputError extends Error {}

export type SubscribeInput = {
  subscription: unknown;
  topics?: unknown;
  standalone?: unknown;
  lang: string;
  timeZone: string | null;
  userAgent: string;
  /** Cuenta con sesión (null = sin sesión). */
  userId: number | null;
  /** El service worker renovó la suscripción solo (sin cookie fiable): no cambiar la cuenta. */
  keepUser?: boolean;
  /** La suscripción que reemplaza (pushsubscriptionchange). */
  oldEndpoint?: unknown;
};

export type SubscribeResult = { topics: PushTopic[]; hasAccount: boolean };

function parseSubscription(value: unknown) {
  const sub = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!sub || !isPushEndpoint(sub.endpoint)) throw new PushInputError("Suscripción inválida");
  if (!isPushKey(sub.keys?.p256dh) || !isPushKey(sub.keys?.auth, 64)) throw new PushInputError("Suscripción inválida");
  return { endpoint: sub.endpoint as string, p256dh: sub.keys!.p256dh as string, auth: sub.keys!.auth as string };
}

export async function saveSubscription(input: SubscribeInput): Promise<SubscribeResult> {
  const sub = parseSubscription(input.subscription);
  const topics = cleanTopics(input.topics);
  const timeZone = input.timeZone && isTimeZone(input.timeZone) ? input.timeZone : null;
  const lang = input.lang === "en" ? "en" : "es";
  const device = deviceOf(input.userAgent);

  // La vieja (si el navegador la cambió) pasa sus temas y su cuenta a la nueva.
  const old =
    isPushEndpoint(input.oldEndpoint) && input.oldEndpoint !== sub.endpoint
      ? await prisma.pushSubscription.findUnique({ where: { endpoint: input.oldEndpoint } })
      : null;
  const existing = await prisma.pushSubscription.findUnique({ where: { endpoint: sub.endpoint } });
  const base = existing ?? old;

  const userId = input.keepUser ? base?.userId ?? null : input.userId;
  const data = {
    p256dh: sub.p256dh,
    auth: sub.auth,
    userId,
    lang,
    timeZone: timeZone ?? base?.timeZone ?? null,
    device,
    standalone: input.standalone === true || (input.standalone == null && Boolean(base?.standalone)),
    topics: topics ?? (base?.topics as PushTopic[] | undefined) ?? PUSH_TOPICS,
    // «Avísame cuando me toque» (gameTurn.ts): sigue ligado aunque el navegador renueve la suscripción.
    customerId: base?.customerId ?? null,
    failCount: 0,
  };
  const row = await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { endpoint: sub.endpoint, ...data },
    update: data,
    select: { topics: true, userId: true },
  });
  if (old) await prisma.pushSubscription.deleteMany({ where: { id: old.id } });
  return { topics: cleanTopics(row.topics) ?? [], hasAccount: row.userId != null };
}

export async function removeSubscription(endpoint: unknown): Promise<boolean> {
  if (!isPushEndpoint(endpoint)) return false;
  const res = await prisma.pushSubscription.deleteMany({ where: { endpoint } });
  return res.count > 0;
}

const posInt = (value: unknown) => {
  const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * El service worker avisa: llegó (`received`) o la abrieron (`clicked`, que también cuenta como llegó). Solo toca la
 * fila que el servidor creó al mandarla (campaña + teléfono) y con su firma (`k`, ver send.ts): nadie infla los números.
 */
export async function markDelivery(
  campaignId: unknown,
  subscriptionId: unknown,
  key: unknown,
  what: "received" | "clicked",
): Promise<void> {
  const c = posInt(campaignId);
  const s = posInt(subscriptionId);
  if (!c || !s || !validDeliveryKey(c, s, key)) return;
  const now = new Date();
  await prisma.pushDelivery.updateMany({ where: { campaignId: c, subscriptionId: s, receivedAt: null }, data: { receivedAt: now } });
  if (what === "clicked") {
    await prisma.pushDelivery.updateMany({ where: { campaignId: c, subscriptionId: s, clickedAt: null }, data: { clickedAt: now } });
  }
}
