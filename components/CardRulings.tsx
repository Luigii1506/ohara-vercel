import React from "react";
import { CardWithCollectionData } from "@/types";
import { highlightText } from "@/helpers/functions";

interface CardRulingsProps {
  card: CardWithCollectionData | undefined;
  searchTerm: string;
  isModal?: boolean;
  isTextOnly?: boolean;
}

const CardRulings: React.FC<CardRulingsProps> = ({
  card,
  searchTerm,
  isModal,
  isTextOnly = true,
}) => {
  const rulings = card?.rulings ?? [];
  return (
    <div className="flex flex-col gap-2.5">
      {rulings.length > 0 ? (
        rulings.map((ruling, index) => (
          <div
            key={index}
            className="flex flex-col gap-2.5 rounded-oh-card border border-oh-border bg-oh-surface p-4"
          >
            <div className="flex gap-3">
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oh-gold-soft font-oh-mono text-[11px] font-bold text-oh-gold-ink"
              >
                Q
              </span>
              <p className="text-[14px] font-semibold leading-relaxed text-oh-ink">
                <span className="sr-only">P: </span>
                {highlightText(ruling.question, searchTerm)}
              </p>
            </div>
            <div className="flex gap-3">
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oh-muted font-oh-mono text-[11px] font-bold text-oh-subtle"
              >
                A
              </span>
              <p className="text-[14px] leading-relaxed text-oh-subtle">
                <span className="sr-only">R: </span>
                {highlightText(ruling.answer, searchTerm)}
              </p>
            </div>
          </div>
        ))
      ) : (
        <p className="rounded-oh-card border border-dashed border-oh-border px-4 py-6 text-center text-sm text-oh-subtle">
          No hay reglas para esta carta
        </p>
      )}
    </div>
  );
};

export default CardRulings;
