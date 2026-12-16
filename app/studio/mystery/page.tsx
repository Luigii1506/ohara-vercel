import MysteryAdminClient from "@/components/mystery/MysteryAdminClient";
import { getLiveOverlayPreviewToken, getLiveOverlayToken } from "@/lib/live-overlay/token";

export const dynamic = "force-dynamic";

export default function MysteryPage() {
  return <MysteryAdminClient overlayToken={getLiveOverlayToken()} previewToken={getLiveOverlayPreviewToken()} />;
}
