import PushStudioClient from "@/components/studio/push/PushStudioClient";

export const dynamic = "force-dynamic";

/** Studio → Notificaciones → Mandar: escribir un mensaje y el historial (lib/push/). */
export default function StudioNotificationsPage() {
  return <PushStudioClient view="send" />;
}
