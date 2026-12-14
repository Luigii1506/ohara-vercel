import StudioLiveClient from "@/components/studio/StudioLiveClient";
import { getLiveOverlayToken, getLiveOverlayTokenEnvKey } from "@/lib/live-overlay/token";
import { isLiveSandbox } from "@/lib/live-stream/sandbox";

export const dynamic = "force-dynamic";

/** Ohara Studio → En vivo: overlay + compras + chat + encuestas en una pantalla. */
export default function StudioLivePage() {
  return (
    <StudioLiveClient overlayToken={getLiveOverlayToken()} tokenEnvKey={getLiveOverlayTokenEnvKey()} sandbox={isLiveSandbox()} />
  );
}
