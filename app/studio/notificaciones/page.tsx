import PushStudioClient from "@/components/studio/push/PushStudioClient";

export const dynamic = "force-dynamic";

/** Studio → Notificaciones: mensajes a los teléfonos con la app y recordatorios de Berries (lib/push/). */
export default function StudioNotificationsPage() {
  return <PushStudioClient />;
}
