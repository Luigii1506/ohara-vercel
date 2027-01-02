import TorneosClient from "@/components/juegos/studio/torneo/TorneosClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → Torneos (lib/chests/torneo/index.ts). */
export default function StudioTorneosPage() {
  return <TorneosClient />;
}
