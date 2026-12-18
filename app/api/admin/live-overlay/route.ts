import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { getLiveOverlayState } from "@/lib/live-overlay/store";
import { getWordGameForOwner } from "@/lib/live-stream/wordGame";
import { isLiveOverlayTokenValid } from "@/lib/live-overlay/token";
import {
  executeLiveOverlayAction,
  type OverlayAction,
} from "@/lib/live-overlay/actions";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");

  const sessionToken = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!sessionToken?.email || sessionToken.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isLiveOverlayTokenValid(token)) {
    return NextResponse.json({ error: "Invalid overlay token" }, { status: 400 });
  }

  // «Adivina la palabra» con respuestas: solo para el panel (el estado del overlay no las trae).
  if (request.nextUrl.searchParams.get("wordGame") === "1") {
    return NextResponse.json({ ok: true, wordGame: await getWordGameForOwner(token!) });
  }

  return NextResponse.json({ ok: true, state: await getLiveOverlayState(token!) });
}

export async function POST(request: NextRequest) {
  const sessionToken = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!sessionToken?.email || sessionToken.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as OverlayAction;
  const token = body?.token;

  if (!isLiveOverlayTokenValid(token)) {
    return NextResponse.json({ error: "Invalid overlay token" }, { status: 400 });
  }

  return executeLiveOverlayAction(token!, body);
}
