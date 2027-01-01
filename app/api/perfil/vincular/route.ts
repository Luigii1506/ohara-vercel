export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { linkStatusOf } from "@/lib/profile/link";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** GET → ¿ya vinculó su Palmstreet? (banner «Juega con Ohara» de /card-list). Vincular sigue en POST /api/perfil. */
export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return NextResponse.json({ error: "Inicia sesión" }, { status: 401, headers: NO_STORE });
  try {
    return NextResponse.json(await linkStatusOf(auth.user.id as number), { headers: NO_STORE });
  } catch (error) {
    console.error("[perfil/vincular]", error);
    return NextResponse.json({ error: "No se pudo" }, { status: 500, headers: NO_STORE });
  }
}
