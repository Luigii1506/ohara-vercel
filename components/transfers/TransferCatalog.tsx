"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Layers, Loader2, Minus, Plus, Search, ZoomIn } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import {
  ActiveFilterChips,
  CardFiltersPanel,
  CardQuickFilters,
  DisplayTitle,
  FilterSection,
  FilterToggle,
  SearchFilterBar,
  SortButton,
  cardFilterChips,
  clearCardFilters,
  useCardQuick,
  countCardFilters,
  type ActiveFilterChip,
  type CardFilterValues,
} from "@/components/oh";
import { cn } from "@/lib/utils";
import { usePaginatedCards, useCardsCount } from "@/hooks/useCards";
import { useRegion } from "@/components/region/RegionProvider";
import { sortByCollectionOrder } from "@/lib/cards/sort";
import type { CardsFilters } from "@/lib/cards/types";
import type { CardWithCollectionData } from "@/types";
import { TRANSFER_MAX_QTY } from "@/lib/transfers/types";

/**
 * Catálogo completo de /card-list con todos sus filtros (mismo patrón que
 * Proxies): base + alternas como cartas sueltas. Tocar una la agrega al
 * intercambio; con ± se cambia cuántas. Noir & Oro: 3 columnas en celular, 3–5 en escritorio (con el panel
 * del intercambio a la derecha); filtros y orden = el panel estándar (`CardFiltersPanel`).
 */

export type CatalogTile = { id: number; code: string; name: string; src: string; rarity: string | null; alternateArt: string | null };

const PAGE_SIZE = 60;

type SortOption = { value: string; label: string; description: string };

const SORT_OPTIONS: SortOption[] = [
  { value: "", label: "Como la colección", description: "OP → EB → ST → promos" },
  { value: "code_asc", label: "Código ↑", description: "OP01-001 → …" },
  { value: "code_desc", label: "Código ↓", description: "… → OP01-001" },
  { value: "name_asc", label: "Nombre A-Z", description: "Por nombre" },
  { value: "name_desc", label: "Nombre Z-A", description: "Por nombre, al revés" },
];

const setsOf = (value: string | null | undefined) =>
  (value ?? "")
    .split(",")
    .map((code) => code.trim().toLowerCase())
    .filter(Boolean);

function toTile(card: CardWithCollectionData, base: CardWithCollectionData): CatalogTile {
  return {
    id: Number(card.id),
    code: card.code || base.code,
    name: card.name || base.name,
    src: card.src,
    rarity: (card.rarity as string | null) ?? null,
    alternateArt: (card.alternateArt as string | null) ?? null,
  };
}

export default function TransferCatalog({
  selected,
  onAdd,
  onSetQty,
}: {
  selected: Map<number, { tile: CatalogTile; quantity: number }>;
  onAdd: (tile: CatalogTile) => void;
  onSetQty: (id: number, quantity: number) => void;
}) {
  const { region } = useRegion();
  const [search, setSearch] = useState("");
  const cardQuick = useCardQuick();
  const [debounced, setDebounced] = useState("");
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSets, setSelectedSets] = useState<string[]>([]);
  const [selectedRarities, setSelectedRarities] = useState<string[]>([]);
  const [selectedCosts, setSelectedCosts] = useState<string[]>([]);
  const [selectedPower, setSelectedPower] = useState<string[]>([]);
  const [selectedAttributes, setSelectedAttributes] = useState<string[]>([]);
  const [selectedAltArts, setSelectedAltArts] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedEffects, setSelectedEffects] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [selectedCounter, setSelectedCounter] = useState("");
  const [selectedTrigger, setSelectedTrigger] = useState("");
  const [selectedSort, setSelectedSort] = useState("");
  const [baseOnly, setBaseOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [zoom, setZoom] = useState<CatalogTile | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(id);
  }, [search]);

  const filters = useMemo<CardsFilters>(() => {
    const sortBy = selectedSort ? (selectedSort as CardsFilters["sortBy"]) : undefined;
    return {
      search: debounced || undefined,
      sets: selectedSets.length ? selectedSets : undefined,
      setCodes: selectedCodes.length ? selectedCodes : undefined,
      colors: selectedColors.length ? selectedColors : undefined,
      rarities: selectedRarities.length ? selectedRarities : undefined,
      categories: selectedCategories.length ? selectedCategories : undefined,
      excludeCategories: sortBy && !selectedCategories.length ? ["DON"] : undefined,
      costs: selectedCosts.length ? selectedCosts : undefined,
      power: selectedPower.length ? selectedPower : undefined,
      attributes: selectedAttributes.length ? selectedAttributes : undefined,
      types: selectedTypes.length ? selectedTypes : undefined,
      effects: selectedEffects.length ? selectedEffects : undefined,
      altArts: selectedAltArts.length ? selectedAltArts : undefined,
      counter: selectedCounter && selectedCounter !== "No counter" ? selectedCounter : undefined,
      trigger: selectedTrigger && selectedTrigger !== "No trigger" ? selectedTrigger : undefined,
      region,
      sortBy,
      baseOnly: baseOnly || undefined,
    };
  }, [
    debounced,
    selectedSets,
    selectedCodes,
    selectedColors,
    selectedRarities,
    selectedCategories,
    selectedCosts,
    selectedPower,
    selectedAttributes,
    selectedTypes,
    selectedEffects,
    selectedAltArts,
    selectedCounter,
    selectedTrigger,
    selectedSort,
    baseOnly,
    region,
  ]);

  const { cards, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isFetching } = usePaginatedCards(filters, {
    limit: PAGE_SIZE,
  });
  const { data: countData } = useCardsCount(filters);

  const tiles = useMemo(() => {
    const sets = selectedSets.map((value) => value.toLowerCase());
    const matches = (card: CardWithCollectionData) => {
      if (sets.length && !setsOf(card.setCode).some((code) => sets.includes(code))) return false;
      if (selectedAltArts.length) return selectedAltArts.includes((card.alternateArt as string) ?? "");
      return true;
    };
    const base = selectedSort ? cards : [...cards].sort(sortByCollectionOrder);
    const out: CatalogTile[] = [];
    for (const card of base) {
      if (matches(card)) out.push(toTile(card, card));
      if (baseOnly) continue;
      for (const alt of card.alternates ?? []) if (matches(alt)) out.push(toTile(alt, card));
    }
    return out;
  }, [cards, selectedSets, selectedAltArts, selectedSort, baseOnly]);

  // Más cartas al llegar al final (la página es la que hace scroll).
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "900px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, tiles.length]);

  // Filtros estándar (los mismos de /card-list y /proxies).
  const filterValues: CardFilterValues = {
    selectedColors,
    setSelectedColors,
    selectedRarities,
    setSelectedRarities,
    selectedCategories,
    setSelectedCategories,
    selectedCounter,
    setSelectedCounter,
    selectedTrigger,
    setSelectedTrigger,
    selectedEffects,
    setSelectedEffects,
    selectedTypes,
    setSelectedTypes,
    selectedSets,
    setSelectedSets,
    selectedCosts,
    setSelectedCosts,
    selectedPower,
    setSelectedPower,
    selectedAttributes,
    setSelectedAttributes,
    selectedAltArts,
    setSelectedAltArts,
    selectedCodes,
    setSelectedCodes,
  };
  // El orden tiene su botón (no es filtro); código, color y rareza van a la vista (`CardQuickFilters`).
  const activeChips: ActiveFilterChip[] = [
    ...(baseOnly ? [{ key: "base", label: "Solo cartas base", onRemove: () => setBaseOnly(false) }] : []),
    ...cardFilterChips(filterValues, cardQuick),
  ];
  const activeCount = countCardFilters(filterValues, cardQuick) + (baseOnly ? 1 : 0);
  const anyFilter = countCardFilters(filterValues) > 0 || baseOnly;
  const clearEverything = () => {
    clearCardFilters(filterValues);
    setBaseOnly(false);
  };

  const total = countData;

  return (
    <section className="flex min-w-0 flex-col gap-3">
      {/* Buscador + Filtros (la misma barra de /lists) y lo filtrado; se queda arriba al bajar. Fondo sólido. */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-col gap-3 border-b border-oh-border bg-oh-bg px-4 py-3 md:mx-0 md:px-0">
        <SearchFilterBar
          value={search}
          onChange={setSearch}
          placeholder="Busca por nombre, código o efecto…"
          count={activeCount}
          onOpenFilters={() => setFiltersOpen(true)}
          sort={
            <SortButton
              className="hidden md:inline-flex"
              options={SORT_OPTIONS.map((option) => ({ value: option.value || "default", label: option.label }))}
              value={selectedSort || "default"}
              defaultValue="default"
              onChange={(value) => setSelectedSort(value === "default" ? "" : value)}
            />
          }
        />
        <CardQuickFilters
          filters={filterValues}
          canClear={anyFilter}
          onClearAll={clearEverything}
          sort={
            <SortButton
              chip
              options={SORT_OPTIONS.map((option) => ({ value: option.value || "default", label: option.label }))}
              value={selectedSort || "default"}
              defaultValue="default"
              onChange={(value) => setSelectedSort(value === "default" ? "" : value)}
            />
          }
        />
        <ActiveFilterChips chips={activeChips} onClearAll={clearEverything} hideClear />
        <p className="text-[13px] text-oh-subtle">
          {typeof total === "number" ? (
            <span className="tabular-nums">{total.toLocaleString("es-MX")} cartas</span>
          ) : (
            "Cargando cartas…"
          )}
          {isFetching && !isLoading ? <Loader2 className="ml-1.5 inline h-3 w-3 animate-spin" aria-hidden /> : null}
        </p>
      </div>

      {isLoading && !tiles.length ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-3 md:gap-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 15 }).map((_, index) => (
            <div key={index} className="oh-skeleton aspect-[63/88] rounded-[10px]" aria-hidden />
          ))}
        </div>
      ) : !tiles.length ? (
        <div className="oh-rise flex flex-col items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface px-6 py-14 text-center shadow-oh-xs">
          <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
            <Search className="h-6 w-6" />
          </span>
          <DisplayTitle as="h3" className="text-2xl">
            No hay cartas con esos filtros
          </DisplayTitle>
          <p className="block text-[15px] text-oh-subtle">Prueba con otro nombre o quita algún filtro.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-3 md:gap-3 lg:grid-cols-4 xl:grid-cols-5">
          {tiles.map((tile, index) => {
            const picked = selected.get(tile.id);
            return (
              <div key={`${tile.id}-${index}`} className="group relative">
                <button
                  type="button"
                  onClick={() => onAdd(tile)}
                  className={cn(
                    "oh-press block w-full overflow-hidden rounded-[10px] outline-none transition-[transform,box-shadow] focus-visible:ring-2 focus-visible:ring-oh-gold",
                    picked
                      ? "ring-[3px] ring-oh-gold ring-offset-2 ring-offset-oh-bg"
                      : "ring-1 ring-oh-border [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-oh-card",
                  )}
                  aria-label={`Agregar ${tile.name} ${tile.code}`}
                >
                  <LazyImage
                    src={tile.src}
                    fallbackSrc="/assets/images/backcard.webp"
                    alt={tile.name}
                    priority={index < 12}
                    size="small"
                    className="w-full"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(tile)}
                  className="oh-press absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-oh-raised/85 text-oh-ink shadow-oh-xs backdrop-blur-sm outline-none hover:bg-oh-raised focus-visible:ring-2 focus-visible:ring-oh-gold"
                  aria-label="Ver en grande"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden />
                </button>
                {picked ? (
                  <div className="oh-fade absolute inset-x-1 bottom-7 flex items-center justify-between rounded-full bg-oh-gold p-0.5 text-oh-on-gold shadow-oh-card">
                    <button
                      type="button"
                      onClick={() => onSetQty(tile.id, picked.quantity - 1)}
                      className="oh-press grid h-8 w-8 place-items-center rounded-full hover:bg-oh-on-gold/10"
                      aria-label="Una menos"
                    >
                      <Minus className="h-4 w-4" aria-hidden />
                    </button>
                    <span className="font-oh-mono text-sm font-semibold tabular-nums">{picked.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onSetQty(tile.id, Math.min(TRANSFER_MAX_QTY, picked.quantity + 1))}
                      className="oh-press grid h-8 w-8 place-items-center rounded-full hover:bg-oh-on-gold/10"
                      aria-label="Una más"
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                ) : null}
                <p className="mt-1.5 block truncate px-0.5 text-[11px] text-oh-subtle">
                  <span className="font-oh-mono tabular-nums">{tile.code}</span>
                  {tile.alternateArt ? <span className="text-oh-gold-ink"> · {tile.alternateArt}</span> : null}
                </p>
              </div>
            );
          })}
        </div>
      )}
      <div ref={sentinel} className="flex h-16 items-center justify-center">
        {isFetchingNextPage ? <Loader2 className="h-5 w-5 animate-spin text-oh-subtle" /> : null}
      </div>

      <CardFiltersPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={filterValues}
        totalResults={typeof total === "number" ? total : undefined}
        extraCount={baseOnly ? 1 : 0}
        onClearExtra={() => setBaseOnly(false)}
        quick={cardQuick}
        before={
          <>
            <FilterSection icon={<Layers className="h-4 w-4" />} label="Mostrar">
              <FilterToggle
                checked={baseOnly}
                onChange={setBaseOnly}
                label="Solo cartas base"
                hint="Esconde las alternas: solo la versión normal de cada carta"
              />
            </FilterSection>
          </>
        }
      />

      {zoom ? (
        <div
          className="oh-fade fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-6 font-oh-sans backdrop-blur-sm"
          onClick={() => setZoom(null)}
          role="dialog"
          aria-modal="true"
          aria-label={zoom.name}
        >
          <div className="flex max-h-full w-full max-w-sm flex-col items-center gap-4" onClick={(event) => event.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoom.src}
              alt={zoom.name}
              className="max-h-[65vh] w-auto rounded-oh-card object-contain shadow-oh-pop animate-in zoom-in-95 fade-in duration-200 motion-reduce:animate-none"
            />
            <div className="flex flex-col items-center gap-1 text-center text-white">
              <p className="block font-oh-display text-2xl leading-tight">{zoom.name}</p>
              <p className="block text-sm text-white/70">
                <span className="font-oh-mono tabular-nums">{zoom.code}</span>
                {zoom.alternateArt ? ` · ${zoom.alternateArt}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onAdd(zoom);
                  setZoom(null);
                }}
                className="oh-press inline-flex h-12 items-center gap-2 rounded-oh-control bg-oh-gold px-6 text-[15px] font-semibold text-oh-on-gold outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                {selected.has(zoom.id) ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
                {selected.has(zoom.id) ? "Una más" : "Agregar"}
              </button>
              <button
                type="button"
                onClick={() => setZoom(null)}
                className="oh-press inline-flex h-12 items-center rounded-oh-control border border-white/25 bg-white/10 px-6 text-[15px] font-semibold text-white outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-oh-gold"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
