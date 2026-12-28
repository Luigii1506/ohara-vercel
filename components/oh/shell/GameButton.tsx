"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { Gamepad2 } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { gameInLive, live } from "@/components/juegos/envivo/vivo";
import { useMe, useSign } from "@/components/juegos/useSala";
import { usePendingRewards } from "@/components/oh/shell/PendingRewards";
import { isActive } from "@/components/oh/shell/nav";
import { cn } from "@/lib/utils";

/**
 * «Juegos», SIEMPRE a la vista (dueño 2026-12-27: mucha gente entra por los juegos): botón dorado en la barra de escritorio y pestaña
 * dorada al centro en celular, más el de arriba. Ahí mismo sale todo lo de los juegos:
 *   · Le toca → «¡Te toca!» brillando, directo a su mesa.   · Tiene fichas → cuántas.   · La sala está abierta → punto verde.
 */
type Turn = { href: string; label: string; /** Su mesa lo espera (o ya va jugando). */ called: boolean; fichas: number; open: boolean };
const TurnContext = createContext<Turn | null>(null);

/** Una sola vez, arriba de las barras y las pestañas. */
export function GameTurnProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const { tx } = useI18n();
  // En /juegos la página ya lo dice en grande.
  const away = !isActive(pathname, "juegos");
  const sign = useSign(away);
  // Con invitados a una sala privada también se pregunta, por si es uno de ellos.
  const { me } = useMe(away && Boolean(sign?.on || sign?.guests), sign?.on ? 20_000 : 60_000);
  const pending = usePendingRewards();
  const open = away && Boolean(sign?.on);
  const mine = away ? (me?.sala?.table ?? null) : null;
  // La sala privada del admin no le avisa a él mismo hasta que ya se juega.
  const table = mine && (mine.playing || mine.invited !== "host") ? mine : null;
  const called = Boolean(table);
  // «¡Te toca!» también con la pestaña en otra cosa: vibra y cambia su título.
  useEffect(() => {
    if (!called) return;
    navigator.vibrate?.([200, 100, 200]);
    const title = document.title;
    document.title = tx("¡Te toca! · Ohara TCG", "Your turn! · Ohara TCG");
    return () => {
      document.title = title;
    };
  }, [called, tx]);
  const turn: Turn = {
    href: table ? gameInLive(table.href) : "/juegos",
    label: !table ? tx("Juegos", "Games") : table.playing ? tx("Seguir", "Resume") : tx("¡Te toca!", "Your turn!"),
    called,
    fichas: open ? (me?.sala?.fichas ?? pending?.chests ?? 0) : 0,
    open,
  };
  return <TurnContext.Provider value={turn}>{children}</TurnContext.Provider>;
}

function useTurn() {
  const turn = useContext(TurnContext);
  if (!turn) throw new Error("GameTurnProvider");
  return turn;
}

/** Cuántas fichas tiene; sin fichas y con la sala abierta, un punto verde. */
function Mark({ turn, className }: { turn: Turn; className?: string }) {
  const { tx } = useI18n();
  if (turn.called || (!turn.fichas && !turn.open)) return null;
  return turn.fichas ? (
    <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold tabular-nums text-white", className)}>
      {turn.fichas}
      <span className="sr-only"> {turn.fichas === 1 ? tx("ficha", "ticket") : tx("fichas", "tickets")}</span>
    </span>
  ) : (
    <span className={cn("h-3 w-3 rounded-full bg-emerald-500", className)}>
      <span className="sr-only">{tx("Sala abierta", "Room open")}</span>
    </span>
  );
}

/** Escritorio: el botón dorado de la barra. */
export function GamesButton() {
  const pathname = usePathname() ?? "";
  const turn = useTurn();
  const active = isActive(pathname, "juegos");
  return (
    <Link
      href={turn.href}
      onClick={live.prepara}
      aria-current={active ? "page" : undefined}
      className={cn(
        "oh-press relative flex h-10 shrink-0 items-center gap-2 rounded-oh-control bg-oh-gold px-4 text-[15px] font-bold text-oh-on-gold hover:brightness-105",
        turn.called && "oh-claim-glow",
      )}
    >
      <Gamepad2 className="h-5 w-5" aria-hidden />
      {turn.label}
      <Mark turn={turn} className="absolute -right-1.5 -top-1.5 ring-2 ring-oh-bar" />
      {active ? <span aria-hidden className="absolute inset-x-0 -bottom-3 h-[3px] bg-oh-gold" /> : null}
    </Link>
  );
}

/** Celular: la pestaña del centro. */
export function GamesTab() {
  const pathname = usePathname() ?? "";
  const turn = useTurn();
  const active = isActive(pathname, "juegos");
  return (
    <Link
      href={turn.href}
      onClick={live.prepara}
      aria-current={active ? "page" : undefined}
      className="oh-press flex flex-col items-center justify-center gap-1 text-[11.5px] font-bold text-oh-heading"
    >
      <span className={cn("relative flex h-8 w-14 items-center justify-center rounded-oh-control bg-oh-gold text-oh-on-gold", turn.called && "oh-claim-glow")}>
        <Gamepad2 className="h-[22px] w-[22px]" aria-hidden />
        <Mark turn={turn} className="absolute -right-1.5 -top-1.5 ring-2 ring-oh-surface" />
      </span>
      {turn.label}
    </Link>
  );
}

/** Celular, arriba: SIEMPRE, con o sin cuenta (dueño 2026-12-27). Si no cabe el texto (menos de 360 px) queda el control; «¡Te toca!» se lee siempre. */
export function GamesTopButton() {
  const pathname = usePathname() ?? "";
  const turn = useTurn();
  return (
    <Link
      href={turn.href}
      onClick={live.prepara}
      aria-label={turn.label}
      aria-current={isActive(pathname, "juegos") ? "page" : undefined}
      className={cn("oh-press flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-oh-control bg-oh-gold px-2 text-sm font-bold text-oh-on-gold min-[360px]:px-2.5", turn.called && "oh-claim-glow")}
    >
      <Gamepad2 className="h-5 w-5" aria-hidden />
      <span className={turn.called ? undefined : "hidden min-[360px]:inline"}>{turn.label}</span>
    </Link>
  );
}

/** Celular: con «¡Te toca!» arriba y una pantalla angosta, el botón del tema le deja su lugar (sigue en «Más»). */
export function HideWhenCalled({ children }: { children: ReactNode }) {
  const { called } = useTurn();
  return <span className={cn("flex", called && "hidden min-[390px]:flex")}>{children}</span>;
}
