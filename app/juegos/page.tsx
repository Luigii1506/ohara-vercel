import type { Metadata } from "next";
import ChestsClient from "@/components/juegos/ChestsClient";
import { getChestSettings } from "@/lib/chests";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Juegos · Ohara TCG", "Games · Ohara TCG"),
    description: tx(lang, "Juega con Ohara chan: el expreso del tesoro y los dos cofres.", "Play with Ohara chan: Treasure Express and Two Chests."),
  };
}

export default async function GamesPage() {
  // Sin la base se ve como prendido: la página sigue sirviendo para jugar.
  const { active, game } = await getChestSettings().then(
    (s) => ({ active: s.enabled, game: s.game }),
    () => ({ active: true, game: "tren" as const }),
  );
  return <ChestsClient active={active} game={game} />;
}
