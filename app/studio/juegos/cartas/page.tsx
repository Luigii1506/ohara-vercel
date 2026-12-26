import PrizesClient from "@/components/juegos/studio/PrizesClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → Cartas de premio (lib/chests/prizes.ts). */
export default function StudioPrizesPage() {
  return <PrizesClient />;
}
