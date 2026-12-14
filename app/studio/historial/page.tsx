import LiveAssistantClient from "@/components/live-assistant/LiveAssistantClient";

export const dynamic = "force-dynamic";

export default function StudioHistoryPage() {
  return (
    <LiveAssistantClient tabs={["lives"]} status={false} />
  );
}
