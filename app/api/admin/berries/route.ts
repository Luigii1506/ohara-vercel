export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { BerryError, ownerBerryHistory } from "@/lib/berries";
import {
  adjustBerries,
  berryBalances,
  cancelRedemption,
  deleteReward,
  listRewards,
  ownerRedemptions,
  saveReward,
  setRewardActive,
} from "@/lib/berries/rewards";
import { approveLinkRequest, LinkError, ownerLinkedAccounts, ownerLinkRequests, rejectLinkRequest } from "@/lib/profile/link";

/**
 * Studio → Berries (solo ADMIN, lo cuida middleware.ts).
 *   GET ?view=redemptions | rewards | balances | links | linked | history&customerId=N
 *   POST op: save_reward | toggle_reward | delete_reward | cancel_redemption | adjust | link_approve | link_reject
 */

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: unknown) => {
  if (error instanceof BerryError || error instanceof LinkError) return NextResponse.json({ error: error.message }, { status: 409, headers: NO_STORE });
  console.error("[admin/berries]", error);
  return NextResponse.json({ error: "Algo falló" }, { status: 500, headers: NO_STORE });
};

export async function GET(request: NextRequest) {
  try {
    const view = request.nextUrl.searchParams.get("view");
    if (view === "rewards") return NextResponse.json({ rewards: await listRewards({ all: true }) }, { headers: NO_STORE });
    if (view === "balances") return NextResponse.json(await berryBalances(), { headers: NO_STORE });
    if (view === "links") return NextResponse.json({ requests: await ownerLinkRequests() }, { headers: NO_STORE });
    if (view === "history") {
      const customerId = Math.floor(Number(request.nextUrl.searchParams.get("customerId")));
      if (!Number.isInteger(customerId) || customerId <= 0) return NextResponse.json({ error: "Falta el cliente" }, { status: 400, headers: NO_STORE });
      return NextResponse.json(await ownerBerryHistory(customerId), { headers: NO_STORE });
    }
    if (view === "linked") return NextResponse.json({ accounts: await ownerLinkedAccounts() }, { headers: NO_STORE });
    return NextResponse.json({ redemptions: await ownerRedemptions(180) }, { headers: NO_STORE });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = Math.floor(Number(body.id));
    switch (body.op) {
      case "save_reward":
        return NextResponse.json({ ok: true, reward: await saveReward(body) }, { headers: NO_STORE });
      case "toggle_reward":
        await setRewardActive(id, Boolean(body.active));
        return NextResponse.json({ ok: true }, { headers: NO_STORE });
      case "delete_reward":
        await deleteReward(id);
        return NextResponse.json({ ok: true }, { headers: NO_STORE });
      case "cancel_redemption":
        return NextResponse.json(await cancelRedemption(id, body.reason), { headers: NO_STORE });
      case "adjust":
        return NextResponse.json(await adjustBerries(Math.floor(Number(body.customerId)), body.amount, body.reason), { headers: NO_STORE });
      case "link_approve":
        return NextResponse.json({ ok: true, ...(await approveLinkRequest(id)) }, { headers: NO_STORE });
      case "link_reject":
        await rejectLinkRequest(id);
        return NextResponse.json({ ok: true }, { headers: NO_STORE });
      default:
        return NextResponse.json({ error: "Operación desconocida" }, { status: 400, headers: NO_STORE });
    }
  } catch (error) {
    return fail(error);
  }
}
