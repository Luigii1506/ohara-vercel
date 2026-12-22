"use client";

import {
  Fragment,
  useState,
  useRef,
  MouseEvent,
  useEffect,
  useMemo,
} from "react";
import { ChevronUp, ClipboardPaste, Printer, SearchX } from "lucide-react";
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
  PrintLanguageSegmented,
  cardsLabel,
  useSheetInfo,
} from "./ProxySelectedList";
import { ProxyArtPicker } from "./ProxyArtPicker";
import { useCustomArts, usePruneCustomArts } from "@/lib/proxies/customArt";
import { ProxyImportDialog } from "./ProxyImportDialog";
import { toProxyCard } from "@/lib/proxies/cards";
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
import {
  ActiveFilterChips,
  Button,
  CardFiltersPanel,
  CardQuickFilters,
  EmptyState,
  PageBand,
  SearchFilterBar,
  Skeleton,
  SortButton,
  cardFilterChips,
  countCardFilters,
  useCardQuick,
  type ActiveFilterChip,
  type CardFilterValues,
} from "@/components/oh";

/** Tu hoja se guarda en este navegador: recargar o volver otro día no la borra. */
const SHEET_STORAGE_KEY = "ohara-proxies-sheet";

/**
 * /proxies (Noir & Oro, F4 — docs/DESIGN_NOIR_ORO.md). Dos formas:
 *   · Celular: título + idioma, buscador + Filtros, cuadrícula de 3, barra fija abajo «N cartas · M hojas»
 *     + «Generar PDF» (abre la hoja ProxiesDrawer al tocar el resumen).
 *   · Escritorio: catálogo a la izquierda y panel fijo a la derecha con lo elegido, idioma, totales y «Generar PDF».
 *   · Filtros = los de toda la web (`CardFiltersPanel`, el mismo panel de /lists).
 * Dueño 2026-12-22 (idea de proxxied, pedida por un cliente): «Pegar lista» (ProxyImportDialog), tocar una carta de tu
 * hoja = «Elige el arte» (ProxyArtPicker) y el PDF abre el diálogo de impresión con vista previa y ajustes de impresora
 * (components/proxies/print). La hoja se guarda en el navegador.
 */

const PAGE_SIZE = 60;

interface ProxiesBuilderProps {
  initialData: CardsPage;
  initialFilters: CardsFilters;
}

const ProxiesBuilder = ({
  initialData,
  initialFilters,
}: ProxiesBuilderProps) => {
  const { t, tx, lang, locale } = useI18n();
  const { region } = useRegion();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const groupRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const printLanguage = usePrintQueueStore((state) => state.printLanguage);
  const setPrintLanguage = usePrintQueueStore(
    (state) => state.setPrintLanguage
  );

  const [proxies, setProxies] = useState<DeckCard[]>([]);
  // Estado (no ref): así guardar espera al render donde YA está la hoja leída (StrictMode corre los efectos 2 veces).
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const { sheetsLabel } = useSheetInfo();

  // Cargar / guardar la hoja en el navegador (después de montar: el servidor no la conoce).
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(SHEET_STORAGE_KEY) ?? "null");
      if (Array.isArray(saved)) {
        setProxies(
          saved.filter(
            (card): card is DeckCard =>
              card && typeof card.cardId === "number" && typeof card.src === "string" && card.quantity > 0
          )
        );
      }
    } catch {
      /* hoja guardada dañada: se empieza vacía */
    }
    setSheetLoaded(true);
  }, []);
  useEffect(() => {
    if (!sheetLoaded) return;
    try {
      window.localStorage.setItem(SHEET_STORAGE_KEY, JSON.stringify(proxies));
    } catch {
      /* sin espacio o modo privado: no pasa nada */
    }
  }, [proxies, sheetLoaded]);

  // «Usar mi imagen»: vive solo en este navegador y se va con la carta (quitarla o cambiarle el arte la borra).
  const customArts = useCustomArts();
  usePruneCustomArts(
    proxies.map((proxy) => proxy.cardId),
    sheetLoaded,
  );

  const [artCardId, setArtCardId] = useState<number | null>(null);
  const [isArtOpen, setIsArtOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const openArt = (cardId: number) => {
    setArtCardId(cardId);
    setIsArtOpen(true);
  };
  const [search, setSearch] = useState("");
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [colorsAll, setColorsAll] = useState(false);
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
  const cardQuick = useCardQuick();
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
      colorsAll: colorsAll && selectedColors.length > 1 ? true : undefined,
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
    colorsAll,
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

  const clearFilters = () => {
    setSelectedColors([]);
    setColorsAll(false);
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
    setShowOnlyBaseCards(false);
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
      setProxies((prev) => [...prev, toProxyCard(card, alternate, 1)]);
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

  // «Elige el arte»: la carta cambia de versión en su mismo lugar y con sus copias. Si esa versión ya está en la hoja
  // como otra carta NO se juntan (tocar varios artes uno tras otro las fundía en una): solo te lleva a esa carta.
  const swapVersion = (
    fromCardId: number,
    base: CardWithCollectionData,
    version: CardWithCollectionData
  ) => {
    const toCardId = Number(version.id);
    if (fromCardId === toCardId) return;
    setProxies((prev) => {
      const from = prev.find((proxy) => proxy.cardId === fromCardId);
      if (!from || prev.some((proxy) => proxy.cardId === toCardId)) return prev;
      return prev.map((proxy) =>
        proxy.cardId === fromCardId
          ? toProxyCard(base, version, from.quantity)
          : proxy
      );
    });
    setArtCardId(toCardId);
  };

  // «Pegar lista»: sumar (las repetidas suman copias) o reemplazar la hoja.
  const importCards = (cards: DeckCard[], mode: "add" | "replace") => {
    setProxies((prev) => {
      if (mode === "replace") return cards;
      const next = [...prev];
      for (const card of cards) {
        const index = next.findIndex((proxy) => proxy.cardId === card.cardId);
        if (index >= 0) {
          next[index] = { ...next[index], quantity: next[index].quantity + card.quantity };
        } else {
          next.push(card);
        }
      }
      return next;
    });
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
    generateProxySheetPdf(
      proxies.map((proxy) => {
        const art = customArts.get(proxy.cardId);
        return art ? { ...proxy, art: { id: art.id, url: art.url } } : proxy;
      }),
      { language: printLanguage },
    );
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


  const filterValues: CardFilterValues = {
    selectedColors,
    setSelectedColors,
    colorsAll,
    setColorsAll,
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

  // El orden tiene su botón (no es filtro); código, color y rareza van a la vista (`CardQuickFilters`).
  const activeChips: ActiveFilterChip[] = [
    ...cardFilterChips(filterValues, cardQuick),
  ];
  const activeCount = countCardFilters(filterValues, cardQuick);
  const anyFilter = countCardFilters(filterValues) > 0 || showOnlyBaseCards;
  const isBusy = isFetching || isFetchingNextPage || isCounting;

  // Montado dentro de la hoja de celular cuando está abierta (diálogos anidados), si no, aquí.
  const artPicker = (
    <ProxyArtPicker
      open={isArtOpen}
      onOpenChange={setIsArtOpen}
      proxies={proxies}
      cardId={artCardId}
      onCardIdChange={setArtCardId}
      region={region}
      onSwap={swapVersion}
      onQuantityChange={handleQuantityChange}
    />
  );

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden bg-oh-bg">
      {/* Catálogo */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
          ref={gridRef}
          onScroll={handleScroll}
        >
          <PageBand
            maxWidth="max-w-none"
            title="Proxies"
            description={tx(
              "Elige cartas o pega tu mazo, escoge el arte y ajusta la hoja a tu impresora.",
              "Pick cards or paste your deck, choose the art, and fit the sheet to your printer.",
            )}
            meta={
              <span className="flex items-center gap-2">
                {isBusy ? <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-oh-gold" aria-hidden /> : null}
                {t("proxies.cardsFound", { count: totalResults?.toLocaleString(locale) ?? "0" })}
              </span>
            }
          >
            {/* Celular: idioma y «Pegar lista» abajo del texto (al lado le cortaban el título). Escritorio: en «Tu hoja». */}
            {isDesktop ? null : (
              <div className="flex flex-wrap items-center gap-2">
                <PrintLanguageSegmented value={printLanguage} onChange={setPrintLanguage} onBar />
                <Button variant="onBarSecondary" size="sm" onClick={() => setIsImportOpen(true)}>
                  <ClipboardPaste className="h-4 w-4" aria-hidden />
                  {tx("Pegar lista", "Paste list")}
                </Button>
              </div>
            )}
          </PageBand>
          <div className="flex w-full flex-col gap-5 px-4 pb-32 pt-1 md:gap-6 md:px-8 md:pb-12 md:pt-2">

            {/* Buscador + Filtros (la misma barra de /lists) y lo filtrado; se queda arriba al bajar. Fondo sólido. */}
            <div className="sticky top-0 z-20 -mx-4 oh-sticky-bar flex flex-col gap-3 bg-oh-bg px-4 py-3 md:-mx-8 md:px-8">
              <SearchFilterBar
                value={search}
                onChange={setSearch}
                debounceMs={400}
                placeholder={tx("Busca la carta que quieres imprimir", "Search for the card you want to print")}
                count={activeCount}
                onOpenFilters={() => setIsFilterDrawerOpen(true)}
                filtersLabel={tx("Más filtros", "More filters")}
                sort={
                  <SortButton
                    options={[{ value: "default", label: tx("Colección", "Collection") }, ...sortOptions.map((o) => ({ value: o.value, label: o.label }))]}
                    value={selectedSort || "default"}
                    defaultValue="default"
                    onChange={(value) => setSelectedSort(value === "default" ? "" : value)}
                  />
                }
                className="md:max-w-2xl"
              />
              <CardQuickFilters
                filters={filterValues}
                canClear={anyFilter}
                onClearAll={clearFilters}
                baseOnly={{ on: showOnlyBaseCards, onChange: setShowOnlyBaseCards }}
                totalResults={!isCounting && typeof totalResults === "number" ? totalResults : undefined}
              />
              <ActiveFilterChips chips={activeChips} onClearAll={clearFilters} hideClear />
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
                  title={tx("Ninguna carta coincide", "No cards match")}
                  description={tx(
                    "Prueba con otra búsqueda o quita algunos filtros.",
                    "Try another search or remove some filters.",
                  )}
                  action={
                    activeCount > 0 ? (
                      <Button variant="secondary" onClick={clearFilters}>
                        {tx("Quitar filtros", "Clear filters")}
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
        onOpen={(proxy) => openArt(proxy.cardId)}
        onPreview={previewProxy}
        onQuantityChange={handleQuantityChange}
        onClear={() => setProxies([])}
        onGenerate={handleProxies}
        onPasteList={() => setIsImportOpen(true)}
      />

      {/* Barra fija abajo (celular): resumen (abre la lista) + Generar PDF */}
      {totalCards > 0 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-3 pb-3 md:hidden">
          <div className="oh-rise pointer-events-auto flex items-center gap-2 rounded-oh-card bg-oh-primary p-2 pl-2 text-oh-on-primary shadow-oh-pop">
            <button
              type="button"
              onClick={() => setIsProxiesDrawerOpen(true)}
              aria-label={tx(`Ver tus ${cardsLabel(totalCards)}`, `View your ${cardsLabel(totalCards, "en")}`)}
              className="oh-press flex min-h-[48px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
            >
              <span className="flex min-w-0 flex-col">
                <span
                  key={totalCards}
                  className="font-oh-mono text-[15px] font-semibold tabular-nums leading-tight animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"
                >
                  {cardsLabel(totalCards, lang)}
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
              {tx("Imprimir", "Print")}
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
                <DialogPanel className="w-full max-w-4xl transform overflow-hidden rounded-oh-modal border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop transition-all">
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
            <span className="text-sm font-medium text-white/75">{tx("Haz clic para cerrar", "Click to close")}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedFullCard.src}
              className="max-h-[calc(100dvh-220px)] max-w-full rounded-oh-card object-contain shadow-oh-pop animate-in zoom-in-95 fade-in duration-200 motion-reduce:animate-none"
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
                    <span className="mt-3 inline-flex h-12 items-center rounded-oh-control bg-oh-gold px-6 font-oh-mono text-xl font-semibold tabular-nums text-oh-on-gold shadow-oh-pop">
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

      {/* Filtros: el mismo panel de /lists (celular = hoja completa, escritorio = a la derecha). */}
      <CardFiltersPanel
        open={isFilterDrawerOpen}
        onOpenChange={setIsFilterDrawerOpen}
        filters={filterValues}
        totalResults={Number(totalResults ?? 0)}
        quick={cardQuick}
      />

      {/* Lista elegida (celular) */}
      <ProxiesDrawer
        isOpen={isProxiesDrawerOpen}
        onClose={() => setIsProxiesDrawerOpen(false)}
        proxies={proxies}
        setProxies={setProxies}
        onGeneratePDF={handleProxies}
        onOpenArt={openArt}
        onPasteList={() => {
          setIsProxiesDrawerOpen(false);
          setIsImportOpen(true);
        }}
        allCards={allCards}
        artPicker={isProxiesDrawerOpen ? artPicker : null}
      />

      {isProxiesDrawerOpen ? null : artPicker}

      <ProxyImportDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        hasCards={proxies.length > 0}
        region={region}
        onImport={importCards}
      />
    </div>
  );
};

export default ProxiesBuilder;
