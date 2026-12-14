import LiveAssistantClient from "@/components/live-assistant/LiveAssistantClient";

export const dynamic = "force-dynamic";

export default function StudioMusePage() {
  return (
    <LiveAssistantClient
      tabs={["muse", "community", "lore", "preview"]}
      title="Muse · Ohara chan"
      subtitle="La conexión con tu Muse Charm y lo que sabe de tu comunidad."
    />
  );
}
