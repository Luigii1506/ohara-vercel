"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Minus, Plus, Search, SlidersHorizontal, X, ZoomIn } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import FiltersSidebar from "@/components/FiltersSidebar";
import BaseCardsToggle from "@/components/BaseCardsToggle";
import SortSelect, { type SortOption } from "@/components/SortSelect";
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

const SORT_OPTIONS: SortOption[] = [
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
      <div className="sticky top-0 z-20 -mx-4 flex flex-col gap-2 border-b border-black/5 bg-[#f5f5f2]/95 px-4 pb-3 pt-3 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-2xl lg:border lg:bg-white/90 lg:px-3 lg:shadow-sm">
        <div className="flex items-center gap-2 rounded-2xl bg-white px-3 ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-zinc-900 lg:bg-zinc-50">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Busca por nombre, código o efecto…"
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            enterKeyHint="search"
          />
          {search ? (
            <button type="button" onClick={() => setSearch("")} className="rounded-full p-1 text-zinc-400 hover:text-zinc-700" aria-label="Borrar búsqueda">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition active:scale-95 ${
              totalFilters ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filtros
            {totalFilters ? (
              <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-amber-300 px-1.5 text-[11px] font-bold text-zinc-950">
                {totalFilters}
              </span>
            ) : null}
          </button>
          {totalFilters ? (
            <button type="button" onClick={clearFilters} className="text-xs font-semibold text-zinc-500 underline-offset-2 hover:underline">
              Quitar
            </button>
          ) : null}
          <BaseCardsToggle isActive={baseOnly} onToggle={() => setBaseOnly(!baseOnly)} />
          <div className="ml-auto">
            <SortSelect options={SORT_OPTIONS} selected={selectedSort} setSelected={setSelectedSort} buttonLabel="Orden" />
          </div>
        </div>
        <p className="text-[11px] font-medium text-zinc-500">
          {typeof total === "number" ? `${total.toLocaleString("es-MX")} cartas` : "Cargando cartas…"}
          {isFetching && !isLoading ? <Loader2 className="ml-1.5 inline h-3 w-3 animate-spin" /> : null}
        </p>
      </div>

      {isLoading && !tiles.length ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 15 }).map((_, index) => (
            <div key={index} className="aspect-[63/88] animate-pulse rounded-xl bg-zinc-200/80" />
          ))}
        </div>
      ) : !tiles.length ? (
        <div className="rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-black/5">
          <p className="text-sm font-semibold text-zinc-800">No hay cartas con esos filtros</p>
          <p className="mt-1 text-xs text-zinc-500">Prueba con otro nombre o quita algún filtro.</p>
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
                      ? "ring-[3px] ring-amber-400 ring-offset-2 ring-offset-[#f5f5f2]"
                      : "shadow-sm ring-1 ring-black/5 hover:-translate-y-0.5 hover:shadow-md"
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
                  <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between rounded-full bg-zinc-950/90 p-0.5 text-white shadow-lg backdrop-blur">
                    <button
                      type="button"
                      onClick={() => onSetQty(tile.id, picked.quantity - 1)}
                      className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"
                      aria-label="Una menos"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-sm font-bold tabular-nums">{picked.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onSetQty(tile.id, Math.min(TRANSFER_MAX_QTY, picked.quantity + 1))}
                      className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"
                      aria-label="Una más"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
                <p className="block mt-1 truncate px-0.5 text-[11px] font-semibold text-zinc-500">
                  {tile.code}
                  {tile.alternateArt ? <span className="text-amber-600"> · {tile.alternateArt}</span> : null}
                </p>
              </div>
            );
          })}
        </div>
      )}
      <div ref={sentinel} className="flex h-16 items-center justify-center">
        {isFetchingNextPage ? <Loader2 className="h-5 w-5 animate-spin text-zinc-400" /> : null}
      </div>

      {filtersOpen ? (
        <FiltersSidebar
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
            <img src={zoom.src} alt={zoom.name} className="max-h-[65vh] w-auto rounded-2xl shadow-2xl" />
            <div className="text-center text-white">
              <p className="text-lg font-bold">{zoom.name}</p>
              <p className="text-sm text-white/70">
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
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-amber-200"
              >
                {selected.has(zoom.id) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {selected.has(zoom.id) ? "Una más" : "Agregar"}
              </button>
              <button
                type="button"
                onClick={() => setZoom(null)}
                className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/20"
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
