export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { pendingRewardsFor } from "@/lib/berries/pending";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** GET → Berries que la persona ya ganó y le falta reclamar en /perfil (punto dorado del menú, lib/berries/pending.ts). */
export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return NextResponse.json({ error: "Inicia sesión" }, { status: 401, headers: NO_STORE });
  try {
    return NextResponse.json(await pendingRewardsFor(auth.user.id as number), { headers: NO_STORE });
  } catch (error) {
    console.error("[perfil/pendientes]", error);
    return NextResponse.json({ error: "No se pudo" }, { status: 500, headers: NO_STORE });
  }
}
