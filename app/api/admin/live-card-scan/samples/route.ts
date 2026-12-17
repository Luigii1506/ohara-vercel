export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { scanSampleStats, updateScanSample } from "@/lib/cards/scanIndex";

/**
 * Lecturas del escáner para medir la huella contra Claude (`CardScanSample`).
 *  GET  → { total, withEmbed, embedOk, llmOk } de lo que el dueño revisó (30 días).
 *  POST { id, llmCardId?, llmMs?, embedTop?, embedModel?, embedMs?, finalCardId?, verdict? }
 */
export async function GET() {
  return NextResponse.json(await scanSampleStats(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  try {
    await updateScanSample(id, body);
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "No se pudo guardar" }, { status: 400 });
  }
}
