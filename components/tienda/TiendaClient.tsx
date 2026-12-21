"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Anchor, ArrowLeftRight, ArrowRight, ArrowUpRight, ChevronRight, Crown, Flame, FolderOpen, Instagram, Lock, MapPin, Package, Plus, type LucideIcon } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { cn } from "@/lib/utils";
import type { TiendaData, TiendaFolder } from "@/lib/tienda/hub";
import type { RankEntry, TiendaRanking } from "@/lib/tienda/ranking";
import { HELP, FAQ, type HelpKey } from "@/components/tienda/help";
import { HelpButton, HelpSheet, ShopShell, btnGhost, btnInk } from "@/components/shop/kit";
import { Badge, BandGlow, DisplayTitle, Segmented, SheetCap, Skeleton } from "@/components/oh";

/**
 * /tienda — todos los links de Ohara en un solo lugar, cada sección con su «¿Cómo funciona?» (dueño 2026-12-19).
 * Tema Ohara (docs/diseno.md, dueño 2026-12-20: «se ve muy feo aún»): portada azul marino que sigue a la barra de
 * arriba (título, los 3 accesos y el ranking), secciones con encabezado editorial, carpetas compactas, Mystery como
 * banner y preguntas en dos columnas. Celular: todo en una columna; accesos y carpetas como renglones.
 */

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

export default function TiendaClient({ data }: { data: TiendaData; palmstreetUrl?: string | null }) {
  const [help, setHelp] = useState<HelpKey | null>(null);
  const { status } = useSession();
  const loggedIn = status === "authenticated";
  const isAdmin = useUser().role === "ADMIN";
  const { live, folders, mystery } = data;
  const showFolders = folders.length > 0 || isAdmin;
  const showMystery = Boolean(mystery || data.hasMysteryResults);

  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: TD_CSS }} />

      {/* ───────── Portada (marino, sigue a la barra) ───────── */}
      <section className="relative border-t border-white/10 bg-oh-bar text-oh-on-bar" aria-labelledby="tienda-title">
        <BandGlow />
        <div
          className={cn(
            // pb = lo de siempre + el inicio de la hoja (20/28 px).
            "relative mx-auto flex max-w-7xl flex-col gap-8 px-4 pb-[60px] pt-8 md:px-8 md:pb-[84px] md:pt-12",
            data.ranking && "lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-12",
          )}
        >
          <div className="flex min-w-0 flex-col">
            <div className="oh-rise flex flex-wrap items-center gap-2.5">
              <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">Tienda Ohara</span>
              {live.online ? (
                <span className="inline-flex h-6 items-center gap-1.5 rounded-oh-badge bg-oh-live px-2 text-[12px] font-semibold text-white">
                  <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-white" aria-hidden />
                  En vivo
                </span>
              ) : null}
            </div>
            <DisplayTitle id="tienda-title" className="oh-rise mt-3 text-[30px] text-oh-on-bar md:text-[40px]" style={rise(1)}>
              Todo Ohara en un lugar
            </DisplayTitle>
            <p className="oh-rise mt-3 max-w-xl text-[15px] leading-relaxed text-oh-bar-subtle md:text-[17px]" style={rise(2)}>
              Tus compras, intercambios y dirección de envío, nuestras carpetas a la venta y el Mystery Pack.
            </p>

            <div className="mt-7 grid grid-cols-1 gap-2 md:mt-9 md:grid-cols-3 md:gap-3">
              <Shortcut
                id="compras"
                href="/compras"
                icon={Package}
                title="Mis compras"
                text="Lo que compraste en nuestras carpetas, con o sin cuenta."
                linkLabel="Ver lo que compré"
                onHelp={() => setHelp("compras")}
                index={3}
              />
              <Shortcut
                id="intercambios"
                href="/intercambios"
                icon={ArrowLeftRight}
                title="Intercambios"
                text="¿Le diste cartas a alguien del live? Dínoslo y le llegan."
                linkLabel="Dar cartas a alguien"
                locked={!loggedIn}
                onHelp={() => setHelp("intercambios")}
                index={4}
              />
              <Shortcut
                id="envio"
                href="/envio"
                icon={MapPin}
                title="Mi dirección"
                text="Para mandarte lo que compraste por J&T. Toma un minuto."
                linkLabel="Dejar mi dirección"
                onHelp={() => setHelp("envio")}
                index={5}
              />
            </div>
          </div>

          {data.ranking ? (
            <div id="ranking" className="oh-rise scroll-mt-24" style={rise(4)}>
              <Ranking ranking={data.ranking} onHelp={() => setHelp("ranking")} />
            </div>
          ) : null}
        </div>
        <SheetCap />
      </section>

      <main className="mx-auto flex max-w-7xl flex-col gap-14 px-4 pb-24 pt-4 md:gap-20 md:px-8 md:pt-8">
        {/* ───────── Carpetas ───────── */}
        {showFolders ? (
          <section id="carpetas" className="oh-reveal flex scroll-mt-24 flex-col" aria-labelledby="carpetas-title">
            <Folders folders={folders} isAdmin={isAdmin} onHelp={() => setHelp("carpetas")} />
          </section>
        ) : null}

        {/* ───────── Mystery ───────── */}
        {showMystery ? (
          <section id="mystery" className="oh-reveal flex scroll-mt-24 flex-col" aria-labelledby="mystery-title">
            <SectionHead
              id="mystery-title"
              title="Mystery Pack"
              subtitle="Una carta real al azar en cada sobre."
              help={<HelpButton onClick={() => setHelp("mystery")} label="¿Cómo funciona Mystery Pack?" />}
            />
            <MysteryCard mystery={mystery} />
          </section>
        ) : null}

        {/* ───────── Dudas ───────── */}
        <section
          id="dudas"
          className="oh-reveal grid scroll-mt-24 gap-6 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-12"
          aria-labelledby="dudas-title"
        >
          <div className="flex flex-col gap-3">
            <DisplayTitle as="h2" id="dudas-title" className="text-[24px] md:text-[30px]">
              Preguntas rápidas
            </DisplayTitle>
            <p className="block text-[15px] leading-relaxed text-oh-subtle">
              ¿No está tu duda? Escríbenos y te contestamos.
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <ContactLink href="https://www.instagram.com/ohara.tcg" label="Instagram" icon={<Instagram className="h-[18px] w-[18px]" aria-hidden />} />
              <ContactLink href="https://discord.com/invite/BJYGaAuadB" label="Discord" icon={<DiscordGlyph className="h-[18px] w-[18px]" />} />
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-oh-line bg-oh-surface px-5 shadow-oh-xs md:px-6">
            {FAQ.map((item) => (
              <details key={item.q} className="group border-b border-oh-line last:border-b-0">
                <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-semibold text-oh-heading outline-none focus-visible:bg-oh-muted [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <Plus
                    className="h-5 w-5 shrink-0 text-oh-subtle transition-transform duration-300 group-open:rotate-45 group-open:text-oh-heading"
                    aria-hidden
                  />
                </summary>
                <p className="block max-w-2xl pb-5 pr-8 text-[15px] leading-relaxed text-oh-subtle">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {help ? <HelpSheet content={HELP[help]({ priceMxn: mystery?.priceMxn ?? null })} onClose={() => setHelp(null)} /> : null}
    </ShopShell>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────────

/** Link a una red: botón secundario con su logo y ↗ (se abre en otra pestaña). Colores neutros, como todo lo demás. */
function ContactLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (se abre en otra pestaña)`}
      className="oh-press group inline-flex h-11 items-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface pl-3 pr-3.5 text-sm font-semibold text-oh-heading outline-none transition-colors duration-200 hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
    >
      {icon}
      {label}
      <ArrowUpRight
        className="h-3.5 w-3.5 text-oh-faint transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-oh-heading"
        aria-hidden
      />
    </a>
  );
}

/** Logo de Discord (lucide no lo trae). */
function DiscordGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M20.32 4.37A19.8 19.8 0 0 0 15.4 2.85a13.7 13.7 0 0 0-.63 1.29 18.4 18.4 0 0 0-5.53 0 12.6 12.6 0 0 0-.64-1.29 19.7 19.7 0 0 0-4.93 1.52C.53 9.04-.32 13.58.1 18.06a19.9 19.9 0 0 0 6.04 3.05c.49-.66.92-1.36 1.29-2.1a12.9 12.9 0 0 1-2.03-.97l.5-.39a14.2 14.2 0 0 0 12.2 0l.5.39c-.65.38-1.33.71-2.04.97.37.74.8 1.44 1.29 2.1a19.8 19.8 0 0 0 6.05-3.05c.5-5.19-.84-9.69-3.55-13.69ZM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42s.96-2.42 2.16-2.42c1.21 0 2.18 1.1 2.16 2.42 0 1.33-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.16-1.09-2.16-2.42s.96-2.42 2.16-2.42c1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

/**
 * Encabezado de sección: título (h2) + una línea de texto; a la derecha, a la altura del título, «¿Cómo funciona?».
 * Sin etiqueta chica encima (repetía lo que dice el título) ni raya: el espacio separa.
 */
function SectionHead({ id, title, subtitle, help }: { id: string; title: string; subtitle?: string; help?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4 md:mb-6">
      <div className="flex min-w-0 flex-col gap-1">
        <DisplayTitle as="h2" id={id} className="text-[24px] md:text-[30px]">
          {title}
        </DisplayTitle>
        {subtitle ? <p className="block text-[15px] leading-relaxed text-oh-subtle">{subtitle}</p> : null}
      </div>
      {help ? <div className="shrink-0 pt-0.5 md:pt-1">{help}</div> : null}
    </div>
  );
}

/**
 * Toda la tarjeta es clic, pero el texto NO va dentro del <a>: en iPhone con «Formas de
 * botón» (y algunos navegadores) todo el texto de un link sale subrayado.
 */
function StretchedLink({ href, label, onDark = false }: { href: string; label: string; onDark?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(
        "absolute inset-0 z-10 rounded-oh-card outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        onDark ? "focus-visible:ring-oh-gold focus-visible:ring-offset-oh-bar" : "focus-visible:ring-oh-primary focus-visible:ring-offset-oh-bg",
      )}
    />
  );
}

/** Acceso sobre la portada marina. Celular = renglón (ícono · título y texto · ? · flecha); md+ = tarjeta en 3 columnas. */
function Shortcut({
  id,
  href,
  icon: Icon,
  title,
  text,
  linkLabel,
  locked = false,
  onHelp,
  index,
}: {
  id: string;
  href: string;
  icon: LucideIcon;
  title: string;
  text: string;
  linkLabel: string;
  locked?: boolean;
  onHelp: () => void;
  index: number;
}) {
  return (
    // oh-rise va afuera: su animación deja fijo «transform» y le ganaría al presionar de la tarjeta.
    <div id={id} className="oh-rise flex scroll-mt-24" style={rise(index)}>
      <div className="oh-press group relative flex w-full items-center gap-3.5 rounded-oh-card border border-white/10 bg-oh-bar-field p-3.5 transition-colors duration-200 hover:border-white/25 md:flex-col md:items-stretch md:gap-3 md:p-4">
        <div className="flex shrink-0 items-center justify-between md:w-full">
          <span className="flex h-10 w-10 items-center justify-center rounded-oh-control bg-white/10 text-oh-gold" aria-hidden>
            <Icon className="h-5 w-5" />
          </span>
          <HelpButton onClick={onHelp} label={`¿Cómo funciona ${title}?`} text="" tone="onPrimary" className="relative z-20 hidden md:inline-flex" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold leading-tight text-oh-on-bar md:text-base">
            {title}
            {locked ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-oh-badge bg-white/10 px-1.5 text-[11px] font-semibold text-oh-bar-subtle">
                <Lock className="h-3 w-3" aria-hidden />
                Con cuenta
              </span>
            ) : null}
          </p>
          <p className="text-[13px] leading-snug text-oh-bar-subtle">{text}</p>
        </div>
        <HelpButton onClick={onHelp} label={`¿Cómo funciona ${title}?`} text="" tone="onPrimary" className="relative z-20 md:hidden" />
        <ArrowRight
          className="h-4 w-4 shrink-0 text-oh-gold transition-transform duration-300 group-hover:translate-x-1 md:hidden"
          aria-hidden
        />
        <StretchedLink href={href} label={linkLabel} onDark />
      </div>
    </div>
  );
}

function CardImg({ card, className }: { card: { name: string; code: string; src: string | null }; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!card.src || broken) {
    return (
      <div
        className={cn("flex items-center justify-center bg-oh-muted p-2 text-center text-[12px] font-semibold text-oh-subtle", className)}
      >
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
      className={cn("object-cover", className)}
    />
  );
}

/** Abanico de cartas (portada de carpeta). */
function Fan({
  cards,
  width,
  max = 5,
  spread = 0.42,
}: {
  cards: { name: string; code: string; src: string | null }[];
  width: number;
  max?: number;
  /** Cuánto se ve de cada carta detrás de la siguiente (0–1). */
  spread?: number;
}) {
  const shown = cards.slice(0, max);
  const mid = (shown.length - 1) / 2;
  const w = width;
  return (
    <div className="td-fan relative flex items-end justify-center" style={{ height: w * 1.45, width: w + (shown.length - 1) * (w * spread) }}>
      {shown.map((card, i) => {
        const offset = i - mid;
        return (
          <div
            key={`${card.code}-${i}`}
            className="td-fan-card absolute bottom-0 overflow-hidden rounded-[6px] bg-oh-muted"
            style={
              {
                width: w,
                aspectRatio: "63 / 88",
                left: i * (w * spread),
                zIndex: i,
                "--r": `${offset * 5}deg`,
                "--y": `${Math.abs(offset) * 4}px`,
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

/**
 * Carpetas de venta. Un ADMIN además tiene el interruptor «Master sets» (dueño 2026-12-19): las carpetas de cada
 * set OP/EB con su playset (lib/tienda/masterSets.ts), que solo él ve; se piden a /api/admin al prenderlo.
 * Dos formas (docs/DESIGN_NOIR_ORO.md §1, dueño 2026-12-20: «está horrible, mejóralo»):
 * celular = lista de una columna (renglón con mini portada; 4 y «Ver las N»), escritorio = cuadrícula de portadas.
 */
const MOBILE_FOLDERS = 4;

function Folders({ folders, isAdmin, onHelp }: { folders: TiendaFolder[]; isAdmin: boolean; onHelp: () => void }) {
  const [view, setView] = useState<"sale" | "master">("sale");
  const [master, setMaster] = useState<TiendaFolder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!isAdmin || view !== "master" || master) return;
    fetch("/api/admin/tienda/master-sets")
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((json: { folders: TiendaFolder[] }) => setMaster(json.folders))
      .catch(() => setFailed(true));
  }, [isAdmin, view, master]);
  const shown = isAdmin && view === "master" ? master : folders;
  // Con una sola de más se enseñan todas (un botón para esconder una sobra).
  const collapsible = Boolean(shown && shown.length > MOBILE_FOLDERS + 1);
  const mobileShown = shown ? (expanded || !collapsible ? shown : shown.slice(0, MOBILE_FOLDERS)) : null;

  return (
    <>
      <SectionHead
        id="carpetas-title"
        title="Carpetas a la venta"
        subtitle="Nuestras carpetas reales: elige tus cartas y paga con Mercado Pago."
        help={<HelpButton onClick={onHelp} label="¿Cómo funciona Carpetas a la venta?" />}
      />
      <div className="flex flex-col gap-5">
        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              ariaLabel="Qué carpetas ver"
              value={view}
              onChange={(next) => {
                setFailed(false);
                setExpanded(false);
                setView(next);
              }}
              options={[
                { value: "sale", label: "A la venta" },
                { value: "master", label: "Master sets" },
              ]}
            />
            <span className="text-[12px] font-medium text-oh-subtle">Solo tú lo ves</span>
          </div>
        ) : null}
        {shown === null ? (
          failed ? (
            <p className="block text-[15px] text-oh-subtle">No se pudieron cargar los master sets. Recarga la página.</p>
          ) : (
            <>
              <div className="flex flex-col gap-3 md:hidden">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[120px] rounded-oh-card" />
                ))}
              </div>
              <div className="hidden gap-4 md:grid md:grid-cols-3 lg:grid-cols-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[268px] rounded-oh-card" />
                ))}
              </div>
            </>
          )
        ) : shown.length ? (
          <>
            {/* Celular: lista de una columna */}
            <div className="flex flex-col gap-2 md:hidden">
              {mobileShown!.map((folder, i) => (
                <FolderRow key={folder.id} folder={folder} index={i} />
              ))}
              {collapsible ? (
                <button type="button" onClick={() => setExpanded((v) => !v)} className={cn(btnGhost, "w-full")}>
                  {expanded ? "Ver menos" : `Ver las ${shown.length} carpetas`}
                </button>
              ) : null}
            </div>
            {/* Escritorio: cuadrícula de portadas */}
            <div className="hidden gap-4 md:grid md:grid-cols-3 lg:grid-cols-4">
              {shown.map((folder, i) => (
                <FolderTile key={folder.id} folder={folder} index={i} />
              ))}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-oh-card border border-dashed border-oh-border-strong px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-oh-control bg-oh-muted text-oh-heading" aria-hidden>
              <FolderOpen className="h-5 w-5" />
            </span>
            <p className="block text-[15px] text-oh-subtle">
              {view === "master" ? "Aún no hay carpetas Master Set." : "No hay carpetas a la venta ahorita."}
            </p>
          </div>
        )}
      </div>
    </>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Color de la carpeta (lo elige el dueño: dato, no diseño) → portada tipo carpeta de verdad. Sin color = oro. */
function folderColor(folder: TiendaFolder) {
  return HEX.test(folder.color ?? "") ? folder.color! : "rgb(var(--oh-gold))";
}

const money = (n: number, currency: string) =>
  currency === "MXN" ? `$${Math.round(n).toLocaleString("es-MX")} MXN` : `US$${n.toFixed(2)}`;

/** «60 cartas» o la línea propia de las Master Set. */
const countOf = (folder: TiendaFolder) =>
  folder.meta ?? `${folder.available} ${folder.available === 1 ? "carta" : "cartas"}`;

/**
 * Portada: el color de la carpeta de fondo (lo elige el dueño) y sus cartas más caras en abanico, chicas y poco
 * encimadas para que se vean casi completas (dueño 2026-12-20: color de la carpeta + abanico, sin argollas, sin zoom).
 */
function FolderPage({ folder, size }: { folder: TiendaFolder; size: "row" | "tile" }) {
  const tile = size === "tile";
  const color = folderColor(folder);
  return (
    <div
      className={cn(
        "relative isolate flex shrink-0 items-center justify-center overflow-hidden",
        tile ? "h-48" : "h-[96px] w-[96px] rounded-oh-control",
      )}
      style={{ backgroundColor: color, backgroundImage: `linear-gradient(170deg, transparent 0%, color-mix(in srgb, ${color} 70%, black) 100%)` }}
    >
      {folder.preview.length ? (
        <Fan cards={folder.preview} width={tile ? 66 : 32} max={tile ? 4 : 3} spread={tile ? 0.66 : 0.5} />
      ) : (
        <FolderOpen className={cn("text-white/80", tile ? "h-10 w-10" : "h-7 w-7")} aria-hidden />
      )}
    </div>
  );
}

/** Precio «desde» de la carpeta. */
function FolderFrom({ folder, className }: { folder: TiendaFolder; className?: string }) {
  if (folder.from === null) return null;
  return (
    <p className={cn("whitespace-nowrap text-[13px] text-oh-subtle", className)}>
      desde <span className="text-[15px] font-bold tabular-nums text-oh-ink">{money(folder.from, folder.currency)}</span>
    </p>
  );
}

/** Celular: renglón (página chica · nombre, cuántas y desde cuánto · flecha). Toda la tarjeta se toca. */
function FolderRow({ folder, index }: { folder: TiendaFolder; index: number }) {
  return (
    <div className="oh-rise flex" style={rise(index)}>
      <div className="oh-press group relative flex w-full items-center gap-3.5 rounded-oh-card border border-oh-border bg-oh-surface p-2 pr-4">
        <FolderPage folder={folder} size="row" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="line-clamp-2 text-[16px] font-bold leading-tight text-oh-heading">{folder.name}</p>
          <p className="text-[13px] tabular-nums text-oh-subtle">{countOf(folder)}</p>
          <FolderFrom folder={folder} className="mt-1" />
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-oh-faint" aria-hidden />
        <StretchedLink href={`/lists/${folder.id}`} label={`Ver carpeta ${folder.name}`} />
      </div>
    </div>
  );
}

/** Escritorio: la página de la carpeta + nombre, cuántas cartas y «desde $X →». Toda la tarjeta es el link. */
function FolderTile({ folder, index }: { folder: TiendaFolder; index: number }) {
  return (
    <div className="oh-rise flex" style={rise(index)}>
      <div className="oh-press oh-lift group relative flex w-full flex-col overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface">
        <FolderPage folder={folder} size="tile" />
        <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
          <p className="line-clamp-1 text-[16px] font-bold leading-snug text-oh-heading" title={folder.name}>
            {folder.name}
          </p>
          <p className="mt-0.5 text-[13px] tabular-nums text-oh-subtle">{countOf(folder)}</p>
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            <FolderFrom folder={folder} />
            <ArrowRight
              className="h-4 w-4 shrink-0 text-oh-faint transition-[color,transform] duration-300 group-hover:translate-x-0.5 group-hover:text-oh-heading"
              aria-hidden
            />
          </div>
        </div>
        <StretchedLink href={`/lists/${folder.id}`} label={`Ver carpeta ${folder.name}`} />
      </div>
    </div>
  );
}

/** Banner del Mystery: texto y acciones a la izquierda, premios (o el sobre) sobre marino a la derecha. */
function MysteryCard({ mystery }: { mystery: TiendaData["mystery"] }) {
  const available = Boolean(mystery?.selling && !mystery.soldOut);
  // Lo que sigue adentro; si ya se agotó, lo mejor que salió (nunca un panel vacío).
  const showcase = mystery?.preview.length
    ? { label: "Siguen adentro", cards: mystery.preview }
    : mystery?.best.length
      ? { label: "Lo mejor que salió", cards: mystery.best }
      : null;
  return (
    <div
      className={cn(
        "oh-rise grid overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface",
        showcase && "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
      )}
    >
      <div className="order-2 flex flex-col gap-5 p-5 md:order-1 md:p-8">
        {mystery ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-[28px] font-bold tabular-nums leading-none text-oh-heading md:text-[32px]">${mystery.priceMxn} MXN</span>
              <span className="text-sm text-oh-subtle">el sobre</span>
              {available ? (
                <Badge tone="ok">Disponible</Badge>
              ) : (
                <Badge tone={mystery.soldOut ? "live" : "warn"}>{mystery.soldOut ? "Agotado por ahora" : "En pausa"}</Badge>
              )}
            </div>
            {mystery.remaining > 0 ? (
              <dl className="grid max-w-sm grid-cols-2 divide-x divide-oh-border rounded-oh-control border border-oh-border">
                <div className="flex flex-col gap-0.5 px-4 py-3">
                  <dt className="text-[12px] font-medium text-oh-subtle">{mystery.remaining === 1 ? "Carta queda" : "Cartas quedan"}</dt>
                  <dd className="text-xl font-bold tabular-nums text-oh-heading">{mystery.remaining}</dd>
                </div>
                <div className="flex flex-col gap-0.5 px-4 py-3">
                  <dt className="flex items-center gap-1 text-[12px] font-medium text-oh-subtle">
                    <Flame className="h-3.5 w-3.5" aria-hidden />
                    {mystery.hitsLeft === 1 ? "Hit adentro" : "Hits adentro"}
                  </dt>
                  <dd className="text-xl font-bold tabular-nums text-oh-heading">{mystery.hitsLeft}</dd>
                </div>
              </dl>
            ) : (
              <p className="block max-w-md text-[15px] leading-relaxed text-oh-subtle">
                Ya salieron las {mystery.total} cartas de este pool. Avisamos en el live cuando haya uno nuevo.
              </p>
            )}
          </>
        ) : (
          <p className="block max-w-md text-[15px] leading-relaxed text-oh-subtle">
            Mira qué cartas salieron en cada sobre y cuánto valen.
          </p>
        )}
        {/* Una sola acción: la ayuda ya está en «¿Cómo funciona?» del encabezado (abría lo mismo). */}
        <div className="mt-auto flex">
          <Link href="/mystery" className={cn(btnInk, "h-11 w-full sm:w-auto")}>
            Ver qué le tocó a cada quien
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
      {showcase ? (
        <div className="order-1 flex flex-col justify-center gap-4 bg-oh-bar px-5 py-6 text-oh-on-bar md:order-2 md:px-8">
          <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">{showcase.label}</span>
          <ul className="grid grid-cols-4 gap-2.5 md:gap-3">
            {showcase.cards.map((card, i) => (
              <li key={`${card.code}-${i}`} className="flex min-w-0 flex-col gap-1.5">
                <div className="aspect-[63/88] overflow-hidden rounded-[6px] bg-white/10">
                  <CardImg card={card} className="h-full w-full object-contain" />
                </div>
                {card.valueMxn ? (
                  <span className="text-[13px] font-bold tabular-nums text-oh-on-bar">${card.valueMxn.toLocaleString("es-MX")}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// ─── Ranking ──────────────────────────────────────────────────────────────

const TZ = "America/Mexico_City";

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

function Avatar({ entry, size, className }: { entry: RankEntry; size: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!entry.avatarUrl || broken) {
    return (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-white/15 font-oh-display text-oh-on-bar",
          className,
        )}
        style={{ width: size, height: size, fontSize: size * 0.42 }}
      >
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
      className={cn("shrink-0 rounded-full bg-white/15 object-cover", className)}
      style={{ width: size, height: size }}
    />
  );
}

/** Tarjeta sobre la portada marina (los dos modos). Solo orden, @ y foto: NUNCA montos. */
function Ranking({ ranking, onHelp }: { ranking: TiendaRanking; onHelp: () => void }) {
  const king = ranking.entries.find((e) => e.title === "king") ?? null;
  const yonko = ranking.entries.filter((e) => e.title === "yonko");
  const seats = Array.from({ length: 4 }, (_, i) => yonko[i] ?? null);
  return (
    <div className="relative overflow-hidden rounded-oh-card border border-white/10 bg-white/[0.04] p-5 text-oh-on-bar md:p-6">
      
      <div className="relative flex items-center justify-between gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">Ranking de la semana</span>
        <HelpButton onClick={onHelp} label="¿Cómo funciona Ranking de la semana?" text="" tone="onPrimary" className="-my-1" />
      </div>

      {/* Rey de los Piratas */}
      <div className="relative mt-4 flex items-center gap-4">
        <div className="relative shrink-0">
          {king ? (
            <Avatar entry={king} size={76} className="ring-2 ring-oh-gold ring-offset-2 ring-offset-oh-bar" />
          ) : (
            <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 border-dashed border-white/25">
              <Anchor className="h-7 w-7 opacity-60" aria-hidden />
            </span>
          )}
          <span
            className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-oh-gold text-oh-navy"
            aria-hidden
          >
            <Crown className="h-4 w-4" />
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[12px] font-medium text-oh-bar-subtle">Kaizoku-Ō · 1.er lugar</span>
          <p className="block text-[22px] font-bold leading-tight">Rey de los Piratas</p>
          {king ? (
            <p className="block truncate text-[15px] font-semibold text-oh-gold">@{king.username}</p>
          ) : (
            <p className="block text-sm text-oh-bar-subtle">El trono quedó vacío… ¿serás tú?</p>
          )}
        </div>
      </div>

      <div aria-hidden className="relative my-5 h-px bg-white/10" />

      {/* Los Cuatro Emperadores */}
      <p className="relative block text-[12px] font-medium text-oh-bar-subtle">Los Cuatro Emperadores · Yonko</p>
      <ol className="relative mt-3 grid grid-cols-4 gap-2">
        {seats.map((entry, i) =>
          entry ? (
            <li key={entry.username} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <Avatar entry={entry} size={48} className="ring-1 ring-white/20" />
              <span className="block w-full truncate text-[12px] font-semibold">@{entry.username}</span>
              <span className="text-[11px] text-oh-bar-subtle">{i + 2}.º</span>
            </li>
          ) : (
            <li key={`free-${i}`} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-white/25">
                <Anchor className="h-5 w-5 opacity-55" aria-hidden />
              </span>
              <span className="block w-full truncate text-[12px] font-semibold text-oh-bar-subtle">Lugar libre</span>
              <span className="text-[11px] text-oh-bar-subtle">¿Serás tú?</span>
            </li>
          ),
        )}
      </ol>

      <p className="relative mt-5 block border-t border-white/10 pt-4 text-[12px] text-oh-bar-subtle">
        {weekLabel(ranking.weekStart)} · el lunes sale el nuevo
      </p>
    </div>
  );
}

const TD_CSS = `
.td-fan-card {
  transform: translateY(var(--y)) rotate(var(--r));
  transform-origin: bottom center;
  box-shadow: 0 0 0 2px rgb(255 255 255 / .9), 0 10px 22px -10px rgb(0 0 0 / .55);
  transition: transform .3s var(--oh-ease);
}
@media (hover: hover) {
  .group:hover .td-fan-card { transform: translateY(calc(var(--y) - 8px)) rotate(calc(var(--r) * 1.5)); }
}
@media (prefers-reduced-motion: reduce) { .td-fan-card { transition: none !important; } }
`;
