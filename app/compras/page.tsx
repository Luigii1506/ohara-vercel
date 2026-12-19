import type { Metadata } from "next";
import PurchasesClient from "@/components/purchases/PurchasesClient";

export const metadata: Metadata = {
  title: "Mis compras · Ohara TCG",
  description: "Las cartas que compraste en las carpetas de Ohara TCG: con tu cuenta o escribiendo tu usuario.",
  robots: { index: false, follow: false },
};

export default function ComprasPage() {
  return <PurchasesClient />;
}
