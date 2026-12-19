import React, { useContext, useState } from "react";
import { SalePriceContext } from "./SalePriceContext";
import { Plus, Check, DollarSign, ExternalLink, Tag, X, MoreVertical, Trash2, UserMinus } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardWithCollectionData } from "@/types";
import { GridCard, FolderDimensions } from "./types";
import { convertForListDisplay } from "@/lib/lists/currency";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { ClaimRibbon } from "@/components/lists/claims/ClaimBadge";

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
                        "group relative rounded-[4%] shadow-md overflow-hidden transition-all duration-200 hover:shadow-lg",
                        isEditing
                          ? "cursor-pointer hover:scale-105 active:cursor-grabbing"
                          : "cursor-grab"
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
                        <img
                          alt={cell.card.name}
                          className={cn(
                            "w-full h-full object-cover transition-opacity duration-300 opacity-100",
                            cell.existing?.isSold && "grayscale opacity-50"
                          )}
                          loading="lazy"
                          src={cell.card.src}
                        />
                      </div>

                      {/* Faltante - prioridad visual sobre venta para carpetas objetivo */}
                      {cell.existing?.isMissing && (
                        <div className="pointer-events-none absolute left-1 top-1 z-10 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.14em] text-slate-950 shadow-md">
                          Faltante
                        </div>
                      )}

                      {/* Vendida - Cinta diagonal, visible en cualquier vista */}
                      {cell.existing?.isSold && (
                        <div className="pointer-events-none absolute inset-x-[-15%] top-[38%] z-10 -rotate-[18deg] bg-slate-900/85 py-1 text-center text-[10px] font-black uppercase tracking-widest text-white shadow-md">
                          Vendida
                        </div>
                      )}

                      {/* Vendida y sin empacar (solo el dueño): borde amarillo + «Por empacar» */}
                      {cell.existing?.isSold && cell.existing?.toPack && (
                        <>
                          <div className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-[3px] ring-inset ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.55)]" />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-amber-400 py-0.5 text-center text-[9px] font-black uppercase tracking-wider text-slate-950">
                            Por empacar
                          </div>
                        </>
                      )}

                      {/* Vendiéndose / reservada / en tu carrito (carpeta de venta compartida en el stream) */}
                      {cell.existing?.claimBadge && !cell.existing?.isSold && (
                        <ClaimRibbon badge={cell.existing.claimBadge} />
                      )}

                      {/* Consignatario - a quién le pertenece esta carta dentro de la carpeta */}
                      {cell.existing?.consignor && (
                        <div
                          className="pointer-events-none absolute top-1 left-1 z-10 flex max-w-[85%] items-center gap-1 truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-md"
                          title={cell.existing.consignor.name}
                        >
                          <span
                            className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
                            style={{ backgroundColor: cell.existing.consignor.color || "#a78bfa" }}
                          />
                          <span className="truncate">{cell.existing.consignor.name}</span>
                        </div>
                      )}

                      {/* Quantity Badge - Shows in both viewing and editing modes */}
                      {cell.quantity && cell.quantity > 1 && (
                        <div className="absolute -top-1 -right-1 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold border-2 border-white shadow-md z-10">
                          <span className="text-sm">{cell.quantity}</span>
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
                            <div className="absolute -bottom-1 -left-1 bg-emerald-600 text-white rounded-md px-2 py-1 text-xs font-bold border-2 border-white shadow-lg z-10">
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
                            "pointer-events-none absolute inset-0 z-[15] flex items-center justify-center rounded-[4%]",
                            cardTapMode === "assign-select"
                              ? "bg-purple-600/70"
                              : "bg-indigo-600/70"
                          )}
                        >
                          {cardTapMode === "assign-select" ? (
                            <Check className="h-10 w-10 text-white drop-shadow-md" />
                          ) : (
                            <span className="text-4xl font-black text-white drop-shadow-md">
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
                                  className="w-8 h-8 flex items-center justify-center bg-slate-700/90 hover:bg-slate-800 text-white rounded-full shadow-lg"
                                  title="Opciones"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                align="end"
                                side="top"
                                sideOffset={6}
                                className="w-52 p-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {onEditPrice && (
                                  <div
                                    onClick={() => {
                                      onEditPrice({ card: cell.card!, listCard: cell.existing });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-700 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                                  >
                                    <DollarSign className="h-4 w-4" />
                                    <span>Editar precio</span>
                                  </div>
                                )}
                                {onToggleSold && (
                                  <div
                                    onClick={() => {
                                      onToggleSold({ card: cell.card!, listCard: cell.existing });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                                  >
                                    <Tag className="h-4 w-4" />
                                    <span>
                                      {cell.existing?.isSold
                                        ? "Marcar como disponible"
                                        : "Marcar como vendida"}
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
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-700 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                                  >
                                    <Check className="h-4 w-4" />
                                    <span>
                                      {cell.existing?.isMissing
                                        ? "Marcar como conseguida"
                                        : "Marcar como faltante"}
                                    </span>
                                  </div>
                                )}
                                {cell.card?.tcgUrl && (
                                  <a
                                    href={cell.card.tcgUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setOpenOptionsId(null)}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                    <span>Ver en TCGplayer</span>
                                  </a>
                                )}
                                {cell.existing?.consignor && onUnassignConsignor && (
                                  <div
                                    onClick={() => {
                                      onUnassignConsignor({ card: cell.card!, listCard: cell.existing });
                                      setOpenOptionsId(null);
                                    }}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-700 hover:bg-purple-50 hover:text-purple-700 cursor-pointer"
                                    title={`Quitar a ${cell.existing.consignor.name} de esta carta`}
                                  >
                                    <UserMinus className="h-4 w-4" />
                                    <span>Quitar consignatario</span>
                                  </div>
                                )}
                                <div className="border-t border-slate-100 my-1" />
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
                                    "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm",
                                    cardTapMode
                                      ? "text-slate-300 cursor-not-allowed"
                                      : "text-red-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                  )}
                                  title={cardTapMode ? "Sal del modo de selección para eliminar cartas" : undefined}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span>Eliminar carta</span>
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
                        "group relative rounded-[4%] shadow-md overflow-hidden transition-all duration-200 hover:shadow-lg",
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
                        alt="Reverso de carta"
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
                          className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center text-white rounded-full shadow-lg bg-red-500 hover:bg-red-600 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                          title={
                            cell.backcardImageUrl
                              ? "Quitar sleeve"
                              : "Quitar reverso de carta"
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
                      "flex items-center justify-center h-full text-slate-400 border-2 rounded-md transition-all cursor-pointer",
                      isDropTarget &&
                        "border-blue-500 bg-blue-100 ring-2 ring-blue-300",
                      isAvailableForPlacement &&
                        "border-green-400 bg-green-50 ring-2 ring-green-300 hover:border-green-500",
                      canReplaceCard &&
                        "ring-2 ring-orange-300 hover:ring-orange-400",
                      !isDropTarget &&
                        !isAvailableForPlacement &&
                        !canReplaceCard &&
                        "border-dashed border-slate-300 hover:border-slate-400 hover:bg-slate-50"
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
                          <Plus className="h-8 w-8 mx-auto mb-1 text-green-500" />
                          <div className="text-xs text-green-600 font-medium">
                            Colocar aquí
                          </div>
                        </>
                      ) : (
                        <>
                          <Plus className="h-6 w-6 mx-auto mb-1" />
                          <div className="text-xs">
                            {actualRow},{actualCol}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full text-slate-500 border-2 border-dashed border-slate-600 rounded-md">
                    <div className="text-center">
                      <div className="text-xs opacity-50">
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
