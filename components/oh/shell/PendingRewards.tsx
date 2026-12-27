"use client";

import { timeZoneHeaders } from "@/lib/time/localZone";
import Link from "next/link";
import { forwardRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Gamepad2, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { PendingReward, PendingRewards } from "@/lib/berries/pending";

/**
 * «Tienes Berries por reclamar» (dueño 2026-12-22): todo se reclama en /perfil, así que el menú avisa.
 *   · Punto dorado en tu foto (arriba) y en «Más» (celular): late 3 veces al aparecer y se queda quieto.
 *   · Tarjeta arriba del menú: «+55 ฿ por reclamar», qué es y si algo se pierde pronto (los lives a las 48 h).
 *   · «+55 ฿» junto a «Mi perfil».
 * Sin Palmstreet vinculado: sin punto (no puede reclamar nada); la tarjeta le invita a vincular.
 * También avisa si tiene partidas de los juegos (dueño 2026-12-25): el mismo punto, su tarjeta y «1 turno» en el menú.
 * Una sola consulta para todos (TanStack Query): /perfil la refresca al reclamar.
 */

export const PENDING_REWARDS_KEY = ["perfil-pendientes"] as const;

export function usePendingRewards(): PendingRewards | null {
  const { userId } = useUser();
  const { data } = useQuery({
    queryKey: PENDING_REWARDS_KEY,
    queryFn: async () => {
      const res = await fetch("/api/perfil/pendientes", { cache: "no-store", headers: timeZoneHeaders() });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as PendingRewards;
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    // El diario cambia a medianoche y los lives al terminar: con la pestaña abierta, revisa cada 5 min.
    refetchInterval: 5 * 60_000,
    retry: 1,
  });
  return userId ? (data ?? null) : null;
}

/** Punto dorado (con su anillo del color de lo que tiene detrás). Va dentro de un elemento `relative`. */
export function RewardDot({ tone = "bar", className }: { tone?: "bar" | "surface"; className?: string }) {
  const pending = usePendingRewards();
  const { tx } = useI18n();
  if (!pending?.total && !pending?.chests) return null;
  return (
    <span
      key={`${pending.total}-${pending.chests}`}
      className={cn(
        "oh-reward-dot pointer-events-none absolute ring-2",
        tone === "bar" ? "ring-oh-bar" : "ring-oh-surface",
        className,
      )}
    >
      <span className="sr-only">
        {pending.total ? tx(`Tienes ${pending.total} Berries por reclamar. `, `You have ${pending.total} Berries to claim. `) : null}
        {pending.chests ? tx("Tienes fichas para jugar.", "You have tickets to play.") : null}
      </span>
    </span>
  );
}

/** «+55 ฿» junto a «Mi perfil». */
export function RewardPill({ className }: { className?: string }) {
  const pending = usePendingRewards();
  if (!pending?.total) return null;
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full bg-oh-gold px-2 font-oh-mono text-[12px] font-bold tabular-nums text-oh-on-gold",
        className,
      )}
    >
      +{pending.total.toLocaleString("es-MX")} ฿
    </span>
  );
}

const gamesLabel = (n: number, tx: (es: string, en: string) => string) =>
  n === 1 ? tx("1 ficha", "1 ticket") : tx(`${n} fichas`, `${n} tickets`);

/** «1 ficha» junto a «Juegos». */
export function ChestPill({ className }: { className?: string }) {
  const pending = usePendingRewards();
  const { tx } = useI18n();
  if (!pending?.chests) return null;
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full bg-oh-gold px-2 text-[12px] font-bold tabular-nums text-oh-on-gold", className)}>
      {gamesLabel(pending.chests, tx)}
    </span>
  );
}

/** Tarjeta del menú, con la sala abierta: «Tienes 1 ficha». Solo se monta si `pending.chests`. */
export const ChestsCallout = forwardRef<
  HTMLAnchorElement,
  { count: number; className?: string; onClick?: React.MouseEventHandler<HTMLAnchorElement> }
>(function ChestsCallout({ count, className, ...props }, ref) {
  const { tx } = useI18n();
  return (
    <Link
      ref={ref}
      href="/juegos"
      className={cn(
        "oh-press group flex items-center gap-3 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-3 transition-shadow hover:shadow-[0_8px_22px_-12px_rgb(var(--oh-gold)/0.8)]",
        className,
      )}
      {...props}
    >
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oh-gold text-oh-on-gold">
        <Gamepad2 className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14.5px] font-bold leading-tight text-oh-heading">
          {tx(`Tienes ${gamesLabel(count, tx)} para jugar`, `You have ${gamesLabel(count, tx)} to play`)}
        </span>
        <span className="text-[12.5px] leading-snug text-oh-subtle">{tx("La sala está abierta: entra a jugar", "The game room is open: come play")}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-oh-gold-ink transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
});

/** ¿Hay algo que enseñar en la tarjeta del menú? */
export const hasRewardsCallout = (pending: PendingRewards | null): pending is PendingRewards =>
  Boolean(pending && (!pending.linked || pending.total > 0));

const hoursLeft = (until: string | null | undefined) => {
  if (!until) return null;
  const ms = Date.parse(until) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 3_600_000)) : null;
};

/**
 * Tarjeta arriba del menú. forwardRef + props: así Radix (`RP.Close asChild`) cierra el menú al tocarla.
 * Solo se monta si `hasRewardsCallout(pending)`.
 */
export const RewardsCallout = forwardRef<
  HTMLAnchorElement,
  { pending: PendingRewards; className?: string; onClick?: React.MouseEventHandler<HTMLAnchorElement> }
>(function RewardsCallout({ pending, className, ...props }, ref) {
  const { tx } = useI18n();

  if (!pending.linked) {
    return (
      <Link
        ref={ref}
        href="/perfil#vincular"
        className={cn(
          "oh-press group flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-muted p-3 transition-colors hover:border-oh-gold/50",
          className,
        )}
        {...props}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oh-surface text-oh-gold-ink shadow-oh-card">
          <Link2 className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[14px] font-semibold text-oh-heading">{tx("Vincula tu Palmstreet", "Link your Palmstreet")}</span>
          <span className="text-[12.5px] leading-snug text-oh-subtle">
            {tx(`Gana +${pending.linkBonus} ฿ y Berries cada día`, `Earn +${pending.linkBonus} ฿ and Berries every day`)}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-oh-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    );
  }

  const label = (item: PendingReward) =>
    item.kind === "daily"
      ? tx("Hoy", "Today")
      : item.kind === "lives"
        ? item.count && item.count > 1
          ? tx(`${item.count} lives`, `${item.count} lives`)
          : "Live"
        : item.kind === "link"
          ? tx("Vincular", "Linking")
          : tx("Dirección", "Address");
  const lives = pending.items.find((item) => item.kind === "lives");
  const hours = hoursLeft(lives?.until);
  // Solo el diario = está en la tarjeta de arriba del perfil; lo demás, en «Gana Berries».
  const href = pending.items.some((item) => item.kind !== "daily") ? "/perfil#ganar" : "/perfil";

  return (
    <Link
      ref={ref}
      href={href}
      className={cn(
        "oh-press oh-sheen group relative flex items-center gap-3 overflow-hidden rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-3 transition-shadow hover:shadow-[0_8px_22px_-12px_rgb(var(--oh-gold)/0.8)]",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oh-gold font-oh-display text-[19px] font-bold text-oh-on-gold shadow-[0_4px_12px_-4px_rgb(var(--oh-gold)/0.9)]"
      >
        ฿
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14.5px] font-bold leading-tight text-oh-heading">
          {tx(`+${pending.total.toLocaleString("es-MX")} ฿ por reclamar`, `+${pending.total.toLocaleString("en-US")} ฿ to claim`)}
        </span>
        <span className="text-[12.5px] leading-snug text-oh-subtle">
          {pending.items.map((item) => `${label(item)} +${item.amount}`).join(" · ")}
        </span>
        {hours ? (
          <span className="flex items-center gap-1 text-[12px] font-semibold text-oh-warn">
            <Clock className="h-3 w-3" aria-hidden />
            {hours <= 1
              ? tx("Los lives se pierden en menos de 1 h", "Lives expire in under 1 h")
              : tx(`Los lives se pierden en ${hours} h`, `Lives expire in ${hours} h`)}
          </span>
        ) : null}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-oh-gold-ink transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
});
