import { FilterX } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useI18n } from "@/components/i18n/I18nProvider";

interface ClearFiltersButtonProps {
  clearFilters: () => void;
  isTouchable: boolean;
  isMobile?: boolean;
}

export default function ClearFiltersButton({
  clearFilters,
  isTouchable,
  isMobile,
}: ClearFiltersButtonProps) {
  const { t } = useI18n();
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={isMobile ? t("filters.clear") : undefined}
            className={`oh-press inline-flex shrink-0 items-center justify-center gap-2 rounded-full border text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold ${
              isMobile ? "h-10 w-10" : "h-10 px-4"
            } ${
              isTouchable
                ? "cursor-pointer border-transparent bg-oh-live-soft text-oh-live hover:brightness-95"
                : "cursor-not-allowed border-oh-border bg-oh-surface text-oh-faint"
            }`}
            onClick={() => {
              clearFilters();
            }}
          >
            <FilterX className="h-4 w-4" aria-hidden />
            {!isMobile && <span>{t("filters.clear")}</span>}
          </button>
        </TooltipTrigger>
        <TooltipContent className="font-oh-sans">
          <p>{t("filters.clearHint")}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
