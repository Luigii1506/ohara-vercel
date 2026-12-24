import webpush from "web-push";
import prisma from "@/lib/prisma";
import type { PushPayload } from "@/lib/push/rules";

/**
 * Manda notificaciones con Web Push (gratis: los servicios de Google, Apple, Mozilla y Microsoft las entregan).
 * Llaves VAPID en Vercel: NEXT_PUBLIC_VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY (`npm run pwa:vapid` las crea UNA vez;
 * cambiarlas deja sin notificaciones a todos los teléfonos ya suscritos).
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

export type PushTarget = { id: number; endpoint: string; p256dh: string; auth: string; lang: string; userId: number | null };
export const PUSH_TARGET_SELECT = { id: true, endpoint: true, p256dh: true, auth: true, lang: true, userId: true } as const;

export type DeliveryResult = { sent: number; failed: number; removed: number };

/** Tras 5 fallos seguidos (que no son «ya no existe») el teléfono se borra. */
const MAX_FAILS = 5;
const CONCURRENCY = 25;

/**
 * Entrega a cada teléfono lo que arme `build` (null = a ese no). 404/410 = el teléfono ya no existe (desinstaló,
 * borró datos, quitó el permiso): se borra al instante. Nunca truena por un teléfono: cuenta y sigue.
 */
export async function deliver(
  targets: PushTarget[],
  build: (target: PushTarget) => PushPayload | null,
  options: { ttlSec: number; urgency?: "low" | "normal" | "high"; topic?: string },
): Promise<DeliveryResult> {
  ensureVapid();
  const ok: number[] = [];
  const gone: number[] = [];
  const failedIds: number[] = [];
  let index = 0;

  const worker = async () => {
    while (index < targets.length) {
      const target = targets[index++];
      const payload = build(target);
      if (!payload) continue;
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
          { TTL: options.ttlSec, urgency: options.urgency ?? "normal", topic: options.topic, timeout: 10_000 },
        );
        ok.push(target.id);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(target.id);
        else {
          failedIds.push(target.id);
          console.warn("[push] falló un envío", status ?? (error as Error).message);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, worker));

  const now = new Date();
  await Promise.all([
    ok.length ? prisma.pushSubscription.updateMany({ where: { id: { in: ok } }, data: { lastSentAt: now, failCount: 0 } }) : null,
    gone.length ? prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } }) : null,
    failedIds.length ? prisma.pushSubscription.updateMany({ where: { id: { in: failedIds } }, data: { failCount: { increment: 1 } } }) : null,
  ]);
  const worn = failedIds.length
    ? await prisma.pushSubscription.deleteMany({ where: { id: { in: failedIds }, failCount: { gte: MAX_FAILS } } })
    : { count: 0 };

  return { sent: ok.length, failed: failedIds.length, removed: gone.length + worn.count };
}
