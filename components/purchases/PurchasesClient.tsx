"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  AtSign,
  Check,
  Copy,
  FolderOpen,
  Loader2,
  LogIn,
  Package,
  PackageCheck,
  Search,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import type { PurchaseCard, PurchaseFolder, PurchasesResult } from "@/lib/purchases/folderPurchases";

/**
 * /compras — las cartas que cada cliente nos compró en las carpetas.
 * Con cuenta (o desde el navegador donde compró) ve las suyas de TODAS sus
 * cuentas unidas, con precio y guía. Sin cuenta escribe su usuario exacto
 * (sin montos ni guía). Celular primero.
 */

const TZ = "America/Mexico_City";
const KEY_STORAGE = "ohara-claim-key";
const KEY_RE = /^[A-Za-z0-9_-]{20,100}$/;

type Stage = PurchaseCard["stage"];
type Filter = "all" | Stage;

const STAGE: Record<Stage, { label: string; short: string; dot: string; chip: string; icon: typeof Truck }> = {
  paid: { label: "Pagadas", short: "Pagada", dot: "bg-amber-400", chip: "bg-amber-50 text-amber-800 ring-amber-200", icon: Package },
  packed: { label: "Empacadas", short: "Empacada", dot: "bg-sky-400", chip: "bg-sky-50 text-sky-800 ring-sky-200", icon: PackageCheck },
  shipped: { label: "Enviadas", short: "Enviada", dot: "bg-emerald-400", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200", icon: Truck },
};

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
  const [filter, setFilter] = useState<Filter>("all");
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
      setFilter("all");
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
    setFilter("all");
    const url = new URL(window.location.href);
    url.searchParams.delete("usuario");
    window.history.replaceState(null, "", url.toString());
  };

  const hasMine = Boolean(mine && mine.totals.cards > 0);
  const active: PurchasesResult | null = searched ? searched.result : hasMine ? mine : null;
  const searchVisible = !hasMine || showSearch || Boolean(searched);

  return (
    <div className="min-h-full w-full flex-1 self-start bg-[#f5f5f2] pb-16 text-zinc-900">
      {/* Encabezado */}
      <header className="relative overflow-hidden bg-[#0b0b0e] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            background:
              "radial-gradient(60% 80% at 85% -10%, rgba(244,180,90,0.28), transparent 60%), radial-gradient(50% 70% at 0% 110%, rgba(129,140,248,0.22), transparent 60%)",
          }}
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-12">
          <div className="flex flex-col gap-2">
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/90 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5" /> Ohara TCG
            </span>
            <h1 className="font-spaceGrotesk text-3xl font-bold tracking-tight sm:text-5xl">
              {searched ? (
                <>
                  Compras de <span className="text-amber-200">@{searched.result?.name ?? searched.user}</span>
                </>
              ) : hasMine ? (
                <>
                  Hola, <span className="text-amber-200">{mine?.name ?? "coleccionista"}</span>
                </>
              ) : (
                "Mis compras"
              )}
            </h1>
            <p className="max-w-xl text-sm text-white/65 sm:text-base">
              {searched
                ? "Las cartas que compró en nuestras carpetas y en qué va cada una."
                : hasMine
                  ? "Todas las cartas que nos has comprado en las carpetas, de todas tus cuentas, y en qué va cada una."
                  : "Mira las cartas que nos compraste en las carpetas y en qué va cada una."}
            </p>
          </div>

          {active ? <Stats result={active} /> : null}

          {searchVisible ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void search(query);
              }}
              className="flex w-full max-w-xl flex-col gap-2"
            >
              <label htmlFor="usuario" className="text-xs font-semibold text-white/70">
                {hasMine ? "Buscar compras sin cuenta" : "¿Compraste sin cuenta? Escribe tu usuario exacto y presiona Enter"}
              </label>
              <div className="flex items-stretch gap-2 rounded-2xl bg-white/[0.07] p-1.5 ring-1 ring-white/15 backdrop-blur focus-within:ring-amber-200/60">
                <span className="flex items-center pl-2 text-white/50">
                  <AtSign className="h-4 w-4" />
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
                  className="min-w-0 flex-1 bg-transparent py-2 text-base text-white placeholder:text-white/35 focus:outline-none"
                />
                {searched ? (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Quitar búsqueda"
                    className="flex items-center rounded-xl px-2 text-white/60 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={searching}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-200 px-4 text-sm font-bold text-zinc-950 transition hover:bg-amber-100 disabled:opacity-60"
                >
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  <span className="hidden sm:inline">Buscar</span>
                </button>
              </div>
              <p className="text-[11px] text-white/45">
                El mismo usuario de Palmstreet o el nombre que pusiste al pagar. Solo encuentra compras hechas sin cuenta y
                enseña cartas y su estado, nunca datos personales ni montos. ¿Tienes cuenta? Inicia sesión.
              </p>
              {searchError ? <p className="text-xs font-semibold text-rose-300">{searchError}</p> : null}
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
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/15 hover:bg-white/15"
              >
                <Search className="h-3.5 w-3.5" /> Buscar compras sin cuenta
              </button>
            ) : null}
            {searched && hasMine ? (
              <button
                type="button"
                onClick={clearSearch}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/15 hover:bg-white/15"
              >
                ← Ver las mías
              </button>
            ) : null}
            {!loggedIn && !loadingMine ? (
              <Link
                href="/login?callbackUrl=/compras"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-zinc-900 hover:bg-amber-50"
              >
                <LogIn className="h-3.5 w-3.5" /> Inicia sesión para ver las tuyas
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 pt-6 sm:px-6">
        {loadingMine && !searched && !searching ? (
          <Skeleton />
        ) : searching ? (
          <Skeleton />
        ) : searched && !searched.result ? (
          <Empty
            title={`No encontramos a @${searched.user}`}
            text="Revisa que esté escrito exactamente igual que en Palmstreet o como lo pusiste al pagar. Si compraste con tu cuenta de Ohara, inicia sesión: por tu seguridad, las compras con cuenta solo se ven así."
          />
        ) : active && active.totals.cards === 0 ? (
          <Empty title="Todavía no hay compras" text="Cuando compres una carta en una carpeta, aparecerá aquí." />
        ) : active ? (
          <>
            <Filters result={active} value={filter} onChange={setFilter} />
            {active.folders.map((folder) => {
              const cards = filter === "all" ? folder.cards : folder.cards.filter((card) => card.stage === filter);
              if (!cards.length) return null;
              return (
                <FolderSection
                  key={folder.id}
                  folder={folder}
                  cards={cards}
                  view={active.view}
                  onOpen={(card) => setOpen({ card, folder, view: active.view })}
                />
              );
            })}
            {filter !== "all" && !active.folders.some((f) => f.cards.some((c) => c.stage === filter)) ? (
              <Empty title="Nada por aquí" text={`No hay cartas «${STAGE[filter].label.toLowerCase()}».`} />
            ) : null}
          </>
        ) : (
          <Intro />
        )}
      </main>

      {open ? <CardModal {...open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

function Stats({ result }: { result: PurchasesResult }) {
  const { totals } = result;
  const items: { label: string; value: string }[] = [
    { label: totals.cards === 1 ? "Carta" : "Cartas", value: String(totals.cards) },
    { label: totals.folders === 1 ? "Carpeta" : "Carpetas", value: String(totals.folders) },
    { label: "Enviadas", value: String(totals.shipped) },
  ];
  if (result.view === "private" && (totals.spentMxn || totals.spentUsd)) {
    items.push({
      label: "Pagado",
      value: [totals.spentMxn ? mxn(totals.spentMxn) : null, totals.spentUsd ? usd(totals.spentUsd) : null].filter(Boolean).join(" + "),
    });
  }
  return (
    <dl className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3">
      {items.map((item) => (
        <div
          key={item.label}
          className={`flex flex-col rounded-2xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/10 sm:min-w-[120px] sm:px-4 sm:py-3 ${
            item.label === "Pagado" ? "col-span-3 sm:col-span-1" : ""
          }`}
        >
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{item.label}</dt>
          <dd className="font-spaceGrotesk text-xl font-bold tabular-nums text-white sm:text-2xl">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Filters({ result, value, onChange }: { result: PurchasesResult; value: Filter; onChange: (f: Filter) => void }) {
  const all = result.folders.flatMap((f) => f.cards);
  const count = (stage: Stage) => all.filter((c) => c.stage === stage).length;
  const options: { key: Filter; label: string; n: number }[] = [
    { key: "all", label: "Todas", n: all.length },
    { key: "paid", label: STAGE.paid.label, n: count("paid") },
    { key: "packed", label: STAGE.packed.label, n: count("packed") },
    { key: "shipped", label: STAGE.shipped.label, n: count("shipped") },
  ];
  return (
    <div className="sticky top-0 z-10 -mx-4 bg-[#f5f5f2]/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {options.map((option) => {
          const on = value === option.key;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => onChange(option.key)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                on ? "bg-zinc-900 text-white shadow-sm" : "bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50"
              }`}
            >
              {option.key !== "all" ? <span className={`h-2 w-2 rounded-full ${STAGE[option.key].dot}`} /> : null}
              {option.label}
              <span className={`tabular-nums ${on ? "text-white/60" : "text-zinc-400"}`}>{option.n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FolderSection({
  folder,
  cards,
  view,
  onOpen,
}: {
  folder: PurchaseFolder;
  cards: PurchaseCard[];
  view: PurchasesResult["view"];
  onOpen: (card: PurchaseCard) => void;
}) {
  return (
    <section className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/5">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-zinc-900 text-amber-200">
            <FolderOpen className="h-5 w-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 className="truncate font-spaceGrotesk text-base font-bold sm:text-lg">{folder.name}</h2>
            <p className="text-xs text-zinc-500">
              {folder.cards.length} carta{folder.cards.length === 1 ? "" : "s"} · última compra {dayLabel(folder.lastAt)}
            </p>
          </div>
        </div>
        <Link
          href={`/lists/${folder.id}`}
          className="flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-zinc-600 ring-1 ring-zinc-200 transition hover:bg-zinc-50 hover:text-zinc-900"
        >
          <span className="hidden sm:inline">Ver carpeta</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-4 p-4 sm:grid-cols-4 sm:gap-x-4 sm:p-5 md:grid-cols-5 lg:grid-cols-6">
        {cards.map((card) => (
          <li key={card.id}>
            <CardTile card={card} view={view} onOpen={() => onOpen(card)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CardTile({ card, view, onOpen }: { card: PurchaseCard; view: PurchasesResult["view"]; onOpen: () => void }) {
  const stage = STAGE[card.stage];
  const price = view === "private" ? (card.priceMxn ? mxn(card.priceMxn) : card.priceUsd ? usd(card.priceUsd) : null) : null;
  return (
    <button type="button" onClick={onOpen} className="group flex w-full flex-col gap-2 text-left focus:outline-none">
      <div className="relative w-full overflow-hidden rounded-xl bg-zinc-100 shadow-sm ring-1 ring-black/5 transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-lg group-focus-visible:ring-2 group-focus-visible:ring-amber-400">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.src} alt={card.name} loading="lazy" className="aspect-[63/88] w-full object-cover" />
        <span
          className={`absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-zinc-800 shadow-sm backdrop-blur sm:text-[11px]`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${stage.dot}`} />
          {stage.short}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-[13px] font-semibold leading-tight text-zinc-900">{card.name}</span>
        <span className="flex items-center justify-between gap-1">
          <span className="truncate font-mono text-[11px] text-zinc-500">{card.code}</span>
          {price ? <span className="shrink-0 text-[11px] font-bold tabular-nums text-zinc-800">{price}</span> : null}
        </span>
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
  const [copied, setCopied] = useState(false);
  const stage = STAGE[card.stage];
  const StageIcon = stage.icon;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const copy = async () => {
    if (!card.tracking) return;
    try {
      await navigator.clipboard.writeText(card.tracking);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* sin portapapeles */
    }
  };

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
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={card.name}>
      <button type="button" aria-label="Cerrar" onClick={onClose} className="absolute inset-0 bg-zinc-950/70 backdrop-blur-sm" />
      <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl md:flex-row">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-2 text-zinc-600 shadow-sm ring-1 ring-black/5 hover:text-zinc-900"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex shrink-0 items-center justify-center bg-gradient-to-b from-zinc-100 to-zinc-200/70 p-6 md:w-[46%] md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.src}
            alt={card.name}
            className="aspect-[63/88] max-h-[44dvh] w-auto rounded-2xl object-cover shadow-[0_20px_40px_-12px_rgba(0,0,0,0.45)] md:max-h-[60dvh]"
          />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 sm:p-7">
          <div className="flex flex-col gap-1 pr-8">
            <span className="font-mono text-xs text-zinc-500">{card.code}</span>
            <h3 className="font-spaceGrotesk text-2xl font-bold leading-tight">{card.name}</h3>
          </div>

          <div className={`flex items-start gap-3 rounded-2xl p-3.5 ring-1 ${stage.chip}`}>
            <StageIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-bold">{stage.short}</span>
              <span className="text-xs opacity-80">
                {card.stage === "shipped"
                  ? "Ya va en camino con J&T."
                  : card.stage === "packed"
                    ? "Ya está empacada y lista para enviarse."
                    : "Ya es tuya: la estamos preparando para enviártela."}
              </span>
              {card.stage === "shipped" && card.tracking ? (
                <button
                  type="button"
                  onClick={copy}
                  className="mt-1.5 inline-flex items-center gap-1.5 self-start rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-semibold text-emerald-900 ring-1 ring-emerald-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Guía {card.tracking}
                </button>
              ) : null}
            </div>
          </div>

          <dl className="flex flex-col divide-y divide-zinc-100 rounded-2xl ring-1 ring-zinc-200">
            {rows.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5 px-4 py-2.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{row.label}</dt>
                <dd className="text-sm font-medium first-letter:uppercase text-zinc-900">{row.value}</dd>
              </div>
            ))}
          </dl>

          <Link
            href={`/lists/${folder.id}`}
            className="mt-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-zinc-800"
          >
            Ver la carpeta <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-black/5">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
        <Search className="h-6 w-6" />
      </span>
      <h2 className="font-spaceGrotesk text-lg font-bold">{title}</h2>
      <p className="max-w-sm text-sm text-zinc-500">{text}</p>
    </div>
  );
}

function Intro() {
  const steps = [
    { icon: LogIn, title: "Con tu cuenta", text: "Inicia sesión y aquí salen solas todas tus compras, de todas tus cuentas." },
    { icon: AtSign, title: "Sin cuenta", text: "Si compraste sin cuenta, escribe arriba tu usuario exacto y presiona Enter." },
    { icon: Truck, title: "En qué va", text: "Cada carta dice si ya está pagada, empacada o enviada." },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {steps.map((step) => (
        <div key={step.title} className="flex flex-col gap-2 rounded-3xl bg-white p-5 ring-1 ring-black/5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-zinc-900 text-amber-200">
            <step.icon className="h-5 w-5" />
          </span>
          <h3 className="font-spaceGrotesk text-base font-bold">{step.title}</h3>
          <p className="text-sm text-zinc-500">{step.text}</p>
        </div>
      ))}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-5">
      {[0, 1].map((i) => (
        <div key={i} className="overflow-hidden rounded-3xl bg-white ring-1 ring-black/5">
          <div className="flex items-center gap-3 border-b border-zinc-100 px-5 py-4">
            <div className="h-10 w-10 animate-pulse rounded-2xl bg-zinc-100" />
            <div className="flex flex-col gap-2">
              <div className="h-4 w-40 animate-pulse rounded bg-zinc-100" />
              <div className="h-3 w-24 animate-pulse rounded bg-zinc-100" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4 p-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, j) => (
              <div key={j} className="aspect-[63/88] animate-pulse rounded-xl bg-zinc-100" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
