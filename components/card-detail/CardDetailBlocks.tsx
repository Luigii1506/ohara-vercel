"use client";

import React, { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { CardWithCollectionData } from "@/types";
import { highlightText, getColors } from "@/helpers/functions";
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
import { cn } from "@/lib/utils";

/**
 * Piezas del DETALLE de carta en Noir & Oro (docs/DESIGN_NOIR_ORO.md). Las usan el diálogo de escritorio
 * (`components/CardModal.tsx`) y la hoja de celular (`components/deckbuilder/CardPreviewDialog.tsx`).
 * Mismos datos y la misma lógica que `components/CardDetails.tsx` (texto EN/ES, activador, aviso),
 * con otra forma: estadísticas en píldoras y el efecto legible.
 */

/** Texto pequeño en mayúsculas espaciadas (encabezado de cada bloque). */
export function DetailEyebrow({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle",
        className
      )}
      {...props}
    />
  );
}

const ATTRIBUTE_ICON: Record<string, React.ReactNode> = {
  // Colores de cada atributo = datos del juego (no tema).
  Special: <SpecialIcon size="14" color="#b63d88" />,
  Ranged: <RangedIcons size="14" color="#d43f42" />,
  Wisdom: <WisdomIcons size="14" color="#05a576" />,
  Slash: <SlashIcon size="14" color="#0080a5" />,
  Strike: <StrikeIcon size="14" color="#deaa08" />,
};

const stripWord = (value: string | null | undefined, word: string) => {
  const cleaned = value?.replace(word, "").trim();
  return cleaned ? cleaned : null;
};

function StatPill({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-oh-control bg-oh-muted px-3 text-[13px]">
      <span className="text-oh-subtle">{label}</span>
      <span className="font-semibold text-oh-ink">{children}</span>
    </span>
  );
}

/** Coste, poder, counter, atributo y colores como píldoras. */
export function CardStatChips({
  card,
  className,
}: {
  card: CardWithCollectionData | undefined | null;
  className?: string;
}) {
  const { t } = useI18n();
  if (!card) return null;
  const cost = stripWord(card.cost, "Cost");
  const power = stripWord(card.power, "Power");
  const counter = stripWord(card.counter, "Counter");
  const colors = card.colors ?? [];
  if (!cost && !power && !counter && !card.attribute && colors.length === 0) {
    return null;
  }

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {cost ? (
        <StatPill label={t("cardDetails.cost")}>
          <span className="font-oh-mono tabular-nums">{cost}</span>
        </StatPill>
      ) : null}
      {power ? (
        <StatPill label={t("cardDetails.power")}>
          <span className="font-oh-mono tabular-nums">{power}</span>
        </StatPill>
      ) : null}
      {counter ? (
        <StatPill label={t("cardDetails.counter")}>
          <span className="font-oh-mono tabular-nums">{counter}</span>
        </StatPill>
      ) : null}
      {card.attribute ? (
        <span className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-oh-control bg-oh-muted px-3 text-[13px] font-semibold text-oh-ink">
          {ATTRIBUTE_ICON[card.attribute] ?? null}
          <span className="sr-only">{t("cardDetails.attribute")}: </span>
          {card.attribute}
        </span>
      ) : null}
      {colors.map((entry, index) => (
        <span
          key={`${entry.color}-${index}`}
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-oh-control bg-oh-muted px-3 text-[13px] font-semibold text-oh-ink"
        >
          <span
            aria-hidden
            className="h-2.5 w-2.5 rounded-full ring-1 ring-oh-ink/15"
            style={{ backgroundColor: getColors(entry.color) }}
          />
          <span className="sr-only">{t("cardDetails.colors")}: </span>
          {entry.color}
        </span>
      ))}
    </div>
  );
}

/** Familia / tipos de la carta en una línea. */
export function CardFamilyLine({
  card,
  className,
}: {
  card: CardWithCollectionData | undefined | null;
  className?: string;
}) {
  const types = card?.types ?? [];
  if (types.length === 0) return null;
  return (
    <p className={cn("text-sm leading-snug text-oh-subtle", className)}>
      {types.map((entry) => entry.type).join(" / ")}
    </p>
  );
}

/**
 * Efecto (con el cambio EN/ES), activador y aviso de TCGplayer. Misma lógica que CardDetails.
 * `size="md"` = 15 px (escritorio y celular); `sm` para espacios angostos.
 */
export function CardEffectText({
  card,
  size = "md",
  className,
}: {
  card: CardWithCollectionData | undefined | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const { t, tx } = useI18n();
  const [showSpanishText, setShowSpanishText] = useState(false);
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
      localizations.find((entry) => entry.sourceKey === sourceKey)
        ?.translatedText ??
      fallbackValue ??
      ""
    );
  };

  const displayTexts = hasTexts
    ? card?.texts?.map((text, index) => ({
        key: `text:${index}`,
        value: getLocalizedText(
          `text:${(text as { id?: number }).id ?? index}`,
          text.text
        ),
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
  const textSize =
    size === "md" ? "text-[15px] leading-relaxed" : "text-sm leading-relaxed";

  if (!hasEffectContent && !card?.triggerCard && !card?.disclaimer) {
    return null;
  }

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {hasEffectContent && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <DetailEyebrow>{t("cardDetails.effect")}</DetailEyebrow>
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "font-oh-mono text-[11px] font-semibold",
                        showSpanishText ? "text-oh-faint" : "text-oh-ink"
                      )}
                    >
                      EN
                    </span>
                    <Switch
                      checked={showSpanishText}
                      onCheckedChange={setShowSpanishText}
                      disabled={!hasSpanishText}
                      aria-label={tx("Ver el texto de la carta en español", "Toggle Spanish card text")}
                    />
                    <span
                      className={cn(
                        "font-oh-mono text-[11px] font-semibold",
                        showSpanishText ? "text-oh-ink" : "text-oh-faint"
                      )}
                    >
                      ES
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="font-oh-sans">
                  {hasSpanishText
                    ? tx("Cambiar entre texto original y traduccion en espanol", "Switch between the original text and the Spanish translation")
                    : tx("Esta carta aun no tiene traduccion en espanol", "This card doesn't have a Spanish translation yet")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <div className={cn("space-y-2 text-oh-ink", textSize)}>
            {displayTexts?.map((entry) => (
              <p key={entry.key} className="whitespace-pre-line">
                {highlightText(
                  entry.value.replace(/\\n/g, "\n"),
                  "",
                  card?.conditions
                )}
              </p>
            ))}
          </div>
        </section>
      )}

      {card?.triggerCard && (
        <section className="overflow-hidden rounded-oh-card border border-oh-border bg-oh-muted">
          <div className="flex items-center gap-2 px-3.5 pt-3">
            <span className="inline-flex h-6 items-center rounded-full bg-oh-gold px-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-oh-on-gold">
              {triggerLabel}
            </span>
          </div>
          <p className={cn("px-3.5 pb-3.5 pt-2 text-oh-ink", textSize)}>
            {highlightText(displayTrigger, "", card?.conditions)}
          </p>
        </section>
      )}

      {/* Aviso de TCGplayer: pre-errata / no legal / reprint (solo versiones especiales). */}
      {card?.disclaimer && (
        <div className="flex items-start gap-2.5 rounded-oh-card bg-oh-warn-soft p-3.5 text-oh-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em]">
              {tx("Aviso", "Notice")}
            </span>
            <p className="text-[13px] leading-relaxed">{card.disclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
