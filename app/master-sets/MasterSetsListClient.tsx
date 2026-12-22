"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { ActiveFilterChips, EmptyState, FilterPanel, PageBand, SearchFilterBar } from "@/components/oh";
import { cn } from "@/lib/utils";
import type { MasterSetSummary, MasterSetSummariesPage } from "@/lib/master-sets/query";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { CameoFilterSections, Progress, usd, useCameoChips, useUrlParams, type PriceField } from "./CameoUi";
import { useI18n } from "@/components/i18n/I18nProvider";

type Props = {
  initialPage: MasterSetSummariesPage;
  search: string;
  region: string;
  priceField: PriceField;
  signedIn: boolean;
};

const PAGE_SIZE = 24;

/**
 * /master-sets (Cameos). Vitrina: banda azul marino (`PageBand`), la barra estándar buscador + Filtros (idioma y
 * precio en el panel de toda la web) y las tarjetas (2 columnas en celular, 4–6 en escritorio).
 */

export default function MasterSetsListClient({ initialPage, search, region, priceField, signedIn }: Props) {
  const { set, pending } = useUrlParams();
  const { tx, lang } = useI18n();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const chips = useCameoChips(region, priceField);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);


  const queryKey = useMemo(() => ["master-sets", { search, region }] as const, [search, region]);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, error } = useInfiniteQuery<
    MasterSetSummariesPage,
    Error,
    { pages: MasterSetSummariesPage[]; pageParams: (number | null)[] },
    typeof queryKey,
    number | null
  >({
    queryKey,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      params.set("region", region);
      params.set("variantMode", "all");
      params.set("limit", String(PAGE_SIZE));
      if (pageParam) params.set("cursor", String(pageParam));
      const response = await fetch(`/api/master-sets?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(tx("No se pudieron cargar más personajes", "Couldn't load more characters"));
      return response.json();
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: null,
    initialData: { pages: [initialPage], pageParams: [null] },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) fetchNextPage();
      },
      { rootMargin: "600px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const items = data?.pages.flatMap((page) => page.items) ?? initialPage.items;
  const detailQuery = new URLSearchParams();
  if (region !== "US") detailQuery.set("region", region);
  if (priceField !== "marketPrice") detailQuery.set("priceField", priceField);
  const suffix = detailQuery.toString() ? `?${detailQuery.toString()}` : "";

  return (
    <div className="w-full font-oh-sans text-oh-ink">
      <PageBand
        title="Cameos"
        description={tx(
          "Todas las cartas donde aparece cada personaje: sus cartas, sus cameos en el arte y cuánto vale juntarlas.",
          "Every card where each character appears: their own cards, their cameos in the art and what it costs to collect them all."
        )}
      />
      <div className="mx-auto flex w-full max-w-7xl flex-col px-4 pb-24 md:px-8">
      {/* Buscador + Filtros (la barra de toda la web) y lo filtrado; se queda arriba al bajar. Fondo sólido. */}
      <div className="sticky top-0 z-20 -mx-4 oh-sticky-bar flex flex-col gap-3 bg-oh-bg px-4 py-3 md:-mx-8 md:px-8">
        <SearchFilterBar
          value={search}
          onChange={(value) => set({ search: value.trim() })}
          debounceMs={300}
          placeholder={tx("Busca un personaje…", "Search a character…")}
          count={chips.length}
          onOpenFilters={() => setFiltersOpen(true)}
          className="md:max-w-xl"
        />
        <ActiveFilterChips chips={chips} onClearAll={() => set({ region: "US", priceField: "marketPrice" })} />
      </div>
      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        canClear={chips.length > 0}
        onClear={() => set({ region: "US", priceField: "marketPrice" })}
        applyLabel={tx("Ver personajes", "Show characters")}
      >
        <CameoFilterSections region={region} priceField={priceField} />
      </FilterPanel>

      {error ? (
        <p className="mt-4 rounded-oh-card bg-oh-live-soft px-4 py-3 text-sm font-semibold text-oh-live">{error.message}</p>
      ) : null}

      {items.length === 0 ? (
        <div className="mt-6 rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs">
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title={
              search
                ? tx(`Nadie se llama «${search}»`, `No one is named “${search}”`)
                : tx("Sin personajes", "No characters")
            }
            description={tx("Prueba con otro nombre o cambia el idioma.", "Try another name or change the language.")}
          />
        </div>
      ) : (
        <ul
          className={cn(
            "mt-4 grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 md:mt-6 md:grid-cols-4 md:gap-5 lg:grid-cols-5 xl:grid-cols-6",
            pending && "opacity-60",
          )}
        >
          {items.map((item, index) => (
            <li key={item.id} className="oh-rise" style={{ "--i": index % PAGE_SIZE } as CSSProperties}>
              <CharacterTile
                item={item}
                href={`/master-sets/${item.slug}${suffix}`}
                priceField={priceField}
                signedIn={signedIn}
                eager={index < 6}
              />
            </li>
          ))}
          {isFetchingNextPage &&
            Array.from({ length: 4 }, (_, i) => <li key={`s${i}`} className="oh-skeleton aspect-[4/5] rounded-oh-card" aria-hidden />)}
        </ul>
      )}

      <div ref={loadMoreRef} className="h-8" />
      {!hasNextPage && items.length > 0 && (
        <p className="text-center text-xs text-oh-subtle">
          <span className="font-oh-mono tabular-nums">{items.length}</span>{" "}
          {lang === "en" ? `character${items.length === 1 ? "" : "s"}` : `personaje${items.length === 1 ? "" : "s"}`}
        </p>
      )}
      </div>
    </div>
  );
}

/** Las 3 cartas más caras en abanico. */
function Fan({ srcs, name, eager }: { srcs: string[]; name: string; eager: boolean }) {
  const layout =
    srcs.length >= 3
      ? ["-translate-x-[62%] -rotate-[9deg]", "translate-x-[62%] rotate-[9deg]", "z-10 -translate-y-[3%]"]
      : srcs.length === 2
        ? ["-translate-x-[34%] -rotate-[6deg]", "z-10 translate-x-[34%] rotate-[6deg]"]
        : ["z-10"];
  // La más cara al centro y al frente.
  const ordered = srcs.length >= 3 ? [srcs[1], srcs[2], srcs[0]] : srcs;
  return (
    <div className="relative aspect-[5/4] overflow-hidden bg-oh-muted">
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(70%_80%_at_50%_100%,rgb(var(--oh-gold)/0.28)_0%,transparent_70%)]"
      />
      {ordered.map((src, i) => (
        <span
          key={`${src}-${i}`}
          className={`absolute left-1/2 top-[13%] w-[44%] -ml-[22%] transition-transform duration-300 ease-oh ${layout[i]}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getOptimizedImageUrl(src, "small")}
            onError={(event) => {
              if (event.currentTarget.src !== src) event.currentTarget.src = src;
            }}
            alt={i === ordered.length - 1 ? name : ""}
            loading={eager ? "eager" : "lazy"}
            className="aspect-[5/7] w-full rounded-[6%] bg-oh-surface object-cover shadow-oh-card ring-1 ring-oh-ink/10"
          />
        </span>
      ))}
    </div>
  );
}

function CharacterTile({
  item,
  href,
  priceField,
  signedIn,
  eager,
}: {
  item: MasterSetSummary;
  href: string;
  priceField: PriceField;
  signedIn: boolean;
  eager: boolean;
}) {
  const { tx, lang } = useI18n();
  const total = priceField === "midPrice" ? item.totalMidValue : item.totalMarketValue;
  return (
    <Link
      href={href}
      className="oh-press oh-lift group flex h-full flex-col overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
    >
      <Fan srcs={item.previewSrcs} name={item.name} eager={eager} />
      <div className="flex flex-1 flex-col gap-1 p-3 md:p-4">
        <b className="truncate text-[15px] font-semibold leading-tight text-oh-ink md:text-base">{item.name}</b>
        <span className="truncate text-xs text-oh-subtle">
          <span className="font-oh-mono tabular-nums">{item.totalCards}</span>{" "}
          {lang === "en" ? `card${item.totalCards === 1 ? "" : "s"}` : `carta${item.totalCards === 1 ? "" : "s"}`}
          {item.cameoCount > 0 ? (
            <>
              {" · "}
              <span className="font-oh-mono tabular-nums">{item.cameoCount}</span> cameo{item.cameoCount === 1 ? "" : "s"}
            </>
          ) : null}
        </span>
        <div className="mt-auto flex flex-col gap-1.5 pt-1.5">
          <span className="font-oh-mono text-base font-semibold tabular-nums text-oh-gold-ink">{usd(total)}</span>
          {signedIn && (
            <div className="flex flex-col gap-1">
              <Progress value={item.completionPercent} />
              <span className="text-[11px] text-oh-subtle">
                {tx("Tienes", "You have")} <span className="font-oh-mono tabular-nums text-oh-ink">{item.ownedCards}</span>{" "}
                {tx("de", "of")} <span className="font-oh-mono tabular-nums">{item.totalCards}</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
