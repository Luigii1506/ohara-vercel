import type { Metadata } from "next";
import ChestsClient from "@/components/cofres/ChestsClient";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export async function generateMetadata(): Promise<Metadata> {
  const lang = getRequestLang();
  return {
    title: tx(lang, "Los dos cofres · Ohara TCG", "Two Chests · Ohara TCG"),
    description: tx(lang, "Uno de los dos cofres trae la llave. ¿Cuántos abres seguidos?", "One of the two chests has the key. How many can you open in a row?"),
  };
}

export default function ChestsPage() {
  return <ChestsClient />;
}
