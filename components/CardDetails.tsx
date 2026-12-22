"use client";

import React, { useState } from "react";
import { CardWithCollectionData } from "@/types";
import { highlightText, getColors } from "@/helpers/functions";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import SpecialIcon from "@/components/Icons/SpecialIcon";
import RangedIcons from "@/components/Icons/RangedIcons";
import WisdomIcons from "@/components/Icons/WisdomIcons";
import SlashIcon from "@/components/Icons/SlashIcon";
import StrikeIcon from "@/components/Icons/StrikeIcon";
import { useI18n } from "@/components/i18n/I18nProvider";

interface CardInfoProps {
  card: CardWithCollectionData | undefined;
  searchTerm: string;
  isModal?: boolean;
  isTextOnly?: boolean;
}

const CardDetails: React.FC<CardInfoProps> = ({
  card,
  searchTerm,
  isModal,
  isTextOnly = true,
}) => {
  const { t, tx } = useI18n();
  const [showSpanishText, setShowSpanishText] = useState(false);
  // Use texts if available, otherwise fallback to effects
  const hasTexts = (card?.texts?.length ?? 0) > 0;
  const hasEffects = (card?.effects?.length ?? 0) > 0;
  const hasEffectContent = hasTexts || hasEffects;
  const localizations = card?.localizations ?? [];
  const hasSpanishText =
    localizations.some((entry) => entry.contentType === "TEXT") ||
    localizations.some((entry) => entry.contentType === "TRIGGER");

  const getLocalizedText = (
    sourceKey: string,
    fallbackValue: string | null | undefined
  ) => {
    if (!showSpanishText) return fallbackValue ?? "";
    return (
      localizations.find((entry) => entry.sourceKey === sourceKey)?.translatedText ??
      fallbackValue ??
      ""
    );
  };

  const displayTexts = hasTexts
    ? card?.texts?.map((text, index) => ({
        key: `text:${index}`,
        value: getLocalizedText(`text:${(text as { id?: number }).id ?? index}`, text.text),
      }))
    : card?.effects?.map((effect, index) => ({
        key: `effect:${index}`,
        value: getLocalizedText(
          `effect:${(effect as { id?: number }).id ?? index}`,
          effect.effect
        ),
      }));

  const displayTrigger = getLocalizedText("triggerCard", card?.triggerCard);
  const triggerLabel = showSpanishText ? "Activador" : t("cardDetails.trigger");

  return (
    <Card className="w-full max-w-2xl mx-auto border rounded-lg shadow  py-4 h-full">
      <CardContent className="h-full flex justify-between flex-col relative pb-1 px-4 md:px-6">
        <div
          className={` flex flex-col-reverse md:flex-col ${
            !isTextOnly || card?.counter ? "gap-3" : "gap-0 "
          } pt-0`}
        >
          {isModal && (
            <>
              <div>
                <h3 className="text-sm font-bold mb-2">
                  {t("cardDetails.familyType")}
                </h3>
                <div className="text-[13px] font-[200]">
                  {card?.types?.map((type, index) => (
                    <p key={index} className="text-justify">
                      - {highlightText(type.type, searchTerm)}
                    </p>
                  ))}
                </div>
              </div>
              <Separator />
            </>
          )}

          <div className="flex items-center justify-between">
            {!isTextOnly && (
              <>
                <InfoItem
                  title={t("cardDetails.cost")}
                  value={card?.cost?.replace("Cost", "") || "-"}
                  searchTerm={searchTerm}
                />
                <InfoItem
                  title={t("cardDetails.power")}
                  value={card?.power?.replace("Power", "") || "-"}
                  searchTerm={searchTerm}
                />
              </>
            )}

            {card?.counter && (
              <InfoItem
                title={t("cardDetails.counter")}
                value={card?.counter?.replace("Counter", "") || "-"}
                searchTerm={searchTerm}
              />
            )}
          </div>

          {card?.counter && isTextOnly && hasEffectContent && (
            <Separator />
          )}

          {!isTextOnly && (
            <>
              <Separator />
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-bold mb-2">
                    {t("cardDetails.colors")}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {card?.colors.map((color, index) => (
                      <Badge
                        key={index}
                        variant="outline"
                        className="flex items-center gap-2"
                      >
                        <div
                          style={{ backgroundColor: getColors(color.color) }}
                          className="w-3 h-3 rounded-full"
                        />
                        <span>{highlightText(color.color, searchTerm)}</span>
                      </Badge>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold mb-2 text-right">
                    {t("cardDetails.attribute")}
                  </h3>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {card?.attribute ? (
                      <Badge
                        variant="outline"
                        className="flex items-center gap-2"
                      >
                        <div>
                          {card?.attribute === "Special" && (
                            <SpecialIcon size="16" color="#b63d88" />
                          )}
                          {card?.attribute === "Ranged" && (
                            <RangedIcons size="16" color="#d43f42" />
                          )}
                          {card?.attribute === "Wisdom" && (
                            <WisdomIcons size="16" color="#05a576" />
                          )}
                          {card?.attribute === "Slash" && (
                            <SlashIcon size="16" color="#0080a5" />
                          )}
                          {card?.attribute === "Strike" && (
                            <StrikeIcon size="16" color="#deaa08" />
                          )}
                        </div>
                        <span>
                          {highlightText(card?.attribute, searchTerm)}
                        </span>
                      </Badge>
                    ) : (
                      <span className="text-center">-</span>
                    )}
                  </div>
                </div>
              </div>

              {hasEffectContent && <Separator />}
            </>
          )}

          {hasEffectContent && (
            <div className="relative">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">
                  {t("cardDetails.effect")}
                </h3>
                <TooltipProvider delayDuration={150}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          EN
                        </span>
                        <Switch
                          checked={showSpanishText}
                          onCheckedChange={setShowSpanishText}
                          disabled={!hasSpanishText}
                          aria-label={tx("Ver el texto de la carta en español", "Toggle Spanish card text")}
                        />
                        <span className="text-[11px] font-medium text-muted-foreground">
                          ES
                        </span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      {hasSpanishText
                        ? tx("Cambiar entre texto original y traduccion en espanol", "Switch between the original text and the Spanish translation")
                        : tx("Esta carta aun no tiene traduccion en espanol", "This card doesn't have a Spanish translation yet")}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <div className="space-y-1 text-[13px] text-foreground font-[200]">
                {displayTexts?.map((entry) => (
                  <p key={entry.key} className="text-justify whitespace-pre-line">
                    {highlightText(
                      entry.value.replace(/\\n/g, "\n"),
                      searchTerm,
                      card?.conditions
                    )}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {card?.triggerCard && (
          <div className="mt-10">
            <div className="relative">
              <div
                className="bg-[#fae92e] w-fit px-2 absolute top-[-18px] left-0 z-50 text-[13px] leading-[16px] py-1 font-bold pr-[18px]"
                style={{
                  clipPath: "polygon(0 0, 100% 0%, 80% 100%, 0% 100%)",
                }}
              >
                {triggerLabel}
              </div>
              <div className="relative bg-black w-full text-white  flex flex-row justify-start items-start">
                <p className="text-[13px] leading-[16px] font-[200]  px-2 py-3 text-white">
                  <span>
                    {highlightText(
                      displayTrigger,
                      searchTerm,
                      card?.conditions
                    )}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Aviso de TCGplayer: pre-errata / no legal / reprint (solo versiones
            especiales). */}
        {card?.disclaimer && (
          <div className="mt-6 flex gap-2 items-start rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 noche:border-oh-warn/40 noche:bg-oh-warn-soft noche:text-oh-warn">
            <span aria-hidden className="text-base leading-none mt-0.5">
              ⚠️
            </span>
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-wide mb-0.5">
                {tx("Aviso", "Notice")}
              </h4>
              <p className="text-[12px] leading-relaxed">{card.disclaimer}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const InfoItem: React.FC<{
  title: string;
  value: string;
  searchTerm: string;
}> = ({ title, value, searchTerm }) => (
  <div>
    <h3 className="text-sm font-bold mb-1">{title}</h3>
    <div className="flex flex-row items-center justify-center gap-[1px]">
      <p className="text-[13px] font-[200]">
        {highlightText(value, searchTerm)}
      </p>
    </div>
  </div>
);

export default CardDetails;
