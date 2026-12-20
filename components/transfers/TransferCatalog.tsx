"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Check, ChevronDown, Layers, Loader2, Minus, Plus, Search, SlidersHorizontal, X, ZoomIn } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import FiltersSidebar from "@/components/FiltersSidebar";
import { ShopSheet, display } from "@/components/shop/kit";
import { usePaginatedCards, useCardsCount } from "@/hooks/useCards";
import { useRegion } from "@/components/region/RegionProvider";
import { sortByCollectionOrder } from "@/lib/cards/sort";
import type { CardsFilters } from "@/lib/cards/types";
import type { CardWithCollectionData } from "@/types";
import { TRANSFER_MAX_QTY } from "@/lib/transfers/types";

/**
 * Catálogo completo de /card-list con todos sus filtros (mismo patrón que
 * Proxies): base + alternas como cartas sueltas. Tocar una la agrega al
 * intercambio; con ± se cambia cuántas.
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
  const [sortOpen, setSortOpen] = useState(false);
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

  const totalFilters =
    selectedColors.length +
    selectedRarities.length +
    selectedCategories.length +
    (selectedCounter ? 1 : 0) +
    (selectedTrigger ? 1 : 0) +
    selectedEffects.length +
    selectedTypes.length +
    selectedSets.length +
    selectedCosts.length +
    selectedPower.length +
    selectedAttributes.length +
    selectedCodes.length +
    selectedAltArts.length;

  const sortLabel = SORT_OPTIONS.find((option) => option.value === selectedSort)?.label ?? "Orden";

  const clearFilters = () => {
    setSelectedColors([]);
    setSelectedRarities([]);
    setSelectedCategories([]);
    setSelectedCounter("");
    setSelectedTrigger("");
    setSelectedEffects([]);
    setSelectedTypes([]);
    setSelectedSets([]);
    setSelectedCosts([]);
    setSelectedPower([]);
    setSelectedAttributes([]);
    setSelectedCodes([]);
    setSelectedAltArts([]);
  };

  const total = countData;

  return (
    <section className="flex min-w-0 flex-col gap-3">
      {/* Buscar + filtros: se quedan arriba al bajar */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-col gap-2 border-b border-oh-border bg-oh-bg/90 px-4 pb-3 pt-3 backdrop-blur sm:-mx-8 sm:px-8 lg:mx-0 lg:rounded-2xl lg:border lg:border-oh-border lg:bg-oh-surface/95 lg:px-3">
        <div className="flex items-center gap-2 rounded-full border border-oh-border bg-oh-surface px-4 ring-2 ring-transparent transition focus-within:border-oh-gold focus-within:ring-oh-gold/30">
          <Search className="h-4 w-4 shrink-0 text-oh-subtle" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Busca por nombre, código o efecto…"
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] font-bold text-oh-ink placeholder:font-semibold placeholder:text-oh-subtle focus:outline-none"
            enterKeyHint="search"
          />
          {search ? (
            <button type="button" onClick={() => setSearch("")} className="rounded-full p-1 text-oh-subtle hover:text-oh-ink" aria-label="Borrar búsqueda">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={`shop-press inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-black transition ${
              totalFilters ? "bg-oh-gold-soft text-oh-gold-ink" : "border border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filtros
            {totalFilters ? (
              <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-oh-primary px-1.5 text-[11px] font-black text-oh-on-primary">
                {totalFilters}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setBaseOnly(!baseOnly)}
            aria-pressed={!baseOnly}
            className={`shop-press inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-black transition ${
              baseOnly ? "border border-oh-border bg-oh-surface text-oh-subtle hover:border-oh-ink/30" : "border border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
            }`}
            title={baseOnly ? "Solo se ven las versiones normales" : "Se ven normales y alternas"}
          >
            <Layers className="h-4 w-4" />
            {baseOnly ? "Solo normales" : "Con alternas"}
          </button>
          <button
            type="button"
            onClick={() => setSortOpen(true)}
            className="shop-press ml-auto inline-flex h-10 min-w-0 items-center gap-1.5 rounded-xl border border-oh-border bg-oh-surface px-3 text-sm font-black text-oh-ink transition hover:border-oh-ink/30"
          >
            <ArrowUpDown className="h-4 w-4 shrink-0" />
            <span className="hidden truncate sm:inline">{sortLabel}</span>
            <span className="sm:hidden">Orden</span>
            <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
          </button>
        </div>
        <p className="block text-xs font-bold text-oh-subtle">
          {typeof total === "number" ? `${total.toLocaleString("es-MX")} cartas` : "Cargando cartas…"}
          {isFetching && !isLoading ? <Loader2 className="ml-1.5 inline h-3 w-3 animate-spin" /> : null}
        </p>
      </div>

      {isLoading && !tiles.length ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 15 }).map((_, index) => (
            <div key={index} className="shop-shimmer aspect-[63/88] rounded-xl" />
          ))}
        </div>
      ) : !tiles.length ? (
        <div className="rounded-2xl border border-oh-border bg-oh-surface px-6 py-14 text-center">
          <p className="text-4xl" aria-hidden>🔎</p>
          <p className="block mt-2 text-base font-black text-oh-ink">No hay cartas con esos filtros</p>
          <p className="block mt-1 text-sm font-bold text-oh-subtle">Prueba con otro nombre o quita algún filtro.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
          {tiles.map((tile, index) => {
            const picked = selected.get(tile.id);
            return (
              <div key={`${tile.id}-${index}`} className="group relative">
                <button
                  type="button"
                  onClick={() => onAdd(tile)}
                  className={`block w-full overflow-hidden rounded-xl transition active:scale-[0.97] ${
                    picked
                      ? "-translate-y-0.5 ring-[3px] ring-oh-gold ring-offset-2 ring-offset-oh-bg"
                      : "ring-1 ring-oh-border hover:-translate-y-1"
                  }`}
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
                  className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white opacity-90 backdrop-blur transition hover:bg-black/80"
                  aria-label="Ver en grande"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                {picked ? (
                  <div className="shop-pop absolute inset-x-1.5 bottom-1.5 flex items-center justify-between rounded-full bg-oh-gold p-0.5 text-oh-on-gold shadow-lg">
                    <button
                      type="button"
                      onClick={() => onSetQty(tile.id, picked.quantity - 1)}
                      className="grid h-7 w-7 place-items-center rounded-full hover:bg-black/10"
                      aria-label="Una menos"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-sm font-black tabular-nums">{picked.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onSetQty(tile.id, Math.min(TRANSFER_MAX_QTY, picked.quantity + 1))}
                      className="grid h-7 w-7 place-items-center rounded-full hover:bg-black/10"
                      aria-label="Una más"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
                <p className="mt-1.5 block truncate px-0.5 text-[11px] font-bold text-oh-subtle">
                  {tile.code}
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

      {filtersOpen ? (
        <ShopSheet onClose={() => setFiltersOpen(false)} label="Filtros" wide panelClassName="sm:h-[80dvh]">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-oh-border px-5 pb-3 pt-3 sm:pt-5">
            <p className={`block ${display.className} text-2xl leading-none`}>Filtros</p>
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="grid h-9 w-9 place-items-center rounded-full bg-oh-muted text-oh-subtle transition hover:bg-oh-border"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FiltersSidebar
              variant="inline"
              hideHeader
              contentClassName="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 sm:p-5 [&>*]:min-w-0"
              isOpen={filtersOpen}
              setIsOpen={setFiltersOpen}
              search={search}
              setSearch={setSearch}
              selectedColors={selectedColors}
              setSelectedColors={setSelectedColors}
              selectedRarities={selectedRarities}
              setSelectedRarities={setSelectedRarities}
              selectedCategories={selectedCategories}
              setSelectedCategories={setSelectedCategories}
              selectedCounter={selectedCounter}
              setSelectedCounter={setSelectedCounter}
              selectedTrigger={selectedTrigger}
              setSelectedTrigger={setSelectedTrigger}
              selectedEffects={selectedEffects}
              setSelectedEffects={setSelectedEffects}
              selectedTypes={selectedTypes}
              setSelectedTypes={setSelectedTypes}
              selectedSets={selectedSets}
              setSelectedSets={setSelectedSets}
              selectedCosts={selectedCosts}
              setSelectedCosts={setSelectedCosts}
              selectedPower={selectedPower}
              setSelectedPower={setSelectedPower}
              selectedAttributes={selectedAttributes}
              setSelectedAttributes={setSelectedAttributes}
              selectedAltArts={selectedAltArts}
              setSelectedAltArts={setSelectedAltArts}
              selectedCodes={selectedCodes}
              setSelectedCodes={setSelectedCodes}
            />
          </div>
          <div className="flex shrink-0 gap-2 border-t border-oh-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={clearFilters}
              disabled={!totalFilters}
              className="shop-press h-12 rounded-full bg-oh-muted px-4 text-sm font-black text-oh-subtle transition hover:bg-oh-border disabled:opacity-40"
            >
              Quitar filtros
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="shop-press h-12 flex-1 rounded-full bg-oh-primary text-[15px] font-semibold text-oh-on-primary"
            >
              {typeof total === "number" ? `Ver ${total.toLocaleString("es-MX")} cartas` : "Ver cartas"}
            </button>
          </div>
        </ShopSheet>
      ) : null}

      {sortOpen ? (
        <ShopSheet onClose={() => setSortOpen(false)} label="Ordenar cartas">
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-5">
            <p className={`block ${display.className} text-2xl leading-none`}>Ordenar</p>
            <button
              type="button"
              onClick={() => setSortOpen(false)}
              className="grid h-9 w-9 place-items-center rounded-full bg-oh-muted text-oh-subtle transition hover:bg-oh-border"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col gap-1.5 overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
            {SORT_OPTIONS.map((option) => {
              const active = option.value === selectedSort;
              return (
                <button
                  key={option.value || "collection"}
                  type="button"
                  onClick={() => {
                    setSelectedSort(option.value);
                    setSortOpen(false);
                  }}
                  className={`shop-press flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${
                    active ? "bg-oh-primary text-oh-on-primary" : "hover:bg-oh-muted"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-black">{option.label}</span>
                    <span className={`block text-xs font-bold ${active ? "text-oh-on-primary/70" : "text-oh-subtle"}`}>{option.description}</span>
                  </span>
                  {active ? (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-oh-gold text-oh-on-gold">
                      <Check className="h-4 w-4" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </ShopSheet>
      ) : null}

      {zoom ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm"
          onClick={() => setZoom(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-full w-full max-w-sm flex-col items-center gap-4" onClick={(event) => event.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zoom.src} alt={zoom.name} className="shop-pop max-h-[65vh] w-auto rounded-2xl" style={{ boxShadow: "0 0 0 3px #fff, 8px 8px 0 3px #E0FF1A" }} />
            <div className="text-center text-white">
              <p className="block text-xl font-black">{zoom.name}</p>
              <p className="block text-sm text-white/70">
                {zoom.code}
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
                className="shop-press inline-flex items-center gap-1.5 rounded-xl bg-oh-gold px-5 py-2.5 text-sm font-black text-oh-on-gold"
              >
                {selected.has(zoom.id) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {selected.has(zoom.id) ? "Una más" : "Agregar"}
              </button>
              <button
                type="button"
                onClick={() => setZoom(null)}
                className="shop-press rounded-xl bg-white/10 px-5 py-2.5 text-sm font-black text-white ring-2 ring-white/20 hover:bg-white/20"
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
