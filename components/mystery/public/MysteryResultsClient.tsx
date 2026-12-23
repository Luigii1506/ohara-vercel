"use client";

import { browserTimeZone } from "@/lib/time/localZone";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check, ChevronDown, Crown, Flame, Gift, Layers, Loader2 } from "lucide-react";
import type { MysteryResultBuyer, MysteryResultCard, MysteryResults } from "@/lib/live-stream/mysteryResults";
import { isMysteryProduct } from "@/lib/live-overlay/mystery";
import { HelpButton, HelpSheet, ShopHero, ShopSheet, ShopShell, ShopStat, SheetClose } from "@/components/shop/kit";
import { ActionMenu, Badge, DisplayTitle, SearchField, useIsDesktopAfterMount } from "@/components/oh";
import { cn } from "@/lib/utils";
import { HELP } from "@/components/tienda/help";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * /mystery — resultados públicos de los Mystery Packs del live.
 * Noir & Oro (docs/DESIGN_NOIR_ORO.md): sigue el tema Marfil / Noche como el resto de la tienda.
 * Celular: cada comprador en una tarjeta con sus cartas en una fila deslizable; los pools se eligen en una hoja.
 * Escritorio: compradores en cuadrícula con sus cartas en cuadrícula; los pools en una fila de píldoras.
 * Los hits llevan aro dorado + insignia; los valores van en mono oro.
 */

// Hora local de cada quien: la fecha solo sale en la carta abierta (en el navegador).
const TZ = browserTimeZone();
/** Cartas por comprador antes de «Ver todas» (las de más valor primero). */
const PREVIEW = 8;

const money = (n: number, locale = "es-MX") => `$${Math.round(n).toLocaleString(locale)}`;
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^@/, "")
    .trim();
const dateLabel = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
const timeLabel = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

type Pick = { card: MysteryResultCard; buyer: MysteryResultBuyer };

export default function MysteryResultsClient({ initial }: { initial: MysteryResults }) {
  const { tx, lang, locale } = useI18n();
  const [data, setData] = useState(initial);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Pick | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [loadingPool, setLoadingPool] = useState<number | null>(null);
  const [help, setHelp] = useState(false);
  const known = useRef<Set<number>>(new Set(initial.buyers.flatMap((b) => b.cards.map((c) => c.id))));
  const poolId = data.pool?.id ?? null;
  const pinned = useRef<number | null>(null);

  // ?q= y ?pool= en la URL: un link para compartir «mira lo que me tocó».
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) setQuery(q);
    const p = Number(params.get("pool"));
    if (p > 0) pinned.current = p;
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (query.trim()) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    if (pinned.current) url.searchParams.set("pool", String(pinned.current));
    else url.searchParams.delete("pool");
    window.history.replaceState(null, "", url.toString());
  }, [query, poolId]);

  const load = useCallback(async (pool: number | null) => {
    const res = await fetch(`/api/mystery/results${pool ? `?pool=${pool}` : ""}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as MysteryResults;
  }, []);

  // Se actualiza solo mientras el pool sigue vendiendo o hay sobres por salir.
  const liveish = data.pool?.status === "ACTIVE" || data.totals.upcoming > 0;
  useEffect(() => {
    if (!liveish) return;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await load(pinned.current).catch(() => null);
      if (!next || next.pool?.id !== (pinned.current ?? next.pool?.id)) return;
      const ids = next.buyers.flatMap((b) => b.cards.map((c) => c.id));
      const added = ids.filter((id) => !known.current.has(id));
      ids.forEach((id) => known.current.add(id));
      if (added.length) setFresh((prev) => new Set([...Array.from(prev), ...added]));
      setData(next);
    };
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, [liveish, load]);

  const choosePool = async (id: number) => {
    if (id === poolId) return;
    setLoadingPool(id);
    const next = await load(id).catch(() => null);
    setLoadingPool(null);
    if (!next) return;
    pinned.current = id === data.pools[0]?.id ? null : id;
    next.buyers.forEach((b) => b.cards.forEach((c) => known.current.add(c.id)));
    setFresh(new Set());
    setData(next);
  };

  const q = norm(query);
  const ranked = useMemo(() => data.buyers.map((b, i) => ({ buyer: b, rank: i + 1 })), [data.buyers]);
  const shown = useMemo(() => {
    if (!q) return ranked;
    return ranked.filter(
      ({ buyer }) => norm(buyer.username).includes(q) || buyer.cards.some((c) => norm(c.name).includes(q) || norm(c.code).includes(q))
    );
  }, [ranked, q]);
  const topHits = useMemo(
    () =>
      data.buyers
        .flatMap((buyer) => buyer.cards.map((card) => ({ card, buyer })))
        .filter((p) => p.card.tier !== "normal")
        .sort((a, b) => (b.card.valueMxn ?? 0) - (a.card.valueMxn ?? 0))
        .slice(0, 10),
    [data.buyers]
  );

  const pool = data.pool;
  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {help ? <HelpSheet content={HELP.mystery({ priceMxn: data.pool?.priceMxn ?? null, lang })} onClose={() => setHelp(false)} /> : null}

      {/* ───────── Portada ───────── */}
      <ShopHero
        band
        title="Mystery Pack"
        aside={
          pool?.status === "ACTIVE" ? (
            <>
              <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-oh-live" aria-hidden />
              {tx("Abriendo en vivo", "Opening live")}
            </>
          ) : null
        }
        help={<HelpButton onClick={() => setHelp(true)} label={tx("¿Qué es un Mystery Pack?", "What's a Mystery Pack?")} text={tx("¿Qué es?", "What is it?")} />}
        subtitle={
          pool ? (
            lang === "en" ? (
              <p>
                Every card pulled from <span className="font-semibold text-oh-on-bar">{pool.name}</span>, with its value. Search your
                username and see your hits.
              </p>
            ) : (
              <p>
                Todas las cartas que salieron en <span className="font-semibold text-oh-on-bar">{pool.name}</span>, con su valor. Busca tu
                usuario y mira tus hits.
              </p>
            )
          ) : (
            <p>{tx("Todavía no hay Mystery Packs. ¡Pronto en el live!", "No Mystery Packs yet. Coming soon to the live!")}</p>
          )
        }
      >
        {pool ? (
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
            <ShopStat label={tx("Sobres abiertos", "Packs opened")} value={String(data.totals.packs)} />
            <ShopStat dark label={tx("Valor repartido", "Value given out")} value={money(data.totals.valueMxn, locale)} sub="MXN" />
            <ShopStat label="Hits" value={String(data.totals.hits)} />
            {data.totals.left !== null ? (
              <ShopStat
                label={tx("Quedan en el pool", "Left in the pool")}
                value={String(data.totals.left)}
                sub={tx(`${money(pool.priceMxn, locale)} el sobre`, `${money(pool.priceMxn, locale)} per pack`)}
              />
            ) : (
              <ShopStat label={tx("Compradores", "Buyers")} value={String(data.totals.buyers)} />
            )}
          </div>
        ) : null}
      </ShopHero>

      {pool ? (
        <main className="relative mx-auto max-w-7xl px-4 pb-24 pt-8 md:px-8 md:pt-10">
          {/* ───────── Pools: hoja en celular, fila de píldoras en escritorio ───────── */}
          {data.pools.length > 1 ? (
            <section className="mb-8" aria-label="Pools">
              <div className="md:hidden">
                <ActionMenu
                  title={tx("Elige el pool", "Pick a pool")}
                  align="start"
                  trigger={
                    <button
                      type="button"
                      className="oh-press flex min-h-14 w-full items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface px-4 py-2.5 text-left shadow-oh-xs outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
                        {loadingPool ? <Loader2 className="h-5 w-5 animate-spin" /> : <Layers className="h-5 w-5" />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-oh-subtle">Pool</span>
                        <span className="truncate text-[15px] font-semibold text-oh-ink">{pool.name}</span>
                      </span>
                      <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">{data.pools.length}</span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-oh-subtle" aria-hidden />
                    </button>
                  }
                  items={data.pools.map((p, i) => {
                    const active = p.id === pool.id;
                    return {
                      label: <span className={active ? "text-oh-gold-ink" : undefined}>{p.name}</span>,
                      hint:
                        lang === "en"
                          ? `${i === 0 ? "Most recent · " : ""}${dateLabel(p.startedAt, locale)} · ${p.packs} pack${p.packs === 1 ? "" : "s"}${
                              loadingPool === p.id ? " · loading…" : ""
                            }`
                          : `${i === 0 ? "Más reciente · " : ""}${dateLabel(p.startedAt, locale)} · ${p.packs} sobre${p.packs === 1 ? "" : "s"}${
                              loadingPool === p.id ? " · cargando…" : ""
                            }`,
                      icon: active ? <Check className="h-5 w-5 text-oh-gold-ink" /> : <Layers className="h-5 w-5" />,
                      onSelect: () => void choosePool(p.id),
                    };
                  })}
                />
              </div>

              <div className="oh-scroll-x hidden gap-2 pb-1 md:flex" role="tablist" aria-label="Pools">
                {data.pools.map((p, i) => {
                  const active = p.id === pool.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => choosePool(p.id)}
                      className={cn(
                        "oh-press flex shrink-0 flex-col items-start rounded-oh-card border px-4 py-2.5 text-left outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-oh-gold",
                        active
                          ? "border-transparent bg-oh-primary text-oh-on-primary"
                          : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30",
                        loadingPool && loadingPool !== p.id && "opacity-60",
                      )}
                    >
                      <span className={cn("text-[11px] font-semibold uppercase tracking-[0.14em]", active ? "text-oh-on-primary/75" : "text-oh-subtle")}>
                        {i === 0 ? tx("Más reciente", "Most recent") : dateLabel(p.startedAt, locale)}
                      </span>
                      <span className="text-[15px] font-semibold leading-tight">{p.name}</span>
                      <span className={cn("text-xs", active ? "text-oh-on-primary/75" : "text-oh-subtle")}>
                        {i === 0 ? `${dateLabel(p.startedAt, locale)} · ` : ""}
                        <span className="font-oh-mono tabular-nums">{p.packs}</span>{" "}
                        {lang === "en" ? `pack${p.packs === 1 ? "" : "s"}` : `sobre${p.packs === 1 ? "" : "s"}`}
                        {loadingPool === p.id ? tx(" · cargando…", " · loading…") : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* ───────── Mejores hits: fila deslizable en celular, cuadrícula en escritorio ───────── */}
          {topHits.length ? (
            <section className="oh-reveal mb-10" aria-label={tx("Mejores hits", "Top hits")}>
              <SectionTitle icon={<Flame className="h-5 w-5" />}>{tx("Los mejores hits", "Top hits")}</SectionTitle>
              <div className="oh-scroll-x -mx-4 mt-4 flex gap-3 px-4 pb-2 pt-1 md:mx-0 md:grid md:grid-cols-5 md:gap-5 md:overflow-visible md:px-0">
                {topHits.map((p, i) => (
                  <div key={p.card.id} className="oh-rise w-[132px] shrink-0 md:w-auto" style={rise(i)}>
                    <button
                      type="button"
                      onClick={() => setOpen(p)}
                      className="oh-press oh-lift group flex w-full flex-col gap-2 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
                    >
                      <div
                        className={cn(
                          "oh-sheen relative overflow-hidden rounded-[10px] shadow-oh-xs",
                          p.card.tier === "hit" ? "ring-2 ring-oh-gold" : "ring-1 ring-oh-gold/50",
                        )}
                      >
                        <CardImage card={p.card} />
                        <TierBadge tier={p.card.tier} className="absolute left-1.5 top-1.5" />
                      </div>
                      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
                        {p.card.valueMxn != null ? (
                          <span className="font-oh-mono text-[15px] font-semibold tabular-nums text-oh-gold-ink">
                            {money(p.card.valueMxn, locale)}
                          </span>
                        ) : null}
                        <span className="truncate text-[13px] font-semibold text-oh-ink">@{p.buyer.username}</span>
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* ───────── Buscador ───────── */}
          <div className="sticky top-2 z-20 mb-6">
            <SearchField
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery("")}
              placeholder={tx("Busca tu @usuario o una carta (OP01-084, Kaido…)", "Search your @username or a card (OP01-084, Kaido…)")}
              inputMode="search"
              autoComplete="off"
              aria-label={tx("Buscar usuario o carta", "Search username or card")}
              wrapperClassName="shadow-oh-card"
            />
            {q ? (
              <p className="mt-2 px-2 text-sm text-oh-subtle">
                {shown.length ? (
                  <>
                    <span className="font-oh-mono tabular-nums text-oh-ink">{shown.length}</span>{" "}
                    {lang === "en" ? `result${shown.length === 1 ? "" : "s"}` : `resultado${shown.length === 1 ? "" : "s"}`}
                  </>
                ) : (
                  tx("Nadie con ese nombre o carta en este pool.", "No one with that name or card in this pool.")
                )}
              </p>
            ) : null}
          </div>

          {/* ───────── Compradores ───────── */}
          <SectionTitle meta={!q ? data.totals.buyers : undefined}>{q ? tx("Resultados", "Results") : tx("Lo que se llevó cada quien", "What everyone got")}</SectionTitle>
          {data.buyers.length ? (
            <div className="mt-4 grid items-start gap-3 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
              {shown.map(({ buyer, rank }, i) => (
                <BuyerCard
                  key={buyer.key}
                  buyer={buyer}
                  rank={rank}
                  index={i}
                  query={q}
                  fresh={fresh}
                  onOpen={(card) => setOpen({ card, buyer })}
                />
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-oh-card border border-oh-border bg-oh-surface p-6 text-center text-[15px] text-oh-subtle">
              {tx("Todavía no se abre ningún sobre de este pool.", "No packs from this pool have been opened yet.")}
            </p>
          )}

          {data.totals.upcoming > 0 ? (
            <p className="mt-8 flex items-center justify-center gap-2 text-center text-sm text-oh-subtle">
              <Gift className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
              {lang === "en" ? (
                <span>
                  <span className="font-oh-mono tabular-nums text-oh-ink">{data.totals.upcoming}</span> pack
                  {data.totals.upcoming === 1 ? "" : "s"} still to open on stream: they show up here once the card is revealed.
                </span>
              ) : (
                <span>
                  <span className="font-oh-mono tabular-nums text-oh-ink">{data.totals.upcoming}</span> sobre
                  {data.totals.upcoming === 1 ? "" : "s"} por abrir en el stream: aparecen aquí cuando sale la carta.
                </span>
              )}
            </p>
          ) : null}

          <footer className="mt-14 border-t border-oh-border pt-6 text-xs leading-relaxed text-oh-subtle">
            {tx(
              "Valores aproximados en pesos al momento de abrir el sobre (Market Price de TCGplayer × tipo de cambio del día, o el valor que puso la tienda). Cada sobre trae 1 carta real de la colección de Ohara TCG, sin repetir.",
              "Approximate values in pesos at the moment the pack was opened (TCGplayer Market Price × that day's exchange rate, or the value set by the shop). Each pack has 1 real card from the Ohara TCG collection, never repeated."
            )}
          </footer>
        </main>
      ) : null}

      {open ? <CardModal pick={open} onClose={() => setOpen(null)} /> : null}
    </ShopShell>
  );
}

/* ───────── Piezas ───────── */

function SectionTitle({ children, icon, meta }: { children: React.ReactNode; icon?: React.ReactNode; meta?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      {icon ? (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
          {icon}
        </span>
      ) : null}
      <DisplayTitle as="h2" className="text-2xl md:text-3xl">
        {children}
      </DisplayTitle>
      {meta !== undefined ? <span className="font-oh-mono text-sm tabular-nums text-oh-subtle">{meta}</span> : null}
    </div>
  );
}

function TierBadge({ tier, className }: { tier: MysteryResultCard["tier"]; className?: string }) {
  const { tx } = useI18n();
  if (tier === "normal") return null;
  return (
    <Badge tone={tier === "hit" ? "solid" : "gold"} className={cn("h-5 px-2 text-[11px] shadow-oh-xs", className)}>
      {tier === "hit" ? <Flame className="h-3 w-3" aria-hidden /> : null}
      {tier === "hit" ? "Hit" : tx("Buena", "Good")}
    </Badge>
  );
}

function BuyerCard({
  buyer,
  rank,
  index,
  query,
  fresh,
  onOpen,
}: {
  buyer: MysteryResultBuyer;
  rank: number;
  index: number;
  query: string;
  fresh: Set<number>;
  onOpen: (card: MysteryResultCard) => void;
}) {
  const { tx, lang, locale } = useI18n();
  const gain = buyer.totalMxn - buyer.paidMxn;
  const [expanded, setExpanded] = useState(false);
  const desktop = useIsDesktopAfterMount();
  const cardHit = !!query && buyer.cards.some((c) => norm(c.name).includes(query) || norm(c.code).includes(query));
  const all = expanded || cardHit || buyer.cards.length <= PREVIEW + 1;
  const visible = all ? buyer.cards : buyer.cards.slice(0, PREVIEW);
  const nameHit = query && norm(buyer.username).includes(query);
  const isMatch = (card: MysteryResultCard) => !!query && (norm(card.name).includes(query) || norm(card.code).includes(query));
  return (
    <article
      className={cn(
        "oh-rise flex min-w-0 flex-col rounded-oh-card border bg-oh-surface p-4 shadow-oh-xs",
        nameHit ? "border-oh-gold ring-2 ring-oh-gold/30" : "border-oh-border",
      )}
      style={rise(index)}
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar buyer={buyer} />
          <span
            className={cn(
              "absolute -bottom-1 -left-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-oh-surface px-1 font-oh-mono text-[11px] font-semibold tabular-nums",
              rank <= 3 ? "bg-oh-gold text-oh-on-gold" : "bg-oh-muted text-oh-ink",
            )}
            aria-label={tx(`Lugar ${rank}`, `Place ${rank}`)}
          >
            {rank === 1 ? <Crown className="h-3.5 w-3.5" aria-hidden /> : `#${rank}`}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-base font-semibold leading-tight text-oh-ink">@{buyer.username}</span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-oh-subtle">
            <span>
              <span className="font-oh-mono tabular-nums">{buyer.packs}</span>{" "}
              {lang === "en" ? `pack${buyer.packs === 1 ? "" : "s"}` : `sobre${buyer.packs === 1 ? "" : "s"}`}
            </span>
            {buyer.hits ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-oh-gold-ink">
                · <Flame className="h-3.5 w-3.5" aria-hidden />
                <span className="font-oh-mono tabular-nums">{buyer.hits}</span> hit{buyer.hits === 1 ? "" : "s"}
              </span>
            ) : null}
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{tx("Se llevó", "Got")}</span>
          <span className="font-oh-mono text-xl font-semibold leading-none tabular-nums text-oh-gold-ink">{money(buyer.totalMxn, locale)}</span>
          {gain > 0 ? (
            <Badge tone="ok" className="h-5 px-2 text-[11px]">
              <span className="font-oh-mono tabular-nums">+{money(gain, locale)}</span> {tx("de ganancia", "profit")}
            </Badge>
          ) : (
            <span className="text-[11px] text-oh-subtle">MXN</span>
          )}
        </div>
      </div>

      {/* Celular: fila deslizable (con «+N» al final). Escritorio: cuadrícula. La página viene del servidor con las
          dos; ya en el navegador se queda solo la de esta pantalla (antes cada carta iba dos veces). */}
      {desktop !== true ? (
      <div className="oh-scroll-x -mx-4 mt-4 flex gap-2.5 px-4 pb-1 pt-1 md:hidden">
        {visible.map((card) => (
          <div key={card.id} className="w-[88px] shrink-0">
            <CardThumb card={card} match={isMatch(card)} fresh={fresh.has(card.id)} onOpen={() => onOpen(card)} />
          </div>
        ))}
        {!all ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="oh-press flex aspect-[5/7] w-[88px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[10px] border border-dashed border-oh-border bg-oh-muted text-oh-ink outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
            aria-label={tx(`Ver sus ${buyer.cards.length} cartas`, `See all ${buyer.cards.length} cards`)}
          >
            <span className="font-oh-mono text-lg font-semibold tabular-nums">+{buyer.cards.length - PREVIEW}</span>
            <span className="text-[11px] text-oh-subtle">{tx("Ver todas", "See all")}</span>
          </button>
        ) : null}
      </div>
      ) : null}

      {desktop !== false ? (
        <div className="mt-4 hidden grid-cols-4 gap-2.5 md:grid">
          {visible.map((card) => (
            <CardThumb key={card.id} card={card} match={isMatch(card)} fresh={fresh.has(card.id)} onOpen={() => onOpen(card)} />
          ))}
        </div>
      ) : null}
      {buyer.cards.length > PREVIEW + 1 && !cardHit ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={cn(
            "oh-press mt-3 h-10 self-center items-center rounded-oh-control border border-oh-border bg-oh-surface px-4 text-sm font-semibold text-oh-ink outline-none hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold",
            expanded ? "inline-flex" : "hidden md:inline-flex",
          )}
        >
          {expanded ? tx("Ver menos", "Show less") : tx(`Ver sus ${buyer.cards.length} cartas`, `See all ${buyer.cards.length} cards`)}
        </button>
      ) : null}
    </article>
  );
}

function CardThumb({
  card,
  match,
  fresh,
  onOpen,
}: {
  card: MysteryResultCard;
  match: boolean;
  fresh: boolean;
  onOpen: () => void;
}) {
  const { tx, locale } = useI18n();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="oh-press group relative flex w-full flex-col text-left outline-none"
      aria-label={[card.name, card.code, card.valueMxn != null ? `${money(card.valueMxn, locale)} pesos` : null].filter(Boolean).join(", ")}
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-[10px] transition-transform duration-200 group-focus-visible:ring-2 group-focus-visible:ring-oh-gold [@media(hover:hover)]:group-hover:-translate-y-0.5",
          card.tier === "hit"
            ? "shadow-oh-glow ring-2 ring-oh-gold"
            : card.tier === "good"
              ? "ring-1 ring-oh-gold/60"
              : match
                ? "ring-2 ring-oh-primary"
                : "ring-1 ring-oh-border",
          fresh && "mr-new",
        )}
      >
        <CardImage card={card} />
        <TierBadge tier={card.tier} className="absolute left-1 top-1" />
        {fresh ? (
          <Badge tone="ok" className="absolute right-1 top-1 h-5 px-1.5 text-[10px] shadow-oh-xs">
            {tx("¡Nueva!", "New!")}
          </Badge>
        ) : null}
      </div>
      {card.code ? (
        <span
          className={cn(
            "mt-1.5 truncate font-oh-mono text-[11px] leading-tight tabular-nums",
            match ? "w-fit rounded bg-oh-gold-soft px-1 text-oh-gold-ink" : "text-oh-subtle",
          )}
        >
          {card.code}
        </span>
      ) : null}
      {card.valueMxn != null ? (
        <span className="font-oh-mono text-xs font-semibold leading-tight tabular-nums text-oh-gold-ink">{money(card.valueMxn, locale)}</span>
      ) : null}
    </button>
  );
}

function Avatar({ buyer, size = 48 }: { buyer: MysteryResultBuyer; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initial = buyer.username.replace(/^@/, "").charAt(0).toUpperCase() || "?";
  if (buyer.avatarUrl && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={buyer.avatarUrl}
        alt=""
        width={size}
        height={size}
        className="rounded-full border border-oh-border object-cover"
        style={{ width: size, height: size }}
        onError={() => setBroken(true)}
        loading="lazy"
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center rounded-full bg-oh-primary font-oh-display text-xl text-oh-on-primary"
      style={{ width: size, height: size }}
    >
      {initial}
    </span>
  );
}

function CardImage({ card, eager }: { card: MysteryResultCard; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!card.imageUrl || broken) {
    return (
      <div className="flex aspect-[5/7] w-full flex-col items-center justify-center gap-1 bg-oh-muted p-2 text-center text-oh-ink">
        <span className="text-[13px] font-semibold leading-tight">{card.name}</span>
        {card.code ? <span className="font-oh-mono text-[10px] tabular-nums text-oh-gold-ink">{card.code}</span> : null}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={card.imageUrl}
      alt={`${card.name} ${card.code}`}
      className={cn("block aspect-[5/7] w-full bg-oh-muted", isMysteryProduct(card) ? "object-contain p-1.5" : "object-cover")}
      loading={eager ? "eager" : "lazy"}
      onError={() => setBroken(true)}
    />
  );
}

/** Detalle de una carta: hoja desde abajo en celular, diálogo al centro en escritorio. */
function CardModal({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  const { tx, lang, locale } = useI18n();
  const { card, buyer } = pick;
  return (
    <ShopSheet onClose={onClose} label={card.name}>
      <div className="flex min-h-0 flex-col overflow-y-auto">
        <div className="flex justify-end px-4 pt-1 md:px-5 md:pt-5">
          <SheetClose onClose={onClose} />
        </div>
        <div className="relative flex justify-center px-6">
          {card.tier === "hit" ? (
            <div aria-hidden className="pointer-events-none absolute inset-x-10 inset-y-4 rounded-full bg-oh-gold/30 blur-3xl" />
          ) : null}
          <div
            className={cn(
              "oh-fade relative w-[62%] max-w-[260px] overflow-hidden rounded-oh-card shadow-oh-card",
              card.tier === "hit" ? "shadow-oh-glow ring-2 ring-oh-gold" : card.tier === "good" ? "ring-1 ring-oh-gold/60" : "ring-1 ring-oh-border",
            )}
          >
            <CardImage card={card} eager />
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 px-6 pb-6 pt-5 text-center">
          {card.tier !== "normal" ? (
            <Badge tone={card.tier === "hit" ? "solid" : "gold"} className="h-7 px-3 text-[13px]">
              {card.tier === "hit" ? <Flame className="h-3.5 w-3.5" aria-hidden /> : null}
              {card.tier === "hit" ? tx("¡Hit!", "Hit!") : tx("¡Buena!", "Good one!")}
            </Badge>
          ) : null}
          <DisplayTitle as="h2" className="text-[28px] leading-tight">
            {card.name}
          </DisplayTitle>
          {card.code ? <span className="font-oh-mono text-base font-semibold tabular-nums text-oh-ink">{card.code}</span> : null}
          {card.rarity || card.alternateArt ? (
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-oh-subtle">
              {[card.rarity, card.alternateArt].filter(Boolean).join(" · ")}
            </span>
          ) : null}
          {card.valueMxn != null ? (
            <span className="mt-2 rounded-oh-badge bg-oh-gold-soft px-5 py-2 font-oh-mono text-xl font-semibold tabular-nums text-oh-gold-ink">
              {tx("Vale", "Worth")} ≈ {money(card.valueMxn, locale)} MXN
            </span>
          ) : null}
          <span className="mt-1 text-sm text-oh-subtle">
            {lang === "en" ? "Pulled by" : "Le salió a"} <span className="font-semibold text-oh-ink">@{buyer.username}</span> ·{" "}
            {dateLabel(card.revealedAt, locale)}, {timeLabel(card.revealedAt, locale)}
          </span>
        </div>
      </div>
      <div className="oh-safe-b shrink-0 border-t border-oh-border px-5 pt-3 md:pb-3">
        <button
          type="button"
          onClick={onClose}
          className="oh-press mb-3 flex h-12 w-full items-center justify-center rounded-full bg-oh-primary text-[15px] font-semibold text-oh-on-primary outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-oh-gold md:mb-0"
        >
          {tx("Cerrar", "Close")}
        </button>
      </div>
    </ShopSheet>
  );
}

/** Carta nueva: brilla 3 veces en oro (no en bucle). */
const CSS = `
.mr-new { animation: mr-new 1.6s ease-in-out 3; }
@keyframes mr-new { 50% { box-shadow: 0 0 0 3px rgb(var(--oh-gold)), 0 0 22px rgb(var(--oh-gold) / .7); } }
@media (prefers-reduced-motion: reduce) {
  .mr-new { animation: none !important; }
}
`;
