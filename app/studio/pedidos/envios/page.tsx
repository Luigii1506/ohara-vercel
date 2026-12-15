import ShippingTab from "@/components/shipping/ShippingTab";
import { StudioPage } from "@/components/studio/ui";

export const dynamic = "force-dynamic";

/** Pedidos → Direcciones: formulario /envio, por confirmar, link para todos y ajustes de J&T. Las guías van en Ventas. */
export default function StudioShippingPage() {
  return (
    <StudioPage size="default">
      <ShippingTab liveId={null} mode="addresses" />
    </StudioPage>
  );
}
