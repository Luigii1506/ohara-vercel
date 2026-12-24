import type { Metadata } from "next";
import AppInstallPage from "@/components/pwa/AppInstallPage";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Descarga la app · Ohara TCG", "Get the app · Ohara TCG"),
    description: tx(
      lang,
      "Instala Ohara TCG en tu iPhone, Android o computadora: gratis y sin tienda de apps.",
      "Install Ohara TCG on your iPhone, Android or computer: free, no app store.",
    ),
  };
}

export default function AppPage() {
  return <AppInstallPage />;
}
