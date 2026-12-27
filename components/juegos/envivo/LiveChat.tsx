"use client";

import { useEffect, useRef } from "react";
import { HeadphoneOff, Headphones, Palmtree } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { live, useLive, type LiveComment } from "@/components/juegos/envivo/vivo";
import { TikTokGlyph } from "@/components/live-stream/PlatformIcon";
import { cn } from "@/lib/utils";

/** De dónde escribe: palmera o nota de TikTok. */
export function From({ platform, className }: { platform: LiveComment["platform"]; className?: string }) {
  return platform === "tiktok" ? <TikTokGlyph className={cn("h-3.5 w-3.5 shrink-0", className)} /> : <Palmtree className={cn("h-3.5 w-3.5 shrink-0", className)} aria-hidden />;
}

/** El chat del live, solo para leer: lo nuevo abajo. Si subes a leer algo de antes, no te jala. */
export function LiveChat({ dark = false, className }: { dark?: boolean; className?: string }) {
  const { tx } = useI18n();
  const { chat, on } = useLive();
  const box = useRef<HTMLDivElement>(null);
  const low = useRef(true);
  useEffect(() => {
    if (box.current && low.current) box.current.scrollTop = box.current.scrollHeight;
  }, [chat]);
  return (
    <div
      ref={box}
      tabIndex={0}
      role="log"
      aria-label={tx("Chat del live", "Live chat")}
      onScroll={(event) => {
        const el = event.currentTarget;
        low.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      }}
      className={cn("flex min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain", className)}
    >
      {chat.length ? (
        chat.map((c) => (
          <p key={c.id} className={cn("flex items-start gap-2 text-[15px] leading-snug first:mt-auto", dark ? "text-white" : "text-oh-ink")}>
            {c.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element -- fotos de Palmstreet y TikTok, ya chicas
              <img src={c.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-7 w-7 shrink-0 rounded-full object-cover" onError={(event) => (event.currentTarget.style.visibility = "hidden")} />
            ) : (
              <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold uppercase", dark ? "bg-white/15" : "bg-oh-gold-soft text-oh-heading")}>{c.user[0]}</span>
            )}
            <span className="min-w-0 pt-0.5 [overflow-wrap:anywhere]">
              <span className={cn("mr-1.5 inline-flex items-center gap-1 align-bottom font-semibold", dark ? "text-oh-gold" : "text-oh-heading")}>
                <From platform={c.platform} />@{c.user}
              </span>
              {c.text}
            </span>
          </p>
        ))
      ) : (
        <p className={cn("m-auto max-w-[26ch] text-center text-[15px]", dark ? "text-white/75" : "text-oh-subtle")}>
          {on ? tx("Aquí van a salir los comentarios del live.", "Comments from the live will show up here.") : tx("Conectando con el live…", "Connecting to the live…")}
        </p>
      )}
    </div>
  );
}

/** Prender o callar la voz de Ohara, con lo que está pasando en palabras. */
export function useVoiceButton() {
  const { tx } = useI18n();
  const { voz, habla, oigo, quiero } = useLive();
  const talking = oigo === "si" && habla;
  const label = !quiero
    ? tx("Oír a Ohara", "Listen to Ohara")
    : oigo === "toca"
      ? tx("Toca para oír a Ohara", "Tap to hear Ohara")
      : !voz
        ? tx("Ohara no ha prendido su micrófono", "Ohara’s mic is off right now")
        : oigo === "conectando"
          ? tx("Conectando la voz…", "Connecting the voice…")
          : talking
            ? tx("Ohara está hablando", "Ohara is talking")
            : tx("Oyendo a Ohara", "Listening to Ohara");
  return {
    label,
    talking,
    /** Hay que tocarlo para que suene. */
    asks: !quiero || oigo === "toca",
    on: quiero,
    Icon: quiero && oigo !== "toca" ? Headphones : HeadphoneOff,
    toggle: () => (oigo === "toca" ? live.prepara() : quiero ? live.callar() : live.oir(true)),
  };
}
