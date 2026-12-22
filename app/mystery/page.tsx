import type { Metadata } from "next";
import MysteryResultsClient from "@/components/mystery/public/MysteryResultsClient";
import { getMysteryResults } from "@/lib/live-stream/mysteryResults";
import { tx } from "@/lib/i18n/lang";
import { getRequestLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Mystery Pack · ¿Qué te tocó? · Ohara TCG", "Mystery Pack · What did you pull? · Ohara TCG"),
    description: tx(
      lang,
      "Todas las cartas que salieron en los Mystery Packs del live de Ohara TCG: busca tu usuario y mira tus hits.",
      "Every card pulled from the Mystery Packs on the Ohara TCG live: search your username and see your hits."
    ),
    robots: { index: false, follow: false },
  };
}

export default async function MysteryResultsPage({ searchParams }: { searchParams: { pool?: string } }) {
  const pool = Math.trunc(Number(searchParams.pool));
  const initial = await getMysteryResults(Number.isFinite(pool) && pool > 0 ? pool : null);
  return <MysteryResultsClient initial={initial} />;
}
