import type { Metadata } from "next";
import MysteryResultsClient from "@/components/mystery/public/MysteryResultsClient";
import { getMysteryResults } from "@/lib/live-stream/mysteryResults";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mystery Pack · ¿Qué te tocó? · Ohara TCG",
  description: "Todas las cartas que salieron en los Mystery Packs del live de Ohara TCG: busca tu usuario y mira tus hits.",
  robots: { index: false, follow: false },
};

export default async function MysteryResultsPage({ searchParams }: { searchParams: { pool?: string } }) {
  const pool = Math.trunc(Number(searchParams.pool));
  const initial = await getMysteryResults(Number.isFinite(pool) && pool > 0 ? pool : null);
  return <MysteryResultsClient initial={initial} />;
}
