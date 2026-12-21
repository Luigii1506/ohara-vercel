import { rarityFormatter } from "@/helpers/formatters";
import { Maximize2, Printer, X } from "lucide-react";
import React, { useEffect, useRef } from "react";
import { toast } from "react-toastify";
import { CardWithCollectionData } from "@/types";
import { isOfficialVariantToken } from "@/lib/cards/officialVariant";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import CardRulings from "./CardRulings";
import {
  CardEffectText,
  CardFamilyLine,
  CardStatChips,
  DetailEyebrow,
} from "@/components/card-detail/CardDetailBlocks";
import { Skeleton } from "@/components/oh/primitives";
import { useI18n } from "@/components/i18n/I18nProvider";
import { cn } from "@/lib/utils";

import { useCartStore, CartItem } from "@/store/cartStore";
import { usePrintQueueStore } from "@/store/printQueueStore";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import type { PriceField } from "@/components/PriceFieldToggle";

/**
 * Abre TCGplayer usando Universal Links (iOS) / App Links (Android)
 * Si la app está instalada, se abre automáticamente. Si no, abre en navegador.
 * @param webUrl - URL web de TCGplayer
 */
const openTcgplayer = (webUrl: string) => {
  // TCGplayer usa Universal Links y App Links, así que simplemente
  // abrimos la URL web normal y el OS decide si abrir la app o el navegador
  window.open(webUrl, "_blank", "noopener,noreferrer");
};

const toNumericValue = (value?: number | string | null) => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const formatPriceValue = (
  value?: number | string | null,
  currency?: string | null
) => {
  const numericValue = toNumericValue(value);
  if (numericValue === null) {
    return null;
  }
  const safeCurrency = currency || "USD";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numericValue);
  } catch {
    return `${safeCurrency} ${numericValue.toFixed(2)}`;
  }
};

const formatUpdatedTimestamp = (value?: string | Date | null) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

interface CardModalProps {
  selectedCard: CardWithCollectionData | undefined;
  setIsOpen: (isOpen: boolean) => void;
  alternatesCards?: CardWithCollectionData[];
  setSelectedCard: (card: CardWithCollectionData) => void;
  baseCard: CardWithCollectionData;
  isCardFetching?: boolean;
  setShowLargeImage?: (value: boolean) => void;
  showLargeImage?: boolean;
  onNavigatePrevious?: () => void;
  onNavigateNext?: () => void;
  priceField?: PriceField;
}

const CardModal: React.FC<CardModalProps> = ({
  selectedCard,
  setIsOpen,
  alternatesCards,
  setSelectedCard,
  baseCard,
  isCardFetching = false,
  setShowLargeImage,
  showLargeImage,
  onNavigatePrevious,
  onNavigateNext,
  priceField = "marketPrice",
}) => {
  const [baseSelected, setBaseSelected] = React.useState<boolean | undefined>(
    false
  );
  const isUsCard = (selectedCard?.region ?? baseCard?.region) === "US";

  const addItem = useCartStore((state) => state.addItem);

  // Función de ejemplo para agregar un item
  const handleAddItem = () => {
    const newItem: CartItem = {
      id: selectedCard?.id ?? "",
      name: selectedCard?.name ?? "Card name",
      price: 250,
      quantity: 1,
      src: selectedCard?.src,
      rarity: baseCard?.rarity,
    };

    console.log("Agregando item al carrito:", selectedCard);
    addItem(newItem);
  };

  const addToPrintQueue = usePrintQueueStore((state) => state.addCard);

  const handleAddToPrintQueue = () => {
    const cardToPrint = selectedCard ?? baseCard;
    if (!cardToPrint) return;
    addToPrintQueue(cardToPrint);
    toast.success("Carta añadida a la cola de impresión");
  };

  const [indexSelected, setIndexSelected] = React.useState(0);
  const [isTouchable, setIsTouchable] = React.useState(false);

  const activeCardForPricing = selectedCard ?? baseCard;
  const resolveSetTitle = (card?: CardWithCollectionData) => {
    const sets = card?.sets ?? [];
    if (!sets.length) return null;
    const region = card?.region ?? baseCard?.region ?? null;
    if (region) {
      const match = sets.find((entry) => entry.set?.region === region);
      if (match?.set?.title) return match.set.title;
    }
    return sets[0]?.set?.title ?? null;
  };
  const selectedSetTitle = resolveSetTitle(selectedCard ?? baseCard);

  console.log("selectedSetTitle", selectedSetTitle);
  const { t } = useI18n();
  const priceCurrency = activeCardForPricing?.priceCurrency ?? "USD";
  const formattedMarket = formatPriceValue(
    activeCardForPricing?.marketPrice ?? null,
    priceCurrency
  );
  const formattedMedian = formatPriceValue(
    activeCardForPricing?.midPrice ?? null,
    priceCurrency
  );
  const formattedPriceUpdatedAt = formatUpdatedTimestamp(
    activeCardForPricing?.priceUpdatedAt ?? null
  );
  // Market y Median NUNCA se mezclan: cada uno con su etiqueta; el elegido (priceField) va primero y grande.
  const priceRows = [
    {
      key: "marketPrice" as PriceField,
      label: t("cardPreview.priceMarket"),
      value: formattedMarket,
    },
    {
      key: "midPrice" as PriceField,
      label: t("cardPreview.priceMid"),
      value: formattedMedian,
    },
  ].sort((a, b) =>
    a.key === priceField ? -1 : b.key === priceField ? 1 : 0
  );
  const hasPriceData = Boolean(formattedMarket || formattedMedian);

  const renderPriceSummary = (className = "") => (
    <div
      className={cn(
        "rounded-oh-card border border-oh-border bg-oh-bg/60 px-4 py-3.5",
        className
      )}
    >
      {hasPriceData ? (
        <>
          <div className="flex flex-wrap items-end gap-x-7 gap-y-3">
            {priceRows.map((row, index) => (
              <div key={row.key} className="flex flex-col gap-1">
                <DetailEyebrow>{row.label}</DetailEyebrow>
                <span
                  className={cn(
                    "font-oh-mono font-semibold tabular-nums leading-none",
                    index === 0
                      ? "text-[28px] text-oh-gold-ink"
                      : "text-lg text-oh-gold-ink/80"
                  )}
                >
                  {row.value ?? "—"}
                </span>
              </div>
            ))}
          </div>
          {formattedPriceUpdatedAt ? (
            <p className="mt-3 text-xs text-oh-subtle">
              {t("cardPreview.priceLastUpdated", {
                date: formattedPriceUpdatedAt,
              })}
            </p>
          ) : null}
        </>
      ) : (
        <div className="flex flex-col gap-1">
          <DetailEyebrow>
            {priceField === "midPrice"
              ? t("cardPreview.priceMid")
              : t("cardPreview.priceMarket")}
          </DetailEyebrow>
          <p className="text-sm text-oh-subtle">{t("cardPreview.noPriceData")}</p>
        </div>
      )}
    </div>
  );

  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    const deltaX = touchStartX.current - touchEndX.current;
    const threshold = 80; // Puedes ajustar este umbral según necesites

    if (deltaX > threshold) {
      // Swipe hacia la izquierda: pasa a la siguiente imagen
      handleRightArrow();
    } else if (deltaX < -threshold) {
      // Swipe hacia la derecha: vuelve a la imagen anterior
      handleLeftArrow();
    }
  };

  useEffect(() => {
    if (selectedCard) {
      if (selectedCard.isFirstEdition) {
        setBaseSelected(true);
      } else {
        const index = alternatesCards?.findIndex(
          (item) => item.id === selectedCard.id
        );
        setIndexSelected(index ?? 0);
        setBaseSelected(false);
      }
    }
  }, [selectedCard, alternatesCards]);

  const handleLeftArrow = () => {
    if (indexSelected === 0) {
      setBaseSelected(true);
      setSelectedCard(baseCard);
    } else {
      setIndexSelected(indexSelected - 1);
      if (alternatesCards) {
        setSelectedCard(alternatesCards[indexSelected - 1]);
      }
    }
  };

  const handleRightArrow = () => {
    if (
      alternatesCards &&
      indexSelected === alternatesCards.length - 1 &&
      !baseSelected
    ) {
    } else {
      if (baseSelected) {
        if (alternatesCards && alternatesCards?.length > 0) {
          setBaseSelected(false);
          setIndexSelected(0);
          if (alternatesCards) {
            setSelectedCard(alternatesCards[0]);
          }
        }
      } else {
        setBaseSelected(false);
        setIndexSelected(indexSelected + 1);
        if (alternatesCards) {
          setSelectedCard(alternatesCards[indexSelected + 1]);
        }
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Escape: Cerrar modal
      if (event.key === "Escape") {
        setIsOpen(false);
        return;
      }

      // Flechas Arriba/Abajo: Navegar entre alternates de la misma carta
      if (event.key === "ArrowUp") {
        handleLeftArrow();
      } else if (event.key === "ArrowDown") {
        handleRightArrow();
      }
      // Flechas Izquierda/Derecha: Navegar entre cartas principales
      else if (event.key === "ArrowLeft") {
        onNavigatePrevious?.();
      } else if (event.key === "ArrowRight") {
        onNavigateNext?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    indexSelected,
    baseCard,
    alternatesCards,
    baseSelected,
    onNavigatePrevious,
    onNavigateNext,
    setIsOpen,
  ]);

  useEffect(() => {
    if (!showLargeImage) {
      setTimeout(() => {
        setIsTouchable(true);
      }, 300);
    } else {
      setIsTouchable(false);
    }
  }, [showLargeImage]);

  const infoCard = selectedCard ?? baseCard;
  const variantCount = (alternatesCards?.length ?? 0) + 1;
  const rulingsCount = baseCard?.rulings?.length ?? 0;
  const versionLabel =
    selectedCard?.alias && !isOfficialVariantToken(selectedCard.alias)
      ? selectedCard.alias.replace(/^\d+\s*/, "")
      : null;
  const eyebrowParts = [
    selectedSetTitle,
    baseCard?.rarity ? rarityFormatter(baseCard.rarity) : null,
    baseCard?.category,
  ].filter(Boolean);

  const handleOpenTcgplayer = (e: React.MouseEvent) => {
    e.stopPropagation();
    const tcgUrl =
      selectedCard?.tcgUrl && selectedCard.tcgUrl !== ""
        ? selectedCard.tcgUrl
        : `https://www.tcgplayer.com/search/one-piece-card-game/product?productLineName=one-piece-card-game&page=1&view=grid&q=${encodeURIComponent(
            baseCard.name
          )}&Rarity=${encodeURIComponent(
            baseCard.rarity ?? ""
          )}&Color=${encodeURIComponent(
            baseCard.colors?.[0].color ?? ""
          )}&CardType=${encodeURIComponent(baseCard.category ?? "")}`;
    openTcgplayer(tcgUrl);
  };

  const versions: {
    card: CardWithCollectionData;
    label: string;
    isSelected: boolean;
    onSelect: () => void;
  }[] = baseCard
    ? [
        {
          card: baseCard,
          label: t("cardPreview.variantsBase"),
          isSelected: Boolean(baseSelected),
          onSelect: () => {
            setBaseSelected(true);
            setSelectedCard(baseCard);
          },
        },
        ...(alternatesCards ?? []).map((alt, index) => ({
          card: alt,
          label: alt?.alternateArt || `Versión ${index + 1}`,
          isSelected: !baseSelected && indexSelected === index,
          onSelect: () => {
            setBaseSelected(false);
            setIndexSelected(index);
            setSelectedCard(alt);
          },
        })),
      ]
    : [];

  return (
    <div className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-oh-surface font-oh-sans text-oh-ink">
      {!isCardFetching && (
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label="Cerrar"
          className="oh-press absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-oh-muted text-oh-ink outline-none hover:bg-oh-border focus-visible:ring-2 focus-visible:ring-oh-gold"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        {!isCardFetching ? (
          <div className="flex flex-col gap-6 p-5 md:grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-8 md:p-7">
            {/* Arte (se queda fijo mientras baja la información) */}
            <div className="oh-rise flex flex-col items-center gap-3 md:sticky md:top-7 md:self-start">
              <button
                type="button"
                aria-label="Ver la carta en grande"
                className="oh-sheen group relative w-full max-w-[260px] cursor-zoom-in rounded-[14px] shadow-oh-card outline-none ring-1 ring-oh-border focus-visible:ring-2 focus-visible:ring-oh-gold md:max-w-none"
                onClick={() => {
                  if (isTouchable) {
                    setShowLargeImage && setShowLargeImage(true);
                  }
                }}
              >
                <img
                  key={selectedCard?.id}
                  src={selectedCard?.src ?? ""}
                  alt={baseCard?.name}
                  className="oh-fade block h-auto max-h-[56vh] w-full rounded-[14px] object-contain"
                />
                <span className="pointer-events-none absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Maximize2 className="h-4 w-4" aria-hidden />
                </span>
              </button>
              {versionLabel ? (
                <p className="text-center text-[13px] font-medium text-oh-subtle">
                  {versionLabel}
                </p>
              ) : null}
            </div>

            {/* Información */}
            <div className="flex min-w-0 flex-col gap-5">
              <header
                className="oh-rise flex flex-col gap-2 pr-12"
                style={{ "--i": 1 } as React.CSSProperties}
              >
                {eyebrowParts.length > 0 ? (
                  <DetailEyebrow className="line-clamp-2">
                    {eyebrowParts.join(" · ")}
                  </DetailEyebrow>
                ) : null}
                <h1 className="font-oh-display text-[32px] font-normal leading-[1.05] tracking-[-0.015em] text-oh-ink">
                  {baseCard?.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-oh-mono text-sm font-semibold tabular-nums tracking-wide text-oh-ink">
                    {baseCard?.code}
                  </span>
                  <CardFamilyLine card={infoCard} />
                </div>
              </header>

              <div
                className="oh-rise flex flex-col gap-5"
                style={{ "--i": 2 } as React.CSSProperties}
              >
                <CardStatChips card={infoCard} />

                {renderPriceSummary()}

                {/* Versiones: la elegida con anillo dorado */}
                {versions.length > 0 ? (
                  <section className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <DetailEyebrow>{t("cardPreview.tabVariants")}</DetailEyebrow>
                      <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                        {variantCount}
                      </span>
                    </div>
                    <div className="oh-scroll-x -mx-1.5 flex gap-2.5 px-1.5 pb-1 pt-1.5">
                      {versions.map((version) => (
                        <button
                          key={version.card.id}
                          type="button"
                          title={`${version.label}${
                            version.card?.sets?.[0]?.set?.title
                              ? ` · ${version.card.sets[0].set.title}`
                              : ""
                          }`}
                          aria-pressed={version.isSelected}
                          onClick={version.onSelect}
                          className="oh-press group flex w-[68px] shrink-0 flex-col items-center gap-1.5 outline-none"
                        >
                          <span
                            className={cn(
                              "block w-full overflow-hidden rounded-[8px] transition-shadow duration-200 group-focus-visible:ring-2 group-focus-visible:ring-oh-gold",
                              version.isSelected
                                ? "ring-2 ring-oh-gold ring-offset-2 ring-offset-oh-surface"
                                : "ring-1 ring-oh-border group-hover:ring-oh-ink/30"
                            )}
                          >
                            <img
                              src={getOptimizedImageUrl(version.card.src, "small")}
                              alt={version.card.name}
                              loading="lazy"
                              className="block aspect-[2.5/3.5] w-full object-cover"
                            />
                          </span>
                          <span
                            className={cn(
                              "w-full truncate text-center text-[11px] leading-tight",
                              version.isSelected
                                ? "font-semibold text-oh-ink"
                                : "text-oh-subtle"
                            )}
                          >
                            {version.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  {isUsCard && (
                    <button
                      type="button"
                      onClick={handleOpenTcgplayer}
                      className="oh-press inline-flex h-11 items-center gap-2 rounded-oh-control bg-oh-primary px-5 text-sm font-semibold text-oh-on-primary outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-surface"
                    >
                      <TcgplayerLogo className="h-5 w-12" />
                      <span>{t("cardPreview.viewOnTcg")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddToPrintQueue();
                    }}
                    className="oh-press inline-flex h-11 items-center gap-2 rounded-oh-control border border-oh-border bg-oh-surface px-5 text-sm font-semibold text-oh-ink outline-none hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold"
                  >
                    <Printer className="h-4 w-4" aria-hidden />
                    <span>Imprimir</span>
                  </button>
                </div>

                <div className="h-px bg-oh-border" />

                <CardEffectText card={infoCard} />

                {rulingsCount > 0 ? (
                  <section className="flex flex-col gap-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <DetailEyebrow>{t("cardPreview.rulingsTitle")}</DetailEyebrow>
                      <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                        {rulingsCount}
                      </span>
                    </div>
                    <CardRulings
                      card={baseCard}
                      searchTerm=""
                      isModal={true}
                      isTextOnly={false}
                    />
                  </section>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6 p-5 md:grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-8 md:p-7">
            <Skeleton className="mx-auto aspect-[2.5/3.5] w-full max-w-[260px] rounded-[14px] md:max-w-none" />
            <div className="flex flex-col gap-4">
              <Skeleton className="h-3 w-40 rounded-full" />
              <Skeleton className="h-9 w-3/4" />
              <Skeleton className="h-4 w-24 rounded-full" />
              <div className="flex gap-1.5">
                <Skeleton className="h-8 w-20 rounded-full" />
                <Skeleton className="h-8 w-20 rounded-full" />
                <Skeleton className="h-8 w-16 rounded-full" />
              </div>
              <Skeleton className="h-24 w-full rounded-oh-card" />
              <Skeleton className="h-28 w-full rounded-oh-card" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CardModal;
