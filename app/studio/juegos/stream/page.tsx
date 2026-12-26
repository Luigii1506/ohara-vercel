import StageClient from "@/components/juegos/studio/StageClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → En el stream (lib/chests/obs.ts). */
export default function StudioGameStagePage() {
  return <StageClient />;
}
