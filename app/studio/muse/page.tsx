import LiveAssistantClient from "@/components/live-assistant/LiveAssistantClient";

export const dynamic = "force-dynamic";

export default function StudioMusePage() {
  return (
    <LiveAssistantClient
      tabs={["muse", "lore", "preview"]}
      title="Muse · Ohara chan"
      subtitle="La conexión con tu Muse Charm, el lore y lo que recibe. Lo de cada persona está en Clientes."
    />
  );
}
