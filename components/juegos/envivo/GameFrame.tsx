"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { From, LiveChat, useVoiceButton } from "@/components/juegos/envivo/LiveChat";
import { Waves } from "@/components/juegos/envivo/LivePanel";
import { callaJuego } from "@/components/juegos/envivo/sonido";
import { live, useLive } from "@/components/juegos/envivo/vivo";
import { LinkActions, LinkIcon } from "@/components/juegos/invita/LinkShare";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useMediaQuery } from "@/components/oh/useMedia";
import { cn } from "@/lib/utils";

/** Girado un cuarto de vuelta, sin meterse a la cámara ni a la orilla de abajo del teléfono. `--gf-*` = lo que adentro se mide con la pantalla. */
const TURNED = {
  width: "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))",
  height: "100vw",
  transform: "translate(100vw, env(safe-area-inset-top)) rotate(90deg)",
  "--gf-top": "0px",
  "--gf-chat": "48vw",
} as React.CSSProperties;

/**
 * El juego abierto DENTRO de /juegos (dueño 2026-12-26): así no se sale de la sala, y con el live (`live`) sigue oyendo y leyendo. Si fuera otra página, la voz de Ohara se cortaría al entrar y el
 * teléfono pediría otro toque. La barra del live tiene su propio espacio arriba (en computadora, una columna a la derecha): nunca tapa el
 * juego ni le quita toques. Los últimos comentarios se ven SIEMPRE; tocarlos abre el chat completo encima.
 *
 * El juego no sabe que está adentro, salvo seis cosas: el sonido que ya se prendió en la sala (./sonido.ts), `--sat` (la orilla de arriba ya la cuida la barra), «habla» (baja su música,
 * public/juegos/motor/habla.js), «salir» (public/juegos/motor/sala.js), «acuesta» (se juega acostado: ver `TURNED`) y `oharaVoz` (prender o callar la voz desde su botón de sonido,
 * public/juegos/motor/botonera.js).
 */
export function GameFrame({ href, live: onAir, watching, waiting = false, link = null, onClose }: { href: string; live: boolean; /** Solo la está viendo (la sala privada del admin): lleva su propia barra para salirse, que el juego no trae. */ watching: boolean; /** Su mesa todavía no empieza: puede salirse a ver lo demás y su lugar lo espera. */ waiting?: boolean; /** Es la sala privada de quien la ve: su link y su QR, siempre a la vista. */ link?: string | null; /** `entra` = que entre solo a la mesa que tenga ahora. */ onClose: (entra: boolean) => void }) {
  const { tx } = useI18n();
  const { habla, oigo, quiero } = useLive();
  const listening = quiero && oigo !== "toca";
  const frame = useRef<HTMLIFrameElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const talking = habla && oigo === "si";
  const voice = useRef({ on: talking, voz: listening });
  voice.current = { on: talking, voz: listening };

  const tellGame = useCallback(() => frame.current?.contentWindow?.postMessage({ ohara: "habla", ...voice.current }, window.location.origin), []);
  useEffect(tellGame, [talking, listening, tellGame]);
  useEffect(() => callaJuego, []);
  /** Tocó algo de afuera: el teclado regresa al juego. */
  const focusGame = useCallback(() => frame.current?.contentWindow?.focus(), []);

  // Se juega acostado y el teléfono está parado: se gira todo, también la barra del live.
  const [sideways, setSideways] = useState(false);
  useEffect(() => setSideways(false), [href]); // otra mesa puede ser otro juego
  const upright = useMediaQuery("(orientation: portrait)");
  const turned = sideways && upright;
  /** La orilla de arriba ya la cuidamos aquí: el juego no la vuelve a sumar. */
  const bar = watching || ((link !== null || waiting) && !onAir);
  const leave = watching || waiting;
  const covered = onAir || bar || turned;
  const trimGame = useCallback(() => {
    const style = frame.current?.contentDocument?.documentElement?.style;
    if (covered) style?.setProperty("--sat", "0px");
    else style?.removeProperty("--sat");
  }, [covered]);
  useEffect(trimGame, [trimGame]);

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
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.ohara === "salir") close.current(event.data.entra === true);
      if (event.data?.ohara === "acuesta") setSideways(event.data.on === true);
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
    trimGame();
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
    // Directo (no por mensaje): el iPhone solo deja sonar lo que pasa en el mismo toque.
    (page as Window & { oharaVoz?: (on: boolean) => void }).oharaVoz = (on) => (on ? live.oir(true) : live.callar());
    page.focus();
    tellGame();
  };

  return createPortal(
    <div className="fixed inset-0 z-[9000] h-[100dvh] overflow-hidden bg-[#0d2340] font-oh-sans text-white" role="dialog" aria-modal="true" aria-label={tx("Juego", "Game")}>
      <div className={cn("flex flex-col lg:flex-row-reverse", turned ? "absolute left-0 top-0 origin-top-left" : "h-full")} style={turned ? TURNED : undefined}>
        {onAir ? <LiveBar link={watching ? null : link} onDone={focusGame} onLeave={waiting && !watching ? () => close.current(false) : null} /> : null}
        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
          {bar ? (
            <div className={cn("shrink-0 pl-[max(16px,env(safe-area-inset-left))] pr-[max(8px,env(safe-area-inset-right))]", !onAir && "pt-[var(--gf-top,env(safe-area-inset-top))]")}>
              <div className="flex h-[54px] items-center justify-between gap-3">
                <span className={cn("min-w-0 flex-1 truncate text-[15px] font-semibold", watching && link && "max-sm:hidden")}>{watching ? tx("Viendo la partida", "Watching the game") : link ? tx("Tu sala privada", "Your private room") : tx("Esperando a que empiece", "Waiting to start")}</span>
                {link ? <LinkActions link={link} onBar size="sm" onDone={focusGame} /> : null}
                {leave ? <Leave onLeave={() => close.current(false)} /> : null}
              </div>
            </div>
          ) : null}
          <iframe ref={frame} src={href} title={tx("Juego de Ohara chan", "Ohara chan’s game")} allow="autoplay; fullscreen; screen-wake-lock; vibrate" onLoad={loaded} className="min-h-0 w-full min-w-0 flex-1 border-0" />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const { tx } = useI18n();
  return (
    <button type="button" onClick={onLeave} className="oh-press h-10 shrink-0 rounded-oh-control bg-white/15 px-4 text-sm font-bold">
      {tx("Salir", "Exit")}
    </button>
  );
}

function LiveBar({ link, onDone, onLeave }: { link: string | null; onDone: () => void; /** Mientras su mesa no empieza. */ onLeave: (() => void) | null }) {
  const { tx } = useI18n();
  const { chat } = useLive();
  const voice = useVoiceButton();
  const [full, setFull] = useState(false);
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
      <div className="relative z-10 shrink-0 border-b border-white/15 pl-[max(8px,env(safe-area-inset-left))] pr-[max(8px,env(safe-area-inset-right))] pt-[var(--gf-top,env(safe-area-inset-top))] lg:hidden">
        <div className="flex h-[54px] items-center gap-2 py-1.5">
          {speaker}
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
          {link ? <LinkIcon link={link} onDone={onDone} /> : null}
          {onLeave ? <Leave onLeave={onLeave} /> : null}
          <button
            type="button"
            onClick={() => setFull((v) => !v)}
            aria-expanded={full}
            aria-label={full ? tx("Ver menos chat", "See less chat") : tx("Ver más chat", "See more chat")}
            className="oh-press grid h-10 w-10 shrink-0 place-items-center rounded-oh-control bg-white/10"
          >
            <ChevronDown className={cn("h-5 w-5 transition-transform", full && "rotate-180")} aria-hidden />
          </button>
        </div>
        {full ? <LiveChat dark className="absolute inset-x-0 top-full h-[var(--gf-chat,48dvh)] border-b border-white/15 bg-[#0d2340f2] p-4 shadow-2xl" /> : null}
      </div>
      {/* Computadora: una columna a la derecha. */}
      <aside className="hidden w-[330px] shrink-0 flex-col gap-3 border-l border-white/15 p-4 lg:flex">
        <div className="flex items-center gap-3">
          {speaker}
          <span className="min-w-0 text-[15px] font-semibold leading-snug" aria-live="polite">
            {voice.label}
          </span>
        </div>
        {onLeave ? <Leave onLeave={onLeave} /> : null}
        {link ? <LinkActions link={link} onBar size="sm" onDone={onDone} /> : null}
        <LiveChat dark className="flex-1" />
      </aside>
    </>
  );
}
