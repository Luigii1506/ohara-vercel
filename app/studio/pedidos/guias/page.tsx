import ShippingBoardClient from "@/components/shipping/board/ShippingBoardClient";

export const dynamic = "force-dynamic";

/** Pedidos → Envíos J&T: por preparar → preparadas → en J&T → enviadas (lib/shipping/board.ts). */
export default function StudioShippingBoardPage() {
  return <ShippingBoardClient />;
}
