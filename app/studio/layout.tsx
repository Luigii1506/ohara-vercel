import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import StudioShell from "@/components/studio/StudioShell";
import { StudioThemeProvider, STUDIO_THEME_SCRIPT } from "@/components/studio/ui/theme";

/** Ohara Studio: el panel del stream (solo ADMIN, ver middleware.ts). */
export const metadata: Metadata = {
  title: "Ohara Studio",
  robots: { index: false, follow: false },
};

/**
 * Tema v2 «Marfil y Tinta» + modo «Noche» (docs/STUDIO_DESIGN_SYSTEM.md). El script pone el modo
 * guardado ANTES de pintar; StudioThemeProvider lo mantiene y lo pasa a <body> para los portales.
 */
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-studio=""
      data-studio-root=""
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} min-h-screen bg-st-canvas font-st-sans text-st-ink antialiased selection:bg-st-gold-soft selection:text-st-ink`}
    >
      <script dangerouslySetInnerHTML={{ __html: STUDIO_THEME_SCRIPT }} />
      <StudioThemeProvider fontClass={`${GeistSans.variable} ${GeistMono.variable}`}>
        <StudioShell>{children}</StudioShell>
      </StudioThemeProvider>
    </div>
  );
}
