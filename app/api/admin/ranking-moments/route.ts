export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { RankMomentError, getRankMomentsPanel, saveRankMomentConfig, testRankMoment } from "@/lib/ranking/momentsServer";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Studio → Ranking (solo ADMIN: middleware de /api/admin). Ver lib/ranking/momentsServer.ts.
 *   GET → reglas, quién ocupa cada lugar (y si está en el live), carrera de la semana, historial.
 *   POST { op: "config", config } (se guarda solo) · { op: "test", seat, trigger, target: "preview" | "obs", config? }
 */
export async function GET() {
  try {
    return NextResponse.json(await getRankMomentsPanel(), { headers: NO_STORE });
  } catch (error) {
    console.error("[admin/ranking-moments] GET", error);
    return NextResponse.json({ error: "No pudimos cargar el ranking" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.op === "config") {
      const config = await saveRankMomentConfig(body.config);
      return NextResponse.json({ ok: true, config }, { headers: NO_STORE });
    }
    if (body.op === "test") {
      const moment = await testRankMoment({ seat: body.seat, trigger: body.trigger, target: body.target, config: body.config });
      return NextResponse.json({ ok: true, moment }, { headers: NO_STORE });
    }
    throw new RankMomentError("Operación desconocida");
  } catch (error) {
    if (error instanceof RankMomentError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    }
    console.error("[admin/ranking-moments] POST", error);
    return NextResponse.json({ error: "No pudimos guardar el cambio" }, { status: 500, headers: NO_STORE });
  }
}
