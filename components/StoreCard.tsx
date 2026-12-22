import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import React from "react";
import { CardWithCollectionData } from "@/types";
import { LazyLoadImage } from "react-lazy-load-image-component";
import Alternates from "@/public/assets/images/variantsICON_VERTICAL.svg";
import { Oswald } from "next/font/google";
import FruitIcon from "./Icons/Fruit";
import { rarityFormatter } from "@/helpers/formatters";
import CardDetails from "./CardDetails";
import { highlightText } from "@/helpers/functions";
import SpecialIcon from "./Icons/SpecialIcon";
import { Ban, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { versionTag } from "@/components/card-list/CardTile";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  CardEffectText,
  CardFamilyLine,
  CardStatChips,
} from "@/components/card-detail/CardDetailBlocks";

interface StoreCard {
  card: CardWithCollectionData;
  searchTerm: string;
  viewSelected: "grid" | "list" | "alternate" | "text";
  selectedRarities: string[];
  selectedSets: string[];
  setSelectedCard: (card: CardWithCollectionData) => void;
  setBaseCard: (card: CardWithCollectionData) => void;
  setAlternatesCards: (cards: CardWithCollectionData[]) => void;
  setIsOpen: (isOpen: boolean) => void;
  onClick?: (card: CardWithCollectionData) => void; // Optional custom click handler
  /**
   * Aspecto: "classic" (por defecto: admin, deckbuilder y agregar cartas siguen igual) o "public"
   * (Noir & Oro, la vista «Descripción» de /card-list).
   */
  look?: "classic" | "public";
  /** Para escalonar la entrada (oh-rise) con `look="public"`. */
  index?: number;
}

const oswald = Oswald({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const StoreCard: React.FC<StoreCard> = ({
  card,
  searchTerm,
  viewSelected,
  selectedRarities,
  selectedSets,
  setSelectedCard,
  setBaseCard,
  setAlternatesCards,
  setIsOpen,
  onClick, // Add the onClick parameter
  look = "classic",
  index,
}) => {
  const { lang } = useI18n();
  const normalizedSelectedSets = React.useMemo(
    () => selectedSets.map((value) => value.toLowerCase()),
    [selectedSets],
  );

  // Función que retorna el src según selectedSets y preferredRarities
  const getCard = (): CardWithCollectionData => {
    // Si se enviaron selectedSets
    if (normalizedSelectedSets.length > 0) {
      // Si la carta tiene algún set cuyo title esté en selectedSets, usar el src de la carta
      const baseSetCodes = (card.setCode ?? "")
        .split(",")
        .map((code) => code.trim().toLowerCase())
        .filter(Boolean);
      const cardHasSelectedSet =
        baseSetCodes.some((code) => normalizedSelectedSets.includes(code)) ||
        card.sets?.some((s) =>
          s.set.code
            ? normalizedSelectedSets.includes(s.set.code.toLowerCase())
            : false,
        );
      if (cardHasSelectedSet) {
        return card;
      }
      // Si no, buscar en las alternates aquella que tenga un set coincidente
      if (card.alternates && card.alternates.length > 0) {
        const altWithSet = card.alternates.find((alt) => {
          const altSetCodes = (alt.setCode ?? "")
            .split(",")
            .map((code) => code.trim().toLowerCase())
            .filter(Boolean);
          if (
            altSetCodes.some((code) => normalizedSelectedSets.includes(code))
          ) {
            return true;
          }
          return alt.sets.some((s) =>
            s.set.code
              ? normalizedSelectedSets.includes(s.set.code.toLowerCase())
              : false,
          );
        });
        if (altWithSet) {
          return altWithSet;
        }
      }
    }

    // Si se enviaron selectedRarities
    if (selectedRarities.length > 0) {
      // Si la rareza de la carta está en las preferidas, usar el src de la carta
      if (selectedRarities.includes(card?.rarity ?? "")) {
        return card;
      }
      // Si no, buscar en las alternates aquella que tenga alternateArt que coincida
      if (card.alternates && card.alternates.length > 0) {
        const altWithRarity = card.alternates.find((alt) =>
          selectedRarities.includes(alt.alternateArt ?? ""),
        );
        if (altWithRarity) {
          return altWithRarity;
        }
      }
    }

    // Si no se cumple ninguna condición, retornar el src principal de la carta
    return card;
  };

  const handleClick = () => {
    if (onClick && typeof onClick === "function") {
      onClick(getCard());
    } else {
      setSelectedCard(getCard());
      setBaseCard(card);
      setAlternatesCards(card.alternates);
      setIsOpen(true);
    }
  };

  if (look === "public") {
    const shown = getCard();
    const variants = (card?.alternates?.length ?? 0) + 1;
    const tag = versionTag(shown?.alternateArt, lang);
    const rarity = card?.rarity
      ? rarityFormatter(card.rarity)
      : card?.category === "DON"
        ? "DON!!"
        : "";
    const showDetails = viewSelected === "text" && card.category !== "DON";
    const animate = index !== undefined && index < 24;
    return (
      <div
        className={cn("h-full w-full min-w-0", animate && "oh-rise")}
        style={
          animate
            ? ({ "--i": (index ?? 0) % 12 } as React.CSSProperties)
            : undefined
        }
      >
        <div
          role="button"
          tabIndex={0}
          aria-label={[card?.name, card?.code].filter(Boolean).join(" · ")}
          onClick={handleClick}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              handleClick();
            }
          }}
          className={cn(
            "group oh-press oh-lift flex h-full w-full min-w-0 cursor-pointer flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3 text-left text-oh-ink shadow-oh-xs outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg md:p-4",
          )}
        >
          <div className="flex min-w-0 items-start gap-3 md:gap-4">
            <div className="oh-sheen relative w-[36%] shrink-0 overflow-hidden rounded-[10px] bg-oh-muted shadow-oh-xs ring-1 ring-oh-border/70 md:w-[42%]">
              <img
                src={shown?.src}
                alt={card?.name}
                loading="lazy"
                className="block w-full"
              />
              {tag ? (
                <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-oh-badge bg-oh-gold px-2 py-0.5 text-[10.5px] font-bold leading-4 text-oh-on-gold shadow-oh-xs">
                  {tag}
                </span>
              ) : null}
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-2 self-stretch">
              {card?.status === "Illegal" ? (
                <span className="inline-flex h-6 w-fit items-center gap-1 rounded-oh-badge bg-oh-live-soft px-2.5 text-xs font-semibold text-oh-live">
                  <Ban className="h-3.5 w-3.5" aria-hidden />
                  Prohibida
                </span>
              ) : null}
              <p
                className="line-clamp-2 break-words font-oh-display text-[20px] leading-[1.1] tracking-[-0.01em] text-oh-ink"
                style={{
                  wordBreak: card?.name?.includes(" ") ? "normal" : "break-all",
                  overflowWrap: "break-word",
                }}
              >
                {highlightText(card?.name, searchTerm)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-oh-mono text-[13px] tabular-nums text-oh-subtle">
                  {card.category === "DON"
                    ? card.sets?.[0]?.set?.title
                    : highlightText(card?.code, searchTerm)}
                </span>
                {rarity ? (
                  <span className="inline-flex h-6 items-center rounded-oh-badge bg-oh-muted px-2.5 font-oh-mono text-[11.5px] font-semibold text-oh-ink">
                    {rarity}
                  </span>
                ) : null}
              </div>
              {showDetails ? (
                <CardFamilyLine
                  card={card}
                  className="line-clamp-2 text-[13px]"
                />
              ) : card?.types?.length ? (
                <p className="line-clamp-2 text-[13px] leading-snug text-oh-subtle">
                  {card.types.map((type, typeIndex) => (
                    <React.Fragment key={type.type}>
                      {typeIndex ? " / " : ""}
                      {highlightText(type.type, searchTerm)}
                    </React.Fragment>
                  ))}
                </p>
              ) : null}
              <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-[13px] text-oh-subtle">
                <Layers className="h-4 w-4 text-oh-gold-ink" aria-hidden />
                <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">
                  {variants}
                </span>
                {variants === 1 ? "versión" : "versiones"}
              </span>
            </div>
          </div>

          {showDetails ? <CardStatChips card={card} /> : null}

          {showDetails ? (
            <div
              className="border-t border-oh-border pt-3"
              onClick={(event) => {
                // El cambio EN/ES no abre la carta.
                if ((event.target as HTMLElement).closest('[role="switch"]')) {
                  event.stopPropagation();
                }
              }}
            >
              <CardEffectText card={card} size="sm" />
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full mx-auto h-full"
      onClick={() => {
        console.log("🔄 StoreCard clicked, onClick provided:", typeof onClick);
        if (onClick && typeof onClick === "function") {
          onClick(getCard());
        } else {
          console.log("12");
          setSelectedCard(getCard());
          setBaseCard(card);
          setAlternatesCards(card.alternates);
          setIsOpen(true);
        }
      }}
    >
      <Card className="overflow-hidden h-full transition-shadow duration-300 hover:shadow-2xl">
        <CardContent className="p-[16px] h-full flex flex-col gap-4">
          <div className="flex items-center justify-between gap-[16px]">
            <div className="w-[45%] flex justify-center items-center">
              <img
                src={getCard().src}
                alt={card?.name}
                className="w-full"
                //effect="blur"
              />
            </div>
            <div className="h-full flex flex-col justify-between items-center w-[55%] relative">
              <div className="flex items-center justify-between flex-col mt-0 lg:mt-2 w-full">
                {card?.status === "Illegal" && (
                  <div className="bg-red-600 text-white text-xs font-bold  px-2 py-1 w-full text-center mb-1">
                    Banned Card
                  </div>
                )}
                <p
                  className="text-lg font-black break-words mb-1 lg:mb-2 text-center leading-tight line-clamp-2"
                  style={{
                    wordBreak: card?.name?.includes(" ")
                      ? "break-word"
                      : "break-all",
                    overflowWrap: "break-word",
                  }}
                >
                  {highlightText(card?.name, searchTerm)}
                </p>

                <p
                  className={`${oswald.className} text-md text-black leading-[16px] mb-2 lg:mb-4 font-[400]`}
                >
                  {card.category === "DON"
                    ? card.sets[0].set.title
                    : highlightText(card?.code, searchTerm)}
                </p>
                <div className="flex justify-between items-end flex-col gap-1 mb-1 mr-1 lg:mb-2">
                  <Badge
                    variant="secondary"
                    className="text-sm !bg-white text-black rounded-full min-w-[41px] text-center border border-[#000]"
                  >
                    <span className="text-center w-full font-black leading-[16px] mb-[2px]">
                      {card?.rarity
                        ? rarityFormatter(card.rarity)
                        : card?.category === "DON"
                          ? "DON!!"
                          : ""}
                    </span>
                  </Badge>
                </div>

                {card?.types.map((type) => (
                  <span
                    className="text-[13px] leading-[15px] font-[200] text-center line-clamp-1"
                    key={type.type}
                  >
                    {highlightText(type.type, searchTerm)}
                  </span>
                ))}
              </div>

              <div className="flex justify-center items-center w-full flex-row w-full">
                <div className="flex items-center gap-1">
                  <img
                    src={Alternates.src}
                    alt="eye"
                    className="w-[35px] h-[35px] mt-1"
                  />
                  <div className="flex items-center flex-col">
                    <span className="font-bold text-2xl text-black leading-[30px]">
                      {(card?.alternates.length ?? 0) + 1}
                    </span>
                    <span className="text-sm text-black leading-[13px]">
                      {card?.alternates.length === 0 ? "variant" : "variants"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          {viewSelected === "text" && card.category !== "DON" && (
            <CardDetails card={card} searchTerm={searchTerm} />
          )}
        </CardContent>
      </Card>
    </div>
  );
};
export default StoreCard;
