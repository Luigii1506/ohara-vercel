"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gamepad2 } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import { forgetCode, onCodeChange, savedCode } from "@/components/juegos/code";
import { gameInLive, live } from "@/components/juegos/envivo/vivo";
import { useLobby } from "@/components/juegos/useLobby";
import type { GameNotice, GameSign } from "@/lib/chests";
import type { GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

const GameCodeModal = dynamic(() => import("@/components/juegos/GameCodeModal"), { ssr: false });

/**
 * El control de la barra de arriba (dueño 2026-12-25: «un ícono de un juego para que los lleve a la sala directo, o para poner su código si
 * no tienen cuenta»). Solo sale mientras hay juego en el live:
 *   · Lo llamaron → «¡Te toca!» en dorado: entra directo a su mesa (dentro de /juegos).   · Está en la fila → su lugar («#3»): abre /juegos.
 *   · Tiene partida de una persona → directo al juego.                 · No sabemos quién es → pone su código (o entra con su cuenta).
 * Quién es: su sesión o el código que ya puso en este navegador. Formado, se entera al instante (useLobby).
 */
export type GameTurn = { notice: GameNotice | null; game: GameKey; refresh: () => Promise<unknown> };

/** Una sola vez, arriba de las dos barras. null = no hay nada que enseñar (tampoco en /juegos, que ya lo dice en grande). */
export function useGameTurn(): GameTurn | null {
  const { userId } = useUser();
  const pathname = usePathname() ?? "";
  const { tx } = useI18n();
  const queryClient = useQueryClient();
  const here = !pathname.startsWith("/juegos");
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setCode(savedCode());
    read();
    return onCodeChange(read);
  }, []);

  const { data: sign } = useQuery({
    queryKey: ["juego-abierto"],
    queryFn: async () => {
      const res = await fetch("/api/juegos/abierto");
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as GameSign;
    },
    enabled: here,
    staleTime: 30_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    retry: 1,
  });
  const known = here && Boolean(sign?.online) && Boolean(userId || code);
  const key = ["juego-turno", userId ?? null, code] as const;
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await fetch("/api/juegos/turno", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as { notice: GameNotice | null; codeOk: boolean };
      if (code && !next.codeOk) forgetCode(code);
      return next.notice;
    },
    enabled: known,
    staleTime: 10_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    retry: 1,
  });
  const notice = known ? (data ?? null) : null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["juego-turno"] });
  useLobby(notice?.kind === "queue" || notice?.kind === "table", refresh);

  // «¡Te toca!» también con la pestaña en otra cosa: vibra y cambia su título.
  const called = notice?.kind === "table";
  useEffect(() => {
    if (!called) return;
    navigator.vibrate?.([200, 100, 200]);
    const title = document.title;
    document.title = tx("¡Te toca! · Ohara TCG", "Your turn! · Ohara TCG");
    return () => {
      document.title = title;
    };
  }, [called, tx]);

  return here && sign && (notice || sign.on) ? { notice, game: sign.game, refresh } : null;
}

export function GameButton({ turn, size = "md", onLogin }: { turn: GameTurn | null; size?: "sm" | "md"; onLogin: () => void }) {
  const { tx } = useI18n();
  const [open, setOpen] = useState(false);
  if (!turn) return null;
  const { notice } = turn;
  const base = cn("oh-press relative flex shrink-0 items-center justify-center gap-1.5 rounded-oh-control text-sm font-bold", size === "sm" ? "h-9" : "h-10");
  const quiet = "border border-oh-gold/60 bg-oh-bar-field text-oh-gold hover:bg-white/10";
  const gold = "bg-oh-gold text-oh-on-gold hover:brightness-105";
  const icon = <Gamepad2 className="h-5 w-5" aria-hidden />;

  if (notice?.kind === "table" || notice?.kind === "play")
    return (
      // Por /juegos, que abre el juego adentro: así sigue oyendo a Ohara y leyendo el chat del live.
      <Link href={gameInLive(notice.href)} onClick={live.prepara} className={cn(base, gold, "oh-claim-glow px-3")}>
        {icon}
        {notice.kind === "play" ? tx("Jugar", "Play") : notice.playing ? tx("Seguir", "Resume") : tx("¡Te toca!", "Your turn!")}
      </Link>
    );
  if (notice)
    return (
      <Link href="/juegos" aria-label={tx(`Juegos: vas en el lugar ${notice.ahead + 1} de la fila`, `Games: you are number ${notice.ahead + 1} in line`)} className={cn(base, quiet, "px-2.5")}>
        {icon}
        <span className="tabular-nums">#{notice.ahead + 1}</span>
      </Link>
    );
  return (
    <>
      <button type="button" aria-label={tx("Hay juego en el live: pon tu código", "There’s a game in the live: enter your code")} onClick={() => setOpen(true)} className={cn(base, quiet, size === "sm" ? "w-9" : "w-10")}>
        {icon}
      </button>
      {open ? <GameCodeModal game={turn.game} onClose={() => setOpen(false)} onEntered={turn.refresh} onLogin={onLogin} /> : null}
    </>
  );
}
