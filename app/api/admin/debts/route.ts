export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { DebtError, listDebts, setDebtPrice, setDebtStatus } from "@/lib/debts";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Studio → Pedidos → Deudas (solo ADMIN: middleware de /api/admin).
 *   GET
 *   POST { op: "price", id, amount: "1,500" | "" } · { op: "status", id, status }
 */
export async function GET() {
  try {
    return NextResponse.json({ debts: await listDebts() }, { headers: NO_STORE });
  } catch (error) {
    console.error("[admin/debts] GET", error);
    return NextResponse.json({ error: "No pudimos cargar las deudas" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) throw new DebtError("Falta la deuda.");
    if (body.op === "price") {
      return NextResponse.json({ ok: true, amountCents: await setDebtPrice(id, body.amount) }, { headers: NO_STORE });
    }
    if (body.op !== "status") throw new DebtError("Operación desconocida.");
    await setDebtStatus(id, body.status);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof DebtError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    }
    console.error("[admin/debts] POST", error);
    return NextResponse.json({ error: "No pudimos guardar el cambio" }, { status: 500, headers: NO_STORE });
  }
}
