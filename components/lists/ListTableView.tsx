"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { ClaimBadge } from "@/components/lists/claims/useListClaims";
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, LayoutGrid, SlidersHorizontal } from "lucide-react";
import { Button, Chip, EmptyState, Price, SearchField } from "@/components/oh";
import { CardStatusBadges } from "@/components/lists/folder-view/CardStatusBadges";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import { Badge } from "@/components/oh";
import type { CardWithCollectionData } from "@/types";

/**
 * Modo lista/tabla de una lista o carpeta (/lists/[id]?view=table).
 * Buscar por nombre/código, filtrar por estado y rango de precio, y ordenar
 * (precio, nombre, código, cantidad, posición en la carpeta).
 * Escritorio: tabla de verdad. Celular: tarjetas apiladas (docs/DESIGN_NOIR_ORO.md §1).
 */

export interface TableListCard {
  id: number;
  quantity: number;
  page: number | null;
  row: number | null;
  column: number | null;
  isMissing?: boolean;
  isSold?: boolean;
  /** Vendiéndose / reservada / tuya / en tu carrito (carpeta de venta). */
  claimBadge?: ClaimBadge | null;
  /** Solo el dueño: vendida y todavía sin empacar. */
  toPack?: boolean;
  card: CardWithCollectionData;
}

type SortKey = "price" | "name" | "code" | "quantity" | "position";
type SortDir = "asc" | "desc";
type StatusFilter = "all" | "available" | "sold" | "missing";

type Props<T extends TableListCard> = {
  listName: string;
  isOrdered: boolean;
  cards: T[];
  /** Precio a mostrar (ya resuelve precio custom / vendido / campo de precio). */
  getPrice: (listCard: T) => number | null;
  /** Moneda de origen del precio de esa fila. */
  getCurrency: (listCard: T) => string | null | undefined;
  formatMoney: (value: number, currency?: string | null) => string;
  /** Lleva un precio a USD para sumar y ordenar (precios en distintas monedas). Sin él, se suman tal cual. */
  toUsd?: (price: number, currency?: string | null) => number;
  getTcgUrl: (card: CardWithCollectionData) => string | null;
  onCardClick: (card: CardWithCollectionData, listCard?: T) => void;
  onBack: () => void;
  /** Vuelve a la vista visual (carpeta o cuadrícula). */
  onExitTable: () => void;
  exitLabel: string;
  /** Botones extra del header (Listed Median, reporte, snapshots, importar…). */
  actions?: ReactNode;
  /** El valor total solo lo ven el dueño y admin (la vista pública lo oculta). */
  showTotal?: boolean;
  /** Dentro de la página de la carpeta: sin la barra de título (la carpeta ya trae su encabezado y sus vistas). */
  embedded?: boolean;
};

const SORT_LABELS: Record<SortKey, string> = {
  price: "Precio",
  name: "Nombre",
  code: "Código",
  quantity: "Cantidad",
  position: "Posición",
};

const DEFAULT_DIR: Record<SortKey, SortDir> = {
  price: "desc",
  name: "asc",
  code: "asc",
  quantity: "desc",
  position: "asc",
};

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const positionValue = (c: TableListCard) =>
  (c.page ?? 9999) * 1_000_000 + (c.row ?? 999) * 1000 + (c.column ?? 999);

const positionLabel = (c: TableListCard) => {
  if (c.page == null) return "—";
  const slot = c.row != null && c.column != null ? ` · F${c.row} C${c.column}` : "";
  return `Pág. ${c.page}${slot}`;
};

export default function ListTableView<T extends TableListCard>({
  listName,
  isOrdered,
  cards,
  getPrice,
  toUsd,
  getCurrency,
  formatMoney,
  getTcgUrl,
  onCardClick,
  onBack,
  onExitTable,
  exitLabel,
  actions,
  showTotal = false,
  embedded = false,
}: Props<T>) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("price");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  // Celular: el rango de precio se abre con su botón (en escritorio siempre se ve).
  const [showPrice, setShowPrice] = useState(false);

  const validCards = useMemo(
    () => cards.filter((c) => c?.card?.name && c?.card?.code),
    [cards]
  );

  const counts = useMemo(
    () => ({
      all: validCards.length,
      available: validCards.filter((c) => !c.isSold && !c.isMissing).length,
      sold: validCards.filter((c) => c.isSold).length,
      missing: validCards.filter((c) => c.isMissing).length,
    }),
    [validCards]
  );

  // Precio en USD para sumar y ordenar (un precio propio en pesos no se compara como dólares).
  const usdOf = (listCard: T, price: number) => (toUsd ? toUsd(price, getCurrency(listCard)) : price);

  const rows = useMemo(() => {
    const q = normalize(query.trim());
    const min = minPrice.trim() === "" ? null : Number(minPrice);
    const max = maxPrice.trim() === "" ? null : Number(maxPrice);

    const filtered = validCards
      .map((listCard) => ({ listCard, price: getPrice(listCard) }))
      .filter(({ listCard, price }) => {
        if (status === "available" && (listCard.isSold || listCard.isMissing)) return false;
        if (status === "sold" && !listCard.isSold) return false;
        if (status === "missing" && !listCard.isMissing) return false;
        if (q) {
          const haystack = normalize(
            `${listCard.card.name} ${listCard.card.code} ${listCard.card.rarity ?? ""}`
          );
          if (!q.split(/\s+/).every((term) => haystack.includes(term))) return false;
        }
        if (min !== null && Number.isFinite(min) && (price === null || price < min)) return false;
        if (max !== null && Number.isFinite(max) && (price === null || price > max)) return false;
        return true;
      });

    const dir = sortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      switch (sortKey) {
        case "price": {
          // Sin precio siempre al final, sin importar la dirección.
          if (a.price === null && b.price === null) return 0;
          if (a.price === null) return 1;
          if (b.price === null) return -1;
          return (usdOf(a.listCard, a.price) - usdOf(b.listCard, b.price)) * dir;
        }
        case "name":
          return a.listCard.card.name.localeCompare(b.listCard.card.name) * dir;
        case "code":
          return (
            a.listCard.card.code.localeCompare(b.listCard.card.code, undefined, {
              numeric: true,
            }) * dir
          );
        case "quantity":
          return ((a.listCard.quantity || 1) - (b.listCard.quantity || 1)) * dir;
        case "position":
          return (positionValue(a.listCard) - positionValue(b.listCard)) * dir;
      }
    });
    return filtered;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validCards, query, status, minPrice, maxPrice, sortKey, sortDir, getPrice, toUsd]);

  const summary = useMemo(() => {
    let total = 0;
    let units = 0;
    let currency: string | null | undefined = "USD";
    for (const { listCard, price } of rows) {
      const qty = listCard.quantity || 1;
      units += qty;
      if (price !== null) {
        if (toUsd) {
          total += usdOf(listCard, price) * qty;
        } else {
          total += price * qty;
          currency = getCurrency(listCard) || currency;
        }
      }
    }
    return { total, units, currency: toUsd ? "USD" : currency };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, getCurrency, toUsd]);

  const hasFilters =
    query.trim() !== "" || status !== "all" || minPrice !== "" || maxPrice !== "";

  const clearFilters = () => {
    setQuery("");
    setStatus("all");
    setMinPrice("");
    setMaxPrice("");
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(DEFAULT_DIR[key]);
    }
  };

  const sortOptions: SortKey[] = isOrdered
    ? ["price", "name", "code", "quantity", "position"]
    : ["price", "name", "code", "quantity"];

  const statusChips: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "Todas", count: counts.all },
    { key: "available", label: "Disponibles", count: counts.available },
    ...(counts.sold > 0 ? [{ key: "sold" as const, label: "Vendidas", count: counts.sold }] : []),
    ...(counts.missing > 0
      ? [{ key: "missing" as const, label: "Faltantes", count: counts.missing }]
      : []),
  ];

  const SortHeader = ({
    k,
    className = "",
    align = "left",
  }: {
    k: SortKey;
    className?: string;
    align?: "left" | "right" | "center";
  }) => {
    const active = sortKey === k;
    const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className={`px-3 py-3 font-semibold ${className}`} aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : undefined}>
        <button
          type="button"
          onClick={() => toggleSort(k)}
          className={`inline-flex items-center gap-1 uppercase tracking-[0.12em] hover:text-oh-ink ${
            active ? "text-oh-ink" : ""
          } ${align === "right" ? "flex-row-reverse" : ""}`}
        >
          {SORT_LABELS[k]}
          <Icon className={`h-3.5 w-3.5 ${active ? "text-oh-gold-ink" : "opacity-40"}`} aria-hidden />
        </button>
      </th>
    );
  };

  const statusBadge = (listCard: T) => <CardStatusBadges state={listCard} className="flex-row flex-wrap" />;

  const priceText = (listCard: T, price: number | null) =>
    price === null ? (
      <span className="text-xs text-oh-faint">Sin precio</span>
    ) : (
      <span
        className={`font-oh-mono font-semibold tabular-nums ${
          listCard.isSold ? "text-oh-subtle" : listCard.isMissing ? "text-oh-warn" : "text-oh-gold-ink"
        }`}
      >
        {formatMoney(price, getCurrency(listCard))}
      </span>
    );

  const tcgLink = (tcgUrl: string, small?: boolean) => (
    <a
      href={tcgUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title="Ver en TCGplayer"
      aria-label="Ver en TCGplayer"
      className={`oh-press inline-flex items-center justify-center rounded-full border border-oh-border bg-oh-surface hover:border-oh-ink/30 ${
        small ? "h-8 px-2" : "h-9 px-3"
      }`}
    >
      <TcgplayerLogo className={small ? "h-3 w-auto" : "h-3.5 w-auto"} />
    </a>
  );

  const priceFiltered = minPrice !== "" || maxPrice !== "";

  const priceInputs = (width: string) => (
    <>
      <input
        value={minPrice}
        onChange={(e) => setMinPrice(e.target.value)}
        inputMode="decimal"
        type="number"
        min={0}
        placeholder="Precio mín."
        aria-label="Precio mínimo"
        className={`${fieldClass} h-10 px-4 md:h-11 ${width} font-oh-mono tabular-nums placeholder:font-oh-sans`}
      />
      <span className="text-oh-faint" aria-hidden>
        –
      </span>
      <input
        value={maxPrice}
        onChange={(e) => setMaxPrice(e.target.value)}
        inputMode="decimal"
        type="number"
        min={0}
        placeholder="Precio máx."
        aria-label="Precio máximo"
        className={`${fieldClass} h-10 px-4 md:h-11 ${width} font-oh-mono tabular-nums placeholder:font-oh-sans`}
      />
    </>
  );

  const fieldClass =
    "rounded-full border border-oh-border bg-oh-surface text-base text-oh-ink outline-none placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30 md:text-sm";

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {/* Header (solo fuera de la página de la carpeta: ahí el encabezado es de la carpeta) */}
      {embedded ? null : (
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2 border-b border-oh-border px-3 py-2.5 md:px-6">
          <button
            type="button"
            onClick={onBack}
            className="oh-press inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Volver</span>
          </button>
          <h1 className="mr-auto min-w-0 truncate font-oh-display text-xl text-oh-ink md:text-2xl">{listName}</h1>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {actions}
            <button
              type="button"
              onClick={onExitTable}
              className="oh-press inline-flex h-11 items-center gap-1.5 rounded-full bg-oh-primary px-4 text-sm font-semibold text-oh-on-primary hover:brightness-110"
            >
              <LayoutGrid className="h-4 w-4" aria-hidden />
              {exitLabel}
            </button>
          </div>
        </div>
      )}

      {/* Herramientas: buscar, ordenar, precio, estado. En celular caben en 2 renglones (dueño 2026-12-20: «los
          filtros quitan mucho espacio»): buscar + orden + «Precio» (el rango se abre solo si lo pides) y las
          pastillas de estado en una fila que se desliza. */}
      <div className="flex flex-shrink-0 flex-col gap-2 px-3 pb-2 pt-2.5 md:gap-2.5 md:px-6 md:pb-3 md:pt-3 lg:px-10">
        <div className="flex items-center gap-1.5 md:flex-wrap md:gap-2">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            placeholder="Buscar nombre, código…"
            aria-label="Buscar cartas"
            wrapperClassName="h-10 min-w-0 flex-1 shadow-none md:h-11 md:min-w-[200px]"
            className="md:text-sm"
          />

          <div className="flex shrink-0 items-center gap-1.5">
            <select
              value={sortKey}
              onChange={(e) => {
                const key = e.target.value as SortKey;
                setSortKey(key);
                setSortDir(DEFAULT_DIR[key]);
              }}
              aria-label="Ordenar por"
              className={`${fieldClass} h-10 max-w-[7.5rem] px-3 font-semibold md:h-11 md:max-w-none md:px-4`}
            >
              {sortOptions.map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              className="oh-press inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-oh-border bg-oh-surface text-sm font-semibold text-oh-ink hover:border-oh-ink/30 md:h-11 md:w-auto md:px-4"
              title={sortDir === "desc" ? "De mayor a menor (cambiar)" : "De menor a mayor (cambiar)"}
              aria-label={sortDir === "desc" ? "Orden: de mayor a menor" : "Orden: de menor a mayor"}
            >
              {sortDir === "desc" ? <ArrowDown className="h-4 w-4" aria-hidden /> : <ArrowUp className="h-4 w-4" aria-hidden />}
              <span className="hidden md:inline">
                {sortKey === "price"
                  ? sortDir === "desc"
                    ? "Mayor a menor"
                    : "Menor a mayor"
                  : sortDir === "desc"
                    ? "Desc"
                    : "Asc"}
              </span>
            </button>
          </div>

          {/* Celular: el rango de precio va escondido detrás de este botón */}
          <button
            type="button"
            onClick={() => setShowPrice((v) => !v)}
            aria-expanded={showPrice}
            aria-label="Filtrar por precio"
            title="Filtrar por precio"
            className={`oh-press relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border md:hidden ${
              showPrice || priceFiltered
                ? "border-transparent bg-oh-gold-soft text-oh-gold-ink"
                : "border-oh-border bg-oh-surface text-oh-ink"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            {priceFiltered ? (
              <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-oh-gold" />
            ) : null}
          </button>

          <div className="hidden items-center gap-1.5 md:flex">{priceInputs("w-[7.5rem]")}</div>
        </div>

        {showPrice ? <div className="flex items-center gap-1.5 md:hidden">{priceInputs("min-w-0 flex-1")}</div> : null}

        <div className="oh-scroll-x -mx-3 flex items-center gap-1.5 px-3 md:mx-0 md:flex-wrap md:gap-2 md:px-0">
          {statusChips.map((chip) => (
            <Chip
              key={chip.key}
              active={status === chip.key}
              onClick={() => setStatus(chip.key)}
              className="h-8 px-3 text-[13px] md:h-10 md:px-4 md:text-sm"
            >
              {chip.label}
              <span className="font-oh-mono text-xs tabular-nums opacity-70">{chip.count}</span>
            </Chip>
          ))}
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="oh-press h-8 shrink-0 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold text-oh-subtle underline-offset-4 hover:text-oh-ink hover:underline md:h-10 md:px-3 md:text-sm"
            >
              Limpiar
            </button>
          ) : null}
        </div>
      </div>

      {/* Resultados */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 md:px-6 lg:px-10">
        {rows.length === 0 ? (
          <EmptyState
            title={validCards.length === 0 ? "Lista vacía" : "Ninguna carta coincide"}
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              ) : undefined
            }
            className="h-full justify-center"
          />
        ) : (
          <>
            {/* Escritorio: tabla */}
            <div className="hidden overflow-hidden rounded-2xl border border-oh-border bg-oh-surface shadow-oh-xs md:block">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 border-b border-oh-border bg-oh-muted/80 text-left text-[11px] uppercase tracking-[0.12em] text-oh-subtle backdrop-blur">
                  <tr>
                    <th className="w-24 px-3 py-3" />
                    <SortHeader k="name" />
                    <SortHeader k="code" />
                    <th className="px-3 py-3 font-semibold">Rareza</th>
                    {isOrdered ? <SortHeader k="position" /> : null}
                    <SortHeader k="quantity" className="text-center" align="center" />
                    <SortHeader k="price" className="text-right" align="right" />
                    <th className="px-3 py-3 text-right font-semibold">Total</th>
                    <th className="w-12 px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-oh-border">
                  {rows.map(({ listCard, price }) => {
                    const qty = listCard.quantity || 1;
                    const tcgUrl = listCard.isSold ? null : getTcgUrl(listCard.card);
                    return (
                      <tr
                        key={listCard.id}
                        onClick={() => onCardClick(listCard.card, listCard)}
                        className="group cursor-pointer transition-colors hover:bg-oh-muted/60"
                      >
                        <td className="px-3 py-2.5">
                          <span className="oh-sheen block w-20 rounded-[8px]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={listCard.card.src}
                              alt={listCard.card.name}
                              loading="lazy"
                              className={`h-28 w-20 rounded-[8px] object-cover shadow-oh-xs ${
                                listCard.isSold ? "opacity-45 grayscale" : ""
                              } ${listCard.isSold && listCard.toPack ? "ring-2 ring-oh-warn" : ""}`}
                            />
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-col items-start gap-1.5">
                            <span className="font-semibold text-oh-ink">{listCard.card.name}</span>
                            {statusBadge(listCard)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-oh-mono text-xs text-oh-subtle">{listCard.card.code}</td>
                        <td className="px-3 py-2.5 text-xs font-semibold text-oh-subtle">{listCard.card.rarity || "—"}</td>
                        {isOrdered ? (
                          <td className="whitespace-nowrap px-3 py-2.5 font-oh-mono text-xs text-oh-subtle">
                            {positionLabel(listCard)}
                          </td>
                        ) : null}
                        <td className="px-3 py-2.5 text-center font-oh-mono tabular-nums text-oh-ink">{qty}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">{priceText(listCard, price)}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-oh-mono tabular-nums text-oh-subtle">
                          {price !== null && qty > 1
                            ? formatMoney(price * qty, getCurrency(listCard))
                            : price !== null
                              ? formatMoney(price, getCurrency(listCard))
                              : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right">{tcgUrl ? tcgLink(tcgUrl) : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Celular: tarjetas apiladas */}
            <div className="flex flex-col gap-2 md:hidden">
              {rows.map(({ listCard, price }, index) => {
                const qty = listCard.quantity || 1;
                const tcgUrl = listCard.isSold ? null : getTcgUrl(listCard.card);
                return (
                  <div
                    key={listCard.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onCardClick(listCard.card, listCard)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") onCardClick(listCard.card, listCard);
                    }}
                    className="oh-press oh-rise flex cursor-pointer items-center gap-3 rounded-2xl border border-oh-border bg-oh-surface p-2.5 shadow-oh-xs"
                    style={{ "--i": index } as React.CSSProperties}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={listCard.card.src}
                      alt={listCard.card.name}
                      loading="lazy"
                      className={`h-[104px] w-[74px] shrink-0 rounded-[8px] object-cover ${
                        listCard.isSold ? "opacity-45 grayscale" : ""
                      } ${listCard.isSold && listCard.toPack ? "ring-2 ring-oh-warn" : ""}`}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-oh-ink">{listCard.card.name}</span>
                      <span className="font-oh-mono text-xs text-oh-subtle">
                        {listCard.card.code}
                        {listCard.card.rarity ? ` · ${listCard.card.rarity}` : ""}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {statusBadge(listCard)}
                        {isOrdered && listCard.page != null ? (
                          <span className="font-oh-mono text-[11px] text-oh-subtle">{positionLabel(listCard)}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-sm">{priceText(listCard, price)}</span>
                      {qty > 1 ? <span className="font-oh-mono text-xs font-semibold text-oh-subtle">×{qty}</span> : null}
                      {tcgUrl ? tcgLink(tcgUrl, true) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Resumen de lo filtrado */}
      <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-oh-border bg-oh-surface/90 px-4 py-2.5 text-sm backdrop-blur md:px-6 lg:px-10">
        <span className="text-oh-subtle">
          <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">{rows.length}</span>
          {rows.length !== validCards.length ? ` de ${validCards.length}` : ""} cartas
          {summary.units !== rows.length ? ` · ${summary.units} unidades` : ""}
        </span>
        {showTotal ? (
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[11px] uppercase tracking-[0.14em] text-oh-subtle">
              {hasFilters ? "Valor filtrado" : "Valor total"}
            </span>
            <Price className="text-base">{formatMoney(summary.total, summary.currency)}</Price>
          </span>
        ) : null}
      </div>
    </div>
  );
}
