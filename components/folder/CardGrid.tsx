import React, { useContext, useState } from "react";
import { SalePriceContext } from "./SalePriceContext";
import { Plus, Check, DollarSign, ExternalLink, Tag, X, MoreVertical, Trash2, UserMinus } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardWithCollectionData } from "@/types";
import { GridCard, FolderDimensions } from "./types";
import { convertForListDisplay } from "@/lib/lists/currency";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { CardStatusBadges } from "@/components/lists/folder-view/CardStatusBadges";
import { useI18n } from "@/components/i18n/I18nProvider";
import { getOptimizedImageUrl, type ImageSize } from "@/lib/imageOptimization";

/**
 * Imagen de la carta en la carpeta con el tamaño que de verdad se ve (dueño 2026-12-22: «que vaya super profesional»):
 * antes cada casilla bajaba la imagen completa (600–716 px, ~175 KB) para pintarla a 70–150 px; con la variante de R2
 * de su tamaño pesa ~12 veces menos y cambiar de página en el celular no se atora decodificando. Si la variante no
 * existe (carta nueva sin tamaños), cae a la original.
 */
function FolderCardImage({
  src,
  alt,
  cssWidth,
  className,
}: {
  src: string;
  alt: string;
  cssWidth: number;
  className?: string;
}) {
  const dpr = typeof window === "undefined" ? 2 : Math.min(window.devicePixelRatio || 1, 3);
  const need = cssWidth * dpr;
  const size: ImageSize = need <= 200 ? "thumb" : need <= 300 ? "small" : need <= 600 ? "medium" : "large";
  const optimized = getOptimizedImageUrl(src, size) || src;
  const [failed, setFailed] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      draggable={false}
      src={failed ? src : optimized}
      onError={() => {
        if (!failed && optimized !== src) setFailed(true);
      }}
    />
  );
}

interface CardGridProps {
  cards: GridCard[][];
  dimensions: FolderDimensions;
  currentPage: number;
  maxRows: number;
  maxColumns: number;
  isEditing?: boolean;
  /** Moneda de despliegue de la carpeta (ej. "MXN") y su tipo de cambio fijo. */
  displayCurrency?: string | null;
  exchangeRate?: number | string | null;
  /** `listCard` = la carta de la carpeta (posición, apartados…) cuando la hay. */
  onCardClick?: (card: CardWithCollectionData, listCard?: any) => void;
  onPositionClick?: (row: number, col: number, page?: number) => void;
  onDragHandlers?: {
    onDragOver: (e: React.DragEvent) => void;
    onDragEnter: (
      e: React.DragEvent,
      page: number,
      row: number,
      column: number
    ) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (
      e: React.DragEvent,
      page: number,
      row: number,
      column: number
    ) => void;
  };
  /** Arrastre de una carta YA colocada (para moverla a otra casilla). */
  onCardDragStart?: (
    e: React.DragEvent,
    card: CardWithCollectionData,
    position: { page: number; row: number; column: number }
  ) => void;
  dragOverPosition?: { page: number; row: number; column: number } | null;
  /** IDs de cartas actualmente "levantadas" para mover (selección múltiple). */
  movingCardIds?: Set<string>;
  /**
   * Qué hace un tap sobre una carta ahora mismo:
   * - "move-select" / "assign-select": construir la cola (tocar agrega/quita).
   * - "move-place": la cola ya está armada, este toque elige el destino.
   * - null/undefined: comportamiento normal (abrir el visor de imagen).
   */
  cardTapMode?: "move-select" | "move-place" | "assign-select" | null;
  canEditPrice?: boolean;
  onEditPrice?: (entry: { card: CardWithCollectionData; listCard: any }) => void;
  onToggleSold?: (entry: { card: CardWithCollectionData; listCard: any }) => void;
  onToggleMissing?: (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => void;
  /** Agrega/quita esta carta de la selección múltiple (mover o asignar). */
  onToggleMove?: (entry: { card: CardWithCollectionData; listCard: any }) => void;
  /** Quita el consignatario de ESTA carta puntual (queda como "Yo"). */
  onUnassignConsignor?: (entry: { card: CardWithCollectionData; listCard: any }) => void;
  /** Campo de precio a mostrar en la esquina (por defecto marketPrice). */
  priceField?: "marketPrice" | "midPrice";
  /** Quita el backcard (reverso genérico o sleeve) de una casilla, sin abrir el modal. */
  onRemoveBackcard?: (position: {
    page: number;
    row: number;
    column: number;
  }) => void;
}

export const CardGrid: React.FC<CardGridProps> = ({
  cards,
  dimensions,
  currentPage,
  maxRows,
  maxColumns,
  isEditing = false,
  onCardClick,
  onPositionClick,
  onDragHandlers,
  onCardDragStart,
  dragOverPosition,
  movingCardIds,
  cardTapMode,
  canEditPrice = false,
  onEditPrice,
  onToggleSold,
  onToggleMissing,
  onToggleMove,
  onUnassignConsignor,
  priceField = "marketPrice",
  displayCurrency,
  exchangeRate,
  onRemoveBackcard,
}) => {
  const { tx } = useI18n();
  // Qué celda tiene su popover de "Opciones" abierto (una a la vez).
  const [openOptionsId, setOpenOptionsId] = useState<string | null>(null);
  // Precio de venta de la carpeta (si la página lo da): lib/lists/pricing.ts.
  const salePriceOf = useContext(SalePriceContext);

  return (
    <div
      className="grid h-full"
      style={{
        gridTemplateColumns: `repeat(${maxColumns}, 1fr)`,
        gridTemplateRows: `repeat(${maxRows}, 1fr)`,
        gap: `${dimensions.gap}px`,
      }}
    >
      {cards.map((row, rowIndex) =>
        row.map((cell, colIndex) => {
          const actualRow = rowIndex + 1;
          const actualCol = colIndex + 1;
          // Identidad estable de la celda para controlar qué popover de
          // "Opciones" está abierto (una fila de UserListCard, o la posición
          // si aún no hay fila real — ej. mientras se está agregando).
          const rowKey = String(
            cell?.existing?.id ?? `${currentPage}-${actualRow}-${actualCol}`
          );

          const isDropTarget =
            dragOverPosition?.page === currentPage &&
            dragOverPosition?.row === actualRow &&
            dragOverPosition?.column === actualCol;

          const hasCardsToMove = (movingCardIds?.size ?? 0) > 0;
          // Solo mostramos el hint de "colocar aquí" cuando de verdad estamos
          // en el paso de elegir destino — mientras se arma la selección
          // (move-select / assign-select), tocar una casilla NO coloca nada.
          const isPlacingNow = cardTapMode === "move-place" && hasCardsToMove;
          const isAvailableForPlacement = isPlacingNow && !cell && isEditing;
          const canReplaceCard = isPlacingNow && cell && isEditing;
          const isSelectedForQueue = movingCardIds?.has(rowKey) ?? false;
          const queueOrder = isSelectedForQueue
            ? Array.from(movingCardIds ?? []).indexOf(rowKey) + 1
            : null;

          return (
            <div
              key={`${rowIndex}-${colIndex}`}
              className={cn(
                "relative rounded-md border-2 transition-all duration-200 border-transparent w-full h-full",
                isEditing && "cursor-pointer"
              )}
            >
              <div className="relative w-full h-full">
                {cell?.card ? (
                  <div
                    className="w-full h-full transition-all duration-200"
                    style={{ opacity: 1, zIndex: 1 }}
                  >
                    <div
                      className={cn(
                        "group relative overflow-hidden rounded-[8px] shadow-oh-card transition-all duration-200 md:rounded-[10px]",
                        isEditing
                          ? "cursor-pointer hover:scale-105 active:cursor-grabbing"
                          : "oh-sheen cursor-pointer"
                      )}
                      style={{
                        width: `${dimensions.cardWidth}px`,
                        height: `${dimensions.cardHeight}px`,
                        maxWidth: "100%",
                        maxHeight: "100%",
                        // Anillo de color del consignatario — para identificar
                        // de un vistazo (sin leer el badge) que esta carta no
                        // es tuya, y de quién es.
                        ...(cell.existing?.consignor
                          ? {
                              boxShadow: `0 0 0 3px ${
                                cell.existing.consignor.color || "#a78bfa"
                              }, 0 4px 6px -1px rgba(0,0,0,0.3)`,
                            }
                          : {}),
                      }}
                      draggable={isEditing && !!onCardDragStart}
                      onDragStart={(e) =>
                        onCardDragStart?.(e, cell.card!, {
                          page: currentPage,
                          row: actualRow,
                          column: actualCol,
                        })
                      }
                      {...(isEditing && onDragHandlers
                        ? {
                            onDragOver: onDragHandlers.onDragOver,
                            onDragEnter: (e) =>
                              onDragHandlers.onDragEnter(
                                e,
                                currentPage,
                                actualRow,
                                actualCol
                              ),
                            onDragLeave: onDragHandlers.onDragLeave,
                            onDrop: (e) =>
                              onDragHandlers.onDrop(
                                e,
                                currentPage,
                                actualRow,
                                actualCol
                              ),
                          }
                        : {})}
                    >
                      <div
                        className="relative w-full h-full cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation(); // 🛡️ Evitar propagación hacia BookFlipContainer
                          // Mientras se arma la cola (mover o asignar), tocar
                          // la carta la agrega/quita de la selección.
                          if (
                            isEditing &&
                            (cardTapMode === "move-select" || cardTapMode === "assign-select")
                          ) {
                            if (cell.existing && !cell.existing.isOptimistic) {
                              onToggleMove?.({ card: cell.card!, listCard: cell.existing });
                            }
                            return;
                          }
                          // Ya se armó la cola y se está eligiendo destino:
                          // este toque completa el movimiento (mueve/
                          // intercambia/acomoda) en vez de abrir el visor.
                          if (isEditing && cardTapMode === "move-place") {
                            onPositionClick?.(actualRow, actualCol, currentPage);
                            return;
                          }
                          if (onCardClick && cell.card) {
                            onCardClick(cell.card, cell.existing);
                          }
                        }}
                      >
                        <FolderCardImage
                          src={cell.card.src}
                          alt={cell.card.name}
                          cssWidth={dimensions.cardWidth}
                          className={cn(
                            "w-full h-full object-cover",
                            cell.existing?.isSold && "grayscale opacity-50"
                          )}
                        />
                      </div>

                      {/* Vendida y sin empacar (solo el dueño): marco «Por empacar» (warn) */}
                      {cell.existing?.isSold && cell.existing?.toPack && (
                        <div className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-[3px] ring-inset ring-oh-warn" />
                      )}

                      {/* Estado (Noir & Oro: insignias, no franjas): consignatario + Vendida / Por empacar /
                          Faltante / venta de la carpeta (carrito, reservada, pagada…). Apiladas arriba a la izquierda. */}
                      {(cell.existing?.consignor ||
                        cell.existing?.isSold ||
                        cell.existing?.isMissing ||
                        cell.existing?.claimBadge) && (
                        <div className="pointer-events-none absolute left-1 top-1 z-10 flex max-w-[calc(100%-0.5rem)] flex-col items-start gap-0.5">
                          {cell.existing?.consignor && (
                            <div
                              className="flex max-w-full items-center gap-1 truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-oh-xs"
                              title={cell.existing.consignor.name}
                            >
                              <span
                                className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
                                style={{ backgroundColor: cell.existing.consignor.color || "#a78bfa" }}
                              />
                              <span className="truncate">{cell.existing.consignor.name}</span>
                            </div>
                          )}
                          <CardStatusBadges state={cell.existing} className="max-w-full [&>*]:max-w-full [&>*]:shadow-oh-xs" />
                        </div>
                      )}

                      {/* Quantity Badge - Shows in both viewing and editing modes */}
                      {cell.quantity && cell.quantity > 1 && (
                        <div className="absolute right-1 top-1 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-oh-gold px-1.5 font-oh-mono text-xs font-semibold tabular-nums text-oh-on-gold shadow-oh-xs">
                          ×{cell.quantity}
                        </div>
                      )}

                      {/* Price Badge - Shows in both viewing and editing modes */}
                      {cell.card && (() => {
                        const getNumericPrice = (value: any) => {
                          if (value === null || value === undefined || value === "") return null;
                          const numberValue = typeof value === "number" ? value : Number(value);
                          return Number.isFinite(numberValue) ? numberValue : null;
                        };

                        const formatCurrency = (value: number, currency?: string | null) => {
                          const sourceCurrency = currency || "USD";
                          const { value: displayValue, currency: displayCurrencyCode } =
                            sourceCurrency === "USD"
                              ? convertForListDisplay(value, {
                                  displayCurrency,
                                  exchangeRate,
                                })
                              : { value, currency: sourceCurrency };

                          return new Intl.NumberFormat(undefined, {
                            style: "currency",
                            currency: displayCurrencyCode,
                            minimumFractionDigits: 2,
                          }).format(displayValue);
                        };

                        // La carpeta ya calculó el precio de venta (lib/lists/pricing.ts:
                        // precio propio, Median/Market/Blend y mínimo): ese manda.
                        const hasSalePrice = Boolean(
                          cell.existing && (salePriceOf || "salePrice" in cell.existing)
                        );
                        const customPriceValue = hasSalePrice
                          ? salePriceOf
                            ? salePriceOf(cell.existing)
                            : getNumericPrice(cell.existing.salePrice)
                          : getNumericPrice(cell.existing?.customPrice);
                        // Si la carta no tiene el precio preferido (ej. midPrice
                        // sin poblar aún), caemos al otro campo de precio en vez
                        // de dejar el badge en blanco.
                        const fallbackPriceField =
                          priceField === "midPrice" ? "marketPrice" : "midPrice";
                        const priceValue = hasSalePrice
                          ? customPriceValue
                          : customPriceValue ??
                            getNumericPrice((cell.card as any)[priceField]) ??
                            getNumericPrice((cell.card as any)[fallbackPriceField]);
                        const currencyValue =
                          cell.existing?.customCurrency ?? cell.card.priceCurrency;

                        if (priceValue !== null) {
                          return (
                            <div className="absolute inset-x-0.5 bottom-0.5 z-10 truncate rounded-full bg-oh-raised/95 px-1 py-0.5 text-center font-oh-mono text-[9.5px] font-semibold tabular-nums tracking-tight text-oh-gold-ink shadow-oh-xs backdrop-blur sm:text-[11px] md:inset-x-auto md:bottom-1 md:left-1 md:max-w-[calc(100%-0.5rem)] md:px-2 md:text-left md:text-xs md:tracking-normal">
                              {formatCurrency(priceValue, currencyValue)}
                            </div>
                          );
                        }
                        return null;
                      })()}

                      {/* Capa de selección: mientras se arma la cola (mover o
                          asignar), cada carta elegida se tiñe de color y
                          muestra su orden (mover) o un check (asignar) — así
                          se ve de un vistazo qué está seleccionado y en qué
                          orden se va a acomodar. */}
                      {isEditing && isSelectedForQueue && (
                        <div
                          className={cn(
                            "pointer-events-none absolute inset-0 z-[15] flex items-center justify-center rounded-[inherit]",
                            cardTapMode === "assign-select"
                              ? "bg-oh-gold/75 text-oh-on-gold"
                              : "bg-oh-primary/75 text-oh-on-primary"
                          )}
                        >
                          {cardTapMode === "assign-select" ? (
                            <Check className="h-10 w-10 drop-shadow-md" />
                          ) : (
                            <span className="font-oh-mono text-4xl font-semibold drop-shadow-md">
                              {queueOrder}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Acciones de edición: un solo botón "Opciones" (⋮) con
                          las acciones que se hacen una vez (editar precio,
                          marcar vendida, ver en TCGplayer, eliminar), y aparte
                          "Seleccionar" para la selección múltiple (mover /
                          asignar consignatario). Antes eran 4-5 botones sueltos
                          en las 4 esquinas, chocando con los badges — ahora
                          los dos únicos botones viven apilados en una sola
                          esquina, siempre visibles (no solo con hover, para
                          que funcionen igual en mobile). */}
                      {isEditing &&
                        canEditPrice &&
                        cell.existing &&
                        !cell.existing.isOptimistic && (
                        <div className="absolute bottom-2 right-2 z-20 flex flex-col items-center gap-1.5">
                          {(onEditPrice ||
                            onToggleSold ||
                            onToggleMissing ||
                            cell.card?.tcgUrl ||
                            onPositionClick) && (
                            <Popover
                              open={openOptionsId === rowKey}
                              onOpenChange={(open) => setOpenOptionsId(open ? rowKey : null)}
                            >
                              <PopoverTrigger asChild>
                                <button
                                  onClick={(e) => e.stopPropagation()}
                                  className="oh-press flex h-9 w-9 items-center justify-center rounded-full border border-oh-border bg-oh-raised/95 text-oh-ink shadow-oh-card backdrop-blur"
                                  title={tx("Opciones", "Options")}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                align="end"
                                side="top"
                                sideOffset={6}
                                className="w-56 rounded-oh-card border-oh-border bg-oh-raised p-1.5 font-oh-sans text-oh-ink shadow-oh-pop"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {onEditPrice && (
                                  <div
                                    onClick={() => {
                                      onEditPrice({ card: cell.card!, listCard: cell.existing });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-oh-muted"
                                  >
                                    <DollarSign className="h-4 w-4" />
                                    <span>{tx("Editar precio", "Edit price")}</span>
                                  </div>
                                )}
                                {onToggleSold && (
                                  <div
                                    onClick={() => {
                                      onToggleSold({ card: cell.card!, listCard: cell.existing });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-oh-muted"
                                  >
                                    <Tag className="h-4 w-4" />
                                    <span>
                                      {cell.existing?.isSold
                                        ? tx("Marcar como disponible", "Mark as available")
                                        : tx("Marcar como vendida", "Mark as sold")}
                                    </span>
                                  </div>
                                )}
                                {onToggleMissing && (
                                  <div
                                    onClick={() => {
                                      onToggleMissing({
                                        card: cell.card!,
                                        listCard: cell.existing,
                                      });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-oh-muted"
                                  >
                                    <Check className="h-4 w-4" />
                                    <span>
                                      {cell.existing?.isMissing
                                        ? tx("Marcar como conseguida", "Mark as obtained")
                                        : tx("Marcar como faltante", "Mark as missing")}
                                    </span>
                                  </div>
                                )}
                                {cell.card?.tcgUrl && (
                                  <a
                                    href={cell.card.tcgUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setOpenOptionsId(null)}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-oh-muted"
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                    <span>{tx("Ver en TCGplayer", "View on TCGplayer")}</span>
                                  </a>
                                )}
                                {cell.existing?.consignor && onUnassignConsignor && (
                                  <div
                                    onClick={() => {
                                      onUnassignConsignor({ card: cell.card!, listCard: cell.existing });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-oh-muted"
                                    title={tx(
                                      `Quitar a ${cell.existing.consignor.name} de esta carta`,
                                      `Remove ${cell.existing.consignor.name} from this card`
                                    )}
                                  >
                                    <UserMinus className="h-4 w-4" />
                                    <span>{tx("Quitar consignatario", "Remove consignor")}</span>
                                  </div>
                                )}
                                <div className="my-1 border-t border-oh-border" />
                                <div
                                  onClick={() => {
                                    // Si hay una cola de mover/asignar en curso,
                                    // este mismo onPositionClick se interpretaría
                                    // como "colocar aquí" en vez de "eliminar" —
                                    // hay que salir del modo primero.
                                    if (cardTapMode) {
                                      setOpenOptionsId(null);
                                      return;
                                    }
                                    onPositionClick?.(actualRow, actualCol, currentPage);
                                    setOpenOptionsId(null);
                                  }}
                                  className={cn(
                                    "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium",
                                    cardTapMode
                                      ? "cursor-not-allowed text-oh-faint"
                                      : "cursor-pointer text-oh-live hover:bg-oh-live-soft"
                                  )}
                                  title={
                                    cardTapMode
                                      ? tx("Sal del modo de selección para eliminar cartas", "Exit selection mode to delete cards")
                                      : undefined
                                  }
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span>{tx("Eliminar carta", "Delete card")}</span>
                                </div>
                              </PopoverContent>
                            </Popover>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : cell?.hasBackcard ? (
                  // 🎴 Backcard - Imagen de reverso de carta
                  <div
                    className="w-full h-full transition-all duration-200"
                    style={{ opacity: 1, zIndex: 1 }}
                  >
                    <div
                      className={cn(
                        "group relative overflow-hidden rounded-[8px] shadow-oh-card transition-all duration-200 md:rounded-[10px]",
                        isEditing && "cursor-pointer hover:scale-105"
                      )}
                      style={{
                        width: `${dimensions.cardWidth}px`,
                        height: `${dimensions.cardHeight}px`,
                        maxWidth: "100%",
                        maxHeight: "100%",
                      }}
                      onClick={() =>
                        isEditing &&
                        onPositionClick?.(actualRow, actualCol, currentPage)
                      }
                    >
                      <img
                        alt={tx("Reverso de carta", "Card back")}
                        className="w-full h-full object-cover transition-opacity duration-300 opacity-80 hover:opacity-100"
                        loading="lazy"
                        src={cell.backcardImageUrl || "/assets/images/backcard.webp"}
                      />

                      {isEditing && onRemoveBackcard && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveBackcard({
                              page: currentPage,
                              row: actualRow,
                              column: actualCol,
                            });
                          }}
                          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-oh-live text-oh-bg opacity-0 shadow-oh-card transition-opacity duration-200 group-hover:opacity-100"
                          title={
                            cell.backcardImageUrl
                              ? tx("Quitar sleeve", "Remove sleeve")
                              : tx("Quitar reverso de carta", "Remove card back")
                          }
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : isEditing ? (
                  <div
                    className={cn(
                      "flex h-full cursor-pointer items-center justify-center rounded-[8px] border-2 text-white/45 transition-all md:rounded-[10px]",
                      isDropTarget && "border-oh-gold bg-oh-gold/20 ring-2 ring-oh-gold/50",
                      isAvailableForPlacement &&
                        "border-oh-ok bg-oh-ok/15 ring-2 ring-oh-ok/40 hover:border-oh-ok",
                      canReplaceCard && "ring-2 ring-oh-warn/60 hover:ring-oh-warn",
                      !isDropTarget &&
                        !isAvailableForPlacement &&
                        !canReplaceCard &&
                        "border-dashed border-white/20 hover:border-white/40 hover:bg-white/5"
                    )}
                    style={{
                      width: `${dimensions.cardWidth}px`,
                      height: `${dimensions.cardHeight}px`,
                      maxWidth: "100%",
                      maxHeight: "100%",
                    }}
                    onClick={() => {
                      // Mientras se arma la cola (mover o asignar), las
                      // casillas vacías no son un destino válido todavía —
                      // no hay nada que "colocar" hasta elegir destino.
                      if (cardTapMode === "move-select" || cardTapMode === "assign-select") {
                        return;
                      }
                      onPositionClick?.(actualRow, actualCol, currentPage);
                    }}
                    {...(onDragHandlers
                      ? {
                          onDragOver: onDragHandlers.onDragOver,
                          onDragEnter: (e) =>
                            onDragHandlers.onDragEnter(
                              e,
                              currentPage,
                              actualRow,
                              actualCol
                            ),
                          onDragLeave: onDragHandlers.onDragLeave,
                          onDrop: (e) =>
                            onDragHandlers.onDrop(
                              e,
                              currentPage,
                              actualRow,
                              actualCol
                            ),
                        }
                      : {})}
                  >
                    <div className="text-center">
                      {isPlacingNow ? (
                        <>
                          <Plus className="mx-auto mb-1 h-8 w-8 text-oh-ok" />
                          <div className="text-xs font-medium text-oh-ok">
                            {tx("Colocar aquí", "Place here")}
                          </div>
                        </>
                      ) : (
                        <>
                          <Plus className="h-6 w-6 mx-auto mb-1" />
                          <div className="font-oh-mono text-xs">
                            {actualRow},{actualCol}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-[8px] border-2 border-dashed border-white/15 text-white/35 md:rounded-[10px]">
                    <div className="text-center">
                      <div className="font-oh-mono text-xs opacity-70">
                        {actualRow}-{actualCol}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
