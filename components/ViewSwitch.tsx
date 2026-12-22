"use client";

import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import AllIcon from "@/components/Icons/AllIcon";
import SquareAltIcon from "@/components/Icons/SquareAltIcon";
import TextIcon from "@/components/Icons/TextIcon";
import { ChevronDown, Check } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { useI18n } from "@/components/i18n/I18nProvider";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type ViewType = "grid" | "list" | "alternate" | "text";

interface ViewOption {
  id: ViewType;
  label: string;
  description: string;
  icon: (color: string) => React.ReactNode;
}

interface ViewSwitcherProps {
  viewSelected: ViewType;
  setViewSelected: (view: ViewType) => void;
  isAlternate?: boolean;
  isText?: boolean;
  isImages?: boolean;
}

const VIEW_OPTIONS: ViewOption[] = [
  {
    id: "list",
    label: "Images",
    description: "Card images only",
    icon: (color) => <AllIcon size="22" color={color} />,
  },
  {
    id: "text",
    label: "Description",
    description: "Cards with details",
    icon: (color) => <TextIcon size="22" color={color} />,
  },
  {
    id: "alternate",
    label: "Alternates",
    description: "Show alternate arts",
    icon: (color) => <SquareAltIcon size="22" color={color} />,
  },
];

export default function ViewSwitcher({
  viewSelected,
  setViewSelected,
  isAlternate = true,
  isText = true,
  isImages = true,
}: ViewSwitcherProps) {
  const { t, tx } = useI18n();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Filter available options based on props
  const availableOptions = VIEW_OPTIONS.filter((option) => {
    if (option.id === "text" && !isText) return false;
    if (option.id === "alternate" && !isAlternate) return false;
    if (option.id === "list" && !isImages) return false;
    return true;
  });

  const currentOption =
    availableOptions.find((o) => o.id === viewSelected) || availableOptions[0];
  const getOptionLabel = (id: ViewType) => {
    if (id === "list") return t("view.images");
    if (id === "text") return t("view.description");
    return t("view.alternates");
  };
  const getOptionDescription = (id: ViewType) => {
    if (id === "list") return t("view.imagesDesc");
    if (id === "text") return t("view.descriptionDesc");
    return t("view.alternatesDesc");
  };

  const handleSelect = useCallback(
    (view: ViewType) => {
      setViewSelected(view);
      setIsMenuOpen(false);
    },
    [setViewSelected]
  );

  return (
    <>
      {/* Mobile: Single button that opens menu */}
      <div className="sm:hidden">
        <button
          onClick={() => setIsMenuOpen(true)}
          aria-label={t("view.title")}
          className="oh-press inline-flex h-10 items-center justify-center gap-1.5 rounded-oh-control border border-oh-border bg-oh-surface px-3.5 text-sm font-semibold text-oh-ink"
        >
          {currentOption.icon("currentColor")}
          <ChevronDown className="h-4 w-4 text-oh-faint" aria-hidden />
        </button>
      </div>

      {/* Desktop: Horizontal button group */}
      <div className="hidden h-10 items-center gap-0.5 rounded-full border border-oh-border bg-oh-surface p-1 sm:inline-flex">
        {isText && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setViewSelected("text")}
                  className={cn(
                    "oh-press inline-flex h-8 w-9 items-center justify-center rounded-full transition-colors duration-200",
                    viewSelected === "text"
                      ? "bg-oh-primary text-oh-on-primary"
                      : "text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                  )}
                >
                  <TextIcon
                    size="18"
                    color="currentColor"
                  />
                  <span className="sr-only">{tx("Vista de descripción", "Description view")}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{tx("Vista de descripción", "Description View")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}

        {isAlternate && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setViewSelected("alternate")}
                  className={cn(
                    "oh-press inline-flex h-8 w-9 items-center justify-center rounded-full transition-colors duration-200",
                    viewSelected === "alternate"
                      ? "bg-oh-primary text-oh-on-primary"
                      : "text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                  )}
                >
                  <SquareAltIcon
                    size="18"
                    color="currentColor"
                  />
                  <span className="sr-only">{tx("Alternas", "Alternate")}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{tx("Vista de alternas", "Alternates View")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}

        {isImages && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setViewSelected("list")}
                  className={cn(
                    "oh-press inline-flex h-8 w-9 items-center justify-center rounded-full transition-colors duration-200",
                    viewSelected === "list"
                      ? "bg-oh-primary text-oh-on-primary"
                      : "text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                  )}
                >
                  <AllIcon
                    size="18"
                    color="currentColor"
                  />
                  <span className="sr-only">{tx("Vista de imágenes", "Images view")}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{tx("Vista de imágenes", "Images View")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>

      <BaseDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        maxHeight="80vh"
      >
        <div className="flex max-h-[80vh] min-h-0 flex-col font-oh-sans text-oh-ink">
          {/* Title */}
          <div className="px-5 pb-3 flex flex-col">
          <h3 className="font-oh-display text-2xl font-semibold tracking-[-0.01em] text-oh-ink">
            {t("view.title")}
          </h3>
          <p className="text-sm text-oh-subtle">{t("view.subtitle")}</p>
          </div>

          {/* Options */}
          <div className="px-3 pb-6 space-y-1 overflow-y-auto min-h-0">
            {availableOptions.map((option, index) => (
              <button
                key={option.id}
                onClick={() => handleSelect(option.id)}
                className={cn(
                  "oh-press oh-rise flex min-h-[56px] w-full items-center gap-3.5 rounded-oh-card border px-3.5 py-3 transition-colors duration-200",
                  viewSelected === option.id
                    ? "border-oh-gold/60 bg-oh-gold-soft"
                    : "border-transparent bg-oh-muted hover:border-oh-border"
                )}
                style={{ "--i": index } as React.CSSProperties}
              >
                {/* Icon */}
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors",
                    viewSelected === option.id
                      ? "bg-oh-gold text-oh-on-gold"
                      : "bg-oh-surface text-oh-subtle shadow-oh-xs"
                  )}
                >
                  {option.icon("currentColor")}
                </div>

                {/* Text */}
                <div className="flex-1 text-left flex flex-col">
                  <p
                    className={cn(
                      "font-semibold",
                      viewSelected === option.id
                        ? "text-oh-gold-ink"
                        : "text-oh-ink"
                    )}
                  >
                    {getOptionLabel(option.id)}
                  </p>
                  <p className="text-sm text-oh-subtle">
                    {getOptionDescription(option.id)}
                  </p>
                </div>

                {/* Checkmark */}
                {viewSelected === option.id && (
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oh-gold">
                    <Check className="h-4 w-4 text-oh-on-gold" aria-hidden />
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Safe area padding for iOS */}
          <div className="h-[env(safe-area-inset-bottom)]" />
        </div>
      </BaseDrawer>
    </>
  );
}
