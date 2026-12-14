import { redirect } from "next/navigation";
import { STUDIO_HOME } from "@/lib/studio/nav";

/**
 * Respaldo: /studio → En vivo ya lo hace next.config.mjs (redirects) antes de
 * renderizar. Un redirect() aquí se manda dentro del HTML y rompe el router.
 */
export default function StudioHome() {
  redirect(STUDIO_HOME);
}
