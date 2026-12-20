import { NextResponse } from "next/server";
import { loadMasterSetFolders } from "@/lib/tienda/masterSets";

export const dynamic = "force-dynamic";

/** Carpetas Master Set para el interruptor de /tienda (solo ADMIN: middleware de /api/admin). */
export async function GET() {
  try {
    return NextResponse.json({ folders: await loadMasterSetFolders() });
  } catch (error) {
    console.error("[tienda] master sets:", error);
    return NextResponse.json({ error: "No se pudieron cargar" }, { status: 500 });
  }
}
