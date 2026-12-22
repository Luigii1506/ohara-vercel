"use client";

import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Layers } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";

interface BaseCardsToggleProps {
  isActive: boolean;
  onToggle: () => void;
  className?: string;
}

export default function BaseCardsToggle({
  isActive,
  onToggle,
  className,
}: BaseCardsToggleProps) {
  const { tx } = useI18n();
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipMessage, setTooltipMessage] = useState("");
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstRender = useRef(true);

  // Show tooltip when state changes (but not on first render)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Set message based on new state
    setTooltipMessage(
      isActive ? tx("Solo versiones normales", "Regular versions only") : tx("Todas las versiones", "All versions")
    );
    setShowTooltip(true);

    // Hide tooltip after 2 seconds
    timeoutRef.current = setTimeout(() => {
      setShowTooltip(false);
    }, 2000);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  return (
    <div className="relative">
      {/* Animated Tooltip */}
      <div
        className={cn(
          "absolute bottom-full left-1/2 -translate-x-1/2 mb-2 pointer-events-none transition-all duration-300 ease-out z-50",
          showTooltip
            ? "opacity-100 translate-y-0"
            : "opacity-0 translate-y-2"
        )}
      >
        <div
          className={cn(
            "relative whitespace-nowrap rounded-full px-3 py-1.5 font-oh-sans text-xs font-semibold shadow-oh-pop",
            isActive ? "bg-oh-gold text-oh-on-gold" : "bg-oh-ink text-oh-bg"
          )}
        >
          {tooltipMessage}
          {/* Arrow */}
          <div
            className={cn(
              "absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[6px] border-l-transparent border-r-transparent",
              isActive ? "border-t-oh-gold" : "border-t-oh-ink"
            )}
          />
        </div>
      </div>

      {/* Toggle Button */}
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={isActive}
        title={
          isActive
            ? tx("Mostrando solo normales", "Showing regular versions only")
            : tx("Mostrando todas las versiones", "Showing all versions")
        }
        className={cn(
          "oh-press relative inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-oh-control border px-3.5 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold",
          isActive
            ? "border-transparent bg-oh-primary text-oh-on-primary"
            : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30",
          className
        )}
      >
        {/* Icon with animated layers effect */}
        <div className="relative flex items-center justify-center w-5 h-5">
          <Layers
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              isActive && "scale-90"
            )}
          />
          {/* Animated slash overlay when active */}
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center transition-all duration-200",
              isActive ? "opacity-100 scale-100" : "opacity-0 scale-75"
            )}
          >
            <div className="w-5 h-0.5 bg-current rotate-45 rounded-full" />
          </div>
        </div>

        <span className="whitespace-nowrap">
          {isActive ? tx("Normales", "Regular") : tx("Todas", "All")}
        </span>
      </button>
    </div>
  );
}
