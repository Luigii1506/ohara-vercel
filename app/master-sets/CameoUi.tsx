"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Piezas compartidas de Cameos (/master-sets y /master-sets/[slug]): mismas
 * pastillas, mismos números. Noir & Oro (docs/DESIGN_NOIR_ORO.md): tokens `oh-*`
 * (Marfil / Noche), pastillas en píldora, lo elegido en oro, números en mono.
 */

import { REGIONS, type PriceField } from "./cameoConstants";

export { REGIONS, type PriceField };

const DEFAULTS: Record<string, string> = { region: "US", priceField: "marketPrice", search: "" };

export const usd = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "—"
    : `$${value.toLocaleString("en-US", {
        minimumFractionDigits: value >= 1000 ? 0 : 2,
        maximumFractionDigits: value >= 1000 ? 0 : 2,
      })}`;

/** Cambia filtros de la URL (el servidor vuelve a armar la página). */
export function useUrlParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const set = (updates: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value || DEFAULTS[key] === value) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  };

  return { set, pending, query: searchParams.toString() };
}

/** Pastilla de filtro: misma en todas las vistas. Elegida = oro. */
export function Chip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "oh-press flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
        active
          ? "border-transparent bg-oh-gold-soft text-oh-gold-ink"
          : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30",
      )}
    >
      {children}
      {count !== undefined && (
        <span className={cn("font-oh-mono text-xs tabular-nums", active ? "text-oh-gold-ink/75" : "text-oh-subtle")}>{count}</span>
      )}
    </button>
  );
}

/** Fila de pastillas que se desliza en celular sin cortar el borde; en escritorio se acomodan en renglones. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="oh-scroll-x -mx-4 px-4 md:mx-0 md:overflow-visible md:px-0">
      <div className="flex w-max gap-2 md:w-auto md:flex-wrap">{children}</div>
    </div>
  );
}

/** Idioma: menú compacto (select nativo) en celular, pastillas en escritorio. */
export function RegionPicker({ region }: { region: string }) {
  const { set } = useUrlParams();
  const current = REGIONS.find((item) => item.value === region) ?? REGIONS[0];
  return (
    <>
      <label className="oh-press relative flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-oh-border bg-oh-surface pl-3.5 pr-3 text-sm font-semibold text-oh-ink focus-within:ring-2 focus-within:ring-oh-gold md:hidden">
        <Globe className="h-4 w-4 text-oh-subtle" aria-hidden />
        {current.label}
        <ChevronDown className="h-4 w-4 text-oh-subtle" aria-hidden />
        <select
          value={current.value}
          onChange={(event) => set({ region: event.target.value })}
          aria-label="Idioma de las cartas"
          className="absolute inset-0 cursor-pointer text-base opacity-0"
        >
          {REGIONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <div className="hidden min-w-0 flex-1 md:block">
        <ChipRow>
          {REGIONS.map((item) => (
            <Chip key={item.value} active={region === item.value} onClick={() => set({ region: item.value })}>
              {item.label}
            </Chip>
          ))}
        </ChipRow>
      </div>
    </>
  );
}

/** Market / Median: dos botones en píldora (nunca se mezclan: cada uno es su propio precio). */
export function PriceSegment({ value }: { value: PriceField }) {
  const { set } = useUrlParams();
  const options: { value: PriceField; label: string; hint: string }[] = [
    { value: "marketPrice", label: "Market", hint: "Market Price de TCGplayer" },
    { value: "midPrice", label: "Median", hint: "Listed Median de TCGplayer" },
  ];
  return (
    <div className="flex h-10 shrink-0 items-center gap-0.5 rounded-full bg-oh-muted p-1" role="group" aria-label="Precio">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.hint}
          onClick={() => set({ priceField: option.value })}
          aria-pressed={value === option.value}
          className={cn(
            "oh-press h-8 rounded-full px-3.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
            value === option.value ? "bg-oh-primary text-oh-on-primary shadow-oh-xs" : "text-oh-subtle hover:text-oh-ink",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Número con su etiqueta arriba (apilado, como en el resto de la app). `dark` = el número estrella, en oro. */
export function Stat({
  label,
  value,
  tone = "default",
  className = "",
}: {
  label: string;
  value: React.ReactNode;
  tone?: "default" | "dark" | "good";
  className?: string;
}) {
  const box =
    tone === "dark"
      ? "border-transparent bg-oh-gold-soft"
      : tone === "good"
        ? "border-transparent bg-oh-ok-soft"
        : "border-oh-border bg-oh-surface shadow-oh-xs";
  const muted = tone === "dark" ? "text-oh-gold-ink/80" : tone === "good" ? "text-oh-ok" : "text-oh-subtle";
  const ink = tone === "dark" ? "text-oh-gold-ink" : tone === "good" ? "text-oh-ok" : "text-oh-ink";
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 rounded-2xl border px-3.5 py-3", box, className)}>
      <span className={cn("text-[11px] font-semibold uppercase tracking-[0.14em]", muted)}>{label}</span>
      <span className={cn("truncate font-oh-mono text-xl font-semibold tabular-nums md:text-2xl", ink)}>{value}</span>
    </div>
  );
}

/** Barra de «cuántas tengo» (oro). */
export function Progress({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div
      className={cn("h-1.5 overflow-hidden rounded-full bg-oh-muted", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.max(0, Math.min(100, value)))}
    >
      <div
        className="h-full rounded-full bg-oh-gold transition-[width] duration-500 ease-oh"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}
