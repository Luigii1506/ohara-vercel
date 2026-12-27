import { NextRequest, NextResponse } from "next/server";
import { confirmFromChat, parseShippingCode } from "@/lib/shipping/links";
import prisma from "@/lib/prisma";
import { voidCancelledPlays } from "@/lib/chests/fichas";
import { queueChanged, syncSala } from "@/lib/chests/sala";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { getLiveOverlayState } from "@/lib/live-overlay/store";
import { broadcastLiveOverlayState } from "@/lib/live-overlay/broadcast";
import { LIVE_SANDBOX_LIVE_ID, isLiveSandbox } from "@/lib/live-stream/sandbox";
import { applyDuelChatTargets, fillDuelSeats } from "@/lib/live-stream/duel";
import { fighterOf, isDuelSide } from "@/lib/live-overlay/duel";
import { drawMysteryForOrders, receivingMysteryPool, resetSandboxMysteryDraws } from "@/lib/live-stream/mystery";

/**
 * Sandbox local (ver lib/live-stream/sandbox.ts): órdenes de prueba en el live
 * `sandbox-local` y chat simulado. Solo responde con LIVE_SANDBOX=1 en `next dev`.
 *
 *   GET                                   → órdenes de prueba
 *   POST { op: "add", count?, product?, username?, mystery? }   compras de prueba
 *        (mystery: true = producto del pool de mystery activo; saca carta de verdad
 *        del pool y se revela en el overlay de prueba; «Borrar todas» la regresa)
 *   POST { op: "chat", side?: "a"|"b", username?, text }  mensaje de chat simulado
 *   POST { op: "clear" }                  borra las órdenes de prueba (y regresa sus cartas de mystery)
 */

export const dynamic = "force-dynamic";

const PLATFORM = "palmstreet";
const NAMES = [
  "luffy_fan", "zoro_sensei", "nami_money", "sanji_cook", "usopp_king", "chopper_md",
  "robin_reads", "franky_super", "brook_yohoho", "jinbe_wave", "law_room", "ace_fire",
  "shanks_red", "buggy_clown", "hancock_love", "yamato_oni", "kid_magnet", "smoker_g5",
];
const PRODUCTS = ["Sobre OP12", "Sobre OP11", "Sobre EB02", "Sobre OP10"];

const disabled = () => NextResponse.json({ error: "Sandbox apagado: pon LIVE_SANDBOX=1 en .env.local (solo local)" }, { status: 404 });

const listOrders = () =>
  prisma.liveStreamOrder.findMany({
    where: { platform: PLATFORM, liveId: LIVE_SANDBOX_LIVE_ID },
    orderBy: { id: "asc" },
    select: { id: true, username: true, productName: true, quantity: true, status: true, createdAt: true },
  });

async function refreshOverlay(token: string) {
  const state = await getLiveOverlayState(token);
  await broadcastLiveOverlayState(token, state).catch(() => {});
}

export async function GET() {
  if (!isLiveSandbox()) return disabled();
  return NextResponse.json({ ok: true, liveId: LIVE_SANDBOX_LIVE_ID, token: getLiveOverlayToken(), orders: await listOrders() });
}

export async function POST(request: NextRequest) {
  if (!isLiveSandbox()) return disabled();
  const token = getLiveOverlayToken();
  if (!token) return NextResponse.json({ error: "Falta LIVE_OVERLAY_TOKEN" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  switch (body.op) {
    case "add": {
      const count = Math.min(20, Math.max(1, Math.trunc(Number(body.count ?? 1)) || 1));
      const existing = await prisma.liveStreamOrder.count({ where: { platform: PLATFORM, liveId: LIVE_SANDBOX_LIVE_ID } });
      let product = typeof body.product === "string" && body.product.trim() ? body.product.trim() : null;
      if (body.mystery === true) {
        const pool = await receivingMysteryPool();
        if (!pool) return NextResponse.json({ error: "No hay pool de mystery activo (actívalo en /studio/mystery)" }, { status: 409 });
        product = pool.productMatch;
      }
      const quantity = Math.min(5, Math.max(1, Math.trunc(Number(body.quantity ?? 1)) || 1));
      const custom = typeof body.username === "string" ? body.username.trim().replace(/^@+/, "") : "";
      for (let i = 0; i < count; i += 1) {
        const n = existing + i;
        const username = custom || `${NAMES[n % NAMES.length]}${n >= NAMES.length ? Math.floor(n / NAMES.length) + 1 : ""}`;
        await prisma.liveStreamOrder.create({
          data: {
            platform: PLATFORM,
            liveId: LIVE_SANDBOX_LIVE_ID,
            username,
            userId: `sandbox-${username.toLowerCase()}`,
            avatarUrl: null,
            productName: product ?? PRODUCTS[n % PRODUCTS.length],
            quantity,
            origin: "manual",
            note: "sandbox",
          },
        });
      }
      await fillDuelSeats(token);
      await drawMysteryForOrders({ sandbox: true });
      await queueChanged();
      break;
    }
    case "chat": {
      const text = String(body.text ?? "").trim();
      if (!text) return NextResponse.json({ error: "Falta el texto" }, { status: 400 });
      let username = typeof body.username === "string" ? body.username.trim().replace(/^@+/, "") : "";
      let userId: string | null = username ? `sandbox-${username.toLowerCase()}` : null;
      if (isDuelSide(body.side)) {
        const state = await getLiveOverlayState(token);
        const fighter = state.duel ? fighterOf(state.duel, body.side) : null;
        if (!fighter) return NextResponse.json({ error: "Ese lado no tiene peleador" }, { status: 409 });
        username = fighter.username;
        userId = fighter.userId;
      }
      if (!username) return NextResponse.json({ error: "Falta quién escribe" }, { status: 400 });
      // "!envio 1234" confirma una dirección del formulario abierto (/envio), como en el live real.
      const shippingCode = parseShippingCode(text);
      if (shippingCode) {
        const confirmed = await confirmFromChat(PLATFORM, { userId, username }, shippingCode);
        return NextResponse.json({ ok: true, shippingConfirmed: confirmed, orders: await listOrders() });
      }
      await applyDuelChatTargets(token, [{ userId, username, text }]);
      break;
    }
    case "clear": {
      await resetSandboxMysteryDraws();
      await prisma.liveStreamOrder.deleteMany({ where: { platform: PLATFORM, liveId: LIVE_SANDBOX_LIVE_ID } });
      await voidCancelledPlays();
      await syncSala();
      break;
    }
    default:
      return NextResponse.json({ error: "op: add | chat | clear" }, { status: 400 });
  }

  await refreshOverlay(token);
  return NextResponse.json({ ok: true, orders: await listOrders() });
}
