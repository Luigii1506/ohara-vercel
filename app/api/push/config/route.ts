export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getPushSettings } from "@/lib/push/settings";

/** GET → lo que la página necesita saber para ofrecer «¿Te avisamos?» (público; se guarda 5 min en el CDN). */
export async function GET() {
  const settings = await getPushSettings();
  return NextResponse.json(
    { prompt: settings.prompt },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } },
  );
}
