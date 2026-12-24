import PushStudioClient from "@/components/studio/push/PushStudioClient";

export const dynamic = "force-dynamic";

/** Studio → Notificaciones → Automáticas: recordatorio de Berries y el aviso «¿Te avisamos?». */
export default function StudioNotificationsAutoPage() {
  return <PushStudioClient view="auto" />;
}
