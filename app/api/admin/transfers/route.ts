export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import {
  TransferError,
  listTransfersForOwner,
  setTransferOwnerNote,
  setTransferStatus,
} from "@/lib/transfers";
import type { TransferStatus } from "@/lib/transfers/types";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Studio → Pedidos → Intercambios (solo ADMIN: middleware de /api/admin).
 *   GET ?days=30|90|365|all
 *   POST { op: "status", id, status } · { op: "note", id, note }
 */
export async function GET(request: NextRequest) {
  try {
    const raw = request.nextUrl.searchParams.get("days");
    const days = raw === "all" ? null : Math.max(1, Math.min(3650, Number(raw) || 90));
    const transfers = await listTransfersForOwner({ days });
    return NextResponse.json({ transfers }, { headers: NO_STORE });
  } catch (error) {
    console.error("[admin/transfers] GET", error);
    return NextResponse.json({ error: "No pudimos cargar los intercambios" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) throw new TransferError("Falta el intercambio.");
    if (body.op === "status") await setTransferStatus(id, String(body.status) as TransferStatus);
    else if (body.op === "note") await setTransferOwnerNote(id, body.note);
    else throw new TransferError("Operación desconocida.");
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof TransferError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    }
    console.error("[admin/transfers] POST", error);
    return NextResponse.json({ error: "No pudimos guardar el cambio" }, { status: 500, headers: NO_STORE });
  }
}
