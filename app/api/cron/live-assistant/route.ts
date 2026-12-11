export const dynamic = "force-dynamic";
export const maxDuration = 120;

import { NextRequest, NextResponse } from "next/server";
import { runLiveAssistant } from "@/lib/live-assistant/run";

/**
 * Cada minuto: pone al día la memoria del asistente del live (resumen en
 * vivo, perfiles, pasada final de lives terminados). Ver lib/live-assistant/run.ts.
 */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    // Corre cada minuto: ~50 s de trabajo y lo que falte sigue en la próxima.
    const report = await runLiveAssistant({ budgetMs: 50_000 });
    return NextResponse.json({ success: true, ...report });
  } catch (error) {
    console.error("❌ live-assistant cron failed:", error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
