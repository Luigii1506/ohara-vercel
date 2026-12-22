import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCheckout } from "@/lib/lists/checkout";
import PagoClient from "./PagoClient";
import { tx } from "@/lib/i18n/lang";
import { getRequestLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Pago de tus cartas · Ohara TCG", "Pay for your cards · Ohara TCG"),
    robots: { index: false, follow: false },
  };
}

/** Link de pago del carrito de una carpeta (ver lib/lists/checkout.ts). */
export default async function PagoPage({ params }: { params: { token: string } }) {
  const checkout = await getPublicCheckout(params.token);
  if (!checkout) notFound();
  return <PagoClient initial={checkout} />;
}
