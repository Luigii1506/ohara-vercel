"use client";

import * as React from "react";
import { ChevronDown, X } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { useMediaQuery } from "@/hooks/use-media-query";
import { getColors } from "@/helpers/functions";
import RayoIcon from "./Icons/RayoIcon";
import SlashIcon from "./Icons/SlashIcon";
import SpecialIcon from "./Icons/SpecialIcon";
import RangedIcons from "./Icons/RangedIcons";
import WisdomIcons from "./Icons/WisdomIcons";
import StrikeIcon from "./Icons/StrikeIcon";
import { useI18n } from "@/components/i18n/I18nProvider";

export interface Option {
  value: string;
  label: string;
  count?: number;
  // También podrías incluir una propiedad 'disabled' en cada opción si lo prefieres:
  // disabled?: boolean;
}

interface MultiSelectProps {
  options: Option[];
  selected: string[];
  setSelected: (selected: string[]) => void;
  buttonLabel?: string;
  searchPlaceholder?: string;
  displaySelectedAs?: (selected: string[]) => string;
  isColor?: boolean;
  isSearchable?: boolean;
  isSolid?: boolean;
  // Nuevo prop para indicar qué opciones están deshabilitadas
  disabledOptions?: string[];
  isFullWidth?: boolean;
  isDisabled?: boolean;
}

export default function MultiSelect({
  options,
  selected,
  setSelected,
  buttonLabel: buttonLabelProp,
  searchPlaceholder: searchPlaceholderProp,
  displaySelectedAs,
  isColor = false,
  isSearchable = false,
  isSolid = false,
  disabledOptions = [],
  isFullWidth = false,
  isDisabled = false,
}: MultiSelectProps): JSX.Element {
  const { tx } = useI18n();
  const buttonLabel = buttonLabelProp ?? tx("Elegir", "Select");
  const searchPlaceholder = searchPlaceholderProp ?? tx("Buscar…", "Search...");
  const [open, setOpen] = React.useState<boolean>(false);
  const [searchValue, setSearchValue] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  // Auto focus en el input de búsqueda cuando se abre el dropdown
  React.useEffect(() => {
    if (open && isSearchable && searchInputRef.current) {
      // Pequeño delay para asegurar que el input esté completamente renderizado
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);

      return () => clearTimeout(timer);
    }

    // Limpiar búsqueda cuando se cierra el dropdown
    if (!open && searchValue) {
      setSearchValue("");
    }
  }, [open, isSearchable, searchValue]);

  // Click fuera para cerrar dropdown (solo en modo solid)
  React.useEffect(() => {
    if (!open || !isSolid) return;

    const handleClickOutside = (event: MouseEvent) => {
      // No cerrar si el click es en el botón o en el dropdown
      if (
        buttonRef.current?.contains(event.target as Node) ||
        dropdownRef.current?.contains(event.target as Node)
      ) {
        return;
      }

      setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open, isSolid]);

  // 🔥 ESC key handler - Priority capture over modal
  React.useEffect(() => {
    if (open) {
      // Mark that a MultiSelect is open globally
      document.documentElement.setAttribute("data-multiselect-open", "true");
    } else {
      // Remove the marker when closed
      document.documentElement.removeAttribute("data-multiselect-open");
    }

    if (!open) return;

    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // 🚨 CRITICAL: Stop event bubbling to prevent modal from closing
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();

        // Close the select first
        setOpen(false);

        // Remove global marker immediately
        document.documentElement.removeAttribute("data-multiselect-open");
      }
    };

    // Add event listener with capture=true for higher priority
    document.addEventListener("keydown", handleEscapeKey, true);

    return () => {
      document.removeEventListener("keydown", handleEscapeKey, true);
      // Cleanup marker on unmount
      document.documentElement.removeAttribute("data-multiselect-open");
    };
  }, [open]);

  const renderSelected =
    displaySelectedAs?.(selected) ??
    (selected?.length > 0 ? selected.join(", ") : buttonLabel);

  const getEffectsStyles = (value: string) => {
    if (
      value === "Blocker" ||
      value === "Rush" ||
      value === "Banish" ||
      value === "Double Attack"
    ) {
      return {
        alignItems: "center",
        color: "white",
        fontWeight: "500",
        fontSize: "12px",
        backgroundColor: "#e57223",
        padding: "0px 8px",
        display: "inline-block",
        textAlign: "center",
        clipPath:
          "polygon(10% 0%, 90% 0%, 100% 50%, 90% 100%, 10% 100%, 0% 50%)",
        width: "fit-content",
      };
    } else if (
      value === "Your Turn" ||
      value === "Activate: Main" ||
      value === "On Play" ||
      value === "When Attacking" ||
      value === "Opponent's Turn" ||
      value === "Main" ||
      value === "On K.O." ||
      value === "End of Your Turn" ||
      value === "On Block" ||
      value === "On Your Opponent's Attack"
    ) {
      return {
        alignItems: "center",
        color: "white",
        fontWeight: "500",
        fontSize: "12px",
        backgroundColor: "#047699",
        display: "inline-block",
        textAlign: "center",
        width: "fit-content",
        paddingLeft: "6px",
        paddingRight: "6px",
        borderRadius: "0.25rem",
      };
    } else if (value === "DON!! x1" || value === "DON!! x2") {
      return {
        alignItems: "center",
        color: "white",
        fontWeight: "500",
        fontSize: "12px",
        backgroundColor: "#000000",
        display: "inline-block",
        textAlign: "center",
        width: "fit-content",
        clipPath:
          "polygon(10% 0%, 90% 0%, 100% 20%, 100% 80%, 90% 100%, 10% 100%, 0% 80%, 0% 20%)",
        paddingLeft: "5px",
        paddingRight: "5px",
      };
    } else if (value === "Once Per Turn") {
      return {
        alignItems: "center",
        color: "white",
        fontWeight: "500",
        fontSize: "12px",
        backgroundColor: "#ed4469",
        display: "inline-block",
        textAlign: "center",
        width: "fit-content",
        paddingLeft: "6px",
        paddingRight: "6px",
        borderRadius: "0.75rem",
      };
    } else if (value === "Counter") {
      return {
        alignItems: "center",
        color: "white",
        fontWeight: "500",
        fontSize: "12px",
        backgroundColor: "#c20819",
        display: "flex",
        textAlign: "center",
        width: "fit-content",
        paddingLeft: "1px",
        paddingRight: "6px",
        borderRadius: "0.25rem",
      };
    } else if (
      value === "Slash" ||
      value === "Strike" ||
      value === "Wisdom" ||
      value === "Special" ||
      value === "Ranged" ||
      value === "Slash/Special" ||
      value === "Strike/Ranged" ||
      value === "Slash/Strike"
    ) {
      return {
        display: "flex",
        alignItems: "center",
        gap: "3px",
      };
    } else if (value === "Trigger") {
      return {
        backgroundColor: "#fee849",
        clipPath: "polygon(0 0, 100% 0%, 80% 100%, 0% 100%)",
        paddingLeft: "4px",
        paddingRight: "10px",
        paddingBottom: "2.5px",
        color: "#000000",
        fontWeight: "800",
        width: "fit-content",
      };
    } else {
      return {};
    }
  };

  // Filtrar opciones basado en búsqueda personalizada
  const filteredOptions = React.useMemo(() => {
    if (!searchValue.trim()) return options;

    const searchLower = searchValue.toLowerCase();
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(searchLower) ||
        (option.value &&
          typeof option.value === "string" &&
          option.value.toLowerCase().includes(searchLower))
    );
  }, [options, searchValue]);

  const content = (
    <Command
      shouldFilter={false}
      className="rounded-none bg-transparent font-oh-sans text-oh-ink [&_[cmdk-input-wrapper]]:border-oh-border [&_[cmdk-input-wrapper]_svg]:text-oh-subtle [&_[cmdk-input-wrapper]_svg]:opacity-100"
    >
      {isSearchable && (
        <div
          className={`flex items-center ${
            isSolid
              ? "mx-2 mb-1 mt-2 overflow-hidden rounded-oh-control border border-oh-border bg-oh-surface [&_[cmdk-input-wrapper]]:border-b-0"
              : "border-b border-oh-border px-1"
          }`}
        >
          <CommandInput
            ref={searchInputRef}
            placeholder={searchPlaceholder}
            disabled={isDisabled}
            value={searchValue}
            onValueChange={setSearchValue}
            className={`flex ${
              isSolid ? "h-10 text-sm" : "h-12 text-[15px]"
            } w-full bg-transparent py-3 text-oh-ink outline-none placeholder:text-oh-faint disabled:cursor-not-allowed disabled:opacity-50`}
          />
        </div>
      )}

      {/* 🏷️ Píldoras de elementos seleccionados */}
      {selected.length > 0 && (
        <div
          className={`${
            isSolid ? "px-3 py-2.5" : "px-3.5 py-3"
          } border-b border-oh-border bg-oh-muted/50`}
        >
          <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-oh-subtle">
            {tx("Seleccionados", "Selected")}{" "}
            <span className="font-oh-mono tabular-nums">({selected.length})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selected.map((selectedValue) => {
              const option = options.find((opt) => opt.value === selectedValue);
              return (
                <Badge
                  key={selectedValue}
                  variant="secondary"
                  className="oh-press flex cursor-pointer items-center gap-1 rounded-oh-badge border-transparent bg-oh-gold-soft px-2.5 py-1 text-xs font-semibold text-oh-gold-ink hover:bg-oh-gold-soft hover:brightness-95"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isDisabled) {
                      const newSelected = selected.filter(
                        (item) => item !== selectedValue
                      );
                      setSelected(newSelected);
                    }
                  }}
                >
                  <span className="truncate max-w-[120px]">
                    {option?.label || selectedValue}
                  </span>
                  <X className="h-3 w-3 opacity-70" />
                </Badge>
              );
            })}
          </div>
        </div>
      )}

      <CommandList>
        <CommandEmpty className="py-6 text-center text-sm text-oh-subtle">
          {tx("No se encontró ningún resultado.", "No results found.")}
        </CommandEmpty>
        <CommandGroup className="max-h-[300px] overflow-auto p-1.5 text-oh-ink">
          {filteredOptions?.map((option: Option) => {
            // Verifica si la opción está deshabilitada
            const isOptionDisabled = disabledOptions.includes(option.value);
            const isChecked = selected.includes(option.value);

            return (
              <CommandItem
                key={option.value}
                onSelect={() => {
                  // Si está deshabilitada o el multiselect está deshabilitado, no hace nada
                  if (isOptionDisabled || isDisabled) return;

                  const newSelected = selected.includes(option.value)
                    ? selected.filter((item) => item !== option.value)
                    : [...selected, option.value];

                  setSelected(newSelected);
                }}
                className={`flex min-h-[40px] items-center gap-3 rounded-oh-control px-2.5 py-2 transition-colors duration-200 data-[selected=true]:bg-oh-muted data-[selected=true]:text-oh-ink ${
                  isOptionDisabled
                    ? "opacity-45 cursor-not-allowed"
                    : "cursor-pointer hover:bg-oh-muted"
                } ${isChecked ? "font-semibold" : ""}`}
              >
                <Checkbox
                  checked={isChecked}
                  className="h-[18px] w-[18px] rounded-[5px] border-oh-border bg-oh-surface shadow-none data-[state=checked]:border-oh-primary data-[state=checked]:bg-oh-primary data-[state=checked]:text-oh-on-primary"
                  disabled={isOptionDisabled || isDisabled}
                />

                {isColor ? (
                  <div className="flex items-center gap-2 flex-1">
                    <div
                      style={{ backgroundColor: getColors(option.value) }}
                      className="h-4 w-4 rounded-full ring-1 ring-oh-border"
                    />
                    <p className={isSolid ? "text-[13px]" : "text-sm"}>
                      {option.label}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1">
                    <div
                      style={
                        getEffectsStyles(option.value) as React.CSSProperties
                      }
                    >
                      {option.value === "Counter" && (
                        <RayoIcon color="#f2e847" size="20" />
                      )}
                      {option.value === "Special" && (
                        <SpecialIcon size="20" color="#b63d88" />
                      )}
                      {option.value === "Ranged" && (
                        <RangedIcons size="20" color="#d43f42" />
                      )}
                      {option.value === "Wisdom" && (
                        <WisdomIcons size="20" color="#05a576" />
                      )}
                      {option.value === "Slash" && (
                        <SlashIcon size="20" color="#0080a5" />
                      )}
                      {option.value === "Strike" && (
                        <StrikeIcon size="20" color="#deaa08" />
                      )}
                      <span
                        className={`${isSolid ? "text-[13px]" : "text-sm"}`}
                      >
                        {option.label}
                      </span>
                    </div>
                  </div>
                )}

                {option.count !== undefined && (
                  <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                    {option.count}
                  </span>
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );

  const hasSelection = selected?.length > 0;
  const triggerTone = hasSelection
    ? "border-transparent bg-oh-primary text-oh-on-primary hover:brightness-95"
    : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30 hover:bg-oh-muted/60";

  const clearButton = hasSelection && !isDisabled && (
    <span
      onClick={(e) => {
        e.stopPropagation();
        setSelected([]);
      }}
      aria-label={tx("Quitar selección", "Clear selection")}
      className="-ml-1 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 hover:bg-oh-gold/25"
    >
      <X size={15} className="text-oh-gold-ink" />
    </span>
  );

  const countBadge = (selected?.length ?? 0) > 1 && (
    <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-oh-gold-ink px-1.5 font-oh-mono text-[11px] font-bold tabular-nums text-oh-bg">
      {selected?.length}
    </span>
  );

  if (isSolid) {
    return (
      <div className="w-full">
        <button
          ref={buttonRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(!open);
          }}
          disabled={isDisabled}
          aria-expanded={open}
          className={`oh-press group flex h-11 w-full items-center justify-between gap-2 rounded-oh-control border px-4 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold disabled:pointer-events-none disabled:opacity-45 ${triggerTone}`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {clearButton}

            <span className="truncate overflow-hidden whitespace-nowrap text-left">
              {renderSelected.charAt(0).toUpperCase() + renderSelected.slice(1)}
            </span>
            {countBadge}
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
              hasSelection ? "text-oh-gold-ink" : "text-oh-faint"
            } ${open ? "rotate-180" : ""}`}
          />
        </button>
        {open && (
          <div
            ref={dropdownRef}
            className="oh-fade relative z-[10000] mt-2 overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised shadow-oh-xs"
          >
            {content}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={isDisabled}
            className={`oh-press group inline-flex ${
              isFullWidth ? "w-full" : "w-max"
            } h-full min-h-10 items-center justify-between gap-2 rounded-oh-control border px-4 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold disabled:pointer-events-none disabled:opacity-45 ${triggerTone}`}
          >
            <div className="flex gap-2 items-center w-full">
              {clearButton}

              {/* Aplicamos restricciones de ancho al texto */}
              <span className="truncate overflow-hidden whitespace-nowrap flex-1 text-left">
                {renderSelected.charAt(0).toUpperCase() +
                  renderSelected.slice(1)}
              </span>

              {countBadge}
            </div>

            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                hasSelection ? "text-oh-gold-ink" : "text-oh-faint"
              } ${open ? "rotate-180" : ""}`}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="z-[10000] w-max min-w-[240px] max-w-[calc(100vw-24px)] overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised p-0 font-oh-sans text-oh-ink shadow-oh-pop"
          align="start"
          sideOffset={6}
          style={{ zIndex: 10000, pointerEvents: "auto" }}
        >
          {content}
        </PopoverContent>
      </Popover>
    </div>
  );
}
