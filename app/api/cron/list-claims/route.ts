export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { expireClaims } from "@/lib/lists/claims";

/**
 * Cada 10 min: suelta los carritos que vencieron sin pagarse (y lo que quedara
 * apartado o en espera: ya no hay apartados). También pasa al abrir la carpeta;
 * esto cubre las que nadie está viendo. Si no hay nada vencido es una lectura.
 */
async function run(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const expired = await expireClaims();
    return NextResponse.json({ success: true, expired });
  } catch (error) {
    console.error("❌ list-claims cron failed:", error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
