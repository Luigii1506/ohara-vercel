import ShippingTab from "@/components/shipping/ShippingTab";

export const dynamic = "force-dynamic";

/** Pedidos → Envíos: direcciones, links /envio, formulario y guías de J&T. */
export default function StudioShippingPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 self-start px-3 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ShippingTab liveId={null} />
    </div>
  );
}
