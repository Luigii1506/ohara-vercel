import { NextRequest, NextResponse } from "next/server";
import { listCustomers, searchCustomersList } from "@/lib/customers/profile";

/** Clientes (/studio/clientes): { customers, vips }. ?mode=search = lista ligera para buscadores. Solo ADMIN. */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("mode") === "search") {
    return NextResponse.json(await searchCustomersList());
  }
  return NextResponse.json(await listCustomers());
}
