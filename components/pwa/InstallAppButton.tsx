"use client";

import { forwardRef } from "react";
import { Download } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { usePwaInstall } from "@/lib/pwa/installStore";
import { AppIdentity } from "@/components/pwa/InstallSheet";
import { Button } from "@/components/oh";
import { cn } from "@/lib/utils";

/**
 * «Instalar la app» SIEMPRE a la mano (dueño 2026-12-23: «si desaparece esa opción, que siempre se pueda descargar»):
 * en el menú (hoja «Más» y menú de tu foto) y en el perfil. Abre el aviso a mano (cerrarlo no cuenta como «Ahora no»).
 * No sale si ya estás dentro de la app.
 */
export function useShowInstallEntry() {
  const ready = usePwaInstall((s) => s.ready);
  const standalone = usePwaInstall((s) => s.standalone);
  return ready && !standalone;
}

/** Renglón del menú. `variant` = el estilo de cada menú (hoja de celular o menú de escritorio). Acepta `asChild` de Radix. */
export const InstallAppMenuRow = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant: "sheet" | "popover"; onOpen?: () => void }
>(function InstallAppMenuRow({ variant, onOpen, onClick, className, ...rest }, ref) {
  const { tx } = useI18n();
  const show = useShowInstallEntry();
  const installed = usePwaInstall((s) => s.installed);
  const openSheet = usePwaInstall((s) => s.openSheet);
  if (!show) return null;
  const hint = installed
    ? tx("Ya la instalaste · ver cómo abrirla", "Already installed · how to open it")
    : tx("Ohara en tu pantalla de inicio", "Ohara on your home screen");
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        onOpen?.();
        // El menú se cierra primero: el aviso se abre cuando ya no hay otra ventana encima.
        window.setTimeout(() => openSheet("manual"), 220);
      }}
      className={cn(
        "flex w-full items-center gap-3 text-left",
        variant === "sheet"
          ? "oh-press min-h-[60px] border-b border-oh-border/70 px-1 last:border-b-0"
          : "rounded-oh-control px-3 py-2.5 transition-colors hover:bg-oh-muted",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col justify-center">
        <span className={cn("font-semibold", variant === "sheet" ? "text-base" : "text-sm")}>{tx("Instalar la app", "Install the app")}</span>
        <span className={cn("text-oh-subtle", variant === "sheet" ? "text-[13px]" : "text-xs")}>{hint}</span>
      </span>
      <Download className="h-[18px] w-[18px] shrink-0 text-oh-gold-ink" aria-hidden />
    </button>
  );
});

/** Tarjeta para el perfil. */
export function InstallAppCard({ className }: { className?: string }) {
  const { tx } = useI18n();
  const show = useShowInstallEntry();
  const installed = usePwaInstall((s) => s.installed);
  const openSheet = usePwaInstall((s) => s.openSheet);
  if (!show) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card", className)}>
      <AppIdentity size={48} />
      <p className="min-w-[180px] flex-1 text-sm text-oh-subtle">
        {installed
          ? tx("Ya la tienes instalada. ¿No la encuentras?", "You already have it installed. Can't find it?")
          : tx("Ten Ohara en tu pantalla de inicio: un toque y a pantalla completa.", "Keep Ohara on your home screen: one tap, full screen.")}
      </p>
      <Button variant="secondary" onClick={() => openSheet("manual")}>
        <Download className="h-4 w-4" aria-hidden />
        {installed ? tx("Ver cómo", "Show me") : tx("Instalar la app", "Install the app")}
      </Button>
    </div>
  );
}
