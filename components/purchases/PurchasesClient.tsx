"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import {
  HelpButton,
  HelpSheet,
  INK,
  LIME,
  PANEL,
  SKY,
  SheetClose,
  ShopEmpty,
  ShopHero,
  ShopSheet,
  ShopShell,
  ShopSkeleton,
  ShopStat,
  YELLOW,
  btnDark,
  btnInk,
  btnLime,
  display,
  sticker,
} from "@/components/shop/kit";
import { HELP } from "@/components/tienda/help";
import type { PurchaseCard, PurchaseFolder, PurchasesResult } from "@/lib/purchases/folderPurchases";

/**
 * /compras — las cartas que cada cliente nos compró en las carpetas.
 * Con cuenta (o desde el navegador donde compró) ve las suyas de TODAS sus
 * cuentas unidas, con precio y guía. Sin cuenta escribe su usuario exacto
 * (sin montos ni guía). Celular primero. Estilo de la tienda (components/shop/kit.tsx).
 */

const TZ = "America/Mexico_City";
const KEY_STORAGE = "ohara-claim-key";
const KEY_RE = /^[A-Za-z0-9_-]{20,100}$/;

const mxn = (n: number) => `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd = (n: number) => `US$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
const fullLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );
const cleanUser = (value: string) => value.trim().replace(/^@+/, "").trim();

function readGuestKey(): string | null {
  try {
    const saved = localStorage.getItem(KEY_STORAGE);
    return saved && KEY_RE.test(saved) ? saved : null;
  } catch {
    return null;
  }
}

export default function PurchasesClient() {
  const [mine, setMine] = useState<PurchasesResult | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [loadingMine, setLoadingMine] = useState(true);
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<{ user: string; result: PurchasesResult | null } | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ card: PurchaseCard; folder: PurchaseFolder; view: PurchasesResult["view"] } | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const search = useCallback(async (raw: string) => {
    const user = cleanUser(raw);
    if (user.length < 2) {
      setSearchError("Escribe tu usuario completo.");
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/compras?usuario=${encodeURIComponent(user)}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "No pudimos buscar");
      setSearched({ user, result: json.result ?? null });
      const url = new URL(window.location.href);
      url.searchParams.set("usuario", user);
      window.history.replaceState(null, "", url.toString());
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "No pudimos buscar");
    } finally {
      setSearching(false);
    }
  }, []);

  // Al abrir: las mías (sesión + este navegador) y, si viene ?usuario=, esa búsqueda.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("usuario");
    if (fromUrl) {
      setQuery(fromUrl);
      void search(fromUrl);
    }
    const key = readGuestKey();
    fetch("/api/compras", { cache: "no-store", headers: key ? { "x-claim-key": key } : {} })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        setMine(json?.result ?? null);
        setLoggedIn(Boolean(json?.loggedIn));
      })
      .catch(() => {})
      .finally(() => setLoadingMine(false));
  }, [search]);

  const clearSearch = () => {
    setSearched(null);
    setQuery("");
    setSearchError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("usuario");
    window.history.replaceState(null, "", url.toString());
  };

  const hasMine = Boolean(mine && mine.totals.cards > 0);
  const active: PurchasesResult | null = searched ? searched.result : hasMine ? mine : null;
  const searchVisible = !hasMine || showSearch || Boolean(searched);

  const [help, setHelp] = useState(false);
  const title = searched ? (
    <>
      <span className="text-oh-gold-ink">COMPRAS DE</span>
      <br />@{searched.result?.name ?? searched.user}
    </>
  ) : hasMine ? (
    <>
      <span className="text-oh-gold-ink">HOLA,</span>
      <br />
      {(mine?.name ?? "coleccionista").toUpperCase()}
    </>
  ) : (
    <>
      MIS
      <br />
      <span className="text-oh-gold-ink">COMPRAS</span>
    </>
  );

  return (
    <ShopShell className="pb-20">
      <ShopHero
        tag="OHARA TCG · MIS COMPRAS"
        title={title}
        compact
        help={<HelpButton onClick={() => setHelp(true)} label="¿Cómo funciona Mis compras?" />}
        subtitle={
          <p>
            {searched
              ? "Las cartas que compró en nuestras carpetas."
              : hasMine
                ? "Todas las cartas que nos has comprado en las carpetas, de todas tus cuentas."
                : "Mira las cartas que nos compraste en las carpetas."}
          </p>
        }
      >
        <div className="flex flex-col gap-5">
          {active && active.totals.cards > 0 ? <Stats result={active} /> : null}

          {searchVisible ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void search(query);
              }}
              className="flex w-full max-w-xl flex-col gap-2"
            >
              <label htmlFor="usuario" className="text-sm font-black text-oh-ink">
                {hasMine ? "Buscar compras sin cuenta" : "¿Compraste sin cuenta? Escribe tu usuario exacto"}
              </label>
              <div className="flex items-center gap-2 rounded-full border border-oh-border bg-oh-surface p-1.5 pl-4" style={{ boxShadow: sticker(5, LIME) }}>
                <span className="text-lg font-black text-oh-subtle" aria-hidden>
                  @
                </span>
                <input
                  id="usuario"
                  ref={inputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="tu_usuario"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="search"
                  className="min-w-0 flex-1 bg-transparent py-2 text-base font-bold text-oh-ink outline-none placeholder:text-oh-subtle"
                />
                {searched ? (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Quitar búsqueda"
                    className="shop-press grid h-9 w-9 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
                <button type="submit" disabled={searching} className={`${btnInk} h-11 px-4`}>
                  {searching ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                  <span className="hidden sm:inline">Buscar</span>
                </button>
              </div>
              <p className="block text-xs font-bold text-oh-subtle">
                El mismo usuario de Palmstreet o el nombre que pusiste al pagar. Solo encuentra compras hechas sin cuenta y enseña
                solo las cartas, nunca datos personales ni montos.
              </p>
              {searchError ? (
                <p className="block shop-pop self-start rounded-xl bg-oh-live-soft px-3 py-1.5 text-sm font-semibold text-oh-live">
                  {searchError}
                </p>
              ) : null}
            </form>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {hasMine && !searchVisible ? (
              <button
                type="button"
                onClick={() => {
                  setShowSearch(true);
                  window.setTimeout(() => inputRef.current?.focus(), 50);
                }}
                className={`${btnDark} h-10`}
              >
                <Search className="h-4 w-4" /> Buscar compras sin cuenta
              </button>
            ) : null}
            {searched && hasMine ? (
              <button type="button" onClick={clearSearch} className={`${btnDark} h-10`}>
                ← Ver las mías
              </button>
            ) : null}
            {!loggedIn && !loadingMine ? (
              <Link href="/login?callbackUrl=/compras" className={`${btnLime} h-10 text-base`} style={{ boxShadow: sticker(3, INK) }}>
                Inicia sesión para ver las tuyas →
              </Link>
            ) : null}
          </div>
        </div>
      </ShopHero>

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pt-8 sm:px-8">
        {(loadingMine && !searched) || searching ? (
          <Skeleton />
        ) : searched && !searched.result ? (
          <ShopEmpty
            emoji="🔎"
            title={`No encontramos a @${searched.user}`}
            text="Revisa que esté escrito exactamente igual que en Palmstreet o como lo pusiste al pagar. Si compraste con tu cuenta de Ohara, inicia sesión: por tu seguridad, las compras con cuenta solo se ven así."
          />
        ) : active && active.totals.cards === 0 ? (
          <ShopEmpty emoji="🛒" title="Todavía no hay compras" text="Cuando compres una carta en una carpeta, aparecerá aquí.">
            <Link href="/tienda#carpetas" className={`${btnLime} mt-2 h-11`}>
              Ver carpetas a la venta →
            </Link>
          </ShopEmpty>
        ) : active ? (
          active.folders.map((folder, i) => (
            <FolderSection
              key={folder.id}
              folder={folder}
              index={i}
              view={active.view}
              onOpen={(card) => setOpen({ card, folder, view: active.view })}
            />
          ))
        ) : (
          <Intro />
        )}
      </main>

      {open ? <CardModal {...open} onClose={() => setOpen(null)} /> : null}
      {help ? <HelpSheet content={HELP.compras({ priceMxn: null })} onClose={() => setHelp(false)} /> : null}
    </ShopShell>
  );
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

function Stats({ result }: { result: PurchasesResult }) {
  const { totals } = result;
  const paid =
    result.view === "private" && (totals.spentMxn || totals.spentUsd)
      ? [totals.spentMxn ? mxn(totals.spentMxn) : null, totals.spentUsd ? usd(totals.spentUsd) : null].filter(Boolean).join(" + ")
      : null;
  return (
    <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:gap-4">
      <ShopStat label={totals.cards === 1 ? "Carta" : "Cartas"} value={String(totals.cards)} color={LIME} />
      <ShopStat label={totals.folders === 1 ? "Carpeta" : "Carpetas"} value={String(totals.folders)} color="#fff" />
      {paid ? (
        <div className="col-span-2 sm:col-span-1">
          <ShopStat label="Pagado" value={paid} color={YELLOW} />
        </div>
      ) : null}
    </div>
  );
}

function FolderSection({
  folder,
  index,
  view,
  onOpen,
}: {
  folder: PurchaseFolder;
  index: number;
  view: PurchasesResult["view"];
  onOpen: (card: PurchaseCard) => void;
}) {
  return (
    <section className="shop-rise" style={{ animationDelay: `${index * 80}ms` }}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className={`${display.className} truncate text-2xl leading-none sm:text-3xl`}>
            <span className="mr-2" aria-hidden>
              🗂️
            </span>
            {folder.name}
          </h2>
          <p className="block text-sm font-bold text-oh-subtle">
            {folder.cards.length} carta{folder.cards.length === 1 ? "" : "s"} · última compra {dayLabel(folder.lastAt)}
          </p>
        </div>
        <Link href={`/lists/${folder.id}`} className={`${btnDark} h-9 shrink-0 px-3 text-xs`}>
          Ver carpeta →
        </Link>
      </div>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-5 lg:grid-cols-6">
        {folder.cards.map((card, i) => (
          <li key={card.id} className="shop-pop" style={{ animationDelay: `${index * 80 + Math.min(i, 12) * 35}ms` }}>
            <CardTile card={card} view={view} onOpen={() => onOpen(card)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CardTile({ card, view, onOpen }: { card: PurchaseCard; view: PurchasesResult["view"]; onOpen: () => void }) {
  const price = view === "private" ? (card.priceMxn ? mxn(card.priceMxn) : card.priceUsd ? usd(card.priceUsd) : null) : null;
  return (
    <button type="button" onClick={onOpen} className="shop-tile group flex w-full flex-col gap-2 text-left focus:outline-none">
      <div
        className="relative w-full overflow-hidden rounded-xl bg-oh-muted group-focus-visible:outline group-focus-visible:outline-4 group-focus-visible:outline-oh-gold"
        style={{ boxShadow: `0 0 0 2.5px #fff, 4px 4px 0 2.5px ${INK}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.src} alt={card.name} loading="lazy" className="aspect-[63/88] w-full object-cover" />
        {price ? (
          <span
            className={`${display.className} absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[13px] leading-none`}
            style={{ background: YELLOW, color: INK, boxShadow: `0 0 0 2px ${INK}` }}
          >
            {price}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-[13px] font-black leading-tight">{card.name}</span>
        <span className="truncate text-[11px] font-bold text-oh-subtle">{card.code}</span>
      </div>
    </button>
  );
}

function CardModal({
  card,
  folder,
  view,
  onClose,
}: {
  card: PurchaseCard;
  folder: PurchaseFolder;
  view: PurchasesResult["view"];
  onClose: () => void;
}) {
  const price = view === "private" ? (card.priceMxn ? `${mxn(card.priceMxn)} MXN` : card.priceUsd ? usd(card.priceUsd) : null) : null;
  const rows = useMemo(
    () =>
      [
        { label: "Carpeta", value: folder.name },
        { label: "Comprada", value: fullLabel(card.boughtAt) },
        card.rarity ? { label: "Rareza", value: card.rarity } : null,
        price ? { label: "Pagaste", value: price } : null,
      ].filter(Boolean) as { label: string; value: string }[],
    [card, folder.name, price]
  );

  return (
    <ShopSheet onClose={onClose} label={card.name} wide>
      <div className="flex min-h-0 flex-col overflow-y-auto md:flex-row">
        <div className="shop-halftone flex shrink-0 items-center justify-center p-6 md:w-[46%] md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.src}
            alt={card.name}
            className="shop-pop aspect-[63/88] max-h-[40dvh] w-auto -rotate-2 rounded-2xl object-cover md:max-h-[58dvh]"
            style={{ boxShadow: `0 0 0 3px #fff, 8px 8px 0 3px ${LIME}` }}
          />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-xs font-black text-oh-subtle">{card.code}</span>
              <h3 className={`${display.className} text-3xl leading-tight`}>{card.name}</h3>
            </div>
            <SheetClose onClose={onClose} />
          </div>
          <dl className="flex flex-col divide-y divide-oh-border overflow-hidden rounded-2xl bg-oh-muted">
            {rows.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5 px-4 py-2.5">
                <dt className="text-[11px] font-black uppercase tracking-wider text-oh-subtle">{row.label}</dt>
                <dd className="text-sm font-bold text-oh-ink first-letter:uppercase">{row.value}</dd>
              </div>
            ))}
          </dl>
          <Link href={`/lists/${folder.id}`} className={`${btnInk} mt-auto h-12`}>
            Ver la carpeta →
          </Link>
        </div>
      </div>
    </ShopSheet>
  );
}

function Intro() {
  const steps = [
    { emoji: "🔑", color: LIME, title: "Con tu cuenta", text: "Inicia sesión y aquí salen solas todas tus compras, de todas tus cuentas." },
    { emoji: "@", color: SKY, title: "Sin cuenta", text: "Si compraste sin cuenta, escribe arriba tu usuario exacto y presiona Enter." },
    { emoji: "🗂️", color: YELLOW, title: "Todo junto", text: "Todas tus cartas, ordenadas por carpeta, con la fecha en que las compraste." },
  ];
  return (
    <div className="grid gap-5 sm:grid-cols-3">
      {steps.map((step, i) => (
        <div
          key={step.title}
          className="shop-rise flex flex-col gap-2 rounded-2xl p-5"
          style={{ background: PANEL, boxShadow: sticker(5, "#2e2e2e"), animationDelay: `${i * 80}ms` }}
        >
          <span
            className={`${display.className} grid h-12 w-12 place-items-center rounded-xl text-2xl`}
            style={{ background: step.color, color: INK, boxShadow: `0 0 0 2.5px ${INK}, 3px 3px 0 2.5px ${INK}` }}
            aria-hidden
          >
            {step.emoji}
          </span>
          <h3 className={`${display.className} mt-1 text-xl`}>{step.title}</h3>
          <p className="block text-sm font-bold text-oh-subtle">{step.text}</p>
        </div>
      ))}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-8">
      {[0, 1].map((i) => (
        <div key={i} className="flex flex-col gap-4">
          <ShopSkeleton className="h-8 w-56" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, j) => (
              <ShopSkeleton key={j} className="aspect-[63/88]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
