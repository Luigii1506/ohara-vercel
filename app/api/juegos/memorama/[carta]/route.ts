import { NextRequest, NextResponse } from "next/server";
import { memoramaArt } from "@/lib/chests/memorama";

export const runtime = "nodejs";
export const maxDuration = 30;

/** El dibujo recortado de una carta para «Los recuerdos de Pudding» (público, guardado en el CDN). */
export async function GET(_request: NextRequest, { params }: { params: { carta: string } }) {
  try {
    const data = await memoramaArt(params.carta);
    if (!data) return new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, s-maxage=3600" } });
    return new NextResponse(new Uint8Array(data), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=604800, s-maxage=31536000, immutable" } });
  } catch (error) {
    console.error("[juegos] memorama", error);
    return new NextResponse(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
