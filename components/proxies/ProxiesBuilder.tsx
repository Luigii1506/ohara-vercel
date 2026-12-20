"use client";

import {
  Fragment,
  useState,
  useRef,
  MouseEvent,
  useEffect,
  useMemo,
} from "react";
import {
  ArrowUpDown,
  Check,
  ChevronUp,
  Layers,
  Printer,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { CardWithCollectionData } from "@/types";
import React from "react";
import { generateProxySheetPdf } from "@/lib/print/generateProxySheetPdf";
import { DeckCard } from "@/types";
import type { SortOption } from "../SortSelect";
import { sortByCollectionOrder } from "@/lib/cards/sort";
import {
  Dialog as HeadlessDialog,
  DialogPanel,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import CardModal from "@/components/CardModal";
import ProxyCardPreviewDrawer from "./ProxyCardPreviewDrawer";
import ProxiesDrawer from "./ProxiesDrawer";
import { ProxyTile } from "./ProxyTile";
import { ProxySelectedPanel } from "./ProxySelectedPanel";
import {
  ProxyFiltersPanel,
  ProxyFiltersSheet,
  type ProxyFilterValues,
} from "./ProxyFilters";
import {
  PrintLanguageSegmented,
  cardsLabel,
  sheetsLabel,
} from "./ProxySelectedList";
import type { CardsFilters, CardsPage } from "@/lib/cards/types";
import {
  usePaginatedCards,
  useCardsCount,
  serializeFiltersForKey,
} from "@/hooks/useCards";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useRegion } from "@/components/region/RegionProvider";
import { DEFAULT_REGION } from "@/lib/regions";
import { usePrintQueueStore } from "@/store/printQueueStore";
import { cn } from "@/lib/utils";
import {
  ActionMenu,
  Button,
  Chip,
  DisplayTitle,
  EmptyState,
  Eyebrow,
  SearchField,
  Skeleton,
} from "@/components/oh";

/**
 * /proxies (Noir & Oro, F4 — docs/DESIGN_NOIR_ORO.md). Dos formas:
 *   · Celular: título + idioma, buscador, fila de chips, cuadrícula de 3, barra fija abajo «N cartas · M hojas»
 *     + «Generar PDF» (abre la hoja ProxiesDrawer al tocar el resumen). Filtros = hoja de pantalla completa.
 *   · Escritorio: catálogo a la izquierda (filtros en columna lateral, cuadrícula que se acomoda) y panel fijo a la
 *     derecha con lo elegido, idioma, totales y el gran «Generar PDF».
 * La lógica (filtros, paginación, cantidades, PDF) es la misma de antes: aquí solo cambió la vista.
 */

const PAGE_SIZE = 60;

/** Buscador: se aplica con Enter o «Buscar» (igual que antes), la ✕ lo borra. */
function ProxySearch({
  search,
  setSearch,
}: {
  search: string;
  setSearch: (value: string) => void;
}) {
  const [value, setValue] = useState(search);
  useEffect(() => {
    setValue(search);
  }, [search]);
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        setSearch(value);
      }}
    >
      <SearchField
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onClear={() => {
          setValue("");
          setSearch("");
        }}
        placeholder="Busca la carta que quieres imprimir"
        aria-label="Buscar cartas"
        enterKeyHint="search"
        autoComplete="off"
        trailing={
          <Button type="submit" size="sm" className="shrink-0">
            Buscar
          </Button>
        }
      />
    </form>
  );
}

const CHIP_CLASS =
  "oh-press inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold";

interface ProxiesBuilderProps {
  initialData: CardsPage;
  initialFilters: CardsFilters;
}

const ProxiesBuilder = ({
  initialData,
  initialFilters,
}: ProxiesBuilderProps) => {
  const { t } = useI18n();
  const { region } = useRegion();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const groupRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const printLanguage = usePrintQueueStore((state) => state.printLanguage);
  const setPrintLanguage = usePrintQueueStore(
    (state) => state.setPrintLanguage
  );

  const [proxies, setProxies] = useState<DeckCard[]>([]);
  const [search, setSearch] = useState("");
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
  const [selectedCounter, setSelectedCounter] = useState<string>("");
  const [selectedTrigger, setSelectedTrigger] = useState<string>("");

  const normalizedSelectedSets = useMemo(
    () => selectedSets.map((value) => value.toLowerCase()),
    [selectedSets]
  );

  const [selectedSort, setSelectedSort] = useState<string>("");
  const [showOnlyBaseCards, setShowOnlyBaseCards] = useState(false);

  const sortOptions = useMemo<SortOption[]>(
    () => [
      {
        value: "code_asc",
        label: t("sort.codeAsc"),
        description: t("sort.codeAscDesc"),
      },
      {
        value: "code_desc",
        label: t("sort.codeDesc"),
        description: t("sort.codeDescDesc"),
      },
      {
        value: "name_asc",
        label: t("sort.nameAsc"),
        description: t("sort.nameAscDesc"),
      },
      {
        value: "name_desc",
        label: t("sort.nameDesc"),
        description: t("sort.nameDescDesc"),
      },
    ],
    [t]
  );

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Build filters for the paginated API
  const filters = useMemo<CardsFilters>(() => {
    // Map selectedSort to backend sortBy format
    const sortBy = selectedSort
      ? (selectedSort as CardsFilters["sortBy"])
      : undefined;

    // Exclude DON cards when sorting is applied (unless user explicitly filters by DON category)
    const shouldExcludeDON = sortBy && selectedCategories.length === 0;

    return {
      search: search.trim() || undefined,
      sets: selectedSets.length > 0 ? selectedSets : undefined,
      setCodes: selectedCodes.length > 0 ? selectedCodes : undefined,
      colors: selectedColors.length > 0 ? selectedColors : undefined,
      rarities: selectedRarities.length > 0 ? selectedRarities : undefined,
      categories:
        selectedCategories.length > 0 ? selectedCategories : undefined,
      excludeCategories: shouldExcludeDON ? ["DON"] : undefined,
      costs: selectedCosts.length > 0 ? selectedCosts : undefined,
      power: selectedPower.length > 0 ? selectedPower : undefined,
      attributes:
        selectedAttributes.length > 0 ? selectedAttributes : undefined,
      types: selectedTypes.length > 0 ? selectedTypes : undefined,
      effects: selectedEffects.length > 0 ? selectedEffects : undefined,
      altArts: selectedAltArts.length > 0 ? selectedAltArts : undefined,
      counter:
        selectedCounter && selectedCounter !== "No counter"
          ? selectedCounter
          : undefined,
      trigger:
        selectedTrigger && selectedTrigger !== "No trigger"
          ? selectedTrigger
          : undefined,
      region,
      sortBy,
      // When showOnlyBaseCards is active, filter bases on server
      baseOnly: showOnlyBaseCards ? true : undefined,
    };
  }, [
    search,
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
    showOnlyBaseCards,
    region,
  ]);

  // Check if current filters match initial filters for using SSR data
  const filtersSignature = useMemo(
    () => serializeFiltersForKey(filters),
    [filters]
  );
  const initialFiltersSignatureRef = useRef<string | null>(null);
  if (initialFiltersSignatureRef.current === null) {
    initialFiltersSignatureRef.current = filtersSignature;
  }
  const matchesInitialFilters =
    initialFiltersSignatureRef.current === filtersSignature;

  // Prepare initial data for the hook
  const initialQueryData = useMemo(() => {
    if (!initialData || !matchesInitialFilters) return undefined;
    if (region !== DEFAULT_REGION) return undefined;
    return {
      pages: [initialData],
      pageParams: [null],
    };
  }, [initialData, matchesInitialFilters, region]);

  // Use paginated cards hook
  const {
    cards: paginatedCards,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    isLoading,
    totalCount,
  } = usePaginatedCards(filters, {
    limit: PAGE_SIZE,
    initialData: initialQueryData,
  });

  // Get total count from database with filters
  const { data: countData, isFetching: isCounting } = useCardsCount(filters);

  // Get cards from paginated data or initial data
  const allCards = useMemo(() => {
    const base = paginatedCards?.length
      ? paginatedCards
      : matchesInitialFilters
        ? (initialData?.items ?? [])
        : [];
    // Respaldo en cliente cuando se usa el orden de colección por default
    // (selectedSort === "" → sortBy: undefined, server ordena por
    // collectionOrder) — mismo self-healing que ya hace CardListClient para
    // cartas con collectionOrder vacío ("" ordena primero en Postgres, así
    // que sin este resort esas cartas aparecían arriba en vez de al final).
    // Los sorts explícitos (code/name asc/desc) no lo necesitan.
    return selectedSort ? base : [...base].sort(sortByCollectionOrder);
  }, [paginatedCards, initialData, matchesInitialFilters, selectedSort]);

  // Drawer states
  const [selectedCard, setSelectedCard] = useState<DeckCard | null>(null);
  const [selectedFullCard, setSelectedFullCard] =
    useState<CardWithCollectionData | null>(null);
  const [selectedBaseCard, setSelectedBaseCard] =
    useState<CardWithCollectionData | null>(null);
  const [isCardDrawerOpen, setIsCardDrawerOpen] = useState(false);
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isProxiesDrawerOpen, setIsProxiesDrawerOpen] = useState(false);

  const getNumericPrice = (value: number | string | null | undefined) => {
    if (value === null || value === undefined || value === "") return null;
    const numberValue = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numberValue) ? numberValue : null;
  };

  const getCardPriceValue = (card: CardWithCollectionData) => {
    return (
      getNumericPrice(card.marketPrice) ??
      getNumericPrice(card.alternates?.[0]?.marketPrice) ??
      null
    );
  };

  const formatCurrency = (value: number, currency?: string | null) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
    }).format(value);

  const totalFilters =
    selectedColors.length +
    selectedRarities.length +
    selectedCategories.length +
    (selectedCounter !== "" ? 1 : 0) +
    (selectedTrigger !== "" ? 1 : 0) +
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

  // Handle card click - add to proxies
  const handleCardClick = (
    e: MouseEvent<HTMLDivElement>,
    card: CardWithCollectionData,
    alternate: CardWithCollectionData
  ) => {
    const existingCardIndex = proxies.findIndex(
      (proxy) => proxy.cardId === Number(alternate.id)
    );

    if (existingCardIndex !== -1) {
      setProxies((prev) =>
        prev.map((proxy, index) =>
          index === existingCardIndex
            ? { ...proxy, quantity: proxy.quantity + 1 }
            : proxy
        )
      );
    } else {
      setProxies((prev) => [
        ...prev,
        {
          cardId: Number(alternate.id),
          id: Number(alternate.id),
          name: card.name,
          rarity: card.rarity ?? "",
          src: alternate.src,
          quantity: 1,
          code: card.code,
          color: card.colors.length ? card.colors[0].color : "gray",
          colors: card.colors,
          cost: card.cost ?? "",
          category: card.category,
          set: card.sets[0]?.set?.title ?? "",
          power: card.power ?? "",
          counter: card.counter ?? "",
          attribute: card.attribute ?? "",
        },
      ]);
    }

    // Scroll to added group
    setTimeout(() => {
      const groupElement = groupRefs.current[card.code];
      if (groupElement) {
        groupElement.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 300);
  };

  // Open card preview drawer
  const handleProxyCardClick = (
    proxy: DeckCard,
    fullCard?: CardWithCollectionData,
    baseCard?: CardWithCollectionData
  ) => {
    setSelectedCard(proxy);
    // Find the full card data from allCards or alternates
    if (fullCard) {
      setSelectedFullCard(fullCard);
      // If baseCard is provided, use it; otherwise fullCard is the base
      setSelectedBaseCard(baseCard || fullCard);
    } else {
      const foundCard = allCards.find(
        (c) =>
          Number(c.id) === proxy.cardId ||
          c.alternates?.some((alt) => Number(alt.id) === proxy.cardId)
      );
      if (foundCard) {
        // foundCard is always the base card
        setSelectedBaseCard(foundCard);

        if (Number(foundCard.id) === proxy.cardId) {
          setSelectedFullCard(foundCard);
        } else {
          const altCard = foundCard.alternates?.find(
            (alt) => Number(alt.id) === proxy.cardId
          );
          setSelectedFullCard(altCard || foundCard);
        }
      } else {
        setSelectedFullCard(null);
        setSelectedBaseCard(null);
      }
    }
    setIsCardDrawerOpen(true);
  };

  // Open preview for a card from the left panel (card selection list)
  const handleLeftPanelPreview = (
    baseCard: CardWithCollectionData,
    displayCard: CardWithCollectionData
  ) => {
    // Create a temporary DeckCard for the preview
    const tempDeckCard: DeckCard = {
      cardId: Number(displayCard.id),
      id: Number(displayCard.id),
      name: baseCard.name,
      rarity: baseCard.rarity ?? "",
      src: displayCard.src,
      quantity:
        proxies.find((p) => p.cardId === Number(displayCard.id))?.quantity ?? 0,
      code: baseCard.code,
      color: baseCard.colors.length ? baseCard.colors[0].color : "gray",
      colors: baseCard.colors,
      cost: baseCard.cost ?? "",
      category: baseCard.category,
      set: baseCard.sets[0]?.set?.title ?? "",
      power: baseCard.power ?? "",
      counter: baseCard.counter ?? "",
      attribute: baseCard.attribute ?? "",
    };
    setSelectedCard(tempDeckCard);
    setSelectedFullCard(displayCard);
    // Always use baseCard for rulings and card info
    setSelectedBaseCard(baseCard);
    setIsCardDrawerOpen(true);
  };

  // Quantity handlers for drawer
  const handleQuantityChange = (cardId: number, newQuantity: number) => {
    if (newQuantity <= 0) {
      setProxies((prev) => prev.filter((p) => p.cardId !== cardId));
    } else {
      setProxies((prev) =>
        prev.map((p) =>
          p.cardId === cardId ? { ...p, quantity: newQuantity } : p
        )
      );
    }
    // Update selected card if it's open
    if (selectedCard && selectedCard.cardId === cardId) {
      setSelectedCard((prev) =>
        prev ? { ...prev, quantity: newQuantity } : null
      );
    }
  };

  const removeCard = (cardId: number) => {
    setProxies((prev) => prev.filter((card) => card.cardId !== cardId));
  };

  const handleSelectedCardChange = (card: CardWithCollectionData) => {
    setSelectedFullCard(card);
  };

  const handleLargeImagePreview = (
    baseCard: CardWithCollectionData,
    displayCard: CardWithCollectionData
  ) => {
    setSelectedFullCard(displayCard);
    setSelectedBaseCard(baseCard);
    setShowLargeImage(true);
  };

  // Generate PDF handler
  const handleProxies = () => {
    generateProxySheetPdf(proxies, { language: printLanguage });
  };

  // Filtered cards - server handles filtering AND sorting via sortBy parameter
  const filteredCards = useMemo(() => {
    if (!allCards || allCards.length === 0) return [];
    return allCards;
  }, [allCards]);

  // Total results - prefer count from API, fallback to pagination count, then initial data
  const totalResults =
    countData ??
    totalCount ??
    (matchesInitialFilters ? initialData?.totalCount : undefined) ??
    filteredCards.length;

  const gridRef = useRef<HTMLDivElement>(null);
  const isLoadingMoreRef = useRef(false);
  const queuedVisibleCountRef = useRef<number | null>(null);

  const LOAD_THRESHOLD_PX = 10000;

  // Reset visible count when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    isLoadingMoreRef.current = false;
    queuedVisibleCountRef.current = null;
    gridRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [filtersSignature]);

  // Sync visibleCount when new data arrives (from CardListClient pattern)
  useEffect(() => {
    if (filteredCards.length === 0) {
      if (!isLoading && !isFetching) {
        setVisibleCount(0);
      }
      isLoadingMoreRef.current = false;
      queuedVisibleCountRef.current = null;
      return;
    }

    if (visibleCount === 0) {
      setVisibleCount(Math.min(PAGE_SIZE, filteredCards.length));
      isLoadingMoreRef.current = false;
      queuedVisibleCountRef.current = null;
      return;
    }

    if (visibleCount > filteredCards.length) {
      setVisibleCount(filteredCards.length);
      queuedVisibleCountRef.current = null;
      isLoadingMoreRef.current = false;
      return;
    }

    // Check if we have a queued target and data has arrived
    const queuedTarget = queuedVisibleCountRef.current;
    if (
      queuedTarget !== null &&
      (filteredCards.length >= queuedTarget ||
        (!hasNextPage && !isFetchingNextPage))
    ) {
      queuedVisibleCountRef.current = null;
      setVisibleCount(Math.min(queuedTarget, filteredCards.length));
      isLoadingMoreRef.current = false;
      return;
    }

    isLoadingMoreRef.current = false;
  }, [
    filteredCards.length,
    visibleCount,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isFetching,
  ]);

  // Handle scroll for infinite loading
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.target as HTMLDivElement;
    const { scrollTop, clientHeight, scrollHeight } = target;
    const remaining = scrollHeight - (scrollTop + clientHeight);

    if (remaining <= LOAD_THRESHOLD_PX && !isLoadingMoreRef.current) {
      // First, show more of already fetched cards
      if (visibleCount < filteredCards.length) {
        isLoadingMoreRef.current = true;
        setVisibleCount((prev) =>
          Math.min(prev + PAGE_SIZE, filteredCards.length)
        );
        requestAnimationFrame(() => {
          isLoadingMoreRef.current = false;
        });
      }
      // Then fetch more from server if needed - queue the next visible count
      else if (hasNextPage && !isFetchingNextPage) {
        isLoadingMoreRef.current = true;
        queuedVisibleCountRef.current = visibleCount + PAGE_SIZE;
        fetchNextPage()
          .catch(() => {
            queuedVisibleCountRef.current = null;
          })
          .finally(() => {
            isLoadingMoreRef.current = false;
          });
      }
    }
  };

  const totalCards = proxies.reduce((total, card) => total + card.quantity, 0);


  const filterValues: ProxyFilterValues = {
    search,
    setSearch,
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

  // Ver en grande una carta de la lista elegida (misma regla que el ojo del panel de antes).
  const previewProxy = (proxy: DeckCard) => {
    if (isDesktop) {
      const foundCard = allCards.find(
        (c) =>
          Number(c.id) === proxy.cardId ||
          c.alternates?.some((alt) => Number(alt.id) === proxy.cardId)
      );

      if (foundCard) {
        const displayCard =
          Number(foundCard.id) === proxy.cardId
            ? foundCard
            : foundCard.alternates?.find(
                (alt) => Number(alt.id) === proxy.cardId
              ) || foundCard;
        handleLargeImagePreview(foundCard, displayCard);
        return;
      }
    }
    handleProxyCardClick(proxy);
  };

  const previewFromCatalog = (
    baseCard: CardWithCollectionData,
    displayCard: CardWithCollectionData
  ) => {
    if (isDesktop) {
      handleLargeImagePreview(baseCard, displayCard);
      return;
    }
    handleLeftPanelPreview(baseCard, displayCard);
  };

  const quantityOf = (cardId: number) =>
    proxies.find((proxyCard) => proxyCard.cardId === cardId)?.quantity ?? 0;

  const currentSort = sortOptions.find((o) => o.value === selectedSort);
  const isBusy = isFetching || isFetchingNextPage || isCounting;

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden bg-oh-bg">
      {/* Filtros (escritorio): columna lateral fija */}
      {isDesktop && isFilterDrawerOpen ? (
        <ProxyFiltersPanel
          filters={filterValues}
          totalFilters={totalFilters}
          onClear={clearFilters}
          onClose={() => setIsFilterDrawerOpen(false)}
        />
      ) : null}

      {/* Catálogo */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
          ref={gridRef}
          onScroll={handleScroll}
        >
          <div className="mx-auto flex w-full max-w-[1400px] flex-col px-4 pb-32 pt-5 md:px-8 md:pb-12 md:pt-8">
            {/* Encabezado */}
            <header className="oh-rise flex items-end justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Eyebrow className="hidden md:block">Imprime tus cartas</Eyebrow>
                <DisplayTitle className="text-[34px] md:text-5xl">Proxies</DisplayTitle>
              </div>
              <PrintLanguageSegmented
                value={printLanguage}
                onChange={setPrintLanguage}
                className="md:hidden"
              />
            </header>
            <p
              className="oh-rise mt-2 hidden max-w-2xl text-base leading-relaxed text-oh-subtle md:block"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              Elige cartas, ajusta cuántas copias quieres y descarga un PDF listo para imprimir.
            </p>

            {/* Buscador + chips (se quedan arriba al bajar) */}
            <div
              className="oh-rise sticky top-0 z-20 -mx-4 mt-4 flex flex-col gap-3 bg-oh-bg/90 px-4 pb-3 pt-2 backdrop-blur-xl md:-mx-8 md:mt-6 md:px-8"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              <div className="md:max-w-2xl">
                <ProxySearch search={search} setSearch={setSearch} />
              </div>

              <div className="oh-scroll-x -mx-4 flex items-center gap-2 px-4 md:mx-0 md:flex-wrap md:px-0">
                <button
                  type="button"
                  onClick={() => setIsFilterDrawerOpen(isDesktop ? !isFilterDrawerOpen : true)}
                  aria-pressed={totalFilters > 0 || (isDesktop && isFilterDrawerOpen)}
                  className={cn(
                    CHIP_CLASS,
                    totalFilters > 0 || (isDesktop && isFilterDrawerOpen)
                      ? "border-transparent bg-oh-gold-soft text-oh-gold-ink"
                      : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden />
                  Filtros
                  {totalFilters > 0 ? (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-oh-primary px-1.5 font-oh-mono text-[11px] tabular-nums text-oh-on-primary">
                      {totalFilters}
                    </span>
                  ) : null}
                </button>

                {totalFilters > 0 ? (
                  <Chip onClick={clearFilters} aria-label="Quitar todos los filtros">
                    <X className="h-3.5 w-3.5" aria-hidden />
                    Quitar filtros
                  </Chip>
                ) : null}

                {totalCards > 0 ? (
                  <Chip
                    onClick={() => setIsProxiesDrawerOpen(true)}
                    className="md:hidden"
                  >
                    Elegidas
                    <span className="font-oh-mono tabular-nums">· {totalCards}</span>
                  </Chip>
                ) : null}

                <Chip
                  active={showOnlyBaseCards}
                  onClick={() => setShowOnlyBaseCards(!showOnlyBaseCards)}
                >
                  <Layers className="h-4 w-4" aria-hidden />
                  Solo base
                </Chip>

                <ActionMenu
                  title="Ordenar"
                  items={sortOptions.map((option: SortOption) => ({
                    label: option.label,
                    hint: option.description,
                    icon:
                      option.value === selectedSort ? (
                        <Check className="h-4 w-4" aria-hidden />
                      ) : (
                        <span className="h-4 w-4" />
                      ),
                    onSelect: () =>
                      setSelectedSort(
                        selectedSort === option.value ? "" : option.value
                      ),
                  }))}
                  trigger={
                    <button
                      type="button"
                      className={cn(
                        CHIP_CLASS,
                        selectedSort
                          ? "border-transparent bg-oh-gold-soft text-oh-gold-ink"
                          : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
                      )}
                    >
                      <ArrowUpDown className="h-4 w-4" aria-hidden />
                      <span className="max-w-[140px] truncate">
                        {currentSort ? currentSort.label : t("common.sort")}
                      </span>
                    </button>
                  }
                />
              </div>

              <div className="flex flex-col gap-0.5 text-[13px] text-oh-subtle md:flex-row md:items-center md:justify-between md:gap-3">
                <span className="font-oh-mono tabular-nums">
                  {t("proxies.cardsFound", {
                    count: totalResults?.toLocaleString() ?? "0",
                  })}
                  {isBusy ? (
                    <span className="ml-2 font-oh-sans text-oh-gold-ink">
                      {t("proxies.loading")}
                    </span>
                  ) : null}
                </span>
                <span className="md:truncate md:text-right">
                  <span className="md:hidden">Toca una carta para sumarla. Usa − para quitar una.</span>
                  <span className="hidden md:inline">Haz clic en una carta para sumarla · el ojo la muestra en grande</span>
                </span>
              </div>
            </div>

            {/* Cuadrícula */}
            <div className="mt-2">
              {/* Initial loading state - Skeleton grid */}
              {isLoading && filteredCards.length === 0 && (
                <div className="grid grid-cols-3 gap-x-2.5 gap-y-3 md:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] md:gap-x-4 md:gap-y-5">
                  {Array.from({ length: 12 }).map((_, index) => (
                    <Skeleton key={index} className="aspect-[5/7] w-full" />
                  ))}
                </div>
              )}

              {/* Empty state */}
              {!isLoading && filteredCards.length === 0 && (
                <EmptyState
                  icon={<SearchX className="h-6 w-6" aria-hidden />}
                  title="Ninguna carta coincide"
                  description="Prueba con otra búsqueda o quita algunos filtros."
                  action={
                    totalFilters > 0 ? (
                      <Button variant="secondary" onClick={clearFilters}>
                        Quitar filtros
                      </Button>
                    ) : undefined
                  }
                />
              )}

              {filteredCards.length > 0 && (
                <div className="grid grid-cols-3 gap-x-2.5 gap-y-3 md:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] md:gap-x-4 md:gap-y-5">
                  {filteredCards?.slice(0, visibleCount).map((card, index) => {
                    const baseCardMatches = (): boolean => {
                      if (!card) return false;
                      if (normalizedSelectedSets.length > 0) {
                        const baseSetCodes = (card.setCode ?? "")
                          .split(",")
                          .map((code: string) => code.trim().toLowerCase())
                          .filter(Boolean);
                        if (
                          !baseSetCodes.some((code: string) =>
                            normalizedSelectedSets.includes(code)
                          )
                        ) {
                          return false;
                        }
                      }
                      if (selectedAltArts.length > 0) {
                        return selectedAltArts.includes(card?.alternateArt ?? "");
                      }
                      return true;
                    };

                    const getFilteredAlternates = () => {
                      // If showOnlyBaseCards is active, hide all alternates
                      if (showOnlyBaseCards) return [];
                      if (!card?.alternates) return [];
                      return card.alternates.filter((alt) => {
                        if (normalizedSelectedSets.length > 0) {
                          const altSetCodes = (alt.setCode ?? "")
                            .split(",")
                            .map((code) => code.trim().toLowerCase())
                            .filter(Boolean);
                          if (
                            !altSetCodes.some((code) =>
                              normalizedSelectedSets.includes(code)
                            )
                          ) {
                            return false;
                          }
                        }
                        if (selectedAltArts.length > 0) {
                          return selectedAltArts.includes(alt.alternateArt ?? "");
                        }
                        return true;
                      });
                    };

                    const filteredAlts = getFilteredAlternates();

                    if (!baseCardMatches() && filteredAlts.length === 0)
                      return null;

                    return (
                      <React.Fragment key={card.id}>
                        {baseCardMatches() && (
                          <ProxyTile
                            src={card.src}
                            name={card.name}
                            code={card.code}
                            quantity={quantityOf(Number(card.id))}
                            priority={index < 20}
                            index={index}
                            onAdd={(e) => handleCardClick(e, card, card)}
                            onDecrement={() =>
                              handleQuantityChange(
                                Number(card.id),
                                quantityOf(Number(card.id)) - 1
                              )
                            }
                            onPreview={() => previewFromCatalog(card, card)}
                          />
                        )}

                        {filteredAlts.map((alt) => (
                          <ProxyTile
                            key={alt.id}
                            src={alt.src}
                            name={alt.name}
                            code={alt.code ?? card.code}
                            quantity={quantityOf(Number(alt.id))}
                            priority={index < 20}
                            index={index}
                            onAdd={(e) => handleCardClick(e, card, alt)}
                            onDecrement={() =>
                              handleQuantityChange(
                                Number(alt.id),
                                quantityOf(Number(alt.id)) - 1
                              )
                            }
                            onPreview={() => previewFromCatalog(card, alt)}
                          />
                        ))}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              {isFetchingNextPage ? (
                <div className="mt-4 grid grid-cols-3 gap-x-2.5 gap-y-3 md:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] md:gap-x-4 md:gap-y-5" aria-hidden>
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} className="aspect-[5/7] w-full" />
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Lo elegido (escritorio): panel fijo a la derecha */}
      <ProxySelectedPanel
        className="hidden md:flex"
        proxies={proxies}
        totalCards={totalCards}
        printLanguage={printLanguage}
        onPrintLanguageChange={setPrintLanguage}
        onOpen={(proxy) => handleProxyCardClick(proxy)}
        onPreview={previewProxy}
        onQuantityChange={handleQuantityChange}
        onClear={() => setProxies([])}
        onGenerate={handleProxies}
      />

      {/* Barra fija abajo (celular): resumen (abre la lista) + Generar PDF */}
      {totalCards > 0 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-3 pb-3 md:hidden">
          <div className="oh-rise pointer-events-auto flex items-center gap-2 rounded-2xl bg-oh-primary p-2 pl-2 text-oh-on-primary shadow-oh-pop">
            <button
              type="button"
              onClick={() => setIsProxiesDrawerOpen(true)}
              aria-label={`Ver tus ${cardsLabel(totalCards)}`}
              className="oh-press flex min-h-[48px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
            >
              <span className="flex min-w-0 flex-col">
                <span
                  key={totalCards}
                  className="font-oh-mono text-[15px] font-semibold tabular-nums leading-tight animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"
                >
                  {cardsLabel(totalCards)}
                </span>
                <span className="truncate text-xs leading-tight opacity-75">
                  {sheetsLabel(totalCards)}
                </span>
              </span>
              <ChevronUp className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
            </button>
            <button
              type="button"
              onClick={handleProxies}
              className="oh-press flex h-12 shrink-0 items-center gap-2 rounded-xl bg-oh-on-primary px-4 text-[15px] font-semibold text-oh-primary outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
            >
              <Printer className="h-[18px] w-[18px]" aria-hidden />
              Generar PDF
            </button>
          </div>
        </div>
      ) : null}

      {/* Card Preview - Mobile drawer, Desktop card modal */}
      {!isDesktop ? (
        <ProxyCardPreviewDrawer
          isOpen={isCardDrawerOpen}
          onClose={() => setIsCardDrawerOpen(false)}
          card={selectedCard}
          fullCard={selectedFullCard}
          baseCard={selectedBaseCard}
          onQuantityChange={handleQuantityChange}
          onRemove={removeCard}
        />
      ) : null}

      {isDesktop && selectedFullCard && selectedBaseCard && (
        <Transition appear show={isCardDrawerOpen} as={Fragment}>
          <HeadlessDialog
            as="div"
            className="relative z-[9999]"
            onClose={() => setIsCardDrawerOpen(false)}
          >
            <div className="fixed inset-0 flex w-screen items-center justify-center bg-black/45 p-4 backdrop-blur-[4px] transition-all duration-500 ease-in-out">
              <TransitionChild
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <DialogPanel className="w-full max-w-4xl transform overflow-hidden rounded-3xl border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop transition-all">
                  <CardModal
                    selectedCard={selectedFullCard}
                    setIsOpen={setIsCardDrawerOpen}
                    alternatesCards={selectedBaseCard.alternates}
                    setSelectedCard={handleSelectedCardChange}
                    baseCard={selectedBaseCard}
                    setShowLargeImage={setShowLargeImage}
                    showLargeImage={showLargeImage}
                  />
                </DialogPanel>
              </TransitionChild>
            </div>
          </HeadlessDialog>
        </Transition>
      )}

      {isDesktop && showLargeImage && selectedFullCard && (
        <div
          className="oh-fade fixed inset-0 z-[999999] flex cursor-zoom-out items-center justify-center overflow-auto bg-black/85 px-5 font-oh-sans backdrop-blur-sm"
          onClick={() => setShowLargeImage(false)}
          onTouchEnd={() => setShowLargeImage(false)}
        >
          <div className="flex w-full max-w-3xl flex-col items-center gap-4">
            <span className="text-sm font-medium text-white/75">Haz clic para cerrar</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedFullCard.src}
              className="max-h-[calc(100dvh-220px)] max-w-full rounded-2xl object-contain shadow-oh-pop animate-in zoom-in-95 fade-in duration-200 motion-reduce:animate-none"
              alt={selectedFullCard.name}
            />
            <div className="flex flex-col items-center gap-1 text-center text-white">
              <span className="font-oh-mono text-lg font-semibold tabular-nums">
                {selectedFullCard.code}
              </span>
              <span className="text-sm text-white/70">
                {selectedFullCard.sets?.[0]?.set?.title || ""}
              </span>
              {(() => {
                const priceValue = getCardPriceValue(selectedFullCard);
                if (priceValue !== null) {
                  return (
                    <span className="mt-3 inline-flex h-12 items-center rounded-full bg-oh-gold px-6 font-oh-mono text-xl font-semibold tabular-nums text-oh-on-gold shadow-oh-pop">
                      {formatCurrency(
                        priceValue,
                        selectedFullCard.priceCurrency
                      )}
                    </span>
                  );
                }
                return null;
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Filtros (celular): hoja de pantalla completa */}
      {!isDesktop ? (
        <ProxyFiltersSheet
          open={isFilterDrawerOpen}
          onOpenChange={setIsFilterDrawerOpen}
          filters={filterValues}
          totalFilters={totalFilters}
          totalResults={Number(totalResults ?? 0)}
          onClear={clearFilters}
        />
      ) : null}

      {/* Lista elegida (celular) */}
      <ProxiesDrawer
        isOpen={isProxiesDrawerOpen}
        onClose={() => setIsProxiesDrawerOpen(false)}
        proxies={proxies}
        setProxies={setProxies}
        onGeneratePDF={handleProxies}
        allCards={allCards}
      />
    </div>
  );
};

export default ProxiesBuilder;
