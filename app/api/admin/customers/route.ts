import { NextRequest, NextResponse } from "next/server";
import { resolveCustomerRef } from "@/lib/customers";
import { listCustomers, searchCustomersList } from "@/lib/customers/profile";
import { searchPeople } from "@/lib/customers/search";

/**
 * Clientes (/studio/clientes). Solo ADMIN.
 *   GET                    → { customers, vips }
 *   GET ?mode=search       → { customers } lista ligera completa (unir clientes)
 *   GET ?mode=find&q=…     → { people } quien se llama así hoy o se llamaba antes, al momento (lib/customers/search.ts)
 *   POST { key, name }     → { customerId } de una cuenta encontrada; la crea si solo había entrado al live
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode");
  if (mode === "find") return NextResponse.json({ people: await searchPeople(request.nextUrl.searchParams.get("q") ?? "") });
  if (mode === "search") return NextResponse.json(await searchCustomersList());
  return NextResponse.json(await listCustomers());
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { key?: unknown; name?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  const customerId = await resolveCustomerRef(key, typeof body?.name === "string" ? body.name : null);
  if (!customerId) return NextResponse.json({ error: "No encontré esa cuenta" }, { status: 400 });
  return NextResponse.json({ customerId });
}
