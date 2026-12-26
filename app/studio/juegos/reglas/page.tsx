import RulesClient from "@/components/juegos/studio/RulesClient";

export const dynamic = "force-dynamic";

/** Studio → Juegos → Reglas (lib/chests). */
export default function StudioGameRulesPage() {
  return <RulesClient />;
}
