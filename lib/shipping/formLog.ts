import prisma from "@/lib/prisma";
import type { AddressInput } from "./address";
import { isExtrasDraft, pickAddress, PLATFORM } from "./links";
import { palmstreetAddress } from "./merge";
import { needsReview } from "./review";

/**
 * «Llenaron el formulario» (/envio): cada envío con a quién se unió y cómo quedó.
 * Solo ADMIN. La unión es automática (usuario de Palmstreet → su cuenta por
 * snapshot u órdenes); el dueño solo toca los que no encontramos.
 */

export type SubmissionStatus =
  /** Dirección completa guardada (lista para guía). */
  | "saved"
  /** Teléfono distinto u otra dirección: el dueño la acepta en «Por confirmar». */
  | "review"
  /** Es un comprador conocido, pero aún no tenemos su dirección de Palmstreet. */
  | "waiting"
  /** No conocemos ese usuario (¿lo escribió mal?): unir a mano. */
  | "notfound"
  /** Código viejo de "!envio" sin confirmar. */
  | "code";

export type Submission = {
  id: number;
  typed: string;
  at: string;
  kind: "extras" | "full";
  status: SubmissionStatus;
  buyerKey: string | null;
  buyer: { username: string; customerId: number | null; name: string | null; avatarUrl: string | null } | null;
  /** Lo guardado (para el dueño): una línea. */
  summary: string | null;
  /** En revisión: la que había antes (guardada o la de Palmstreet), para comparar. */
  previous: string | null;
};

const line = (a: Record<string, unknown>) =>
  [a.street, a.interior, a.colonia, a.city && a.state ? `${a.city}, ${a.state}` : a.city ?? a.state, a.postalCode, a.phone ? `tel. ${a.phone}` : null]
    .filter(Boolean)
    .join(" · ");

export async function formSubmissions(days = 30): Promise<Submission[]> {
  const links = await prisma.shippingLink.findMany({
    where: { platform: PLATFORM, code: { not: null }, submittedAt: { gte: new Date(Date.now() - days * 86400e3) } },
    orderBy: { submittedAt: "desc" },
    take: 300,
  });
  const keys = Array.from(new Set(links.map((l) => l.buyerKey).filter((k): k is string => Boolean(k))));
  const names = keys.filter((k) => k.startsWith("name:")).map((k) => k.slice(5));
  const [addresses, snaps, orderNames, identities] = keys.length
    ? await Promise.all([
        prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: keys } } }),
        prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM, buyerKey: { in: keys } } }),
        names.length
          ? prisma.liveStreamOrder.findMany({
              where: { platform: PLATFORM, username: { in: names, mode: "insensitive" } },
              select: { username: true },
              distinct: ["username"],
            })
          : Promise.resolve([]),
        prisma.customerIdentity.findMany({
          where: { key: { in: keys.map((k) => `ps:${k}`) } },
          select: { key: true, customer: { select: { id: true, name: true, avatarUrl: true, mergedIntoId: true } } },
        }),
      ])
    : [[], [], [], []];
  const addressBy = new Map(addresses.map((a) => [a.buyerKey, a]));
  const snapKeys = new Map(snaps.map((s) => [s.buyerKey, palmstreetAddress(s)]));
  const orderSet = new Set(orderNames.map((o) => (o.username ?? "").toLowerCase()));
  const customerBy = new Map(identities.map((i) => [i.key.slice(3), i.customer]));

  return links.map((link) => {
    const key = link.buyerKey;
    const address = key ? addressBy.get(key) : undefined;
    const known = Boolean(key && (!key.startsWith("name:") || snapKeys.has(key) || orderSet.has(key.slice(5))));
    const review = Boolean(key && address && needsReview(address, pickAddress(address) as AddressInput, snapKeys.get(key) ?? null));
    const status: SubmissionStatus = !key
      ? "code"
      : address
        ? review
          ? "review"
          : "saved"
        : known
          ? "waiting"
          : "notfound";
    const customer = key ? customerBy.get(key) : undefined;
    const draft = link.draft as Record<string, unknown> | null;
    const summary = address
      ? line(address as unknown as Record<string, unknown>)
      : draft
        ? isExtrasDraft(draft)
          ? `tel. ${draft.phone} · col. ${draft.colonia}`
          : line(draft)
        : null;
    const prev = review && address?.previous && typeof address.previous === "object" ? line(address.previous as Record<string, unknown>) : null;
    return {
      id: link.id,
      typed: link.claimedUsername ?? "",
      at: (link.submittedAt ?? link.createdAt).toISOString(),
      kind: isExtrasDraft(draft) ? "extras" : "full",
      status,
      buyerKey: key,
      buyer:
        key && status !== "notfound"
          ? {
              username: link.username ?? link.claimedUsername ?? "",
              customerId: customer && !customer.mergedIntoId ? customer.id : null,
              name: customer?.name ?? null,
              avatarUrl: customer?.avatarUrl ?? null,
            }
          : null,
      summary,
      previous: prev || null,
    };
  });
}
