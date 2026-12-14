import LiveAssistantClient from "@/components/live-assistant/LiveAssistantClient";

export const dynamic = "force-dynamic";

export default function StudioMusePage() {
  return (
    <LiveAssistantClient tabs={["muse", "lore", "preview"]} />
  );
}
