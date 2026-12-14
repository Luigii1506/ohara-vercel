import { NextResponse } from "next/server";
import { listCustomers } from "@/lib/customers/profile";

/** Clientes (/studio/clientes): { customers, vips }. Solo ADMIN (middleware de /api/admin). */

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listCustomers());
}
