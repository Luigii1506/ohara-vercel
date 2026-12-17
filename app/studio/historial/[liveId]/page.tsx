import LiveReviewClient from "@/components/live-assistant/LiveReviewClient";

export const dynamic = "force-dynamic";

export default function StudioLiveReviewPage({ params }: { params: { liveId: string } }) {
  return <LiveReviewClient liveId={decodeURIComponent(params.liveId)} />;
}
