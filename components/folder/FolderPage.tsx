"use client";

import React from "react";
import { CardWithCollectionData } from "@/types";
import { CardGrid } from "./CardGrid";
import { FolderTab } from "./FolderTab";
import { GridCard, FolderDimensions } from "./types";
import { QRCodeCanvas } from "qrcode.react";
import { useI18n } from "@/components/i18n/I18nProvider";

interface FolderPageProps {
  pageNumber: number;
  color: string;
  dimensions: FolderDimensions;
  maxRows: number;
  maxColumns: number;
  cards: GridCard[][];
  isInteriorCover?: boolean;
  tabLabel?: string;
  listName?: string;
  cardCount?: number;
  totalValueLabel?: string;
  shareUrl?: string;
  isEditing?: boolean;
  isMobile?: boolean;
  /** `listCard` = la carta de la carpeta (posición, apartados…) cuando la hay. */
  onCardClick?: (card: CardWithCollectionData, listCard?: any) => void;
  onPositionClick?: (row: number, col: number) => void;
  onDragHandlers?: {
    onDragOver: (e: React.DragEvent) => void;
    onDragEnter: (
      e: React.DragEvent,
      page: number,
      row: number,
      column: number,
    ) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (
      e: React.DragEvent,
      page: number,
      row: number,
      column: number,
    ) => void;
  };
  onCardDragStart?: (
    e: React.DragEvent,
    card: CardWithCollectionData,
    position: { page: number; row: number; column: number }
  ) => void;
  dragOverPosition?: { page: number; row: number; column: number } | null;
  /** IDs de cartas actualmente "levantadas" para mover (selección múltiple). */
  movingCardIds?: Set<string>;
  cardTapMode?: "move-select" | "move-place" | "assign-select" | null;
  canEditPrice?: boolean;
  onEditPrice?: (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => void;
  onToggleSold?: (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => void;
  onToggleMissing?: (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => void;
  onToggleMove?: (entry: { card: CardWithCollectionData; listCard: any }) => void;
  onUnassignConsignor?: (entry: { card: CardWithCollectionData; listCard: any }) => void;
  priceField?: "marketPrice" | "midPrice";
  displayCurrency?: string | null;
  exchangeRate?: number | string | null;
  onRemoveBackcard?: (position: {
    page: number;
    row: number;
    column: number;
  }) => void;
}

export const FolderPage: React.FC<FolderPageProps> = ({
  pageNumber,
  color,
  dimensions,
  maxRows,
  maxColumns,
  cards,
  isInteriorCover = false,
  tabLabel,
  listName,
  cardCount,
  totalValueLabel,
  shareUrl,
  isEditing = false,
  isMobile = false,
  onCardClick,
  onPositionClick,
  onDragHandlers,
  onCardDragStart,
  dragOverPosition,
  movingCardIds,
  cardTapMode,
  canEditPrice,
  onEditPrice,
  onToggleSold,
  onToggleMissing,
  onToggleMove,
  onUnassignConsignor,
  priceField,
  displayCurrency,
  exchangeRate,
  onRemoveBackcard,
}) => {
  const { tx } = useI18n();
  return (
    <div
      className="relative rounded-lg  h-full flex flex-col"
      style={{
        //backgroundColor: isInteriorCover ? color || "#1b2416" : "#141b12",
        backgroundColor: "black",
      }}
    >
      {/* Folder holes removed - now using center divider line */}

      {/* Content with uniform padding - no holes to avoid */}
      {/* Padding: el que calculó fitFolderToArea (`pagePadding`, una sola fuente con la fórmula); sin él (agregar
          cartas, useFolderDimensions) la clase de siempre. */}
      <div
        className={`flex-1 min-h-0 ${dimensions.pagePadding == null ? "p-2 md:p-6" : ""}`}
        style={dimensions.pagePadding == null ? undefined : { padding: dimensions.pagePadding }}
      >
        {isInteriorCover ? (
          // Inside folder cover design
          <div className="flex h-full items-center justify-center overflow-hidden">
            {/* Se achica con la página (celular con poca altura): nunca se corta. */}
            <div className="flex max-h-full flex-col items-center gap-3 text-center md:gap-6">
              {shareUrl && (
                <QRCodeCanvas
                  value={shareUrl}
                  size={120}
                  className="block qr-code-canvas !h-auto max-h-[22vh] !w-[clamp(72px,22vh,120px)]"
                />
              )}
              <img
                src="/assets/images/LOGO_OHARA.svg"
                alt="Ohara"
                className="mx-auto h-auto w-40 opacity-90 drop-shadow-[0_10px_24px_rgba(0,0,0,0.7)] sm:w-56 md:w-64 lg:w-72"
              />
              <div className="-mt-1 font-oh-display text-lg font-semibold tracking-tight text-white md:-mt-3 md:text-xl">
                {listName}
              </div>
              {typeof cardCount === "number" && (
                <div className="mt-1 font-oh-mono text-sm tabular-nums text-white/70">
                  {cardCount} {tx("cartas", "cards")}
                </div>
              )}
              {totalValueLabel && (
                <div className="mt-1 font-oh-mono text-sm font-semibold tabular-nums text-oh-gold">
                  {totalValueLabel}
                </div>
              )}
              {/* <div className="mt-1 text-sm text-gray-300">
                Cubierta interior
              </div> */}
            </div>
          </div>
        ) : (
          <CardGrid
            cards={cards}
            dimensions={dimensions}
            currentPage={pageNumber}
            maxRows={maxRows}
            maxColumns={maxColumns}
            isEditing={isEditing}
            onCardClick={onCardClick}
            onPositionClick={onPositionClick}
            onDragHandlers={onDragHandlers}
            onCardDragStart={onCardDragStart}
            dragOverPosition={dragOverPosition}
            movingCardIds={movingCardIds}
            cardTapMode={cardTapMode}
            canEditPrice={canEditPrice}
            onEditPrice={onEditPrice}
            onToggleSold={onToggleSold}
            onToggleMissing={onToggleMissing}
            onToggleMove={onToggleMove}
            onUnassignConsignor={onUnassignConsignor}
            priceField={priceField}
            displayCurrency={displayCurrency}
            exchangeRate={exchangeRate}
            onRemoveBackcard={onRemoveBackcard}
          />
        )}
      </div>

      {/* Folder Tab */}
      {/* {tabLabel && <FolderTab label={tabLabel} />} */}
    </div>
  );
};
