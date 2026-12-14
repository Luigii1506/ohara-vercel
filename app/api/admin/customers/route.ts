import { NextResponse } from "next/server";
import { listCustomers } from "@/lib/customers/profile";

/** Clientes (/studio/clientes). Solo ADMIN (middleware de /api/admin). */

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ customers: await listCustomers() });
}
