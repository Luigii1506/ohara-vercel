"use client";

import React, {
  useEffect,
  useState,
  Fragment,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { useSearchParams } from "next/navigation";
import { CardWithCollectionData } from "@/types";
import {
  Dialog,
  DialogPanel,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import CardModal from "@/components/CardModal";
import DonModal from "@/components/DonModal";

// Componentes críticos - carga inmediata
import StoreCard from "@/components/StoreCard";
import type { SortOption } from "@/components/SortSelect";
import DropdownSearch from "@/components/DropdownSearch";
import type { DropdownSearchHandle } from "@/components/DropdownSearch";
import { rarityFormatter } from "@/helpers/formatters";
import { Oswald } from "next/font/google";
import { type PriceField } from "@/components/PriceFieldToggle";
import FAB from "@/components/Fab";
import type { CardsFilters, CardsPage } from "@/lib/cards/types";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { highlightText } from "@/helpers/functions";
import { ProToggleButton } from "@/components/shared/ProToggleButton";
import {
  usePaginatedCards,
  useCardsCount,
  serializeFiltersForKey,
} from "@/hooks/useCards";
import {
  SlidersHorizontal,
  HelpCircle,
  AlertCircle,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { getOptimizedImageUrl, smartPrefetch } from "@/lib/imageOptimization";
import {
  matchesCardCode,
  cardMatchesActiveFilters,
} from "@/lib/cardFilters";
import { clientSearchOf } from "@/lib/cards/setQuery";
import LazyImage from "@/components/LazyImage";
import {
  Button as OhButton,
  EmptyState as OhEmptyState,
  IconButton as OhIconButton,
  Segmented as OhSegmented,
  Skeleton as OhSkeleton,
} from "@/components/oh/primitives";
import StartBanner from "@/components/start/StartBanner";
import type { StartInitial } from "@/lib/start/types";
import { ResponsiveModal } from "@/components/oh/overlays";
import {
  ActiveFilterChips,
  FilterChoice,
  FilterSection,
  FiltersButton,
  SortButton,
  type ActiveFilterChip,
} from "@/components/oh/filters";
import {
  CardFiltersPanel,
  CardQuickFilters,
  cardFilterChips,
  useCardQuick,
  clearCardFilters,
  restoreCardFilters,
  snapshotCardFilters,
  type CardFilterSnapshot,
  countCardFilters,
  type CardFilterValues,
} from "@/components/oh/cardFilters";
import { CardTile, versionTag } from "@/components/card-list/CardTile";
import { CardsMobileBar } from "@/components/card-list/CardsMobileBar";
import { UndoNotice } from "@/components/oh/UndoNotice";
import { standardStatus } from "@/lib/cards/legality";
import CardPreviewDialog from "@/components/deckbuilder/CardPreviewDialog";
import VirtualizedCardGrid from "@/components/VirtualizedCardGrid";
import {
  BadgeDollarSign,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import { sortByCollectionOrder } from "@/lib/cards/sort";
import { DON_CATEGORY } from "@/helpers/constants";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useRegion } from "@/components/region/RegionProvider";
import { toast } from "react-toastify";
import { useToast } from "@/components/ui/MobileToast";

const oswald = Oswald({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const PAGE_SIZE = 60;

const NO_COUNTER_LABEL = "No counter";
const NO_TRIGGER_LABEL = "No trigger";
const SEARCH_TIP_STORAGE_KEY = "card-search-tips-v1";
const SEARCH_MODAL_STORAGE_KEY = "card-search-modal-v1";

// Helper functions para precio - fuera del componente para evitar recreación
const getNumericPriceStatic = (value: any) => {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
};

const getCardPriceValueStatic = (
  card: CardWithCollectionData,
  priceField: PriceField
) => {
  const ownPrice =
    priceField === "midPrice"
      ? getNumericPriceStatic(card.midPrice)
      : getNumericPriceStatic(card.marketPrice);
  const firstAltPrice =
    priceField === "midPrice"
      ? getNumericPriceStatic(card.alternates?.[0]?.midPrice)
      : getNumericPriceStatic(card.alternates?.[0]?.marketPrice);

  return (
    ownPrice ??
    firstAltPrice ??
    null
  );
};

const formatCurrencyStatic = (value: number, currency?: string | null) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "USD",
    minimumFractionDigits: 2,
  }).format(value);

const cardMatchesRegionSelection = (
  card: CardWithCollectionData | undefined,
  regions: string[]
) => {
  if (!card) return false;

  if (regions.includes("US")) {
    if (
      card.region === "US" ||
      card.region === null ||
      card.region === undefined ||
      card.region === ""
    ) {
      return true;
    }
  }

  return card.region ? regions.includes(card.region) : false;
};

const isEditableElement = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;

  const tagName = target.tagName.toLowerCase();
  if (
    tagName === "input" ||
    tagName === "textarea" ||
    tagName === "select" ||
    target.isContentEditable
  ) {
    return true;
  }

  return Boolean(target.closest("[contenteditable='true']"));
};


type CardListClientProps = {
  initialData: CardsPage;
  initialFilters: CardsFilters;
  /** En qué paso de «Juega con Ohara» va esta persona (null = sin sesión). */
  start: StartInitial;
};


/** Firma de «sin ningún filtro» (lo que deja «Limpiar»): si cambia, el «Deshacer» ya no aplica. */
const EMPTY_FILTER_SIGNATURE = JSON.stringify([
  {
    colors: [],
    colorsAll: false,
    rarities: [],
    categories: [],
    counter: "",
    trigger: "",
    effects: [],
    types: [],
    sets: [],
    costs: [],
    power: [],
    attributes: [],
    altArts: [],
    codes: [],
    blocks: [],
    legal: false,
  } satisfies CardFilterSnapshot,
  false,
]);

const CardListClient = ({
  initialData,
  initialFilters,
  start,
}: CardListClientProps) => {
  // useSearchParams() es nullable en Next; fallback a uno vacío para no romper.
  const searchParams = useSearchParams() ?? new URLSearchParams();
  const { t, tx, lang } = useI18n();
  const { region, setRegion, selectedRegions } = useRegion();
  const { showCollectionToast, showToast } = useToast();
  const [priceField, setPriceField] = useState<PriceField>("marketPrice");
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
      {
        value: "price_high",
        label: t("sort.priceHigh"),
        description: t("sort.priceHighDesc"),
      },
      {
        value: "price_low",
        label: t("sort.priceLow"),
        description: t("sort.priceLowDesc"),
      },
      {
        value: "most_variants",
        label: t("sort.mostVariants"),
        description: t("sort.mostVariantsDesc"),
      },
      {
        value: "less_variants",
        label: t("sort.lessVariants"),
        description: t("sort.lessVariantsDesc"),
      },
    ],
    [t]
  );
  const searchExamples = useMemo(
    () => [
      {
        label: t("cardList.search.example.don.label"),
        description: t("cardList.search.example.don.desc"),
      },
      {
        label: t("cardList.search.example.secret.label"),
        description: t("cardList.search.example.secret.desc"),
      },
      {
        label: t("cardList.search.example.luffyRed.label"),
        description: t("cardList.search.example.luffyRed.desc"),
      },
      {
        label: t("cardList.search.example.namiOp12.label"),
        description: t("cardList.search.example.namiOp12.desc"),
      },
      {
        label: t("cardList.search.example.power3000.label"),
        description: t("cardList.search.example.power3000.desc"),
      },
      {
        label: t("cardList.search.example.cost7.label"),
        description: t("cardList.search.example.cost7.desc"),
      },
      {
        label: t("cardList.search.example.code120.label"),
        description: t("cardList.search.example.code120.desc"),
      },
    ],
    [t]
  );
  const getArrayParam = useCallback(
    (key: string, fallback: string[] = []) =>
      searchParams.get(key)?.split(",").filter(Boolean) ?? fallback,
    [searchParams]
  );

  const [selectedCard, setSelectedCard] = useState<CardWithCollectionData>();
  const [baseCard, setBaseCard] = useState<CardWithCollectionData>();
  const activeBaseCard = baseCard ?? selectedCard;
  const isDonModal = activeBaseCard?.category === DON_CATEGORY;
  const modalKey = `${isDonModal ? "don" : "card"}-${
    activeBaseCard?.id ?? "modal"
  }`;
  const [isOpen, setIsOpen] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<DropdownSearchHandle | null>(null);
  const mobileSearchRef = useRef<DropdownSearchHandle | null>(null);

  const [previewCard, setPreviewCard] = useState<CardWithCollectionData | null>(
    null
  );
  const [previewBaseCard, setPreviewBaseCard] =
    useState<CardWithCollectionData | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [skeletonLayout, setSkeletonLayout] = useState({
    columns: 3,
    count: 12,
  });

  const openCardPreview = useCallback(
    (card: CardWithCollectionData, base?: CardWithCollectionData) => {
      setPreviewCard(card);
      setPreviewBaseCard(base || card);
      setIsPreviewOpen(true);
    },
    []
  );

  const closeCardPreview = useCallback(() => {
    modalFamilyRequestRef.current += 1; // la familia que venía en camino ya no se aplica
    setIsPreviewOpen(false);
    setTimeout(() => {
      setPreviewCard(null);
      setPreviewBaseCard(null);
    }, 300);
  }, []);

  const getActiveSearchInput = useCallback(() => {
    if (mobileSearchRef.current?.isVisible()) return mobileSearchRef.current;
    if (desktopSearchRef.current?.isVisible()) return desktopSearchRef.current;
    return desktopSearchRef.current ?? mobileSearchRef.current;
  }, []);

  const getSkeletonLayout = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      return { columns: 3, count: 12 };
    }

    const width = container.clientWidth || 0;
    const height = container.clientHeight || 0;
    const columns =
      width >= 1536
        ? 8
        : width >= 1280
        ? 7
        : width >= 1024
        ? 6
        : width >= 768
        ? 5
        : width >= 640
        ? 4
        : 3;
    const gap = width >= 640 ? 12 : 8;
    const cardWidth = Math.max(1, (width - gap * (columns - 1)) / columns);
    const imageHeight = cardWidth * 1.4;
    const cardHeight = imageHeight + 36;
    const rows = Math.max(
      2,
      Math.ceil(height > 0 ? height / (cardHeight + gap) : 3)
    );

    return { columns, count: rows * columns };
  }, []);

  // Leer estado desde URL params
  const [search, setSearch] = useState(
    searchParams.get("search") ?? initialFilters.search ?? ""
  );
  const [selectedSearchSetId, setSelectedSearchSetId] = useState<number | null>(
    searchParams.get("searchSetId")
      ? Number.parseInt(searchParams.get("searchSetId") as string, 10)
      : initialFilters.searchSetId ?? null
  );
  const [showSearchTips, setShowSearchTips] = useState(false);
  const [showSearchHelp, setShowSearchHelp] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showSearchChips, setShowSearchChips] = useState(true);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const showSearchChipsRef = useRef(true);
  const [selectedColors, setSelectedColors] = useState<string[]>(
    getArrayParam("colors", initialFilters.colors ?? [])
  );
  // «Rojo y Azul» (la carta trae todos los colores elegidos) en vez de «Rojo o Azul».
  const [colorsAll, setColorsAll] = useState<boolean>(initialFilters.colorsAll === true);
  const [selectedSets, setSelectedSets] = useState<string[]>(
    getArrayParam("sets", initialFilters.sets ?? [])
  );
  const [selectedRarities, setSelectedRarities] = useState<string[]>(
    getArrayParam("rarities", initialFilters.rarities ?? [])
  );
  const [selectedBlocks, setSelectedBlocks] = useState<string[]>(
    getArrayParam("blocks", (initialFilters.regulationMarks ?? []).map(String))
  );
  // «Solo legales» (interruptor en la fila de filtros). Apagado = todas, las que no se juegan van marcadas.
  const [standardLegalOnly, setStandardLegalOnly] = useState<boolean>(initialFilters.standardLegal === true);
  const [selectedCosts, setSelectedCosts] = useState<string[]>(
    getArrayParam("costs", initialFilters.costs ?? [])
  );
  const [selectedPower, setSelectedPower] = useState<string[]>(
    getArrayParam("power", initialFilters.power ?? [])
  );
  const [selectedAttributes, setSelectedAttributes] = useState<string[]>(
    getArrayParam("attributes", initialFilters.attributes ?? [])
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    getArrayParam("categories", initialFilters.categories ?? [])
  );
  const [selectedEffects, setSelectedEffects] = useState<string[]>(
    getArrayParam("effects", initialFilters.effects ?? [])
  );
  const [selectedTypes, setSelectedTypes] = useState<string[]>(
    getArrayParam("types", initialFilters.types ?? [])
  );
  const [selectedCounter, setSelectedCounter] = useState<string>(
    searchParams.get("counter") ?? initialFilters.counter ?? ""
  );
  const [selectedTrigger, setSelectedTrigger] = useState<string>(
    searchParams.get("trigger") ?? initialFilters.trigger ?? ""
  );
  const normalizeSortValue = (value: string | null) => {
    switch (value) {
      case "Price high":
        return "price_high";
      case "Price low":
        return "price_low";
      case "Ascending code":
        return "code_asc";
      case "Descending code":
        return "code_desc";
      case "Most variants":
        return "most_variants";
      case "Less variants":
        return "less_variants";
      default:
        return value ?? "";
    }
  };

  const [selectedSort, setSelectedSort] = useState<string>(
    normalizeSortValue(searchParams.get("sort"))
  );
  const [selectedCodes, setSelectedCodes] = useState<string[]>(
    getArrayParam("codes", [])
  );
  const [selectedAltArts, setSelectedAltArts] = useState<string[]>(
    getArrayParam("altArts", initialFilters.altArts ?? [])
  );
  const selectedRegion = region;
  const [viewSelected, setViewSelected] = useState<
    "grid" | "list" | "alternate" | "text"
  >((searchParams.get("view") as any) || "list");

  const [showOnlyBaseCards, setShowOnlyBaseCards] = useState(false);
  const isPriceSort =
    selectedSort === "price_high" || selectedSort === "price_low";

  const [isModalOpen, setIsModalOpen] = useState(false);
  // Celular, ya abajo: «Filtros» abre el panel con TODOS los filtros, también los de la fila de rápidos.
  const [panelFull, setPanelFull] = useState(false);
  const [showFab, setShowFab] = useState(false);
  // Ya bajó lo bastante para que los filtros rápidos quedaran debajo de la fila fija del buscador (celular: sale la
  // barra de abajo). Con margen para que no parpadee.
  const [titleHidden, setTitleHidden] = useState(false);
  const titleHiddenRef = useRef(false);
  // «Juega con Ohara»: quien llega con un link ya filtrado viene por esas cartas, no lo ve.
  const [showStart] = useState(
    () =>
      !Object.entries(initialFilters).some(
        ([key, value]) => key !== "region" && key !== "sortBy" && (Array.isArray(value) ? value.length > 0 : Boolean(value))
      )
  );
  const [startDialogOpen, setStartDialogOpen] = useState(false);
  // Encabezado DENTRO de la lista (se va con el scroll): banner, fila del buscador (fija) y filtros rápidos.
  const bandRef = useRef<HTMLDivElement>(null);
  const searchRowRef = useRef<HTMLDivElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);
  /** scrollTop en el que los filtros rápidos ya pasaron debajo de la fila fija. */
  const quickHiddenAtRef = useRef(80);
  /** Dónde empiezan las cartas dentro del scroll (para la cuadrícula virtual del celular). */
  const [listOffset, setListOffset] = useState(0);
  /** Lo que había antes de «Limpiar» (para «Deshacer»). */
  const [undoClear, setUndoClear] = useState<{ id: number; snapshot: CardFilterSnapshot; baseOnly: boolean } | null>(null);
  const [isProVersion, setIsProVersion] = useState(false);
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [alternatesCards, setAlternatesCards] = useState<
    CardWithCollectionData[]
  >([]);
  const [currentCardIndex, setCurrentCardIndex] = useState<number>(-1);
  const modalFamilyRequestRef = useRef(0);

  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  useEffect(() => {
    if (!isAdmin || typeof window === "undefined") return;
    const storedValue = window.localStorage.getItem("card-list-price-field");
    if (storedValue === "marketPrice" || storedValue === "midPrice") {
      setPriceField(storedValue);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || typeof window === "undefined") return;
    window.localStorage.setItem("card-list-price-field", priceField);
  }, [isAdmin, priceField]);

  // Collection state - tracks which cards are in user's collection with quantities
  const [collectionCardIds, setCollectionCardIds] = useState<Map<string, number>>(new Map());
  const [addingToCollection, setAddingToCollection] = useState<Set<string>>(new Set());
  const [isCollectionSummaryLoading, setIsCollectionSummaryLoading] = useState(false);


  // Toggle card in collection (add if not present, remove if present)
  const handleToggleCollection = useCallback(async (cardId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (!session?.user) {
      showToast(tx("Inicia sesión", "Sign in"), "info");
      return;
    }

    if (addingToCollection.has(cardId)) return;

    const cardKey = String(cardId);
    const isInCollection = collectionCardIds.has(cardKey);
    const currentQty = collectionCardIds.get(cardKey) || 0;

    // Optimistic update - update UI immediately
    setCollectionCardIds(prev => {
      const newMap = new Map(prev);
      if (isInCollection) {
        newMap.delete(cardKey);
      } else {
        newMap.set(cardKey, 1);
      }
      return newMap;
    });

    // Show toast immediately
    if (!isInCollection) {
      showCollectionToast(1, true);
    }

    // Mark as in progress (for subtle indicator, not blocking)
    setAddingToCollection(prev => new Set(prev).add(cardKey));

    try {
      if (isInCollection) {
        // Remove from collection
        const response = await fetch(`/api/collection/cards?cardId=${cardKey}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          // Revert optimistic update on error
          setCollectionCardIds(prev => {
            const newMap = new Map(prev);
            newMap.set(cardKey, currentQty);
            return newMap;
          });
          showToast(tx("Error al quitar", "Couldn't remove it"), "error");
        }
      } else {
        // Add to collection
        const response = await fetch("/api/collection/cards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cardId: parseInt(cardKey, 10), quantity: 1 }),
        });

        if (!response.ok) {
          // Revert optimistic update on error
          setCollectionCardIds(prev => {
            const newMap = new Map(prev);
            newMap.delete(cardKey);
            return newMap;
          });
          showToast(tx("Error al agregar", "Couldn't add it"), "error");
        }
      }
    } catch (error) {
      console.error("Error toggling collection:", error);
      // Revert optimistic update on error
      setCollectionCardIds(prev => {
        const newMap = new Map(prev);
        if (isInCollection) {
          newMap.set(cardKey, currentQty);
        } else {
          newMap.delete(cardKey);
        }
        return newMap;
      });
      showToast(tx("Error de conexión", "Connection error"), "error");
    } finally {
      setAddingToCollection(prev => {
        const newSet = new Set(prev);
        newSet.delete(cardKey);
        return newSet;
      });
    }
  }, [session?.user, addingToCollection, collectionCardIds, showCollectionToast, showToast, tx]);



  useEffect(() => {
    if (typeof window === "undefined") return;
    const hasSeenModal = window.localStorage.getItem(SEARCH_MODAL_STORAGE_KEY);
    const hasSeenTips = window.localStorage.getItem(SEARCH_TIP_STORAGE_KEY);
    if (!hasSeenModal) {
      window.localStorage.setItem(SEARCH_MODAL_STORAGE_KEY, "1");
    }
    if (!hasSeenTips) {
      setShowSearchTips(true);
    }
  }, []);

  useEffect(() => {
    const paramRegion = searchParams.get("region");
    if (paramRegion && paramRegion !== region) {
      setRegion(paramRegion);
    }
  }, [region, searchParams, setRegion]);


  const markSearchTipsSeen = useCallback(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SEARCH_TIP_STORAGE_KEY, "1");
  }, []);

  const markSearchModalSeen = useCallback(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SEARCH_MODAL_STORAGE_KEY, "1");
  }, []);

  const handleSearchExample = useCallback(
    (value: string) => {
      setSelectedSearchSetId(null);
      setSearch(value);
      setShowSearchHelp(false);
      setShowSearchTips(false);
      markSearchTipsSeen();
    },
    [markSearchTipsSeen, setSearch]
  );

  const handleCloseSearchModal = useCallback(
    (showTips: boolean) => {
      setShowSearchModal(false);
      markSearchModalSeen();
      if (showTips) {
        setShowSearchTips(true);
      }
    },
    [markSearchModalSeen]
  );

  useEffect(() => {
    showSearchChipsRef.current = showSearchChips;
  }, [showSearchChips]);

  useEffect(() => {
    if (searchExamples.length === 0) return;
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % searchExamples.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [searchExamples.length]);

  const dynamicPlaceholder =
    searchExamples[placeholderIndex]?.label || t("common.searchPlaceholder");

  // Estado para trackear qué carta está siendo tocada (para mostrar badge en mobile)
  const [touchedCardId, setTouchedCardId] = useState<number | string | null>(
    null
  );

  // Función para calcular priority limit según ancho
  const calculatePriorityLimit = (width: number) => {
    if (width >= 1536) return 24; // 2xl: 8 cols × 3 rows
    if (width >= 1280) return 21; // xl: 7 cols × 3 rows
    if (width >= 1024) return 18; // lg: 6 cols × 3 rows
    if (width >= 768) return 15; // md: 5 cols × 3 rows
    return 6; // mobile: 3-4 cols × 2 rows
  };

  // Función para determinar tamaño de imagen según viewport
  const getImageSize = (width: number): "thumb" | "small" => {
    // Mobile usa "thumb" (200x280) para reducir ~40% de bytes vs "small" (300x420)
    // Desktop usa "small" para mejor calidad
    return width < 768 ? "thumb" : "small";
  };

  // Detectar viewport para optimizaciones - inicializar con valor correcto
  // Arrancan IGUAL que en el servidor (celular) y se ajustan al montar: leer window aquí hacía que el HTML del
  // servidor no coincidiera en escritorio. Mientras no se mide (viewportReady) se ven los esqueletos.
  const [priorityLimit, setPriorityLimit] = useState(6);
  const [isDesktop, setIsDesktop] = useState(false);
  const [imageSize, setImageSize] = useState<"thumb" | "small">("thumb");
  const [viewportReady, setViewportReady] = useState(false);

  useEffect(() => {
    const updateViewport = () => {
      const width = window.innerWidth;
      const desktop = width >= 768;
      setIsDesktop(desktop);
      setPriorityLimit(calculatePriorityLimit(width));
      setImageSize(getImageSize(width));
    };

    updateViewport();
    setViewportReady(true);
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  // ✅ OPTIMIZADO: filtros memorizados para llamadas al endpoint paginado
  const filters = useMemo<CardsFilters>(() => {
    const sortBy =
      selectedSort === "price_high" ||
      selectedSort === "price_low" ||
      selectedSort === "code_asc" ||
      selectedSort === "code_desc" ||
      selectedSort === "name_asc" ||
      selectedSort === "name_desc"
        ? (selectedSort as CardsFilters["sortBy"])
        : undefined;

    return {
      search: search.trim() || undefined,
      searchSetId: selectedSearchSetId ?? undefined,
      sets: selectedSets.length > 0 ? selectedSets : undefined,
      setCodes: selectedCodes.length > 0 ? selectedCodes : undefined,
      colors: selectedColors.length > 0 ? selectedColors : undefined,
      colorsAll: colorsAll && selectedColors.length > 1 ? true : undefined,
      rarities: selectedRarities.length > 0 ? selectedRarities : undefined,
      regulationMarks:
        selectedBlocks.length > 0
          ? selectedBlocks.map((b) => parseInt(b, 10)).filter((n) => !Number.isNaN(n))
          : undefined,
      standardLegal: standardLegalOnly ? true : undefined,
      categories:
        selectedCategories.length > 0 ? selectedCategories : undefined,
      costs: selectedCosts.length > 0 ? selectedCosts : undefined,
      power: selectedPower.length > 0 ? selectedPower : undefined,
      attributes:
        selectedAttributes.length > 0 ? selectedAttributes : undefined,
      types: selectedTypes.length > 0 ? selectedTypes : undefined,
      effects: selectedEffects.length > 0 ? selectedEffects : undefined,
      altArts: selectedAltArts.length > 0 ? selectedAltArts : undefined,
      region: selectedRegion || undefined,
      counter:
        selectedCounter && selectedCounter !== NO_COUNTER_LABEL
          ? selectedCounter
          : undefined,
      trigger:
        selectedTrigger && selectedTrigger !== NO_TRIGGER_LABEL
          ? selectedTrigger
          : undefined,
      sortBy,
      baseOnly: showOnlyBaseCards ? true : undefined,
    };
  }, [
    search,
    selectedSearchSetId,
    selectedCodes,
    selectedSets,
    selectedColors,
    colorsAll,
    selectedRarities,
    selectedBlocks,
    standardLegalOnly,
    selectedCategories,
    selectedCosts,
    selectedPower,
    selectedAttributes,
    selectedTypes,
    selectedEffects,
    selectedAltArts,
    selectedRegion,
    selectedCounter,
    selectedTrigger,
    selectedSort,
    showOnlyBaseCards,
  ]);

  const filtersSignature = useMemo(
    () => serializeFiltersForKey(filters),
    [filters]
  );

  // El texto que dejó el set elegido. Mientras siga al principio, lo que se escriba después busca DENTRO de ese set.
  const searchSetLabelRef = useRef(selectedSearchSetId !== null ? search.trim() : "");
  const handleSearchInputChange = useCallback((value: string) => {
    const label = searchSetLabelRef.current;
    const keepsSet = Boolean(label) && (value.trim() === label || value.startsWith(`${label} `));
    if (!keepsSet) setSelectedSearchSetId(null);
  }, []);

  const handleSearchSuggestionSelect = useCallback(
    (suggestionId: number | string, label: string) => {
      searchSetLabelRef.current = label.trim();
      const numericId =
        typeof suggestionId === "number"
          ? suggestionId
          : Number.parseInt(String(suggestionId), 10);
      setSelectedSearchSetId(Number.isInteger(numericId) ? numericId : null);
    },
    []
  );

  const initialFiltersSignatureRef = useRef<string | null>(null);
  if (initialFiltersSignatureRef.current === null) {
    initialFiltersSignatureRef.current = filtersSignature;
  }
  const matchesInitialFilters =
    initialFiltersSignatureRef.current === filtersSignature;
  const prefetchedInitialNextPageRef = useRef(false);

  useEffect(() => {
    prefetchedInitialNextPageRef.current = false;
  }, [filtersSignature]);

  const fullQueryFilters = useMemo<CardsFilters>(() => ({}), []);

  const initialQueryData = useMemo(() => {
    if (!initialData || !matchesInitialFilters) return undefined;
    return {
      pages: [initialData],
      pageParams: [null],
    };
  }, [initialData, matchesInitialFilters]);

  const {
    cards,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    isLoading,
    error: cardsError,
    queryKey: paginatedQueryKey,
    totalCount,
  } = usePaginatedCards(filters, {
    limit: PAGE_SIZE,
    initialData: initialQueryData,
  });

  useEffect(() => {
    if (cardsError) {
      console.error("Error al cargar cartas paginadas:", cardsError);
    }
  }, [cardsError]);

  useEffect(() => {
    if (status === "loading") {
      setIsCollectionSummaryLoading(true);
      return;
    }
    if (!session?.user) {
      setCollectionCardIds(new Map());
      setIsCollectionSummaryLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsCollectionSummaryLoading(true);

    fetch("/api/collection/summary", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to fetch collection summary");
        }
        return response.json();
      })
      .then((data: { items?: Array<{ cardId: number; quantity: number }> }) => {
        const next = new Map<string, number>();
        data.items?.forEach((item) => {
          if (item.quantity > 0) {
            next.set(String(item.cardId), item.quantity);
          }
        });
        setCollectionCardIds(next);
      })
      .catch((error) => {
        if (error?.name === "AbortError") return;
        console.error("Error fetching collection summary:", error);
      })
      .finally(() => {
        setIsCollectionSummaryLoading(false);
      });

    return () => controller.abort();
  }, [session?.user, status]);

  const showCollectionToggle =
    status !== "loading" && !isCollectionSummaryLoading;

  const { data: countData, isFetching: isCounting } = useCardsCount(filters);

  useEffect(() => {
    if (
      isDesktop &&
      hasNextPage &&
      !isFetchingNextPage &&
      !isFetching &&
      !prefetchedInitialNextPageRef.current &&
      cards?.length &&
      cards.length <= PAGE_SIZE
    ) {
      prefetchedInitialNextPageRef.current = true;
      fetchNextPage().catch(() => {
        prefetchedInitialNextPageRef.current = false;
      });
    }
  }, [
    isDesktop,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    fetchNextPage,
    cards?.length,
  ]);


  // ✅ Datos ahora vienen de TanStack Query (arriba)

  const BATCH_SIZE = PAGE_SIZE;
  const LOAD_THRESHOLD_PX = 3000; // Reducido de 10000 para mejor performance
  const DEFAULT_VISIBLE_COUNT = BATCH_SIZE;
  const SCROLL_RESET_COUNT = BATCH_SIZE;
  const [visibleCount, setVisibleCount] = useState(DEFAULT_VISIBLE_COUNT);
  const isLoadingMoreRef = useRef(false);
  const queuedVisibleCountRef = useRef<number | null>(null);

  // Refs para throttle del scroll
  const showFabRef = useRef(false);
  const scrollRafRef = useRef<number | null>(null);

  // Medidas del encabezado (cambian con los filtros elegidos, las pastillas o el ancho): solo al cambiar de tamaño.
  useEffect(() => {
    const measure = () => {
      const row = searchRowRef.current;
      const quick = quickRef.current;
      const list = listTopRef.current;
      if (row && quick) quickHiddenAtRef.current = Math.max(24, quick.offsetTop + quick.offsetHeight - row.offsetHeight);
      if (list) {
        const next = list.offsetTop + (parseFloat(getComputedStyle(list).paddingTop) || 0);
        setListOffset((prev) => (Math.abs(prev - next) < 1 ? prev : next));
        // Con pocas cartas (o ninguna) la lista sigue llenando la pantalla: así el banner siempre puede irse al filtrar.
        const box = scrollContainerRef.current?.clientHeight ?? 0;
        const banner = bandRef.current?.offsetHeight ?? 0;
        scrollContainerRef.current?.style.setProperty("--oh-stuck-at", `${banner}px`);
        list.style.minHeight = banner ? `${Math.max(0, box - (list.offsetTop - banner))}px` : "";
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    [scrollContainerRef.current, bandRef.current, searchRowRef.current, quickRef.current].forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const handleScrollToTop = useCallback(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setVisibleCount(SCROLL_RESET_COUNT);
  }, []);

  // Cleanup RAF on unmount
  useEffect(() => {
    return () => {
      if (scrollRafRef.current) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);


  const dataSource = useMemo(() => {
    if (cards?.length) {
      return cards;
    }
    if (matchesInitialFilters) {
      return initialData?.items ?? [];
    }
    return [];
  }, [cards, initialData, matchesInitialFilters]);

  // Usar las funciones estáticas definidas fuera del componente
  const getCardPriceValue = useCallback(
    (card: CardWithCollectionData) => getCardPriceValueStatic(card, priceField),
    [priceField]
  );
  const formatCurrency = formatCurrencyStatic;

  const filteredCards = useMemo(() => {
    if (!dataSource?.length) return [];
    const clientSearch = selectedSearchSetId ? "" : clientSearchOf(search, selectedAltArts.length > 0);

    const normalizedCards = dataSource.map((card) => {
      let nextCard = card;

      if (card.alternates?.length) {
        const filteredByActiveSearch = card.alternates.filter((alt) =>
          cardMatchesActiveFilters(alt, {
            search: clientSearch,
            selectedSets,
            selectedCodes,
            selectedAltArts,
          })
        );
        if (filteredByActiveSearch.length !== card.alternates.length) {
          nextCard = { ...nextCard, alternates: filteredByActiveSearch };
        }
      }

      // Filtrar alternates pro (client-side porque es específico del usuario)
      if (!isProVersion && nextCard.alternates && nextCard.alternates.length > 0) {
        const filteredAlts = nextCard.alternates.filter(
          (alt) => alt.isPro === false
        );
        if (filteredAlts.length !== nextCard.alternates.length) {
          nextCard = { ...nextCard, alternates: filteredAlts };
        }
      }
      // «Solo cartas base» NO les quita las alternas: la cuadrícula ya las esconde (`visibleCardsData`) y el visor de la
      // carta debe enseñar sus variantes (dueño 2026-12-21: «en el modal de variantes sí deberían aparecer»).
      return nextCard;
    }).filter((card) => {
      const baseMatches = cardMatchesActiveFilters(card, {
        search: clientSearch,
        selectedSets,
        selectedCodes,
        selectedAltArts,
      });

      // Con «Solo cartas base» la carta base es la que tiene que cumplir (sus alternas se ven solo en el visor).
      if (showOnlyBaseCards) return baseMatches;
      return baseMatches || (card.alternates?.length ?? 0) > 0;
    });

    // Para ordenamiento por precio, el backend ya devuelve las cartas ordenadas
    if (isPriceSort) {
      return normalizedCards;
    }

    // Para otros ordenamientos, usar la lógica original
    const sortedCards = [...normalizedCards];

    if (selectedSort === "most_variants") {
      sortedCards.sort(
        (a, b) => (b.alternates?.length ?? 0) - (a.alternates?.length ?? 0)
      );
    } else if (selectedSort === "less_variants") {
      sortedCards.sort(
        (a, b) => (a.alternates?.length ?? 0) - (b.alternates?.length ?? 0)
      );
    } else if (selectedSort === "code_asc") {
      sortedCards.sort((a, b) => a.code.localeCompare(b.code));
    } else if (selectedSort === "code_desc") {
      sortedCards.sort((a, b) => b.code.localeCompare(a.code));
    } else if (selectedSort === "name_asc") {
      sortedCards.sort((a, b) => a.name.localeCompare(b.name));
    } else if (selectedSort === "name_desc") {
      sortedCards.sort((a, b) => b.name.localeCompare(a.name));
    } else {
      sortedCards.sort(sortByCollectionOrder);
    }

    return sortedCards;
  }, [
    dataSource,
    isProVersion,
    selectedSort,
    isPriceSort,
    showOnlyBaseCards,
    search,
    selectedSearchSetId,
    selectedSets,
    selectedCodes,
    selectedAltArts,
  ]);

  const handleOpenCard = useCallback(
    (card: CardWithCollectionData, base: CardWithCollectionData) => {
      const requestId = ++modalFamilyRequestRef.current;
      const filterModalAlternates = (alternates: CardWithCollectionData[]) =>
        alternates.filter((item) =>
          cardMatchesRegionSelection(item, selectedRegions)
        );

      const hydrateModalFamily = async () => {
        try {
          const response = await fetch(
            `/api/admin/cards/code/${encodeURIComponent(base.code)}?includeAlternates=true&region=${encodeURIComponent(
              selectedRegion || "US"
            )}&cardId=${encodeURIComponent(String(card.id))}`,
            { cache: "no-store" }
          );
          if (!response.ok) {
            throw new Error("Failed to fetch card family");
          }

          const data = (await response.json()) as {
            card?: CardWithCollectionData;
            alternates?: CardWithCollectionData[];
          };

          if (modalFamilyRequestRef.current !== requestId || !data?.card) {
            return;
          }

          const fetchedBase = data.card;
          const fetchedAlternates = filterModalAlternates(
            Array.isArray(data.alternates) ? data.alternates : []
          );
          const matchedSelected =
            [fetchedBase, ...fetchedAlternates].find(
              (item) => String(item.id) === String(card.id)
            ) ?? card;

          if (!isDesktop) {
            // Celular: el detalle (CardPreviewDialog) toma las versiones de `base.alternates`, que en la lista a veces
            // vienen vacías (cada alterna sale como su propia carta): se le pasan las de la familia completa.
            setPreviewBaseCard({ ...fetchedBase, alternates: fetchedAlternates });
            setPreviewCard(matchedSelected);
            return;
          }
          setBaseCard(fetchedBase);
          setAlternatesCards(fetchedAlternates);
          setSelectedCard(matchedSelected);
        } catch (error) {
          console.error("Error hydrating card family for modal:", error);
        }
      };

      if (isDesktop) {
        const cardIndex = filteredCards.findIndex(
          (c) => (c._id || c.id) === (base._id || base.id)
        );
        const visibleAlternates = filterModalAlternates(base.alternates || []);
        setCurrentCardIndex(cardIndex);
        setSelectedCard(card);
        setBaseCard(base);
        setAlternatesCards(visibleAlternates);
        setIsOpen(true);
        void hydrateModalFamily();
        return;
      }
      openCardPreview(card, base);
      void hydrateModalFamily();
    },
    [
      isDesktop,
      filteredCards,
      selectedRegion,
      openCardPreview,
      setCurrentCardIndex,
      setSelectedCard,
      setBaseCard,
      setAlternatesCards,
      setIsOpen,
    ]
  );

  // Scroll handler optimizado con throttle via requestAnimationFrame
  // Definido después de filteredCards para evitar referencia antes de declaración
  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const target = e.target as HTMLDivElement;
      const { scrollTop, clientHeight, scrollHeight } = target;

      if (scrollTop > 120 && showSearchChipsRef.current) {
        showSearchChipsRef.current = false;
        setShowSearchChips(false);
      }

      const hideAt = quickHiddenAtRef.current;
      const nextTitleHidden = titleHiddenRef.current ? scrollTop > hideAt - 24 : scrollTop > hideAt;
      if (nextTitleHidden !== titleHiddenRef.current) {
        titleHiddenRef.current = nextTitleHidden;
        setTitleHidden(nextTitleHidden);
      }

      // Actualizar FAB solo si cambió el estado (sin setState innecesario)
      const shouldShowFab = scrollTop > 100;
      if (showFabRef.current !== shouldShowFab) {
        showFabRef.current = shouldShowFab;
        // Usar RAF para el setState del FAB
        if (scrollRafRef.current) {
          cancelAnimationFrame(scrollRafRef.current);
        }
        scrollRafRef.current = requestAnimationFrame(() => {
          setShowFab(shouldShowFab);
        });
      }

      // Lógica de carga infinita (no necesita throttle, ya tiene guards)
      const remaining = scrollHeight - (scrollTop + clientHeight);
      if (remaining <= LOAD_THRESHOLD_PX && !isLoadingMoreRef.current) {
        if (visibleCount < filteredCards.length) {
          isLoadingMoreRef.current = true;
          setVisibleCount((prev) =>
            Math.min(prev + BATCH_SIZE, filteredCards.length)
          );
          requestAnimationFrame(() => {
            isLoadingMoreRef.current = false;
          });
        } else if (hasNextPage && !isFetchingNextPage) {
          isLoadingMoreRef.current = true;
          queuedVisibleCountRef.current = visibleCount + BATCH_SIZE;
          fetchNextPage()
            .catch(() => {
              queuedVisibleCountRef.current = null;
            })
            .finally(() => {
              isLoadingMoreRef.current = false;
            });
        }
      }
    },
    [
      visibleCount,
      filteredCards.length,
      hasNextPage,
      isFetchingNextPage,
      fetchNextPage,
      BATCH_SIZE,
      LOAD_THRESHOLD_PX,
    ]
  );

  // Pre-calcular datos de cartas visibles para evitar IIFE en render
  const visibleCardsData = useMemo(() => {
    const result: Array<{
      card: CardWithCollectionData;
      filteredAlts: CardWithCollectionData[];
      isBaseMatch: boolean;
      baseCardIndex: number;
      cardIndex: number;
    }> = [];

    let globalIndex = 0;
    const cardsToProcess = filteredCards.slice(0, visibleCount);
    const clientSearch = selectedSearchSetId ? "" : clientSearchOf(search, selectedAltArts.length > 0);

    cardsToProcess.forEach((card, index) => {
      const filteredAlts = showOnlyBaseCards
        ? []
        : card.alternates ?? [];

      const isBaseMatch = cardMatchesActiveFilters(card, {
        search: clientSearch,
        selectedSets,
        selectedCodes,
        selectedAltArts,
      });

      if (!isBaseMatch && filteredAlts.length === 0) return;

      const baseCardIndex = globalIndex;
      if (isBaseMatch) globalIndex++;

      // Asignar índices a alternates
      const altsWithIndex = filteredAlts.map((alt) => {
        const altIdx = globalIndex++;
        return { ...alt, _globalIndex: altIdx };
      });

      result.push({
        card,
        filteredAlts: altsWithIndex,
        isBaseMatch,
        baseCardIndex,
        cardIndex: index,
      });
    });

    return result;
  }, [
    filteredCards,
    visibleCount,
    showOnlyBaseCards,
    search,
    selectedSearchSetId,
    selectedSets,
    selectedCodes,
    selectedAltArts,
  ]);

  // Resetear ordenamiento por precio cuando cambien de vista
  useEffect(() => {
    if (viewSelected !== "list" && isPriceSort) {
      setSelectedSort("");
    }
  }, [viewSelected, isPriceSort]);

  // Scroll to top y resetear visibleCount cuando cambien filtros
  useEffect(() => {
    // Regresa a las primeras cartas, no al banner de arriba.
    const scroller = scrollContainerRef.current;
    scroller?.scrollTo({ top: Math.min(scroller.scrollTop, bandRef.current?.offsetHeight ?? 0), behavior: "smooth" });
    setVisibleCount(SCROLL_RESET_COUNT);
    isLoadingMoreRef.current = false;
    queuedVisibleCountRef.current = null;
  }, [
    viewSelected,
    search,
    selectedColors,
    colorsAll,
    selectedSets,
    selectedRarities,
    selectedCosts,
    selectedPower,
    selectedAttributes,
    selectedCategories,
    selectedEffects,
    selectedTypes,
    selectedCounter,
    selectedTrigger,
    selectedSort,
    selectedCodes,
    selectedAltArts,
    selectedRegion,
  ]);

  // Buscar, filtrar, ordenar o cambiar de vista quita «Juega con Ohara» igual que al bajar: la lista se desliza hasta
  // pasarlo (scroll nativo, sin animar alturas). Queda arriba por si quiere regresar. Va DESPUÉS del efecto de arriba.
  const hideStart = useCallback(() => {
    const scroller = scrollContainerRef.current;
    const banner = bandRef.current?.offsetHeight ?? 0;
    if (scroller && banner && scroller.scrollTop < banner) scroller.scrollTo({ top: banner, behavior: "smooth" });
  }, []);
  // La región no cuenta: se acomoda sola al cargar la página.
  const browseSignature = JSON.stringify([{ ...filters, region: undefined }, viewSelected]);
  const browseSignatureRef = useRef(browseSignature);
  useEffect(() => {
    if (browseSignatureRef.current === browseSignature) return;
    browseSignatureRef.current = browseSignature;
    hideStart();
  }, [browseSignature, hideStart]);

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
      setVisibleCount(Math.min(BATCH_SIZE, filteredCards.length));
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

  const totalResults =
    countData ??
    (matchesInitialFilters ? initialData?.totalCount : undefined) ??
    totalCount ??
    filteredCards.length;
  const showInitialOverlay =
    (dataSource.length === 0 && (isLoading || isFetching)) || !viewportReady;

  useEffect(() => {
    if (!showInitialOverlay) return;
    const update = () => setSkeletonLayout(getSkeletonLayout());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [showInitialOverlay, getSkeletonLayout]);

  useEffect(() => {
    const handleGlobalSearchShortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      const isAnyModalOpen =
        isOpen ||
        isPreviewOpen ||
        showSearchModal ||
        showSearchHelp ||
        isModalOpen ||
        startDialogOpen ||
        showLargeImage;

      if (isAnyModalOpen) return;

      const searchInput = getActiveSearchInput();
      if (!searchInput) return;

      const target = event.target;
      const searchIsFocused = searchInput.isFocused();
      const isEditableTarget = isEditableElement(target);

      if (event.key === "Escape") {
        if (searchIsFocused) {
          if (searchInput.hasText()) {
            event.preventDefault();
            searchInput.clear();
          }
          return;
        }

        if (isEditableTarget) return;

        event.preventDefault();
        searchInput.focus();
        return;
      }

      if (event.key === "Enter") {
        // Enter sobre un botón o link lo activa; no se lo quita el buscador.
        if (searchIsFocused || isEditableTarget || (target instanceof Element && target.closest("button, a"))) return;
        event.preventDefault();
        searchInput.focus();
      }
    };

    window.addEventListener("keydown", handleGlobalSearchShortcuts);
    return () =>
      window.removeEventListener("keydown", handleGlobalSearchShortcuts);
  }, [
    getActiveSearchInput,
    isModalOpen,
    isOpen,
    isPreviewOpen,
    showLargeImage,
    showSearchHelp,
    showSearchModal,
    startDialogOpen,
  ]);

  // Mostrar error si falla la carga
  if (cardsError) {
    return (
      <div className="flex min-h-[70dvh] items-center justify-center bg-oh-bg px-4">
        <OhEmptyState
          icon={<AlertCircle className="h-6 w-6" aria-hidden />}
          title={tx("Error al cargar cartas", "Couldn't load cards")}
          description={
            cardsError instanceof Error
              ? cardsError.message
              : tx("Ocurrió un error inesperado", "Something unexpected went wrong")
          }
        />
      </div>
    );
  }

  // Funciones de navegación entre cartas principales
  const handleNavigatePrevious = () => {
    if (currentCardIndex > 0) {
      const previousCard = filteredCards[currentCardIndex - 1];
      const previousAlternates = (previousCard.alternates || []).filter((alt) =>
        cardMatchesRegionSelection(alt, selectedRegions)
      );
      setBaseCard(previousCard);
      setSelectedCard(previousCard);
      setAlternatesCards(previousAlternates);
      setCurrentCardIndex(currentCardIndex - 1);
    }
  };

  const handleNavigateNext = () => {
    if (currentCardIndex < filteredCards.length - 1) {
      const nextCard = filteredCards[currentCardIndex + 1];
      const nextAlternates = (nextCard.alternates || []).filter((alt) =>
        cardMatchesRegionSelection(alt, selectedRegions)
      );
      setBaseCard(nextCard);
      setSelectedCard(nextCard);
      setAlternatesCards(nextAlternates);
      setCurrentCardIndex(currentCardIndex + 1);
    }
  };

  // Filtros estándar (los mismos de /proxies e /intercambios): panel, pastillas de lo filtrado y «Limpiar todo».
  const cardFilterValues: CardFilterValues = {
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
    selectedBlocks,
    setSelectedBlocks,
    standardLegalOnly,
    setStandardLegalOnly,
  };
  const cardQuick = useCardQuick();
  const sortChoices = [
    { value: "default", label: tx("Colección", "Collection") },
    ...sortOptions.map((option) => ({ value: option.value, label: option.label })),
  ];
  const activeFilterChips: ActiveFilterChip[] = [
    ...cardFilterChips(cardFilterValues, cardQuick),
  ];
  // El orden ya no es filtro (tiene su botón): no cuenta, no sale en las pastillas y «Limpiar» no lo toca.
  const activeFilterCount = countCardFilters(cardFilterValues, cardQuick);
  // Celular, ya bajó: los filtros rápidos se escondieron, así que «Filtros» abre TODOS y cuenta todos (menos «Solo
  // legales», que tiene su botón en la barra de abajo).
  const mobileScrolled = titleHidden && !isDesktop;
  const fullFilterCount = countCardFilters(cardFilterValues) - (standardLegalOnly ? 1 : 0);
  const anyFilter = countCardFilters(cardFilterValues) > 0 || showOnlyBaseCards;
  // «Limpiar» con «Deshacer» (dueño 2026-12-22): antes de borrar se guarda la foto de los filtros; el aviso se va solo,
  // o en cuanto se cambia otro filtro (deshacer ya pisaría lo nuevo).
  const filterSignature = JSON.stringify([snapshotCardFilters(cardFilterValues), showOnlyBaseCards]);
  const filtersEmpty = filterSignature === EMPTY_FILTER_SIGNATURE;
  useEffect(() => {
    if (undoClear && !filtersEmpty) setUndoClear(null);
  }, [undoClear, filtersEmpty]);
  const clearEverything = () => {
    if (!anyFilter) return;
    const snapshot = snapshotCardFilters(cardFilterValues);
    const baseOnly = showOnlyBaseCards;
    clearCardFilters(cardFilterValues);
    setShowOnlyBaseCards(false);
    setUndoClear((prev) => ({ id: (prev?.id ?? 0) + 1, snapshot, baseOnly }));
  };
  const undoClearFilters = () => {
    if (!undoClear) return;
    restoreCardFilters(cardFilterValues, undoClear.snapshot);
    setShowOnlyBaseCards(undoClear.baseOnly);
    setUndoClear(null);
  };

  const hasPreviousCard = currentCardIndex > 0;
  const hasNextCard = currentCardIndex < filteredCards.length - 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-oh-bg">
      {/* Encabezado y filtros */}
      <div className="w-full bg-oh-bg">
        <CardFiltersPanel
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
          filters={cardFilterValues}
          totalResults={Number(totalResults ?? 0)}
          after={
            isAdmin ? (
              <FilterSection icon={<BadgeDollarSign className="h-4 w-4" />} label={tx("Precio que se muestra", "Price shown")}>
                <FilterChoice
                  options={[
                    { value: "marketPrice", label: "Market Price" },
                    { value: "midPrice", label: "Listed Median" },
                  ]}
                  value={priceField}
                  onChange={(value) => setPriceField(value as PriceField)}
                />
              </FilterSection>
            ) : null
          }
          quick={panelFull ? undefined : cardQuick}
        />

        {/* Celular = hoja desde abajo; escritorio = diálogo al centro (ResponsiveModal, la pieza de toda la web). */}
        <ResponsiveModal
          open={showSearchModal}
          onOpenChange={(open) => {
            if (!open) handleCloseSearchModal(true);
          }}
          title={t("cardList.search.modalTitle")}
          description={t("cardList.search.modalDescription")}
          footer={
            <div className="flex gap-3">
              <OhButton
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  markSearchTipsSeen();
                  handleCloseSearchModal(false);
                }}
              >
                {t("cardList.search.modalDismiss")}
              </OhButton>
              <OhButton
                className="flex-1"
                onClick={() => {
                  setShowSearchHelp(true);
                  handleCloseSearchModal(false);
                }}
              >
                {t("cardList.search.examplesCta")}
              </OhButton>
            </div>
          }
        >
          <div className="flex flex-col gap-2">
            {searchExamples.slice(0, 4).map((example) => (
              <div key={`modal-${example.label}`} className="rounded-oh-control border border-oh-border bg-oh-muted px-4 py-3">
                <div className="text-sm font-semibold text-oh-ink">{example.label}</div>
                <div className="text-xs text-oh-subtle">{example.description}</div>
              </div>
            ))}
          </div>
        </ResponsiveModal>

        <ResponsiveModal
          open={showSearchHelp}
          onOpenChange={setShowSearchHelp}
          title={t("cardList.search.helpTitle")}
          description={t("cardList.search.helpSubtitle")}
        >
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-sm text-oh-subtle">{t("cardList.search.helpHint")}</p>
            {searchExamples.map((example) => (
              <button
                key={`help-${example.label}`}
                type="button"
                onClick={() => handleSearchExample(example.label)}
                className="oh-press w-full rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 py-3 text-left outline-none transition-colors hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
              >
                <div className="text-sm font-semibold text-oh-ink">{example.label}</div>
                <div className="text-xs text-oh-subtle">{example.description}</div>
              </button>
            ))}
          </div>
        </ResponsiveModal>

      </div>

      <div
        className="relative min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-y-contain"
        ref={scrollContainerRef}
        onScroll={handleScroll}
      >
        {/* «Juega con Ohara» en lugar del título «Cartas» (dueño 2026-12-31). Va DENTRO de la lista y se va con el scroll. */}
        <h1 className="sr-only">{tx("Cartas", "Cards")}</h1>
        <div ref={bandRef}>{showStart ? <StartBanner initial={start} onDialog={setStartDialogOpen} /> : null}</div>
        {/* Buscador + Filtros (como /lists y /proxies): igual en celular y escritorio; los filtros abren el MISMO panel.
            Se pega arriba con CSS (`sticky`), sin JS al bajar, como en Proxies e Intercambios. Celular: solo se pega la fila
            del buscador (+ Ordenar + Filtros); los filtros rápidos se van con el scroll (por eso el envoltorio es `contents`:
            así la fila se pega en toda la lista) y abajo sale `CardsMobileBar`; ya abajo, Filtros abre TODOS. Escritorio: se
            pegan la fila y los filtros rápidos. */}
        <div className="contents oh-sticky-bar md:sticky md:top-0 md:z-20 md:flex md:flex-col md:border-b md:border-oh-border md:bg-oh-bg md:px-8 md:pb-3 md:pt-5">
          <div
            ref={searchRowRef}
            className="oh-sticky-bar sticky top-0 z-20 flex items-center gap-2 bg-oh-bg px-4 py-3 md:static md:z-auto md:animate-none md:bg-transparent md:p-0"
          >
            <div className="min-w-0 flex-1 md:max-w-xl">
              <DropdownSearch
                ref={mobileSearchRef}
                search={search}
                setSearch={setSearch}
                placeholder={`${t("cardList.search.placeholderPrefix")} ${dynamicPlaceholder}`}
                suggestionsEndpoint="/api/cards/search-suggestions"
                onSuggestionSelect={(suggestion) => handleSearchSuggestionSelect(suggestion.id, suggestion.value)}
                onSearchInputChange={(value) => {
                  handleSearchInputChange(value);
                  if (value.trim()) hideStart();
                }}
              />
            </div>
            <OhIconButton
              onClick={() => setShowSearchHelp(true)}
              aria-label={t("cardList.search.helpButton")}
              title={t("cardList.search.helpButton")}
              className="hidden h-12 w-12 md:inline-flex"
            >
              <HelpCircle className="h-5 w-5" aria-hidden />
            </OhIconButton>
            <SortButton
              options={sortChoices}
              value={selectedSort || "default"}
              defaultValue="default"
              onChange={(value) => setSelectedSort(value === "default" ? "" : value)}
            />
            <FiltersButton
              count={mobileScrolled ? fullFilterCount : activeFilterCount}
              onClick={() => {
                setPanelFull(mobileScrolled);
                setIsModalOpen(true);
              }}
              label={mobileScrolled ? tx("Filtros", "Filters") : tx("Más filtros", "More filters")}
            />
            <OhSegmented
              ariaLabel={t("view.title")}
              className="ml-auto hidden shrink-0 md:inline-flex"
              value={viewSelected}
              onChange={setViewSelected}
              options={[
                { value: "list", label: t("view.images") },
                { value: "alternate", label: t("view.alternates") },
                { value: "text", label: t("view.description") },
              ]}
            />
          </div>
          <div ref={quickRef} className="border-b border-oh-border px-4 pb-3 md:border-0 md:p-0">
            <CardQuickFilters
              filters={cardFilterValues}
              canClear={anyFilter}
              onClearAll={clearEverything}
              baseOnly={{ on: showOnlyBaseCards, onChange: setShowOnlyBaseCards }}
              totalResults={!isCounting && typeof totalResults === "number" ? totalResults : undefined}
              className="md:mt-3"
            />
            <ActiveFilterChips chips={activeFilterChips} onClearAll={clearEverything} hideClear className="mt-3" />
          </div>
        </div>
        <div ref={listTopRef} className="relative px-4 pb-28 pt-4 md:px-8 md:pb-6 md:pt-6">
        {showInitialOverlay && (
          <div className="absolute inset-0 z-10 bg-oh-bg px-4 pt-4 md:px-8 md:pt-6">
            <div
              className="grid gap-x-2.5 gap-y-5 md:gap-x-4 md:gap-y-6"
              style={{
                gridTemplateColumns: `repeat(${skeletonLayout.columns}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: skeletonLayout.count }).map((_, index) => (
                <div key={`skeleton-card-${index}`} className="flex w-full flex-col gap-2">
                  <OhSkeleton className="aspect-[2.5/3.5] w-full !rounded-[10px]" />
                  <OhSkeleton className="h-3 w-3/4 !rounded-full" />
                  <OhSkeleton className="h-3 w-1/2 !rounded-full" />
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={
            showInitialOverlay
              ? "opacity-0 pointer-events-none select-none"
              : ""
          }
        >
          {showFab && isDesktop && <FAB onClick={handleScrollToTop} />}
          <UndoNotice
            notice={undoClear ? { id: undoClear.id, message: tx("Filtros borrados", "Filters cleared") } : null}
            onUndo={undoClearFilters}
            onDismiss={() => setUndoClear(null)}
            className={mobileScrolled ? "bottom-[calc(var(--oh-tabbar-h,64px)+env(safe-area-inset-bottom)+96px)]" : undefined}
          />
          <CardsMobileBar
            visible={mobileScrolled}
            canClear={anyFilter}
            onClear={clearEverything}
            legal={{ on: standardLegalOnly, onChange: setStandardLegalOnly }}
            baseOnly={{ on: showOnlyBaseCards, onChange: setShowOnlyBaseCards }}
            onScrollTop={handleScrollToTop}
          />

          {!showInitialOverlay && filteredCards.length === 0 ? (
            <OhEmptyState
              icon={<SlidersHorizontal className="h-6 w-6" aria-hidden />}
              title={tx("Sin cartas", "No cards")}
              description={
                standardLegalOnly
                  ? tx(
                      "No hay cartas que se jueguen en Standard con esta búsqueda. Puede que ya haya rotado o esté baneada.",
                      "No Standard-legal cards match this search. They may have rotated or been banned."
                    )
                  : t("cardList.noResults")
              }
              action={
                standardLegalOnly ? (
                  <OhButton variant="secondary" onClick={() => setStandardLegalOnly(false)}>
                    {tx("Ver también las que no se juegan", "Also show cards that aren't legal")}
                  </OhButton>
                ) : undefined
              }
            />
          ) : (
            <>
              {viewSelected === "list" && (
                <>
                  {/* Mobile: Virtualized Grid */}
                  {!isDesktop && (
                    <VirtualizedCardGrid
                      cards={visibleCardsData}
                      onCardClick={handleOpenCard}
                      imageSize={imageSize}
                      priorityLimit={priorityLimit}
                      formatCurrency={formatCurrency}
                      getCardPriceValue={getCardPriceValue}
                      scrollContainerRef={
                        scrollContainerRef as React.RefObject<HTMLDivElement>
                      }
                      scrollMargin={listOffset}
                      touchedCardId={touchedCardId}
                      setTouchedCardId={setTouchedCardId}
                      isDesktop={isDesktop}
                      hasNextPage={hasNextPage}
                      isFetchingNextPage={isFetchingNextPage}
                      fetchNextPage={fetchNextPage}
                      collectionCardIds={collectionCardIds}
                      addingToCollection={addingToCollection}
                    />
                  )}

                  {/* Desktop: Regular Grid (CardTile, Noir & Oro) */}
                  {isDesktop && (
                    <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 3xl:grid-cols-[repeat(auto-fill,_minmax(220px,_1fr))]">
                      {visibleCardsData.map(
                        ({ card, filteredAlts, isBaseMatch, baseCardIndex }) => {
                          const tileFor = (item: any, globalIndex: number, isAlt: boolean) => {
                            const value = getCardPriceValue(item);
                            const id = String(item.id);
                            return (
                              <CardTile
                                key={item._id || item.id}
                                src={item.src}
                                name={card.name}
                                code={card.code}
                                price={value !== null ? formatCurrency(value, item.priceCurrency) : null}
                                tag={isAlt ? versionTag(item.alternateArt, lang) : null}
                                rarity={item.rarity || card.rarity}
                                block={card.regulationMark}
                                status={standardStatus(card.code, card.regulationMark)}
                                priority={globalIndex < priorityLimit}
                                imageSize={imageSize}
                                index={globalIndex}
                                inCollection={collectionCardIds.has(id)}
                                onClick={() => handleOpenCard(item, card)}
                                onMouseEnter={() => item.src && smartPrefetch(item.src, "large", true)}
                                onTouchStart={() => {
                                  item.src && smartPrefetch(item.src, "large", true);
                                  setTouchedCardId(item.id);
                                }}
                                onTouchEnd={() => setTouchedCardId(null)}
                              />
                            );
                          };
                          return (
                            <Fragment key={card._id || card.id}>
                              {isBaseMatch && tileFor(card, baseCardIndex, false)}
                              {filteredAlts.map((alt: any) => tileFor(alt, alt._globalIndex ?? baseCardIndex, true))}
                            </Fragment>
                          );
                        }
                      )}
                    </div>
                  )}
                </>
              )}

              {viewSelected === "text" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
                  {filteredCards?.slice(0, visibleCount).map((card, index) => {
                    const handleCardClick = () => {
                      handleOpenCard(card, card);
                    };

                    return (
                      <div key={card._id || card.id} onClick={handleCardClick} className="min-w-0">
                        <StoreCard
                          look="public"
                          index={index}
                          card={card}
                          searchTerm={search}
                          viewSelected={viewSelected}
                          selectedRarities={selectedAltArts}
                          selectedSets={selectedSets}
                          setSelectedCard={setSelectedCard}
                          setBaseCard={setBaseCard}
                          setAlternatesCards={setAlternatesCards}
                          setIsOpen={setIsOpen}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {viewSelected === "alternate" && (
                <div className="flex flex-col gap-10 lg:gap-12">
                  {visibleCardsData.map(({ card, filteredAlts, isBaseMatch, baseCardIndex }, familyIndex) => {
                    const variants = (card?.alternates?.length ?? 0) + 1;
                    const setTitle = (item: any) => item?.sets?.[0]?.set?.title ?? null;
                    const tile = (item: any, label: string | null, globalIndex: number, isBase: boolean) => {
                      const value = getCardPriceValue(item);
                      const id = String(item.id);
                      return (
                        <CardTile
                          key={item._id || item.id}
                          src={item.src}
                          name={label ?? (isBase ? "Base" : card.name)}
                          code={setTitle(item) ?? card.code}
                          price={value !== null ? formatCurrency(value, item.priceCurrency) : null}
                          tag={isBase ? null : versionTag(item.alternateArt, lang)}
                          rarity={item.rarity || card.rarity}
                          block={card.regulationMark}
                          status={standardStatus(card.code, card.regulationMark)}
                          priority={globalIndex < priorityLimit}
                          imageSize={imageSize}
                          inCollection={collectionCardIds.has(id)}
                          onClick={() => handleOpenCard(item, card)}
                          onMouseEnter={() => item.src && smartPrefetch(item.src, "large", true)}
                          onTouchStart={() => item.src && smartPrefetch(item.src, "large", true)}
                        />
                      );
                    };
                    return (
                      <section
                        key={card._id || card.id}
                        className={familyIndex < 8 ? "oh-rise flex flex-col gap-4" : "flex flex-col gap-4"}
                        style={familyIndex < 8 ? ({ "--i": familyIndex } as React.CSSProperties) : undefined}
                      >
                        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-oh-border/70 pb-3">
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-oh-subtle">
                              {[
                                card.category === "DON" ? "DON!!" : card?.rarity ? rarityFormatter(card.rarity) : null,
                                card?.types?.map((type) => type.type).join(" · ") || null,
                              ]
                                .filter(Boolean)
                                .join("  ·  ")}
                            </span>
                            <h2 className="truncate font-oh-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-oh-ink">
                              {highlightText(card?.name, search)}
                            </h2>
                          </div>
                          <div className="flex items-center gap-3 font-oh-mono text-[13px] tabular-nums text-oh-subtle">
                            <span>
                              {card.category === "DON" ? card.sets?.[0]?.set?.title : highlightText(card?.code, search)}
                            </span>
                            <span className="rounded-oh-badge bg-oh-gold-soft px-2.5 py-0.5 font-semibold text-oh-gold-ink">
                              {variants} {variants === 1 ? tx("versión", "version") : tx("versiones", "versions")}
                            </span>
                          </div>
                        </header>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 3xl:grid-cols-[repeat(auto-fill,_minmax(220px,_1fr))]">
                          {isBaseMatch && tile(card, "Base", baseCardIndex, true)}
                          {filteredAlts.map((alt: any) =>
                            tile(
                              alt,
                              card.category === "DON" ? alt?.alias ?? null : alt?.alternateArt ?? null,
                              alt._globalIndex ?? baseCardIndex,
                              false,
                            ),
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
        </div>
      </div>

      <CardPreviewDialog
        isOpen={isPreviewOpen}
        onClose={closeCardPreview}
        card={previewCard}
        baseCard={previewBaseCard}
        currentQuantity={0}
        maxQuantity={4}
        canAdd={false}
        canRemove={false}
        isLeaderSelection={false}
        priceField={priceField}
      />

      {/* Modales... */}
      <Transition appear show={isOpen} as={Fragment}>
        <Dialog
          as="div"
          className="relative z-50"
          static
          open={isOpen}
          onClose={() => {
            // No hacer nada aquí - prevenir cierre automático
            // El cierre se maneja manualmente en el onClick del backdrop y botón X
          }}
          ref={modalRef}
        >
          <div
            className="oh-overlay fixed inset-0 flex w-screen items-center justify-center bg-black/55 p-4 font-oh-sans text-oh-ink backdrop-blur-[6px]"
            onClick={(e) => {
              // Solo cerrar si se hace click en el backdrop, no en los botones o el DialogPanel
              if (e.target === e.currentTarget && !showLargeImage) {
                setIsOpen(false);
              }
            }}
          >
            {/* Botones de navegación - Mobile/Tablet (en los bordes de la pantalla) */}
            {hasPreviousCard && (
              <button
                type="button"
                className="oh-press absolute left-2 top-1/2 z-[60] flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-oh-border bg-oh-surface/95 text-oh-ink shadow-oh-pop backdrop-blur lg:hidden"
                aria-label={tx("Carta anterior", "Previous card")}
                onPointerDown={(e) => {
                  e.stopPropagation();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleNavigatePrevious();
                }}
              >
                <ChevronLeft className="h-6 w-6" aria-hidden />
              </button>
            )}

            {hasNextCard && (
              <button
                type="button"
                className="oh-press absolute right-2 top-1/2 z-[60] flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-oh-border bg-oh-surface/95 text-oh-ink shadow-oh-pop backdrop-blur lg:hidden"
                aria-label={tx("Carta siguiente", "Next card")}
                onPointerDown={(e) => {
                  e.stopPropagation();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleNavigateNext();
                }}
              >
                <ChevronRight className="h-6 w-6" aria-hidden />
              </button>
            )}

            {/* Contenedor relativo para posicionar botones desktop cerca del modal */}
            <div className="relative w-full max-w-4xl">
              {/* Botones de navegación - Desktop (cerca del modal) */}
              {hasPreviousCard && (
                <button
                  type="button"
                  className="oh-press absolute -left-[72px] top-1/2 z-[60] hidden h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-oh-border bg-oh-surface text-oh-ink shadow-oh-pop outline-none transition-colors hover:border-oh-gold/60 hover:text-oh-gold-ink focus-visible:ring-2 focus-visible:ring-oh-gold lg:flex"
                  aria-label={tx("Carta anterior", "Previous card")}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNavigatePrevious();
                  }}
                >
                  <ChevronLeft className="h-7 w-7" aria-hidden />
                </button>
              )}

              {hasNextCard && (
                <button
                  type="button"
                  className="oh-press absolute -right-[72px] top-1/2 z-[60] hidden h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-oh-border bg-oh-surface text-oh-ink shadow-oh-pop outline-none transition-colors hover:border-oh-gold/60 hover:text-oh-gold-ink focus-visible:ring-2 focus-visible:ring-oh-gold lg:flex"
                  aria-label={tx("Carta siguiente", "Next card")}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNavigateNext();
                  }}
                >
                  <ChevronRight className="h-7 w-7" aria-hidden />
                </button>
              )}

              <TransitionChild
                as={Fragment}
                enter="transition duration-300 ease-oh"
                enterFrom="opacity-0 translate-y-2 scale-[0.97]"
                enterTo="opacity-100 translate-y-0 scale-100"
                leave=""
                leaveFrom=""
                leaveTo=""
              >
                <DialogPanel className="w-full transform space-y-4 overflow-hidden rounded-[24px] border border-oh-border bg-oh-surface text-oh-ink shadow-oh-pop">
                  {activeBaseCard ? (
                    isDonModal ? (
                      <DonModal
                        key={modalKey}
                        selectedCard={selectedCard}
                        setIsOpen={setIsOpen}
                        alternatesCards={alternatesCards}
                        setSelectedCard={setSelectedCard}
                        baseCard={activeBaseCard}
                        onNavigatePrevious={handleNavigatePrevious}
                        onNavigateNext={handleNavigateNext}
                      />
                    ) : (
                      <CardModal
                        key={modalKey}
                        selectedCard={selectedCard}
                        setIsOpen={setIsOpen}
                        alternatesCards={alternatesCards}
                        setSelectedCard={setSelectedCard}
                        baseCard={activeBaseCard}
                        isCardFetching={false}
                        setShowLargeImage={setShowLargeImage}
                        showLargeImage={showLargeImage}
                        onNavigatePrevious={handleNavigatePrevious}
                        onNavigateNext={handleNavigateNext}
                        priceField={priceField}
                      />
                    )
                  ) : null}
                </DialogPanel>
              </TransitionChild>
            </div>
          </div>
        </Dialog>
      </Transition>

      {showLargeImage && selectedCard && (
        <div
          className="oh-overlay fixed inset-0 z-[999999] flex cursor-zoom-out items-center justify-center overflow-auto bg-black/85 px-5 font-oh-sans backdrop-blur-md"
          onClick={() => setShowLargeImage(false)}
          onTouchEnd={(e) => {
            e.preventDefault();
            setShowLargeImage(false);
          }}
        >
          <div className="w-full max-w-3xl pointer-events-none">
            <div className="px-5 py-2 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">
              {tx("Toca para cerrar", "Tap to close")}
            </div>
            <div className="flex flex-col items-center gap-3 px-5 mb-3">
              <img
                src={getOptimizedImageUrl(selectedCard.src, "large")}
                className="oh-fade max-h-[calc(100dvh-130px)] max-w-full rounded-[18px] object-contain shadow-oh-pop"
                alt={selectedCard.name}
              />
              <div className="px-5 text-center text-white/90">
                <span className="font-oh-mono text-base font-semibold tracking-wide text-oh-gold">
                  {selectedCard.code}
                </span>
                <br />
                <span className="text-sm text-white/60">{selectedCard.set}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CardListClient;
