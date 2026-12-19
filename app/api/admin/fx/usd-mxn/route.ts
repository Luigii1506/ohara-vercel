export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";

/** Tipo de cambio USD → MXN del día (para «Automático» al crear/editar una carpeta). Solo ADMIN (middleware). */
export async function GET() {
  try {
    return NextResponse.json(await getUsdMxnRate());
  } catch {
    return NextResponse.json({ error: "No se pudo obtener el tipo de cambio" }, { status: 503 });
  }
}
