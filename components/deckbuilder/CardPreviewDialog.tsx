"use client";

import React, { useState, useRef, useCallback, useMemo, useEffect } from "react";
import {
  X,
  ZoomIn,
  Gavel,
  Info,
  DollarSign,
  Layers,
  Check,
  Printer,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { toast } from "react-toastify";
import { CardWithCollectionData } from "@/types";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import BaseDrawer from "@/components/ui/BaseDrawer";
import {
  CardEffectText,
  CardStatChips,
  DetailEyebrow,
} from "@/components/card-detail/CardDetailBlocks";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import { usePrintQueueStore } from "@/store/printQueueStore";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { MessageKey } from "@/components/i18n/messages";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { PriceField } from "@/components/PriceFieldToggle";

// Helper functions for price formatting
const getNumericPrice = (value: any) => {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
};

const formatCurrency = (value: number, currency?: string | null) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "USD",
    minimumFractionDigits: 2,
  }).format(value);

const openTcgplayer = (webUrl: string) => {
  window.open(webUrl, "_blank", "noopener,noreferrer");
};

type TabId = "details" | "pricing" | "rulings" | "variants";

interface CardPreviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  card: CardWithCollectionData | null;
  baseCard?: CardWithCollectionData | null;
  currentQuantity?: number;
  // Optional deck builder actions
  onAddCard?: () => void;
  onRemoveCard?: () => void;
  maxQuantity?: number;
  canAdd?: boolean;
  canRemove?: boolean;
  isLeaderSelection?: boolean;
  priceField?: PriceField;
}

const CardPreviewDialog: React.FC<CardPreviewDialogProps> = ({
  isOpen,
  onClose,
  card,
  baseCard,
  currentQuantity = 0,
  priceField = "marketPrice",
}) => {
  const { t } = useI18n();
  const addToPrintQueue = usePrintQueueStore((state) => state.addCard);
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [glarePosition, setGlarePosition] = useState({ x: 50, y: 50 });
  const [isHovering, setIsHovering] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("details");
  const [selectedVariantId, setSelectedVariantId] = useState<
    string | number | null
  >(null);
  const [historyRange, setHistoryRange] = useState<
    "30" | "90" | "180" | "365"
  >("90");
  const [priceHistory, setPriceHistory] = useState<
    { date: string; price: number }[] | null
  >(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((clientX: number, clientY: number) => {
    if (!cardRef.current) return;

    const rect = cardRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Calculate tilt based on cursor position relative to center
    const tiltX = ((clientY - centerY) / (rect.height / 2)) * -15;
    const tiltY = ((clientX - centerX) / (rect.width / 2)) * 15;

    // Calculate glare position (0-100%)
    const glareX = ((clientX - rect.left) / rect.width) * 100;
    const glareY = ((clientY - rect.top) / rect.height) * 100;

    setTilt({ x: tiltX, y: tiltY });
    setGlarePosition({ x: glareX, y: glareY });
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      handleMove(e.clientX, e.clientY);
    },
    [handleMove]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length > 0) {
        // Don't preventDefault - let touchAction: "none" on the element handle it
        // This allows scrolling elsewhere in the drawer
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    [handleMove]
  );

  const handleEnter = useCallback(() => {
    setIsHovering(true);
  }, []);

  const handleLeave = useCallback(() => {
    setIsHovering(false);
    setTilt({ x: 0, y: 0 });
    setGlarePosition({ x: 50, y: 50 });
  }, []);

  // For alternates: use card for image/price/set, baseCard for effect/texts/types
  // For regular cards: card and baseCard are the same
  const altCard = card || baseCard;
  const infoCard = baseCard || card;

  // Rulings from base card (infoCard)
  const rulings = infoCard?.rulings || [];
  const hasRulings = rulings.length > 0;
  const isDon = (infoCard?.category || "").toLowerCase() === "don";
  const variants = useMemo(
    () => (infoCard ? [infoCard, ...(infoCard.alternates ?? [])] : []),
    [infoCard]
  );
  const hasVariants = variants.length > 1;

  // La variante que se está mostrando arriba (imagen/precio/tcgplayer):
  // la seleccionada a mano en la pestaña Variantes, o si no, la que abrió el diálogo.
  const displayedCard = useMemo<CardWithCollectionData>(() => {
    if (selectedVariantId != null) {
      const found = variants.find((v) => v.id === selectedVariantId);
      if (found) return found;
    }
    return altCard as CardWithCollectionData;
  }, [selectedVariantId, variants, altCard]);

  const selectVariant = useCallback((variant: CardWithCollectionData) => {
    setSelectedVariantId(variant.id);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const tabs = useMemo(() => {
    const list: { id: TabId; label: string; icon: typeof Info }[] = [];
    if (!isDon) list.push({ id: "details", label: t("cardPreview.tabDetails"), icon: Info });
    list.push({ id: "pricing", label: t("cardPreview.tabPricing"), icon: DollarSign });
    if (!isDon && hasRulings)
      list.push({ id: "rulings", label: t("cardPreview.tabRulings"), icon: Gavel });
    list.push({ id: "variants", label: t("cardPreview.tabVariants"), icon: Layers });
    return list;
  }, [isDon, hasRulings, t]);

  // Reset a la primera pestaña disponible y a la variante original cuando
  // cambia la carta mostrada (nueva apertura del diálogo).
  useEffect(() => {
    setSelectedVariantId(null);
    if (!tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(tabs[0]?.id ?? "pricing");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infoCard?.id]);

  // Historial de precio (para la gráfica de la pestaña Pricing). Solo se
  // pide cuando esa pestaña está activa, y se vuelve a pedir si cambia la
  // variante mostrada o el rango seleccionado (1M/3M/6M/1Y).
  const displayedCardId = displayedCard?.id;
  useEffect(() => {
    if (activeTab !== "pricing" || displayedCardId == null) return;
    let cancelled = false;
    setPriceHistory(null);
    setHistoryLoading(true);
    fetch(`/api/market/cards/${displayedCardId}/history?days=${historyRange}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled) setPriceHistory(d?.history ?? []);
      })
      .catch(() => {
        if (!cancelled) setPriceHistory([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, displayedCardId, historyRange]);

  if (!altCard || !infoCard) return null;

  const priceValue = getNumericPrice(
    priceField === "midPrice" ? displayedCard.midPrice : displayedCard.marketPrice
  );
  const lowValue = getNumericPrice(displayedCard.lowPrice);
  const midValue = getNumericPrice(displayedCard.midPrice);
  const highValue = getNumericPrice(displayedCard.highPrice);
  const selectedPriceLabel =
    priceField === "midPrice"
      ? t("cardPreview.priceMid")
      : t("cardPreview.priceMarket");
  const tcgUrl =
    displayedCard?.tcgUrl && displayedCard.tcgUrl !== ""
      ? displayedCard.tcgUrl
      : `https://www.tcgplayer.com/search/one-piece-card-game/product?productLineName=one-piece-card-game&page=1&view=grid&q=${encodeURIComponent(
          displayedCard.name
        )}&Rarity=${encodeURIComponent(
          displayedCard.rarity ?? infoCard.rarity ?? ""
        )}&Color=${encodeURIComponent(
          infoCard.colors?.[0]?.color ?? ""
        )}&CardType=${encodeURIComponent(infoCard.category ?? "")}`;
  const isUsCard = (displayedCard?.region ?? infoCard?.region) === "US";
  const showQuantityBadge =
    currentQuantity > 0 && displayedCard.id === altCard.id;

  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeTab)
  );

  const handleAddToPrintQueue = () => {
    addToPrintQueue(displayedCard);
    toast.success("Carta añadida a la cola de impresión");
  };

  const eyebrowParts = [
    displayedCard.rarity ?? infoCard.rarity,
    infoCard.category,
  ].filter(Boolean);
  const versionLabel =
    selectedVariantId != null
      ? displayedCard.alias && displayedCard.alias !== "0"
        ? displayedCard.alias
        : displayedCard.alternateArt || t("cardPreview.tabVariants")
      : null;

  return (
    <>
      <BaseDrawer
        isOpen={isOpen}
        onClose={onClose}
        maxHeight="92vh"
        desktopModal
        desktopMaxWidth="max-w-lg"
        fullScreenMobile
        showHandle={false}
      >
        <div className="flex h-[100dvh] flex-col bg-oh-raised font-oh-sans text-oh-ink md:h-[min(85vh,820px)]">
          {/* Encabezado: identidad de la variante mostrada */}
          <div
            className="shrink-0 border-b border-oh-border bg-oh-raised px-4 pb-3"
            style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {eyebrowParts.length > 0 && (
                  <DetailEyebrow className="truncate">
                    {eyebrowParts.join(" · ")}
                  </DetailEyebrow>
                )}
                {/* Name — identidad: siempre la variante mostrada, no la
                    "representativa de familia" (crítico para DON!!, ver
                    DonModal.tsx: muchas cartas DON comparten código genérico
                    sin ser variantes entre sí). */}
                <h2 className="font-oh-display text-[24px] font-normal leading-[1.1] tracking-[-0.01em] text-oh-ink">
                  {displayedCard.name}
                </h2>
                {/* Types - from base card */}
                {infoCard.types && infoCard.types.length > 0 && (
                  <p className="truncate text-[13px] text-oh-subtle">
                    {infoCard.types
                      .map((t: { type: string }) => t.type)
                      .join(" / ")}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="oh-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-oh-muted text-oh-ink outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </div>

          {/* Contenido con scroll */}
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            style={{
              WebkitOverflowScrolling: "touch",
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Arte grande con inclinación 3D */}
            <div className="flex justify-center bg-oh-muted/60 px-4 pb-5 pt-6">
              <div
                ref={cardRef}
                className="relative cursor-zoom-in"
                style={{ perspective: "1000px", touchAction: "none" }}
                onMouseMove={handleMouseMove}
                onMouseEnter={handleEnter}
                onMouseLeave={handleLeave}
                onTouchMove={handleTouchMove}
                onTouchStart={handleEnter}
                onTouchEnd={handleLeave}
                onClick={() => setShowLargeImage(true)}
              >
                {/* Floating Animation Wrapper */}
                <div
                  className={!isHovering ? "animate-card-float" : ""}
                  style={{ transformStyle: "preserve-3d" }}
                >
                  {/* Card Container with Tilt */}
                  <div
                    className="relative transition-transform duration-150 ease-out"
                    style={{
                      transform: isHovering
                        ? `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(1.02)`
                        : "rotateX(0deg) rotateY(0deg) scale(1)",
                      transformStyle: "preserve-3d",
                    }}
                  >
                    <div
                      key={displayedCard.id}
                      className="oh-sheen relative aspect-[2.5/3.5] w-64 overflow-hidden rounded-[14px] ring-1 ring-oh-border animate-in fade-in zoom-in-[0.98] duration-200 sm:w-72"
                      style={{
                        boxShadow: isHovering
                          ? "0 30px 60px -15px rgb(var(--oh-shadow) / 0.5), 0 15px 30px -10px rgb(var(--oh-shadow) / 0.3)"
                          : "0 25px 50px -12px rgb(var(--oh-shadow) / 0.4), 0 10px 25px -8px rgb(var(--oh-shadow) / 0.2)",
                        transition: "box-shadow 0.3s ease",
                      }}
                    >
                      <img
                        src={getOptimizedImageUrl(displayedCard.src, "medium")}
                        alt={infoCard.name}
                        className="h-full w-full object-cover"
                        draggable={false}
                      />

                      {/* Cantidad en el mazo */}
                      {showQuantityBadge && (
                        <div className="absolute right-2 top-2 z-20 flex h-7 min-w-[28px] items-center justify-center rounded-full bg-oh-primary px-2 font-oh-mono text-sm font-bold tabular-nums text-oh-on-primary shadow-oh-card ring-2 ring-oh-raised">
                          x{currentQuantity}
                        </div>
                      )}

                      {/* Glare/Shine Effect */}
                      <div
                        className="absolute inset-0 pointer-events-none transition-opacity duration-300 z-10"
                        style={{
                          opacity: isHovering ? 0.6 : 0,
                          background: `radial-gradient(
                          circle at ${glarePosition.x}% ${glarePosition.y}%,
                          rgba(255, 255, 255, 0.8) 0%,
                          rgba(255, 255, 255, 0.4) 20%,
                          transparent 60%
                        )`,
                        }}
                      />

                      {/* Holographic Rainbow Effect */}
                      <div
                        className="absolute inset-0 pointer-events-none transition-opacity duration-300 mix-blend-color-dodge z-10"
                        style={{
                          opacity: isHovering ? 0.15 : 0,
                          background: `linear-gradient(
                          ${45 + tilt.y * 2}deg,
                          rgba(255, 0, 0, 0.5) 0%,
                          rgba(255, 154, 0, 0.5) 10%,
                          rgba(208, 222, 33, 0.5) 20%,
                          rgba(79, 220, 74, 0.5) 30%,
                          rgba(63, 218, 216, 0.5) 40%,
                          rgba(47, 201, 226, 0.5) 50%,
                          rgba(28, 127, 238, 0.5) 60%,
                          rgba(95, 21, 242, 0.5) 70%,
                          rgba(186, 12, 248, 0.5) 80%,
                          rgba(251, 7, 217, 0.5) 90%,
                          rgba(255, 0, 0, 0.5) 100%
                        )`,
                        }}
                      />
                    </div>

                    {/* Zoom Hint */}
                    <div
                      className={`absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm transition-opacity duration-200 ${
                        isHovering ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      <ZoomIn className="h-3 w-3" aria-hidden />
                      <span>{t("cardPreview.tapToExpand")}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Código + precio */}
            <div className="flex items-end justify-between gap-3 border-b border-oh-border px-4 py-3.5">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-oh-mono text-[15px] font-semibold tabular-nums tracking-wide text-oh-ink">
                  {displayedCard.code}
                </span>
                {versionLabel && (
                  <span className="truncate text-[13px] text-oh-subtle">
                    {versionLabel}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <DetailEyebrow>{selectedPriceLabel}</DetailEyebrow>
                <span
                  className={`font-oh-mono text-[22px] font-semibold leading-none tabular-nums ${
                    priceValue ? "text-oh-gold-ink" : "text-oh-faint"
                  }`}
                >
                  {priceValue
                    ? formatCurrency(priceValue, displayedCard.priceCurrency)
                    : "—"}
                </span>
              </div>
            </div>

            {/* Pestañas */}
            <Tabs
              value={activeTab}
              onValueChange={(value) => setActiveTab(value as TabId)}
            >
              <div className="sticky top-0 z-[5] bg-oh-raised/95 px-4 py-2.5 backdrop-blur">
                <TabsList className="relative flex h-auto w-full gap-0 rounded-full bg-oh-muted p-1 text-oh-subtle">
                  <div
                    aria-hidden
                    className="absolute bottom-1 left-1 top-1 rounded-full bg-oh-primary shadow-oh-xs transition-transform duration-300 ease-oh"
                    style={{
                      width: `calc((100% - 0.5rem) / ${tabs.length})`,
                      transform: `translateX(${activeIndex * 100}%)`,
                    }}
                  />
                  {tabs.map((tab) => (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      className="relative z-10 flex h-10 flex-1 items-center justify-center gap-1.5 rounded-oh-control bg-transparent px-1 text-[13px] font-semibold text-oh-subtle shadow-none transition-colors focus-visible:ring-oh-gold focus-visible:ring-offset-0 data-[state=active]:bg-transparent data-[state=active]:text-oh-on-primary data-[state=active]:shadow-none"
                    >
                      <tab.icon className="h-[15px] w-[15px]" strokeWidth={2.25} aria-hidden />
                      <span>{tab.label}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

              {!isDon && (
                <TabsContent value="details" className="mt-0 flex flex-col gap-5 px-4 pb-6 pt-3">
                  <CardStatChips card={infoCard} />
                  <CardEffectText card={infoCard} />
                </TabsContent>
              )}

              <TabsContent value="pricing" className="mt-0 space-y-3 px-4 pb-6 pt-3">
                {priceValue ? (
                  <>
                    <div className="rounded-oh-card border border-oh-border bg-oh-surface p-4 text-center shadow-oh-xs">
                      <DetailEyebrow>{selectedPriceLabel}</DetailEyebrow>
                      <p className="mt-1.5 font-oh-mono text-[34px] font-semibold leading-none tabular-nums text-oh-gold-ink">
                        {formatCurrency(priceValue, displayedCard.priceCurrency)}
                      </p>
                      {displayedCard.priceUpdatedAt && (
                        <p className="mt-2 text-xs text-oh-subtle">
                          {t("cardPreview.priceLastUpdated", {
                            date: new Date(
                              displayedCard.priceUpdatedAt as unknown as string
                            ).toLocaleDateString(),
                          })}
                        </p>
                      )}
                    </div>

                    {priceField === "marketPrice" && (
                      <PriceHistoryCard
                        history={priceHistory}
                        loading={historyLoading}
                        range={historyRange}
                        onRangeChange={setHistoryRange}
                        currency={displayedCard.priceCurrency}
                        t={t}
                      />
                    )}

                    {(lowValue || midValue || highValue) && (
                      <div className="grid grid-cols-3 gap-2">
                        <PriceStat
                          label={t("cardPreview.priceLow")}
                          value={lowValue}
                          currency={displayedCard.priceCurrency}
                        />
                        <PriceStat
                          label={t("cardPreview.priceMid")}
                          value={midValue}
                          currency={displayedCard.priceCurrency}
                          emphasize
                        />
                        <PriceStat
                          label={t("cardPreview.priceHigh")}
                          value={highValue}
                          currency={displayedCard.priceCurrency}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-oh-card border border-dashed border-oh-border px-4 py-8 text-center text-sm text-oh-subtle">
                    {t("cardPreview.noPriceData")}
                  </div>
                )}
              </TabsContent>

              {!isDon && hasRulings && (
                <TabsContent value="rulings" className="mt-0 px-4 pb-6 pt-3">
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-oh-gold-soft text-oh-gold-ink">
                      <Gavel className="h-4 w-4" aria-hidden />
                    </span>
                    <DetailEyebrow>
                      {t("cardPreview.rulingsSubtitle", { count: rulings.length })}
                    </DetailEyebrow>
                  </div>
                  <div className="space-y-2.5">
                    {rulings.map((ruling, index) => (
                      <div
                        key={ruling.id || index}
                        className="rounded-oh-card border border-oh-border bg-oh-surface p-4"
                      >
                        {/* Question */}
                        <div className="mb-3 flex gap-3">
                          <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-oh-gold-soft font-oh-mono text-[11px] font-bold text-oh-gold-ink">
                            Q
                          </span>
                          <p className="text-[15px] font-semibold leading-relaxed text-oh-ink">
                            {ruling.question}
                          </p>
                        </div>
                        {/* Answer */}
                        <div className="flex gap-3">
                          <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-oh-muted font-oh-mono text-[11px] font-bold text-oh-subtle">
                            A
                          </span>
                          <p className="text-[15px] leading-relaxed text-oh-subtle">
                            {ruling.answer}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </TabsContent>
              )}

              <TabsContent value="variants" className="mt-0 px-4 pb-6 pt-3">
                {hasVariants ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {variants.map((variant, idx) => {
                      const isSelected = variant.id === displayedCard.id;
                      const vPrice = getNumericPrice(
                        priceField === "midPrice" ? variant.midPrice : variant.marketPrice
                      );
                      const label =
                        idx === 0
                          ? t("cardPreview.variantsBase")
                          : variant.alias && variant.alias !== "0"
                            ? variant.alias
                            : variant.alternateArt || t("cardPreview.tabVariants");
                      return (
                        <button
                          type="button"
                          key={variant.id}
                          onClick={() => selectVariant(variant)}
                          onPointerDown={(e) => e.stopPropagation()}
                          aria-pressed={isSelected}
                          className={`oh-press group flex flex-col overflow-hidden rounded-oh-card border bg-oh-surface text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold ${
                            isSelected
                              ? "border-transparent ring-2 ring-oh-gold"
                              : "border-oh-border"
                          }`}
                        >
                          <div className="relative aspect-[2.5/3.5] w-full overflow-hidden bg-oh-muted">
                            <img
                              src={getOptimizedImageUrl(variant.src, "small")}
                              alt={variant.name}
                              className="h-full w-full object-cover"
                              draggable={false}
                            />
                            {isSelected && (
                              <div className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-oh-gold text-oh-on-gold shadow-oh-card">
                                <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col gap-0.5 px-2.5 py-2">
                            <p className="truncate text-xs font-semibold text-oh-ink">
                              {label}
                            </p>
                            {vPrice ? (
                              <p className="font-oh-mono text-xs font-semibold tabular-nums text-oh-gold-ink">
                                {formatCurrency(vPrice, variant.priceCurrency)}
                              </p>
                            ) : (
                              <p className="font-oh-mono text-xs text-oh-faint">—</p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-oh-card border border-dashed border-oh-border px-4 py-8 text-center text-sm text-oh-subtle">
                    {t("cardPreview.noVariants")}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>

          {/* Acciones fijas abajo (respetan la zona segura) */}
          <div
            className="oh-safe-b shrink-0 border-t border-oh-border bg-oh-raised"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex gap-2 px-4 py-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddToPrintQueue();
                }}
                className={`oh-press inline-flex h-12 items-center justify-center gap-2 rounded-oh-control border border-oh-border bg-oh-surface px-5 text-[15px] font-semibold text-oh-ink outline-none focus-visible:ring-2 focus-visible:ring-oh-gold ${
                  isUsCard ? "shrink-0" : "flex-1"
                }`}
              >
                <Printer className="h-[18px] w-[18px]" aria-hidden />
                <span>Imprimir</span>
              </button>
              {isUsCard && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openTcgplayer(tcgUrl);
                  }}
                  className="oh-press inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-oh-control bg-oh-primary px-5 text-[15px] font-semibold text-oh-on-primary outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-raised"
                >
                  <TcgplayerLogo className="h-5 w-12 shrink-0" />
                  <span className="truncate">{t("cardPreview.viewOnTcg")}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </BaseDrawer>

      {/* Large Image Overlay */}
      {showLargeImage && displayedCard && (
        <div
          className="oh-overlay fixed inset-0 z-[9999] flex cursor-zoom-out items-center justify-center bg-black/85 px-5 font-oh-sans backdrop-blur-md"
          onClick={() => setShowLargeImage(false)}
          onTouchEnd={(e) => {
            e.preventDefault();
            setShowLargeImage(false);
          }}
        >
          <div className="w-full max-w-md pointer-events-none">
            <div className="py-3 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">
              {t("cardPreview.tapToClose")}
            </div>
            <div className="flex flex-col items-center gap-4">
              <img
                src={getOptimizedImageUrl(displayedCard.src, "large")}
                className="oh-fade max-h-[calc(100dvh-150px)] max-w-full rounded-[18px] object-contain shadow-oh-pop"
                alt={displayedCard.name}
              />
              <div className="text-center">
                <span className="font-oh-mono text-base font-semibold tracking-wide text-oh-gold">
                  {displayedCard.code}
                </span>
                {displayedCard.sets && displayedCard.sets.length > 0 && (
                  <p className="mt-1 block text-sm text-white/60">
                    {
                      (displayedCard.sets[0] as { set?: { title?: string } })
                        ?.set?.title
                    }
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const PriceStat: React.FC<{
  label: string;
  value: number | null;
  currency?: string | null;
  emphasize?: boolean;
}> = ({ label, value, currency, emphasize }) => (
  <div
    className={`flex flex-col items-center gap-1 rounded-oh-card border px-2 py-3 text-center ${
      emphasize
        ? "border-transparent bg-oh-gold-soft"
        : "border-oh-border bg-oh-surface"
    }`}
  >
    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">
      {label}
    </p>
    <p
      className={`font-oh-mono text-sm font-semibold tabular-nums ${
        emphasize ? "text-oh-gold-ink" : "text-oh-ink"
      }`}
    >
      {value ? formatCurrency(value, currency) : "—"}
    </p>
  </div>
);

const HISTORY_RANGES: {
  key: "30" | "90" | "180" | "365";
  labelKey: MessageKey;
}[] = [
  { key: "30", labelKey: "cardPreview.chartRange1M" },
  { key: "90", labelKey: "cardPreview.chartRange3M" },
  { key: "180", labelKey: "cardPreview.chartRange6M" },
  { key: "365", labelKey: "cardPreview.chartRange1Y" },
];

const PriceHistoryCard: React.FC<{
  history: { date: string; price: number }[] | null;
  loading: boolean;
  range: "30" | "90" | "180" | "365";
  onRangeChange: (range: "30" | "90" | "180" | "365") => void;
  currency?: string | null;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}> = ({ history, loading, range, onRangeChange, currency, t }) => {
  const hasData = !!history && history.length >= 2;
  const first = hasData ? history![0].price : null;
  const last = hasData ? history![history!.length - 1].price : null;
  const changePct =
    first != null && last != null && first !== 0
      ? ((last - first) / first) * 100
      : null;
  const up = (changePct ?? 0) >= 0;

  return (
    <div className="rounded-oh-card border border-oh-border bg-oh-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">
            {t("cardPreview.chartTitle")}
          </p>
          {hasData && changePct != null && (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-oh-mono text-[10px] font-bold tabular-nums ${
                up ? "bg-oh-ok-soft text-oh-ok" : "bg-oh-live-soft text-oh-live"
              }`}
            >
              {up ? (
                <TrendingUp className="h-2.5 w-2.5" strokeWidth={3} />
              ) : (
                <TrendingDown className="h-2.5 w-2.5" strokeWidth={3} />
              )}
              {up ? "+" : ""}
              {changePct.toFixed(1)}%
            </span>
          )}
        </div>
        <div className="flex gap-0.5 rounded-full bg-oh-muted p-0.5">
          {HISTORY_RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => onRangeChange(r.key)}
              aria-pressed={range === r.key}
              className={`oh-press h-8 min-w-[36px] rounded-oh-control px-2 font-oh-mono text-[11px] font-bold transition-colors ${
                range === r.key
                  ? "bg-oh-primary text-oh-on-primary shadow-oh-xs"
                  : "text-oh-subtle hover:text-oh-ink"
              }`}
            >
              {t(r.labelKey)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div aria-hidden className="oh-skeleton h-40 rounded-xl" />
      ) : hasData ? (
        <PriceHistoryChart history={history!} currency={currency} t={t} />
      ) : (
        <div className="flex h-40 items-center justify-center text-center text-xs text-oh-subtle">
          {t("cardPreview.chartNoData")}
        </div>
      )}
    </div>
  );
};

const PriceHistoryChart: React.FC<{
  history: { date: string; price: number }[];
  currency?: string | null;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}> = ({ history, currency, t }) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const w = 320;
  const h = 140;
  const padX = 3;
  const padTop = 18;
  const padBottom = 4;

  const prices = history.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const innerH = h - padTop - padBottom;
  const stepX = (w - padX * 2) / (history.length - 1);
  const x = (i: number) => padX + i * stepX;
  const y = (v: number) => padTop + innerH - ((v - min) / range) * innerH;

  const points = history.map((p, i) => ({ x: x(i), y: y(p.price) }));

  // Curva suave a través de los puntos medios (Q bezier), barato y prolijo.
  let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    linePath += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  if (points.length > 1) {
    const lastPt = points[points.length - 1];
    const prevPt = points[points.length - 2];
    linePath += ` Q ${prevPt.x.toFixed(1)} ${prevPt.y.toFixed(1)} ${lastPt.x.toFixed(1)} ${lastPt.y.toFixed(1)}`;
  }

  const lastPt = points[points.length - 1];
  const firstPt = points[0];
  const areaPath = `${linePath} L ${lastPt.x.toFixed(1)} ${h} L ${firstPt.x.toFixed(1)} ${h} Z`;

  const up = prices[prices.length - 1] >= prices[0];
  // Sube = verde, baja = rojo (tokens de estado; cambian con Marfil/Noche).
  const color = up ? "rgb(var(--oh-ok))" : "rgb(var(--oh-live))";
  const gradientId = `price-chart-fill-${up ? "up" : "down"}`;

  const updatePointer = (clientX: number, rect: DOMRect) => {
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHoverIndex(Math.round(ratio * (history.length - 1)));
  };

  const hovered = hoverIndex != null ? history[hoverIndex] : null;
  const hoverX = hoverIndex != null ? points[hoverIndex].x : null;
  const hoverY = hoverIndex != null ? points[hoverIndex].y : null;
  const tooltipW = 74;
  const tooltipX = hoverX != null
    ? Math.min(Math.max(hoverX - tooltipW / 2, padX), w - padX - tooltipW)
    : 0;

  return (
    <div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-40 w-full touch-none select-none"
        preserveAspectRatio="none"
        onMouseMove={(e) =>
          updatePointer(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        onMouseLeave={() => setHoverIndex(null)}
        onTouchStart={(e) =>
          updatePointer(
            e.touches[0].clientX,
            e.currentTarget.getBoundingClientRect()
          )
        }
        onTouchMove={(e) =>
          updatePointer(
            e.touches[0].clientX,
            e.currentTarget.getBoundingClientRect()
          )
        }
        onTouchEnd={() => setHoverIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.22 }} />
            <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path
          d={linePath}
          fill="none"
          style={{ stroke: color }}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={lastPt.x} cy={lastPt.y} r={3.5} style={{ fill: color }} />
        <circle
          cx={lastPt.x}
          cy={lastPt.y}
          r={6}
          style={{ fill: color }}
          opacity={0.18}
        />

        {hoverX != null && hoverY != null && (
          <>
            <line
              x1={hoverX}
              y1={padTop}
              x2={hoverX}
              y2={h}
              style={{ stroke: "rgb(var(--oh-faint))" }}
              strokeWidth={1}
              strokeDasharray="3,3"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx={hoverX}
              cy={hoverY}
              r={4}
              style={{ fill: "rgb(var(--oh-raised))", stroke: color }}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <g transform={`translate(${tooltipX.toFixed(1)}, 0)`}>
              <rect
                x={0}
                y={0}
                width={tooltipW}
                height={15}
                rx={4}
                style={{ fill: "rgb(var(--oh-ink))" }}
              />
              <text
                x={tooltipW / 2}
                y={10.5}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={700}
                style={{ fill: "rgb(var(--oh-bg))" }}
              >
                {formatCurrency(hovered!.price, currency)}
              </text>
            </g>
          </>
        )}
      </svg>
      <div className="mt-1.5 flex items-center justify-between px-0.5 font-oh-mono text-[10px] tabular-nums text-oh-subtle">
        <span>{history[0].date}</span>
        <span>
          {t("cardPreview.chartMin")} {formatCurrency(min, currency)} ·{" "}
          {t("cardPreview.chartMax")} {formatCurrency(max, currency)}
        </span>
        <span>{history[history.length - 1].date}</span>
      </div>
    </div>
  );
};

export default CardPreviewDialog;
