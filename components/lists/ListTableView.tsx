"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ClaimChip } from "@/components/lists/claims/ClaimBadge";
import type { ClaimBadge } from "@/components/lists/claims/useListClaims";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  LayoutGrid,
  Search,
  X,
} from "lucide-react";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import type { CardWithCollectionData } from "@/types";

/**
 * Modo lista/tabla de una lista o carpeta (/lists/[id]?view=table).
 * Buscar por nombre/código, filtrar por estado y rango de precio, y ordenar
 * (precio, nombre, código, cantidad, posición en la carpeta).
 * Escritorio: tabla. Móvil: filas compactas.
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
}: Props<T>) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("price");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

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
      <th className={`px-3 py-2.5 font-semibold ${className}`}>
        <button
          type="button"
          onClick={() => toggleSort(k)}
          className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-slate-900 ${
            active ? "text-slate-900" : ""
          } ${align === "right" ? "flex-row-reverse" : ""}`}
        >
          {SORT_LABELS[k]}
          <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} />
        </button>
      </th>
    );
  };

  const statusBadge = (listCard: T) =>
    listCard.isSold && listCard.toPack ? (
      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950">
        Vendida · Por empacar
      </span>
    ) : listCard.isSold ? (
      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
        Vendida
      </span>
    ) : listCard.isMissing ? (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
        Faltante
      </span>
    ) : listCard.claimBadge ? (
      <ClaimChip badge={listCard.claimBadge} />
    ) : null;

  const priceText = (listCard: T, price: number | null) =>
    price === null ? (
      <span className="text-xs text-slate-400">Sin precio</span>
    ) : (
      <span
        className={`font-bold tabular-nums ${
          listCard.isSold
            ? "text-slate-500"
            : listCard.isMissing
              ? "text-amber-600"
              : "text-emerald-600"
        }`}
      >
        {formatMoney(price, getCurrency(listCard))}
      </span>
    );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-slate-200 bg-white/90 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Volver</span>
          </button>
          <h1 className="mr-auto min-w-0 truncate text-base font-bold text-slate-900 sm:text-lg">
            {listName}
          </h1>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {actions}
            <button
              type="button"
              onClick={onExitTable}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <LayoutGrid className="h-4 w-4" />
              {exitLabel}
            </button>
          </div>
        </div>

        {/* Herramientas: buscar, ordenar, precio, estado */}
        <div className="flex flex-col gap-2 px-3 pb-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, código o rareza…"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm outline-none focus:border-slate-400"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={sortKey}
                onChange={(e) => {
                  const key = e.target.value as SortKey;
                  setSortKey(key);
                  setSortDir(DEFAULT_DIR[key]);
                }}
                aria-label="Ordenar por"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-slate-400"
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
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                title="Cambiar dirección"
              >
                {sortDir === "desc" ? (
                  <ArrowDown className="h-4 w-4" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
                {sortKey === "price"
                  ? sortDir === "desc"
                    ? "Mayor a menor"
                    : "Menor a mayor"
                  : sortDir === "desc"
                    ? "Desc"
                    : "Asc"}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                inputMode="decimal"
                type="number"
                min={0}
                placeholder="Precio mín."
                aria-label="Precio mínimo"
                className="h-10 w-28 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
              />
              <span className="text-slate-400">–</span>
              <input
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                inputMode="decimal"
                type="number"
                min={0}
                placeholder="Precio máx."
                aria-label="Precio máximo"
                className="h-10 w-28 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {statusChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setStatus(chip.key)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                  status === chip.key
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {chip.label}
                <span
                  className={`tabular-nums ${status === chip.key ? "text-white/70" : "text-slate-400"}`}
                >
                  {chip.count}
                </span>
              </button>
            ))}
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-1 text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
              >
                Limpiar filtros
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Resultados */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-6">
        {rows.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-base font-semibold text-slate-700">
              {validCards.length === 0 ? "Lista vacía" : "Ninguna carta coincide"}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm font-semibold text-slate-500 underline hover:text-slate-900"
              >
                Limpiar filtros
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Escritorio: tabla */}
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-24 px-3 py-2.5" />
                    <SortHeader k="name" />
                    <SortHeader k="code" />
                    <th className="px-3 py-2.5 font-semibold">Rareza</th>
                    {isOrdered ? <SortHeader k="position" /> : null}
                    <SortHeader k="quantity" className="text-center" align="center" />
                    <SortHeader k="price" className="text-right" align="right" />
                    <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                    <th className="w-12 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(({ listCard, price }) => {
                    const qty = listCard.quantity || 1;
                    const tcgUrl = listCard.isSold ? null : getTcgUrl(listCard.card);
                    return (
                      <tr
                        key={listCard.id}
                        onClick={() => onCardClick(listCard.card, listCard)}
                        className="cursor-pointer transition hover:bg-slate-50"
                      >
                        <td className="px-3 py-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={listCard.card.src}
                            alt={listCard.card.name}
                            loading="lazy"
                            className={`h-28 w-20 rounded-lg object-cover shadow-sm ${
                              listCard.isSold ? "opacity-50 grayscale" : ""
                            }`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-semibold text-slate-900">
                              {listCard.card.name}
                            </span>
                            {statusBadge(listCard)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-600">
                          {listCard.card.code}
                        </td>
                        <td className="px-3 py-2 text-xs font-semibold text-slate-600">
                          {listCard.card.rarity || "—"}
                        </td>
                        {isOrdered ? (
                          <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">
                            {positionLabel(listCard)}
                          </td>
                        ) : null}
                        <td className="px-3 py-2 text-center tabular-nums text-slate-700">
                          {qty}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {priceText(listCard, price)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600">
                          {price !== null && qty > 1
                            ? formatMoney(price * qty, getCurrency(listCard))
                            : price !== null
                              ? formatMoney(price, getCurrency(listCard))
                              : "—"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {tcgUrl ? (
                            <a
                              href={tcgUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Ver en TCGplayer"
                              className="inline-flex h-8 items-center rounded-md border border-orange-200 bg-orange-50 px-2 hover:bg-orange-100"
                            >
                              <TcgplayerLogo className="h-3.5 w-auto" />
                            </a>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Móvil: filas compactas */}
            <div className="flex flex-col gap-2 md:hidden">
              {rows.map(({ listCard, price }) => {
                const qty = listCard.quantity || 1;
                const tcgUrl = listCard.isSold ? null : getTcgUrl(listCard.card);
                return (
                  <div
                    key={listCard.id}
                    onClick={() => onCardClick(listCard.card, listCard)}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white p-2 shadow-sm active:bg-slate-50"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={listCard.card.src}
                      alt={listCard.card.name}
                      loading="lazy"
                      className={`h-32 w-24 shrink-0 rounded-lg object-cover shadow-sm ${
                        listCard.isSold ? "opacity-50 grayscale" : ""
                      }`}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {listCard.card.name}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {listCard.card.code}
                        {listCard.card.rarity ? ` · ${listCard.card.rarity}` : ""}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {statusBadge(listCard)}
                        {isOrdered && listCard.page != null ? (
                          <span className="text-[11px] text-slate-400">
                            {positionLabel(listCard)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm">{priceText(listCard, price)}</span>
                      {qty > 1 ? (
                        <span className="text-[11px] font-semibold text-slate-500">×{qty}</span>
                      ) : null}
                      {tcgUrl ? (
                        <a
                          href={tcgUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Ver en TCGplayer"
                          className="inline-flex h-7 items-center rounded-md border border-orange-200 bg-orange-50 px-1.5"
                        >
                          <TcgplayerLogo className="h-3 w-auto" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Resumen de lo filtrado */}
      <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-sm sm:px-6">
        <span className="text-slate-500">
          <span className="font-semibold text-slate-900 tabular-nums">{rows.length}</span>
          {rows.length !== validCards.length ? ` de ${validCards.length}` : ""} cartas
          {summary.units !== rows.length ? ` · ${summary.units} unidades` : ""}
        </span>
        {showTotal ? (
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[11px] uppercase tracking-wide text-slate-400">
              {hasFilters ? "Valor filtrado" : "Valor total"}
            </span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatMoney(summary.total, summary.currency)}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
