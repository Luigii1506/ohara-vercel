import type { Metadata } from "next";
import ChestsClient from "@/components/juegos/ChestsClient";
import { gameSign } from "@/lib/chests";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Juegos · Ohara TCG", "Games · Ohara TCG"),
    description: tx(lang, "Juega con Ohara chan y con la gente del live.", "Play with Ohara chan and everyone in the live."),
  };
}

export default async function GamesPage({ searchParams }: { searchParams: { ver?: string } }) {
  const sign = await gameSign().catch(() => ({ on: false, online: false, game: null, guests: false }));
  return <ChestsClient initial={sign} initialTab={searchParams.ver === "ranking" ? "ranking" : "jugar"} />;
}
