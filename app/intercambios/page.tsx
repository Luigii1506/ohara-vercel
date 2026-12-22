import type { Metadata } from "next";
import TransfersClient from "@/components/transfers/TransfersClient";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Intercambios · Ohara TCG", "Trades · Ohara TCG"),
    description: tx(
      lang,
      "Dale cartas a otra persona del live de Ohara TCG: elige las cartas y a quién.",
      "Give cards to someone else from the Ohara TCG live: pick the cards and who gets them.",
    ),
    robots: { index: false, follow: false },
  };
}

export default function IntercambiosPage() {
  return <TransfersClient />;
}
