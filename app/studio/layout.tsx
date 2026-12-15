import type { Metadata } from "next";
import { Inter } from "next/font/google";
import StudioShell from "@/components/studio/StudioShell";

const studioInter = Inter({
  subsets: ["latin"],
  display: "swap",
});

/** Ohara Studio: el panel del stream (solo ADMIN, ver middleware.ts). */
export const metadata: Metadata = {
  title: "Ohara Studio",
  robots: { index: false, follow: false },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${studioInter.className} antialiased selection:bg-zinc-900 selection:text-white`}>
      <StudioShell>{children}</StudioShell>
    </div>
  );
}
