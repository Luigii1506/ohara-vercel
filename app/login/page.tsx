"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import type React from "react";
import { FolderOpen, Layers, ShoppingBag } from "lucide-react";
import { OharaLogo } from "@/components/oh/OharaLogo";
import { useI18n } from "@/components/i18n/I18nProvider";

export default function Login() {
  const router = useRouter();
  const { tx } = useI18n();
  const { data: session, status } = useSession();
  const [isVisible, setIsVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

  const popupCenter = (url: string, title: string) => {
    const dualScreenLeft = window.screenLeft ?? window.screenX;
    const dualScreenTop = window.screenTop ?? window.screenY;

    const width =
      window.innerWidth ?? document.documentElement.clientWidth ?? screen.width;

    const height =
      window.innerHeight ??
      document.documentElement.clientHeight ??
      screen.height;

    const systemZoom = width / window.screen.availWidth;

    const left = (width - 500) / 2 / systemZoom + dualScreenLeft;
    const top = (height - 550) / 2 / systemZoom + dualScreenTop;

    const newWindow = window.open(
      url,
      title,
      `width=${500 / systemZoom},height=${
        550 / systemZoom
      },top=${top},left=${left}`
    );

    newWindow?.focus();
  };

  // Si la sesión ya existe, redirige al usuario automáticamente
  useEffect(() => {
    if (status === "loading") return;
    if (session) {
      // Usamos replace para no dejar el login en el historial. ?callbackUrl=
      // (solo rutas de este sitio) regresa a donde estaba, p. ej. a apartar.
      const back = new URLSearchParams(window.location.search).get("callbackUrl") || "";
      router.replace(back.startsWith("/") && !back.startsWith("//") && !back.startsWith("/\\") ? back : "/");
    }
  }, [session, status, router]);

  const handleGoogleSignIn = () => {
    setIsLoading(true);
    popupCenter("/googleSignIn", "Sample Sign In");
    // Resetear loading después de un tiempo
    setTimeout(() => setIsLoading(false), 3000);
  };

  const googleButton = (
    <button
      type="button"
      onClick={handleGoogleSignIn}
      disabled={isLoading}
      className="oh-press flex h-14 w-full items-center justify-center gap-3 rounded-oh-control bg-oh-primary px-6 text-base font-semibold text-oh-on-primary shadow-oh-card outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg disabled:opacity-60"
    >
      {isLoading ? (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-oh-on-primary/40 border-t-oh-on-primary" aria-hidden />
      ) : (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                height="24"
                viewBox="0 0 24 24"
                width="24"
                className="h-5 w-5"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
                <path d="M1 1h22v22H1z" fill="none" />
              </svg>
        </span>
      )}
      {isLoading ? tx("Abriendo Google…", "Opening Google…") : tx("Continuar con Google", "Continue with Google")}
    </button>
  );

  const features = [
    { icon: <Layers className="h-5 w-5" aria-hidden />, title: tx("Tu colección", "Your collection"), text: tx("Marca las cartas que tienes y mira cuánto vale.", "Mark the cards you own and see what they’re worth.") },
    { icon: <FolderOpen className="h-5 w-5" aria-hidden />, title: tx("Tus carpetas", "Your folders"), text: tx("Ármalas como en físico y compártelas.", "Build them like real binders and share them.") },
    { icon: <ShoppingBag className="h-5 w-5" aria-hidden />, title: tx("Tus compras", "Your purchases"), text: tx("Lo que compraste en el live y en las carpetas.", "What you bought on the live and in folders.") },
  ];

  // Celular: pantalla completa, botón abajo (al alcance del pulgar). Escritorio: dos paneles (marca | entrar).
  return (
    <main
      data-oh-app=""
      className="flex min-h-[100dvh] w-full bg-oh-bg font-oh-sans text-oh-ink antialiased"
    >
      {/* Escritorio: panel de marca */}
      <section className="oh-noche relative hidden w-[46%] flex-col justify-between overflow-hidden border-r border-oh-border bg-oh-bg p-12 text-oh-ink md:flex lg:p-16">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-oh-gold/20 blur-3xl" aria-hidden />
        <Link href="/" aria-label={tx("Ohara TCG, inicio", "Ohara TCG, home")} className="relative flex w-fit">
          <OharaLogo label={null} className="h-7" />
        </Link>
        <div className="relative flex flex-col gap-8">
          <span className="font-oh-mono text-[12px] uppercase tracking-[0.2em] text-oh-gold">One Piece Card Game</span>
          <h1 className="font-oh-display text-5xl font-semibold leading-[1.05] tracking-[-0.02em] lg:text-6xl">
            {tx("Cada carta, ", "Every card, ")}<em className="text-oh-gold">{tx("en su lugar.", "in its place.")}</em>
          </h1>
          <ul className="flex flex-col gap-4">
            {features.map((feature, index) => (
              <li
                key={feature.title}
                className="oh-rise flex items-start gap-3"
                style={{ "--i": index + 1 } as React.CSSProperties}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold">
                  {feature.icon}
                </span>
                <span className="flex flex-col">
                  <span className="font-semibold">{feature.title}</span>
                  <span className="text-sm text-oh-subtle">{feature.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-oh-faint">Ohara TCG</p>
      </section>

      {/* Entrar (celular y escritorio) */}
      <section className="flex flex-1 flex-col px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(20px+env(safe-area-inset-top))] md:items-center md:justify-center md:px-12">
        <div className="flex items-center justify-between md:hidden">
          <Link href="/" aria-label={tx("Ohara TCG, inicio", "Ohara TCG, home")} className="flex">
            <OharaLogo label={null} className="h-5" />
          </Link>
          <Link
            href="/"
            className="oh-press flex h-10 items-center rounded-oh-control border border-oh-border bg-oh-surface px-4 text-sm font-semibold"
          >
            {tx("Ver cartas", "See cards")}
          </Link>
        </div>

        <div
          className={`flex w-full max-w-sm flex-1 flex-col transition-opacity duration-500 md:flex-none ${
            isVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="mt-12 flex flex-col gap-3 md:mt-0">
            <span className="oh-rise font-oh-mono text-[12px] uppercase tracking-[0.2em] text-oh-gold-ink">{tx("Bienvenido", "Welcome")}</span>
            <h2
              className="oh-rise font-oh-display text-[40px] font-semibold leading-[1.05] tracking-[-0.02em] md:text-4xl"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              {tx("Entra a Ohara", "Sign in to Ohara")}
            </h2>
            <p
              className="oh-rise text-[15px] leading-relaxed text-oh-subtle"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              {tx("Con tu cuenta de Google. Sin contraseñas nuevas.", "With your Google account. No new passwords.")}
            </p>
          </div>

          {/* Celular: lo que ganas, en filas */}
          <ul className="mt-8 flex flex-col gap-3 md:hidden">
            {features.map((feature, index) => (
              <li
                key={feature.title}
                className="oh-rise flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3.5"
                style={{ "--i": index + 3 } as React.CSSProperties}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink">
                  {feature.icon}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px] font-semibold">{feature.title}</span>
                  <span className="text-[13px] text-oh-subtle">{feature.text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex flex-col gap-4 pt-8 md:mt-10 md:pt-0">
            {googleButton}
            <p className="text-center text-xs text-oh-faint">{tx("Al continuar, aceptas nuestros términos de servicio.", "By continuing, you agree to our terms of service.")}</p>
          </div>
        </div>
      </section>
    </main>
  );
}
