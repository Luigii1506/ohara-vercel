import StudioSettingsClient from "@/components/studio/StudioSettingsClient";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { isLiveSandbox } from "@/lib/live-stream/sandbox";
import { LIVE_STREAM_EXT_LATEST } from "@/lib/live-stream/types";

export const dynamic = "force-dynamic";

export default function StudioSettingsPage() {
  return (
    <StudioSettingsClient
      overlayToken={getLiveOverlayToken()}
      sandbox={isLiveSandbox()}
      extLatest={LIVE_STREAM_EXT_LATEST}
      deviceKey={Boolean(process.env.LIVE_DEVICE_KEY)}
      ingestKey={Boolean(process.env.LIVE_STREAM_INGEST_KEY || process.env.LIVE_DEVICE_KEY)}
    />
  );
}
