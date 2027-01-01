"use client";

import { useEffect, useRef, useState } from "react";
import * as RD from "@radix-ui/react-dialog";
import QRCode from "react-qr-code";
import { Check, Copy, QrCode, X } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, IconButton } from "@/components/oh";
import { roomLinkHref } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * El link de la sala: UNO para todos. Cada quien lo abre y escribe su nombre (lib/chests/link.ts).
 * Copiarlo o enseñar su QR está SIEMPRE a la mano mientras haya sala (dueño 2027-01-01): en su tarjeta (`LinkShare`), al bajar o en el ranking
 * (`LinkDock`) y dentro del juego (`GameFrame`, con `LinkActions` o `LinkIcon`).
 */
const urlOf = (link: string) => `${window.location.origin}${roomLinkHref(link)}`;

function CopyButton({ link, onBar, className, onDone }: { link: string; onBar?: boolean; className?: string; onDone?: () => void }) {
  const { tx } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(urlOf(link));
      setCopied(true);
    } catch {
      window.prompt(tx("Copia el link", "Copy the link"), urlOf(link));
    }
    onDone?.();
  };
  return (
    <Button variant={onBar ? "onBar" : "primary"} className={className} onClick={() => void copy()}>
      {copied ? <Check className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
      <span aria-live="polite">{copied ? tx("Copiado", "Copied") : tx("Copiar link", "Copy link")}</span>
    </Button>
  );
}

/** El QR en grande, para que lo escaneen de tu pantalla. Va encima de todo, también del juego abierto. */
function QrDialog({ link, open, onClose }: { link: string; open: boolean; onClose: () => void }) {
  const { tx } = useI18n();
  return (
    <RD.Root open={open} onOpenChange={(on) => (on ? null : onClose())}>
      <RD.Portal>
        <RD.Overlay className="oh-overlay fixed inset-0 z-[9500] bg-black/60" />
        <RD.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-[9501] flex max-h-[calc(100dvh-16px)] w-[min(360px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-oh-modal border border-oh-border bg-oh-raised p-5 font-oh-sans text-oh-ink shadow-oh-pop outline-none [@media(max-height:480px)]:w-[min(560px,calc(100vw-32px))] [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:p-3">
          <div className="flex items-center justify-between gap-3">
            <RD.Title className="font-oh-display text-xl text-oh-heading">{tx("Escanea y entra", "Scan to join")}</RD.Title>
            <RD.Close asChild>
              <IconButton tone="ghost" aria-label={tx("Cerrar", "Close")}>
                <X className="h-5 w-5" aria-hidden />
              </IconButton>
            </RD.Close>
          </div>
          <div className="self-center rounded-oh-control bg-white p-3">
            <QRCode value={urlOf(link)} size={264} fgColor="#102642" bgColor="#FFFFFF" style={{ width: "min(264px, calc(100vw - 96px), calc(100dvh - 170px))", height: "auto" }} />
          </div>
          <CopyButton link={link} className="h-12 w-full" />
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

/** «Copiar link» + «QR». `onDone` = ya se usó (dentro del juego: el teclado regresa al juego). */
export function LinkActions({ link, onBar, size = "md", className, onDone }: { link: string; /** Sobre azul marino. */ onBar?: boolean; size?: "sm" | "md"; className?: string; onDone?: () => void }) {
  const [qr, setQr] = useState(false);
  const { tx } = useI18n();
  const height = size === "sm" ? "h-10 px-3 text-sm" : "h-12";
  return (
    <div className={cn("flex gap-2", className)}>
      <CopyButton link={link} onBar={onBar} className={cn("min-w-0 flex-1 whitespace-nowrap", height)} onDone={onDone} />
      <Button variant={onBar ? "onBarSecondary" : "secondary"} className={cn("shrink-0", height)} aria-haspopup="dialog" aria-label={tx("Mostrar QR", "Show QR code")} onClick={() => setQr(true)}>
        <QrCode className="h-5 w-5" aria-hidden />
        QR
      </Button>
      <QrDialog link={link} open={qr} onClose={() => (setQr(false), onDone?.())} />
    </div>
  );
}

/** Donde casi no hay lugar (la barra del live en el celular): un botón que abre el QR con su «Copiar link». */
export function LinkIcon({ link, onDone }: { link: string; onDone?: () => void }) {
  const { tx } = useI18n();
  const [qr, setQr] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={tx("Link y QR de tu sala", "Your room’s link and QR code")} onClick={() => setQr(true)} className="oh-press grid h-10 w-10 shrink-0 place-items-center rounded-oh-control bg-white/10">
        <QrCode className="h-5 w-5" aria-hidden />
      </button>
      <QrDialog link={link} open={qr} onClose={() => (setQr(false), onDone?.())} />
    </>
  );
}

/** En la tarjeta de la sala. `onSeen` = si sus botones se ven ahorita: mientras no, sale `LinkDock`. */
export function LinkShare({ link, onSeen }: { link: string; onSeen: (seen: boolean) => void }) {
  const { tx } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const tell = useRef(onSeen);
  tell.current = onSeen;
  useEffect(() => {
    if (!box.current) return;
    // Sin contar lo que tapan la barra de arriba y las pestañas de abajo.
    const watch = new IntersectionObserver(([entry]) => tell.current(entry.isIntersecting), { threshold: 0.95, rootMargin: "-64px 0px -72px 0px" });
    watch.observe(box.current);
    return () => {
      watch.disconnect();
      tell.current(false);
    };
  }, []);
  return (
    <div className="flex flex-col gap-3 rounded-oh-control border border-oh-gold/45 bg-oh-gold-soft p-3">
      <p className="text-sm text-oh-ink">{tx("Manda este link a todos: cada quien pone su nombre y entra. No necesitan cuenta.", "Send this link to everyone: each person types their name and joins. No account needed.")}</p>
      <div ref={box}>
        <LinkActions link={link} />
      </div>
    </div>
  );
}

/** Flotando en la página cuando los de la tarjeta no se ven: arriba de las pestañas en celular, en la esquina en computadora. */
export function LinkDock({ link }: { link: string }) {
  const { tx } = useI18n();
  return (
    <aside
      aria-label={tx("Link de tu sala", "Your room’s link")}
      className="oh-rise fixed inset-x-3 bottom-[calc(var(--oh-tabbar-h,64px)+env(safe-area-inset-bottom)+11px)] z-40 rounded-[14px] bg-oh-bar p-2 font-oh-sans text-oh-on-bar shadow-[0_10px_30px_-8px_rgb(16_38_66/0.55),0_2px_6px_rgb(0_0_0/0.12)] md:inset-x-auto md:bottom-8 md:right-8 md:w-[300px]"
    >
      <LinkActions link={link} onBar />
    </aside>
  );
}
