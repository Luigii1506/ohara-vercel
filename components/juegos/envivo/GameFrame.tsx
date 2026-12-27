"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MessageCircle, X } from "lucide-react";
import { From, LiveChat, useVoiceButton } from "@/components/juegos/envivo/LiveChat";
import { Waves } from "@/components/juegos/envivo/LivePanel";
import { live, useLive } from "@/components/juegos/envivo/vivo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { cn } from "@/lib/utils";

/**
 * El juego abierto DENTRO de /juegos mientras hay live (dueño 2026-12-26). Si fuera otra página, la voz de Ohara se cortaría al entrar y el
 * teléfono pediría otro toque. La barra del live tiene su propio espacio arriba (en computadora, una columna a la derecha): nunca tapa el
 * juego ni le quita toques. Tocar los comentarios abre el chat completo encima; se pueden quitar y queda solo la voz.
 *
 * El juego no sabe que está adentro, salvo tres cosas: `--sat` (la orilla de arriba ya la cuida la barra), «habla» (baja su música,
 * public/juegos/motor/habla.js) y «salir» (public/juegos/motor/sala.js).
 */
const SHOWN = "ohara-vivo-chat";

export function GameFrame({ href, onClose }: { href: string; /** `entra` = que entre solo a la mesa que tenga ahora. */ onClose: (entra: boolean) => void }) {
  const { tx } = useI18n();
  const { habla, oigo } = useLive();
  const frame = useRef<HTMLIFrameElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const talking = habla && oigo === "si";
  const talkingRef = useRef(talking);
  talkingRef.current = talking;

  const tellGame = useCallback(() => frame.current?.contentWindow?.postMessage({ ohara: "habla", on: talkingRef.current }, window.location.origin), []);
  useEffect(tellGame, [talking, tellGame]);

  // «Atrás» del teléfono cierra el juego, no la página.
  useEffect(() => {
    document.documentElement.setAttribute("data-jugando", "");
    window.history.pushState(null, "", `${window.location.pathname}${window.location.search}#jugando`);
    let gone = false;
    const back = () => {
      gone = true;
      close.current(false);
    };
    const message = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && event.data?.ohara === "salir") close.current(event.data.entra === true);
    };
    window.addEventListener("popstate", back);
    window.addEventListener("message", message);
    return () => {
      document.documentElement.removeAttribute("data-jugando");
      window.removeEventListener("popstate", back);
      window.removeEventListener("message", message);
      if (!gone && window.location.hash === "#jugando") window.history.replaceState(null, "", window.location.pathname + window.location.search);
    };
  }, []);

  const loaded = () => {
    const page = frame.current?.contentWindow;
    if (!page) return;
    // Se salió del juego por su cuenta: aquí ya está /juegos.
    if (!/^\/juegos\/[a-z]+\/(index\.html)?$/.test(page.location.pathname)) return close.current(false);
    page.document.documentElement.style.setProperty("--sat", "0px");
    // «Volver a Ohara», «Salir»: cierran esto en vez de abrir la web adentro.
    page.document.addEventListener(
      "click",
      (event) => {
        const link = (event.target as Element | null)?.closest?.("a[href]");
        if (!link) return;
        event.preventDefault();
        close.current(false);
      },
      true,
    );
    // Si el teléfono no dejó sonar la voz todavía, cualquier toque del juego la suelta.
    for (const kind of ["pointerup", "touchend", "click"]) page.document.addEventListener(kind, () => live.prepara(), { passive: true, capture: true });
    page.focus();
    tellGame();
  };

  return createPortal(
    <div className="fixed inset-0 z-[9000] flex h-[100dvh] flex-col bg-[#0d2340] font-oh-sans text-white lg:flex-row-reverse" role="dialog" aria-modal="true" aria-label={tx("Juego", "Game")}>
      <LiveBar />
      <iframe ref={frame} src={href} title={tx("Juego de Ohara chan", "Ohara chan’s game")} allow="autoplay; fullscreen; screen-wake-lock; vibrate" onLoad={loaded} className="min-h-0 w-full min-w-0 flex-1 border-0" />
    </div>,
    document.body,
  );
}

function LiveBar() {
  const { tx } = useI18n();
  const { chat } = useLive();
  const voice = useVoiceButton();
  const [shown, setShown] = useState(true);
  const [full, setFull] = useState(false);
  useEffect(() => {
    try {
      setShown(localStorage.getItem(SHOWN) !== "0");
    } catch {
      // Navegador que no guarda nada.
    }
  }, []);
  const show = (next: boolean) => {
    setShown(next);
    setFull(false);
    try {
      localStorage.setItem(SHOWN, next ? "1" : "0");
    } catch {
      // Navegador que no guarda nada.
    }
  };
  const last = chat.slice(-2);
  const speaker = (
    <button
      type="button"
      onClick={voice.toggle}
      aria-pressed={voice.on}
      aria-label={voice.on && !voice.asks ? `${voice.label}. ${tx("Callar", "Mute")}` : voice.label}
      className={cn("oh-press flex h-10 shrink-0 items-center gap-2 rounded-oh-control px-3 text-sm font-bold", voice.asks ? "bg-oh-gold text-oh-on-gold" : "bg-white/10")}
    >
      {voice.talking ? <Waves on /> : <voice.Icon className="h-5 w-5" aria-hidden />}
      {voice.asks ? tx("Oír", "Listen") : null}
    </button>
  );
  return (
    <>
      {/* Celular y tableta: una barra arriba. */}
      <div className="relative z-10 shrink-0 border-b border-white/15 pl-[max(8px,env(safe-area-inset-left))] pr-[max(8px,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] lg:hidden">
        <div className={cn("flex items-center gap-2 py-1.5", shown ? "h-[54px]" : "h-[46px]")}>
          {speaker}
          {shown ? (
            <button type="button" onClick={() => setFull((v) => !v)} aria-expanded={full} aria-label={tx("Ver todo el chat del live", "See the full live chat")} className="flex h-full min-w-0 flex-1 flex-col justify-center gap-0.5 text-left text-[14px] leading-tight">
              {last.length ? (
                last.map((c) => (
                  <span key={c.id} className="oh-rise flex min-w-0 items-center gap-1">
                    <From platform={c.platform} className="text-oh-gold" />
                    <span className="truncate">
                      <b className="font-semibold text-oh-gold">@{c.user}</b> {c.text}
                    </span>
                  </span>
                ))
              ) : (
                <span className="truncate text-white/75">{tx("Aquí salen los comentarios del live", "Live comments show up here")}</span>
              )}
            </button>
          ) : (
            <span className="min-w-0 flex-1 truncate text-sm text-white/75">{voice.label}</span>
          )}
          <button
            type="button"
            onClick={() => (full ? setFull(false) : show(!shown))}
            aria-label={full ? tx("Cerrar el chat", "Close chat") : shown ? tx("Quitar los comentarios", "Hide comments") : tx("Ver los comentarios", "Show comments")}
            className="oh-press grid h-10 w-10 shrink-0 place-items-center rounded-oh-control bg-white/10"
          >
            {full ? <ChevronDown className="h-5 w-5 rotate-180" aria-hidden /> : shown ? <X className="h-5 w-5" aria-hidden /> : <MessageCircle className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {full ? <LiveChat dark className="absolute inset-x-0 top-full h-[48dvh] border-b border-white/15 bg-[#0d2340f2] p-4 shadow-2xl" /> : null}
      </div>
      {/* Computadora: una columna a la derecha. */}
      <aside className="hidden w-[330px] shrink-0 flex-col gap-3 border-l border-white/15 p-4 lg:flex">
        <div className="flex items-center gap-3">
          {speaker}
          <span className="min-w-0 text-[15px] font-semibold leading-snug" aria-live="polite">
            {voice.label}
          </span>
        </div>
        <LiveChat dark className="flex-1" />
      </aside>
    </>
  );
}
