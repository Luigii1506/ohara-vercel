import type { Metadata } from "next";
import ChestsClient from "@/components/juegos/ChestsClient";
import { openGame } from "@/lib/chests";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Juegos · Ohara TCG", "Games · Ohara TCG"),
    description: tx(lang, "Juega con Ohara chan y con la gente del live.", "Play with Ohara chan and everyone in the live."),
  };
}

export default async function GamesPage() {
  // Sin la base se ve como prendido: la página sigue sirviendo para jugar.
  const open = await openGame().catch(() => ({ active: true, game: "tren" as const, online: true }));
  return <ChestsClient initial={open} />;
}
