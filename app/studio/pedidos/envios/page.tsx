import AddressBookClient from "@/components/shipping/addresses/AddressBookClient";
import ShippingTab from "@/components/shipping/ShippingTab";

export const dynamic = "force-dynamic";

/**
 * Pedidos → Direcciones: la libreta (quién tiene su dirección completa, qué le falta y su link
 * personal, components/shipping/addresses) y abajo el formulario abierto /envio, lo que llegó por
 * él y los ajustes de J&T.
 */
export default function StudioShippingPage() {
  return (
    <AddressBookClient>
      <ShippingTab liveId={null} mode="addresses" hideConfirmQueue />
    </AddressBookClient>
  );
}
