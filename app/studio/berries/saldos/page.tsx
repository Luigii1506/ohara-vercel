import BerriesStudioClient from "@/components/berries/BerriesStudioClient";

export const dynamic = "force-dynamic";

/** Studio → Berries: canjes, premios de /canje y saldos (lib/berries/rewards.ts). */
export default function StudioBerriesBalancesPage() {
  return <BerriesStudioClient view="balances" />;
}
