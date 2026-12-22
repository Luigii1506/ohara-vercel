"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { BadgeDollarSign, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { Chip as OhChip, FilterChoice, FilterSection, StatCard, type ActiveFilterChip } from "@/components/oh";

/**
 * Piezas compartidas de Cameos (/master-sets y /master-sets/[slug]): mismas
 * pastillas, mismos números. Todo sale de `@/components/oh` (las piezas de toda la web).
 */

import { REGIONS, regionLabel, type PriceField } from "./cameoConstants";
import { useI18n } from "@/components/i18n/I18nProvider";

export { REGIONS, regionLabel, type PriceField };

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

/** Pastilla de filtro = la `Chip` de toda la web (con su número). */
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
    <OhChip active={active} onClick={onClick} count={count}>
      {children}
    </OhChip>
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

/** Idioma y precio de Cameos: secciones del panel de filtros estándar (`FilterPanel`), en lista y en detalle. */
export function CameoFilterSections({ region, priceField }: { region: string; priceField: PriceField }) {
  const { set } = useUrlParams();
  const { tx, lang } = useI18n();
  return (
    <>
      <FilterSection icon={<Globe className="h-4 w-4" />} label={tx("Idioma de las cartas", "Card language")}>
        <FilterChoice
          options={REGIONS.map((item) => ({ value: item.value, label: lang === "en" ? item.labelEn : item.label }))}
          value={region}
          onChange={(value) => set({ region: value })}
        />
      </FilterSection>
      <FilterSection icon={<BadgeDollarSign className="h-4 w-4" />} label={tx("Precio", "Price")}>
        <FilterChoice
          options={[
            { value: "marketPrice", label: "Market Price" },
            { value: "midPrice", label: "Listed Median" },
          ]}
          value={priceField}
          onChange={(value) => set({ priceField: value })}
        />
      </FilterSection>
    </>
  );
}

/** Pastillas de lo filtrado (idioma ≠ inglés, precio ≠ Market) para `ActiveFilterChips`. */
export function useCameoChips(region: string, priceField: PriceField): ActiveFilterChip[] {
  const { set } = useUrlParams();
  const { lang } = useI18n();
  const chips: ActiveFilterChip[] = [];
  if (region !== "US") {
    chips.push({
      key: "region",
      label: regionLabel(region, lang),
      onRemove: () => set({ region: "US" }),
    });
  }
  if (priceField !== "marketPrice") {
    chips.push({ key: "price", label: "Listed Median", onRemove: () => set({ priceField: "marketPrice" }) });
  }
  return chips;
}

/** Número con su etiqueta arriba = el `StatCard` de toda la web. `dark` = el número estrella, en oro. */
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
  return <StatCard label={label} value={value} tone={tone === "dark" ? "gold" : tone} className={className} />;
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
