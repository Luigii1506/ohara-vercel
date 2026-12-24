import LiveReviewClient from "@/components/live-assistant/LiveReviewClient";
import { isLivePlatform } from "@/lib/live-stream/platform";

export const dynamic = "force-dynamic";

export default function StudioLiveReviewPage({
  params,
  searchParams,
}: {
  params: { liveId: string };
  searchParams: { platform?: string };
}) {
  const platform = isLivePlatform(searchParams.platform) ? searchParams.platform : "palmstreet";
  return <LiveReviewClient liveId={decodeURIComponent(params.liveId)} platform={platform} />;
}
