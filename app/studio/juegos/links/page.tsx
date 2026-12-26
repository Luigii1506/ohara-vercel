import LinksClient from "@/components/juegos/studio/LinksClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → Links: partidas sin usuario (lib/chests `createGameLinks`). */
export default function StudioGameLinksPage() {
  return <LinksClient />;
}
