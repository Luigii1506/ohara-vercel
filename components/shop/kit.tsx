"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Gift, Inbox, Lightbulb, Lock, Search, ShoppingBag, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, Dialog, DisplayTitle, Sheet, useIsDesktop } from "@/components/oh";

/**
 * Kit de la tienda pública: /tienda, /mystery, /compras, /intercambios y /envio.
 * Desde 2026-12-20 va en **Noir & Oro** (docs/DESIGN_NOIR_ORO.md): tokens `oh-*` (Marfil claro / Noche oscuro),
 * Bricolage Grotesque (títulos gruesos) y Space Mono en códigos, hoja desde abajo en celular y diálogo al centro en escritorio.
 * Las exportaciones y sus props son las mismas de antes (las páginas que lo usan siguen funcionando); lo
 * marcado `@deprecated` queda solo por compatibilidad: en vistas nuevas usar `@/components/oh`.
 */

/** Antes Lilita One: ahora Bricolage gruesa (font-oh-display). Se usa como `display.className`. */
export const display = { className: "font-oh-display font-normal tracking-[-0.01em]" } as const;
/** Antes Nunito: ahora la letra de la web (Bricolage). */
export const body = { className: "font-oh-sans" } as const;

/**
 * Colores del kit viejo. Ahora apuntan a los tokens que cumplen el mismo papel en los dos modos:
 * INK = tinta oscura fija, LIME/YELLOW = oro de relleno, PANEL = superficie de tarjeta.
 * @deprecated usar clases `oh-*`.
 */
export const INK = "rgb(var(--oh-on-gold))";
/** @deprecated usar `bg-oh-gold` / `text-oh-gold-ink`. */
export const LIME = "rgb(var(--oh-gold))";
/** @deprecated usar `bg-oh-gold` / `bg-oh-gold-soft`. */
export const YELLOW = "rgb(var(--oh-gold))";
/** @deprecated tono de estado del kit viejo (usar `oh-live`). */
export const RED = "#FF3B3B";
/** @deprecated tono de estado del kit viejo. */
export const PURPLE = "#A855F7";
/** @deprecated tono de estado del kit viejo. */
export const SKY = "#38BDF8";
/** @deprecated tono de estado del kit viejo (usar `oh-ok`). */
export const MINT = "#34D399";
/** @deprecated usar `bg-oh-surface`. */
export const PANEL = "rgb(var(--oh-surface))";

/**
 * Antes: sombra dura de sticker. Ahora: borde de 1 px + sombra suave (Marfil) — los argumentos se ignoran.
 * @deprecated usar `border border-oh-border shadow-oh-card`.
 */
export const sticker = (_offset = 6, _ring?: string) =>
  "0 0 0 1px rgb(var(--oh-border)), 0 12px 32px -14px rgb(var(--oh-shadow) / var(--oh-shadow-b, 0.28))";
/** @deprecated los títulos ya no llevan contorno. */
export const outline = (_w: number, _drop: number) => "none";

// ─── Clases compartidas (botones y campos) ─────────────────────────────────

const BTN_BASE =
  "oh-press inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg disabled:cursor-not-allowed disabled:opacity-45";

/** Botón principal (tinta en Marfil, oro en Noche). La altura la pone quien lo usa (h-11 / h-12). */
export const btnInk = `${BTN_BASE} bg-oh-primary px-5 text-[15px] text-oh-on-primary hover:brightness-110`;
/** Botón principal sobre el fondo de la página (mismo que `btnInk`). */
export const btnLime = btnInk;
/** Botón secundario (borde fino). */
export const btnGhost = `${BTN_BASE} border border-oh-border bg-oh-surface px-4 text-sm text-oh-ink hover:border-oh-ink/30`;
/** Botón secundario sobre el fondo de la página (mismo que `btnGhost`). */
export const btnDark = btnGhost;
/** Campo de texto / select. 16 px de letra (iOS no hace zoom). `ring-*` libre para marcar error. */
export const fieldCls =
  "h-12 w-full rounded-full border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none ring-2 ring-transparent transition-[border-color,box-shadow] placeholder:text-oh-subtle focus:border-oh-gold focus:ring-oh-gold/30";

/** @deprecated el panel ya no lleva sombra de color; se ignora `accent`. */
export const stickerPanelStyle = (_accent?: string): CSSProperties => ({});

// (RegExp con «u» por constructor: el tsconfig apunta a ES5 y no deja escribir el flag literal.)
const LEADING_EMOJI = new RegExp("^(?:[\\p{Extended_Pictographic}\\uFE0F\\u200D]+\\s*)+", "u");
/** Quita el emoji del principio de una etiqueta vieja («🎁 Dar cartas» → «Dar cartas»): no usamos emojis como íconos. */
const stripEmoji = (label: string) => label.replace(LEADING_EMOJI, "");

// ─── Marco ───────────────────────────────────────────────────────────────

/** Página completa: fondo `oh-bg`, letra de la web y las animaciones del kit. */
export function ShopShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-h-full w-full min-w-0 flex-1 self-start overflow-x-clip bg-oh-bg font-oh-sans text-oh-ink", className)}>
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
      className={cn(
        "oh-press inline-flex h-10 items-center gap-1.5 rounded-full border border-oh-border bg-oh-surface pl-3 pr-4 text-[13px] font-semibold text-oh-ink outline-none hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold",
        className,
      )}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Tienda
    </Link>
  );
}

/** Portada de cada página: etiqueta en mono, título en Bricolage, texto y lo que se agregue abajo. */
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
  /** Segunda línea del título, en oro. */
  accent?: ReactNode;
  subtitle?: ReactNode;
  /** Algo junto a la etiqueta (estado en vivo, etc.). */
  aside?: ReactNode;
  /** Botón «?» de la página. */
  help?: ReactNode;
  children?: ReactNode;
  compact?: boolean;
  /** La propia /tienda: sin «← Tienda». */
  home?: boolean;
}) {
  const prefix = "OHARA TCG · ";
  return (
    <header
      className={cn("relative overflow-hidden px-4 md:px-8", compact ? "pb-7 pt-5 md:pb-10 md:pt-10" : "pb-8 pt-6 md:pb-12 md:pt-12")}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-32 h-72 w-72 rounded-full bg-oh-gold/15 blur-3xl md:h-[420px] md:w-[420px]"
      />
      <div className="relative mx-auto max-w-5xl">
        <div className="oh-rise flex flex-wrap items-center gap-2.5">
          {home ? null : <BackToShop />}
          <span className="font-oh-mono text-[12px] font-medium uppercase tracking-[0.16em] text-oh-gold-ink">
            {tag.startsWith(prefix) && !home ? (
              <>
                <span className="hidden md:inline">{prefix}</span>
                {tag.slice(prefix.length)}
              </>
            ) : (
              tag
            )}
          </span>
          {aside}
          {help ? <div className="ml-auto">{help}</div> : null}
        </div>
        <DisplayTitle
          className={cn("oh-rise mt-4 break-words", compact ? "text-[38px] md:text-[56px]" : "text-[42px] md:text-[68px]")}
          style={{ "--i": 1 } as CSSProperties}
        >
          {title}
          {accent ? (
            <>
              <br />
              <span className="text-oh-gold-ink">{accent}</span>
            </>
          ) : null}
        </DisplayTitle>
        {subtitle ? (
          <div
            className="oh-rise mt-3 max-w-2xl text-[15px] leading-relaxed text-oh-subtle md:text-lg"
            style={{ "--i": 2 } as CSSProperties}
          >
            {subtitle}
          </div>
        ) : null}
        {children ? (
          <div className="oh-rise mt-6" style={{ "--i": 3 } as CSSProperties}>
            {children}
          </div>
        ) : null}
      </div>
    </header>
  );
}

/** Cifra en tarjeta (portadas). `color` / `dark` quedan por compatibilidad: ya no pintan el fondo. */
export function ShopStat({ label, value, sub }: { label: string; value: string; sub?: string; color?: string; dark?: boolean }) {
  return (
    <div className="oh-rise flex min-w-0 flex-col gap-0.5 rounded-2xl border border-oh-border bg-oh-surface px-4 py-3 shadow-oh-xs">
      <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{label}</span>
      <span className="truncate font-oh-mono text-2xl font-semibold tabular-nums text-oh-ink md:text-3xl">{value}</span>
      {sub ? <span className="text-xs text-oh-subtle">{sub}</span> : null}
    </div>
  );
}

/** Panel de tarjeta (formularios, listas). `accent` queda por compatibilidad. */
export function StickerPanel({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  accent?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={cn("oh-rise rounded-2xl border border-oh-border bg-oh-surface text-oh-ink shadow-oh-card", className)} style={style}>
      {children}
    </div>
  );
}

/** Título de sección en la página. (`emoji` queda por compatibilidad: no se pinta.) */
export function ShopSectionTitle({ children, right }: { emoji?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <DisplayTitle as="h2" className="text-2xl md:text-3xl">
        {children}
      </DisplayTitle>
      {right}
    </div>
  );
}

/** Pestañas en píldora (segmentado). */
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
    <div className="oh-scroll-x inline-flex max-w-full gap-1 rounded-full bg-oh-muted p-1" role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "oh-press inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
              active ? "bg-oh-primary text-oh-on-primary shadow-oh-xs" : "text-oh-ink hover:bg-oh-surface/60",
            )}
          >
            {stripEmoji(item.label)}
            {item.badge ? (
              <span
                className={cn(
                  "grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 font-oh-mono text-[11px] tabular-nums",
                  active ? "bg-oh-on-primary/20 text-oh-on-primary" : "bg-oh-gold text-oh-on-gold",
                )}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

const EMPTY_ICON: Record<string, typeof Gift> = { "🎁": Gift, "📭": Inbox, "🛒": ShoppingBag, "🔍": Search, "🔎": Search };

/** Caja vacía / aviso grande: ícono, texto claro y una acción. */
export function ShopEmpty({ emoji, title, text, children }: { emoji: string; title: string; text?: ReactNode; children?: ReactNode }) {
  const Icon = EMPTY_ICON[emoji] ?? Sparkles;
  return (
    <div className="oh-rise flex flex-col items-center gap-3 rounded-2xl border border-oh-border bg-oh-surface px-6 py-12 text-center shadow-oh-xs">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
        <Icon className="h-6 w-6" />
      </span>
      <DisplayTitle as="h3" className="text-2xl">
        {title}
      </DisplayTitle>
      {text ? <div className="max-w-md text-[15px] leading-relaxed text-oh-subtle">{text}</div> : null}
      {children}
    </div>
  );
}

/** Esqueleto con brillo (cargando). */
export function ShopSkeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={cn("oh-skeleton rounded-xl", className)} />;
}

/** Aviso de «necesitas cuenta» (Intercambios, etc.). */
export function LoginGate({ callbackUrl, title, text }: { callbackUrl: string; title: string; text: ReactNode }) {
  return (
    <StickerPanel className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-9 text-center md:px-8">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
        <Lock className="h-6 w-6" />
      </span>
      <div className="flex flex-col gap-1.5">
        <DisplayTitle as="h2" className="text-2xl">
          {title}
        </DisplayTitle>
        <div className="text-[15px] leading-relaxed text-oh-subtle">{text}</div>
      </div>
      <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className={cn(btnInk, "h-12 w-full")}>
        Iniciar sesión
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
      <p className="block text-xs text-oh-subtle">Con Google o Discord. Es gratis y toma 10 segundos.</p>
    </StickerPanel>
  );
}

/** Pastilla «Necesitas cuenta». */
export function NeedsLogin({ loggedIn }: { loggedIn: boolean }) {
  // Con sesión no se enseña nada (dueño 2026-12-19: «Ya entraste» sobraba).
  if (loggedIn) return null;
  return (
    <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-oh-gold-soft px-2.5 text-xs font-semibold text-oh-gold-ink">
      <Lock className="h-3 w-3" aria-hidden />
      Necesitas cuenta
    </span>
  );
}

// ─── Ayuda «?» ────────────────────────────────────────────────────────────

export type HelpTone = "neutral" | "gold" | "live" | "ok" | "warn";

export type HelpContent = {
  title: string;
  intro: string;
  steps: string[];
  /** `tone` pinta la etiqueta; `color`/`dark` son del kit viejo (se traducen a un tono). */
  terms?: { label: string; text: string; tone?: HelpTone; color?: string; dark?: boolean }[];
  notes?: string[];
};

const TERM_TONE: Record<HelpTone, string> = {
  neutral: "bg-oh-muted text-oh-ink",
  gold: "bg-oh-gold-soft text-oh-gold-ink",
  live: "bg-oh-live-soft text-oh-live",
  ok: "bg-oh-ok-soft text-oh-ok",
  warn: "bg-oh-warn-soft text-oh-warn",
};
const LEGACY_TONE: Record<string, HelpTone> = {
  "#ff3b3b": "live",
  "#34d399": "ok",
  "#ffe600": "warn",
  "#e0ff1a": "gold",
  "#38bdf8": "neutral",
  "#a855f7": "neutral",
};

/** El círculo «?» que abre la explicación. `tone="onPrimary"` = sobre una tarjeta `bg-oh-primary`. */
export function HelpButton({
  onClick,
  label,
  text = "¿Cómo funciona?",
  tone = "default",
  className,
}: {
  onClick: () => void;
  label: string;
  text?: string;
  tone?: "default" | "onPrimary";
  className?: string;
}) {
  const onPrimary = tone === "onPrimary";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={text || label}
      className={cn(
        "oh-press group inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full p-1.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
        text ? "md:pr-4" : null,
        onPrimary
          ? "text-oh-on-primary hover:bg-oh-on-primary/10"
          : "border border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30",
        className,
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-full font-oh-display text-[17px] leading-none transition-transform duration-300 group-hover:rotate-12",
          onPrimary ? "bg-oh-on-primary/15 text-oh-on-primary" : "bg-oh-gold-soft text-oh-gold-ink",
        )}
        aria-hidden
      >
        ?
      </span>
      {text ? <span className="hidden md:inline">{text}</span> : null}
    </button>
  );
}

/** Ventana de ayuda: hoja desde abajo en celular, diálogo al centro en escritorio. */
export function HelpSheet({ content, onClose }: { content: HelpContent; onClose: () => void }) {
  const desktop = useIsDesktop();
  // Se monta al abrir: espera un cuadro para saber si es escritorio (sin pintar primero la hoja de celular).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const Modal = desktop ? Dialog : Sheet;
  return (
    <Modal
      open={ready}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={content.title}
      description={content.intro}
      footer={
        <Button block size="lg" onClick={onClose}>
          ¡Entendido!
        </Button>
      }
    >
      <ol className="flex flex-col gap-3.5 pt-1">
        {content.steps.map((step, i) => (
          <li key={i} className="oh-rise flex gap-3" style={{ "--i": i + 1 } as CSSProperties}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-oh-gold-soft font-oh-mono text-[13px] font-semibold tabular-nums text-oh-gold-ink">
              {i + 1}
            </span>
            <p className="block pt-0.5 text-[15px] leading-relaxed text-oh-ink">{step}</p>
          </li>
        ))}
      </ol>

      {content.terms?.length ? (
        <div className="mt-6 flex flex-col gap-2.5 rounded-2xl bg-oh-muted p-4">
          <p className="block text-xs font-semibold uppercase tracking-[0.14em] text-oh-subtle">Lo que vas a ver</p>
          {content.terms.map((term) => {
            const tone = term.tone ?? LEGACY_TONE[(term.color ?? "").toLowerCase()] ?? "neutral";
            return (
              <p key={term.label} className="text-sm leading-relaxed text-oh-ink">
                <span
                  className={cn(
                    "mr-1.5 inline-flex h-6 items-center rounded-full px-2.5 align-middle text-xs font-semibold",
                    TERM_TONE[tone],
                  )}
                >
                  {stripEmoji(term.label)}
                </span>
                {term.text}
              </p>
            );
          })}
        </div>
      ) : null}

      {content.notes?.length ? (
        <ul className="mt-5 flex flex-col gap-2.5">
          {content.notes.map((note) => (
            <li key={note} className="flex gap-2.5 text-sm leading-relaxed text-oh-subtle">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
              {note}
            </li>
          ))}
        </ul>
      ) : null}
    </Modal>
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
      className="oh-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oh-muted text-oh-ink outline-none hover:bg-oh-border focus-visible:ring-2 focus-visible:ring-oh-gold"
      aria-label="Cerrar"
    >
      <X className="h-[18px] w-[18px]" aria-hidden />
    </button>
  );
}

/**
 * Hoja/modal del kit (Escape cierra, bloquea el scroll de atrás): desde abajo en celular (se cierra
 * deslizando el jalador), al centro en escritorio. El contenido pone su propio encabezado.
 */
export function ShopSheet({
  children,
  onClose,
  labelledBy,
  label,
  wide = false,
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

  // Deslizar el jalador hacia abajo para cerrar (celular).
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    start.current = event.clientY;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (start.current !== null) setDrag(Math.max(0, event.clientY - start.current));
  };
  const onPointerUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (drag > 110) onClose();
    setDrag(0);
  };

  // Siempre en <body>: dentro de una barra con blur/transform el «fixed» se pegaba a la
  // barra (el panel salía desde el botón y no desde abajo de la pantalla).
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center font-oh-sans md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-label={label}
    >
      <style dangerouslySetInnerHTML={{ __html: SHOP_CSS }} />
      <button
        type="button"
        className="shop-fade absolute inset-0 bg-black/45 backdrop-blur-[3px]"
        onClick={onClose}
        aria-label="Cerrar"
        tabIndex={-1}
      />
      <div
        className={cn(
          "shop-sheet relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-b-0 border-oh-border bg-oh-raised text-oh-ink shadow-oh-pop md:rounded-3xl md:border-b",
          wide ? "md:max-w-3xl" : "md:max-w-lg",
          panelClassName,
        )}
        style={drag ? { transform: `translateY(${drag}px)`, animation: "none", transition: "none" } : undefined}
      >
        <div
          className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2.5 md:hidden"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-hidden
        >
          <span className="h-1.5 w-10 rounded-full bg-oh-border" />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ─── Animaciones ──────────────────────────────────────────────────────────

/**
 * Clases `shop-*` que todavía usan las páginas del kit (/compras, /intercambios, /envio). Mismo movimiento que
 * Noir & Oro (`--oh-ease`, presionar = scale .97, sin bucles salvo el punto «en vivo»).
 */
export const SHOP_CSS = `
.shop-halftone {
  background-color: rgb(var(--oh-muted));
  background-image: radial-gradient(rgb(var(--oh-gold) / .28) 1px, transparent 1.4px);
  background-size: 14px 14px;
}
.shop-dots { background-image: radial-gradient(rgb(var(--oh-gold) / .22) 1px, transparent 1.4px); background-size: 12px 12px; }
.shop-rays { display: none; }
.shop-title { animation: shop-rise .45s var(--oh-ease) both; }
.shop-rise { animation: shop-rise .45s var(--oh-ease) both; }
.shop-pop { animation: shop-pop .35s var(--oh-ease) both; }
.shop-float { animation: none; }
.shop-pulse { animation: shop-pulse 1.6s ease-in-out infinite; }
.shop-help { animation: none; }
.shop-press { transition: transform .15s var(--oh-ease), background-color .2s, border-color .2s, color .2s, opacity .2s; }
.shop-press:active:not(:disabled) { transform: scale(.97); }
@media (hover: hover) {
  .shop-lift, .shop-tile { transition: transform .3s var(--oh-ease), box-shadow .3s var(--oh-ease); }
  .shop-lift:hover, .shop-tile:hover { transform: translateY(-4px); }
}
.shop-lift:active, .shop-tile:active { transform: scale(.98); transition-duration: .12s; }
.shop-shimmer {
  background: linear-gradient(90deg, rgb(var(--oh-muted)) 0%, rgb(var(--oh-gold) / .12) 50%, rgb(var(--oh-muted)) 100%);
  background-size: 200% 100%;
  animation: shop-shimmer 1.4s ease-in-out infinite;
}
.shop-fade { animation: shop-fade .25s ease-out both; }
.shop-sheet { animation: shop-up .38s cubic-bezier(.32,.72,0,1) both; }
@media (min-width: 768px) { .shop-sheet { animation: shop-zoom .28s var(--oh-ease) both; } }
.shop-scroll { scrollbar-width: none; }
.shop-scroll::-webkit-scrollbar { display: none; }
.shop-faq summary::-webkit-details-marker { display: none; }
/* La entrada mueve «translate» (no «transform»): con fill-mode both, un transform se quedaba fijo y le ganaba al
   :hover de .shop-lift/.shop-tile, por eso las tarjetas nunca se levantaban. */
@keyframes shop-rise { from { opacity: 0; translate: 0 12px; } to { opacity: 1; translate: none; } }
@keyframes shop-pop { from { opacity: 0; scale: .94; } to { opacity: 1; scale: none; } }
@keyframes shop-pulse { 50% { opacity: .3; } }
@keyframes shop-shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
@keyframes shop-fade { from { opacity: 0; } }
@keyframes shop-up { from { transform: translateY(100%); } }
@keyframes shop-zoom { from { opacity: 0; transform: scale(.96); } }
@media (prefers-reduced-motion: reduce) {
  .shop-title, .shop-rise, .shop-pop, .shop-pulse, .shop-sheet, .shop-fade, .shop-shimmer { animation: none !important; }
  .shop-press, .shop-lift, .shop-tile { transition: none !important; }
}
`;
