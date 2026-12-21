// app/layout.tsx o el archivo donde definas tu RootLayout
import type { Metadata } from "next";
import { Noto_Sans_JP, Oswald, Inter, Space_Grotesk, Bricolage_Grotesque, Space_Mono } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { THEME_SCRIPT } from "@/components/oh/themeScript";
import "./globals.css";
import { NextAuthProvider } from "./Providers";
import { UserProvider } from "@/app/context/UserContext";
import ClientLayout from "@/components/ClientLayout";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { ToastProvider } from "@/components/ui/MobileToast";
import QueryProvider from "@/components/QueryProvider";
import { DynamicThemeColor } from "@/components/DynamicThemeColor";
import UnregisterSW from "@/components/UnregisterSW";
import OrientationLock from "@/components/OrientationLock";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
// Definición de las fuentes con optimización de carga
const inter = Inter({
  subsets: ["latin"],
  display: "swap", // Mejora FCP y LCP
  preload: true,
});
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});
const notoSansJP = Noto_Sans_JP({
  weight: ["200", "400", "500", "600", "700", "800", "900"],
  subsets: ["latin"],
  display: "swap",
  preload: true, // Principal fuente del body
});
// Letra de la web pública = la de «Neón Live» (dueño 2026-12-20, docs/DESIGN_NOIR_ORO.md §3):
// Bricolage Grotesque gruesa para títulos y texto + Space Mono para códigos y precios. Studio usa Geist (app/studio/layout.tsx).
// Títulos: SOLO 700/800, así un título en peso normal sale grueso (el navegador toma el peso cargado más cercano).
const ohDisplay = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
  variable: "--font-oh-display",
});
// Sin `axes: ["opsz"]`: en Vercel Google respondió una URL sin extensión y next/font 14 tronó el build.
const ohSans = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-oh-sans",
});
const ohMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  variable: "--font-oh-mono",
});
const notoJpVar = Noto_Sans_JP({
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-oh-jp",
});
const oswald = Oswald({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "All cards for One Piece TCG",
  description: "THE ULTIMATE ONE PIECE TCG GUIDE",
  icons: {
    icon: [
      { url: "/icons/icon-72x72.png", sizes: "72x72", type: "image/png" },
      { url: "/icons/icon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-128x128.png", sizes: "128x128", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon-120x120.png",
        sizes: "120x120",
        type: "image/png",
      },
      {
        url: "/icons/apple-touch-icon-152x152.png",
        sizes: "152x152",
        type: "image/png",
      },
      {
        url: "/icons/apple-touch-icon-167x167.png",
        sizes: "167x167",
        type: "image/png",
      },
      {
        url: "/icons/apple-touch-icon-180x180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Ohara TCG",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Sin traductor del navegador: el sitio ya trae su idioma (EN/ES, I18nProvider
    // cambia `lang`), y el traductor de Chrome le cambia el DOM a React →
    // "Application error" al abrir el carrito (le pasó a un comprador).
    <html lang="en" translate="no" suppressHydrationWarning>
      <head>
        {/* Modo claro/oscuro ANTES de pintar (sin parpadeo). No toca /overlay ni /studio. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <meta name="google" content="notranslate" />
        {/* PWA Meta tags */}
        <meta name="application-name" content="Ohara TCG" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="Ohara TCG" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#FAF7F0" />

        {/* Apple Splash Screens - iOS */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-640-1136.png"
          media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-750-1334.png"
          media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1242-2208.png"
          media="(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1125-2436.png"
          media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1242-2688.png"
          media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-828-1792.png"
          media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1170-2532.png"
          media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1284-2778.png"
          media="(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1179-2556.png"
          media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1290-2796.png"
          media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1536-2048.png"
          media="(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1668-2224.png"
          media="(device-width: 834px) and (device-height: 1112px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1668-2388.png"
          media="(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-2048-2732.png"
          media="(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
        />

        {/* Resource hints para rendimiento */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
        {/* Preconnect a tu CDN de imágenes - CRÍTICO PARA LCP */}
        <link rel="preconnect" href="https://images.oharatcg.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://oharatcg-21eab.kxcdn.com" />
        <link rel="dns-prefetch" href="https://bez3ta.com" />
        <link rel="dns-prefetch" href="https://static.dotgg.gg" />
      </head>
      {/* Aquí se aplica Noto Sans JP globalmente */}
      <body
        className={`${notoSansJP.className} ${GeistSans.variable} ${GeistMono.variable} ${ohDisplay.variable} ${ohSans.variable} ${ohMono.variable} ${notoJpVar.variable}`}
      >
        <OrientationLock />
        <DynamicThemeColor />
        <UnregisterSW />
        <QueryProvider>
          <NextAuthProvider>
            <UserProvider>
              <ClientLayout>
                <ToastProvider>
                  {children}
                </ToastProvider>
                <ToastContainer />
                <Analytics />
                <SpeedInsights />
              </ClientLayout>
            </UserProvider>
          </NextAuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
