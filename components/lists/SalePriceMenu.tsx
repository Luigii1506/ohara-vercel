"use client";

import { useState } from "react";
import { Check, ChevronDown, Settings2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";

/** Menú del admin para elegir el precio de venta de la carpeta (Median / Market / Blend). */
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
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          className={`h-9 gap-1.5 px-2.5 text-xs font-semibold ${className}`}
          title="Solo admin: precio de venta de la carpeta"
        >
          <Tag className="h-3.5 w-3.5" />
          {label}
          <ChevronDown className="h-3.5 w-3.5 opacity-70" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1.5">
        <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {isOwner ? "Vender a" : "Ver con (solo tu pantalla)"}
        </p>
        {PRICE_SOURCES.map((source) => (
          <button
            key={source.value}
            type="button"
            onClick={() => {
              onPick(source.value);
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm text-slate-800 hover:bg-slate-100"
          >
            {source.label}
            {active === source.value ? <Check className="h-4 w-4 text-sky-600" /> : null}
          </button>
        ))}
        <div className="my-1 h-px bg-slate-100" />
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onOpenSettings();
          }}
          className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
        >
          <Settings2 className="h-4 w-4 text-slate-500" />
          Calcular Blend y precio mínimo…
        </button>
      </PopoverContent>
    </Popover>
  );
}
