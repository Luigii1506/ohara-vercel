import type { Metadata } from "next";
import TiendaClient from "@/components/tienda/TiendaClient";
import { getTiendaData } from "@/lib/tienda/hub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tienda · Ohara TCG",
  description: "Todo Ohara TCG en un solo lugar: el live en Palmstreet, carpetas a la venta, Mystery Pack, tus compras y tu dirección de envío.",
  openGraph: {
    title: "Tienda · Ohara TCG",
    description: "El live, las carpetas a la venta, el Mystery Pack, tus compras y tu envío. Todo en un link.",
  },
};

/** Link de la tienda en Palmstreet (Vercel: PALMSTREET_STORE_URL). Sin él, el botón dice cómo buscarnos. */
const palmstreetUrl = () => {
  const url = process.env.PALMSTREET_STORE_URL?.trim();
  return url && /^https:\/\/[^\s]+$/.test(url) ? url : null;
};

export default async function TiendaPage() {
  const data = await getTiendaData();
  return <TiendaClient data={data} palmstreetUrl={palmstreetUrl()} />;
}
