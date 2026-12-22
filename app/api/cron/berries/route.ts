export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { syncRecentPurchaseBerries } from "@/lib/berries/autoSync";

/**
 * Cada 5 min: las compras nuevas (live, Mystery, carpetas) de quien tiene cuenta en la web se vuelven Berries «en
 * camino» sin esperar a que abra su perfil (ver lib/berries/autoSync.ts). Si no hay compras nuevas, solo lee.
 */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await syncRecentPurchaseBerries();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("❌ berries cron failed:", error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
