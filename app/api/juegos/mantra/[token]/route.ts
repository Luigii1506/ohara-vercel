import { NextRequest, NextResponse } from "next/server";
import { mantraArt } from "@/lib/chests/mantra";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Los dibujos de una carta de «El Mantra de Enel», cifrados (público: sin las llaves, que suelta la sala, no dicen nada). */
export async function GET(_request: NextRequest, { params }: { params: { token: string } }) {
  try {
    const data = await mantraArt(params.token);
    if (!data) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(data), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable" } });
  } catch (error) {
    console.error("[juegos] mantra", error);
    return new NextResponse(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
