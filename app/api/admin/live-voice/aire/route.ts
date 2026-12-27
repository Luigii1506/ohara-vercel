import { NextResponse } from "next/server";
import { gamesOnline } from "@/lib/chests/onair";
import { roomsSocketUrl, voiceToken } from "@/lib/chests/room";

/**
 * GET → { url, token, online }: a dónde manda Studio la voz del dueño para que la oigan en los juegos (components/live-voice/useAire.ts).
 * Solo ADMIN (middleware). Fuera del live no se manda nada, salvo que lo esté probando.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const url = roomsSocketUrl();
  return NextResponse.json({ url, token: url ? voiceToken() : null, online: await gamesOnline() }, { headers: { "Cache-Control": "no-store" } });
}
