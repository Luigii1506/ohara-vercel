"use client";

import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { ArrowUpDown, Check, ChevronDown, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { useI18n } from "@/components/i18n/I18nProvider";

export interface SortOption {
  value: string;
  label: string;
  description?: string;
}

interface SortSelectProps {
  options: SortOption[];
  selected: string;
  setSelected: (value: string) => void;
  buttonLabel?: string;
}

export default function SortSelect({
  options,
  selected,
  setSelected,
  buttonLabel = "",
}: SortSelectProps) {
  const { t } = useI18n();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const currentOption = options.find((o) => o.value === selected);

  const handleSelect = useCallback(
    (value: string) => {
      // Toggle selection - if already selected, clear it
      if (selected === value) {
        setSelected("");
      } else {
        setSelected(value);
      }
      setIsMenuOpen(false);
    },
    [selected, setSelected]
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setSelected("");
    },
    [setSelected]
  );

  return (
    <>
      {/* Celular: chip que abre la hoja de abajo */}
      <div className="sm:hidden">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsMenuOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setIsMenuOpen(true);
            }
          }}
          className={cn(
            "oh-press inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-oh-control border px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold",
            selected
              ? "border-transparent bg-oh-primary text-oh-on-primary"
              : "border-oh-border bg-oh-surface text-oh-ink"
          )}
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          {currentOption ? (
            <span className="max-w-[110px] truncate">{currentOption.label}</span>
          ) : (
            <span>{buttonLabel || t("common.sort")}</span>
          )}
          {selected ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t("sort.clear")}
              className="-mr-1 ml-0.5 flex h-6 w-6 items-center justify-center rounded-full hover:bg-oh-gold/20"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : (
            <ChevronDown className="h-4 w-4 text-oh-faint" aria-hidden />
          )}
        </div>
      </div>

      {/* Escritorio: botón de barra */}
      <div className="hidden sm:block">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsMenuOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setIsMenuOpen(true);
            }
          }}
          className={cn(
            "oh-press inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-oh-control border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold",
            selected
              ? "border-transparent bg-oh-primary text-oh-on-primary"
              : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
          )}
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          <span>{currentOption?.label || buttonLabel || t("common.sort")}</span>
          {selected ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t("sort.clear")}
              className="-mr-1 ml-1 flex h-6 w-6 items-center justify-center rounded-full hover:bg-oh-gold/20"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : (
            <ChevronDown className="h-4 w-4 text-oh-faint" aria-hidden />
          )}
        </div>
      </div>

      <BaseDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        maxHeight="80vh"
      >
        <div className="flex max-h-[80vh] min-h-0 flex-col font-oh-sans text-oh-ink">
          {/* Title */}
          <div className="px-5 pb-3 sm:pt-5 flex flex-col">
            <h3 className="font-oh-display text-2xl font-semibold tracking-[-0.01em] text-oh-ink">
              {t("sort.title")}
            </h3>
            <p className="text-sm text-oh-subtle">{t("sort.subtitle")}</p>
          </div>

          {/* Options */}
          <div className="px-3 pb-6 space-y-1 overflow-y-auto min-h-0">
            {options.map((option, index) => (
              <button
                key={option.value}
                onClick={() => handleSelect(option.value)}
                className={cn(
                  "oh-press oh-rise flex min-h-[56px] w-full items-center gap-3.5 rounded-oh-card border px-3.5 py-3 transition-colors duration-200",
                  selected === option.value
                    ? "border-oh-gold/60 bg-oh-gold-soft"
                    : "border-transparent bg-oh-muted hover:border-oh-border"
                )}
                style={{ "--i": index } as React.CSSProperties}
              >
                {/* Icon */}
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors",
                    selected === option.value
                      ? "bg-oh-gold text-oh-on-gold"
                      : "bg-oh-surface text-oh-subtle shadow-oh-xs"
                  )}
                >
                  <ArrowUpDown className="h-5 w-5" aria-hidden />
                </div>

                {/* Text */}
                <div className="flex-1 text-left flex flex-col">
                  <p
                    className={cn(
                      "font-semibold",
                      selected === option.value
                        ? "text-oh-gold-ink"
                        : "text-oh-ink"
                    )}
                  >
                    {option.label}
                  </p>
                  {option.description && (
                    <p className="text-sm text-oh-subtle">
                      {option.description}
                    </p>
                  )}
                </div>

                {/* Checkmark */}
                {selected === option.value && (
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oh-gold">
                    <Check className="h-4 w-4 text-oh-on-gold" aria-hidden />
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Clear button if something is selected */}
          {selected && (
            <div className="px-3 pb-4">
              <button
                onClick={() => {
                  setSelected("");
                  setIsMenuOpen(false);
                }}
                className="oh-press h-12 w-full rounded-oh-control border border-oh-border bg-oh-surface text-sm font-semibold text-oh-ink transition-colors hover:border-oh-ink/30"
              >
                {t("sort.clear")}
              </button>
            </div>
          )}

          {/* Safe area padding for iOS */}
          <div className="h-[env(safe-area-inset-bottom)]" />
        </div>
      </BaseDrawer>
    </>
  );
}
