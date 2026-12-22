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
import { useI18n } from "@/components/i18n/I18nProvider";

export interface Option {
  value: string;
  label: string;
  count?: number; // Opcional, en caso de que quieras mostrar un contador
  description?: string;
}

interface SingleSelectProps {
  /** Lista de opciones disponibles */
  options: Option[];
  /** Valor seleccionado actualmente. Null/undefined si no hay nada seleccionado */
  selected: string | null;
  /** Función para actualizar el valor seleccionado */
  setSelected: (selected: string) => void;
  /** Texto a mostrar en el botón cuando no hay nada seleccionado */
  buttonLabel?: string;
  /** Placeholder del buscador */
  searchPlaceholder?: string;
  /** Función opcional para personalizar la forma en que se muestra la selección */
  displaySelectedAs?: (selected: string) => string;
  /** Mostrar un círculo (o cuadrado) de color si la opción es un color */
  isColor?: boolean;
  /** Si se puede buscar en la lista de opciones */
  isSearchable?: boolean;
  isSolid?: boolean;
  isFullWidth?: boolean;
  isDisabled?: boolean;
}

export default function SingleSelect({
  options,
  selected,
  setSelected,
  buttonLabel: buttonLabelProp,
  searchPlaceholder: searchPlaceholderProp,
  displaySelectedAs,
  isColor = false,
  isSearchable = false,
  isSolid = false,
  isFullWidth = false,
  isDisabled = false,
}: SingleSelectProps): JSX.Element {
  const { tx } = useI18n();
  const buttonLabel = buttonLabelProp ?? tx("Elegir", "Select");
  const searchPlaceholder = searchPlaceholderProp ?? tx("Buscar…", "Search...");
  const [open, setOpen] = React.useState<boolean>(false);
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
  }, [open, isSearchable]);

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
      // Mark that a SingleSelect is open globally
      document.documentElement.setAttribute("data-singleselect-open", "true");
    } else {
      // Remove the marker when closed
      document.documentElement.removeAttribute("data-singleselect-open");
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
        document.documentElement.removeAttribute("data-singleselect-open");
      }
    };

    // Add event listener with capture=true for higher priority
    document.addEventListener("keydown", handleEscapeKey, true);

    return () => {
      document.removeEventListener("keydown", handleEscapeKey, true);
      // Cleanup marker on unmount
      document.documentElement.removeAttribute("data-singleselect-open");
    };
  }, [open]);

  // Función para mostrar el texto en el botón según el valor seleccionado
  const selectedOption = options.find((option) => option.value === selected);

  const renderSelected =
    displaySelectedAs?.(selected ?? "") ??
    (selectedOption ? selectedOption.label : buttonLabel);

  const triggerTone = selected
    ? "border-transparent bg-oh-primary text-oh-on-primary hover:brightness-95"
    : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30 hover:bg-oh-muted/60";

  const clearButton = selected && (
    <span
      onClick={(e) => {
        e.stopPropagation(); // Evita que se active el toggle / se abra el popover
        setSelected("");
      }}
      aria-label={tx("Quitar selección", "Clear selection")}
      className="-ml-1 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 hover:bg-oh-gold/25"
    >
      <X size={15} className="text-oh-gold-ink" />
    </span>
  );

  const triggerLabel = (
    <div className="flex min-w-0 flex-col text-left">
      <span className="truncate">
        {renderSelected
          ? renderSelected.charAt(0).toUpperCase() + renderSelected.slice(1)
          : buttonLabel}
      </span>
      {selectedOption?.description && (
        <span className="truncate text-xs font-normal text-oh-subtle">
          {selectedOption.description}
        </span>
      )}
    </div>
  );

  const chevron = (
    <ChevronDown
      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
        selected ? "text-oh-gold-ink" : "text-oh-faint"
      } ${open ? "rotate-180" : ""}`}
    />
  );

  const renderOptions = (compact: boolean) => (
    <Command className="rounded-none bg-transparent font-oh-sans text-oh-ink [&_[cmdk-input-wrapper]]:border-oh-border [&_[cmdk-input-wrapper]_svg]:text-oh-subtle [&_[cmdk-input-wrapper]_svg]:opacity-100">
      {isSearchable && (
        <div className="flex items-center border-b border-oh-border px-1">
          <CommandInput
            ref={searchInputRef}
            placeholder={searchPlaceholder}
            className="flex h-12 w-full bg-transparent py-3 text-[15px] text-oh-ink outline-none placeholder:text-oh-faint disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
      )}
      <CommandList>
        <CommandEmpty className="py-6 text-center text-sm text-oh-subtle">
          {tx("No se encontró ningún resultado.", "No results found.")}
        </CommandEmpty>
        <CommandGroup className="max-h-[300px] overflow-auto p-1.5 text-oh-ink">
          {options.map((option) => {
            const isChecked = selected === option.value;
            return (
              <CommandItem
                key={option.value}
                onSelect={() => {
                  // Si la opción ya está seleccionada, se deselecciona
                  if (selected === option.value) {
                    setSelected("");
                  } else {
                    setSelected(option.value);
                  }
                  // Se cierra tras la selección/deselección
                  setOpen(false);
                }}
                className={`flex min-h-[40px] cursor-pointer items-center gap-3 rounded-oh-control px-2.5 py-2 transition-colors duration-200 hover:bg-oh-muted data-[selected=true]:bg-oh-muted data-[selected=true]:text-oh-ink ${
                  isChecked ? "font-semibold" : ""
                }`}
              >
                <Checkbox
                  checked={isChecked}
                  className="h-[18px] w-[18px] rounded-[5px] border-oh-border bg-oh-surface shadow-none data-[state=checked]:border-oh-primary data-[state=checked]:bg-oh-primary data-[state=checked]:text-oh-on-primary"
                />
                {isColor ? (
                  <div className="flex items-center gap-2 flex-1">
                    <div
                      style={{ backgroundColor: option.value }}
                      className="h-4 w-4 rounded-full ring-1 ring-oh-border"
                    />
                    <p className={compact ? "text-[13px]" : "text-sm"}>
                      {option.label}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1">
                    <p className={compact ? "text-[13px]" : "text-sm"}>
                      {option.label}
                    </p>
                    {option.description && (
                      <p className="text-xs font-normal text-oh-subtle">
                        {option.description}
                      </p>
                    )}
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

  if (isSolid) {
    return (
      <div className="w-full">
        <button
          ref={buttonRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isDisabled) return;
            setOpen(!open);
          }}
          disabled={isDisabled}
          aria-expanded={open}
          className={`oh-press group flex min-h-11 w-full items-center justify-between gap-2 rounded-oh-control border px-4 py-1.5 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold disabled:pointer-events-none disabled:opacity-45 ${triggerTone}`}
        >
          <div className="flex min-w-0 items-center gap-2 truncate">
            {clearButton}
            {triggerLabel}
          </div>
          {chevron}
        </button>
        {open && !isDisabled && (
          <div
            ref={dropdownRef}
            className="oh-fade mt-2 overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised shadow-oh-xs"
          >
            {renderOptions(true)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="">
      <Popover
        open={open}
        onOpenChange={(open) => {
          if (!isDisabled) setOpen(open);
        }}
      >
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
            <div className="flex min-w-0 items-center gap-2 truncate">
              {clearButton}
              {triggerLabel}
            </div>
            {chevron}
          </button>
        </PopoverTrigger>

        <PopoverContent
          className="w-max min-w-[220px] max-w-[calc(100vw-24px)] overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised p-0 font-oh-sans text-oh-ink shadow-oh-pop"
          align="start"
          sideOffset={6}
        >
          {renderOptions(false)}
        </PopoverContent>
      </Popover>
    </div>
  );
}
