export const dynamic = "force-dynamic";
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { archiveStep } from "@/lib/live-stream/recordingArchive";

/**
 * Cada 5 min: respalda en R2 la repetición de un live (Palmstreet la borra a
 * los ~71 días). ~4 min de copia por corrida; lo que falte sigue en la próxima.
 * Ver lib/live-stream/recordingArchive.ts.
 */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const report = await archiveStep({ budgetMs: 230_000 });
    return NextResponse.json({ success: true, ...report });
  } catch (error) {
    console.error("❌ live-recordings archive failed:", error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
