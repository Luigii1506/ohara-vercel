"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Anchor, ArrowLeftRight, ArrowRight, Crown, Flame, FolderOpen, MapPin, Package, Plus, type LucideIcon } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { cn } from "@/lib/utils";
import type { TiendaData, TiendaFolder } from "@/lib/tienda/hub";
import type { RankEntry, TiendaRanking } from "@/lib/tienda/ranking";
import { HELP, FAQ, type HelpKey } from "@/components/tienda/help";
import { HelpButton, HelpSheet, NeedsLogin, ShopShell, btnGhost, btnInk } from "@/components/shop/kit";
import { Badge, DisplayTitle, Price, Segmented, Skeleton } from "@/components/oh";

/**
 * /tienda — todos los links de Ohara en un solo lugar, cada sección con su
 * círculo «?» que explica cómo funciona (dueño 2026-12-19). Noir & Oro
 * (docs/DESIGN_NOIR_ORO.md): celular primero; en escritorio el ranking va a la
 * derecha del título, los accesos en fila y las carpetas en cuadrícula.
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

  const nav: { id: string; label: string }[] = [
    ...(data.ranking ? [{ id: "ranking", label: "Ranking" }] : []),
    { id: "compras", label: "Mis compras" },
    ...(showFolders ? [{ id: "carpetas", label: "Carpetas" }] : []),
    ...(showMystery ? [{ id: "mystery", label: "Mystery" }] : []),
    { id: "dudas", label: "Dudas" },
  ];

  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: TD_CSS }} />
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-40 h-80 w-80 rounded-full bg-oh-gold/15 blur-3xl md:h-[520px] md:w-[520px]"
        />

        <main className="relative mx-auto flex max-w-6xl flex-col gap-12 px-4 pb-24 pt-6 md:gap-16 md:px-8 md:pt-12">
          {/* ───────── Portada + ranking ───────── */}
          <section
            className={cn(
              "flex flex-col gap-7",
              data.ranking &&
                "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,380px)] md:items-center md:gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-14",
            )}
            aria-labelledby="tienda-title"
          >
            <div className="flex min-w-0 flex-col gap-4 md:gap-5">
              <div className="oh-rise flex flex-wrap items-center gap-2.5">
                <span className="font-oh-mono text-[12px] font-medium uppercase tracking-[0.16em] text-oh-gold-ink">
                  OHARA TCG · TIENDA
                </span>
                {live.online ? (
                  <Badge tone="live">
                    <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-oh-live" aria-hidden />
                    En vivo
                  </Badge>
                ) : null}
              </div>
              <DisplayTitle id="tienda-title" className="oh-rise text-[40px] md:text-5xl lg:text-[64px]" style={rise(1)}>
                Todo Ohara <span className="text-oh-gold-ink">en un lugar</span>
              </DisplayTitle>
              <p className="oh-rise max-w-xl text-[15px] leading-relaxed text-oh-subtle md:text-lg" style={rise(2)}>
                Tus compras, intercambios, tu dirección, nuestras carpetas y el Mystery Pack.
                <span className="hidden md:inline">
                  {" "}
                  ¿Dudas? Toca el{" "}
                  <span
                    className="mx-0.5 inline-flex h-6 w-6 -translate-y-px items-center justify-center rounded-full bg-oh-gold-soft align-middle font-oh-display text-sm text-oh-gold-ink"
                    aria-hidden
                  >
                    ?
                  </span>{" "}
                  de cada sección y te lo explicamos.
                </span>
              </p>
              <nav
                aria-label="Secciones"
                className="oh-rise oh-scroll-x -mx-4 flex gap-2 px-4 md:mx-0 md:flex-wrap md:px-0"
                style={rise(3)}
              >
                {nav.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="oh-press inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-oh-border bg-oh-surface px-4 text-sm font-semibold text-oh-ink outline-none hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>

            {data.ranking ? (
              <div id="ranking" className="oh-rise scroll-mt-24" style={rise(4)}>
                <Ranking ranking={data.ranking} onHelp={() => setHelp("ranking")} />
              </div>
            ) : null}
          </section>

          {/* ───────── Mis compras · Intercambios · Mi dirección ───────── */}
          <section aria-label="Accesos" className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-5">
            <Shortcut
              id="compras"
              href="/compras"
              icon={Package}
              title="Mis compras"
              text="Las cartas que compraste en nuestras carpetas, con o sin cuenta."
              cta="Abrir mis compras"
              linkLabel="Ver lo que compré"
              onHelp={() => setHelp("compras")}
              index={0}
            />
            <Shortcut
              id="intercambios"
              href="/intercambios"
              icon={ArrowLeftRight}
              title="Intercambios"
              text="¿Le regalaste o vendiste cartas a alguien del live? Dínoslo aquí y le llegan."
              cta={loggedIn ? "Abrir intercambios" : "Entrar y dar cartas"}
              linkLabel="Dar cartas a alguien"
              locked={!loggedIn}
              onHelp={() => setHelp("intercambios")}
              index={1}
            />
            <Shortcut
              id="envio"
              href="/envio"
              icon={MapPin}
              title="Mi dirección"
              text="Para mandarte lo que compraste por J&T. Toma un minuto."
              cta="Llenar mi dirección"
              linkLabel="Dejar mi dirección"
              onHelp={() => setHelp("envio")}
              index={2}
            />
          </section>

          {/* ───────── Carpetas ───────── */}
          {showFolders ? (
            <section id="carpetas" className="flex scroll-mt-24 flex-col" aria-labelledby="carpetas-title">
              <Folders folders={folders} isAdmin={isAdmin} onHelp={() => setHelp("carpetas")} />
            </section>
          ) : null}

          {/* ───────── Mystery · Dudas ───────── */}
          <div className={cn("grid gap-12", showMystery && "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start lg:gap-10")}>
            {showMystery ? (
              <section id="mystery" className="flex scroll-mt-24 flex-col" aria-labelledby="mystery-title">
                <SectionHead
                  id="mystery-title"
                  title="Mystery Pack"
                  subtitle="1 carta real al azar en cada sobre."
                  help={<HelpButton onClick={() => setHelp("mystery")} label="¿Cómo funciona Mystery Pack?" />}
                />
                <MysteryCard mystery={mystery} onHelp={() => setHelp("mystery")} />
              </section>
            ) : null}

            <section id="dudas" className="flex scroll-mt-24 flex-col" aria-labelledby="dudas-title">
              <SectionHead id="dudas-title" title="Preguntas rápidas" />
              <div className="oh-rise overflow-hidden rounded-2xl border border-oh-border bg-oh-surface shadow-oh-xs">
                {FAQ.map((item, i) => (
                  <details key={item.q} className={cn("group", i > 0 && "border-t border-oh-border")}>
                    <summary className="oh-press flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-oh-ink outline-none hover:bg-oh-muted/50 focus-visible:bg-oh-muted [&::-webkit-details-marker]:hidden">
                      {item.q}
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oh-muted text-oh-ink transition-transform duration-300 group-open:rotate-45 group-open:bg-oh-gold-soft group-open:text-oh-gold-ink"
                        aria-hidden
                      >
                        <Plus className="h-4 w-4" />
                      </span>
                    </summary>
                    <p className="block px-5 pb-5 text-[15px] leading-relaxed text-oh-subtle">{item.a}</p>
                  </details>
                ))}
              </div>
              <p className="mt-5 block text-center text-sm text-oh-subtle lg:text-left">
                ¿Otra duda? Escríbenos por{" "}
                <a
                  href="https://www.instagram.com/ohara.tcg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-oh-gold-ink underline decoration-oh-gold/50 underline-offset-4 hover:decoration-oh-gold"
                >
                  Instagram
                </a>{" "}
                o{" "}
                <a
                  href="https://discord.com/invite/BJYGaAuadB"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-oh-gold-ink underline decoration-oh-gold/50 underline-offset-4 hover:decoration-oh-gold"
                >
                  Discord
                </a>
                .
              </p>
            </section>
          </div>
        </main>
      </div>

      {help ? <HelpSheet content={HELP[help]({ priceMxn: mystery?.priceMxn ?? null })} onClose={() => setHelp(null)} /> : null}
    </ShopShell>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────────

function SectionHead({
  id,
  title,
  subtitle,
  help,
  right,
}: {
  id: string;
  title: string;
  subtitle?: string;
  help?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3 md:mb-6">
      <div className="flex min-w-0 flex-col gap-1">
        <DisplayTitle as="h2" id={id} className="text-[28px] md:text-4xl">
          {title}
        </DisplayTitle>
        {subtitle ? <p className="block text-[15px] leading-relaxed text-oh-subtle">{subtitle}</p> : null}
      </div>
      {help || right ? (
        <div className="flex shrink-0 items-center gap-2">
          {right}
          {help}
        </div>
      ) : null}
    </div>
  );
}

/** Ícono de lucide en un mosaico oro suave (en lugar de emojis). */
function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink", className)} aria-hidden>
      <Icon className="h-5 w-5" />
    </span>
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
      className="absolute inset-0 z-10 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg"
    />
  );
}

/** Acceso: celular = mosaico chico (ícono + título); escritorio = tarjeta con texto y botón. */
function Shortcut({
  id,
  href,
  icon,
  title,
  text,
  cta,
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
  cta: string;
  linkLabel: string;
  locked?: boolean;
  onHelp: () => void;
  index: number;
}) {
  return (
    // oh-rise va afuera: su animación deja fijo «transform» y le ganaría al levantar/presionar de la tarjeta.
    <div id={id} className="oh-rise flex scroll-mt-24" style={rise(index)}>
      {/* Celular: renglón (ícono · título + texto · ? · flecha), uno debajo de otro. md+: tarjeta en 3 columnas. */}
      <div className="oh-press oh-lift group relative flex w-full items-center gap-3.5 rounded-2xl border border-oh-border bg-oh-surface p-3.5 shadow-oh-xs md:min-h-[236px] md:flex-col md:items-stretch md:gap-4 md:p-6">
        <div className="flex shrink-0 items-start justify-between gap-1 md:w-full">
          <IconTile icon={icon} className="h-11 w-11 md:h-12 md:w-12" />
          <HelpButton onClick={onHelp} label={`¿Cómo funciona ${title}?`} text="" className="relative z-20 hidden md:inline-flex" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-none md:gap-1.5">
          {locked ? (
            <span className="hidden md:block">
              <NeedsLogin loggedIn={false} />
            </span>
          ) : null}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold leading-tight text-oh-ink md:font-oh-display md:text-2xl md:font-normal">
            {title}
            {locked ? (
              <span className="md:hidden">
                <NeedsLogin loggedIn={false} />
              </span>
            ) : null}
          </p>
          <p className="text-[13px] leading-snug text-oh-subtle md:text-[15px] md:leading-relaxed">{text}</p>
        </div>
        <HelpButton onClick={onHelp} label={`¿Cómo funciona ${title}?`} text="" className="relative z-20 md:hidden" />
        <ArrowRight
          className="h-4 w-4 shrink-0 text-oh-gold-ink transition-transform duration-300 group-hover:translate-x-1 md:hidden"
          aria-hidden
        />
        <span className="mt-auto hidden items-center gap-1.5 text-sm font-semibold text-oh-gold-ink md:inline-flex">
          {cta}
          <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
        </span>
        <StretchedLink href={href} label={linkLabel} />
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

/** Abanico de cartas (portada de carpeta / premios del Mystery). */
function Fan({
  cards,
  big = false,
  width,
  max = 4,
}: {
  cards: { name: string; code: string; src: string | null }[];
  big?: boolean;
  /** Ancho de cada carta en px (si no, 74 o 92 con `big`). */
  width?: number;
  max?: number;
}) {
  const shown = cards.slice(0, max);
  const mid = (shown.length - 1) / 2;
  const w = width ?? (big ? 92 : 74);
  return (
    <div className="td-fan relative flex items-end justify-center" style={{ height: w * 1.45, width: w + (shown.length - 1) * (w * 0.42) }}>
      {shown.map((card, i) => {
        const offset = i - mid;
        return (
          <div
            key={`${card.code}-${i}`}
            className="td-fan-card absolute bottom-0 overflow-hidden rounded-[8px] bg-oh-muted"
            style={
              {
                width: w,
                aspectRatio: "63 / 88",
                left: i * (w * 0.42),
                zIndex: i,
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
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-oh-subtle">Solo tú lo ves</span>
          </div>
        ) : null}
        {shown === null ? (
          failed ? (
            <p className="block text-[15px] text-oh-subtle">No se pudieron cargar los master sets. Recarga la página.</p>
          ) : (
            <>
              <div className="flex flex-col gap-3 md:hidden">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[120px] rounded-2xl" />
                ))}
              </div>
              <div className="hidden gap-5 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[360px] rounded-2xl" />
                ))}
              </div>
            </>
          )
        ) : shown.length ? (
          <>
            {/* Celular: lista de una columna */}
            <div className="flex flex-col gap-3 md:hidden">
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
            <div className="hidden gap-5 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {shown.map((folder, i) => (
                <FolderTile key={folder.id} folder={folder} index={i} />
              ))}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-oh-border px-6 py-10 text-center">
            <IconTile icon={FolderOpen} className="h-12 w-12" />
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

const coverStyle = (color: string): CSSProperties => ({
  backgroundColor: color,
  backgroundImage: `radial-gradient(120% 90% at 85% 0%, color-mix(in srgb, ${color} 55%, white) 0%, transparent 62%), linear-gradient(165deg, ${color} 0%, color-mix(in srgb, ${color} 58%, black) 100%)`,
});

const money = (n: number, currency: string) =>
  currency === "MXN" ? `$${Math.round(n).toLocaleString("es-MX")} MXN` : `US$${n.toFixed(2)}`;

/** «60 cartas» o la línea propia de las Master Set. */
const countOf = (folder: TiendaFolder) =>
  folder.meta ?? `${folder.available} ${folder.available === 1 ? "carta" : "cartas"}`;

/** Portada: lomo con argollas + rejilla de micas + las cartas más caras en abanico. */
function FolderCover({ folder, size }: { folder: TiendaFolder; size: "row" | "tile" }) {
  const tile = size === "tile";
  return (
    <div
      className={cn("td-cover relative isolate flex items-end justify-center overflow-hidden", tile ? "h-52 pb-5 pl-4" : "h-[104px] w-[96px] shrink-0 rounded-xl pb-2.5 pl-2")}
      style={coverStyle(folderColor(folder))}
    >
      <span aria-hidden className="td-pockets absolute inset-0 -z-10" />
      <span aria-hidden className={cn("td-spine absolute inset-y-0 left-0 flex flex-col items-center justify-evenly", tile ? "w-4" : "w-2.5")}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("td-ring rounded-full", tile ? "h-2.5 w-2.5" : "h-1.5 w-1.5")} />
        ))}
      </span>
      {folder.preview.length ? (
        <Fan cards={folder.preview} width={tile ? 92 : 38} max={tile ? 4 : 3} />
      ) : (
        <FolderOpen className={cn("text-white/80", tile ? "mb-12 h-12 w-12" : "mb-6 h-8 w-8")} aria-hidden />
      )}
    </div>
  );
}

/** Celular: renglón (mini portada · nombre, cuántas y desde cuánto · flecha). Toda la tarjeta se toca. */
function FolderRow({ folder, index }: { folder: TiendaFolder; index: number }) {
  return (
    <div className="oh-rise flex" style={rise(index)}>
      <div className="oh-press group relative flex w-full items-center gap-3.5 rounded-2xl border border-oh-border bg-oh-surface p-2.5 pr-4 shadow-oh-xs">
        <FolderCover folder={folder} size="row" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="line-clamp-2 font-oh-display text-[17px] font-bold leading-tight text-oh-ink">{folder.name}</p>
          <p className="block font-oh-mono text-[12px] tabular-nums text-oh-subtle">{countOf(folder)}</p>
          {folder.from !== null ? (
            <p className="block text-[13px] text-oh-subtle">
              desde <span className="font-oh-mono font-bold tabular-nums text-oh-ink">{money(folder.from, folder.currency)}</span>
            </p>
          ) : null}
        </div>
        <ArrowRight className="h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden />
        <StretchedLink href={`/lists/${folder.id}`} label={`Ver carpeta ${folder.name}`} />
      </div>
    </div>
  );
}

/** Escritorio: portada grande + nombre, descripción y pie con «desde» y «Ver carpeta». */
function FolderTile({ folder, index }: { folder: TiendaFolder; index: number }) {
  return (
    <div className="oh-rise flex" style={rise(index)}>
      <div className="oh-press oh-lift group relative flex w-full flex-col overflow-hidden rounded-2xl border border-oh-border bg-oh-surface shadow-oh-xs">
        <FolderCover folder={folder} size="tile" />
        <span className="absolute right-3 top-3 z-[1] rounded-full bg-oh-surface/90 px-2.5 py-1 font-oh-mono text-[12px] font-bold tabular-nums text-oh-ink shadow-oh-xs backdrop-blur">
          {countOf(folder)}
        </span>
        <div className="flex flex-1 flex-col gap-1.5 p-5">
          <p className="line-clamp-2 font-oh-display text-[22px] font-bold leading-[1.15] text-oh-ink">{folder.name}</p>
          {folder.description ? <p className="line-clamp-2 text-sm leading-relaxed text-oh-subtle">{folder.description}</p> : null}
          <div className="mt-auto flex items-end justify-between gap-3 pt-4">
            {folder.from !== null ? (
              <div className="flex min-w-0 flex-col">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">Desde</span>
                <span className="font-oh-mono text-lg font-bold tabular-nums leading-tight text-oh-ink">{money(folder.from, folder.currency)}</span>
              </div>
            ) : (
              <span />
            )}
            <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-oh-border px-4 text-sm font-semibold text-oh-ink transition-colors duration-200 group-hover:border-transparent group-hover:bg-oh-primary group-hover:text-oh-on-primary">
              Ver carpeta
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </div>
        <StretchedLink href={`/lists/${folder.id}`} label={`Ver carpeta ${folder.name}`} />
      </div>
    </div>
  );
}

function MysteryCard({ mystery, onHelp }: { mystery: TiendaData["mystery"]; onHelp: () => void }) {
  const available = Boolean(mystery?.selling && !mystery.soldOut);
  return (
    <div className="oh-rise flex flex-col overflow-hidden rounded-2xl border border-oh-border bg-oh-surface shadow-oh-card">
      {mystery?.preview.length ? (
        <div
          className="flex flex-col items-center gap-3 bg-oh-muted px-5 pb-4 pt-6"
          style={{ backgroundImage: "radial-gradient(120% 90% at 50% 115%, rgb(var(--oh-gold) / .35), transparent 70%)" }}
        >
          <Fan cards={mystery.preview.map((c) => ({ name: c.name, code: c.code, src: c.src }))} big />
          <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">Algunos premios que siguen adentro</span>
        </div>
      ) : null}
      <div className="flex flex-col gap-4 p-5 md:p-6">
        {mystery ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Price className="text-2xl md:text-[28px]">${mystery.priceMxn} MXN</Price>
              <span className="text-sm text-oh-subtle">el sobre</span>
              {available ? (
                <Badge tone="ok">Disponible</Badge>
              ) : (
                <Badge tone={mystery.soldOut ? "live" : "warn"}>{mystery.soldOut ? "Agotado por ahora" : "En pausa"}</Badge>
              )}
            </div>
            <p className="block font-oh-display text-2xl leading-tight text-oh-ink md:text-3xl">{mystery.name}</p>
            {mystery.remaining > 0 ? (
              <div className="grid grid-cols-2 gap-2.5">
                <MiniStat value={String(mystery.remaining)} label={mystery.remaining === 1 ? "carta queda" : "cartas quedan"} />
                <MiniStat
                  value={String(mystery.hitsLeft)}
                  label={mystery.hitsLeft === 1 ? "hit adentro" : "hits adentro"}
                  icon={<Flame className="h-4 w-4 text-oh-gold-ink" aria-hidden />}
                />
              </div>
            ) : (
              <p className="block text-[15px] leading-relaxed text-oh-subtle">
                Ya salieron las {mystery.total} cartas de este pool. Avisamos en el live cuando haya uno nuevo.
              </p>
            )}
          </>
        ) : (
          <p className="block font-oh-display text-2xl leading-tight text-oh-ink md:text-3xl">Mira lo que ya salió</p>
        )}
        <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap">
          <Link href="/mystery" className={cn(btnInk, "h-12")}>
            ¿Qué le tocó a cada quien?
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <button type="button" onClick={onHelp} className={cn(btnGhost, "h-12")}>
            ¿Cómo lo compro?
          </button>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ value, label, icon }: { value: string; label: string; icon?: ReactNode }) {
  return (
    <span className="flex flex-col gap-0.5 rounded-xl bg-oh-muted px-3.5 py-2.5">
      <span className="flex items-center gap-1.5 font-oh-mono text-xl font-semibold tabular-nums text-oh-ink">
        {icon}
        {value}
      </span>
      <span className="text-[12px] font-semibold text-oh-subtle">{label}</span>
    </span>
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
          "flex shrink-0 items-center justify-center rounded-full bg-oh-on-primary/15 font-oh-display text-oh-on-primary",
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
      className={cn("shrink-0 rounded-full bg-oh-on-primary/15 object-cover", className)}
      style={{ width: size, height: size }}
    />
  );
}

/** Tarjeta premium: tinta en Marfil, oro en Noche. Solo orden, @ y foto: NUNCA montos. */
function Ranking({ ranking, onHelp }: { ranking: TiendaRanking; onHelp: () => void }) {
  const king = ranking.entries.find((e) => e.title === "king") ?? null;
  const yonko = ranking.entries.filter((e) => e.title === "yonko");
  const seats = Array.from({ length: 4 }, (_, i) => yonko[i] ?? null);
  return (
    <div className="td-rank relative overflow-hidden rounded-[28px] bg-oh-primary p-5 text-oh-on-primary shadow-oh-card md:p-7">
      <Crown aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-44 w-44 rotate-12 opacity-[0.07]" strokeWidth={1.25} />

      <div className="relative flex items-center justify-between gap-3">
        <span className="font-oh-mono text-[12px] font-medium uppercase tracking-[0.16em] opacity-75">Ranking de la semana</span>
        <HelpButton onClick={onHelp} label="¿Cómo funciona Ranking de la semana?" text="" tone="onPrimary" className="-my-2 -mr-2" />
      </div>

      {/* Rey de los Piratas */}
      <div className="relative mt-4 flex items-center gap-4">
        <div className="relative shrink-0">
          {king ? (
            <Avatar entry={king} size={76} className="ring-2 ring-oh-on-primary/30 ring-offset-2 ring-offset-oh-primary" />
          ) : (
            <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 border-dashed border-oh-on-primary/35">
              <Anchor className="h-7 w-7 opacity-60" aria-hidden />
            </span>
          )}
          <span
            className="absolute -right-1 -top-1 flex h-8 w-8 items-center justify-center rounded-full bg-oh-on-primary text-oh-primary shadow-oh-xs"
            aria-hidden
          >
            <Crown className="h-4 w-4" />
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-oh-mono text-[12px] font-medium uppercase tracking-[0.2em] opacity-70">Kaizoku-Ō</span>
          <p className="block font-oh-display text-[26px] leading-none md:text-3xl">Rey de los Piratas</p>
          {king ? (
            <p className="block truncate text-[15px] font-semibold opacity-85">@{king.username}</p>
          ) : (
            <p className="block text-sm opacity-75">El trono quedó vacío… ¿serás tú?</p>
          )}
        </div>
      </div>

      <div aria-hidden className="relative my-5 h-px bg-oh-on-primary/15" />

      {/* Los Cuatro Emperadores */}
      <p className="relative block text-[12px] font-semibold uppercase tracking-[0.14em] opacity-70">Los Cuatro Emperadores · Yonko</p>
      <ol className="relative mt-3 grid grid-cols-4 gap-2">
        {seats.map((entry, i) =>
          entry ? (
            <li key={entry.username} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <Avatar entry={entry} size={52} className="ring-1 ring-oh-on-primary/25" />
              <span className="block w-full truncate text-[12px] font-semibold">@{entry.username}</span>
              <span className="text-[12px] opacity-65">Yonko</span>
            </li>
          ) : (
            <li key={`free-${i}`} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full border border-dashed border-oh-on-primary/35">
                <Anchor className="h-5 w-5 opacity-55" aria-hidden />
              </span>
              <span className="block w-full truncate text-[12px] font-semibold opacity-80">Lugar libre</span>
              <span className="text-[12px] opacity-60">¿Serás tú?</span>
            </li>
          ),
        )}
      </ol>

      <p className="relative mt-5 block border-t border-oh-on-primary/15 pt-4 font-oh-mono text-[12px] opacity-70">
        {weekLabel(ranking.weekStart)} · el lunes sale el nuevo
      </p>
    </div>
  );
}

const TD_CSS = `
.td-fan-card {
  transform: translateY(var(--y)) rotate(var(--r));
  transform-origin: bottom center;
  box-shadow: 0 0 0 2px rgb(var(--oh-surface)), 0 10px 22px -10px rgb(var(--oh-shadow) / .45);
  transition: transform .3s var(--oh-ease);
}
@media (hover: hover) {
  .group:hover .td-fan-card, .td-fan:hover .td-fan-card { transform: translateY(calc(var(--y) - 8px)) rotate(calc(var(--r) * 1.6)); }
}
:root[data-theme="noche"] .td-rank {
  box-shadow: 0 0 0 1px rgb(var(--oh-gold) / .35), 0 24px 60px -24px rgb(var(--oh-gold) / .55);
}
@media (prefers-reduced-motion: reduce) { .td-fan-card { transition: none !important; } }
.td-pockets {
  opacity: .16;
  background-image: linear-gradient(to right, rgb(255 255 255 / .9) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / .9) 1px, transparent 1px);
  background-size: 33.34% 50%;
}
.td-spine { background: rgb(0 0 0 / .22); box-shadow: inset -1px 0 0 rgb(255 255 255 / .18); }
.td-ring { background: rgb(var(--oh-surface)); box-shadow: inset 0 1px 2px rgb(0 0 0 / .45); }
`;
