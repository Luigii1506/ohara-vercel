import MysteryAdminClient from "@/components/mystery/MysteryAdminClient";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";

export const dynamic = "force-dynamic";

export default function MysteryPage() {
  return <MysteryAdminClient overlayToken={getLiveOverlayToken()} />;
}
