import prisma from "@/lib/prisma";
import { pendingRewardsFor } from "@/lib/berries/pending";
import { dayIn, zoneOr } from "@/lib/time/shopZone";
import { deliver, pushConfigured, PUSH_TARGET_SELECT, type PushTarget } from "@/lib/push/send";
import { berryReminder, hourIn } from "@/lib/push/rules";
import { getPushSettings } from "@/lib/push/settings";

/**
 * «Tienes Berries por reclamar» (dueño 2026-12-24). Cron cada hora (`/api/cron/push-berries`): para cada persona con
 * cuenta y las notificaciones de Berries prendidas, mira lo que le falta reclamar (lo mismo que el punto dorado del
 * menú, `pendingRewardsFor`) y, si toca según SU hora y los ajustes de Studio (`berryReminder`), le manda UNA al día a
 * todos sus teléfonos.
 * La llave `berries:<userId>:<su día>` (PushNotice, única) evita repetir aunque corran dos a la vez.
 */

const MAX_PEOPLE = 400;

export async function runBerryReminders(now = new Date()) {
  if (!pushConfigured()) return { skipped: "sin llaves VAPID" };
  const settings = (await getPushSettings()).berries;
  if (!settings.enabled) return { skipped: "apagado en Studio" };
  const subs = await prisma.pushSubscription.findMany({
    where: { userId: { not: null }, topics: { has: "berries" } },
    select: { ...PUSH_TARGET_SELECT, timeZone: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
  const byUser = new Map<number, (PushTarget & { timeZone: string | null })[]>();
  for (const sub of subs) {
    const list = byUser.get(sub.userId!) ?? [];
    list.push(sub);
    byUser.set(sub.userId!, list);
  }

  const due: { userId: number; key: string; targets: PushTarget[]; title: string; body: string }[] = [];
  let checked = 0;
  for (const [userId, targets] of Array.from(byUser)) {
    if (checked >= MAX_PEOPLE) break;
    // La zona del teléfono que usó más reciente.
    const timeZone = zoneOr(targets[0].timeZone);
    const key = `berries:${userId}:${dayIn(now, timeZone)}`;
    const already = await prisma.pushNotice.findUnique({ where: { key }, select: { id: true } });
    if (already) continue;
    checked += 1;
    const pending = await pendingRewardsFor(userId, now, timeZone).catch(() => null);
    if (!pending) continue;
    const reminder = berryReminder(pending, hourIn(timeZone, now), now.getTime(), targets[0].lang, settings);
    if (!reminder) continue;
    due.push({ userId, key, targets, title: reminder.title, body: reminder.body });
  }
  if (!due.length) return { checked, sent: 0 };

  const campaign = await prisma.pushCampaign.create({
    data: {
      kind: "berries",
      title: "Berries por reclamar",
      body: "Recordatorio automático",
      url: "/perfil#ganar",
      audience: "berries",
      targeted: 0,
    },
  });
  // Primero se aparta la llave (si otra corrida ya la tomó, a esa persona no se le manda).
  const mine: typeof due = [];
  for (const item of due) {
    try {
      await prisma.pushNotice.create({ data: { key: item.key, userId: item.userId, campaignId: campaign.id } });
      mine.push(item);
    } catch {
      /* ya se le mandó hoy */
    }
  }
  const messages = new Map<number, { title: string; body: string }>();
  const targets: PushTarget[] = [];
  for (const item of mine) {
    for (const target of item.targets) {
      messages.set(target.id, { title: item.title, body: item.body });
      targets.push(target);
    }
  }
  const result = targets.length
    ? await deliver(
        campaign.id,
        targets,
        (target) => {
          const msg = messages.get(target.id);
          return msg ? { ...msg, url: "/perfil#ganar", tag: "berries" } : null;
        },
        { ttlSec: 6 * 60 * 60, topic: "berries" },
      )
    : { sent: 0, failed: 0, removed: 0 };
  await prisma.pushCampaign.update({
    where: { id: campaign.id },
    data: { ...result, targeted: targets.length, status: "sent", finishedAt: new Date() },
  });
  return { checked, people: mine.length, ...result };
}
