import DebtsClient from "@/components/debts/DebtsClient";

export const dynamic = "force-dynamic";

/** Pedidos → Deudas: lo que cada persona escribió con «!debo …» en el chat y su precio. */
export default function StudioDebtsPage() {
  return <DebtsClient />;
}
