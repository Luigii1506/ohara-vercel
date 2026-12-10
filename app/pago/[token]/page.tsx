import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCheckout } from "@/lib/lists/checkout";
import PagoClient from "./PagoClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pago de tus cartas · Ohara TCG",
  robots: { index: false, follow: false },
};

/** Link de pago de los apartados de un comprador (ver lib/lists/checkout.ts). */
export default async function PagoPage({ params }: { params: { token: string } }) {
  const checkout = await getPublicCheckout(params.token);
  if (!checkout) notFound();
  return <PagoClient initial={checkout} />;
}
