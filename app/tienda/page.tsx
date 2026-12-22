import type { Metadata } from "next";
import TiendaClient from "@/components/tienda/TiendaClient";
import { getTiendaData } from "@/lib/tienda/hub";
import { tx } from "@/lib/i18n/lang";
import { getRequestLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  const title = tx(lang, "Tienda · Ohara TCG", "Shop · Ohara TCG");
  return {
    title,
    description: tx(
      lang,
      "Todo Ohara TCG en un solo lugar: el live en Palmstreet, carpetas a la venta, Mystery Pack, tus compras y tu dirección de envío.",
      "All of Ohara TCG in one place: the live on Palmstreet, folders for sale, Mystery Pack, your purchases and your shipping address."
    ),
    openGraph: {
      title,
      description: tx(
        lang,
        "El live, las carpetas a la venta, el Mystery Pack, tus compras y tu envío. Todo en un link.",
        "The live, folders for sale, the Mystery Pack, your purchases and your shipping. All in one link."
      ),
    },
  };
}

/** Link de la tienda en Palmstreet (Vercel: PALMSTREET_STORE_URL). Sin él, el botón dice cómo buscarnos. */
const palmstreetUrl = () => {
  const url = process.env.PALMSTREET_STORE_URL?.trim();
  return url && /^https:\/\/[^\s]+$/.test(url) ? url : null;
};

export default async function TiendaPage() {
  const data = await getTiendaData();
  return <TiendaClient data={data} palmstreetUrl={palmstreetUrl()} />;
}
