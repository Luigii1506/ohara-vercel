import { redirect } from "next/navigation";
import { STUDIO_HOME } from "@/lib/studio/nav";

export default function StudioHome() {
  redirect(STUDIO_HOME);
}
