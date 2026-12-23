export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { getMyProfile, setProfileAvatar } from "@/lib/profile";
import { timeZoneOf } from "@/lib/time/requestZone";
import { cancelLink, LinkError, previewLink, startLink, type WebUser } from "@/lib/profile/link";
import { BerryError, claimAddress, claimDaily, claimLinkBonus, claimLiveBerries, palmstreetAccounts, primaryKeyOf } from "@/lib/berries";
import prisma from "@/lib/prisma";
import { rateLimited } from "@/lib/shipping/rateLimit";
import { redeemReward } from "@/lib/berries/rewards";
import { langFromRequest } from "@/lib/i18n/server";
import { profileMessage } from "@/lib/profile/i18n";
import type { Lang } from "@/lib/i18n/lang";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * /perfil — mi perfil y mis Berries (SOLO con sesión: cada quien ve lo suyo).
 *   GET                       → perfil completo (sincroniza Berries de compras y lives al leer)
 *   POST op: find {username}  → ¿existe ese usuario de Palmstreet? (foto para confirmar; con freno)
 *        op: link {username}  → código «!cuenta 123456» para escribir en el live
 *        op: link_cancel
 *        op: daily | address | link_bonus | lives  → reclamar Berries (todo se reclama, nada llega solo salvo compras)
 *        op: avatar {source: google | palmstreet}
 *        op: redeem {rewardId}    → canjear un premio de /canje
 */

async function webUser(): Promise<WebUser | null> {
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return null;
  return { id: auth.user.id as number, name: auth.user.name ?? null, image: auth.user.image ?? null };
}

const unauthorized = (lang: Lang) => NextResponse.json({ error: profileMessage(lang, "Inicia sesión") }, { status: 401, headers: NO_STORE });

export async function GET(request: NextRequest) {
  const lang = langFromRequest(request);
  const user = await webUser();
  if (!user) return unauthorized(lang);
  try {
    return NextResponse.json({ profile: await getMyProfile(user, timeZoneOf(request)) }, { headers: NO_STORE });
  } catch (error) {
    console.error("[perfil]", error);
    return NextResponse.json({ error: profileMessage(lang, "No pudimos cargar tu perfil") }, { status: 500, headers: NO_STORE });
  }
}

/** Palmstreet vinculada de esta cuenta web (para reclamar). */
async function linkedAccounts(userId: number) {
  const own = await prisma.customerIdentity.findUnique({ where: { key: `u:${userId}` }, select: { customerId: true } });
  if (!own) return null;
  const identities = await prisma.customerIdentity.findMany({
    where: { customerId: own.customerId, key: { startsWith: "ps:" } },
    select: { key: true, label: true },
  });
  const ps = palmstreetAccounts(identities);
  const primary = primaryKeyOf(ps);
  const username = identities.find((i) => i.key === `ps:${primary}`)?.label?.replace(/^@+/, "") ?? "";
  return primary ? { customerId: own.customerId, ps, primary, username } : null;
}

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const user = await webUser();
  if (!user) return unauthorized(lang);
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: profileMessage(lang, "Petición inválida") }, { status: 400, headers: NO_STORE });
  }
  const op = String(body.op ?? "");
  const username = typeof body.username === "string" ? body.username : "";
  try {
    switch (op) {
      case "find": {
        if (rateLimited(`perfil-find:${user.id}`, 20, 60_000)) {
          return NextResponse.json({ error: profileMessage(lang, "Muchas búsquedas seguidas: espera un minuto.") }, { status: 429, headers: NO_STORE });
        }
        return NextResponse.json({ match: await previewLink(user.id, username) }, { headers: NO_STORE });
      }
      case "link": {
        if (rateLimited(`perfil-link:${user.id}`, 6, 60_000)) {
          return NextResponse.json({ error: profileMessage(lang, "Espera un minuto antes de pedir otro código.") }, { status: 429, headers: NO_STORE });
        }
        const pending = await startLink(user, username);
        return NextResponse.json({ ok: true, code: pending.code }, { headers: NO_STORE });
      }
      case "link_cancel":
        await cancelLink(user.id);
        return NextResponse.json({ ok: true }, { headers: NO_STORE });
      // Todo lo que no es compra se reclama tocando aquí (dueño 2026-12-21).
      case "daily":
      case "address":
      case "link_bonus":
      case "lives": {
        const linked = await linkedAccounts(user.id);
        if (!linked) throw new BerryError("Primero vincula tu cuenta de Palmstreet.");
        const result =
          op === "daily"
            ? await claimDaily(linked.customerId, linked.primary, new Date(), timeZoneOf(request))
            : op === "address"
              ? await claimAddress(linked.customerId, linked.ps)
              : op === "link_bonus"
                ? await claimLinkBonus(linked.customerId, linked.ps, linked.username)
                : await claimLiveBerries(linked.customerId, linked.ps, timeZoneOf(request));
        return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
      }
      case "redeem": {
        const linked = await linkedAccounts(user.id);
        if (!linked) throw new BerryError("Vincula tu cuenta de Palmstreet para canjear (así sabemos a quién mandárselo).");
        const rewardId = Math.floor(Number(body.rewardId));
        if (!Number.isFinite(rewardId) || rewardId <= 0) throw new BerryError("Elige un premio");
        const result = await redeemReward({ customerId: linked.customerId, buyerKey: `ps:${linked.primary}`, userId: user.id, rewardId });
        return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
      }
      case "avatar":
        return NextResponse.json({ ok: true, avatarUrl: await setProfileAvatar(user, body.source) }, { headers: NO_STORE });
      default:
        return NextResponse.json({ error: profileMessage(lang, "Operación desconocida") }, { status: 400, headers: NO_STORE });
    }
  } catch (error) {
    if (error instanceof LinkError || error instanceof BerryError) {
      return NextResponse.json({ error: profileMessage(lang, error.message) }, { status: 409, headers: NO_STORE });
    }
    console.error("[perfil] POST", op, error);
    return NextResponse.json({ error: profileMessage(lang, "Algo falló. Intenta otra vez.") }, { status: 500, headers: NO_STORE });
  }
}
