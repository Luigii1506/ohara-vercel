"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { ClaimBadge } from "@/components/lists/claims/useListClaims";
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, CircleDot, DollarSign, LayoutGrid } from "lucide-react";
import {
  ActiveFilterChips,
  Button,
  EmptyState,
  FILTER_INPUT,
  FilterChoice,
  FilterPanel,
  FilterSection,
  FiltersButton,
  Price,
  SearchField,
  type ActiveFilterChip,
  useIsDesktopNow,
} from "@/components/oh";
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

/** «Ordenar por» del panel de filtros: cada orden con su dirección, como en /lists. */
const SORT_CHOICES: { value: `${SortKey}-${SortDir}`; label: string }[] = [
  { value: "price-desc", label: "Mayor precio" },
  { value: "price-asc", label: "Menor precio" },
  { value: "name-asc", label: "Nombre (A-Z)" },
  { value: "name-desc", label: "Nombre (Z-A)" },
  { value: "code-asc", label: "Código (A-Z)" },
  { value: "code-desc", label: "Código (Z-A)" },
  { value: "quantity-desc", label: "Más copias" },
  { value: "quantity-asc", label: "Menos copias" },
  { value: "position-asc", label: "Orden de la carpeta" },
  { value: "position-desc", label: "Orden de la carpeta (al revés)" },
];
const DEFAULT_SORT = "price-desc";

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "Todas",
  available: "Disponibles",
  sold: "Vendidas",
  missing: "Faltantes",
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
  // Escritorio = tabla, celular = tarjetas (solo una de las dos).
  const desktop = useIsDesktopNow();
  // Panel de filtros (el mismo de /lists): estado, precio y orden.
  const [showFilters, setShowFilters] = useState(false);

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

  const sortValue = `${sortKey}-${sortDir}`;
  const setSort = (value: string) => {
    const [key, dir] = value.split("-") as [SortKey, SortDir];
    setSortKey(key);
    setSortDir(dir);
  };
  const resetSort = () => setSort(DEFAULT_SORT);
  const priceFiltered = minPrice !== "" || maxPrice !== "";

  // Lo que cuenta el botón «Filtros» (lo del panel; el buscador va aparte, como en /lists).
  const panelFilterCount = (status !== "all" ? 1 : 0) + (priceFiltered ? 1 : 0) + (sortValue !== DEFAULT_SORT ? 1 : 0);
  const hasFilters = query.trim() !== "" || panelFilterCount > 0;

  const clearPanel = () => {
    setStatus("all");
    setMinPrice("");
    setMaxPrice("");
    resetSort();
  };
  const clearFilters = () => {
    setQuery("");
    clearPanel();
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(DEFAULT_DIR[key]);
    }
  };

  const sortChoices = SORT_CHOICES.filter((choice) => isOrdered || !choice.value.startsWith("position"));

  const statusOptions: { value: StatusFilter; label: string; count: number }[] = [
    { value: "all", label: STATUS_LABELS.all, count: counts.all },
    { value: "available", label: STATUS_LABELS.available, count: counts.available },
    ...(counts.sold > 0 || status === "sold"
      ? [{ value: "sold" as const, label: STATUS_LABELS.sold, count: counts.sold }]
      : []),
    ...(counts.missing > 0 || status === "missing"
      ? [{ value: "missing" as const, label: STATUS_LABELS.missing, count: counts.missing }]
      : []),
  ];

  const priceChipLabel =
    minPrice !== "" && maxPrice !== ""
      ? `Precio: ${minPrice} – ${maxPrice}`
      : minPrice !== ""
        ? `Precio: desde ${minPrice}`
        : `Precio: hasta ${maxPrice}`;

  const activeChips: ActiveFilterChip[] = [];
  if (query.trim() !== "")
    activeChips.push({
      key: "search",
      label: `Buscar: ${query.length > 20 ? `${query.slice(0, 20)}…` : query}`,
      onRemove: () => setQuery(""),
    });
  if (status !== "all")
    activeChips.push({ key: "status", label: STATUS_LABELS[status], onRemove: () => setStatus("all") });
  if (priceFiltered)
    activeChips.push({
      key: "price",
      label: priceChipLabel,
      onRemove: () => {
        setMinPrice("");
        setMaxPrice("");
      },
    });
  if (sortValue !== DEFAULT_SORT)
    activeChips.push({
      key: "sort",
      label: `Orden: ${SORT_CHOICES.find((choice) => choice.value === sortValue)?.label ?? sortValue}`,
      onRemove: resetSort,
    });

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

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {/* Header (solo fuera de la página de la carpeta: ahí el encabezado es de la carpeta) */}
      {embedded ? null : (
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2 border-b border-oh-border px-3 py-2.5 md:px-6">
          <button
            type="button"
            onClick={onBack}
            className="oh-press inline-flex h-11 items-center gap-1.5 rounded-oh-control px-3 text-sm font-semibold text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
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
              className="oh-press inline-flex h-11 items-center gap-1.5 rounded-oh-control bg-oh-primary px-4 text-sm font-semibold text-oh-on-primary hover:brightness-110"
            >
              <LayoutGrid className="h-4 w-4" aria-hidden />
              {exitLabel}
            </button>
          </div>
        </div>
      )}

      {/* Herramientas = las de /lists (dueño 2026-12-20: «estandarízalos, son hermosos»): buscador + «Filtros»
          (estado, precio y orden en el panel) y abajo lo que está filtrado con su ×. En celular, un solo renglón. */}
      <div className="flex flex-shrink-0 flex-col gap-3 px-3 pb-2 pt-2.5 md:px-6 md:pb-3 md:pt-3 lg:px-10">
        <div className="flex items-center gap-2">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            placeholder="Buscar nombre, código…"
            aria-label="Buscar cartas"
            wrapperClassName="min-w-0 flex-1 md:max-w-[26rem]"
          />
          <FiltersButton count={panelFilterCount} onClick={() => setShowFilters(true)} />
        </div>
        <ActiveFilterChips chips={activeChips} onClearAll={clearFilters} />
      </div>

      <FilterPanel
        open={showFilters}
        onOpenChange={setShowFilters}
        description="Elige qué cartas ver y en qué orden"
        onClear={clearPanel}
        canClear={panelFilterCount > 0}
        applyLabel={`Ver ${rows.length} ${rows.length === 1 ? "carta" : "cartas"}`}
      >
        <FilterSection icon={<CircleDot className="h-4 w-4" />} label="Estado">
          <FilterChoice options={statusOptions} value={status} onChange={setStatus} />
        </FilterSection>

        <FilterSection icon={<DollarSign className="h-4 w-4" />} label="Precio">
          <div className="flex items-center gap-2">
            <input
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              inputMode="decimal"
              type="number"
              min={0}
              placeholder="Mínimo"
              aria-label="Precio mínimo"
              className={`${FILTER_INPUT} font-oh-mono tabular-nums placeholder:font-oh-sans`}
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
              placeholder="Máximo"
              aria-label="Precio máximo"
              className={`${FILTER_INPUT} font-oh-mono tabular-nums placeholder:font-oh-sans`}
            />
          </div>
        </FilterSection>

        <FilterSection icon={<ArrowUpDown className="h-4 w-4" />} label="Ordenar por">
          <FilterChoice options={sortChoices} value={sortValue} onChange={setSort} />
        </FilterSection>
      </FilterPanel>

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
            {/* Escritorio: tabla. Solo se dibuja la forma de esta pantalla (antes iban las dos y CSS escondía una:
                el doble de filas con imagen al cambiar a «Lista»). */}
            {desktop ? (
            <div className="hidden overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs md:block">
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
            ) : (
            /* Celular: tarjetas apiladas */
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
                    className="oh-press oh-rise flex cursor-pointer items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-2.5 shadow-oh-xs"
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
            )}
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
