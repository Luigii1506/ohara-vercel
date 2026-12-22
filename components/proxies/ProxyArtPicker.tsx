"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Minus, Plus, Trash2 } from "lucide-react";
import type { CardWithCollectionData, DeckCard } from "@/types";
import { cn } from "@/lib/utils";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { Button, IconButton, ResponsiveModal, Skeleton, useIsDesktop } from "@/components/oh";
import { fetchCardsByCodes, versionLabel, versionsOf } from "@/lib/proxies/cards";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * «Elige el arte» (dueño 2026-12-22, idea de proxxied): tocar una carta de tu hoja abre TODAS sus versiones (normal,
 * alternas, manga, SP…). Tocar una la cambia al instante y conserva las copias. Con ← → (o los botones de abajo)
 * pasas a la siguiente carta de tu hoja sin cerrar.
 */
export function ProxyArtPicker({
  open,
  onOpenChange,
  proxies,
  cardId,
  onCardIdChange,
  region,
  onSwap,
  onQuantityChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proxies: DeckCard[];
  /** La carta de la hoja que se está viendo. */
  cardId: number | null;
  onCardIdChange: (cardId: number) => void;
  region?: string | null;
  /** Cambiar esa carta por otra versión (se queda con sus copias). */
  onSwap: (fromCardId: number, base: CardWithCollectionData, version: CardWithCollectionData) => void;
  onQuantityChange: (cardId: number, quantity: number) => void;
}) {
  const desktop = useIsDesktop();
  const { tx } = useI18n();
  const index = proxies.findIndex((proxy) => proxy.cardId === cardId);
  const proxy = index >= 0 ? proxies[index] : null;
  const code = proxy?.code ?? "";

  const { data: base, isLoading, isError } = useQuery({
    queryKey: ["proxy-versions", code.toUpperCase(), region ?? ""],
    queryFn: async () => (await fetchCardsByCodes([code], region)).get(code.toUpperCase()) ?? null,
    enabled: open && Boolean(code),
    staleTime: 1000 * 60 * 30,
  });
  const versions = base ? versionsOf(base) : [];
  // Copias de cada versión que ya está en la hoja.
  const inSheet = new Map(proxies.map((item) => [item.cardId, item.quantity]));

  // Al abrir, las versiones de TODA la hoja en una sola consulta: pasar de carta en carta es instantáneo.
  const queryClient = useQueryClient();
  const sheetCodes = Array.from(new Set(proxies.map((item) => item.code.toUpperCase()))).sort().join(",");
  useEffect(() => {
    if (!open || !sheetCodes) return;
    const missing = sheetCodes
      .split(",")
      .filter((item) => queryClient.getQueryData(["proxy-versions", item, region ?? ""]) === undefined);
    if (missing.length < 2) return;
    let cancelled = false;
    fetchCardsByCodes(missing, region)
      .then((found) => {
        if (cancelled) return;
        for (const item of missing) {
          queryClient.setQueryData(["proxy-versions", item, region ?? ""], found.get(item) ?? null);
        }
      })
      .catch(() => {
        /* cada carta lo vuelve a pedir sola */
      });
    return () => {
      cancelled = true;
    };
  }, [open, sheetCodes, region, queryClient]);

  const go = (delta: number) => {
    if (!proxies.length) return;
    const next = proxies[(Math.max(0, index) + delta + proxies.length) % proxies.length];
    if (next) onCardIdChange(next.cardId);
  };

  // ← → cambian de carta (como pasar páginas), salvo si estás escribiendo.
  useEffect(() => {
    if (!open || proxies.length < 2) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, proxies]);

  // Si la carta desaparece (la quitaste), se cierra.
  useEffect(() => {
    if (open && !proxy) onOpenChange(false);
  }, [open, proxy, onOpenChange]);

  if (!proxy) return null;

  const current = versions.find((version) => Number(version.id) === proxy.cardId) ?? null;

  const footer = (
    <div className="flex items-center gap-2">
      <IconButton aria-label={tx("Carta anterior", "Previous card")} onClick={() => go(-1)} disabled={proxies.length < 2}>
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </IconButton>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
        <div className="flex items-center gap-0.5 rounded-oh-control border border-oh-border-strong bg-oh-surface p-0.5">
          <button
            type="button"
            onClick={() => onQuantityChange(proxy.cardId, proxy.quantity - 1)}
            aria-label={
              proxy.quantity <= 1
                ? tx(`Quitar ${proxy.name}`, `Remove ${proxy.name}`)
                : tx(`Una copia menos de ${proxy.name}`, `One less copy of ${proxy.name}`)
            }
            className="oh-press flex h-10 w-10 items-center justify-center rounded-md text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
          >
            {proxy.quantity <= 1 ? <Trash2 className="h-4 w-4" aria-hidden /> : <Minus className="h-4 w-4" aria-hidden />}
          </button>
          <span aria-live="polite" className="min-w-[4.5rem] text-center text-sm font-bold tabular-nums text-oh-ink">
            {tx(
              `${proxy.quantity} ${proxy.quantity === 1 ? "copia" : "copias"}`,
              `${proxy.quantity} ${proxy.quantity === 1 ? "copy" : "copies"}`,
            )}
          </span>
          <button
            type="button"
            onClick={() => onQuantityChange(proxy.cardId, proxy.quantity + 1)}
            aria-label={tx(`Una copia más de ${proxy.name}`, `One more copy of ${proxy.name}`)}
            className="oh-press flex h-10 w-10 items-center justify-center rounded-md text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
          >
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <IconButton aria-label={tx("Carta siguiente", "Next card")} onClick={() => go(1)} disabled={proxies.length < 2}>
        <ChevronRight className="h-5 w-5" aria-hidden />
      </IconButton>
      <Button onClick={() => onOpenChange(false)} className="hidden md:inline-flex">
        {tx("Listo", "Done")}
      </Button>
    </div>
  );

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      fullOnMobile
      title={proxy.name}
      description={
        <span className="font-oh-mono tabular-nums">
          {proxy.code} ·{" "}
          {tx(`carta ${index + 1} de ${proxies.length}`, `card ${index + 1} of ${proxies.length}`)}
          {versions.length > 1 ? tx(` · ${versions.length} versiones`, ` · ${versions.length} versions`) : ""}
        </span>
      }
      footer={footer}
    >
      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        {/* La versión elegida en grande (escritorio). */}
        {desktop ? (
          <div className="flex flex-col gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={proxy.src}
              src={getOptimizedImageUrl(proxy.src, "medium")}
              alt={proxy.name}
              className="aspect-[63/88] w-full rounded-[10px] object-cover shadow-oh-pop animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none"
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-oh-heading">{current ? versionLabel(current) : "—"}</span>
              <span className="text-xs text-oh-subtle">{proxy.set || " "}</span>
            </div>
            <p className="text-xs leading-snug text-oh-subtle">
              {tx("Usa ← → para pasar a la siguiente carta de tu hoja.", "Use ← → to go to the next card in your sheet.")}
            </p>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-[15px] font-bold text-oh-heading">{tx("Elige el arte", "Choose the art")}</h3>
          {isLoading ? (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[63/88] w-full" />
              ))}
            </div>
          ) : isError || !versions.length ? (
            <p className="rounded-oh-card bg-oh-muted px-4 py-6 text-center text-sm text-oh-subtle">
              {isError
                ? tx("No pudimos traer las versiones. Inténtalo de nuevo.", "We couldn't load the versions. Try again.")
                : tx("Esta carta solo tiene una versión.", "This card only has one version.")}
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {versions.map((version) => {
                const versionId = Number(version.id);
                const selected = versionId === proxy.cardId;
                // Ya está en tu hoja como OTRA carta: tocarlo te lleva a ella (nunca las junta sin querer).
                const elsewhere = selected ? 0 : (inSheet.get(versionId) ?? 0);
                return (
                  <li key={version.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      aria-label={
                        elsewhere
                          ? tx(
                              `${versionLabel(version)}: ya está en tu hoja (${elsewhere}). Ir a esa carta`,
                              `${versionLabel(version)}: already in your sheet (${elsewhere}). Go to that card`,
                            )
                          : undefined
                      }
                      onClick={() => {
                        if (selected) return;
                        if (elsewhere) onCardIdChange(versionId);
                        else if (base) onSwap(proxy.cardId, base, version);
                      }}
                      className={cn(
                        "group oh-press flex w-full flex-col gap-1.5 rounded-[10px] p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
                        selected ? "bg-oh-gold-soft ring-2 ring-oh-gold" : "hover:bg-oh-muted",
                      )}
                    >
                      <span className="relative block overflow-hidden rounded-[7px] bg-oh-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getOptimizedImageUrl(version.src, "small")}
                          alt=""
                          loading="lazy"
                          className="aspect-[63/88] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                        />
                        {selected ? (
                          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-oh-primary text-oh-on-primary shadow-oh-card">
                            <Check className="h-3.5 w-3.5" aria-hidden />
                          </span>
                        ) : null}
                        {elsewhere ? (
                          <span className="absolute inset-x-1 bottom-1 rounded-oh-badge bg-oh-navy/90 px-1.5 py-0.5 text-center text-[10.5px] font-semibold text-white">
                            {tx(`En tu hoja ×${elsewhere}`, `In your sheet ×${elsewhere}`)}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex min-w-0 flex-col px-0.5">
                        <span className="truncate text-[12px] font-semibold text-oh-ink">{versionLabel(version)}</span>
                        <span className="truncate text-[11px] text-oh-subtle">
                          {version.sets?.[0]?.set?.title || version.setCode || " "}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </ResponsiveModal>
  );
}
