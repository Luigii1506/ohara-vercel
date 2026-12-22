"use client";

import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";

// useLayoutEffect sin el aviso del servidor (la página también se pinta en el servidor).
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Tag,
  Camera,
  Copy,
  Eye,
  FileText,
  Gift,
  LayoutGrid,
  List,
  Loader2,
  Rows3,
  UserPlus,
} from "lucide-react";
import { ShareDrawer } from "@/components/lists/sharing/ShareDrawer";
import { NO_ACCESS, isSaleFolder, type ListCan, type ListRole } from "@/lib/lists/roles";
import Link from "next/link";
import { toast } from "react-toastify";
import { CardWithCollectionData } from "@/types";
import { BookFlipContainer } from "@/components/folder";
import { GridCard } from "@/components/folder/types";
import { FOLDER_FIT, fitFolderToArea } from "@/hooks/useFolderDimensions";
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
  MyClaimsDrawer,
  OwnerClaimsDrawer,
  claimBadgeOf,
  useListClaims,
  type ClaimBadge,
} from "@/components/lists/claims";
import { Button, EmptyState, Skeleton, type ActionItem } from "@/components/oh";
import { FolderHeader, type FolderView, type FolderViewOption } from "@/components/lists/folder-view/FolderHeader";
import { CardTile } from "@/components/lists/folder-view/CardTile";
import { CardViewer } from "@/components/lists/folder-view/CardViewer";
import { FolderSaleBar, SaleActions, type SaleActionsProps } from "@/components/lists/folder-view/SaleActions";
import { FolderPageNav } from "@/components/lists/folder-view/FolderPageNav";
import { useI18n } from "@/components/i18n/I18nProvider";
import { roleLabelOf } from "@/components/lists/sharing/roleText";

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
  const { tx, lang } = useI18n();
  const isAdmin = role === "ADMIN";
  const isLoggedIn = Boolean(userId);

  const snapshotParam = searchParams?.get("snapshot") ?? null;
  const viewingSnapshotId = snapshotParam ? Number(snapshotParam) : null;

  // Modo lista/tabla (?view=table): buscar, filtrar y ordenar en tabla.
  // Va en la URL para poder compartir el link ya en modo tabla.
  // Noir & Oro: también ?view=grid (la carpeta como cuadrícula); sin ?view = páginas (carpeta) o cuadrícula (lista).
  // Cambiar de vista es AL INSTANTE (dueño 2026-12-20: «se siente lageado»): la vista vive en el estado y la URL se
  // cambia con history.replaceState. Con router.replace Next pedía la página al servidor (RSC) antes de cambiarla.
  const urlView = searchParams?.get("view") ?? null;
  const [viewParam, setViewState] = useState<string | null>(urlView);
  useEffect(() => setViewState(urlView), [urlView]);
  const isTableView = viewParam === "table";
  const setViewParam = (value: string | null) => {
    setViewState(value);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("view", value);
    else url.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  };
  const setTableView = (on: boolean) => setViewParam(on ? "table" : null);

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
    const minText = min ? ` · ${tx("mín", "min")} ${min.currency === "MXN" ? "$" : "US$"}${min.amount}` : "";
    return `${previewSource ? tx("Vista: ", "Preview: ") : ""}${short}${minText}`;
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
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || tx("No se pudo guardar", "Couldn't save"));
      const label = PRICE_SOURCES.find((p) => p.value === next.priceSource)?.label;
      toast.success(
        tx(
          `Listo: vende a ${label}${next.minPrice ? ` con mínimo de ${next.minPrice}` : ""}`,
          `Done: selling at ${label}${next.minPrice ? ` with a minimum of ${next.minPrice}` : ""}`
        )
      );
      return true;
    } catch (error) {
      setList(before);
      toast.error(error instanceof Error ? error.message : tx("No se pudo guardar", "Couldn't save"));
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

  // Espacio real del binder (debajo del encabezado y arriba de la barra de venta): la carpeta se calcula para
  // caber EXACTO ahí (fitFolderToArea: la carta más grande posible, sin estirar casillas). Celular/escritorio
  // se decide con la ventana (mismo corte md que el CSS) para que el binder y el resto cambien juntos.
  const [binderEl, setBinderEl] = useState<HTMLDivElement | null>(null);
  const [binderArea, setBinderArea] = useState<{ width: number; height: number } | null>(null);
  // Fuera del celular la barra de páginas solo sale con UNA página: el área se guarda SIN ella (se le suma su alto si
  // está a la vista) para que decidir una o dos páginas no dependa de la barra (iba y venía, iPad horizontal).
  const desktopNavBarRef = useRef(false);
  useEffect(() => {
    if (!binderEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      const height = entry.contentRect.height + (desktopNavBarRef.current ? FOLDER_FIT.SINGLE_NAV_BAR_H : 0);
      // Área escondida o a medio acomodar (cambio de vista/tamaño): no recalcular con ceros.
      if (width < 50 || height < 50) return;
      setBinderArea((prev) =>
        prev && Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1 ? prev : { width, height }
      );
    });
    observer.observe(binderEl);
    return () => observer.disconnect();
  }, [binderEl]);
  const folderIsMobile = windowSize.width < 768;
  const folderDimensions = useMemo(
    () =>
      fitFolderToArea(
        list?.maxRows || 3,
        list?.maxColumns || 3,
        // Antes de medir: una estimación con la ventana (se corrige en el primer cuadro).
        binderArea ?? {
          width: windowSize.width - (folderIsMobile ? 8 : 48),
          height: windowSize.height - (folderIsMobile ? 250 : 240),
        },
        folderIsMobile
      ),
    [list?.maxRows, list?.maxColumns, binderArea, windowSize.width, windowSize.height, folderIsMobile]
  );
  // Una página (celular, tablet vertical, ventana angosta) o dos: lo decide fitFolderToArea por el tamaño de la carta.
  const folderSingle = folderDimensions.showSinglePage;
  const binderView = !isTableView && Boolean(list?.isOrdered) && viewParam !== "grid";
  const desktopNavBar = !folderIsMobile && folderSingle && binderView;
  // Antes de que el ResizeObserver mida la carpeta con la barra ya puesta (o quitada).
  useIsoLayoutEffect(() => {
    desktopNavBarRef.current = desktopNavBar;
  }, [desktopNavBar]);

  // El libro se arma UNA vez, ya con la medida real (antes se armaba con una estimación y se volvía a armar al
  // medir: un brinco al abrir). En una página arranca en la página 1: la cubierta (QR) no le sirve a quien compra
  // desde el celular; sigue a un ‹ de distancia.
  const [binderReady, setBinderReady] = useState(false);
  useEffect(() => {
    if (binderReady || !binderArea || !list?.isOrdered) return;
    if (folderSingle && currentPage === 0 && (list.totalPages ?? 0) >= 1) setCurrentPage(1);
    setBinderReady(true);
  }, [binderReady, binderArea, list?.isOrdered, list?.totalPages, folderSingle, currentPage]);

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
    // navigationFunctions llega DESPUÉS de montar la carpeta: sin él aquí, las flechas no servían hasta cambiar de página.
  }, [list, currentPage, navigationFunctions]);

  // Swipe detection functions
  const handleTouchStart = (e: React.TouchEvent) => {
    if (!list?.isOrdered || !folderSingle) return; // Solo carpeta en una página (celular / tablet vertical)

    const touch = e.touches[0];
    setTouchStart({ x: touch.clientX, y: touch.clientY });
    setTouchEnd(null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStart || !list?.isOrdered || !folderSingle) return;

    const touch = e.touches[0];
    setTouchEnd({ x: touch.clientX, y: touch.clientY });
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd || !list?.isOrdered || !folderSingle) return;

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
      toast.error(tx("Error al cargar la lista", "Error loading the folder"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [listId]);

  // Llegó con su link personal: ya ve sus compras en este dispositivo.
  useEffect(() => {
    if (claims.recovered) toast.success(tx("Listo: tus compras están en este dispositivo", "Done: your purchases are on this device"));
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
  // reflejado en la URL para que sea compartible/navegable. pushState (no router.push): el snapshot lo carga el
  // efecto de arriba en el navegador; pedirle la página al servidor solo hacía esperar (Next 14.2 sincroniza
  // useSearchParams con pushState, y «atrás» regresa a la vista anterior).
  const goToSnapshot = (snapshotId: number | null) => {
    const url = new URL(window.location.href);
    if (snapshotId) {
      url.searchParams.set("snapshot", String(snapshotId));
    } else {
      url.searchParams.delete("snapshot");
    }
    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const handleCardClick = (card: CardWithCollectionData, listCard?: { id?: number } | null) => {
    setSelectedCard(card);
    setSelectedListCardId(typeof listCard?.id === "number" ? listCard.id : null);
    setShowLargeImage(true);
  };

  // Compartir (dueño) o «de <dueño> · <permiso>» (a quien se la compartieron).
  const shareHere = Boolean(list && !list.isCollection && !viewingSnapshotId);
  const canShareHere = shareHere && access.can.share;
  const sharedWithMe = shareHere && !access.can.share && isMember && access.role !== "OWNER";

  // Botones de la venta: carrito y "Mis compras" (público) / "Ventas" (dueño). Mismas reglas de siempre.
  const saleActions: SaleActionsProps | null = (() => {
    if (!claimsOn) return null;
    if (canSales) {
      return {
        owner: true,
        pending: claimsView?.summary?.active ?? 0,
        alerts: claimsView?.alerts?.length ?? 0,
        disabled: !claimsView?.enabled,
        onOwner: () => setShowOwnerClaims(true),
      };
    }
    const cartCount = claims.cart.length;
    const showMine = myClaims.length > 0;
    if (!claimsView?.enabled && !showMine && !cartCount) return null;
    return {
      owner: false,
      showCart: Boolean(claimsView?.enabled || cartCount),
      cartCount,
      showMine,
      mineCount: myClaims.length,
      onCart: () => setShowCart(true),
      onMine: () => setShowMyClaims(true),
    };
  })();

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
        throw new Error(err?.error || tx("No se pudo importar la lista", "Couldn't import the folder"));
      }
      const created = await res.json();
      const newId = created?.id ?? created?.list?.id;
      toast.success(tx("Lista importada a tu cuenta", "Folder imported to your account"));
      if (newId) router.push(`/lists/${newId}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("Error al importar la lista", "Error importing the folder"));
    } finally {
      setImporting(false);
    }
  };

  // Precio, prefijo y link de TCGplayer de un mosaico (cuadrícula).
  const tilePriceOf = (listCard: ListCard) => {
    const soldPriceValue = getNumericPrice(listCard.soldPrice);
    const priceValue = listCard.isSold
      ? soldPriceValue ?? getListCardPriceValue(listCard)
      : getListCardPriceValue(listCard);
    if (priceValue === null) return { priceLabel: null, pricePrefix: "", tcgUrl: null };
    return {
      priceLabel: formatCurrency(priceValue, listCard.customCurrency || listCard.card.priceCurrency),
      pricePrefix: listCard.isSold
        ? tx("Vendida en ", "Sold for ")
        : listCard.isMissing
          ? tx("Objetivo ", "Target ")
          : "",
      tcgUrl: listCard.isSold ? null : getTcgUrl(listCard.card),
    };
  };

  // Carpeta (isOrdered = true): el binder que se hojea, sin scroll.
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
      <div
        ref={setBinderEl}
        // Celular: casi orilla a orilla y sin renglón de páginas abajo (van en la barra de abajo, FolderPageNav).
        className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden px-1 py-2 md:px-6 md:pb-3 md:pt-6"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {binderReady ? (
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
          showMobileNavigationButtons={false}
          onNavigatePrev={navigatePrev}
          onNavigateNext={navigateNext}
          maxNavigablePage={totalPagesWithCover}
        />
        ) : null}
      </div>
    );
  };

  // Cuadrícula: listas simples y la vista «Cuadrícula» de una carpeta (en el orden de la carpeta).
  const renderGrid = () => {
    if (!list) return null;
    const safeFilteredCards = displayedCards.filter(
      (listCard) => listCard && listCard.card && listCard.card.name && listCard.card.code
    );
    const ordered = list.isOrdered
      ? [...safeFilteredCards].sort(
          (a, b) =>
            (a.page ?? 9999) - (b.page ?? 9999) ||
            (a.row ?? 999) - (b.row ?? 999) ||
            (a.column ?? 999) - (b.column ?? 999)
        )
      : safeFilteredCards;

    return (
      <div className="min-h-0 w-full flex-1 overflow-y-auto overscroll-contain">
        {ordered.length > 0 ? (
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-5 px-3 pb-8 pt-4 sm:grid-cols-4 md:grid-cols-5 md:gap-x-4 md:gap-y-7 md:px-6 lg:grid-cols-6 lg:px-10 xl:grid-cols-7 2xl:grid-cols-8">
            {ordered.map((listCard, index) => (
              <CardTile
                key={listCard.id}
                index={index}
                name={listCard.card.name}
                code={listCard.card.code}
                src={listCard.card.src}
                quantity={listCard.quantity}
                state={listCard}
                {...tilePriceOf(listCard)}
                onOpen={() => handleCardClick(listCard.card, listCard)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<List className="h-6 w-6" aria-hidden />}
            title={tx("Lista vacía", "Empty folder")}
            description={tx("Tu lista está esperando las primeras cartas", "Your folder is waiting for its first cards")}
            className="h-full justify-center"
          />
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex w-full flex-col gap-5 px-4 py-5 md:px-10 md:py-8" aria-busy="true">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-20 rounded-full" />
          <Skeleton className="h-9 w-2/3 md:h-11 md:w-1/3" />
          <Skeleton className="h-4 w-40 rounded-full" />
        </div>
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-5 md:grid-cols-5 md:gap-x-4 lg:grid-cols-6 xl:grid-cols-7">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="aspect-[63/88] w-full rounded-[10px]" />
              <Skeleton className="h-3 w-3/4 rounded-full" />
              <Skeleton className="h-3 w-1/2 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="flex w-full items-center justify-center px-4">
        <EmptyState
          title={tx("Lista no encontrada", "Folder not found")}
          description={tx(
            "La lista que buscas no existe o no tienes acceso a ella.",
            "The folder you're looking for doesn't exist or you don't have access to it."
          )}
          action={
            <Link
              href="/lists"
              className="oh-press mt-2 inline-flex h-11 items-center gap-2 rounded-oh-control bg-oh-primary px-5 text-[15px] font-semibold text-oh-on-primary hover:brightness-110"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {tx("Volver a las listas", "Back to folders")}
            </Link>
          }
        />
      </div>
    );
  }

  // ─── Vistas: carpeta (páginas) / cuadrícula / lista ───
  const views: FolderViewOption[] = list.isOrdered
    ? [
        { value: "binder", label: tx("Carpeta", "Folder"), icon: <BookOpen className="h-4 w-4" aria-hidden /> },
        { value: "grid", label: tx("Cuadrícula", "Grid"), icon: <LayoutGrid className="h-4 w-4" aria-hidden /> },
        { value: "table", label: tx("Lista", "List"), icon: <Rows3 className="h-4 w-4" aria-hidden /> },
      ]
    : [
        { value: "grid", label: tx("Cuadrícula", "Grid"), icon: <LayoutGrid className="h-4 w-4" aria-hidden /> },
        { value: "table", label: tx("Lista", "List"), icon: <Rows3 className="h-4 w-4" aria-hidden /> },
      ];
  const currentView: FolderView = isTableView ? "table" : list.isOrdered && viewParam !== "grid" ? "binder" : "grid";
  const changeView = (next: FolderView) => {
    if (next === "table") setViewParam("table");
    else if (next === "grid") setViewParam(list.isOrdered ? "grid" : null);
    else setViewParam(null);
  };

  // ─── Acciones ───
  const openPricingMenu = (
    <SalePriceMenu
      label={pricingLabel}
      active={activeSource}
      // Guardar el precio solo si la carpeta es de un ADMIN (las demás siempre Market): si no, solo vista.
      isOwner={canSettings && Boolean(list.claimsAvailable)}
      onPick={(source) => {
        setPricingDraftSource(source);
        setShowPricing(true);
      }}
      onOpenSettings={() => {
        setPricingDraftSource(null);
        setShowPricing(true);
      }}
    />
  );

  const menuItems: ActionItem[] = [];
  if (isAdmin) {
    menuItems.push({
      label: "Generate Report",
      icon: <FileText className="h-4 w-4" aria-hidden />,
      onSelect: () => setShowReportDrawer(true),
    });
  }
  if (isAdmin && isOwner && !list.isCollection && !viewingSnapshotId) {
    // La carpeta es el inventario físico: de aquí salen los pools de Mystery.
    menuItems.push({
      label: tx("Armar Mystery", "Build Mystery"),
      hint: tx("Armar un pool de Mystery Pack con cartas de esta carpeta", "Build a Mystery Pack pool with cards from this folder"),
      icon: <Gift className="h-4 w-4" aria-hidden />,
      onSelect: () => router.push(`/studio/mystery?folder=${list.id}#armar`),
    });
  }
  if (canEditCards && !list.isCollection) {
    menuItems.push({
      label: "Snapshots",
      hint: tx("Ver snapshots de esta carpeta", "View snapshots of this folder"),
      icon: <Camera className="h-4 w-4" aria-hidden />,
      onSelect: () => setShowSnapshotsDrawer(true),
    });
  }

  const canImport = !isMember && isLoggedIn;
  const mobileMenuItems: ActionItem[] = [];
  // Celular: el precio de venta (admin) va en el ⋯ (antes era un 2.º renglón que le quitaba alto a la carpeta).
  if (isAdmin) {
    mobileMenuItems.push({
      label: tx("Precio de venta", "Sale price"),
      hint: pricingLabel,
      icon: <Tag className="h-4 w-4" aria-hidden />,
      onSelect: () => {
        setPricingDraftSource(null);
        setShowPricing(true);
      },
    });
  }
  if (canShareHere) {
    mobileMenuItems.push({
      label: tx("Compartir", "Share"),
      hint: tx("Dar acceso a otra persona", "Give someone else access"),
      icon: <UserPlus className="h-4 w-4" aria-hidden />,
      onSelect: () => setShowShare(true),
    });
  }
  if (canImport) {
    mobileMenuItems.push({
      label: importing ? tx("Importando…", "Importing…") : tx("Importar copia", "Import a copy"),
      hint: tx("Crear una copia de esta lista en tu cuenta", "Make a copy of this folder in your account"),
      icon: importing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />,
      disabled: importing,
      onSelect: () => void handleImportList(),
    });
  }

  const desktopActions = (
    <>
      {saleActions ? <SaleActions variant="header" {...saleActions} /> : null}
      {canShareHere ? (
        <Button variant="secondary" onClick={() => setShowShare(true)} title={tx("Dar acceso a otra persona", "Give someone else access")}>
          <UserPlus className="h-4 w-4" aria-hidden />
          {tx("Compartir", "Share")}
        </Button>
      ) : null}
      {canImport ? (
        <Button variant="secondary" onClick={handleImportList} disabled={importing} title={tx("Crear una copia de esta lista en tu cuenta", "Make a copy of this folder in your account")}>
          {importing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {importing ? tx("Importando…", "Importing…") : tx("Importar copia", "Import a copy")}
        </Button>
      ) : null}
      {isAdmin ? openPricingMenu : null}
    </>
  );

  // Visor de la carta abierta.
  const selectedListCard =
    selectedListCardId !== null ? displayedCards.find((c) => c.id === selectedListCardId) ?? null : null;
  const viewerPriceValue = selectedCard
    ? selectedListCard
      ? getListCardPriceValue(selectedListCard)
      : getCardPriceValue(selectedCard)
    : null;

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
      {viewingSnapshotId && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-oh-gold/30 bg-oh-gold-soft px-4 py-2 text-sm text-oh-gold-ink md:px-10">
          <div className="flex min-w-0 items-center gap-2">
            <Camera className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate font-semibold">
              {loadingSnapshot
                ? tx("Cargando snapshot…", "Loading snapshot…")
                : `${tx("Viendo snapshot", "Viewing snapshot")}${snapshotData?.label ? `: ${snapshotData.label}` : ""}`}
            </span>
          </div>
          <Button size="sm" onClick={() => goToSnapshot(null)} className="shrink-0">
            <Eye className="h-3.5 w-3.5" aria-hidden />
            {tx("Vista actual", "Current view")}
          </Button>
        </div>
      )}

      <FolderHeader
        title={list.name}
        kindLabel={list.isOrdered ? tx("Carpeta", "Folder") : tx("Lista", "List")}
        color={list.color}
        cardCount={displayedCards.length}
        valueLabel={isMember || isAdmin ? folderTotalLabel : null}
        shared={sharedWithMe ? { ownerName: access.ownerName, roleLabel: roleLabelOf(access.role, lang, access.roleLabel) } : null}
        onBack={() => router.push("/lists")}
        view={currentView}
        views={views}
        onViewChange={changeView}
        desktopActions={desktopActions}
        menuItems={menuItems}
        mobileMenuItems={mobileMenuItems}
      />

      {currentView === "table" ? (
        <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          <ListTableView
            embedded
            listName={list.name}
            isOrdered={list.isOrdered}
            cards={displayedCards}
            getPrice={(listCard) =>
              listCard.isSold
                ? getNumericPrice(listCard.soldPrice) ?? getListCardPriceValue(listCard)
                : getListCardPriceValue(listCard)
            }
            getCurrency={(listCard) => listCard.customCurrency || listCard.card.priceCurrency}
            toUsd={(price, currency) => usdForTotals(price, currency, pricing)}
            formatMoney={formatCurrency}
            getTcgUrl={getTcgUrl}
            onCardClick={handleCardClick}
            onBack={() => router.push("/lists")}
            onExitTable={() => setTableView(false)}
            exitLabel={list.isOrdered ? tx("Modo carpeta", "Folder mode") : tx("Modo cuadrícula", "Grid mode")}
            showTotal={isMember || isAdmin}
          />
        </div>
      ) : currentView === "binder" ? (
        renderOrderedList()
      ) : (
        renderGrid()
      )}

      {/* Celular: carrito / «Mis compras» / «Ventas» abajo, al alcance del pulgar. En escritorio van arriba. */}
      {/* Celular: páginas de la carpeta (‹ 3 / 22 ›) + carrito / «Mis compras» / «Ventas» en UNA barra abajo, al
          alcance del pulgar. En escritorio van arriba y a los lados de la carpeta. */}
      {/* Celular: siempre (páginas y/o venta). Tablet/escritorio con la carpeta en UNA página: solo las páginas (la
          venta va arriba); con dos páginas las flechas van a los lados de la carpeta. */}
      {(folderIsMobile && (saleActions || currentView === "binder")) || desktopNavBar ? (
        <FolderSaleBar visibleOnDesktop={!folderIsMobile}>
          {currentView === "binder" ? (
            <FolderPageNav
              page={Math.max(0, currentPage)}
              totalPages={Math.max(1, list.totalPages || 1)}
              onPrev={navigatePrev}
              onNext={navigateNext}
              className={saleActions && folderIsMobile ? undefined : "mx-auto"}
            />
          ) : null}
          {saleActions && folderIsMobile ? (
            <div className="min-w-0 flex-1">
              <SaleActions variant="bar" compact={currentView === "binder"} {...saleActions} />
            </div>
          ) : null}
        </FolderSaleBar>
      ) : null}

      {selectedCard ? (
        <CardViewer
          open={showLargeImage}
          onOpenChange={setShowLargeImage}
          // Comprador: la compra fija abajo del visor en el celular.
          stickyActions={!canSales}
          name={selectedCard.name}
          code={selectedCard.code}
          src={selectedCard.src}
          state={selectedListCard ?? undefined}
          priceLabel={
            viewerPriceValue !== null
              ? formatCurrency(viewerPriceValue, selectedListCard?.customCurrency || selectedCard.priceCurrency)
              : null
          }
          tcgUrl={viewerPriceValue !== null ? getTcgUrl(selectedCard) : null}
        >
          {claimsOn && selectedListCardId !== null ? (
            <ClaimPanel
              bare={!canSales && folderIsMobile}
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
        </CardViewer>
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
              priceLabel: tilePriceOf(listCard).priceLabel,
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
    </div>
  );
};

export default ListDetailPage;
