import LiveScanClient from "@/components/live-scan/LiveScanClient";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";

export const dynamic = "force-dynamic";

export default function LiveScanPage() {
  return <LiveScanClient overlayToken={getLiveOverlayToken()} />;
}
