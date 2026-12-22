"use client";

import { Check, ChevronDown, Settings2, Tag } from "lucide-react";
import { ActionMenu, type ActionItem } from "@/components/oh";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";

/**
 * Menú del admin para elegir el precio de venta de la carpeta (Median / Market / Blend).
 * Noir & Oro: hoja de acciones en celular, menú desplegable en escritorio (ActionMenu).
 */
export function SalePriceMenu({
  label,
  active,
  isOwner,
  onPick,
  onOpenSettings,
  className = "",
}: {
  label: string;
  active: ListPriceSource;
  isOwner: boolean;
  onPick: (source: ListPriceSource) => void;
  onOpenSettings: () => void;
  className?: string;
}) {
  const { tx } = useI18n();
  const items: ActionItem[] = [
    ...PRICE_SOURCES.map<ActionItem>((source) => ({
      label: source.label,
      icon:
        active === source.value ? (
          <Check className="h-4 w-4 text-oh-gold-ink" aria-hidden />
        ) : (
          <span className="h-4 w-4" aria-hidden />
        ),
      // Sin título en el desplegable de escritorio: a quien no es el dueño se le recuerda aquí.
      hint: isOwner ? undefined : tx("Ver con (solo tu pantalla)", "View with (your screen only)"),
      onSelect: () => onPick(source.value),
    })),
    {
      label: tx("Calcular Blend y precio mínimo…", "Calculate Blend and minimum price…"),
      icon: <Settings2 className="h-4 w-4" aria-hidden />,
      onSelect: onOpenSettings,
    },
  ];

  return (
    <ActionMenu
      title={isOwner ? tx("Vender a", "Sell at") : tx("Ver con (solo tu pantalla)", "View with (your screen only)")}
      items={items}
      trigger={
        <button
          type="button"
          title={tx("Solo admin: precio de venta de la carpeta", "Admin only: folder sale price")}
          className={cn(
            "oh-press inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-oh-control border border-oh-border bg-oh-surface px-3.5 text-[13px] font-semibold text-oh-ink outline-none hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold",
            className,
          )}
        >
          <Tag className="h-3.5 w-3.5 text-oh-gold-ink" aria-hidden />
          <span className="font-oh-mono text-xs">{label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-oh-subtle" aria-hidden />
        </button>
      }
    />
  );
}
