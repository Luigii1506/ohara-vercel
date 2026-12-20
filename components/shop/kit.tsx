"use client";

import Link from "next/link";
import { Lilita_One, Nunito } from "next/font/google";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Kit visual de la tienda pública (dueño 2026-12-19: «todas las secciones con el
 * mismo estilo»): /tienda, /mystery, /compras, /intercambios y /envio.
 * Mismo lenguaje que el overlay del stream: tinta + lima, stickers con borde y
 * sombra dura, Lilita One + Nunito, animaciones cortas. Celular primero.
 * Las carpetas (/lists) NO usan esto: se quedan como están.
 */

export const display = Lilita_One({ weight: "400", subsets: ["latin"], display: "swap" });
export const body = Nunito({ weight: ["600", "700", "800", "900"], subsets: ["latin"], display: "swap" });

export const INK = "#0E0E0E";
export const LIME = "#E0FF1A";
export const YELLOW = "#FFE600";
export const RED = "#FF3B3B";
export const PURPLE = "#A855F7";
export const SKY = "#38BDF8";
export const MINT = "#34D399";
export const PANEL = "#181818";

/** Sombra de sticker: aro + sombra dura desplazada. */
export const sticker = (offset = 6, ring = "#fff") => `0 0 0 3px ${ring}, ${offset}px ${offset}px 0 3px ${INK}`;
/** Contorno grueso para títulos. */
export const outline = (w: number, drop: number) =>
  `${w}px ${w}px 0 ${INK}, -${w}px ${w}px 0 ${INK}, ${w}px -${w}px 0 ${INK}, -${w}px -${w}px 0 ${INK}, 0 ${drop}px 0 ${INK}`;

// ─── Clases compartidas (botones y campos) ─────────────────────────────────

/** Botón principal: tinta con letra lima (sobre panel blanco). */
export const btnInk = `${display.className} shop-press inline-flex items-center justify-center gap-2 rounded-xl bg-[#0E0E0E] px-5 text-lg text-[#E0FF1A] transition disabled:cursor-not-allowed disabled:opacity-40`;
/** Botón lima (sobre fondo oscuro). */
export const btnLime = `${display.className} shop-press inline-flex items-center justify-center gap-2 rounded-xl bg-[#E0FF1A] px-5 text-lg text-[#0E0E0E] transition disabled:cursor-not-allowed disabled:opacity-40`;
/** Botón secundario sobre panel blanco. */
export const btnGhost =
  "shop-press inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-black text-[#0E0E0E] ring-2 ring-[#0E0E0E] transition hover:bg-neutral-50";
/** Botón secundario sobre fondo oscuro. */
export const btnDark =
  "shop-press inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-black text-white ring-2 ring-white/20 transition hover:bg-white/15";
/** Campo de texto sobre panel blanco. */
export const fieldCls =
  "h-12 w-full rounded-xl bg-neutral-100 px-3.5 text-base font-bold text-neutral-900 outline-none ring-2 ring-transparent transition placeholder:font-semibold placeholder:text-neutral-400 focus:bg-white focus:ring-[#0E0E0E] sm:text-[15px]";

export const stickerPanelStyle = (accent = LIME): CSSProperties => ({ boxShadow: `0 0 0 3px ${INK}, 7px 7px 0 3px ${accent}` });

// ─── Marco ───────────────────────────────────────────────────────────────

/** Página completa: fondo tinta, letra Nunito y las animaciones del kit. */
export function ShopShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`${body.className} min-h-full w-full min-w-0 flex-1 self-start overflow-x-clip ${className}`}
      style={{ background: INK, color: "#fff" }}
    >
      <style dangerouslySetInnerHTML={{ __html: SHOP_CSS }} />
      {children}
    </div>
  );
}

/** Link «← Tienda» para regresar al centro de todo. */
export function BackToShop({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/tienda"
      className={`shop-press inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-black text-white/85 ring-1 ring-white/15 transition hover:bg-white hover:text-black ${className}`}
    >
      ← Tienda
    </Link>
  );
}

/** Portada de cada página (sticker + título enorme + texto + lo que se agregue abajo). */
export function ShopHero({
  tag,
  title,
  accent,
  subtitle,
  aside,
  help,
  children,
  compact = false,
  home = false,
}: {
  tag: string;
  title: ReactNode;
  /** Segunda línea del título, en blanco. */
  accent?: ReactNode;
  subtitle?: ReactNode;
  /** Algo a la derecha del sticker (estado en vivo, etc.). */
  aside?: ReactNode;
  /** Botón «?» de la página. */
  help?: ReactNode;
  children?: ReactNode;
  compact?: boolean;
  /** La propia /tienda: sin «← Tienda». */
  home?: boolean;
}) {
  return (
    <header className={`shop-halftone relative overflow-hidden px-4 sm:px-8 ${compact ? "pb-7 pt-6 sm:pb-9 sm:pt-9" : "pb-9 pt-7 sm:pb-12 sm:pt-11"}`}>
      <div className="shop-rays pointer-events-none absolute -right-48 -top-48 h-[560px] w-[560px] opacity-25" aria-hidden />
      <div className="relative mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center gap-2">
          {home ? null : <BackToShop />}
          <span
            className={`${display.className} -rotate-2 rounded-lg px-3 py-1 text-sm tracking-wide`}
            style={{ background: LIME, color: INK, boxShadow: sticker(4) }}
          >
            {tag.startsWith("OHARA TCG · ") && !home ? (
              <>
                <span className="hidden sm:inline">OHARA TCG · </span>
                {tag.slice("OHARA TCG · ".length)}
              </>
            ) : (
              tag
            )}
          </span>
          {aside}
          {help ? <div className="ml-auto">{help}</div> : null}
        </div>
        <h1
          className={`${display.className} shop-title mt-5 leading-[0.92] ${compact ? "text-[42px] sm:text-[64px]" : "text-[48px] sm:text-[80px]"}`}
          style={{ color: LIME, textShadow: outline(4, 7) }}
        >
          {title}
          {accent ? (
            <>
              <br />
              <span style={{ color: "#fff" }}>{accent}</span>
            </>
          ) : null}
        </h1>
        {subtitle ? <div className="mt-4 max-w-2xl text-base font-bold text-white/80 sm:text-lg">{subtitle}</div> : null}
        {children ? <div className="mt-6">{children}</div> : null}
      </div>
    </header>
  );
}

/** Cifra grande en sticker (portadas). */
export function ShopStat({ label, value, sub, color = "#fff", dark = true }: { label: string; value: string; sub?: string; color?: string; dark?: boolean }) {
  return (
    <div className="shop-pop flex min-w-0 flex-col rounded-2xl px-4 py-3" style={{ background: color, color: dark ? INK : "#fff", boxShadow: sticker(5) }}>
      <span className="text-[11px] font-black uppercase tracking-wider opacity-70">{label}</span>
      <span className={`${display.className} truncate text-2xl leading-tight sm:text-3xl`}>{value}</span>
      {sub ? <span className="text-xs font-bold opacity-70">{sub}</span> : null}
    </div>
  );
}

/** Panel blanco tipo sticker (formularios, listas) sobre el fondo oscuro. */
export function StickerPanel({
  children,
  className = "",
  accent = LIME,
  style,
}: {
  children: ReactNode;
  className?: string;
  accent?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`shop-rise rounded-[22px] bg-white text-neutral-900 ${className}`} style={{ ...stickerPanelStyle(accent), ...style }}>
      {children}
    </div>
  );
}

/** Título de sección en la página. */
export function ShopSectionTitle({ emoji, children, right }: { emoji?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className={`${display.className} text-2xl leading-none sm:text-3xl`}>
        {emoji ? (
          <span className="mr-2" aria-hidden>
            {emoji}
          </span>
        ) : null}
        {children}
      </h2>
      {right}
    </div>
  );
}

/** Pestañas tipo sticker (segmentado). */
export function ShopTabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (value: T) => void;
  items: { value: T; label: string; badge?: number | null }[];
}) {
  return (
    <div className="inline-flex gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-white/15" role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={`shop-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-black transition ${
              active ? "bg-[#E0FF1A] text-[#0E0E0E]" : "text-white/75 hover:text-white"
            }`}
          >
            {item.label}
            {item.badge ? (
              <span className={`grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] ${active ? "bg-[#0E0E0E] text-[#E0FF1A]" : "bg-[#E0FF1A] text-[#0E0E0E]"}`}>
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Caja vacía / aviso grande. */
export function ShopEmpty({ emoji, title, text, children }: { emoji: string; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="shop-rise flex flex-col items-center gap-3 rounded-2xl px-6 py-12 text-center" style={{ background: PANEL, boxShadow: "0 0 0 2px #2a2a2a" }}>
      <span className="shop-float text-5xl" aria-hidden>
        {emoji}
      </span>
      <p className={`block ${display.className} text-2xl leading-tight`}>{title}</p>
      {text ? <div className="max-w-md text-sm font-bold text-white/65">{text}</div> : null}
      {children}
    </div>
  );
}

/** Esqueleto con brillo (cargando). */
export function ShopSkeleton({ className = "" }: { className?: string }) {
  return <div className={`shop-shimmer rounded-xl ${className}`} />;
}

/** Aviso de «necesitas cuenta» (Intercambios, etc.). */
export function LoginGate({ callbackUrl, title, text }: { callbackUrl: string; title: string; text: ReactNode }) {
  return (
    <StickerPanel className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-9 text-center" accent={YELLOW}>
      <span
        className="shop-float grid h-16 w-16 place-items-center rounded-2xl text-3xl"
        style={{ background: YELLOW, boxShadow: `0 0 0 3px ${INK}, 3px 3px 0 3px ${INK}` }}
        aria-hidden
      >
        🔒
      </span>
      <div className="flex flex-col gap-1.5">
        <p className={`block ${display.className} text-2xl leading-tight`}>{title}</p>
        <div className="text-sm font-semibold leading-snug text-neutral-600">{text}</div>
      </div>
      <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className={`${btnInk} h-12 w-full`}>
        Iniciar sesión →
      </Link>
      <p className="block text-xs font-bold text-neutral-400">Con Google o Discord. Es gratis y toma 10 segundos.</p>
    </StickerPanel>
  );
}

/** Pastilla «🔒 Con cuenta». */
export function NeedsLogin({ loggedIn }: { loggedIn: boolean }) {
  // Con sesión no se enseña nada (dueño 2026-12-19: «Ya entraste» sobraba).
  if (loggedIn) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black uppercase text-[#0E0E0E]">🔒 Necesitas cuenta</span>
  );
}

// ─── Ayuda «?» ────────────────────────────────────────────────────────────

export type HelpContent = {
  title: string;
  intro: string;
  steps: string[];
  terms?: { label: string; text: string; color?: string; dark?: boolean }[];
  notes?: string[];
};

/** El círculo «?» que abre la explicación. */
export function HelpButton({ onClick, label, text = "¿Cómo funciona?" }: { onClick: () => void; label: string; text?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={text}
      className="shop-help group flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-1 sm:pr-3"
      style={{ background: "#1e1e1e", boxShadow: "0 0 0 2px #333" }}
    >
      <span
        className={`${display.className} flex h-9 w-9 items-center justify-center rounded-full text-xl leading-none text-[#0E0E0E] transition-transform group-hover:rotate-12 group-active:scale-90`}
        style={{ background: YELLOW, boxShadow: `0 0 0 2.5px ${INK}, 2px 2px 0 2.5px ${INK}` }}
      >
        ?
      </span>
      <span className="hidden text-sm font-black text-white sm:inline">{text}</span>
    </button>
  );
}

/** Ventana de ayuda: hoja desde abajo en celular, al centro en escritorio. */
export function HelpSheet({ content, onClose }: { content: HelpContent; onClose: () => void }) {
  return (
    <ShopSheet onClose={onClose} labelledBy="shop-help-title">
      <div className="flex items-start gap-3 px-6 pb-3 pt-4 sm:pt-6">
        <span
          className={`${display.className} flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl`}
          style={{ background: YELLOW, boxShadow: `0 0 0 2.5px ${INK}, 2px 2px 0 2.5px ${INK}` }}
          aria-hidden
        >
          ?
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 id="shop-help-title" className={`${display.className} text-2xl leading-tight`}>
            {content.title}
          </h3>
          <p className="block text-sm font-bold text-neutral-500">{content.intro}</p>
        </div>
        <SheetClose onClose={onClose} />
      </div>

      <div className="overflow-y-auto px-6 pb-7">
        <ol className="flex flex-col gap-3.5">
          {content.steps.map((step, i) => (
            <li key={i} className="shop-rise flex gap-3" style={{ animationDelay: `${80 + i * 45}ms` }}>
              <span className={`${display.className} flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg`} style={{ background: INK, color: LIME }}>
                {i + 1}
              </span>
              <p className="block pt-1 text-[15px] font-semibold leading-snug">{step}</p>
            </li>
          ))}
        </ol>

        {content.terms?.length ? (
          <div className="mt-6 flex flex-col gap-2 rounded-2xl bg-neutral-100 p-4">
            <p className="block text-xs font-black uppercase tracking-wider text-neutral-500">Lo que vas a ver</p>
            {content.terms.map((term) => (
              <p key={term.label} className="text-sm font-semibold leading-snug">
                <span
                  className="mr-1.5 inline-block rounded-md px-1.5 py-0.5 text-xs font-black"
                  style={{ background: term.color ?? INK, color: term.dark ? INK : "#fff" }}
                >
                  {term.label}
                </span>
                {term.text}
              </p>
            ))}
          </div>
        ) : null}

        {content.notes?.length ? (
          <ul className="mt-5 flex flex-col gap-2">
            {content.notes.map((note) => (
              <li key={note} className="flex gap-2 text-sm font-semibold leading-snug text-neutral-600">
                <span aria-hidden>💡</span>
                {note}
              </li>
            ))}
          </ul>
        ) : null}

        <button type="button" onClick={onClose} className={`${btnInk} mt-7 h-12 w-full`}>
          ¡Entendido!
        </button>
      </div>
    </ShopSheet>
  );
}

export function SheetClose({ onClose, autoFocus = true }: { onClose: () => void; autoFocus?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClose}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-lg font-black text-neutral-900 transition hover:bg-neutral-200"
      aria-label="Cerrar"
    >
      ✕
    </button>
  );
}

/** Hoja/modal blanco del kit (Escape cierra, bloquea el scroll de atrás). */
export function ShopSheet({
  children,
  onClose,
  labelledBy,
  label,
  wide = false,
  accent = LIME,
  panelClassName = "",
}: {
  children: ReactNode;
  onClose: () => void;
  labelledBy?: string;
  label?: string;
  wide?: boolean;
  accent?: string;
  panelClassName?: string;
}) {
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);

  // Siempre en <body>: dentro de una barra con blur/transform el «fixed» se pegaba a la
  // barra (el panel salía desde el botón y no desde abajo de la pantalla).
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`${body.className} fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-label={label}
    >
      <style dangerouslySetInnerHTML={{ __html: SHOP_CSS }} />
      <button type="button" className="shop-fade absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-label="Cerrar" tabIndex={-1} />
      <div
        className={`shop-sheet relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white text-neutral-900 sm:rounded-[28px] ${
          wide ? "sm:max-w-3xl" : "sm:max-w-lg"
        } ${panelClassName}`}
        style={{ boxShadow: `0 0 0 3px ${INK}, 8px 8px 0 3px ${accent}` }}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-neutral-300 sm:hidden" aria-hidden />
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ─── Animaciones ──────────────────────────────────────────────────────────

export const SHOP_CSS = `
.shop-halftone {
  background-color: ${INK};
  background-image:
    radial-gradient(circle at 85% 10%, rgba(224,255,26,.22), transparent 45%),
    radial-gradient(rgba(224,255,26,.16) 1.3px, transparent 1.6px);
  background-size: 100% 100%, 14px 14px;
}
.shop-dots { background-image: radial-gradient(rgba(255,255,255,.22) 1.2px, transparent 1.5px); background-size: 12px 12px; }
.shop-rays {
  background: repeating-conic-gradient(from 0deg, ${YELLOW} 0deg 9deg, transparent 9deg 18deg);
  border-radius: 9999px;
  -webkit-mask-image: radial-gradient(circle, #000 20%, transparent 68%);
  mask-image: radial-gradient(circle, #000 20%, transparent 68%);
  animation: shop-spin 40s linear infinite;
}
.shop-title { animation: shop-in .6s cubic-bezier(.34,1.56,.64,1) both; transform-origin: left bottom; }
.shop-rise { animation: shop-rise .45s cubic-bezier(.22,1,.36,1) both; }
.shop-pop { animation: shop-pop .45s cubic-bezier(.34,1.56,.64,1) both; }
.shop-float { animation: shop-float 3.2s ease-in-out infinite; }
.shop-pulse { animation: shop-pulse 1.2s ease-in-out infinite; }
.shop-help { animation: shop-nudge 4.5s ease-in-out 1.2s 2; }
.shop-press { transition: transform .12s ease, background-color .15s ease, color .15s ease, opacity .15s ease; }
.shop-press:active:not(:disabled) { transform: translate(2px, 2px) scale(.98); }
.shop-lift { transition: transform .2s cubic-bezier(.22,1,.36,1); }
.shop-lift:hover { transform: translateY(-4px); }
.shop-lift:active { transform: translateY(-1px) scale(.985); transition-duration: .08s; }
.shop-tile { transition: transform .22s cubic-bezier(.34,1.56,.64,1); }
.shop-tile:hover { transform: translateY(-4px) rotate(-1.2deg); }
.shop-tile:active { transform: translateY(-1px) rotate(-.6deg) scale(.98); transition-duration: .08s; }
.shop-shimmer {
  background: linear-gradient(100deg, #1c1c1c 30%, #2a2a2a 50%, #1c1c1c 70%);
  background-size: 300% 100%;
  animation: shop-shimmer 1.3s linear infinite;
}
.shop-fade { animation: shop-fade .2s ease-out both; }
.shop-sheet { animation: shop-up .34s cubic-bezier(.22,1.2,.36,1) both; }
@media (min-width: 640px) { .shop-sheet { animation-name: shop-zoom; } }
.shop-scroll { scrollbar-width: none; }
.shop-scroll::-webkit-scrollbar { display: none; }
.shop-faq summary::-webkit-details-marker { display: none; }
@keyframes shop-spin { to { transform: rotate(360deg); } }
@keyframes shop-in { from { opacity: 0; transform: scale(.8) rotate(-4deg); } to { opacity: 1; transform: none; } }
/* La entrada mueve «translate» (no «transform»): con fill-mode both, un transform se quedaba fijo y le ganaba al
   :hover de .shop-lift/.shop-tile, por eso las tarjetas nunca se levantaban. */
@keyframes shop-rise { from { opacity: 0; translate: 0 16px; } to { opacity: 1; translate: none; } }
@keyframes shop-pop { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: none; } }
@keyframes shop-float { 0%, 100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-6px) rotate(3deg); } }
@keyframes shop-pulse { 50% { opacity: .25; } }
@keyframes shop-nudge { 0%, 88%, 100% { transform: none; } 91% { transform: rotate(-10deg) scale(1.08); } 94% { transform: rotate(10deg) scale(1.08); } 97% { transform: rotate(-4deg); } }
@keyframes shop-shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
@keyframes shop-fade { from { opacity: 0; } }
@keyframes shop-up { from { transform: translateY(100%); } }
@keyframes shop-zoom { from { opacity: 0; transform: scale(.92) translateY(8px); } }
@media (prefers-reduced-motion: reduce) {
  .shop-rays, .shop-title, .shop-rise, .shop-pop, .shop-float, .shop-pulse, .shop-help, .shop-sheet, .shop-fade, .shop-shimmer { animation: none !important; }
  .shop-press, .shop-lift, .shop-tile { transition: none !important; }
}
`;
