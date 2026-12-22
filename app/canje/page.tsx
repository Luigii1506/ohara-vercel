import type { Metadata } from "next";
import CanjeClient from "@/components/canje/CanjeClient";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Canje de Berries · Ohara TCG", "Redeem Berries · Ohara TCG"),
    description: tx(lang, "Cambia tus Berries de Ohara TCG por premios.", "Trade your Ohara TCG Berries for rewards."),
  };
}

export default function CanjePage() {
  return <CanjeClient />;
}
