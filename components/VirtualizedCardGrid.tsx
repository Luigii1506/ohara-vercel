"use client";

import React, {
  useCallback,
  useMemo,
  useRef,
  useEffect,
  useState,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { CardWithCollectionData } from "@/types";
import { CardTile, versionTag } from "@/components/card-list/CardTile";
import { useI18n } from "@/components/i18n/I18nProvider";
import { standardStatus } from "@/lib/cards/legality";
import { smartPrefetch } from "@/lib/imageOptimization";

interface VirtualizedCardGridProps {
  cards: Array<{
    card: CardWithCollectionData;
    filteredAlts: CardWithCollectionData[];
    isBaseMatch: boolean;
    baseCardIndex: number;
    cardIndex: number;
  }>;
  onCardClick: (
    card: CardWithCollectionData,
    base: CardWithCollectionData
  ) => void;
  imageSize: "thumb" | "small";
  priorityLimit: number;
  formatCurrency: (value: number, currency?: string | null) => string;
  getCardPriceValue: (card: CardWithCollectionData) => number | null;
  scrollContainerRef: React.RefObject<HTMLDivElement>;
  /** Pixeles entre el principio del scroll y la cuadrícula (encabezado dentro del scroll). */
  scrollMargin?: number;
  touchedCardId: number | string | null;
  setTouchedCardId: (id: number | string | null) => void;
  isDesktop: boolean;
  // Infinite scroll props
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage?: () => void;
  // Collection props
  collectionCardIds?: Map<string, number>;
  addingToCollection?: Set<string>;
  onAddToCollection?: (cardId: string, e: React.MouseEvent) => void;
}

// Flatten cards data into individual card items for virtualization
interface FlatCardItem {
  card: CardWithCollectionData;
  baseCard: CardWithCollectionData;
  globalIndex: number;
  isAlternate: boolean;
}

const VirtualizedCardGrid: React.FC<VirtualizedCardGridProps> = ({
  cards,
  onCardClick,
  imageSize,
  priorityLimit,
  formatCurrency,
  getCardPriceValue,
  scrollContainerRef,
  scrollMargin = 0,
  touchedCardId,
  setTouchedCardId,
  isDesktop,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  collectionCardIds,
  addingToCollection,
  onAddToCollection,
}) => {
  const { lang } = useI18n();
  const [containerWidth, setContainerWidth] = useState(0);
  const measureRef = useRef<HTMLDivElement>(null);

  // Measure container width for column calculation
  useEffect(() => {
    const updateWidth = () => {
      if (measureRef.current) {
        setContainerWidth(measureRef.current.offsetWidth);
      }
    };

    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  // Calculate columns based on container width (mobile: 3 cols, sm: 4 cols)
  const columns = useMemo(() => {
    if (containerWidth === 0) return 3;
    // Approximate breakpoints: sm = 640px
    return containerWidth >= 640 ? 4 : 3;
  }, [containerWidth]);

  // Flatten all cards into a single array
  const flatCards = useMemo<FlatCardItem[]>(() => {
    const result: FlatCardItem[] = [];
    let globalIndex = 0;

    cards.forEach(({ card, filteredAlts, isBaseMatch }) => {
      if (isBaseMatch) {
        result.push({
          card,
          baseCard: card,
          globalIndex: globalIndex++,
          isAlternate: false,
        });
      }

      filteredAlts.forEach((alt) => {
        result.push({
          card: alt,
          baseCard: card,
          globalIndex: globalIndex++,
          isAlternate: true,
        });
      });
    });

    return result;
  }, [cards]);

  // Group flat cards into rows
  const rows = useMemo(() => {
    const result: FlatCardItem[][] = [];
    for (let i = 0; i < flatCards.length; i += columns) {
      result.push(flatCards.slice(i, i + columns));
    }
    return result;
  }, [flatCards, columns]);

  // Calculate row height based on card aspect ratio and gaps
  // Card aspect ratio is 2.5/3.5 = 0.714, so height = width * 1.4
  // Plus info section height (~44px for stacked code/price)
  const rowHeight = useMemo(() => {
    if (containerWidth === 0) return 200;
    const gapX = 10; // gap-x-2.5
    const rowGap = 16; // pb-4 entre filas
    const cardWidth = (containerWidth - gapX * (columns - 1)) / columns;
    // aspect-[2.5/3.5] means width/height = 2.5/3.5, so height = width * (3.5/2.5) = width * 1.4
    const imageHeight = cardWidth * 1.4;
    const infoSectionHeight = 62; // CardTile: nombre (+ rareza y bloque) + precio + código apilados
    const cardHeight = imageHeight + infoSectionHeight;
    return Math.ceil(cardHeight + rowGap);
  }, [containerWidth, columns]);

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollContainerRef.current,
    // Lo que hay arriba de la cuadrícula dentro del scroll (en /card-list, el encabezado que se va al bajar).
    scrollMargin,
    estimateSize: () => rowHeight,
    overscan: 5, // Render 5 extra rows above/below for smooth scrolling
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const lastFetchTriggerRef = useRef<number | null>(null);

  // Infinite scroll: fetch more when approaching the end
  useEffect(() => {
    if (!fetchNextPage || !hasNextPage || isFetchingNextPage) return;

    const lastVirtualRow = virtualRows[virtualRows.length - 1];
    if (!lastVirtualRow) return;

    // If the last visible row is within 5 rows of the end, fetch more
    const isNearEnd = lastVirtualRow.index >= rows.length - 5;
    if (!isNearEnd) return;

    if (lastFetchTriggerRef.current === lastVirtualRow.index) return;
    lastFetchTriggerRef.current = lastVirtualRow.index;
    fetchNextPage();
  }, [
    virtualRows,
    rows.length,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  ]);

  // Render individual card
  const renderCard = useCallback(
    (item: FlatCardItem) => {
      const { card, baseCard, globalIndex } = item;
      const priceValue = getCardPriceValue(card);
      const priceText =
        priceValue !== null
          ? formatCurrency(priceValue, card.priceCurrency)
          : "0";

      const cardKey = String(card.id);
      const isInCollection = collectionCardIds?.has(cardKey);

      return (
        <CardTile
          key={card._id || card.id}
          src={card.src}
          name={baseCard.name ?? card.name}
          code={baseCard.code}
          price={priceValue !== null ? priceText : null}
          tag={card.id !== baseCard.id ? versionTag(card.alternateArt, lang) : null}
          rarity={card.rarity || baseCard.rarity}
          block={baseCard.regulationMark}
          status={standardStatus(baseCard.code, baseCard.regulationMark)}
          priority={globalIndex < priorityLimit}
          imageSize={imageSize}
          index={globalIndex}
          inCollection={Boolean(isInCollection)}
          onToggleCollection={
            onAddToCollection ? (event) => onAddToCollection(String(card.id), event) : undefined
          }
          onClick={() => onCardClick(card, baseCard)}
          onMouseEnter={() => card.src && smartPrefetch(card.src, "large", true)}
          onTouchStart={() => {
            card.src && smartPrefetch(card.src, "large", true);
            setTouchedCardId(card.id);
          }}
          onTouchEnd={() => setTouchedCardId(null)}
        />
      );
    },
    [
      onCardClick,
      imageSize,
      priorityLimit,
      formatCurrency,
      getCardPriceValue,
      setTouchedCardId,
      collectionCardIds,
      addingToCollection,
      onAddToCollection,
      lang,
    ]
  );

  return (
    <div ref={measureRef} className="w-full">
      <div
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {virtualRows.map((virtualRow) => {
          const rowCards = rows[virtualRow.index];
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={rowVirtualizer.measureElement}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualRow.start - scrollMargin}px)`,
              }}
            >
              <div
                className="grid gap-x-2.5 pb-4"
                style={{
                  gridTemplateColumns: `repeat(${columns}, 1fr)`,
                }}
              >
                {rowCards.map((item) => renderCard(item))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default VirtualizedCardGrid;
