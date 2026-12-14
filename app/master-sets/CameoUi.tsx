"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown, Globe } from "lucide-react";

/**
 * Piezas compartidas de Cameos (/master-sets y /master-sets/[slug]): mismas
 * pastillas, mismos números, mismo tono que el resto de Ohara (crema + negro).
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

/** Pastilla de filtro: misma en todas las vistas. */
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
      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-[0.97] ${
        active
          ? "bg-neutral-950 text-white shadow-sm"
          : "bg-white text-neutral-600 ring-1 ring-black/[0.07] hover:text-neutral-950"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={`tabular-nums ${active ? "text-white/55" : "text-neutral-400"}`}>{count}</span>
      )}
    </button>
  );
}

/** Fila de pastillas que se desliza en celular sin cortar el borde. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
      <div className="flex w-max gap-1.5">{children}</div>
    </div>
  );
}

/** Idioma: pastillas en escritorio, menú compacto en celular. */
export function RegionPicker({ region }: { region: string }) {
  const { set } = useUrlParams();
  const current = REGIONS.find((item) => item.value === region) ?? REGIONS[0];
  return (
    <>
      <label className="relative flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white pl-3 pr-2.5 text-[13px] font-semibold text-neutral-800 ring-1 ring-black/[0.07] md:hidden">
        <Globe className="h-3.5 w-3.5 text-neutral-400" />
        {current.label}
        <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
        <select
          value={current.value}
          onChange={(event) => set({ region: event.target.value })}
          aria-label="Idioma de las cartas"
          className="absolute inset-0 cursor-pointer opacity-0"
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

/** Market / Median: dos botones, sin switch. */
export function PriceSegment({ value }: { value: PriceField }) {
  const { set } = useUrlParams();
  const options: { value: PriceField; label: string; hint: string }[] = [
    { value: "marketPrice", label: "Market", hint: "Market Price de TCGplayer" },
    { value: "midPrice", label: "Median", hint: "Listed Median de TCGplayer" },
  ];
  return (
    <div className="flex h-9 shrink-0 items-center rounded-full bg-white p-1 ring-1 ring-black/[0.07]">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.hint}
          onClick={() => set({ priceField: option.value })}
          aria-pressed={value === option.value}
          className={`h-7 rounded-full px-3 text-xs font-semibold transition ${
            value === option.value ? "bg-neutral-950 text-white" : "text-neutral-500 hover:text-neutral-950"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Número con su etiqueta arriba (apilado, como en el resto de la app). */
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
      ? "bg-neutral-950 text-white"
      : tone === "good"
        ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600/10"
        : "bg-white text-neutral-950 ring-1 ring-black/[0.06]";
  const muted = tone === "dark" ? "text-white/55" : tone === "good" ? "text-emerald-700/70" : "text-neutral-500";
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 rounded-2xl px-3.5 py-3 ${box} ${className}`}>
      <span className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${muted}`}>{label}</span>
      <span className="truncate text-xl font-black tabular-nums tracking-tight md:text-2xl">{value}</span>
    </div>
  );
}

/** Barra de «cuántas tengo». */
export function Progress({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-black/[0.06] ${className}`}>
      <div
        className="h-full rounded-full bg-emerald-500 transition-[width] duration-500"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}
