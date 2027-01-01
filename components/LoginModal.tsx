"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import type React from "react";

import { ResponsiveModal } from "@/components/oh/overlays";
import { OharaLogo } from "@/components/oh/OharaLogo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { GoogleGlyph, openGoogleSignIn } from "@/components/start/google";

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LoginModal({ isOpen, onClose }: LoginModalProps) {
  const { data: session, status } = useSession();
  const { tx } = useI18n();

  // Si la sesión ya existe, cierra el modal automáticamente
  useEffect(() => {
    if (status === "loading") return;
    if (session) {
      onClose();
    }
  }, [session, status, onClose]);

  // Celular: hoja de abajo. Escritorio: diálogo chico al centro (ResponsiveModal).
  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      title={tx("Entrar a Ohara", "Sign in to Ohara")}
      hideTitle
      size="sm"
    >
      <div className="flex flex-col items-center px-1 pb-2 pt-2 text-center md:pt-4">
        <OharaLogo className="oh-rise h-7 text-oh-ink" />
        <h2
          className="oh-rise mt-5 font-oh-display text-[26px] font-semibold leading-tight tracking-[-0.01em] text-oh-ink"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          {tx("Bienvenido a Ohara", "Welcome to Ohara")}
        </h2>
        <p
          className="oh-rise mt-2 max-w-xs text-[15px] leading-relaxed text-oh-subtle"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          {tx("Inicia sesión para guardar tus carpetas, tu colección y tus compras.", "Sign in to save your folders, your collection and your purchases.")}
        </p>

        <button
          type="button"
          className="oh-press oh-rise mt-7 flex h-14 w-full items-center justify-center gap-3 rounded-oh-control border border-oh-border bg-oh-surface px-5 text-base font-semibold text-oh-ink shadow-oh-xs outline-none transition-colors hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold"
          style={{ "--i": 3 } as React.CSSProperties}
          onClick={() => openGoogleSignIn()}
        >
          <GoogleGlyph className="h-5 w-5" />
          {tx("Continuar con Google", "Continue with Google")}
        </button>

        <p className="mt-5 text-xs text-oh-faint">{tx("Al iniciar sesión, aceptas nuestros términos y condiciones", "By signing in, you agree to our terms and conditions")}</p>
      </div>
    </ResponsiveModal>
  );
}
