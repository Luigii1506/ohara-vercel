import type { Metadata } from "next";
import ProfileClient from "@/components/profile/ProfileClient";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Mi perfil · Ohara TCG", "My profile · Ohara TCG"),
    description: tx(lang, "Tus Berries, tus compras y tus números en Ohara TCG.", "Your Berries, purchases and stats at Ohara TCG."),
    robots: { index: false, follow: false },
  };
}

export default function PerfilPage() {
  return <ProfileClient />;
}
