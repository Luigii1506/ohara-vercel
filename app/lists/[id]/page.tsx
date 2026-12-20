"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, List, FileText, Copy, Loader2, Camera, Eye, Table2, Gift, ShoppingBag, ShoppingCart, Tag, UserPlus, Users } from "lucide-react";
import { ShareDrawer } from "@/components/lists/sharing/ShareDrawer";
import { NO_ACCESS, isSaleFolder, type ListCan, type ListRole } from "@/lib/lists/roles";
import Link from "next/link";
import { toast } from "react-toastify";
import { MainContentSkeleton } from "@/components/skeletons";
import { CardWithCollectionData } from "@/types";
import { BookFlipContainer } from "@/components/folder";
import { GridCard } from "@/components/folder/types";
import { useFolderDimensions } from "@/hooks/useFolderDimensions";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import { useUser } from "@/app/context/UserContext";
import { CollectionReportDrawer } from "@/components/lists/report";
import { SnapshotsDrawer } from "@/components/lists/snapshots";
import ListTableView from "@/components/lists/ListTableView";
import { convertForListDisplay } from "@/lib/lists/currency";
import {
  PRICE_SOURCES,
  listRate,
  minPriceOf,
  usdForTotals,
  normalizePriceSource,
  salePrice,
  tcgPrice,
  type ListPriceSource,
  type ListPricing,
  type PricedListCard,
} from "@/lib/lists/pricing";
import { SalePricingDrawer, type SalePricingStats } from "@/components/lists/SalePricingDrawer";
import { SalePriceMenu } from "@/components/lists/SalePriceMenu";
import { pricingStatsFor } from "@/lib/lists/pricingStats";
import {
  CartDrawer,
  ClaimPanel,
  ClaimRibbon,
  MyClaimsDrawer,
  OwnerClaimsDrawer,
  claimBadgeOf,
  useListClaims,
  type ClaimBadge,
} from "@/components/lists/claims";

import { Oswald } from "next/font/google";

const oswald = Oswald({
  weight: ["200", "300", "400", "500", "600", "700"],
  subsets: ["latin"],
});

interface ListCard {
  id: number;
  cardId: string;
  quantity: number;
  position: number | null;
  page: number | null;
  row: number | null;
  column: number | null;
  customPrice?: number | string | null;
  customCurrency?: string | null;
  /** Avg + Low Blend guardado (USD). */
  blendPrice?: number | string | null;
  /** Precio de venta ya calculado (lib/lists/pricing.ts) para CardGrid. */
  salePrice?: number | null;
  isMissing?: boolean;
  isSold?: boolean;
  soldAt?: string | null;
  soldPrice?: number | string | null;
  /** Apartada / tuya / en espera (carpeta de venta). */
  claimBadge?: ClaimBadge | null;
  /** Solo el dueño: vendida y todavía sin empacar (borde amarillo). */
  toPack?: boolean;
  card: CardWithCollectionData;
}

interface UserList {
  id: number;
  name: string;
  description: string | null;
  isOrdered: boolean;
  isCollection: boolean;
  isPublic: boolean;
  hideTcgLink: boolean;
  /** Carpeta de venta: se pueden apartar cartas. */
  claimsEnabled?: boolean;
  /** Solo carpetas de un ADMIN pueden usar apartados. */
  claimsAvailable?: boolean;
  displayCurrency?: string | null;
  exchangeRate?: number | string | null;
  exchangeRateAuto?: boolean;
  priceSource?: string | null;
  minPrice?: number | string | null;
  blendCondition?: string | null;
  blendUpdatedAt?: string | null;
  totalPages: number;
  maxRows: number | null;
  maxColumns: number | null;
  cards: ListCard[];
  color: string | null;
}

const ListDetailPage = () => {
  const params = (useParams() ?? {}) as Record<string, string>;
  const router = useRouter();
  const searchParams = useSearchParams();
  const listId = params.id as string;
  const { role, userId } = useUser();
  const isAdmin = role === "ADMIN";
  const isLoggedIn = Boolean(userId);

  const snapshotParam = searchParams?.get("snapshot") ?? null;
  const viewingSnapshotId = snapshotParam ? Number(snapshotParam) : null;

  // Modo lista/tabla (?view=table): buscar, filtrar y ordenar en tabla.
  // Va en la URL para poder compartir el link ya en modo tabla.
  const isTableView = searchParams?.get("view") === "table";
  const setTableView = (on: boolean) => {
    const next = new URLSearchParams(searchParams?.toString() ?? "");
    if (on) next.set("view", "table");
    else next.delete("view");
    const qs = next.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  };

  // States
  const [list, setList] = useState<UserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [showReportDrawer, setShowReportDrawer] = useState(false);
  const [showSnapshotsDrawer, setShowSnapshotsDrawer] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [snapshotData, setSnapshotData] = useState<any | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);

  // Start at view 0 (interior cover + page 1)
  const [windowSize, setWindowSize] = useState({ width: 1920, height: 1080 });
  const [shareUrl, setShareUrl] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  // Carpeta compartida (lib/lists/access.ts): qué puede hacer quien la ve. El servidor lo vuelve a revisar.
  const [access, setAccess] = useState<{ role: ListRole | null; roleLabel: string | null; can: ListCan; ownerName: string | null }>({
    role: null,
    roleLabel: null,
    can: NO_ACCESS,
    ownerName: null,
  });
  const [showShare, setShowShare] = useState(false);
  const isMember = access.role !== null;
  const canSales = access.can.viewSales;
  const canSettings = access.can.editSettings;
  const canEditCards = access.can.editCards;
  const [importing, setImporting] = useState(false);
  // Precio de venta (lib/lists/pricing.ts): lo decide la carpeta (solo ADMIN). Un
  // admin que no es el dueño puede probar otro en su pantalla (previewSource).
  const [showPricing, setShowPricing] = useState(false);
  const [previewSource, setPreviewSource] = useState<ListPriceSource | null>(null);

  // Cartas congeladas del snapshot, adaptadas al mismo shape que usa la
  // página para el estado en vivo (ListCard[]), para reusar el mismo grid,
  // paginación y helpers de precio sin duplicar lógica de render.
  const snapshotCards: ListCard[] = useMemo(() => {
    if (!snapshotData?.cardsSnapshot) return [];
    return snapshotData.cardsSnapshot.map((c: any) => ({
      id: c.listCardId,
      cardId: String(c.cardId),
      quantity: c.quantity,
      position: null,
      page: c.page,
      row: c.row,
      column: c.column,
      customPrice: c.customPrice,
      customCurrency: c.customCurrency,
      isMissing: c.isMissing,
      isSold: c.isSold,
      soldAt: c.soldAt,
      soldPrice: c.soldPrice,
      card: {
        id: c.cardId,
        name: c.name,
        code: c.code,
        src: c.src,
        marketPrice: c.marketPrice,
        priceCurrency: c.priceCurrency,
      } as CardWithCollectionData,
    }));
  }, [snapshotData]);

  // ---- Apartados (carpeta de venta compartida en el stream) ----
  // Solo en vivo (no en snapshots), y si la carpeta acepta apartados o es mía
  // (el dueño ve el panel aunque estén apagados, para prenderlos). Solo en
  // carpetas de un ADMIN: las de otros usuarios (o copias importadas) no los tienen.
  const claimsOn = Boolean(list && !viewingSnapshotId && list.claimsAvailable && (list.claimsEnabled || canSales));
  const claims = useListClaims(claimsOn && list ? list.id : null);
  const [showMyClaims, setShowMyClaims] = useState(false);
  const [showOwnerClaims, setShowOwnerClaims] = useState(false);
  const [showCart, setShowCart] = useState(false);
  // Regresó del pago sin pagar: sus cartas volvieron al carrito, se lo abrimos.
  useEffect(() => {
    if (claims.cartRestored > 0) setShowCart(true);
  }, [claims.cartRestored]);
  // Su pago quedó en revisión o ya se pagó: se lo decimos en «Mis compras».
  useEffect(() => {
    if (claims.paymentNotice === "review" || claims.paymentNotice === "paid") setShowMyClaims(true);
  }, [claims.paymentNotice]);
  const claimsView = claimsOn ? claims.view : null;
  // Con un panel de venta abierto, los botones flotantes se esconden (en
  // el celular quedarían encima de la hoja).
  const claimsDrawerOpen = showMyClaims || showOwnerClaims || showCart;
  const myClaims = claimsView?.mine ?? [];

  const activeSource: ListPriceSource = previewSource ?? normalizePriceSource(list?.priceSource);
  const pricing: ListPricing | null = list
    ? {
        priceSource: activeSource,
        minPrice: list.minPrice,
        displayCurrency: list.displayCurrency,
        exchangeRate: list.exchangeRate,
      }
    : null;

  /**
   * Precio de venta de una carta en el número que espera formatCurrency: el
   * precio propio en su moneda, o USD (el mínimo en pesos se regresa a USD con el
   * tipo de cambio de la carpeta para que al mostrarse salga exacto: $50.00 MXN).
   */
  const saleValueOf = (listCard: ListCard, settings: ListPricing | null = pricing): number | null => {
    const sale = salePrice(listCard as PricedListCard, settings);
    if (sale.price === null) return null;
    if (sale.from === "min" && sale.currency !== "USD") {
      const rate = listRate(settings);
      return rate ? sale.price / rate : sale.price;
    }
    return sale.price;
  };

  const displayedCards: ListCard[] = useMemo(() => {
    const base = viewingSnapshotId ? snapshotCards : list?.cards ?? [];
    const cartIds = new Set(claimsView?.isOwner ? [] : claims.cart);
    const toPackIds = new Set((claimsView?.toPack ?? []).map((item) => item.listCardId));
    return base.map((listCard) => ({
      ...listCard,
      salePrice: saleValueOf(listCard),
      ...(claimsView ? { claimBadge: claimBadgeOf(claimsView.cards[listCard.id], cartIds.has(listCard.id)) } : {}),
      ...(toPackIds.has(listCard.id) ? { toPack: true } : {}),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewingSnapshotId, snapshotCards, list?.cards, claimsView, claims.cart, activeSource, list?.minPrice, list?.exchangeRate, list?.displayCurrency]);

  // Helper functions for price handling
  const getNumericPrice = (value: any) => {
    if (value === null || value === undefined || value === "") return null;
    const numberValue = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numberValue) ? numberValue : null;
  };

  /** Precio de TCGplayer de una carta suelta (sin su fila de la carpeta), según el precio de venta. */
  const getCardPriceValue = (card: CardWithCollectionData) =>
    tcgPrice({ card: card as PricedListCard["card"] }, activeSource).price;

  const getListCardPriceValue = (listCard: ListCard) =>
    listCard.salePrice !== undefined ? listCard.salePrice : saleValueOf(listCard);

  // Si la carpeta tiene una moneda de despliegue distinta a USD (ej. MXN con
  // un tipo de cambio fijo), convertimos aquí antes de formatear — así todos
  // los lugares que ya llaman a formatCurrency(valor, moneda) heredan la
  // conversión sin tener que tocar cada uno. Solo convierte valores que ya
  // están en USD (o sin moneda explícita); un customCurrency ya distinto de
  // USD se deja tal cual para no convertir dos veces.
  const formatCurrency = (value: number, currency?: string | null) => {
    const sourceCurrency = currency || "USD";
    const { value: displayValue, currency: displayCurrencyCode } =
      sourceCurrency === "USD"
        ? convertForListDisplay(value, list)
        : { value, currency: sourceCurrency };

    const amount = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: displayCurrencyCode,
      minimumFractionDigits: 2,
    }).format(displayValue);
    // "$" solo no dice si son dólares o pesos (la carpeta mezcla precios en USD y el pago en MXN).
    if (displayCurrencyCode === "USD") return `US${amount}`;
    if (displayCurrencyCode === "MXN") return `${amount.replace("MX$", "$")} MXN`;
    return amount;
  };

  const folderTotalValue = useMemo(() => {
    let totalValue = 0;
    let currency = "USD";

    displayedCards.forEach((listCard) => {
      const priceValue = getListCardPriceValue(listCard);
      const quantity = listCard.quantity || 1;
      if (priceValue !== null) {
        // Todo a USD antes de sumar: un precio propio en pesos no se suma como dólares.
        totalValue +=
          usdForTotals(priceValue, listCard.customCurrency || listCard.card.priceCurrency, pricing) * quantity;
      }
    });

    return { totalValue, currency };
  }, [displayedCards]);

  // En modo snapshot usamos el total ya congelado (usa el precio real de
  // venta de las cartas vendidas, no el precio de lista) en vez de
  // recalcularlo con la lógica de la vista en vivo.
  const folderTotalLabel =
    viewingSnapshotId && snapshotData
      ? formatCurrency(Number(snapshotData.totalValue), snapshotData.currency)
      : formatCurrency(folderTotalValue.totalValue, folderTotalValue.currency);

  // Botón del admin: «Median», «Market · mín $50»…
  const pricingLabel = (() => {
    const short = PRICE_SOURCES.find((p) => p.value === activeSource)?.short ?? "Median";
    const min = minPriceOf(pricing);
    const minText = min ? ` · mín ${min.currency === "MXN" ? "$" : "US$"}${min.amount}` : "";
    return `${previewSource ? "Vista: " : ""}${short}${minText}`;
  })();

  // Números del panel de precio (totales con cada fuente y el mínimo que se esté eligiendo).
  const pricingStats: SalePricingStats = useMemo(
    () =>
      pricingStatsFor(
        list?.cards ?? [] as any[],
        pricing,
        (c, settings) => saleValueOf(c as any, settings),
        (usd) => formatCurrency(usd, "USD")
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, activeSource]
  );

  // «Aceptar» del panel: el dueño guarda; otro admin solo lo prueba en su pantalla.
  const [pricingDraftSource, setPricingDraftSource] = useState<ListPriceSource | null>(null);
  const applyPricing = async (next: { priceSource: ListPriceSource; minPrice: number | null }): Promise<boolean> => {
    if (!list) return false;
    if (!canSettings) {
      setPreviewSource(next.priceSource);
      return true;
    }
    const before = list;
    setList({ ...list, priceSource: next.priceSource, minPrice: next.minPrice });
    try {
      const res = await fetch(`/api/lists/${list.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "No se pudo guardar");
      const label = PRICE_SOURCES.find((p) => p.value === next.priceSource)?.label;
      toast.success(`Listo: vende a ${label}${next.minPrice ? ` con mínimo de ${next.minPrice}` : ""}`);
      return true;
    } catch (error) {
      setList(before);
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
      return false;
    }
  };

  const getTcgUrl = (card: CardWithCollectionData) => {
    if (list?.hideTcgLink) return null;
    if (card.tcgUrl && card.tcgUrl.trim() !== "") {
      return card.tcgUrl;
    }
    if (card.tcgplayerProductId) {
      return `https://www.tcgplayer.com/product/${card.tcgplayerProductId}`;
    }
    return null;
  };

  // Navigation functions from BookFlipContainer
  const [navigationFunctions, setNavigationFunctions] = useState<{
    flipNext: () => void;
    flipPrev: () => void;
  } | null>(null);

  // Touch state for mobile navigation
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(
    null
  );
  const [touchEnd, setTouchEnd] = useState<{ x: number; y: number } | null>(
    null
  );

  // Helper functions for mobile-aware navigation
  const navigateNext = () => {
    if (!navigationFunctions) return;

    console.log("🔄 Page navigateNext() called");
    navigationFunctions.flipNext(); // This now internally handles mobile vs desktop
  };

  const navigatePrev = () => {
    if (!navigationFunctions) return;

    console.log("🔄 Page navigatePrev() called");
    navigationFunctions.flipPrev(); // This now internally handles mobile vs desktop
  };

  const [selectedCard, setSelectedCard] =
    useState<CardWithCollectionData | null>(null);
  // La carta de la carpeta que se abrió (para apartarla). null si se abrió
  // desde un lugar sin posición.
  const [selectedListCardId, setSelectedListCardId] = useState<number | null>(null);
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [backcardPositions, setBackcardPositions] = useState<
    Map<string, string | null>
  >(new Map());

  // Use the shared hook for folder dimensions
  const folderDimensions = useFolderDimensions(
    list?.maxRows || 3,
    list?.maxColumns || 3,
    windowSize,
    false // viewing mode (not editing)
  );

  // Helper functions for FolderContainer
  const createGrid = (
    pageCards: ListCard[],
    pageNumber?: number | string
  ): GridCard[][] => {
    const maxRows = list?.maxRows || 3;
    const maxColumns = list?.maxColumns || 3;
    const grid = Array(maxRows)
      .fill(null)
      .map(() => Array(maxColumns).fill(null));

    pageCards.forEach((listCard) => {
      if (!listCard || !listCard.card) return;
      const row = Math.max(0, Math.min((listCard.row || 1) - 1, maxRows - 1));
      const col = Math.max(
        0,
        Math.min((listCard.column || 1) - 1, maxColumns - 1)
      );

      // Convert to GridCard format
      const gridCard: GridCard = {
        card: listCard.card,
        quantity: listCard.quantity,
        existing: listCard,
      };

      grid[row][col] = gridCard;
    });

    const currentPageNum =
      typeof pageNumber === "number"
        ? pageNumber
        : typeof pageCards[0]?.page === "number"
        ? pageCards[0]?.page
        : null;

    if (currentPageNum) {
      for (let row = 0; row < maxRows; row++) {
        for (let col = 0; col < maxColumns; col++) {
          if (!grid[row][col]) {
            const positionKey = `${currentPageNum}-${row + 1}-${col + 1}`;
            if (backcardPositions.has(positionKey)) {
              grid[row][col] = {
                card: null as any,
                hasBackcard: true,
                backcardImageUrl: backcardPositions.get(positionKey) ?? null,
              };
            }
          }
        }
      }
    }

    return grid;
  };

  const getCardsForPage = (pageNumber: number | string) => {
    if (pageNumber === 0 || pageNumber === "cover") return []; // Cover pages have no cards

    return displayedCards.filter((listCard) => listCard.page === pageNumber);
  };

  // Window resize handler for responsive calculations
  useEffect(() => {
    const handleResize = () => {
      setWindowSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    // Set initial size
    if (typeof window !== "undefined") {
      handleResize();
      window.addEventListener("resize", handleResize);
      return () => window.removeEventListener("resize", handleResize);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setShareUrl(window.location.href);
  }, [listId]);

  useEffect(() => {
    if (!list?.id) return;
    const fetchBackcards = async () => {
      try {
        const response = await fetch(`/api/lists/${list.id}/backcards`);
        if (response.ok) {
          const backcards = await response.json();
          const backcardsMap = new Map<string, string | null>(
            backcards.map((b: any) => [
              `${b.page}-${b.row}-${b.column}`,
              b.imageUrl ?? null,
            ])
          );
          setBackcardPositions(backcardsMap);
        }
      } catch (error) {
        console.error("Error loading backcards:", error);
      }
    };
    fetchBackcards();
  }, [list?.id]);

  // Keyboard navigation for folders
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Only handle keyboard navigation for ordered lists (folders)
      if (!list || !list.isOrdered) return;

      // Don't handle if user is typing in an input field
      const activeElement = document.activeElement;
      if (
        activeElement &&
        (activeElement.tagName === "INPUT" ||
          activeElement.tagName === "TEXTAREA" ||
          activeElement.tagName === "SELECT" ||
          (activeElement as HTMLElement).contentEditable === "true")
      ) {
        return;
      }

      const totalPages = Math.max(1, list.totalPages || 1);

      const safePage = Math.max(0, Math.min(currentPage, totalPages));

      // Calculate max page: interior cover (0) + pages (1 to totalPages)
      const maxPage = totalPages; // 0 → 1 → 2 → ... → totalPages

      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          if (navigationFunctions && safePage > 0) {
            navigatePrev();
          }
          break;
        case "ArrowRight":
          event.preventDefault();
          if (navigationFunctions && safePage < maxPage) {
            navigateNext();
          }
          break;
        case "Home":
          event.preventDefault();
          setCurrentPage(0); // Go to interior cover
          break;
        case "End":
          event.preventDefault();
          setCurrentPage(maxPage); // Go to last page
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [list, currentPage]);

  // Swipe detection functions
  const handleTouchStart = (e: React.TouchEvent) => {
    if (!list?.isOrdered || windowSize.width >= 768) return; // Only on mobile and folders

    const touch = e.touches[0];
    setTouchStart({ x: touch.clientX, y: touch.clientY });
    setTouchEnd(null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStart || !list?.isOrdered || windowSize.width >= 768) return;

    const touch = e.touches[0];
    setTouchEnd({ x: touch.clientX, y: touch.clientY });
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd || !list?.isOrdered || windowSize.width >= 768)
      return;

    const deltaX = touchStart.x - touchEnd.x;
    const deltaY = touchStart.y - touchEnd.y;
    const minSwipeDistance = 50; // Minimum distance for a valid swipe
    const maxVerticalDistance = 100; // Maximum vertical movement allowed

    // Check if it's a horizontal swipe (more horizontal than vertical movement)
    if (
      Math.abs(deltaX) > minSwipeDistance &&
      Math.abs(deltaX) > Math.abs(deltaY) &&
      Math.abs(deltaY) < maxVerticalDistance
    ) {
      const totalPages = list.totalPages || 1;
      const maxPage = totalPages; // 0 (interior) → 1 → 2 → ... → totalPages

      if (deltaX > 0) {
        // Swipe left (go to next page)
        if (currentPage < maxPage) {
          setCurrentPage(currentPage + 1);
        }
      } else {
        // Swipe right (go to previous page)
        if (currentPage > 0) {
          setCurrentPage(currentPage - 1);
        }
      }
    }

    // Reset
    setTouchStart(null);
    setTouchEnd(null);
  };

  const fetchList = async () => {
    try {
      const response = await fetch(`/api/lists/${listId}?limit=0`);
      if (!response.ok) throw new Error("Failed to fetch list");
      const data = await response.json();

      setList(data.list || data); // Handle both data.list and data formats
      setIsOwner(Boolean(data.isOwner));
      if (data.access) setAccess(data.access);
    } catch (error) {
      console.error("Error fetching list:", error);
      toast.error("Error al cargar la lista");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [listId]);

  // Llegó con su link personal: ya ve sus compras en este dispositivo.
  useEffect(() => {
    if (claims.recovered) toast.success("Listo: tus compras están en este dispositivo");
  }, [claims.recovered]);

  // Cuando la URL trae ?snapshot=<id>, cargamos ese snapshot congelado en
  // vez del estado en vivo de la carpeta.
  useEffect(() => {
    if (!viewingSnapshotId) {
      setSnapshotData(null);
      return;
    }
    let cancelled = false;
    setLoadingSnapshot(true);
    fetch(`/api/lists/${listId}/snapshots/${viewingSnapshotId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setSnapshotData(data?.snapshot ?? null);
      })
      .catch(() => {
        if (!cancelled) setSnapshotData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSnapshot(false);
      });
    return () => {
      cancelled = true;
    };
  }, [listId, viewingSnapshotId]);

  // Cambia entre ver un snapshot puntual (id) o el estado en vivo (null),
  // reflejado en la URL para que sea compartible/navegable.
  const goToSnapshot = (snapshotId: number | null) => {
    const url = new URL(window.location.href);
    if (snapshotId) {
      url.searchParams.set("snapshot", String(snapshotId));
    } else {
      url.searchParams.delete("snapshot");
    }
    router.push(`${url.pathname}${url.search}`);
  };

  const handleCardClick = (card: CardWithCollectionData, listCard?: { id?: number } | null) => {
    setSelectedCard(card);
    setSelectedListCardId(typeof listCard?.id === "number" ? listCard.id : null);
    setShowLargeImage(true);
  };

  // Compartir (dueño) o «de <dueño> · <permiso>» (a quien se la compartieron).
  const renderShareControl = (variant: "floating" | "header") => {
    if (!list || list.isCollection || viewingSnapshotId) return null;
    const floating = variant === "floating";
    if (access.can.share) {
      return (
        <button
          type="button"
          onClick={() => setShowShare(true)}
          className={
            floating
              ? "flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-lg ring-1 ring-slate-200 transition-all hover:scale-105 hover:bg-slate-50"
              : "inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          }
          title="Dar acceso a otra persona"
        >
          <UserPlus className="h-4 w-4" />
          <span className="hidden sm:inline">Compartir</span>
        </button>
      );
    }
    if (isMember && access.role !== "OWNER") {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 ${
            floating ? "shadow-lg" : ""
          }`}
          title="Carpeta compartida contigo"
        >
          <Users className="h-3.5 w-3.5 text-slate-400" />
          {access.ownerName ? `de ${access.ownerName.split(" ")[0]} · ` : ""}
          {access.roleLabel}
        </span>
      );
    }
    return null;
  };

  // Botones de la venta: carrito y "Mis compras" (público) / "Ventas" (dueño).
  const renderClaimButtons = (variant: "floating" | "header") => {
    if (!claimsOn) return null;
    const floating = variant === "floating";
    if (canSales) {
      const pending = claimsView?.summary?.active ?? 0;
      const alerts = claimsView?.alerts?.length ?? 0;
      return (
        <button
          onClick={() => setShowOwnerClaims(true)}
          className={
            floating
              ? "flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition-all hover:scale-105 hover:bg-amber-300"
              : "flex h-9 items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-800 hover:bg-amber-100"
          }
          title="Qué se está pagando y qué se vendió"
        >
          <ShoppingCart className="h-4 w-4" />
          <span>Ventas</span>
          {pending ? (
            <span className="rounded-full bg-slate-950 px-1.5 text-xs font-bold text-white">{pending}</span>
          ) : null}
          {alerts ? (
            <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold text-white" title="Pagos por revisar">
              ⚠ {alerts}
            </span>
          ) : null}
          {!claimsView?.enabled ? <span className="text-[10px] font-semibold uppercase opacity-70">apagado</span> : null}
        </button>
      );
    }
    const cartCount = claims.cart.length;
    const showMine = myClaims.length > 0;
    if (!claimsView?.enabled && !showMine && !cartCount) return null;
    return (
      <>
        {claimsView?.enabled || cartCount ? (
          <button
            onClick={() => setShowCart(true)}
            className={
              floating
                ? "flex items-center gap-2 rounded-full bg-fuchsia-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg transition-all hover:scale-105 hover:bg-fuchsia-400"
                : "flex h-9 items-center gap-2 rounded-md border border-fuchsia-300 bg-fuchsia-50 px-3 text-sm font-semibold text-fuchsia-800 hover:bg-fuchsia-100"
            }
            title="Tu carrito: paga al momento"
          >
            <ShoppingCart className="h-4 w-4" />
            {cartCount ? (
              <>
                <span>Carrito</span>
                <span className="rounded-full bg-slate-950 px-1.5 text-xs font-bold text-white">{cartCount}</span>
              </>
            ) : (
              <span className="whitespace-nowrap">{floating ? "Toca una carta para comprarla" : "Carrito"}</span>
            )}
          </button>
        ) : null}
        {showMine ? (
          <button
            onClick={() => setShowMyClaims(true)}
            className={
              floating
                ? "flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition-all hover:scale-105 hover:bg-amber-300"
                : "flex h-9 items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-800 hover:bg-amber-100"
            }
            title="Lo que pagaste en esta carpeta"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="whitespace-nowrap">Mis compras</span>
            <span className="rounded-full bg-slate-950 px-1.5 text-xs font-bold text-white">{myClaims.length}</span>
          </button>
        ) : null}
      </>
    );
  };

  // Handle page change from flipbook
  const handlePageChange = (pageNumber: number) => {
    setCurrentPage(pageNumber);
  };

  // Importar (copiar) esta lista a la cuenta del usuario → crea una lista nueva.
  const handleImportList = async () => {
    try {
      setImporting(true);
      const res = await fetch("/api/lists/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId: Number(listId) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || "No se pudo importar la lista");
      }
      const created = await res.json();
      const newId = created?.id ?? created?.list?.id;
      toast.success("Lista importada a tu cuenta");
      if (newId) router.push(`/lists/${newId}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al importar la lista");
    } finally {
      setImporting(false);
    }
  };

  // Función para renderizar carpetas (isOrdered = true) sin scroll
  const renderOrderedList = () => {
    if (!list || !list.isOrdered) return null;

    const maxRows = Math.max(1, list.maxRows || 3);
    const maxColumns = Math.max(1, list.maxColumns || 3);
    const totalPages = Math.max(1, list.totalPages || 1);

    // Use the shared folder dimensions
    const dims = folderDimensions;

    // Different safePage logic for mobile vs desktop
    const safePage = Math.max(0, currentPage);
    const totalPagesWithCover = totalPages; // 0 (interior) → 1 → 2 → ... → totalPages

    return (
      <div className="h-full overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100 flex flex-col relative w-full">
        {/* Navigation buttons are now inside BookFlipContainer */}

        {/* Mobile Page Info - Top */}
        {dims.showSinglePage && (
          <div className="absolute top-4 left-4 right-4 flex justify-center z-10">
            <div className="bg-black/80 backdrop-blur-sm text-white px-4 py-2 rounded-full text-sm font-medium shadow-lg">
              {safePage === 0
                ? "Cubierta Interior"
                : `Página ${safePage} de ${totalPages}`}
            </div>
          </div>
        )}

        {/* Mobile navigation buttons are now inside BookFlipContainer */}

        {/* Folder Container */}
        <div className="flex-1 flex items-center justify-center p-2 sm:p-4 relative min-h-0">
          <BookFlipContainer
            name={list.name}
            color={list.color || "white"}
            dimensions={dims}
            currentPage={safePage}
            totalPages={totalPages}
            maxRows={maxRows}
            maxColumns={maxColumns}
            cardCount={displayedCards.length}
            // totalValueLabel={folderTotalLabel} // oculto: no mostrar el valor total en esta vista pública
            shareUrl={shareUrl || undefined}
            createGrid={createGrid}
            getCardsForPage={getCardsForPage}
            isEditing={false}
            onCardClick={handleCardClick}
            priceField={activeSource === "market" ? "marketPrice" : "midPrice"}
            displayCurrency={list.displayCurrency}
            exchangeRate={list.exchangeRate}
            showInteriorPage={true} // page.tsx shows interior page on desktop
            onPageChange={handlePageChange}
            onNavigationReady={setNavigationFunctions}
            // 🔄 Navigation inside folder
            showNavigationButtons={true}
            onNavigatePrev={navigatePrev}
            onNavigateNext={navigateNext}
            maxNavigablePage={totalPagesWithCover}
          />
        </div>
      </div>
    );
  };

  // Función para renderizar listas simples
  const renderSimpleList = () => {
    if (!list || list.isOrdered) return null;

    const safeFilteredCards = displayedCards.filter(
      (listCard) =>
        listCard && listCard.card && listCard.card.name && listCard.card.code
    );

    return (
      <div className="h-screen overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100 flex flex-col">
        {/* Header compacto */}
        <div className="bg-white/80 backdrop-blur-sm border-b border-slate-200 px-6 py-3 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                onClick={() => router.push("/lists")}
                variant="ghost"
                size="sm"
                className="gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Button>
              <h1 className="text-lg font-bold text-slate-900">{list.name}</h1>
            </div>
            <div className="flex items-center gap-3">
              {renderShareControl("header")}
              {/* Importar (copiar) la lista a mi cuenta — solo si NO es mía y estoy logueado. */}
              {!isMember && isLoggedIn && (
                <Button
                  onClick={handleImportList}
                  disabled={importing}
                  variant="outline"
                  size="sm"
                  className="gap-2 border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
                >
                  {importing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">
                    {importing ? "Importando…" : "Importar copia"}
                  </span>
                </Button>
              )}
              {isAdmin && (
                <SalePriceMenu
                  label={pricingLabel}
                  active={activeSource}
                  isOwner={canSettings}
                  onPick={(source) => {
                            setPricingDraftSource(source);
                            setShowPricing(true);
                          }}
                  onOpenSettings={() => {
                            setPricingDraftSource(null);
                            setShowPricing(true);
                          }}
                />
              )}
              {isAdmin && (
                <Button
                  onClick={() => setShowReportDrawer(true)}
                  variant="outline"
                  size="sm"
                  className="gap-2 border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 hover:text-amber-800"
                >
                  <FileText className="h-4 w-4" />
                  <span className="hidden sm:inline">Generate Report</span>
                </Button>
              )}
              {isAdmin && isOwner && !list?.isCollection && !viewingSnapshotId && (
                // La carpeta es el inventario físico: de aquí salen los pools de Mystery.
                <Button asChild variant="outline" size="sm" className="gap-2 border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100">
                  <Link href={`/studio/mystery?folder=${list?.id}#armar`} title="Armar un pool de Mystery Pack con cartas de esta carpeta">
                    <Gift className="h-4 w-4" />
                    <span className="hidden sm:inline">Armar Mystery</span>
                  </Link>
                </Button>
              )}
              {canEditCards && !list?.isCollection && (
                <Button
                  onClick={() => setShowSnapshotsDrawer(true)}
                  variant="outline"
                  size="sm"
                  className="gap-2 border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                >
                  <Camera className="h-4 w-4" />
                  <span className="hidden sm:inline">Snapshots</span>
                </Button>
              )}
              {renderClaimButtons("header")}
              <Button
                onClick={() => setTableView(true)}
                variant="outline"
                size="sm"
                className="gap-2"
                title="Ver como lista/tabla para buscar, filtrar y ordenar"
              >
                <Table2 className="h-4 w-4" />
                <span className="hidden sm:inline">Modo lista</span>
              </Button>
              <div className="text-sm text-slate-600">
                {safeFilteredCards.length} cartas
              </div>
            </div>
          </div>
        </div>

        {/* Cards Grid - Sin scroll, usa todo el espacio disponible */}
        <div className="flex-1 p-2 md:p-6 overflow-hidden">
          {safeFilteredCards.length > 0 ? (
            <div className="h-full overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {safeFilteredCards.map((listCard) => (
                  <div
                    key={listCard.id}
                    className="bg-white rounded-lg shadow-md overflow-hidden cursor-pointer hover:shadow-lg transition-all duration-200 hover:scale-105"
                    onClick={() => handleCardClick(listCard.card, listCard)}
                  >
                    <div className="aspect-[3/4] relative">
                      <img
                        src={listCard.card.src}
                        alt={listCard.card.name}
                        className={`w-full h-full object-cover ${
                          listCard.isSold ? "grayscale opacity-50" : ""
                        }`}
                      />
                      {listCard.isMissing && (
                        <div className="absolute left-2 top-2 rounded-full bg-amber-400 px-2 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-slate-950 shadow-md">
                          Faltante
                        </div>
                      )}
                      {listCard.isSold && (
                        <div className="pointer-events-none absolute inset-x-[-15%] top-[38%] -rotate-[18deg] bg-slate-900/85 py-1 text-center text-[10px] font-black uppercase tracking-widest text-white shadow-md">
                          Vendida
                        </div>
                      )}
                      {listCard.isSold && listCard.toPack && (
                        <>
                          <div className="pointer-events-none absolute inset-0 ring-4 ring-inset ring-amber-400" />
                          <div className="pointer-events-none absolute inset-x-0 top-0 bg-amber-400 py-1 text-center text-[10px] font-black uppercase tracking-wider text-slate-950">
                            Por empacar
                          </div>
                        </>
                      )}
                      {listCard.claimBadge && !listCard.isSold && (
                        <ClaimRibbon badge={listCard.claimBadge} />
                      )}
                      {listCard.quantity > 1 && (
                        <div className="absolute -top-1 -right-1 bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold border-2 border-white shadow-md">
                          {listCard.quantity}
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <h3 className="font-semibold text-sm text-slate-900 truncate">
                        {listCard.card.name}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        {listCard.card.code}
                      </p>
                      {(() => {
                        const soldPriceValue = getNumericPrice(
                          listCard.soldPrice
                        );
                        const priceValue = listCard.isSold
                          ? soldPriceValue ?? getListCardPriceValue(listCard)
                          : getListCardPriceValue(listCard);
                        const tcgUrl = listCard.isSold
                          ? null
                          : getTcgUrl(listCard.card);
                        if (priceValue !== null) {
                          return (
                            <div className="mt-1.5 space-y-1.5">
                              <p
                                className={`text-sm font-bold ${
                                  listCard.isSold
                                    ? "text-slate-500"
                                    : listCard.isMissing
                                      ? "text-amber-600"
                                      : "text-emerald-600"
                                }`}
                              >
                                {listCard.isSold
                                  ? "Vendida en "
                                  : listCard.isMissing
                                    ? "Objetivo "
                                    : ""}
                                {formatCurrency(
                                  priceValue,
                                  listCard.customCurrency ||
                                    listCard.card.priceCurrency
                                )}
                              </p>
                              {tcgUrl && (
                                <a
                                  href={tcgUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(event) => event.stopPropagation()}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                                >
                                  <TcgplayerLogo className="h-3.5 w-auto" />
                                  Ver en TCGplayer
                                </a>
                              )}
                            </div>
                          );
                        }
                        return (
                          <p className="text-xs text-gray-400 mt-1">No price</p>
                        );
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <List className="h-8 w-8 text-slate-400" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 mb-2">
                  Lista vacía
                </h3>
                <p className="text-slate-600">
                  Tu lista está esperando las primeras cartas
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 w-full">
        <div className="container mx-auto px-4 py-6 h-full">
          <MainContentSkeleton />
        </div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="text-center bg-white p-8 rounded-xl shadow-lg">
          <h3 className="text-xl font-semibold text-slate-900 mb-2">
            Lista no encontrada
          </h3>
          <p className="text-slate-600 mb-4">
            La lista que buscas no existe o no tienes acceso a ella.
          </p>
          <Link href="/lists">
            <Button className="bg-blue-600 hover:bg-blue-700">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a las listas
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      {viewingSnapshotId && (
        <div className="fixed inset-x-0 top-0 z-[65] flex items-center justify-between gap-3 bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          <div className="flex min-w-0 items-center gap-2">
            <Camera className="h-4 w-4 shrink-0 text-slate-300" />
            <span className="truncate">
              {loadingSnapshot
                ? "Cargando snapshot…"
                : `Viendo snapshot${
                    snapshotData?.label ? `: ${snapshotData.label}` : ""
                  }`}
            </span>
          </div>
          <button
            onClick={() => goToSnapshot(null)}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" />
            Vista actual
          </button>
        </div>
      )}
      {isTableView ? (
        <div
          className={`${list.isOrdered ? "h-full" : "h-screen"} w-full overflow-hidden ${
            viewingSnapshotId ? "pt-10" : ""
          }`}
        >
          <ListTableView
            listName={list.name}
            isOrdered={list.isOrdered}
            cards={displayedCards}
            getPrice={(listCard) =>
              listCard.isSold
                ? getNumericPrice(listCard.soldPrice) ?? getListCardPriceValue(listCard)
                : getListCardPriceValue(listCard)
            }
            getCurrency={(listCard) =>
              listCard.customCurrency || listCard.card.priceCurrency
            }
            toUsd={(price, currency) => usdForTotals(price, currency, pricing)}
            formatMoney={formatCurrency}
            getTcgUrl={getTcgUrl}
            onCardClick={handleCardClick}
            onBack={() => router.push("/lists")}
            onExitTable={() => setTableView(false)}
            exitLabel={list.isOrdered ? "Modo carpeta" : "Modo cuadrícula"}
            showTotal={isMember || isAdmin}
            actions={
              <>
                {renderShareControl("header")}
                {renderClaimButtons("header")}
                {!isMember && isLoggedIn && (
                  <Button
                    onClick={handleImportList}
                    disabled={importing}
                    variant="outline"
                    size="sm"
                    className="gap-2 border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
                  >
                    {importing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">
                      {importing ? "Importando…" : "Importar copia"}
                    </span>
                  </Button>
                )}
                {isAdmin && (
                  <SalePriceMenu
                    label={pricingLabel}
                    active={activeSource}
                    isOwner={canSettings}
                    onPick={(source) => {
                            setPricingDraftSource(source);
                            setShowPricing(true);
                          }}
                    onOpenSettings={() => {
                            setPricingDraftSource(null);
                            setShowPricing(true);
                          }}
                  />
                )}
                {isAdmin && (
                  <Button
                    onClick={() => setShowReportDrawer(true)}
                    variant="outline"
                    size="sm"
                    className="gap-2 border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 hover:text-amber-800"
                  >
                    <FileText className="h-4 w-4" />
                    <span className="hidden sm:inline">Report</span>
                  </Button>
                )}
                {canEditCards && !list.isCollection && (
                  <Button
                    onClick={() => setShowSnapshotsDrawer(true)}
                    variant="outline"
                    size="sm"
                    className="gap-2 border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  >
                    <Camera className="h-4 w-4" />
                    <span className="hidden sm:inline">Snapshots</span>
                  </Button>
                )}
              </>
            }
          />
        </div>
      ) : list.isOrdered ? (
        <div
          className="h-full overflow-hidden w-full"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {renderOrderedList()}
        </div>
      ) : (
        renderSimpleList()
      )}

      {showLargeImage && selectedCard && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-75 z-[999999] px-5 overflow-auto"
          onClick={() => setShowLargeImage(false)}
        >
          <div className="w-full max-w-3xl">
            <div className="flex flex-col items-center gap-3 px-5 mb-3">
              <img
                src={selectedCard.src}
                className={`max-w-full object-contain rounded-lg shadow-2xl ${
                  claimsOn ? "max-h-[calc(100dvh-330px)]" : "max-h-[calc(100dvh-200px)]"
                }`}
                alt={selectedCard.name}
              />
              <div className="text-white text-lg font-[400] text-center px-5">
                {(() => {
                  const selectedListCard =
                    selectedListCardId !== null ? displayedCards.find((c) => c.id === selectedListCardId) : null;
                  const priceValue = selectedListCard
                    ? getListCardPriceValue(selectedListCard)
                    : getCardPriceValue(selectedCard);
                  const tcgUrl = getTcgUrl(selectedCard);
                  if (priceValue !== null) {
                    return (
                      <div className="flex flex-col">
                        <span className="inline-block mt-3 px-6 py-3 bg-emerald-600 text-white text-xl font-bold rounded-lg shadow-lg">
                          {formatCurrency(
                            priceValue,
                            selectedListCard?.customCurrency || selectedCard.priceCurrency
                          )}
                        </span>
                        {tcgUrl && (
                          <a
                            href={tcgUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(event) => event.stopPropagation()}
                            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-semibold text-orange-700 hover:bg-orange-100"
                          >
                            <TcgplayerLogo className="h-4 w-auto" />
                            Ver en TCGplayer
                          </a>
                        )}
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>
              {claimsOn && selectedListCardId !== null ? (
                <ClaimPanel
                  listCardId={selectedListCardId}
                  isSold={Boolean(list.cards.find((c) => c.id === selectedListCardId)?.isSold)}
                  claims={claims}
                  onOpenCart={() => {
                    setShowLargeImage(false);
                    setShowCart(true);
                  }}
                  currency={(list.displayCurrency || "USD").toUpperCase()}
                  onSoldChange={(listCardId, sold) =>
                    setList((prev) =>
                      prev
                        ? {
                            ...prev,
                            cards: prev.cards.map((c) =>
                              c.id === listCardId
                                ? { ...c, isSold: sold, soldAt: sold ? c.soldAt ?? new Date().toISOString() : null }
                                : c
                            ),
                          }
                        : prev
                    )
                  }
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Carrito y "Mis compras" (público) en carpetas: abajo a la izquierda, libre en el
          celular (la pila de la derecha son solo íconos). */}
      {list.isOrdered && !isTableView && !canSales && claimsOn && !claimsDrawerOpen ? (
        <div className="fixed bottom-6 left-4 z-[60] flex max-w-[calc(100vw-6rem)] flex-col items-start gap-2 sm:left-6">
          {renderClaimButtons("floating")}
        </div>
      ) : null}

      {/* Venta: mis compras y carrito (público) y el panel del dueño */}
      {claimsOn && !canSales ? (
        <MyClaimsDrawer
          isOpen={showMyClaims}
          onClose={() => {
            setShowMyClaims(false);
            claims.clearPaymentNotice();
          }}
          claims={claims}
          formatMoney={formatCurrency}
          isLoggedIn={isLoggedIn}
          onOpenCard={(item) => {
            const listCard = list.cards.find((c) => c.id === item.listCardId);
            if (!listCard) return;
            setShowMyClaims(false);
            handleCardClick(listCard.card, listCard);
          }}
        />
      ) : null}
      {claimsOn && !canSales ? (
        <CartDrawer
          isOpen={showCart}
          onClose={() => {
            setShowCart(false);
            if (claims.paymentNotice === "released") claims.clearPaymentNotice();
          }}
          claims={claims}
          cardInfo={(listCardId) => {
            const listCard = list.cards.find((c) => c.id === listCardId);
            if (!listCard) return null;
            return {
              listCardId,
              name: listCard.card.name,
              code: listCard.card.code,
              src: listCard.card.src,
              page: listCard.page ?? null,
            };
          }}
          onOpenCard={(listCardId) => {
            const listCard = list.cards.find((c) => c.id === listCardId);
            if (!listCard) return;
            setShowCart(false);
            handleCardClick(listCard.card, listCard);
          }}
        />
      ) : null}
      {claimsOn && canSales ? (
        <OwnerClaimsDrawer
          isOpen={showOwnerClaims}
          onClose={() => setShowOwnerClaims(false)}
          claims={claims}
          formatMoney={formatCurrency}
          toUsd={(price, currency) => usdForTotals(price, currency, pricing)}
          onOpenCard={(listCardId) => {
            const listCard = list.cards.find((c) => c.id === listCardId);
            if (!listCard) return;
            setShowOwnerClaims(false);
            handleCardClick(listCard.card, listCard);
          }}
        />
      ) : null}

      {/* Precio de venta (solo admin) */}
      {isAdmin && list && !viewingSnapshotId ? (
        <SalePricingDrawer
          isOpen={showPricing}
          onClose={() => {
            setShowPricing(false);
            setPricingDraftSource(null);
          }}
          listId={list.id}
          isOwner={canSettings}
          priceSource={activeSource}
          minPrice={getNumericPrice(list.minPrice)}
          displayCurrency={list.displayCurrency || "USD"}
          exchangeRate={getNumericPrice(list.exchangeRate)}
          exchangeRateAuto={Boolean(list.exchangeRateAuto)}
          blendCondition={list.blendCondition ?? null}
          blendUpdatedAt={list.blendUpdatedAt ?? null}
          initialSource={pricingDraftSource}
          stats={pricingStats}
          onApply={applyPricing}
          onBlendDone={() => void fetchList()}
        />
      ) : null}

      {/* Admin Report Drawer */}
      {list && (
        <CollectionReportDrawer
          isOpen={showReportDrawer}
          onClose={() => setShowReportDrawer(false)}
          listId={list.id}
          listName={list.name}
        />
      )}

      {list && access.can.share && !list.isCollection ? (
        <ShareDrawer
          isOpen={showShare}
          onClose={() => setShowShare(false)}
          listId={list.id}
          listName={list.name}
          isSale={isSaleFolder({ purpose: (list as { purpose?: string }).purpose, claimsEnabled: list.claimsEnabled })}
        />
      ) : null}

      {/* Snapshots Drawer (dueño, carpetas normales — no la Colección) */}
      {list && canEditCards && !list.isCollection && (
        <SnapshotsDrawer
          isOpen={showSnapshotsDrawer}
          onClose={() => setShowSnapshotsDrawer(false)}
          listId={list.id}
          listName={list.name}
          currentSnapshotId={viewingSnapshotId}
          onSelectSnapshot={goToSnapshot}
        />
      )}

      {/* Floating Admin Report Button for Folders */}
      {isAdmin && list?.isOrdered && !isTableView && !claimsDrawerOpen && (
        <button
          onClick={() => setShowReportDrawer(true)}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-full shadow-lg transition-all hover:scale-105"
          title="Generate Collection Report"
        >
          <FileText className="h-5 w-5" />
          <span className="hidden sm:inline">Report</span>
        </button>
      )}

      {/* Floating Snapshots Button para carpetas ordenadas (dueño, no Colección).
          Anclado a la izquierda para no chocar con el stack de botones de la derecha. */}
      {canEditCards && list?.isOrdered && !list?.isCollection && !isTableView && !claimsDrawerOpen && (
        <button
          onClick={() => setShowSnapshotsDrawer(true)}
          className="fixed bottom-6 left-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-full shadow-lg transition-all hover:scale-105"
          title="Ver snapshots de esta carpeta"
        >
          <Camera className="h-5 w-5" />
          <span className="hidden sm:inline">Snapshots</span>
        </button>
      )}

      {/* Botones flotantes en carpetas: importar copia (si no es mía) + toggle admin.
          Abajo-derecha, apilados ARRIBA del botón Report (la izquierda/arriba
          chocaban con el navbar). */}
      {list?.isOrdered && !isTableView && !claimsDrawerOpen && (
        <div
          className={`fixed right-6 z-[60] flex flex-col items-end gap-2 ${
            isAdmin && list?.isOrdered ? "bottom-24" : "bottom-6"
          }`}
        >
          {renderShareControl("floating")}
          {canSales ? renderClaimButtons("floating") : null}
          {!isMember && isLoggedIn && (
            <button
              onClick={handleImportList}
              disabled={importing}
              className="flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:scale-105 hover:bg-emerald-700 disabled:opacity-70"
              title="Crear una copia de esta lista en tu cuenta"
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {importing ? "Importando…" : "Importar copia"}
              </span>
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => setShowPricing(true)}
              className="flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:scale-105 hover:bg-sky-700"
              title="Solo admin: precio de venta de la carpeta"
            >
              <Tag className="h-4 w-4" />
              {pricingLabel}
            </button>
          )}
          {/* Modo lista/tabla: para todos (buscar, filtrar, ordenar). */}
          <button
            onClick={() => setTableView(true)}
            className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-lg ring-1 ring-slate-200 transition-all hover:scale-105 hover:bg-slate-50"
            title="Ver como lista/tabla para buscar, filtrar y ordenar"
          >
            <Table2 className="h-4 w-4" />
            <span className="hidden sm:inline">Modo lista</span>
          </button>
        </div>
      )}
    </>
  );
};

export default ListDetailPage;
