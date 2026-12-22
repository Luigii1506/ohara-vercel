"use client";

import React, { useState, useRef, useCallback } from "react";
import * as RD from "@radix-ui/react-dialog";
import { ZoomIn, Gavel, ChevronDown } from "lucide-react";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import CardDetails from "@/components/CardDetails";
import { DeckCard, CardWithCollectionData } from "@/types";
import { cn } from "@/lib/utils";
import { ResponsiveModal } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Vista de una carta de proxies (Noir & Oro, F4): hoja que sube en celular, diálogo centrado en escritorio
 * (ResponsiveModal). Arte con inclinación 3D, detalles y reglas oficiales. Tocar el arte = verla en grande.
 */

/** Carta en grande: capa propia de Radix encima de la hoja (así tocarla no cierra la hoja de abajo). */
function LargeCardViewer({
  open,
  onOpenChange,
  src,
  name,
  code,
  set,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  name: string;
  code: string;
  set?: string;
}) {
  const { tx } = useI18n();
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="oh-overlay fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm" />
        <RD.Content
          aria-describedby={undefined}
          onClick={() => onOpenChange(false)}
          className="oh-fade fixed inset-0 z-[60] flex cursor-zoom-out flex-col items-center justify-center gap-4 px-5 font-oh-sans outline-none"
        >
          <RD.Title className="sr-only">{name}</RD.Title>
          <span className="text-sm font-medium text-white/75">{tx("Toca para cerrar", "Tap to close")}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getOptimizedImageUrl(src, "large")}
            className="max-h-[calc(100dvh-160px)] max-w-full rounded-oh-card object-contain shadow-oh-pop animate-in zoom-in-95 fade-in duration-200 motion-reduce:animate-none"
            alt={name}
          />
          <div className="flex flex-col items-center gap-1 text-center text-white">
            <span className="font-oh-mono text-lg font-semibold tabular-nums">{code}</span>
            {set ? <span className="text-sm text-white/70">{set}</span> : null}
          </div>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

interface ProxyCardPreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  card: DeckCard | null;
  fullCard?: CardWithCollectionData | null;
  /** Base card for alternates - used for rulings, effects, and base info */
  baseCard?: CardWithCollectionData | null;
  onQuantityChange: (cardId: number, newQuantity: number) => void;
  onRemove: (cardId: number) => void;
}

const ProxyCardPreviewDrawer: React.FC<ProxyCardPreviewDrawerProps> = ({
  isOpen,
  onClose,
  card,
  fullCard,
  baseCard,
  onQuantityChange,
  onRemove,
}) => {
  const [showLargeImage, setShowLargeImage] = useState(false);
  const { tx } = useI18n();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [glarePosition, setGlarePosition] = useState({ x: 50, y: 50 });
  const [isHovering, setIsHovering] = useState(false);
  const [isRulingsExpanded, setIsRulingsExpanded] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);

  // For alternates: use baseCard for rulings, effects, and card info
  // For regular cards: baseCard and fullCard are the same (or baseCard is null)
  const infoCard = baseCard || fullCard;
  const rulings = infoCard?.rulings || [];
  const hasRulings = rulings.length > 0;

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

  if (!card) return null;

  const colors = card.colors || [];

  const handleDecrement = () => {
    if (card.quantity > 1) {
      onQuantityChange(card.cardId, card.quantity - 1);
    } else {
      onRemove(card.cardId);
      onClose();
    }
  };

  const handleIncrement = () => {
    onQuantityChange(card.cardId, card.quantity + 1);
  };

  const handleRemove = () => {
    onRemove(card.cardId);
    onClose();
  };

  const meta = [card.rarity, card.category, card.set].filter(Boolean);

  return (
    <>
      <ResponsiveModal
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        size="md"
        title={<span className="line-clamp-2">{card.name}</span>}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">{card.code}</span>
            {meta.map((item, index) => (
              <span key={`${item}-${index}`} className="flex items-center gap-2">
                <span aria-hidden className="text-oh-faint">·</span>
                {item}
              </span>
            ))}
          </span>
        }
      >
        <div className="flex flex-col gap-5">
          {/* Arte con inclinación 3D */}
          <div className="flex justify-center rounded-oh-card bg-oh-muted px-4 py-7">
            <div
              ref={cardRef}
              role="button"
              tabIndex={0}
              aria-label={tx(`Ver ${card.name} en grande`, `View ${card.name} larger`)}
              className="relative cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-oh-gold rounded-xl"
              style={{ perspective: "1000px", touchAction: "none" }}
              onMouseMove={handleMouseMove}
              onMouseEnter={handleEnter}
              onMouseLeave={handleLeave}
              onTouchMove={handleTouchMove}
              onTouchStart={handleEnter}
              onTouchEnd={handleLeave}
              onClick={() => setShowLargeImage(true)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setShowLargeImage(true);
                }
              }}
            >
              {/* Floating Animation Wrapper */}
              <div
                className={!isHovering ? "animate-card-float motion-reduce:animate-none" : ""}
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
                    className={cn(
                      "relative aspect-[2.5/3.5] w-52 overflow-hidden rounded-xl transition-shadow duration-300 sm:w-60",
                      isHovering ? "shadow-oh-pop" : "shadow-oh-card",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getOptimizedImageUrl(card.src, "medium")}
                      alt={card.name}
                      className="h-full w-full object-cover"
                      draggable={false}
                    />

                    {/* Glare/Shine Effect */}
                    <div
                      className="pointer-events-none absolute inset-0 transition-opacity duration-300"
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
                      className="pointer-events-none absolute inset-0 mix-blend-color-dodge transition-opacity duration-300"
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
                    className={cn(
                      "absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-oh-ink/75 px-2.5 py-1 text-xs font-medium text-oh-bg backdrop-blur-sm transition-opacity duration-200",
                      isHovering ? "opacity-100" : "opacity-0",
                    )}
                  >
                    <ZoomIn className="h-3 w-3" aria-hidden />
                    <span>{tx("Toca para ampliar", "Tap to enlarge")}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card Details - Use infoCard (baseCard for alternates) for effects/texts */}
          <div>
            {infoCard ? (
              <CardDetails card={infoCard} searchTerm="" isTextOnly={false} />
            ) : (
              <dl className="grid grid-cols-3 gap-2 text-center">
                {card.cost && (
                  <div className="flex flex-col gap-1 rounded-oh-card bg-oh-muted p-3">
                    <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">{tx("Costo", "Cost")}</dt>
                    <dd className="font-oh-mono text-xl font-semibold tabular-nums text-oh-ink">{card.cost}</dd>
                  </div>
                )}
                {card.power && (
                  <div className="flex flex-col gap-1 rounded-oh-card bg-oh-muted p-3">
                    <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">{tx("Poder", "Power")}</dt>
                    <dd className="font-oh-mono text-xl font-semibold tabular-nums text-oh-ink">{card.power}</dd>
                  </div>
                )}
                {card.counter && (
                  <div className="flex flex-col gap-1 rounded-oh-card bg-oh-muted p-3">
                    <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">Counter</dt>
                    <dd className="font-oh-mono text-xl font-semibold tabular-nums text-oh-ink">{card.counter}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>

          {/* Reglas oficiales (se pliegan) */}
          {hasRulings && (
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => setIsRulingsExpanded(!isRulingsExpanded)}
                aria-expanded={isRulingsExpanded}
                className="oh-press flex min-h-14 w-full items-center justify-between gap-3 rounded-oh-card border border-oh-border bg-oh-surface px-3 py-2.5 text-left outline-none transition-colors hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink">
                    <Gavel className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-[15px] font-semibold text-oh-ink">{tx("Reglas oficiales", "Official rulings")}</span>
                    <span className="text-xs text-oh-subtle">
                      <span className="font-oh-mono tabular-nums">{rulings.length}</span>{" "}
                      {rulings.length === 1
                        ? tx("pregunta con respuesta", "question answered")
                        : tx("preguntas con respuesta", "questions answered")}
                    </span>
                  </span>
                </span>
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full bg-oh-muted text-oh-ink transition-transform duration-300 ease-oh",
                    isRulingsExpanded && "rotate-180",
                  )}
                >
                  <ChevronDown className="h-5 w-5" aria-hidden />
                </span>
              </button>

              {/* Expandable Rulings Content */}
              <div
                className={cn(
                  "overflow-hidden transition-all duration-300 ease-oh",
                  isRulingsExpanded ? "mt-3 max-h-[2000px] opacity-100" : "max-h-0 opacity-0",
                )}
              >
                <div className="flex flex-col gap-2">
                  {rulings.map((ruling, index) => (
                    <div
                      key={ruling.id || index}
                      className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4"
                    >
                      <div className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oh-muted font-oh-mono text-xs font-semibold text-oh-ink">
                          {tx("P", "Q")}
                        </span>
                        <p className="text-sm font-medium leading-relaxed text-oh-ink">{ruling.question}</p>
                      </div>
                      <div className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oh-ok-soft font-oh-mono text-xs font-semibold text-oh-ok">
                          {tx("R", "A")}
                        </span>
                        <p className="text-sm leading-relaxed text-oh-subtle">{ruling.answer}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </ResponsiveModal>

      <LargeCardViewer
        open={showLargeImage}
        onOpenChange={setShowLargeImage}
        src={card.src}
        name={card.name}
        code={card.code}
        set={card.set}
      />
    </>
  );
};

export default ProxyCardPreviewDrawer;
