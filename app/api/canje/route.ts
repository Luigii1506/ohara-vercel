export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import prisma from "@/lib/prisma";
import { berryStatement, hasAddress, palmstreetAccounts } from "@/lib/berries";
import { listRewards, redemptionsOf } from "@/lib/berries/rewards";
import { tx } from "@/lib/i18n/lang";
import { langFromRequest } from "@/lib/i18n/server";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * /canje — la tienda de Berries. Público: los premios. Con sesión: además mi saldo, si ya vinculé Palmstreet,
 * si ya tengo dirección y mis canjes. Canjear = POST /api/perfil { op: "redeem" }.
 */
export async function GET(request: Request) {
  try {
    const rewards = (await listRewards()).map(({ redeemed: _r, active: _a, sortOrder: _s, ...reward }) => reward);
    const auth = await getAuthenticatedUser();
    if (!auth.success || !auth.user) return NextResponse.json({ rewards, me: null }, { headers: NO_STORE });

    const own = await prisma.customerIdentity.findUnique({ where: { key: `u:${auth.user.id}` }, select: { customerId: true } });
    if (!own) {
      return NextResponse.json({ rewards, me: { balance: 0, pending: 0, linked: false, address: false, redemptions: [] } }, { headers: NO_STORE });
    }
    const identities = await prisma.customerIdentity.findMany({
      where: { customerId: own.customerId, key: { startsWith: "ps:" } },
      select: { key: true, label: true },
    });
    const ps = palmstreetAccounts(identities);
    const [statement, address, redemptions] = await Promise.all([
      berryStatement(own.customerId, new Date(), 1),
      identities.length ? hasAddress(ps) : Promise.resolve(false),
      redemptionsOf(own.customerId),
    ]);
    return NextResponse.json(
      {
        rewards,
        me: { balance: statement.balance, pending: statement.pending, linked: identities.length > 0, address, redemptions },
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("[canje]", error);
    return NextResponse.json(
      { error: tx(langFromRequest(request), "No pudimos cargar los premios", "We couldn't load the rewards") },
      { status: 500, headers: NO_STORE },
    );
  }
}
