import type { Metadata } from "next";
import EnvioClient from "@/components/shipping/EnvioClient";
import { tx } from "@/lib/i18n/lang";
import { getRequestLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Datos de envío · Ohara TCG", "Shipping details · Ohara TCG"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default function EnvioTokenPage({ params }: { params: { token: string } }) {
  return <EnvioClient token={params.token} />;
}
