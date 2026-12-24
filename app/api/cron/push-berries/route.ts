export const dynamic = "force-dynamic";
export const maxDuration = 120;

import { NextRequest, NextResponse } from "next/server";
import { runBerryReminders } from "@/lib/push/berriesReminder";

/** Cada hora: notificación «Tienes Berries por reclamar» a quien le toca según su hora (lib/push/berriesReminder.ts). */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ success: true, ...(await runBerryReminders()) });
  } catch (error) {
    console.error("❌ push-berries cron failed:", error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
