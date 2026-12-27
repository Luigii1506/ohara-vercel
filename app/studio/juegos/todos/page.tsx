import GamesClient from "@/components/juegos/studio/GamesClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → Juegos: cada juego con todo lo suyo. */
export default function StudioGamesPage({ searchParams }: { searchParams: { juego?: string; ver?: string } }) {
  return <GamesClient initial={{ game: searchParams.juego, view: searchParams.ver }} />;
}
