"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Loader2, Search, X } from "lucide-react";
import type { MasterSetSummary, MasterSetSummariesPage } from "@/lib/master-sets/query";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { PriceSegment, Progress, RegionPicker, usd, useUrlParams, type PriceField } from "./CameoUi";

type Props = {
  initialPage: MasterSetSummariesPage;
  search: string;
  region: string;
  priceField: PriceField;
  signedIn: boolean;
};

const PAGE_SIZE = 24;

export default function MasterSetsListClient({ initialPage, search, region, priceField, signedIn }: Props) {
  const { set, pending } = useUrlParams();
  const [searchValue, setSearchValue] = useState(search);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // Buscar mientras escribe (sin botón).
  useEffect(() => {
    const next = searchValue.trim();
    if (next === search) return;
    const timer = setTimeout(() => set({ search: next }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue]);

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
      if (!response.ok) throw new Error("No se pudieron cargar más personajes");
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
    <div className="mx-auto flex w-full max-w-7xl flex-col px-4 pb-24 pt-5 md:px-6 md:pt-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-[28px] font-black leading-none tracking-tight text-neutral-950 md:text-4xl">Cameos</h1>
        <p className="max-w-xl text-sm text-neutral-500 md:text-[15px]">
          Todas las cartas donde aparece cada personaje: sus cartas, sus cameos en el arte y cuánto vale juntarlas.
        </p>
      </header>

      {/* Buscador y filtros: se quedan arriba al bajar */}
      <div className="sticky top-0 z-20 -mx-4 mt-4 flex flex-col gap-2.5 bg-[#f0ecdc]/90 px-4 py-3 backdrop-blur-md md:-mx-6 md:flex-row md:items-center md:px-6">
        <label className="flex h-11 min-w-0 items-center gap-2.5 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-black/[0.07] focus-within:ring-2 focus-within:ring-neutral-950 md:w-80 md:shrink-0">
          {pending ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-neutral-400" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-neutral-400" />
          )}
          <input
            type="search"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Busca un personaje…"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-neutral-950 outline-none placeholder:text-neutral-400 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchValue && (
            <button type="button" onClick={() => setSearchValue("")} aria-label="Borrar búsqueda" className="text-neutral-400">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        <div className="flex min-w-0 items-center justify-between gap-2 md:flex-1">
          <RegionPicker region={region} />
          <PriceSegment value={priceField} />
        </div>
      </div>

      {error ? (
        <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">{error.message}</p>
      ) : null}

      {items.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-1 rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-black/[0.06]">
          <b className="text-neutral-950">{search ? `Nadie se llama “${search}”` : "Sin personajes"}</b>
          <span className="text-sm text-neutral-500">Prueba con otro nombre o cambia el idioma.</span>
        </div>
      ) : (
        <ul
          className={`mt-2 grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 md:gap-4 lg:grid-cols-4 xl:grid-cols-5 ${
            pending ? "opacity-60" : ""
          }`}
        >
          {items.map((item, index) => (
            <li key={item.id}>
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
            Array.from({ length: 4 }, (_, i) => (
              <li key={`s${i}`} className="aspect-[4/5] animate-pulse rounded-3xl bg-white/60" />
            ))}
        </ul>
      )}

      <div ref={loadMoreRef} className="h-8" />
      {!hasNextPage && items.length > 0 && (
        <p className="text-center text-xs text-neutral-400">
          {items.length} personaje{items.length === 1 ? "" : "s"}
        </p>
      )}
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
    <div className="relative aspect-[5/4] overflow-hidden bg-[radial-gradient(120%_90%_at_50%_100%,#3a3a3a_0%,#0a0a0a_70%)]">
      {ordered.map((src, i) => (
        <span
          key={`${src}-${i}`}
          className={`absolute left-1/2 top-[13%] w-[44%] -ml-[22%] transition-transform duration-300 ease-out ${layout[i]}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getOptimizedImageUrl(src, "small")}
            onError={(event) => {
              if (event.currentTarget.src !== src) event.currentTarget.src = src;
            }}
            alt={i === ordered.length - 1 ? name : ""}
            loading={eager ? "eager" : "lazy"}
            className="aspect-[5/7] w-full rounded-[6%] object-cover shadow-[0_8px_24px_rgba(0,0,0,0.55)] ring-1 ring-white/10"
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
  const total = priceField === "midPrice" ? item.totalMidValue : item.totalMarketValue;
  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/[0.06] transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]"
    >
      <Fan srcs={item.previewSrcs} name={item.name} eager={eager} />
      <div className="flex flex-1 flex-col gap-1.5 p-3 md:p-3.5">
        <b className="truncate text-[15px] leading-tight text-neutral-950 md:text-base">{item.name}</b>
        <span className="truncate text-xs text-neutral-500">
          {item.totalCards} carta{item.totalCards === 1 ? "" : "s"}
          {item.cameoCount > 0 ? ` · ${item.cameoCount} cameo${item.cameoCount === 1 ? "" : "s"}` : ""}
        </span>
        <div className="mt-auto flex flex-col gap-1.5 pt-1">
          <span className="text-base font-black tabular-nums tracking-tight text-neutral-950">{usd(total)}</span>
          {signedIn && (
            <div className="flex flex-col gap-1">
              <Progress value={item.completionPercent} />
              <span className="text-[11px] font-medium tabular-nums text-neutral-500">
                Tienes {item.ownedCards} de {item.totalCards}
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
