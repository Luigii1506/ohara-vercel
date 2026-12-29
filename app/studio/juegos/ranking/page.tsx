import RankingClient from "@/components/juegos/studio/RankingClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → Ranking (lib/chests/rankingServer.ts). */
export default function StudioGameRankingPage() {
  return <RankingClient />;
}
