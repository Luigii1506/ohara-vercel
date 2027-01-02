import type { Metadata } from "next";
import ChestsClient from "@/components/juegos/ChestsClient";
import { gameSign } from "@/lib/chests";
import { isRoomLink } from "@/lib/chests/rules";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

type Props = { searchParams: { ver?: string; sala?: string } };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const lang = getRequestLang();
  // Así se ve el link de una sala privada al mandarlo por WhatsApp.
  if (isRoomLink(searchParams.sala)) {
    const [title, description] = [tx(lang, "¡Te invitaron a jugar!", "You’re invited to play!"), tx(lang, "Entra, escribe tu nombre y listo.", "Open it, type your name and you’re in.")];
    return { title, description, robots: { index: false }, openGraph: { title, description, images: ["/juegos/bombas/portada.webp"] } };
  }
  return {
    title: tx(lang, "Juegos · Ohara TCG", "Games · Ohara TCG"),
    description: tx(lang, "Juega con Ohara chan y con la gente del live.", "Play with Ohara chan and everyone in the live."),
  };
}

export default async function GamesPage({ searchParams }: Props) {
  const sign = await gameSign().catch(() => ({ on: false, online: false, game: null, guests: false }));
  return <ChestsClient initial={sign} initialTab={searchParams.ver === "ranking" || searchParams.ver === "bracket" ? searchParams.ver : "jugar"} link={isRoomLink(searchParams.sala) ? searchParams.sala : null} />;
}
