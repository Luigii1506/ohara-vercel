export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { mpAccounts, storedMpAccount } from "@/lib/payments/mercadopago";

/**
 * Cuentas de Mercado Pago configuradas en Vercel (para elegir cuál recibe el
 * dinero de cada carpeta). Solo ADMIN (middleware). NUNCA manda tokens ni claves:
 * solo la llave, el nombre y si está lista.
 */
export async function GET() {
  return NextResponse.json({
    accounts: mpAccounts().map((account) => ({
      key: account.key,
      /** Lo que se guarda en la carpeta (null = la principal). */
      value: storedMpAccount(account.key),
      label: account.label,
      ready: Boolean(account.token),
      webhookSecret: Boolean(account.secret),
    })),
  });
}
