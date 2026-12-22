import type { Metadata } from "next";
import PurchasesClient from "@/components/purchases/PurchasesClient";
import { tx } from "@/lib/i18n/lang";
import { getRequestLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Mis compras · Ohara TCG", "My purchases · Ohara TCG"),
    description: tx(
      lang,
      "Las cartas que compraste en las carpetas de Ohara TCG: con tu cuenta o escribiendo tu usuario.",
      "The cards you bought from Ohara TCG folders: with your account or by typing your username."
    ),
    robots: { index: false, follow: false },
  };
}

export default function ComprasPage() {
  return <PurchasesClient />;
}
