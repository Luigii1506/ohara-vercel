"use client";

import React from "react";
import { CardWithCollectionData } from "@/types";
import { X } from "lucide-react";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { DetailEyebrow } from "@/components/card-detail/CardDetailBlocks";
import { cn } from "@/lib/utils";

interface DonModalProps {
  selectedCard: CardWithCollectionData | undefined;
  baseCard: CardWithCollectionData;
  alternatesCards?: CardWithCollectionData[];
  setSelectedCard: (card: CardWithCollectionData) => void;
  setIsOpen: (isOpen: boolean) => void;
  onNavigatePrevious?: () => void;
  onNavigateNext?: () => void;
}

const DonModal: React.FC<DonModalProps> = ({
  selectedCard,
  baseCard,
  alternatesCards = [],
  setSelectedCard,
  setIsOpen,
  onNavigatePrevious,
  onNavigateNext,
}) => {
  const activeCard = selectedCard ?? baseCard;
  const variants = React.useMemo(() => {
    const list: CardWithCollectionData[] = [baseCard];
    if (alternatesCards.length) {
      alternatesCards.forEach((card) => {
        if (!list.find((entry) => entry.id === card.id)) {
          list.push(card);
        }
      });
    }
    return list;
  }, [baseCard, alternatesCards]);

  const handleVariantClick = (card: CardWithCollectionData) => {
    setSelectedCard(card);
  };

  if (!activeCard) return null;

  const variantCount = variants.length;
  const primarySet = activeCard.sets?.[0]?.set;
  const setLabel = primarySet
    ? primarySet.code
      ? `${primarySet.code} · ${primarySet.title}`
      : primarySet.title
    : "Sin set";
  // El encabezado (nombre/set) es de identidad — debe ser SIEMPRE la variante
  // realmente abierta (activeCard), no la "representativa de la familia"
  // (baseCard). Para DON!! esto importaba especialmente: muchas cartas DON
  // distintas comparten el mismo código genérico "DON-001", así que baseCard
  // terminaba siendo siempre la misma fila sin importar cuál se abrió.
  const headerCard = activeCard;

  return (
    <div className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-oh-surface font-oh-sans text-oh-ink">
      <button
        type="button"
        onClick={() => setIsOpen(false)}
        aria-label="Cerrar"
        className="oh-press absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-oh-muted text-oh-ink outline-none hover:bg-oh-border focus-visible:ring-2 focus-visible:ring-oh-gold"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="flex flex-col gap-6 p-5 md:grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-8 md:p-7">
          {/* Arte */}
          <div className="oh-rise flex flex-col items-center gap-3 md:sticky md:top-7 md:self-start">
            <div className="oh-sheen w-full max-w-[260px] rounded-[14px] shadow-oh-card ring-1 ring-oh-border md:max-w-none">
              <img
                key={activeCard.id}
                src={activeCard.src}
                alt={activeCard.name}
                className="oh-fade block h-auto max-h-[60vh] w-full rounded-[14px] object-contain"
              />
            </div>
          </div>

          {/* Información */}
          <div className="flex min-w-0 flex-col gap-5">
            <header
              className="oh-rise flex flex-col gap-2 pr-12"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              <DetailEyebrow className="line-clamp-2">
                {[headerCard.category, setLabel].filter(Boolean).join(" · ")}
              </DetailEyebrow>
              <h1 className="font-oh-display text-[32px] font-normal leading-[1.05] tracking-[-0.015em] text-oh-ink">
                {headerCard.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-oh-mono text-sm font-semibold tabular-nums tracking-wide text-oh-ink">
                  {headerCard.setCode || "DON"}
                </span>
                {activeCard.alias ? (
                  <span className="text-sm text-oh-subtle">{activeCard.alias}</span>
                ) : null}
              </div>
            </header>

            <div
              className="oh-rise flex flex-col gap-5"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              <dl className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 rounded-oh-card bg-oh-muted px-4 py-3">
                  <dt>
                    <DetailEyebrow>Set</DetailEyebrow>
                  </dt>
                  <dd className="text-[15px] font-medium leading-snug text-oh-ink">
                    {setLabel}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 rounded-oh-card bg-oh-muted px-4 py-3">
                  <dt>
                    <DetailEyebrow>
                      {variantCount === 1 ? "Variante" : "Variantes"}
                    </DetailEyebrow>
                  </dt>
                  <dd className="font-oh-mono text-[22px] font-semibold leading-none tabular-nums text-oh-ink">
                    {variantCount}
                  </dd>
                </div>
              </dl>

              {variants.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <DetailEyebrow>Variantes</DetailEyebrow>
                  <div className="flex flex-wrap gap-2.5 p-0.5">
                    {variants.map((variant) => {
                      const isBase = variant.id === baseCard.id;
                      const displayName = isBase
                        ? `${variant.name} (Base)`
                        : variant.alias || variant.name;
                      const displaySet =
                        variant.sets?.[0]?.set?.title || variant.setCode || "Sin set";
                      const isSelected = variant.id === activeCard.id;

                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => handleVariantClick(variant)}
                          title={[displayName, displaySet].filter(Boolean).join(" · ")}
                          aria-pressed={isSelected}
                          className="oh-press group flex w-[76px] flex-col items-center gap-1.5 outline-none"
                        >
                          <span
                            className={cn(
                              "block w-full overflow-hidden rounded-[8px] transition-shadow duration-200 group-focus-visible:ring-2 group-focus-visible:ring-oh-gold",
                              isSelected
                                ? "ring-2 ring-oh-gold ring-offset-2 ring-offset-oh-surface"
                                : "ring-1 ring-oh-border group-hover:ring-oh-ink/30"
                            )}
                          >
                            <img
                              src={getOptimizedImageUrl(variant.src, "small")}
                              alt={variant.name}
                              loading="lazy"
                              className="block aspect-[2.5/3.5] w-full object-cover"
                            />
                          </span>
                          <span
                            className={cn(
                              "w-full truncate text-center text-[11px] leading-tight",
                              isSelected ? "font-semibold text-oh-ink" : "text-oh-subtle"
                            )}
                          >
                            {displayName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DonModal;
