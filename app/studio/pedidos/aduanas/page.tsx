import { Suspense } from "react";
import CustomsClient from "@/components/shipping/customs/CustomsClient";

export const dynamic = "force-dynamic";

/** Pedidos → Aduanas: las guías ya impresas con lo declarado, el destino, el paquete y el pedido (lib/shipping/customs.ts). */
export default function StudioCustomsPage() {
  return (
    <Suspense>
      <CustomsClient />
    </Suspense>
  );
}
