import GuideDirectoryClient from "@/components/shipping/guide/GuideDirectoryClient";

export const dynamic = "force-dynamic";

/** Studio → Generar guía: cualquier cliente del directorio → su guía de J&T (lib/shipping/board.ts). */
export default function StudioGuidePage() {
  return <GuideDirectoryClient />;
}
