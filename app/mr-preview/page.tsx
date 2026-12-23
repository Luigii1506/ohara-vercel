// VISTA LOCAL TEMPORAL (no se sube): compara dónde van los videos de Mystery. Solo LEE la base.
import prisma from "@/lib/prisma";
import { getMysterySettings } from "@/lib/live-stream/mystery";
import Preview from "./Preview";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { videos } = await getMysterySettings();
  const rows = await prisma.mysteryPoolCard.findMany({
    where: { poolId: 24, code: { in: ["OP13", "OP09-095", "OP12-089"] } },
    select: { name: true, code: true, imageUrl: true, rarity: true, alternateArt: true },
    distinct: ["code"],
  });
  return <Preview videos={Object.keys(videos).length ? videos : null} cards={rows} />;
}
