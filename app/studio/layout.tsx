import type { Metadata } from "next";
import StudioShell from "@/components/studio/StudioShell";

/** Ohara Studio: el panel del stream (solo ADMIN, ver middleware.ts). */
export const metadata: Metadata = {
  title: "Ohara Studio",
  robots: { index: false, follow: false },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
