"use client";
import { usePathname } from "next/navigation";

import React from "react";
import { useState } from "react";
import NavBar from "@/components/NavBar";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import AnnouncementGate from "@/components/announcements/AnnouncementGate";
import { RegionProvider } from "@/components/region/RegionProvider";
import PrintQueueFab from "@/components/print-queue/PrintQueueFab";

export default function ClientLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const pathname = usePathname() ?? "";
  // Verificar si la ruta actual es `/login`, cualquier ruta del seller o user-store
  const isLoginPage = pathname === "/login";
  const isSellerPage = pathname.startsWith("/seller");
  const isUserStorePage = pathname.startsWith("/user-store");
  const isOverlayPage = pathname.startsWith("/overlay");
  // Ohara Studio trae su propio marco (barra lateral): sin el NavBar de cartas.
  const isStudioPage = pathname === "/studio" || pathname.startsWith("/studio/");

  if (isLoginPage || isSellerPage || isUserStorePage || isOverlayPage || isStudioPage) {
    return (
      <RegionProvider>
        <I18nProvider>{children}</I18nProvider>
      </RegionProvider>
    ); // Renderiza directamente los hijos si es login, seller o user-store
  }

  return (
    <RegionProvider>
      <I18nProvider>
        <AnnouncementGate />
        <main className={"h-[100dvh] w-full flex flex-col min-h-0"}>
          <NavBar />

          <section className="min-h-0 flex-1 flex flex-col-reverse md:flex-1 md:h-0 md:flex md:flex-row w-full">
            {/* <SideNav /> */}
            <section className="overflow-auto flex-1 flex min-h-0 w-full min-w-0 bg-[#f0ecdc]">
              {children}
            </section>
          </section>
        </main>
        <PrintQueueFab />
      </I18nProvider>
    </RegionProvider>
  );
}
