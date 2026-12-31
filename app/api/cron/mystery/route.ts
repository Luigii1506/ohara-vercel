export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { drawMysteryForOrders, returnVoidedMysteryDraws } from "@/lib/live-stream/mystery";
import { settleGiveaway } from "@/lib/giveaway";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * Cada minuto (red de seguridad del live 24/7, no depende de que la
 * extensión mande algo): saca carta a las compras que se quedaron sin sorteo
 * (un error de la base a la mitad) y regresa al pool las de órdenes
 * canceladas/reembolsadas. También sortea el giveaway de fichas que ya cerró si nadie lo tiene abierto. Si no hay nada pendiente son dos lecturas.
 */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const report: Record<string, unknown> = {};
  try {
    report.draws = await drawMysteryForOrders({ sandbox: false });
  } catch (error) {
    console.error("❌ mystery cron draw failed:", error);
    report.drawError = (error as Error).message;
  }
  try {
    report.returned = await returnVoidedMysteryDraws();
  } catch (error) {
    console.error("❌ mystery cron return failed:", error);
    report.returnError = (error as Error).message;
  }
  try {
    report.giveaway = await settleGiveaway();
  } catch (error) {
    console.error("❌ giveaway cron failed:", error);
    report.giveawayError = (error as Error).message;
  }
  if (report.draws || report.returned) await pushOverlayState().catch(() => {});
  return NextResponse.json({ success: !report.drawError && !report.returnError && !report.giveawayError, ...report });
}

export const GET = run;
export const POST = run;
