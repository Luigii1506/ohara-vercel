import LiveAssistantClient from "@/components/live-assistant/LiveAssistantClient";

export const dynamic = "force-dynamic";

export default function StudioHistoryPage() {
  return (
    <LiveAssistantClient
      tabs={["lives"]}
      title="Historial de lives"
      subtitle="Cada live: horario, chat, compras, momentos, la conversación completa y su repetición."
    />
  );
}
