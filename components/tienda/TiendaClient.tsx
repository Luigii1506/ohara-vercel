"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import type { TiendaData, TiendaFolder } from "@/lib/tienda/hub";
import type { RankEntry, TiendaRanking } from "@/lib/tienda/ranking";
import { HELP, FAQ, type HelpKey } from "@/components/tienda/help";
import {
  HelpButton,
  HelpSheet,
  INK,
  LIME,
  MINT,
  NeedsLogin,
  PANEL,
  PURPLE,
  RED,
  SKY,
  ShopHero,
  ShopShell,
  YELLOW,
  display,
  sticker,
} from "@/components/shop/kit";

/**
 * /tienda — todos los links de Ohara en un solo lugar, cada sección con su
 * círculo «?» que explica cómo funciona (dueño 2026-12-19). Usa el kit de la
 * tienda (components/shop/kit.tsx), igual que /mystery, /compras, /intercambios
 * y /envio. Celular primero.
 */

const TZ = "America/Mexico_City";


const lastLiveLabel = (iso: string | null) => {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Último live: hoy";
  if (days === 1) return "Último live: ayer";
  if (days < 7) return `Último live: ${new Intl.DateTimeFormat("es-MX", { timeZone: TZ, weekday: "long" }).format(new Date(iso))}`;
  return null;
};

export default function TiendaClient({ data, palmstreetUrl }: { data: TiendaData; palmstreetUrl: string | null }) {
  const [help, setHelp] = useState<HelpKey | null>(null);
  const { status } = useSession();
  const loggedIn = status === "authenticated";
  const { live, folders, mystery } = data;

  const nav: { id: string; label: string }[] = [
    ...(data.ranking ? [{ id: "ranking", label: "👑 Ranking" }] : []),
    { id: "live", label: live.online ? "🔴 En vivo" : "📺 Live" },
    ...(folders.length ? [{ id: "carpetas", label: "🗂️ Carpetas" }] : []),
    ...(mystery || data.hasMysteryResults ? [{ id: "mystery", label: "🎁 Mystery" }] : []),
    { id: "compras", label: "📦 Mis compras" },
    { id: "intercambios", label: "🔁 Intercambios" },
    { id: "envio", label: "🏠 Envío" },
    { id: "dudas", label: "💬 Dudas" },
  ];

  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: FAN_CSS }} />
      <ShopHero
        tag="OHARA TCG · TIENDA"
        title="TODO OHARA"
        accent="EN UN LUGAR"
        home
        aside={
          live.online ? (
            <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black uppercase" style={{ background: RED }}>
              <span className="shop-pulse h-2 w-2 rounded-full bg-white" /> En vivo
            </span>
          ) : null
        }
        subtitle={
          <p>
            El live, nuestras carpetas, el Mystery Pack, tus compras, intercambios y tu envío. ¿Dudas? Toca el{" "}
            <span
              className="mx-0.5 inline-flex h-6 w-6 translate-y-[-1px] items-center justify-center rounded-full align-middle text-sm font-black"
              style={{ background: YELLOW, color: INK, boxShadow: `0 0 0 2px ${INK}` }}
              aria-hidden
            >
              ?
            </span>{" "}
            de cada sección y te lo explicamos.
          </p>
        }
      />

      {/* ───────── Atajos ───────── */}
      <nav className="sticky top-0 z-30 border-b border-white/10 backdrop-blur" style={{ background: "rgba(14,14,14,.86)" }} aria-label="Secciones">
        <div className="shop-scroll mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 py-3 sm:px-8">
          {nav.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="shop-press shrink-0 rounded-full px-3.5 py-1.5 text-sm font-black transition-colors hover:bg-white hover:text-black"
              style={{ boxShadow: "0 0 0 2px rgba(255,255,255,.22)" }}
            >
              {item.label}
            </a>
          ))}
        </div>
      </nav>

      <main className="mx-auto flex max-w-5xl flex-col gap-14 px-4 pb-24 pt-10 sm:px-8">
        {/* ───────── Ranking de la semana ───────── */}
        {data.ranking ? (
          <Section
            id="ranking"
            emoji="👑"
            title="Ranking de la semana"
            subtitle="Los que más compraron esta semana se ganan su título. Cada lunes se reinicia."
            onHelp={() => setHelp("ranking")}
          >
            <Ranking ranking={data.ranking} />
          </Section>
        ) : null}

        {/* ───────── Live ───────── */}
        <Section id="live" emoji="📺" title="El live en Palmstreet" onHelp={() => setHelp("live")}>
          <div
            className="shop-rise relative overflow-hidden rounded-2xl p-5 sm:p-7"
            style={{ background: live.online ? RED : "#1a1a1a", boxShadow: sticker(6, live.online ? "#fff" : "#2e2e2e") }}
          >
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1.5">
                {live.online ? (
                  <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                    <span className="shop-pulse h-2.5 w-2.5 rounded-full bg-white" /> Estamos en vivo ahorita
                  </span>
                ) : (
                  <span className="text-xs font-black uppercase tracking-wider text-white/60">{lastLiveLabel(live.lastAt) ?? "Abrimos sobres en vivo"}</span>
                )}
                <p className={`block ${display.className} text-2xl leading-tight sm:text-3xl`}>
                  {live.online ? "¡Entra! Estamos abriendo sobres" : "Sobres, Mystery Packs, breaks y juegos"}
                </p>
                <p className="block text-sm font-bold text-white/75">Compras en Palmstreet y abrimos tu compra en vivo, con tu nombre.</p>
              </div>
              {palmstreetUrl ? (
                <a
                  href={palmstreetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${display.className} shop-press inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-lg`}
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
            <div className="shop-rise overflow-hidden rounded-2xl" style={{ background: PURPLE, boxShadow: sticker(6) }}>
              <div className="shop-dots grid gap-6 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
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
                      <p className={`block ${display.className} text-2xl leading-tight sm:text-3xl`}>{mystery.name}</p>
                      {mystery.remaining > 0 ? (
                        <div className="flex flex-wrap gap-3">
                          <Pill value={String(mystery.remaining)} label={mystery.remaining === 1 ? "carta queda" : "cartas quedan"} />
                          <Pill value={`🔥 ${mystery.hitsLeft}`} label={mystery.hitsLeft === 1 ? "hit adentro" : "hits adentro"} />
                        </div>
                      ) : (
                        <p className="block text-sm font-bold text-white/85">
                          Ya salieron las {mystery.total} cartas de este pool. Avisamos en el live cuando haya uno nuevo.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className={`block ${display.className} text-2xl leading-tight sm:text-3xl`}>Mira lo que ya salió</p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-3">
                    <Link
                      href="/mystery"
                      className={`${display.className} shop-press inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-lg`}
                      style={{ background: LIME, color: INK, boxShadow: sticker(4, INK) }}
                    >
                      ¿Qué le tocó a cada quien? →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setHelp("mystery")}
                      className="shop-press inline-flex items-center gap-2 rounded-xl bg-black/30 px-4 py-2.5 text-sm font-black"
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

        {/* ───────── Mis compras · Intercambios · Envío ───────── */}
        <div className="grid grid-cols-1 gap-14 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3">
          <Section id="compras" emoji="📦" title="Mis compras" onHelp={() => setHelp("compras")} small>
            <Tile
              href="/compras"
              color={SKY}
              title="Ver lo que compré"
              text="Las cartas que compraste en nuestras carpetas, con o sin cuenta."
              cta="Abrir mis compras"
            />
          </Section>
          <Section id="intercambios" emoji="🔁" title="Intercambios" onHelp={() => setHelp("intercambios")} small>
            <Tile
              href="/intercambios"
              color={MINT}
              title="Dar cartas a alguien"
              text="¿Le regalaste o vendiste cartas a alguien del live? Dínoslo aquí y le llegan."
              cta={loggedIn ? "Abrir intercambios" : "Entrar y dar cartas"}
              badge={loggedIn ? null : <NeedsLogin loggedIn={false} />}
            />
          </Section>
          <Section id="envio" emoji="🏠" title="Mi dirección" onHelp={() => setHelp("envio")} small>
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
            {FAQ.map((item, i) => (
              <details
                key={item.q}
                className="shop-faq shop-rise group rounded-2xl px-5 py-4"
                style={{ background: PANEL, boxShadow: "0 0 0 2px #2a2a2a", animationDelay: `${i * 50}ms` }}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-black">
                  {item.q}
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg leading-none transition-transform duration-300 group-open:rotate-45"
                    style={{ background: LIME, color: INK }}
                    aria-hidden
                  >
                    +
                  </span>
                </summary>
                <p className="block mt-3 text-[15px] font-semibold leading-relaxed text-white/80">{item.a}</p>
              </details>
            ))}
          </div>
          <p className="block mt-6 text-center text-sm font-bold text-white/60">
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

      {help ? <HelpSheet content={HELP[help]({ priceMxn: mystery?.priceMxn ?? null })} onClose={() => setHelp(null)} /> : null}
    </ShopShell>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────────

function Section({
  id,
  emoji,
  title,
  subtitle,
  onHelp,
  small = false,
  children,
}: {
  id: string;
  emoji: string;
  title: string;
  subtitle?: string;
  onHelp?: () => void;
  small?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col" aria-labelledby={`${id}-title`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={`${id}-title`} className={`${display.className} leading-none ${small ? "text-[28px]" : "text-3xl sm:text-4xl"}`}>
            <span className="mr-2" aria-hidden>
              {emoji}
            </span>
            {title}
          </h2>
          {subtitle ? <p className="block text-sm font-bold text-white/65">{subtitle}</p> : null}
        </div>
        {onHelp ? <HelpButton onClick={onHelp} label={`¿Cómo funciona ${title}?`} text={small ? "" : "¿Cómo funciona?"} /> : null}
      </div>
      {children}
    </section>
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
                animationDelay: `${120 + i * 70}ms`,
              } as CSSProperties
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
    <div
      className="shop-rise shop-lift group relative flex flex-col overflow-hidden rounded-2xl text-white"
      style={{ background: PANEL, animationDelay: `${index * 70}ms`, boxShadow: sticker(6, "#2e2e2e") }}
    >
      <div className="relative flex h-44 items-end justify-center overflow-hidden pb-4" style={{ background: accent }}>
        <div className="shop-dots absolute inset-0 opacity-60" aria-hidden />
        {folder.preview.length ? <Fan cards={folder.preview} /> : <span className="relative text-5xl">🗂️</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-col gap-1">
          <p className={`block ${display.className} text-2xl leading-tight text-white`}>{folder.name}</p>
          {folder.description ? <p className="line-clamp-2 text-sm font-bold text-white/60">{folder.description}</p> : null}
          <p className="block text-sm font-bold text-white/60">
            {folder.available} {folder.available === 1 ? "carta disponible" : "cartas disponibles"}
          </p>
        </div>
        <span
          className={`${display.className} mt-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-lg transition-transform group-hover:-translate-y-0.5`}
          style={{ background: LIME, color: INK, boxShadow: sticker(3, INK) }}
        >
          Ver carpeta →
        </span>
      </div>
      <StretchedLink href={`/lists/${folder.id}`} label={`Ver carpeta ${folder.name}`} />
    </div>
  );
}

/**
 * Toda la tarjeta es clic, pero el texto NO va dentro del <a>: en iPhone con «Formas de
 * botón» (y algunos navegadores) todo el texto de un link sale subrayado.
 */
function StretchedLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="absolute inset-0 z-10 rounded-2xl focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#E0FF1A]"
    />
  );
}

function Tile({
  href,
  color,
  title,
  text,
  cta,
  badge,
}: {
  href: string;
  color: string;
  title: string;
  text: string;
  cta: string;
  badge?: ReactNode;
}) {
  return (
    <div
      className="shop-rise shop-lift group relative flex min-h-[220px] flex-1 flex-col gap-3 rounded-2xl p-5 sm:p-6"
      style={{ background: color, color: INK, boxShadow: sticker(6) }}
    >
      {badge ? <div>{badge}</div> : null}
      <p className={`block ${display.className} text-2xl leading-tight`}>{title}</p>
      <p className="block text-[15px] font-bold leading-snug opacity-80">{text}</p>
      <span
        className={`${display.className} mt-auto inline-flex w-fit items-center gap-2 rounded-xl px-4 py-2.5 text-lg text-white transition-transform group-hover:-translate-y-0.5`}
        style={{ background: INK }}
      >
        {cta} →
      </span>
      <StretchedLink href={href} label={title} />
    </div>
  );
}

// ─── Ranking ──────────────────────────────────────────────────────────────

const GOLD = "#FFC83D";

const weekLabel = (iso: string) => {
  const start = new Date(iso);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  const day = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric" });
  const month = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, month: "short" });
  const sameMonth = month.format(start) === month.format(end);
  return sameMonth
    ? `Semana del ${day.format(start)} al ${day.format(end)} de ${month.format(end).replace(".", "")}`
    : `Semana del ${day.format(start)} de ${month.format(start).replace(".", "")} al ${day.format(end)} de ${month.format(end).replace(".", "")}`;
};

function Avatar({ entry, size }: { entry: RankEntry; size: number }) {
  const [broken, setBroken] = useState(false);
  const ring = { width: size, height: size, boxShadow: `0 0 0 3px ${INK}` };
  if (!entry.avatarUrl || broken) {
    return (
      <span className={`${display.className} flex shrink-0 items-center justify-center rounded-full bg-white`} style={{ ...ring, color: INK, fontSize: size * 0.45 }}>
        {entry.username.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={entry.avatarUrl}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="shrink-0 rounded-full bg-white object-cover"
      style={ring}
    />
  );
}

function Ranking({ ranking }: { ranking: TiendaRanking }) {
  const king = ranking.entries.find((e) => e.title === "king") ?? null;
  const yonko = ranking.entries.filter((e) => e.title === "yonko");
  const seats = Array.from({ length: 4 }, (_, i) => yonko[i] ?? null);
  return (
    <div className="flex flex-col gap-6">
      {/* Rey de los Piratas */}
      <div className="shop-rise relative overflow-hidden rounded-2xl" style={{ background: GOLD, color: INK, boxShadow: sticker(6) }}>
        <div className="shop-dots absolute inset-0 opacity-40" aria-hidden />
        <div className="relative flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:p-8 sm:text-left">
          <div className="relative shrink-0">
            <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-4xl" aria-hidden>
              👑
            </span>
            {king ? (
              <Avatar entry={king} size={104} />
            ) : (
              <span className="flex h-[104px] w-[104px] items-center justify-center rounded-full bg-black/15 text-4xl" style={{ boxShadow: `0 0 0 3px ${INK}` }}>
                🏴‍☠️
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs font-black uppercase tracking-[0.2em] opacity-70">Kaizoku-Ō</span>
            <p className={`block ${display.className} text-3xl leading-none sm:text-4xl`}>Rey de los Piratas</p>
            {king ? (
              <p className={`block ${display.className} truncate text-2xl leading-tight`}>@{king.username}</p>
            ) : (
              <p className={`block ${display.className} text-2xl leading-tight opacity-70`}>El trono está vacío… ¿serás tú?</p>
            )}
            <p className="block max-w-xl text-sm font-bold leading-snug opacity-80">
              El título máximo entre los piratas: solo quien conquista la Grand Line y llega a Laugh Tale. Esta semana, la corona es de quien
              más compró en Ohara.
            </p>
          </div>
        </div>
      </div>

      {/* Los Cuatro Emperadores */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className={`block ${display.className} text-2xl leading-none`}>Los Cuatro Emperadores · Yonko</p>
          <p className="block text-sm font-bold text-white/65">
            Los cuatro capitanes más poderosos, que gobiernan el Nuevo Mundo como auténticos monarcas.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {seats.map((entry, i) =>
            entry ? (
              <div
                key={entry.username}
                className="shop-rise flex flex-col items-center gap-3 rounded-2xl p-4 text-center"
                style={{ background: RED, boxShadow: sticker(5), animationDelay: `${80 + i * 60}ms` }}
              >
                <Avatar entry={entry} size={64} />
                <div className="flex w-full min-w-0 flex-col gap-0.5">
                  <p className={`block ${display.className} truncate text-lg leading-tight`}>@{entry.username}</p>
                  <span className="text-[11px] font-black uppercase tracking-wider text-white/80">Yonko</span>
                </div>
              </div>
            ) : (
              <div
                key={`free-${i}`}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/25 p-4 text-center"
              >
                <span className="text-3xl opacity-60" aria-hidden>
                  ⚓
                </span>
                <p className={`block ${display.className} text-lg leading-tight text-white/70`}>Lugar libre</p>
                <span className="text-[11px] font-black uppercase tracking-wider text-white/45">¿Serás tú?</span>
              </div>
            )
          )}
        </div>
      </div>

      <p className="block text-center text-xs font-black uppercase tracking-wider text-white/50">
        {weekLabel(ranking.weekStart)} · se reinicia el lunes
      </p>
    </div>
  );
}

const FAN_CSS = `
.td-fan-card {
  transform: translateY(var(--y)) rotate(var(--r));
  transform-origin: bottom center;
  transition: transform .25s cubic-bezier(.34,1.56,.64,1);
}
.group:hover .td-fan-card, .td-fan:hover .td-fan-card { transform: translateY(calc(var(--y) - 8px)) rotate(calc(var(--r) * 1.6)); }
@media (prefers-reduced-motion: reduce) { .td-fan-card { transition: none !important; } }
`;
