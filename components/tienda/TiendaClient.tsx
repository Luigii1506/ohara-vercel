"use client";

import Link from "next/link";
import { Lilita_One, Nunito } from "next/font/google";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import type { TiendaCard, TiendaData, TiendaFolder } from "@/lib/tienda/hub";
import { HELP, FAQ, type HelpKey } from "@/components/tienda/help";

/**
 * /tienda — todos los links de Ohara en un solo lugar, cada sección con su
 * círculo «?» que explica cómo funciona (dueño 2026-12-19). Mismo lenguaje
 * visual que el overlay y /mystery: tinta + lima, stickers con sombra dura.
 * Celular primero.
 */

const display = Lilita_One({ weight: "400", subsets: ["latin"], display: "swap" });
const body = Nunito({ weight: ["600", "700", "800", "900"], subsets: ["latin"], display: "swap" });

const INK = "#0E0E0E";
const LIME = "#E0FF1A";
const YELLOW = "#FFE600";
const RED = "#FF3B3B";
const PURPLE = "#A855F7";
const SKY = "#38BDF8";
const TZ = "America/Mexico_City";

const sticker = (offset = 6, ring = "#fff") => `0 0 0 3px ${ring}, ${offset}px ${offset}px 0 3px ${INK}`;
const outline = (w: number, drop: number) =>
  `${w}px ${w}px 0 ${INK}, -${w}px ${w}px 0 ${INK}, ${w}px -${w}px 0 ${INK}, -${w}px -${w}px 0 ${INK}, 0 ${drop}px 0 ${INK}`;

const moneyOf = (value: number, currency: string) =>
  currency === "MXN"
    ? `$${Math.round(value).toLocaleString("es-MX")} MXN`
    : `US$${value.toLocaleString("en-US", { minimumFractionDigits: value < 10 ? 2 : 0, maximumFractionDigits: 2 })}`;

const lastLiveLabel = (iso: string | null) => {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Último live: hoy";
  if (days === 1) return "Último live: ayer";
  if (days < 7)
    return `Último live: ${new Intl.DateTimeFormat("es-MX", { timeZone: TZ, weekday: "long" }).format(new Date(iso))}`;
  return null;
};

export default function TiendaClient({ data, palmstreetUrl }: { data: TiendaData; palmstreetUrl: string | null }) {
  const [help, setHelp] = useState<HelpKey | null>(null);
  const { live, folders, mystery } = data;

  const nav: { id: string; label: string }[] = [
    { id: "live", label: live.online ? "🔴 En vivo" : "📺 Live" },
    ...(folders.length ? [{ id: "carpetas", label: "🗂️ Carpetas" }] : []),
    ...(mystery || data.hasMysteryResults ? [{ id: "mystery", label: "🎁 Mystery" }] : []),
    { id: "compras", label: "📦 Mis compras" },
    { id: "envio", label: "🏠 Envío" },
    { id: "dudas", label: "💬 Dudas" },
  ];

  return (
    <div className={`${body.className} min-h-full w-full min-w-0 flex-1 overflow-x-hidden`} style={{ background: INK, color: "#fff" }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      {/* ───────── Portada ───────── */}
      <header className="td-halftone relative overflow-hidden px-4 pb-8 pt-8 sm:px-8 sm:pb-12 sm:pt-12">
        <div className="td-rays pointer-events-none absolute -right-48 -top-48 h-[560px] w-[560px] opacity-25" aria-hidden />
        <div className="relative mx-auto max-w-5xl">
          <span
            className={`${display.className} inline-block -rotate-2 rounded-lg px-3 py-1 text-sm tracking-wide`}
            style={{ background: LIME, color: INK, boxShadow: sticker(4) }}
          >
            OHARA TCG · TIENDA
          </span>
          <h1
            className={`${display.className} td-title mt-5 text-[50px] leading-[0.9] sm:text-[84px]`}
            style={{ color: LIME, textShadow: outline(4, 7) }}
          >
            TODO OHARA
            <br />
            <span style={{ color: "#fff" }}>EN UN LUGAR</span>
          </h1>
          <p className="mt-4 max-w-xl text-base font-bold text-white/80 sm:text-lg">
            El live, nuestras carpetas, el Mystery Pack, tus compras y tu envío. ¿Dudas? Toca el{" "}
            <span
              className="mx-0.5 inline-flex h-6 w-6 translate-y-[-1px] items-center justify-center rounded-full align-middle text-sm font-black"
              style={{ background: YELLOW, color: INK, boxShadow: `0 0 0 2px ${INK}` }}
              aria-hidden
            >
              ?
            </span>{" "}
            de cada sección y te lo explicamos.
          </p>
        </div>
      </header>

      {/* ───────── Atajos ───────── */}
      <nav className="sticky top-0 z-30 border-b border-white/10 backdrop-blur" style={{ background: "rgba(14,14,14,.86)" }} aria-label="Secciones">
        <div className="td-scroll mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 py-3 sm:px-8">
          {nav.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-black transition-colors hover:bg-white hover:text-black"
              style={{ boxShadow: "0 0 0 2px rgba(255,255,255,.22)" }}
            >
              {item.label}
            </a>
          ))}
        </div>
      </nav>

      <main className="mx-auto flex max-w-5xl flex-col gap-14 px-4 pb-24 pt-10 sm:px-8">
        {/* ───────── Live ───────── */}
        <Section id="live" emoji="📺" title="El live en Palmstreet" onHelp={() => setHelp("live")}>
          <div
            className="td-rise relative overflow-hidden rounded-2xl p-5 sm:p-7"
            style={{ background: live.online ? RED : "#1a1a1a", boxShadow: sticker(6, live.online ? "#fff" : "#2e2e2e") }}
          >
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1.5">
                {live.online ? (
                  <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                    <span className="td-pulse h-2.5 w-2.5 rounded-full bg-white" /> Estamos en vivo ahorita
                  </span>
                ) : (
                  <span className="text-xs font-black uppercase tracking-wider text-white/60">
                    {lastLiveLabel(live.lastAt) ?? "Abrimos sobres en vivo"}
                  </span>
                )}
                <p className={`${display.className} text-2xl leading-tight sm:text-3xl`}>
                  {live.online ? "¡Entra! Estamos abriendo sobres" : "Sobres, Mystery Packs, breaks y juegos"}
                </p>
                <p className="text-sm font-bold text-white/75">Compras en Palmstreet y abrimos tu compra en vivo, con tu nombre.</p>
              </div>
              {palmstreetUrl ? (
                <a
                  href={palmstreetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${display.className} td-press inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-lg`}
                  style={{ background: live.online ? "#fff" : LIME, color: INK, boxShadow: sticker(4, INK) }}
                >
                  {live.online ? "Entrar al live" : "Seguir en Palmstreet"} →
                </a>
              ) : (
                <span className="shrink-0 rounded-xl px-4 py-3 text-sm font-black" style={{ background: "#fff", color: INK }}>
                  Búscanos como «Ohara TCG» en Palmstreet
                </span>
              )}
            </div>
          </div>
        </Section>

        {/* ───────── Carpetas ───────── */}
        {folders.length ? (
          <Section
            id="carpetas"
            emoji="🗂️"
            title="Carpetas a la venta"
            subtitle="Nuestras carpetas reales: elige tus cartas y paga con Mercado Pago."
            onHelp={() => setHelp("carpetas")}
          >
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {folders.map((folder, i) => (
                <FolderCard key={folder.id} folder={folder} index={i} />
              ))}
            </div>
          </Section>
        ) : null}

        {/* ───────── Mystery ───────── */}
        {mystery || data.hasMysteryResults ? (
          <Section id="mystery" emoji="🎁" title="Mystery Pack" subtitle="1 carta real al azar en cada sobre." onHelp={() => setHelp("mystery")}>
            <div className="td-rise overflow-hidden rounded-2xl" style={{ background: PURPLE, boxShadow: sticker(6) }}>
              <div className="td-dots grid gap-6 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
                <div className="flex min-w-0 flex-col gap-3">
                  {mystery ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`${display.className} -rotate-2 rounded-lg px-3 py-1 text-2xl leading-none`}
                          style={{ background: YELLOW, color: INK, boxShadow: sticker(3) }}
                        >
                          ${mystery.priceMxn} MXN
                        </span>
                        <span className="text-sm font-black text-white/85">el sobre</span>
                        {mystery.selling && !mystery.soldOut ? (
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-black uppercase" style={{ color: PURPLE }}>
                            Disponible
                          </span>
                        ) : (
                          <span className="rounded-full bg-black/40 px-2.5 py-0.5 text-xs font-black uppercase">
                            {mystery.soldOut ? "Agotado por ahora" : "En pausa"}
                          </span>
                        )}
                      </div>
                      <p className={`${display.className} text-2xl leading-tight sm:text-3xl`}>{mystery.name}</p>
                      {mystery.remaining > 0 ? (
                        <div className="flex flex-wrap gap-3">
                          <Pill value={String(mystery.remaining)} label={mystery.remaining === 1 ? "carta queda" : "cartas quedan"} />
                          <Pill value={`🔥 ${mystery.hitsLeft}`} label={mystery.hitsLeft === 1 ? "hit adentro" : "hits adentro"} />
                        </div>
                      ) : (
                        <p className="text-sm font-bold text-white/85">
                          Ya salieron las {mystery.total} cartas de este pool. Avisamos en el live cuando haya uno nuevo.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className={`${display.className} text-2xl leading-tight sm:text-3xl`}>Mira lo que ya salió</p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-3">
                    <Link
                      href="/mystery"
                      className={`${display.className} td-press inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-lg`}
                      style={{ background: LIME, color: INK, boxShadow: sticker(4, INK) }}
                    >
                      ¿Qué le tocó a cada quien? →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setHelp("mystery")}
                      className="td-press inline-flex items-center gap-2 rounded-xl bg-black/30 px-4 py-2.5 text-sm font-black"
                    >
                      ¿Cómo lo compro?
                    </button>
                  </div>
                </div>
                {mystery?.preview.length ? (
                  <div className="flex flex-col items-center gap-2">
                    <Fan cards={mystery.preview.map((c) => ({ name: c.name, code: c.code, src: c.src }))} big />
                    <span className="text-xs font-black uppercase tracking-wider text-white/80">Algunos premios que siguen adentro</span>
                  </div>
                ) : null}
              </div>
            </div>
          </Section>
        ) : null}

        {/* ───────── Mis compras + Envío ───────── */}
        <div className="grid grid-cols-1 gap-14 sm:grid-cols-2 sm:gap-6">
          <Section id="compras" emoji="📦" title="Mis compras" onHelp={() => setHelp("compras")}>
            <Tile
              href="/compras"
              color={SKY}
              title="Ver lo que compré"
              text="Las cartas que compraste en nuestras carpetas, con o sin cuenta."
              cta="Abrir mis compras"
            />
          </Section>
          <Section id="envio" emoji="🏠" title="Mi dirección" onHelp={() => setHelp("envio")}>
            <Tile
              href="/envio"
              color={YELLOW}
              title="Dejar mi dirección"
              text="Para mandarte lo que compraste por J&T. Toma un minuto."
              cta="Llenar mi dirección"
            />
          </Section>
        </div>

        {/* ───────── Dudas ───────── */}
        <Section id="dudas" emoji="💬" title="Preguntas rápidas">
          <div className="flex flex-col gap-3">
            {FAQ.map((item) => (
              <details key={item.q} className="td-faq group rounded-2xl bg-[#1a1a1a] px-5 py-4" style={{ boxShadow: "0 0 0 2px #2a2a2a" }}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-black">
                  {item.q}
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg leading-none transition-transform group-open:rotate-45"
                    style={{ background: LIME, color: INK }}
                    aria-hidden
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 text-[15px] font-semibold leading-relaxed text-white/80">{item.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-center text-sm font-bold text-white/60">
            ¿Otra duda? Escríbenos por{" "}
            <a href="https://www.instagram.com/ohara.tcg" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: LIME }}>
              Instagram
            </a>{" "}
            o{" "}
            <a href="https://discord.com/invite/BJYGaAuadB" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: LIME }}>
              Discord
            </a>
            .
          </p>
        </Section>
      </main>

      {help ? <HelpSheet topic={help} priceMxn={mystery?.priceMxn ?? null} onClose={() => setHelp(null)} /> : null}
    </div>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────────

function Section({
  id,
  emoji,
  title,
  subtitle,
  onHelp,
  children,
}: {
  id: string;
  emoji: string;
  title: string;
  subtitle?: string;
  onHelp?: () => void;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20" aria-labelledby={`${id}-title`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={`${id}-title`} className={`${display.className} text-3xl leading-none sm:text-4xl`}>
            <span className="mr-2" aria-hidden>
              {emoji}
            </span>
            {title}
          </h2>
          {subtitle ? <p className="text-sm font-bold text-white/65">{subtitle}</p> : null}
        </div>
        {onHelp ? <HelpButton onClick={onHelp} label={`¿Cómo funciona ${title}?`} /> : null}
      </div>
      {children}
    </section>
  );
}

/** El círculo «?» de cada sección. */
function HelpButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title="¿Cómo funciona?"
      className="td-help group flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-1 sm:pr-3"
      style={{ background: "#1e1e1e", boxShadow: "0 0 0 2px #333" }}
    >
      <span
        className={`${display.className} flex h-9 w-9 items-center justify-center rounded-full text-xl leading-none transition-transform group-hover:rotate-12 group-active:scale-90`}
        style={{ background: YELLOW, color: INK, boxShadow: `0 0 0 2.5px ${INK}, 2px 2px 0 2.5px ${INK}` }}
      >
        ?
      </span>
      <span className="hidden text-sm font-black sm:inline">¿Cómo funciona?</span>
    </button>
  );
}

function Pill({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex flex-col rounded-xl bg-black/30 px-3 py-1.5">
      <span className={`${display.className} text-xl leading-none`}>{value}</span>
      <span className="text-[11px] font-black uppercase tracking-wide text-white/75">{label}</span>
    </span>
  );
}

function CardImg({ card, className }: { card: { name: string; code: string; src: string | null }; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!card.src || broken) {
    return (
      <div className={`flex items-center justify-center bg-neutral-800 p-2 text-center text-[11px] font-black text-white/70 ${className ?? ""}`}>
        {card.name}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getOptimizedImageUrl(card.src, "small")}
      alt={`${card.name} ${card.code}`}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className={`object-cover ${className ?? ""}`}
    />
  );
}

/** Abanico de cartas (portada de carpeta / premios del Mystery). */
function Fan({ cards, big = false }: { cards: { name: string; code: string; src: string | null }[]; big?: boolean }) {
  const shown = cards.slice(0, 4);
  const mid = (shown.length - 1) / 2;
  const w = big ? 92 : 78;
  return (
    <div className="td-fan relative flex items-end justify-center" style={{ height: w * 1.45, width: w + (shown.length - 1) * (w * 0.42) }}>
      {shown.map((card, i) => {
        const offset = i - mid;
        return (
          <div
            key={`${card.code}-${i}`}
            className="td-fan-card absolute bottom-0 overflow-hidden rounded-lg"
            style={
              {
                width: w,
                aspectRatio: "63 / 88",
                left: i * (w * 0.42),
                zIndex: i,
                boxShadow: `0 0 0 2.5px #fff, 3px 3px 0 2.5px ${INK}`,
                "--r": `${offset * 7}deg`,
                "--y": `${Math.abs(offset) * 6}px`,
              } as React.CSSProperties
            }
          >
            <CardImg card={card} className="h-full w-full" />
          </div>
        );
      })}
    </div>
  );
}

function FolderCard({ folder, index }: { folder: TiendaFolder; index: number }) {
  const accent = /^#[0-9a-f]{6}$/i.test(folder.color ?? "") ? folder.color! : LIME;
  return (
    <Link
      href={`/lists/${folder.id}`}
      className="td-rise td-lift group flex flex-col overflow-hidden rounded-2xl bg-[#181818]"
      style={{ animationDelay: `${index * 70}ms`, boxShadow: sticker(6, "#2e2e2e") }}
    >
      <div className="relative flex h-44 items-end justify-center overflow-hidden pb-4" style={{ background: accent }}>
        <div className="td-dots absolute inset-0 opacity-60" aria-hidden />
        {folder.preview.length ? <Fan cards={folder.preview} /> : <span className="relative text-5xl">🗂️</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-col gap-1">
          <p className={`${display.className} text-2xl leading-tight`}>{folder.name}</p>
          {folder.description ? <p className="line-clamp-2 text-sm font-bold text-white/60">{folder.description}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full px-2.5 py-1 text-xs font-black" style={{ background: "#262626" }}>
            {folder.available} {folder.available === 1 ? "carta disponible" : "cartas disponibles"}
          </span>
          {folder.from !== null ? (
            <span className="rounded-full px-2.5 py-1 text-xs font-black" style={{ background: "#262626", color: LIME }}>
              desde {moneyOf(folder.from, folder.currency)}
            </span>
          ) : null}
        </div>
        <TopCard card={folder.preview[0]} />
        <span
          className={`${display.className} mt-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-lg transition-transform group-hover:-translate-y-0.5`}
          style={{ background: LIME, color: INK, boxShadow: sticker(3, INK) }}
        >
          Ver carpeta →
        </span>
      </div>
    </Link>
  );
}

function TopCard({ card }: { card: TiendaCard | undefined }) {
  if (!card || card.price === null) return null;
  return (
    <p className="text-xs font-bold text-white/55">
      La joya: <span className="text-white/85">{card.name}</span> · {moneyOf(card.price, card.currency)}
    </p>
  );
}

function Tile({ href, color, title, text, cta }: { href: string; color: string; title: string; text: string; cta: string }) {
  return (
    <Link
      href={href}
      className="td-rise td-lift group flex min-h-[210px] flex-col gap-3 rounded-2xl p-5 sm:p-6"
      style={{ background: color, color: INK, boxShadow: sticker(6) }}
    >
      <p className={`${display.className} text-2xl leading-tight`}>{title}</p>
      <p className="text-[15px] font-bold leading-snug opacity-80">{text}</p>
      <span
        className={`${display.className} mt-auto inline-flex w-fit items-center gap-2 rounded-xl px-4 py-2.5 text-lg text-white transition-transform group-hover:-translate-y-0.5`}
        style={{ background: INK }}
      >
        {cta} →
      </span>
    </Link>
  );
}

// ─── Ayuda («?») ──────────────────────────────────────────────────────────

function HelpSheet({ topic, priceMxn, onClose }: { topic: HelpKey; priceMxn: number | null; onClose: () => void }) {
  const content = HELP[topic]({ priceMxn });
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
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

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="td-help-title">
      <button type="button" className="td-fade absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-label="Cerrar" tabIndex={-1} />
      <div
        className={`${body.className} td-sheet relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white text-neutral-900 sm:max-w-lg sm:rounded-[28px]`}
        style={{ boxShadow: `0 0 0 3px ${INK}, 8px 8px 0 3px ${LIME}` }}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-neutral-300 sm:hidden" aria-hidden />
        <div className="flex items-start gap-3 px-6 pb-3 pt-4 sm:pt-6">
          <span
            className={`${display.className} flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl`}
            style={{ background: YELLOW, boxShadow: `0 0 0 2.5px ${INK}, 2px 2px 0 2.5px ${INK}` }}
            aria-hidden
          >
            ?
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 id="td-help-title" className={`${display.className} text-2xl leading-tight`}>
              {content.title}
            </h3>
            <p className="text-sm font-bold text-neutral-500">{content.intro}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-lg font-black hover:bg-neutral-200"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto px-6 pb-7">
          <ol className="flex flex-col gap-3.5">
            {content.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span
                  className={`${display.className} flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg`}
                  style={{ background: INK, color: LIME }}
                >
                  {i + 1}
                </span>
                <p className="pt-1 text-[15px] font-semibold leading-snug">{step}</p>
              </li>
            ))}
          </ol>

          {content.terms?.length ? (
            <div className="mt-6 flex flex-col gap-2 rounded-2xl bg-neutral-100 p-4">
              <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Lo que vas a ver</p>
              {content.terms.map((term) => (
                <p key={term.label} className="text-sm font-semibold leading-snug">
                  <span className="mr-1.5 inline-block rounded-md px-1.5 py-0.5 text-xs font-black" style={{ background: term.color ?? INK, color: term.dark ? INK : "#fff" }}>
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

          <button
            type="button"
            onClick={onClose}
            className={`${display.className} mt-7 w-full rounded-xl py-3 text-lg`}
            style={{ background: INK, color: LIME }}
          >
            ¡Entendido!
          </button>
        </div>
      </div>
    </div>
  );
}

const CSS = `
.td-halftone {
  background-color: ${INK};
  background-image:
    radial-gradient(circle at 85% 10%, rgba(224,255,26,.22), transparent 45%),
    radial-gradient(rgba(224,255,26,.16) 1.3px, transparent 1.6px);
  background-size: 100% 100%, 14px 14px;
}
.td-dots { background-image: radial-gradient(rgba(255,255,255,.22) 1.2px, transparent 1.5px); background-size: 12px 12px; }
.td-rays {
  background: repeating-conic-gradient(from 0deg, ${YELLOW} 0deg 9deg, transparent 9deg 18deg);
  border-radius: 9999px;
  -webkit-mask-image: radial-gradient(circle, #000 20%, transparent 68%);
  mask-image: radial-gradient(circle, #000 20%, transparent 68%);
  animation: td-spin 40s linear infinite;
}
.td-title { animation: td-in .6s cubic-bezier(.34,1.56,.64,1) both; transform-origin: left bottom; }
.td-rise { animation: td-rise .45s ease-out both; }
.td-pulse { animation: td-pulse 1.2s ease-in-out infinite; }
.td-help { animation: td-nudge 4.5s ease-in-out 1.2s 2; }
.td-press { transition: transform .12s ease; }
.td-press:active { transform: translate(2px, 2px); }
.td-lift { transition: transform .18s ease; }
.td-lift:hover { transform: translateY(-3px); }
.td-fan-card { transform: translateY(var(--y)) rotate(var(--r)); transform-origin: bottom center; transition: transform .25s cubic-bezier(.34,1.56,.64,1); }
.group:hover .td-fan-card, .td-fan:hover .td-fan-card { transform: translateY(calc(var(--y) - 8px)) rotate(calc(var(--r) * 1.6)); }
.td-faq summary::-webkit-details-marker { display: none; }
.td-fade { animation: td-fade .2s ease-out both; }
.td-sheet { animation: td-up .32s cubic-bezier(.22,1.2,.36,1) both; }
@media (min-width: 640px) { .td-sheet { animation-name: td-pop; } }
.td-scroll { scrollbar-width: none; }
.td-scroll::-webkit-scrollbar { display: none; }
@keyframes td-spin { to { transform: rotate(360deg); } }
@keyframes td-in { from { opacity: 0; transform: scale(.8) rotate(-4deg); } to { opacity: 1; transform: none; } }
@keyframes td-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes td-pulse { 50% { opacity: .25; } }
@keyframes td-nudge { 0%, 88%, 100% { transform: none; } 91% { transform: rotate(-10deg) scale(1.08); } 94% { transform: rotate(10deg) scale(1.08); } 97% { transform: rotate(-4deg); } }
@keyframes td-fade { from { opacity: 0; } }
@keyframes td-up { from { transform: translateY(100%); } }
@keyframes td-pop { from { opacity: 0; transform: scale(.9); } }
@media (prefers-reduced-motion: reduce) {
  .td-rays, .td-title, .td-rise, .td-pulse, .td-help, .td-sheet, .td-fade { animation: none !important; }
  .td-fan-card, .td-lift, .td-press { transition: none !important; }
}
`;
