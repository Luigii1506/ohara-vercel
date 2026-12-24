import { createHmac, timingSafeEqual } from "node:crypto";
import webpush from "web-push";
import prisma from "@/lib/prisma";
import type { PushPayload } from "@/lib/push/rules";

/**
 * Manda notificaciones con Web Push (gratis: los servicios de Google, Apple, Mozilla y Microsoft las entregan).
 * Llaves VAPID en Vercel: NEXT_PUBLIC_VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY (`npm run pwa:vapid` las crea UNA vez;
 * cambiarlas deja sin notificaciones a todos los teléfonos ya suscritos).
 *
 * Cada envío deja una fila por teléfono (PushDelivery: mandando → aceptada / falló / ya no existe). El service worker avisa
 * cuando LLEGA y cuando la abren con `c` (campaña) + `s` (teléfono) + `k` (firma de esos dos, para que nadie invente).
 */

export const pushConfigured = () => Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let configured = false;
function ensureVapid() {
  if (configured) return;
  if (!pushConfigured()) throw new Error("Faltan las llaves VAPID (NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY)");
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "https://www.oharatcg.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

const ackSecret = () => process.env.NEXTAUTH_SECRET || process.env.VAPID_PRIVATE_KEY || "ohara-push";
export const deliveryKey = (campaignId: number, subscriptionId: number) =>
  createHmac("sha256", ackSecret()).update(`push:${campaignId}:${subscriptionId}`).digest("base64url").slice(0, 16);

export function validDeliveryKey(campaignId: number, subscriptionId: number, key: unknown): boolean {
  if (typeof key !== "string" || key.length !== 16) return false;
  const expected = Buffer.from(deliveryKey(campaignId, subscriptionId));
  const given = Buffer.from(key);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type PushTarget = {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  lang: string;
  userId: number | null;
  device: string | null;
};
export const PUSH_TARGET_SELECT = { id: true, endpoint: true, p256dh: true, auth: true, lang: true, userId: true, device: true } as const;

export type DeliveryResult = { sent: number; failed: number; removed: number };

/** Tras 5 fallos seguidos (que no son «ya no existe») el teléfono se borra. */
const MAX_FAILS = 5;
const CONCURRENCY = 25;

type Outcome = { target: PushTarget; status: "sent" | "failed" | "gone"; error: string | null };

/**
 * Entrega a cada teléfono lo que arme `build` (null = a ese no). 404/410 = el teléfono ya no existe (desinstaló,
 * borró datos, quitó el permiso): se borra al instante. Nunca truena por un teléfono: cuenta y sigue.
 */
export async function deliver(
  campaignId: number,
  targets: PushTarget[],
  build: (target: PushTarget) => Omit<PushPayload, "c" | "s" | "k"> | null,
  options: { ttlSec: number; urgency?: "low" | "normal" | "high"; topic?: string },
): Promise<DeliveryResult> {
  ensureVapid();
  const jobs = targets.flatMap((target) => {
    const payload = build(target);
    return payload ? [{ target, payload }] : [];
  });
  if (!jobs.length) return { sent: 0, failed: 0, removed: 0 };
  // La fila va ANTES de mandar: el teléfono puede avisar «llegó» antes de que terminemos con los demás.
  await prisma.pushDelivery.createMany({
    data: jobs.map(({ target }) => ({ campaignId, subscriptionId: target.id, userId: target.userId, device: target.device, status: "sending" })),
  });

  const outcomes: Outcome[] = [];
  let index = 0;
  const worker = async () => {
    while (index < jobs.length) {
      const { target, payload } = jobs[index++];
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify({ ...payload, c: campaignId, s: target.id, k: deliveryKey(campaignId, target.id) }),
          { TTL: options.ttlSec, urgency: options.urgency ?? "normal", topic: options.topic, timeout: 10_000 },
        );
        outcomes.push({ target, status: "sent", error: null });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) outcomes.push({ target, status: "gone", error: String(status) });
        else {
          outcomes.push({ target, status: "failed", error: status ? String(status) : ((error as Error).message || "error").slice(0, 80) });
          console.warn("[push] falló un envío", status ?? (error as Error).message);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker));

  const ids = (status: Outcome["status"]) => outcomes.filter((o) => o.status === status).map((o) => o.target.id);
  const ok = ids("sent");
  const gone = ids("gone");
  const failedIds = ids("failed");
  const now = new Date();
  const mark = (subs: number[], data: { status: string; error?: string | null }) =>
    subs.length ? prisma.pushDelivery.updateMany({ where: { campaignId, subscriptionId: { in: subs } }, data }) : null;
  await Promise.all([
    mark(ok, { status: "sent" }),
    mark(gone, { status: "gone", error: "410" }),
    ...outcomes.filter((o) => o.status === "failed").map((o) => mark([o.target.id], { status: "failed", error: o.error })),
    ok.length ? prisma.pushSubscription.updateMany({ where: { id: { in: ok } }, data: { lastSentAt: now, failCount: 0 } }) : null,
    gone.length ? prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } }) : null,
    failedIds.length ? prisma.pushSubscription.updateMany({ where: { id: { in: failedIds } }, data: { failCount: { increment: 1 } } }) : null,
  ]);
  const worn = failedIds.length
    ? await prisma.pushSubscription.deleteMany({ where: { id: { in: failedIds }, failCount: { gte: MAX_FAILS } } })
    : { count: 0 };

  return { sent: ok.length, failed: failedIds.length, removed: gone.length + worn.count };
}
