"use client";

import { browserTimeZone } from "@/lib/time/localZone";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, AtSign, ChevronRight, FolderOpen, KeyRound, Layers, Loader2, Search, X, type LucideIcon } from "lucide-react";
import {
  HelpButton,
  HelpSheet,
  SheetClose,
  ShopEmpty,
  ShopHero,
  ShopSheet,
  ShopShell,
  ShopStat,
  btnGhost,
  btnInk,
} from "@/components/shop/kit";
import { DisplayTitle, Skeleton as OhSkeleton, useIsDesktopNow } from "@/components/oh";
import { cn } from "@/lib/utils";
import { HELP } from "@/components/tienda/help";
import type { PurchaseCard, PurchaseFolder, PurchasesResult } from "@/lib/purchases/folderPurchases";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * /compras — las cartas que cada cliente nos compró en las carpetas.
 * Con cuenta (o desde el navegador donde compró) ve las suyas de TODAS sus
 * cuentas unidas, con precio y guía. Sin cuenta escribe su usuario exacto
 * (sin montos ni guía). Noir & Oro (docs/DESIGN_NOIR_ORO.md): en celular cada carpeta es una tarjeta con sus
 * cartas en renglones; en escritorio la carpeta va a la izquierda y sus cartas en cuadrícula a la derecha.
 */

// Hora local de cada quien (los datos llegan por fetch: solo se pinta en el navegador).
const TZ = browserTimeZone();
const KEY_STORAGE = "ohara-claim-key";
const KEY_RE = /^[A-Za-z0-9_-]{20,100}$/;

const mxn = (n: number, locale = "es-MX") => `$${n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd = (n: number) => `US$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayLabel = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
const fullLabel = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );
const rise = (i: number) => ({ "--i": i }) as CSSProperties;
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
  const { tx, lang } = useI18n();
  // La búsqueda no se vuelve a crear al cambiar de idioma (no repite la consulta): lee el texto de aquí.
  const txRef = useRef(tx);
  txRef.current = tx;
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
      setSearchError(txRef.current("Escribe tu usuario completo.", "Type your full username."));
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/compras?usuario=${encodeURIComponent(user)}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || txRef.current("No pudimos buscar", "We couldn't search"));
      setSearched({ user, result: json.result ?? null });
      const url = new URL(window.location.href);
      url.searchParams.set("usuario", user);
      window.history.replaceState(null, "", url.toString());
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : txRef.current("No pudimos buscar", "We couldn't search"));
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
  // Mismo título siempre (como toda la web); a quién se busca va junto al título.
  const myPurchases = tx("Mis compras", "My purchases");
  const titleProps = searched
    ? { title: myPurchases, aside: `@${searched.result?.name ?? searched.user}` }
    : { title: myPurchases };

  return (
    <ShopShell className="pb-20">
      <ShopHero
        band
        {...titleProps}
        help={<HelpButton onClick={() => setHelp(true)} label={tx("¿Cómo funciona Mis compras?", "How does My purchases work?")} />}
        subtitle={
          <p>
            {searched
              ? tx("Las cartas que compró en nuestras carpetas.", "The cards they bought from our folders.")
              : hasMine
                ? tx(
                    "Todas las cartas que nos has comprado en las carpetas, de todas tus cuentas.",
                    "Every card you've bought from our folders, across all your accounts."
                  )
                : tx("Mira las cartas que nos compraste en las carpetas.", "See the cards you bought from our folders.")}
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
              <label htmlFor="usuario" className="text-sm font-semibold text-oh-ink">
                {hasMine
                  ? tx("Buscar compras sin cuenta", "Find purchases made without an account")
                  : tx("¿Compraste sin cuenta? Escribe tu usuario exacto", "Bought without an account? Type your exact username")}
              </label>
              <div className="flex h-14 items-center gap-2 rounded-full border border-oh-border bg-oh-surface pl-4 pr-1.5 text-oh-subtle shadow-oh-xs transition-colors focus-within:border-oh-gold focus-within:ring-2 focus-within:ring-oh-gold/30">
                <AtSign className="h-[18px] w-[18px] shrink-0" aria-hidden />
                <input
                  id="usuario"
                  ref={inputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={tx("tu_usuario", "your_username")}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="search"
                  className="h-full min-w-0 flex-1 bg-transparent font-oh-mono text-base text-oh-ink outline-none placeholder:font-oh-sans placeholder:text-oh-subtle"
                />
                {searched ? (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label={tx("Quitar búsqueda", "Clear search")}
                    className="oh-press grid h-10 w-10 shrink-0 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
                <button type="submit" disabled={searching} className={cn(btnInk, "h-11 shrink-0 px-4")}>
                  {searching ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Search className="h-5 w-5" aria-hidden />}
                  <span className="hidden sm:inline">{tx("Buscar", "Search")}</span>
                </button>
              </div>
              <p className="block text-[13px] leading-relaxed text-oh-subtle">
                {tx(
                  "El mismo usuario de Palmstreet o el nombre que pusiste al pagar. Solo encuentra compras hechas sin cuenta y enseña solo las cartas, nunca datos personales ni montos.",
                  "Your Palmstreet username or the name you entered when paying. It only finds purchases made without an account and shows only the cards, never personal details or amounts."
                )}
              </p>
              {searchError ? (
                <p className="oh-fade block self-start rounded-oh-badge bg-oh-live-soft px-3.5 py-1.5 text-sm font-semibold text-oh-live">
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
                className={cn(btnGhost, "h-11")}
              >
                <Search className="h-4 w-4" aria-hidden /> {tx("Buscar compras sin cuenta", "Find purchases made without an account")}
              </button>
            ) : null}
            {searched && hasMine ? (
              <button type="button" onClick={clearSearch} className={cn(btnGhost, "h-11")}>
                <ArrowLeft className="h-4 w-4" aria-hidden /> {tx("Ver las mías", "See mine")}
              </button>
            ) : null}
            {!loggedIn && !loadingMine ? (
              <Link href="/login?callbackUrl=/compras" className={cn(btnInk, "h-11")}>
                {tx("Inicia sesión para ver las tuyas", "Sign in to see yours")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </ShopHero>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 pt-3 md:gap-6 md:px-8 md:pt-4">
        {(loadingMine && !searched) || searching ? (
          <Skeleton />
        ) : searched && !searched.result ? (
          <ShopEmpty
            emoji="🔎"
            title={tx(`No encontramos a @${searched.user}`, `We couldn't find @${searched.user}`)}
            text={tx(
              "Revisa que esté escrito exactamente igual que en Palmstreet o como lo pusiste al pagar. Si compraste con tu cuenta de Ohara, inicia sesión: por tu seguridad, las compras con cuenta solo se ven así.",
              "Make sure it's spelled exactly as on Palmstreet or as you entered it when paying. If you bought with your Ohara account, sign in: for your security, purchases made with an account can only be seen that way."
            )}
          />
        ) : active && active.totals.cards === 0 ? (
          <ShopEmpty
            emoji="🛒"
            title={tx("Todavía no hay compras", "No purchases yet")}
            text={tx("Cuando compres una carta en una carpeta, aparecerá aquí.", "When you buy a card from a folder, it'll show up here.")}
          >
            <Link href="/tienda#carpetas" className={cn(btnInk, "mt-2 h-11")}>
              {tx("Ver carpetas a la venta", "See folders for sale")}
              <ArrowRight className="h-4 w-4" aria-hidden />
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
      {help ? <HelpSheet content={HELP.compras({ priceMxn: null, lang })} onClose={() => setHelp(false)} /> : null}
    </ShopShell>
  );
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

const priceOf = (card: PurchaseCard, view: PurchasesResult["view"], locale = "es-MX") =>
  view === "private" ? (card.priceMxn ? mxn(card.priceMxn, locale) : card.priceUsd ? usd(card.priceUsd) : null) : null;

function Stats({ result }: { result: PurchasesResult }) {
  const { tx, locale } = useI18n();
  const { totals } = result;
  const paid =
    result.view === "private" && (totals.spentMxn || totals.spentUsd)
      ? [totals.spentMxn ? mxn(totals.spentMxn, locale) : null, totals.spentUsd ? usd(totals.spentUsd) : null].filter(Boolean).join(" + ")
      : null;
  return (
    <div className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:gap-3">
      <ShopStat label={totals.cards === 1 ? tx("Carta", "Card") : tx("Cartas", "Cards")} value={String(totals.cards)} />
      <ShopStat label={totals.folders === 1 ? tx("Carpeta", "Folder") : tx("Carpetas", "Folders")} value={String(totals.folders)} />
      {paid ? (
        <div className="col-span-2 md:col-span-1 [&_span.font-oh-mono]:text-oh-gold-ink">
          <ShopStat label={tx("Pagado", "Paid")} value={paid} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Una carpeta con lo que compró ahí. Celular: tarjeta con renglones (imagen chica, nombre, código, fecha y precio).
 * Escritorio: la carpeta a la izquierda y sus cartas en cuadrícula a la derecha.
 */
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
  const { tx, locale } = useI18n();
  const count = tx(
    `${folder.cards.length} carta${folder.cards.length === 1 ? "" : "s"}`,
    `${folder.cards.length} card${folder.cards.length === 1 ? "" : "s"}`
  );
  const desktop = useIsDesktopNow();
  return (
    <section
      className="oh-rise overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs md:grid md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[280px_minmax(0,1fr)]"
      style={rise(index)}
      aria-label={folder.name}
    >
      {/* Encabezado de la carpeta (arriba en celular, columna izquierda en escritorio). */}
      <header className="flex items-center gap-3 border-b border-oh-border px-4 py-3.5 md:flex-col md:items-start md:gap-4 md:border-b-0 md:border-r md:bg-oh-muted/40 md:p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
          <FolderOpen className="h-5 w-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:flex-none md:gap-1.5">
          <DisplayTitle as="h2" className="truncate text-[22px] md:whitespace-normal md:text-[26px]">
            {folder.name}
          </DisplayTitle>
          <p className="block truncate text-[13px] text-oh-subtle md:whitespace-normal md:text-sm">
            <span className="font-oh-mono tabular-nums text-oh-ink">{count}</span>
            <span className="md:hidden"> · {dayLabel(folder.lastAt, locale)}</span>
            <span className="hidden md:block">
              {tx("Última compra", "Last purchase")} {dayLabel(folder.lastAt, locale)}
            </span>
          </p>
        </div>
        <Link
          href={`/lists/${folder.id}`}
          aria-label={tx(`Ver la carpeta ${folder.name}`, `View the folder ${folder.name}`)}
          className={cn(btnGhost, "h-11 w-11 shrink-0 px-0 md:mt-auto md:w-full md:px-4")}
        >
          <span className="hidden md:inline">{tx("Ver carpeta", "View folder")}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </header>

      {/* Celular: renglones. Escritorio: cuadrícula. Solo se dibuja una (antes las dos, con imagen cada carta). */}
      {desktop ? (
        <ul className="hidden grid-cols-4 gap-x-4 gap-y-5 p-6 md:grid lg:grid-cols-5">
          {folder.cards.map((card, i) => (
            <li key={card.id} className="oh-rise" style={rise(index + i)}>
              <CardTile card={card} view={view} onOpen={() => onOpen(card)} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-oh-border md:hidden">
          {folder.cards.map((card, i) => (
            <li key={card.id} className="oh-rise" style={rise(index + i)}>
              <CardRow card={card} view={view} onOpen={() => onOpen(card)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CardRow({ card, view, onOpen }: { card: PurchaseCard; view: PurchasesResult["view"]; onOpen: () => void }) {
  const { locale } = useI18n();
  const price = priceOf(card, view, locale);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="oh-press flex min-h-[76px] w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-oh-muted/50 focus-visible:bg-oh-muted"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={card.src}
        alt=""
        loading="lazy"
        className="aspect-[63/88] w-11 shrink-0 rounded-md bg-oh-muted object-cover"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold leading-tight text-oh-ink">{card.name}</span>
        <span className="truncate text-xs text-oh-subtle">
          <span className="font-oh-mono tabular-nums">{card.code}</span> · {dayLabel(card.boughtAt, locale)}
        </span>
      </span>
      {price ? <span className="shrink-0 font-oh-mono text-sm font-semibold tabular-nums text-oh-gold-ink">{price}</span> : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-oh-faint" aria-hidden />
    </button>
  );
}

function CardTile({ card, view, onOpen }: { card: PurchaseCard; view: PurchasesResult["view"]; onOpen: () => void }) {
  const { locale } = useI18n();
  const price = priceOf(card, view, locale);
  return (
    <button type="button" onClick={onOpen} className="oh-press oh-lift group flex w-full flex-col gap-2 rounded-xl text-left outline-none">
      <div className="oh-sheen relative w-full overflow-hidden rounded-[10px] bg-oh-muted shadow-oh-xs group-focus-visible:ring-2 group-focus-visible:ring-oh-gold group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-oh-surface">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.src} alt={card.name} loading="lazy" className="aspect-[63/88] w-full object-cover" />
        {price ? (
          <span className="absolute bottom-1.5 left-1.5 rounded-oh-badge bg-oh-raised/90 px-2 py-0.5 font-oh-mono text-xs font-semibold tabular-nums text-oh-gold-ink shadow-oh-xs backdrop-blur-sm">
            {price}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-[13px] font-semibold leading-tight text-oh-ink">{card.name}</span>
        <span className="truncate font-oh-mono text-xs tabular-nums text-oh-subtle">{card.code}</span>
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
  const { tx, locale } = useI18n();
  const price = view === "private" ? (card.priceMxn ? `${mxn(card.priceMxn, locale)} MXN` : card.priceUsd ? usd(card.priceUsd) : null) : null;
  const rows = useMemo(
    () =>
      [
        { label: tx("Carpeta", "Folder"), value: folder.name },
        { label: tx("Comprada", "Bought"), value: fullLabel(card.boughtAt, locale) },
        card.rarity ? { label: tx("Rareza", "Rarity"), value: card.rarity } : null,
        price ? { label: tx("Pagaste", "You paid"), value: price, money: true } : null,
      ].filter(Boolean) as { label: string; value: string; money?: boolean }[],
    [card, folder.name, price, tx, locale]
  );

  return (
    <ShopSheet onClose={onClose} label={card.name} wide>
      <div className="flex min-h-0 flex-col overflow-y-auto md:flex-row">
        <div className="flex shrink-0 items-center justify-center bg-oh-muted p-6 md:w-[46%] md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.src}
            alt={card.name}
            className="oh-fade aspect-[63/88] max-h-[40dvh] w-auto rounded-xl object-cover shadow-oh-card md:max-h-[58dvh]"
          />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 p-5 md:p-7">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">{card.code}</span>
              <DisplayTitle as="h3" className="text-[28px] leading-tight md:text-3xl">
                {card.name}
              </DisplayTitle>
            </div>
            <SheetClose onClose={onClose} />
          </div>
          <dl className="flex flex-col divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface">
            {rows.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5 px-4 py-3">
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-oh-subtle">{row.label}</dt>
                <dd
                  className={cn(
                    "text-[15px] text-oh-ink first-letter:uppercase",
                    row.money && "font-oh-mono font-semibold tabular-nums text-oh-gold-ink",
                  )}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
          <Link href={`/lists/${folder.id}`} className={cn(btnInk, "mt-auto h-12")}>
            {tx("Ver la carpeta", "View the folder")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </ShopSheet>
  );
}

function Intro() {
  const { tx } = useI18n();
  const steps: { icon: LucideIcon; title: string; text: string }[] = [
    {
      icon: KeyRound,
      title: tx("Con tu cuenta", "With your account"),
      text: tx(
        "Inicia sesión y aquí salen solas todas tus compras, de todas tus cuentas.",
        "Sign in and all your purchases show up here automatically, across all your accounts."
      ),
    },
    {
      icon: AtSign,
      title: tx("Sin cuenta", "Without an account"),
      text: tx(
        "Si compraste sin cuenta, escribe arriba tu usuario exacto y presiona Enter.",
        "If you bought without an account, type your exact username above and press Enter."
      ),
    },
    {
      icon: Layers,
      title: tx("Todo junto", "All together"),
      text: tx(
        "Todas tus cartas, ordenadas por carpeta, con la fecha en que las compraste.",
        "All your cards, sorted by folder, with the date you bought them."
      ),
    },
  ];
  return (
    <ol className="grid gap-3 md:grid-cols-3 md:gap-5">
      {steps.map((step, i) => (
        <li
          key={step.title}
          className="oh-rise flex items-start gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-xs md:flex-col md:gap-3 md:p-6"
          style={rise(i)}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
            <step.icon className="h-5 w-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <DisplayTitle as="h3" className="text-xl md:text-2xl">
              {step.title}
            </DisplayTitle>
            <p className="block text-sm leading-relaxed text-oh-subtle md:text-[15px]">{step.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-5 md:gap-6">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface md:grid md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[280px_minmax(0,1fr)]"
        >
          <div className="flex items-center gap-3 border-b border-oh-border p-4 md:flex-col md:items-start md:border-b-0 md:border-r md:p-6">
            <OhSkeleton className="h-11 w-11" />
            <div className="flex flex-1 flex-col gap-2">
              <OhSkeleton className="h-6 w-40" />
              <OhSkeleton className="h-4 w-24" />
            </div>
          </div>
          <div className="flex flex-col divide-y divide-oh-border md:hidden">
            {Array.from({ length: 3 }).map((_, j) => (
              <div key={j} className="flex items-center gap-3 px-4 py-2.5">
                <OhSkeleton className="aspect-[63/88] w-11 rounded-md" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <OhSkeleton className="h-4 w-3/4" />
                  <OhSkeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden grid-cols-4 gap-4 p-6 md:grid lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, j) => (
              <OhSkeleton key={j} className="aspect-[63/88]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
