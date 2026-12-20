"use client";

import { Lilita_One, Nunito } from "next/font/google";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MysteryResultBuyer, MysteryResultCard, MysteryResults } from "@/lib/live-stream/mysteryResults";
import { isMysteryProduct } from "@/lib/live-overlay/mystery";
import { BackToShop, HelpButton, HelpSheet } from "@/components/shop/kit";
import { HELP } from "@/components/tienda/help";

/**
 * /mystery — resultados públicos de los Mystery Packs del live.
 * Mismo lenguaje visual que el overlay del stream: tinta + lima, stickers con
 * borde y sombra dura, Lilita One. Celular primero.
 */

const display = Lilita_One({ weight: "400", subsets: ["latin"], display: "swap" });
const body = Nunito({ weight: ["600", "700", "800", "900"], subsets: ["latin"], display: "swap" });

const INK = "#0E0E0E";
const LIME = "#E0FF1A";
const YELLOW = "#FFE600";
const RED = "#FF3B3B";
const PURPLE = "#A855F7";
const TZ = "America/Mexico_City";
/** Cartas por comprador antes de «Ver todas» (las de más valor primero). */
const PREVIEW = 8;

const money = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^@/, "")
    .trim();
const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

const sticker = (offset = 6, ring = "#fff") => `0 0 0 3px ${ring}, ${offset}px ${offset}px 0 3px ${INK}`;

type Pick = { card: MysteryResultCard; buyer: MysteryResultBuyer };

export default function MysteryResultsClient({ initial }: { initial: MysteryResults }) {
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
    <div className={`${body.className} min-h-full w-full min-w-0 flex-1 overflow-x-hidden`} style={{ background: INK, color: "#fff" }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {help ? <HelpSheet content={HELP.mystery({ priceMxn: data.pool?.priceMxn ?? null })} onClose={() => setHelp(false)} /> : null}

      {/* ───────── Portada ───────── */}
      <header className="mr-halftone relative overflow-hidden px-4 pb-10 pt-8 sm:px-8 sm:pt-12">
        <div className="mr-rays pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] opacity-30" aria-hidden />
        <div className="relative mx-auto max-w-6xl">
          <div className="flex flex-wrap items-center gap-2">
            <BackToShop />
            <span
              className={`${display.className} -rotate-2 rounded-lg px-3 py-1 text-sm tracking-wide`}
              style={{ background: LIME, color: INK, boxShadow: sticker(4) }}
            >
              OHARA TCG · LIVE
            </span>
            {pool?.status === "ACTIVE" ? (
              <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black uppercase" style={{ background: RED }}>
                <span className="mr-pulse h-2 w-2 rounded-full bg-white" /> Abriendo en vivo
              </span>
            ) : null}
            <div className="ml-auto">
              <HelpButton onClick={() => setHelp(true)} label="¿Qué es un Mystery Pack?" text="¿Qué es?" />
            </div>
          </div>
          <h1
            className={`${display.className} mr-title mt-5 text-[54px] leading-[0.9] sm:text-[88px]`}
            style={{ color: LIME, textShadow: outline(4, 7) }}
          >
            ¿QUÉ TE
            <br />
            TOCÓ?
          </h1>
          {pool ? (
            <p className="mt-4 max-w-xl text-base font-bold text-white/80 sm:text-lg">
              Todas las cartas que salieron en <span style={{ color: LIME }}>{pool.name}</span>, con su valor. Busca tu usuario y
              mira tus hits.
            </p>
          ) : (
            <p className="mt-4 text-lg font-bold text-white/80">Todavía no hay Mystery Packs. ¡Pronto en el live!</p>
          )}

          {pool ? (
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              <Stat label="Sobres abiertos" value={String(data.totals.packs)} color={LIME} />
              <Stat label="Valor repartido" value={`${money(data.totals.valueMxn)}`} sub="MXN" color={YELLOW} />
              <Stat label="Hits" value={`🔥 ${data.totals.hits}`} color={RED} light />
              {data.totals.left !== null ? (
                <Stat label="Quedan en el pool" value={String(data.totals.left)} sub={`${money(pool.priceMxn)} el sobre`} color="#fff" />
              ) : (
                <Stat label="Compradores" value={String(data.totals.buyers)} color="#fff" />
              )}
            </div>
          ) : null}
        </div>
      </header>

      {pool ? (
        <main className="relative mx-auto max-w-6xl px-4 pb-24 sm:px-8">
          {/* ───────── Pools ───────── */}
          {data.pools.length > 1 ? (
            <section className="-mx-4 mb-8 sm:mx-0" aria-label="Pools">
              <div className="mr-scroll flex gap-3 overflow-x-auto px-4 pb-3 sm:px-0">
                {data.pools.map((p, i) => {
                  const active = p.id === pool.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => choosePool(p.id)}
                      className="flex shrink-0 flex-col items-start rounded-2xl px-4 py-2.5 text-left transition-transform active:scale-95"
                      style={{
                        background: active ? LIME : "#1c1c1c",
                        color: active ? INK : "#fff",
                        boxShadow: active ? sticker(4) : "0 0 0 2px #2c2c2c",
                        opacity: loadingPool && loadingPool !== p.id ? 0.6 : 1,
                      }}
                    >
                      <span className="text-[11px] font-black uppercase tracking-wider opacity-70">
                        {i === 0 ? "Más reciente" : dateLabel(p.startedAt)}
                      </span>
                      <span className={`${display.className} text-lg leading-tight`}>{p.name}</span>
                      <span className="text-xs font-bold opacity-70">
                        {i === 0 ? `${dateLabel(p.startedAt)} · ` : ""}
                        {p.packs} sobre{p.packs === 1 ? "" : "s"}
                        {loadingPool === p.id ? " · cargando…" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* ───────── Mejores hits ───────── */}
          {topHits.length ? (
            <section className="mb-10" aria-label="Mejores hits">
              <SectionTitle>🔥 Los mejores hits</SectionTitle>
              <div className="mr-scroll -mx-4 flex gap-5 overflow-x-auto px-4 pb-6 pt-3 sm:mx-0 sm:px-1">
                {topHits.map((p, i) => (
                  <button
                    key={p.card.id}
                    type="button"
                    onClick={() => setOpen(p)}
                    className="mr-pop group relative w-[150px] shrink-0 text-left sm:w-[172px]"
                    style={{ animationDelay: `${i * 70}ms`, transform: `rotate(${i % 2 ? 2.5 : -2.5}deg)` }}
                  >
                    <div className="overflow-hidden rounded-xl transition-transform duration-200 group-hover:-translate-y-1 group-hover:rotate-0" style={{ boxShadow: sticker(6, p.card.tier === "hit" ? YELLOW : "#fff") }}>
                      <CardImage card={p.card} />
                    </div>
                    <div className="mt-3 flex flex-col items-start gap-1">
                      {p.card.valueMxn != null ? (
                        <span
                          className={`${display.className} rounded-md px-2 py-0.5 text-lg leading-none`}
                          style={{ background: YELLOW, color: INK, boxShadow: sticker(3) }}
                        >
                          {money(p.card.valueMxn)}
                        </span>
                      ) : null}
                      <span className="truncate text-sm font-black" style={{ color: LIME, maxWidth: "100%" }}>
                        @{p.buyer.username}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {/* ───────── Buscador ───────── */}
          <div className="sticky top-2 z-20 mb-6">
            <label className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3" style={{ boxShadow: sticker(5, LIME) }}>
              <span className="text-xl" aria-hidden>
                🔎
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Busca tu @usuario o una carta (OP01-084, Kaido…)"
                className="min-w-0 flex-1 bg-transparent text-base font-bold text-neutral-900 outline-none placeholder:text-neutral-400"
                inputMode="search"
                autoComplete="off"
                aria-label="Buscar usuario o carta"
              />
              {query ? (
                <button type="button" onClick={() => setQuery("")} className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-black text-white">
                  Borrar
                </button>
              ) : null}
            </label>
            {q ? (
              <p className="mt-2 px-1 text-sm font-bold text-white/60">
                {shown.length ? `${shown.length} resultado${shown.length === 1 ? "" : "s"}` : "Nadie con ese nombre o carta en este pool."}
              </p>
            ) : null}
          </div>

          {/* ───────── Compradores ───────── */}
          <SectionTitle>
            {q ? "Resultados" : "Lo que se llevó cada quien"}
            {!q ? <span className="ml-2 text-base text-white/50">· {data.totals.buyers}</span> : null}
          </SectionTitle>
          {data.buyers.length ? (
            <div className="mt-4 grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
              {shown.map(({ buyer, rank }) => (
                <BuyerCard key={buyer.key} buyer={buyer} rank={rank} query={q} fresh={fresh} onOpen={(card) => setOpen({ card, buyer })} />
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-white/5 p-6 text-center font-bold text-white/70">Todavía no se abre ningún sobre de este pool.</p>
          )}

          {data.totals.upcoming > 0 ? (
            <p className="mt-8 text-center text-sm font-bold text-white/60">
              🎁 {data.totals.upcoming} sobre{data.totals.upcoming === 1 ? "" : "s"} por abrir en el stream: aparecen aquí cuando sale la carta.
            </p>
          ) : null}

          <footer className="mt-14 border-t border-white/10 pt-6 text-xs font-semibold leading-relaxed text-white/45">
            Valores aproximados en pesos al momento de abrir el sobre (Market Price de TCGplayer × tipo de cambio del día, o el
            valor que puso la tienda). Cada sobre trae 1 carta real de la colección de Ohara TCG, sin repetir.
          </footer>
        </main>
      ) : null}

      {open ? <CardModal pick={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/* ───────── Piezas ───────── */

function Stat({ label, value, sub, color, light }: { label: string; value: string; sub?: string; color: string; light?: boolean }) {
  return (
    <div className="flex flex-col rounded-2xl px-4 py-3" style={{ background: color, color: light ? "#fff" : INK, boxShadow: sticker(5) }}>
      <span className="text-[11px] font-black uppercase tracking-wider opacity-75">{label}</span>
      <span className={`${display.className} text-3xl leading-none sm:text-4xl`}>{value}</span>
      {sub ? <span className="mt-0.5 text-xs font-extrabold opacity-70">{sub}</span> : null}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className={`${display.className} text-2xl tracking-wide sm:text-3xl`}>{children}</h2>;
}

function BuyerCard({
  buyer,
  rank,
  query,
  fresh,
  onOpen,
}: {
  buyer: MysteryResultBuyer;
  rank: number;
  query: string;
  fresh: Set<number>;
  onOpen: (card: MysteryResultCard) => void;
}) {
  const gain = buyer.totalMxn - buyer.paidMxn;
  const [expanded, setExpanded] = useState(false);
  const cardHit = !!query && buyer.cards.some((c) => norm(c.name).includes(query) || norm(c.code).includes(query));
  const all = expanded || cardHit || buyer.cards.length <= PREVIEW + 1;
  const visible = all ? buyer.cards : buyer.cards.slice(0, PREVIEW);
  const medal = rank === 1 ? "👑" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : null;
  const nameHit = query && norm(buyer.username).includes(query);
  return (
    <article className="mr-rise flex flex-col rounded-3xl bg-white p-4 text-neutral-900" style={{ boxShadow: sticker(7, nameHit ? LIME : "#fff") }}>
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar buyer={buyer} />
          <span
            className={`${display.className} absolute -bottom-1 -left-1 flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs`}
            style={{ background: INK, color: LIME }}
          >
            {medal ?? `#${rank}`}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={`${display.className} truncate text-xl leading-tight`}>@{buyer.username}</span>
          <span className="text-xs font-extrabold text-neutral-500">
            {buyer.packs} sobre{buyer.packs === 1 ? "" : "s"}
            {buyer.hits ? ` · 🔥 ${buyer.hits} hit${buyer.hits === 1 ? "" : "s"}` : ""}
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500">Se llevó</span>
          <span className={`${display.className} text-2xl leading-none`}>{money(buyer.totalMxn)}</span>
          {gain > 0 ? (
            <span className="mt-1 rounded-full px-2 py-0.5 text-[11px] font-black" style={{ background: LIME, color: INK }}>
              +{money(gain)} de ganancia
            </span>
          ) : (
            <span className="mt-1 text-[11px] font-bold text-neutral-400">MXN</span>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {visible.map((card) => {
          const match = query && (norm(card.name).includes(query) || norm(card.code).includes(query));
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onOpen(card)}
              className="group relative flex flex-col text-left"
              aria-label={[card.name, card.code, card.valueMxn != null ? `${money(card.valueMxn)} pesos` : null].filter(Boolean).join(", ")}
            >
              <div
                className={`relative overflow-hidden rounded-lg transition-transform duration-150 group-hover:-translate-y-0.5 ${fresh.has(card.id) ? "mr-new" : ""}`}
                style={{
                  boxShadow:
                    card.tier === "hit"
                      ? `0 0 0 2.5px ${RED}, 0 0 14px ${YELLOW}`
                      : card.tier === "good"
                        ? `0 0 0 2.5px ${PURPLE}`
                        : match
                          ? `0 0 0 2.5px ${INK}`
                          : "0 0 0 1px #e5e5e5",
                }}
              >
                <CardImage card={card} />
                {card.tier !== "normal" ? (
                  <span
                    className={`${display.className} absolute left-1 top-1 -rotate-6 rounded px-1.5 text-[11px] leading-[1.3]`}
                    style={{ background: card.tier === "hit" ? RED : PURPLE, color: "#fff" }}
                  >
                    {card.tier === "hit" ? "HIT" : "BUENA"}
                  </span>
                ) : null}
                {fresh.has(card.id) ? (
                  <span className={`${display.className} absolute right-1 top-1 rounded px-1.5 text-[10px] leading-[1.3]`} style={{ background: LIME, color: INK }}>
                    ¡NUEVA!
                  </span>
                ) : null}
              </div>
              {card.code ? (
                <span className="mt-1 truncate text-[11px] font-black leading-tight" style={{ background: match ? LIME : undefined }}>
                  {card.code}
                </span>
              ) : null}
              {card.valueMxn != null ? (
                <span className="text-[12px] font-extrabold leading-tight text-neutral-600">{money(card.valueMxn)}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {buyer.cards.length > PREVIEW + 1 && !cardHit ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 self-center rounded-full px-4 py-1.5 text-sm font-black"
          style={{ background: INK, color: LIME }}
        >
          {expanded ? "Ver menos" : `Ver sus ${buyer.cards.length} cartas`}
        </button>
      ) : null}
    </article>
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
        className="rounded-full object-cover"
        style={{ width: size, height: size, boxShadow: `0 0 0 3px ${INK}` }}
        onError={() => setBroken(true)}
        loading="lazy"
      />
    );
  }
  return (
    <span
      className={`${display.className} flex items-center justify-center rounded-full text-xl`}
      style={{ width: size, height: size, background: LIME, color: INK, boxShadow: `0 0 0 3px ${INK}` }}
    >
      {initial}
    </span>
  );
}

function CardImage({ card, eager }: { card: MysteryResultCard; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!card.imageUrl || broken) {
    return (
      <div className="flex aspect-[5/7] w-full flex-col items-center justify-center gap-1 bg-neutral-900 p-2 text-center text-white">
        <span className={`${display.className} text-sm leading-tight`}>{card.name}</span>
        {card.code ? (
          <span className="text-[10px] font-black" style={{ color: LIME }}>
            {card.code}
          </span>
        ) : null}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={card.imageUrl}
      alt={`${card.name} ${card.code}`}
      className={`block aspect-[5/7] w-full ${isMysteryProduct(card) ? "bg-neutral-900 object-contain p-1.5" : "bg-neutral-200 object-cover"}`}
      loading={eager ? "eager" : "lazy"}
      onError={() => setBroken(true)}
    />
  );
}

function CardModal({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  const { card, buyer } = pick;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  const ring = card.tier === "hit" ? YELLOW : card.tier === "good" ? PURPLE : "#fff";
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/80 p-4 pb-8 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
    >
      <div className="mr-modal relative my-auto w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        {card.tier === "hit" ? <div className="mr-rays pointer-events-none absolute -inset-24 -z-10 opacity-70" aria-hidden /> : null}
        <div className="mx-auto w-[68%] overflow-hidden rounded-2xl" style={{ boxShadow: sticker(8, ring) }}>
          <CardImage card={card} eager />
        </div>
        <div className="mt-6 flex flex-col items-center gap-2 text-center">
          {card.tier !== "normal" ? (
            <span
              className={`${display.className} -rotate-3 rounded-lg px-3 py-0.5 text-2xl`}
              style={{ background: card.tier === "hit" ? RED : PURPLE, color: "#fff", boxShadow: sticker(4), textShadow: outline(2, 3) }}
            >
              {card.tier === "hit" ? "¡HIT!" : "¡BUENA!"}
            </span>
          ) : null}
          <span className={`${display.className} text-2xl leading-tight text-white`}>{card.name}</span>
          {card.code ? <span className="rounded-md bg-white px-2.5 py-0.5 text-lg font-black tracking-wide text-neutral-900">{card.code}</span> : null}
          {card.rarity || card.alternateArt ? (
            <span className="text-xs font-black uppercase tracking-wider text-white/60">
              {[card.rarity, card.alternateArt].filter(Boolean).join(" · ")}
            </span>
          ) : null}
          {card.valueMxn != null ? (
            <span
              className={`${display.className} mt-1 rounded-full px-5 py-1.5 text-2xl`}
              style={{ background: YELLOW, color: INK, boxShadow: sticker(4) }}
            >
              Vale ≈ {money(card.valueMxn)} MXN
            </span>
          ) : null}
          <span className="mt-2 text-sm font-bold text-white/70">
            Le salió a <span style={{ color: LIME }}>@{buyer.username}</span> · {dateLabel(card.revealedAt)}, {timeLabel(card.revealedAt)}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`${display.className} mx-auto mt-5 block rounded-full bg-white px-6 py-2 text-lg text-neutral-900`}
          style={{ boxShadow: sticker(4, LIME) }}
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

function outline(w: number, drop: number) {
  return [
    `${w}px 0 0 ${INK}`,
    `-${w}px 0 0 ${INK}`,
    `0 ${w}px 0 ${INK}`,
    `0 -${w}px 0 ${INK}`,
    `${w}px ${w}px 0 ${INK}`,
    `-${w}px ${w}px 0 ${INK}`,
    `${w}px -${w}px 0 ${INK}`,
    `-${w}px -${w}px 0 ${INK}`,
    `${drop}px ${drop + 1}px 0 ${INK}`,
  ].join(", ");
}

const CSS = `
.mr-halftone {
  background-color: ${INK};
  background-image:
    radial-gradient(circle at 85% 10%, rgba(224,255,26,.22), transparent 45%),
    radial-gradient(rgba(224,255,26,.16) 1.3px, transparent 1.6px);
  background-size: 100% 100%, 14px 14px;
}
.mr-rays {
  background: repeating-conic-gradient(from 0deg, ${YELLOW} 0deg 9deg, transparent 9deg 18deg);
  border-radius: 9999px;
  -webkit-mask-image: radial-gradient(circle, #000 20%, transparent 68%);
  mask-image: radial-gradient(circle, #000 20%, transparent 68%);
  animation: mr-spin 40s linear infinite;
}
.mr-title { animation: mr-in .6s cubic-bezier(.34,1.56,.64,1) both; transform-origin: left bottom; }
.mr-pop { animation: mr-pop .5s cubic-bezier(.34,1.56,.64,1) both; }
.mr-rise { animation: mr-rise .45s ease-out both; }
.mr-modal { animation: mr-pop .35s cubic-bezier(.34,1.56,.64,1) both; }
.mr-pulse { animation: mr-pulse 1.2s ease-in-out infinite; }
.mr-new { animation: mr-new 1.6s ease-in-out 3; }
.mr-scroll { scrollbar-width: none; }
.mr-scroll::-webkit-scrollbar { display: none; }
@keyframes mr-spin { to { transform: rotate(360deg); } }
@keyframes mr-in { from { opacity: 0; transform: scale(.8) rotate(-4deg); } to { opacity: 1; transform: none; } }
@keyframes mr-pop { from { opacity: 0; scale: .7; } to { opacity: 1; scale: 1; } }
@keyframes mr-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes mr-pulse { 50% { opacity: .25; } }
@keyframes mr-new { 50% { box-shadow: 0 0 0 3px ${LIME}, 0 0 22px ${LIME}; } }
@media (prefers-reduced-motion: reduce) {
  .mr-rays, .mr-title, .mr-pop, .mr-rise, .mr-modal, .mr-pulse, .mr-new { animation: none !important; }
}
`;
