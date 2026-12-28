"use client";
import { usePathname } from "next/navigation";

import React from "react";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import AnnouncementGate from "@/components/announcements/AnnouncementGate";
import { RegionProvider } from "@/components/region/RegionProvider";
import PrintQueueFab from "@/components/print-queue/PrintQueueFab";
import ProxyPrintDialogHost from "@/components/proxies/print/ProxyPrintDialogHost";
import PwaInstallHost from "@/components/pwa/PwaInstallHost";
import PushHost from "@/components/push/PushHost";
import { ThemeProvider } from "@/components/oh/theme";
import { BottomTabs, TopBars, useShellState } from "@/components/oh/shell/AppShell";
import { GameTurnProvider } from "@/components/oh/shell/GameButton";
import type { Lang } from "@/lib/i18n/lang";

// Idioma de la página: UN solo proveedor arriba de todo (si se montara uno por rama, pasar a /login o al pago lo
// reiniciaría). `initialLang` lo calcula el servidor (cookie del menú → teléfono → país).
export default function ClientLayout({
  children,
  initialLang,
}: Readonly<{
  children: React.ReactNode;
  initialLang: Lang;
}>) {
  return (
    <I18nProvider initialLang={initialLang}>
      <ClientLayoutInner>{children}</ClientLayoutInner>
    </I18nProvider>
  );
}

function ClientLayoutInner({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname() ?? "";
  const shell = useShellState();
  // Verificar si la ruta actual es `/login`, cualquier ruta del seller o user-store
  const isLoginPage = pathname === "/login";
  const isSellerPage = pathname.startsWith("/seller");
  const isUserStorePage = pathname.startsWith("/user-store");
  const isOverlayPage = pathname.startsWith("/overlay");
  const isCheckoutPage = pathname.startsWith("/pago/");
  // /admin: herramientas internas con su estilo de siempre → siempre en claro (en Noche se verían cajas blancas).
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  // Ohara Studio trae su propio marco (barra lateral): sin la navegación de cartas.
  const isStudioPage = pathname === "/studio" || pathname.startsWith("/studio/");

  const outsideTheme = isLoginPage || isSellerPage || isUserStorePage || isOverlayPage || isStudioPage;
  // Al navegar SIN recargar de una página pública en Noche a Studio/overlay, el tema se quedaría puesto en <html>:
  // se quita aquí (ThemeProvider lo vuelve a poner al regresar).
  // /login sí lleva el tema (es del diseño nuevo); seller/user-store/Studio/overlay no.
  const clearTheme = outsideTheme && !isLoginPage;
  React.useEffect(() => {
    if (!clearTheme) return;
    const root = document.documentElement;
    root.removeAttribute("data-theme");
    root.style.colorScheme = "";
  }, [clearTheme]);

  if (outsideTheme) {
    return (
      <RegionProvider>{children}</RegionProvider>
    ); // Renderiza directamente los hijos si es login, seller o user-store
  }

  // Noir & Oro (docs/DESIGN_NOIR_ORO.md F1): barra arriba (escritorio o celular), contenido que se desplaza
  // y, en celular, pestañas abajo. Fondo, letra y color van aquí (no en <body>: el overlay de OBS es transparente).
  return (
    <ThemeProvider paused={isAdminPage}>
      <RegionProvider>
        <GameTurnProvider>
          <AnnouncementGate />
          <main
            data-oh-app=""
            className="flex h-[100dvh] min-h-0 w-full flex-col bg-oh-bg font-oh-sans text-oh-ink antialiased"
          >
            <TopBars shell={shell} />
            <section className="flex min-h-0 w-full min-w-0 flex-1 overflow-auto">{children}</section>
            {/* En el pago no hay pestañas: la barra «Pagar» va abajo y nada distrae. */}
            {isCheckoutPage ? null : (
              <BottomTabs onMore={() => shell.setMoreOpen(true)} onLogin={() => shell.setLoginOpen(true)} />
            )}
          </main>
          <PrintQueueFab />
          <ProxyPrintDialogHost />
          {/* «Instalar la app»: el aviso (sale solo cuando toca) y el «¡Listo!» al instalar. */}
          {isAdminPage ? null : <PwaInstallHost />}
          {/* Notificaciones: «¿Te avisamos?» dentro de la app instalada y los ajustes del menú (lib/push/). */}
          {isAdminPage ? null : <PushHost />}
        </GameTurnProvider>
      </RegionProvider>
    </ThemeProvider>
  );
}
