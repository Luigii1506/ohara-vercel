"use client";

import { LiveChat, useVoiceButton } from "@/components/juegos/envivo/LiveChat";
import { useI18n } from "@/components/i18n/I18nProvider";
import { btnGhost, btnInk } from "@/components/shop/kit";
import { cn } from "@/lib/utils";

/**
 * El live en /juegos (dueño 2026-12-26: «que puedan leer comentarios y escuchar el stream» mientras esperan). Solo se lee: para escribir
 * siguen usando Palmstreet o TikTok.
 */
export function LivePanel() {
  const { tx } = useI18n();
  const voice = useVoiceButton();
  return (
    <section aria-labelledby="el-live" className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
      <h2 id="el-live" className="flex items-center gap-2 font-oh-display text-xl text-oh-heading">
        <span className="oh-live-dot h-2 w-2 rounded-full bg-oh-live" aria-hidden />
        {tx("Sigue en el live", "Stay in the live")}
      </h2>
      {voice.asks ? (
        <button type="button" onClick={voice.toggle} className={cn(btnInk, "h-12 w-full")}>
          <voice.Icon className="h-5 w-5" aria-hidden />
          {voice.label}
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2.5 text-[15px] font-semibold text-oh-heading" aria-live="polite">
            <Waves on={voice.talking} />
            {voice.label}
          </p>
          <button type="button" onClick={voice.toggle} className={cn(btnGhost, "h-10 shrink-0")}>
            {tx("Callar", "Mute")}
          </button>
        </div>
      )}
      <LiveChat className="h-72 rounded-oh-control bg-oh-bg p-3 lg:h-80" />
      <p className="text-[13px] leading-snug text-oh-subtle">
        {tx("Para escribir, usa el chat de Palmstreet o TikTok. ¿Se oye doble? Cierra el live allá.", "To chat, use Palmstreet or TikTok. Hearing it twice? Close the live over there.")}
      </p>
    </section>
  );
}

/** Tres barritas que se mueven mientras habla. */
export function Waves({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center gap-[3px] text-oh-gold", className)} aria-hidden>
      {[0, 160, 320].map((delay) => (
        <i key={delay} style={{ animationDelay: `${delay}ms` }} className={cn("w-[3px] rounded-full bg-current", on ? "oh-habla h-full" : "h-1.5")} />
      ))}
    </span>
  );
}
