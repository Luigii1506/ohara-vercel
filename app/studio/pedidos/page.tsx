import PackingClient from "@/components/sales/PackingClient";

export const dynamic = "force-dynamic";

/** Studio → Pedidos: qué ya empacaste de Mystery y Carpeta (sin stream ni guías; ver PackingClient). */
export default function SalesPage() {
  return <PackingClient />;
}
