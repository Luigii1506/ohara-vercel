"use client";

import { BadgeDollarSign } from "lucide-react";

import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

export type PriceField = "marketPrice" | "midPrice";

interface PriceFieldToggleProps {
  value: PriceField;
  onChange: (value: PriceField) => void;
  className?: string;
}

export default function PriceFieldToggle({
  value,
  onChange,
  className,
}: PriceFieldToggleProps) {
  const { tx } = useI18n();
  const isMedian = value === "midPrice";

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              "inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-oh-control border border-oh-border bg-oh-surface px-3.5 text-xs font-medium text-oh-subtle",
              className
            )}
          >
            <BadgeDollarSign className="h-4 w-4 text-oh-gold-ink" aria-hidden />
            <span
              className={cn(!isMedian && "font-semibold text-oh-ink")}
            >
              Market
            </span>
            <Switch
              checked={isMedian}
              onCheckedChange={(checked) =>
                onChange(checked ? "midPrice" : "marketPrice")
              }
              aria-label={tx("Cambiar entre Market Price y Listed Median", "Switch between Market Price and Listed Median")}
            />
            <span
              className={cn(isMedian && "font-semibold text-oh-ink")}
            >
              Median
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top">
          {tx(
            "Cambiar todos los precios visibles entre Market Price y Listed Median",
            "Switch all visible prices between Market Price and Listed Median"
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
