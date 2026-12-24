import PushStudioClient from "@/components/studio/push/PushStudioClient";

export const dynamic = "force-dynamic";

/** Studio → Notificaciones → Personas: quién las tiene, sus teléfonos, qué le llegó y mandarle una prueba. */
export default function StudioNotificationsPeoplePage() {
  return <PushStudioClient view="people" />;
}
