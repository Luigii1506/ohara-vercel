"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Gamepad2 } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { gameInLive, live } from "@/components/juegos/envivo/vivo";
import { useMe, useSign, type Me } from "@/components/juegos/useSala";
import { cn } from "@/lib/utils";

/**
 * El control de la barra de arriba (dueño 2026-12-25): solo sale con la sala de juegos abierta y lleva a ella.
 *   · Le toca → «¡Te toca!» en dorado, directo a su mesa.   · Tiene fichas → «Jugar» con cuántas.   · Si no, solo el ícono.
 */
export type GameTurn = { me: Me | null };

/** Una sola vez, arriba de las dos barras. null = no hay nada que enseñar (tampoco en /juegos, que ya lo dice en grande). */
export function useGameTurn(): GameTurn | null {
  const pathname = usePathname() ?? "";
  const { tx } = useI18n();
  const here = !pathname.startsWith("/juegos");
  const sign = useSign(here);
  const { me } = useMe(here && Boolean(sign?.on), 20_000);
  // «¡Te toca!» también con la pestaña en otra cosa: vibra y cambia su título.
  const called = Boolean(me?.sala?.table);
  useEffect(() => {
    if (!called) return;
    navigator.vibrate?.([200, 100, 200]);
    const title = document.title;
    document.title = tx("¡Te toca! · Ohara TCG", "Your turn! · Ohara TCG");
    return () => {
      document.title = title;
    };
  }, [called, tx]);
  return here && sign?.on ? { me } : null;
}

export function GameButton({ turn, size = "md" }: { turn: GameTurn | null; size?: "sm" | "md" }) {
  const { tx } = useI18n();
  if (!turn) return null;
  const { table = null, fichas = 0 } = turn.me?.sala ?? {};
  const base = cn("oh-press relative flex shrink-0 items-center justify-center gap-1.5 rounded-oh-control text-sm font-bold", size === "sm" ? "h-9" : "h-10");
  const icon = <Gamepad2 className="h-5 w-5" aria-hidden />;
  if (table || fichas)
    return (
      <Link href={table ? gameInLive(table.href) : "/juegos"} onClick={live.prepara} className={cn(base, "bg-oh-gold px-3 text-oh-on-gold hover:brightness-105", table && "oh-claim-glow")}>
        {icon}
        {!table ? tx("Jugar", "Play") : table.playing ? tx("Seguir", "Resume") : tx("¡Te toca!", "Your turn!")}
      </Link>
    );
  return (
    <Link href="/juegos" aria-label={tx("Sala de juegos abierta", "Game room open")} className={cn(base, "border border-oh-gold/60 bg-oh-bar-field text-oh-gold hover:bg-white/10", size === "sm" ? "w-9" : "w-10")}>
      {icon}
    </Link>
  );
}
