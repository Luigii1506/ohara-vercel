"use client";

import { forwardRef } from "react";
import Link from "next/link";
import { Bell, BellOff, BellRing, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useUser } from "@/app/context/UserContext";
import { Button } from "@/components/oh";
import { SwitchRow } from "@/components/oh/cardFilterPickers";
import { usePush } from "@/lib/push/pushStore";
import { usePwaInstall } from "@/lib/pwa/installStore";
import { cn } from "@/lib/utils";

/**
 * Notificaciones: lo que la persona ve y toca (dueño 2026-12-24). La MISMA pieza en el aviso «¿Te avisamos?», el menú
 * y /perfil: qué le llega, activarlas, sus dos interruptores (Novedades · Berries) y apagarlas en este teléfono.
 */

/** Se ve algo de notificaciones (sin llaves o sin soporte, todo se esconde). */
export function usePushAvailable() {
  const support = usePush((s) => s.support);
  return support === "ready" || support === "denied" || support === "needs-install";
}

/** Qué le llega (antes de activarlas). */
export function PushBenefits({ className }: { className?: string }) {
  const { tx } = useI18n();
  const items = [
    tx("Novedades de Ohara: Mystery nuevos, sets y promociones.", "Ohara news: new Mystery packs, sets and deals."),
    tx("Cuando tengas Berries por reclamar (con tu cuenta).", "When you have Berries to claim (with your account)."),
  ];
  return (
    <ul className={cn("flex flex-col gap-2.5", className)}>
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5 text-[15px] text-oh-ink">
          <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-oh-gold-ink" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Contenido completo según el estado (para el aviso y el perfil). */
export function PushSettings({ compact = false }: { compact?: boolean }) {
  const { tx } = useI18n();
  const { userId } = useUser();
  const support = usePush((s) => s.support);
  const subscribed = usePush((s) => s.subscribed);
  const topics = usePush((s) => s.topics);
  const busy = usePush((s) => s.busy);
  const error = usePush((s) => s.error);
  const enable = usePush((s) => s.enable);
  const disable = usePush((s) => s.disable);
  const setTopic = usePush((s) => s.setTopic);
  const openInstall = usePwaInstall((s) => s.openSheet);
  const closePrompt = usePush((s) => s.closePrompt);

  const errorText =
    error === "enable"
      ? tx("No se pudieron activar. Intenta otra vez.", "Couldn't turn them on. Try again.")
      : error === "save"
        ? tx("No se guardó. Intenta otra vez.", "Not saved. Try again.")
        : null;

  if (support === "needs-install") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-oh-ink">
          {tx(
            "En iPhone y iPad las notificaciones llegan a la app instalada. Instálala y actívalas desde ahí.",
            "On iPhone and iPad, notifications go to the installed app. Install it and turn them on from there.",
          )}
        </p>
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => {
            closePrompt();
            window.setTimeout(() => openInstall("manual"), 220);
          }}
        >
          {tx("Instalar la app", "Install the app")}
        </Button>
      </div>
    );
  }

  if (support === "denied") {
    return (
      <p className="flex items-start gap-2.5 rounded-oh-card bg-oh-muted p-3.5 text-[15px] text-oh-ink">
        <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-oh-subtle" aria-hidden />
        <span>
          {tx(
            "Las bloqueaste en este teléfono. Para activarlas, permite las notificaciones de Ohara en los ajustes de tu navegador o de tu teléfono.",
            "You blocked them on this device. To turn them on, allow Ohara's notifications in your browser or phone settings.",
          )}
        </span>
      </p>
    );
  }

  if (support !== "ready") return null;

  if (!subscribed) {
    return (
      <div className="flex flex-col gap-4">
        {compact ? null : <PushBenefits />}
        <Button onClick={() => void enable()} disabled={busy} size="lg" className="self-start">
          <BellRing className="h-5 w-5" aria-hidden />
          {tx("Activar notificaciones", "Turn on notifications")}
        </Button>
        {errorText ? <p className="text-sm font-semibold text-oh-live">{errorText}</p> : null}
        <p className="text-xs text-oh-subtle">{tx("Las apagas cuando quieras aquí mismo.", "Turn them off anytime right here.")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <SwitchRow
        on={topics.includes("news")}
        onChange={(on) => void setTopic("news", on)}
        label={tx("Novedades de Ohara", "Ohara news")}
        hint={tx("Mystery nuevos, sets y promociones.", "New Mystery packs, sets and deals.")}
      />
      {userId ? (
        <SwitchRow
          on={topics.includes("berries")}
          onChange={(on) => void setTopic("berries", on)}
          label={tx("Berries por reclamar", "Berries to claim")}
          hint={tx("Máximo una al día, en la tarde.", "At most one a day, in the evening.")}
        />
      ) : (
        <p className="rounded-oh-control border border-dashed border-oh-border-strong px-4 py-3 text-sm text-oh-subtle">
          {tx("¿Quieres que te avisemos de tus Berries? ", "Want reminders about your Berries? ")}
          <Link href="/login" onClick={closePrompt} className="font-semibold text-oh-gold-ink underline underline-offset-4">
            {tx("Inicia sesión", "Sign in")}
          </Link>
        </p>
      )}
      {errorText ? <p className="text-sm font-semibold text-oh-live">{errorText}</p> : null}
      <button
        type="button"
        onClick={() => void disable()}
        disabled={busy}
        className="mt-1 self-start text-sm font-semibold text-oh-subtle underline underline-offset-4 hover:text-oh-ink disabled:opacity-50"
      >
        {tx("Apagar en este teléfono", "Turn off on this device")}
      </button>
    </div>
  );
}

/** Tarjeta del perfil (bloque «App»). */
export function PushSettingsCard({ className }: { className?: string }) {
  const { tx } = useI18n();
  const available = usePushAvailable();
  const subscribed = usePush((s) => s.subscribed);
  const support = usePush((s) => s.support);
  if (!available) return null;
  const status =
    support === "denied"
      ? tx("Bloqueadas en este teléfono", "Blocked on this device")
      : support === "needs-install"
        ? tx("Primero instala la app", "Install the app first")
        : subscribed
          ? tx("Activadas en este teléfono", "On for this device")
          : tx("Apagadas en este teléfono", "Off on this device");
  return (
    <div className={cn("flex flex-col gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card", className)}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control bg-oh-muted text-oh-gold-ink">
          <Bell className="h-5 w-5" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] font-bold text-oh-heading">{tx("Notificaciones", "Notifications")}</span>
          <span className="text-xs text-oh-subtle">{status}</span>
        </span>
      </div>
      <PushSettings />
    </div>
  );
}

/** Renglón del menú (hoja «Más» y menú de tu foto): abre el aviso con los ajustes. Acepta `asChild` de Radix. */
export const PushMenuRow = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant: "sheet" | "popover"; onOpen?: () => void }
>(function PushMenuRow({ variant, onOpen, onClick, className, ...rest }, ref) {
  const { tx } = useI18n();
  const available = usePushAvailable();
  const support = usePush((s) => s.support);
  const subscribed = usePush((s) => s.subscribed);
  const openPrompt = usePush((s) => s.openPrompt);
  if (!available) return null;
  const hint = subscribed
    ? tx("Activadas · cambiar qué te llega", "On · change what you get")
    : support === "needs-install"
      ? tx("Instala la app para activarlas", "Install the app to turn them on")
      : support === "denied"
        ? tx("Bloqueadas en este teléfono", "Blocked on this device")
        : tx("Novedades y Berries por reclamar", "News and Berries to claim");
  const Icon = subscribed ? BellRing : Bell;
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        onOpen?.();
        // El menú se cierra primero: el aviso se abre cuando ya no hay otra ventana encima.
        window.setTimeout(() => openPrompt("manual"), 220);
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
        <span className={cn("font-semibold", variant === "sheet" ? "text-base" : "text-sm")}>{tx("Notificaciones", "Notifications")}</span>
        <span className={cn("text-oh-subtle", variant === "sheet" ? "text-[13px]" : "text-xs")}>{hint}</span>
      </span>
      <Icon className="h-[18px] w-[18px] shrink-0 text-oh-gold-ink" aria-hidden />
    </button>
  );
});
