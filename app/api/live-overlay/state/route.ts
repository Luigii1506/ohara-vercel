import { NextRequest, NextResponse } from "next/server";
import { applyLiveOverlayBattleAutoFire, getLiveOverlayState } from "@/lib/live-overlay/store";
import { isLiveOverlayTokenValid } from "@/lib/live-overlay/token";
import { rescheduleMissedReveals } from "@/lib/live-stream/mystery";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const since = request.nextUrl.searchParams.get("since");

  if (!isLiveOverlayTokenValid(token)) {
    return NextResponse.json({ error: "Invalid overlay token" }, { status: 401 });
  }

  // Overlay principal (OBS, no una vista previa en iframe): deja su latido y
  // vuelve a poner en fila los mystery packs que nadie vio (estaba cerrado o
  // sin internet). Nunca tumba la respuesta.
  if (request.nextUrl.searchParams.get("main") === "1") {
    await Promise.all([
      rescheduleMissedReveals(token!.endsWith("-sandbox")),
      prisma.liveOverlayState.updateMany({
        where: { token: token!, OR: [{ mainSeenAt: null }, { mainSeenAt: { lt: new Date(Date.now() - 30_000) } }] },
        data: { mainSeenAt: new Date() },
      }),
    ]).catch((error) => console.error("[overlay] main tick failed:", error));
  }

  let state = await getLiveOverlayState(token!);
  // Auto-ataque real de la Team Battle: este endpoint ya se pide cada
  // 1-2.5s desde cualquier overlay abierto durante una ronda activa, así que
  // lo reusamos como "tick" en vez de agregar un cron o tocar el Worker de
  // Cloudflare. No-op instantáneo (una lectura barata) si no hay ronda activa
  // o si todavía no toca disparar según el cooldown.
  if (state.battle.active) {
    state = await applyLiveOverlayBattleAutoFire(token!);
  }

  // Polling condicional: si el overlay ya tiene la última versión, respondemos
  // vacío (sin re-enviar el estado). Ahorra payload en cada tick.
  if (since && since === state.updatedAt) {
    return NextResponse.json({ ok: true, changed: false, serverNow: Date.now() }, { status: 200 });
  }

  // serverNow: el overlay corrige su reloj con el del servidor (los revelados
  // tienen hora exacta; una compu con el reloj mal no debe saltárselos).
  return NextResponse.json({ ok: true, changed: true, state, serverNow: Date.now() }, { status: 200 });
}
