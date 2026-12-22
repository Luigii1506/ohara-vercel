import BerriesStudioClient from "@/components/berries/BerriesStudioClient";

export const dynamic = "force-dynamic";

/** Studio → Berries → Vincular: pedidos de /perfil para unir la cuenta web con la de Palmstreet (lib/profile/link.ts). */
export default function StudioBerriesLinksPage() {
  return <BerriesStudioClient view="links" />;
}
