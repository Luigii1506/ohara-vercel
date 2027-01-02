"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { ChestPlays, Fichas } from "@/components/juegos/ChestPlays";
import { GameShowcase, type AdminDemo } from "@/components/juegos/GameShowcase";
import { Avatar, NameEntry } from "@/components/juegos/NameEntry";
import { QuickCard, SalaCard, TableCard } from "@/components/juegos/SalaCard";
import { followTurnHere } from "@/components/juegos/TurnAlert";
import { GameFrame } from "@/components/juegos/envivo/GameFrame";
import { useWarmGame } from "@/components/juegos/envivo/calienta";
import { LivePanel } from "@/components/juegos/envivo/LivePanel";
import { useSonidoDeLaSala } from "@/components/juegos/envivo/sonido";
import { live as ohara, useLiveChannel } from "@/components/juegos/envivo/vivo";
import { ask, forgetMe, useLobby, useMe, useSeat, useSign } from "@/components/juegos/useSala";
import { GuestRoomCard } from "@/components/juegos/invita/GuestRoomCard";
import { LinkDock } from "@/components/juegos/invita/LinkShare";
import { useGuestRoom } from "@/components/juegos/invita/useGuestRoom";
import { LinkClosed, LinkRoomCard, useLinkRoom } from "@/components/juegos/invita/LinkRoomCard";
import { useI18n } from "@/components/i18n/I18nProvider";
import { BandTabs, PageBand, Skeleton } from "@/components/oh";
import { ShopShell, btnGhost } from "@/components/shop/kit";
import type { GameSign, MyGames } from "@/lib/chests";
import { cn } from "@/lib/utils";

/**
 * /juegos = la sala (dueño 2026-12-27; oharatcg.com/jugar llega aquí). La gente entra UNA vez con su usuario de Palmstreet y se queda: oye a
 * Ohara, lee el chat y juega aquí adentro (`GameFrame`); al terminar lo cierra y sigue en la sala.
 *   · Tener esta página abierta es «estar adentro» (`useLobby`): solo a quien está adentro se le sienta en una mesa.
 *   · Ya en una mesa, el juego NO se abre al llegar (dueño 2027-01-01): sale `TableCard` hasta arriba, entra y sale cuando quiera, y mientras ve la página su lugar cuenta como
 *     adentro (`useSeat`). En cuanto empieza, se le abre solo.
 *   · Un ADMIN juega todo cuando quiera (`GameShowcase`) e invita a quien quiera a su sala privada, con o sin live (`GuestRoomCard`).
 *   · El ranking y el bracket de los torneos son otras pestañas de ESTA página (?ver=ranking · ?ver=bracket), no otra página: quien las ve sigue adentro y, al empezar, su juego se
 *     le abre igual.
 *   · Con `?sala=<link>` llega alguien invitado a una sala privada: pone su nombre y entra, sin cuenta (`LinkRoomCard`).
 * `#vivo` = probar la voz sin live · `#ir=<juego>` = viene del control de arriba, directo a ese juego (ya se está jugando) · `#entra` = la sala lo regresó.
 */
const POLL_MS = 15_000;
/** Lo regresó la sala (le cambiaron el lugar): en cuánto tiempo se le vuelve a abrir solo. */
const BACK_MS = 6000;
const RankingView = dynamic(() => import("@/components/juegos/ranking/RankingView").then((m) => m.RankingView), { ssr: false, loading: () => <Skeleton className="h-96 w-full rounded-oh-card" /> });
const TorneosView = dynamic(() => import("@/components/juegos/torneo/TorneosView").then((m) => m.TorneosView), { ssr: false, loading: () => <Skeleton className="h-96 w-full rounded-oh-card" /> });
const TorneoStrip = dynamic(() => import("@/components/juegos/torneo/TorneosView").then((m) => m.TorneoStrip), { ssr: false });
export type GamesTab = "jugar" | "ranking" | "bracket";

export default function ChestsClient({ initial, initialTab, link }: { initial: GameSign; initialTab: GamesTab; /** El link de una sala privada. */ link: string | null }) {
  const { tx } = useI18n();
  const [tab, setTab] = useState<GamesTab>(initialTab);
  const changeTab = (next: GamesTab) => {
    setTab(next);
    window.history.replaceState(null, "", `/juegos${next === "jugar" ? "" : `?ver=${next}`}${link ? `${next === "jugar" ? "?" : "&"}sala=${link}` : ""}`);
  };
  const queryClient = useQueryClient();
  const sign = useSign(true, initial) ?? initial;
  const { me, ready, refresh } = useMe(true, POLL_MS);
  const who = me?.who ?? null;
  // En su propia sala privada el admin no entra solo: la empieza él desde aquí (`GuestRoomCard`).
  const sala = me?.sala?.table?.invited === "host" && !me.sala.table.playing ? { ...me.sala, table: null } : (me?.sala ?? null);
  const invite = useLinkRoom(link);
  const { look } = invite;
  const update = useCallback(() => Promise.all([refresh(), look()]), [refresh, look]);
  useLobby(me?.lobby ?? null, update);
  const { data } = useQuery({
    queryKey: ["juego-mio", who?.name ?? null],
    queryFn: () => ask<{ mine: MyGames | null; admin: AdminDemo | null }>({}, "/api/juegos"),
    enabled: ready,
    staleTime: 10_000,
    refetchOnMount: true,
  });
  const [testing, setTesting] = useState(false);
  const onAir = sign.online || testing;
  useLiveChannel(onAir);
  useSonidoDeLaSala();

  /** El juego abierto aquí adentro, y de qué mesa es (null = una prueba o una repetición). */
  const [playing, setPlaying] = useState<{ href: string; table: number | null; watching: boolean } | null>(null);
  const go = useCallback((href: string, table: number | null = null, watching = false) => {
    ohara.oir();
    setPlaying({ href, table, watching });
  }, []);

  useEffect(() => {
    const { hash, pathname, search } = window.location;
    if (hash === "#vivo") setTesting(true);
    if (hash === "#entra") setBack(true);
    if (hash) window.history.replaceState(null, "", pathname + search);
    if (hash.startsWith("#ir=")) {
      const href = decodeURIComponent(hash.slice(4));
      if (/^\/juegos\/[a-z]+\/index\.html#/.test(href)) go(href);
    }
  }, [go]);

  const table = sala?.table ?? null;
  const tableId = table?.id ?? null;
  const waiting = Boolean(table && !table.playing);
  const inside = playing !== null && playing.table === tableId;
  const latest = useRef({ table, inside });
  latest.current = { table, inside };
  const open = useCallback(() => {
    const { table, inside } = latest.current;
    if (table && !inside) go(table.href, table.id);
  }, [go]);
  const base = me?.lobby?.split("/lobby/")[0];
  // Con el juego abierto, su lugar lo cuida el juego.
  const moved = useSeat(table && waiting && !inside && base ? { base, href: table.href, table: table.id } : null, { onStart: open, onLost: () => void update() });
  // El de su mesa o, si todavía no le toca, el que sigue para esa persona.
  useWarmGame(inside ? null : (table?.game ?? sala?.bet?.game ?? sala?.soon ?? sala?.next?.game ?? null));
  /** La mesa que esta página vio esperando ("solo" = un juego de una persona, que no tiene mesa antes de empezar): al empezar se le abre, una sola vez. Si llegó ya empezada, decide esa persona. */
  const waited = useRef<number | "solo" | null>(null);
  const soon = Boolean(sala?.soon);
  useEffect(() => {
    if (tableId === null) waited.current = soon ? "solo" : null;
    else if (waiting) waited.current = tableId;
    else {
      const mine = waited.current === "solo" || waited.current === tableId;
      waited.current = null;
      if (mine && !moved.current) open();
    }
  }, [tableId, waiting, soon, open, moved]);

  /** La sala lo sacó para cambiarle el lugar: si tiene mesa, vuelve a entrar solo. */
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!back) return;
    if (tableId !== null) {
      setBack(false);
      return open();
    }
    const timer = window.setTimeout(() => setBack(false), BACK_MS);
    return () => window.clearTimeout(timer);
  }, [back, tableId, open]);
  const close = async (entra: boolean) => {
    // Salirse es al instante; si lo regresa la sala, primero se pregunta qué mesa tiene ahora.
    if (entra) {
      await update();
      await new Promise((done) => window.setTimeout(done, 60)); // que la página ya traiga su llave nueva
    }
    setPlaying(null);
    setBack(entra);
    if (!entra) await update();
    void queryClient.invalidateQueries({ queryKey: ["juego-mio"] });
  };

  // «¡Te toca!» también con la pestaña en otra cosa: vibra y cambia su título.
  const called = Boolean(tableId || sala?.soon || sala?.bet);
  useEffect(() => {
    if (!called) return;
    navigator.vibrate?.([200, 100, 200]);
    const title = document.title;
    document.title = tx("¡Te toca! · Ohara TCG", "Your turn! · Ohara TCG");
    return () => {
      document.title = title;
    };
  }, [called, tx]);

  const leave = async () => {
    await forgetMe();
    await update();
    void followTurnHere().catch(() => null);
  };

  /** Vino con el link de alguien más. */
  const invited = link !== null && !invite.room?.mine;
  const mine = data?.mine ?? null;
  const admin = data?.admin ?? null;
  const own = useGuestRoom(Boolean(admin));
  const ownRoom = own.board?.room ?? null;
  const [linkSeen, setLinkSeen] = useState(false);
  /** El link de su sala, siempre a la mano (dueño 2027-01-01). */
  const dock = Boolean(ownRoom?.link) && !linkSeen;
  const fichas = sala?.fichas ?? 0;
  const quickCard = sala?.quick ? (
    <QuickCard
      quick={sala.quick}
      fichas={fichas}
      onJoin={async () => {
        try {
          await ask({ op: "quick", id: sala.quick!.id });
        } finally {
          await refresh();
        }
      }}
    />
  ) : null;
  return (
    <div
      className="contents"
      onClickCapture={(event) => {
        if (onAir) ohara.prepara();
        // Los juegos son páginas aparte (public/juegos/): se abren aquí adentro para no salirse de la sala.
        const link = (event.target as Element).closest?.('a[href^="/juegos/"]');
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        event.stopPropagation();
        const href = link.getAttribute("href")!;
        go(href, href === table?.href ? table.id : null);
      }}
    >
      {playing ? <GameFrame key={playing.href} href={playing.href} live={onAir} watching={playing.watching} waiting={inside && waiting} link={ownRoom && ownRoom.id === playing.table ? ownRoom.link : null} onClose={close} /> : null}
      <ShopShell>
        <PageBand
          title={tx("Juegos", "Games")}
          meta={
            sign.on ? (
              <>
                <span className="oh-live-dot h-2 w-2 rounded-full bg-oh-live" aria-hidden />
                {tx("Sala abierta", "Room open")}
              </>
            ) : sign.online ? (
              tx("En vivo", "Live")
            ) : (
              tx("Fuera del live", "Off air")
            )
          }
          description={
            link && !invite.room?.mine && tab === "jugar" ? (
              tx("Entra con tu nombre y juega. No necesitas cuenta.", "Type your name and play. No account needed.")
            ) : tab === "ranking"
              ? tx("Ganadores, récords, sacrificios y partidas.", "Winners, records, sacrifices and matches.")
              : tab === "bracket"
              ? tx("Quién va contra quién en los torneos del live.", "Who plays who in the live tournaments.")
              : tx("Cada sobre que compras en el live te da una ficha para jugar con Ohara chan.", "Every pack you buy in the live gives you a ticket to play with Ohara chan.")
          }
        >
          <BandTabs
            ariaLabel={tx("Qué ver", "What to see")}
            value={tab}
            onChange={changeTab}
            options={[
              { value: "jugar", label: tx("Jugar", "Play") },
              { value: "ranking", label: "Ranking" },
              { value: "bracket", label: "Bracket" },
            ]}
          />
        </PageBand>
        {tab !== "jugar" ? (
          <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-28 pt-2 md:px-8 md:pt-4">
            {/* Aunque esté viendo otra cosa, si ya le toca no se le pasa. */}
            {table ? <TableCard table={table} /> : null}
            {quickCard}
              {sala && !table && (sala.bet || sala.soon || sala.next) ? <SalaCard sala={sala} onChange={refresh} /> : null}
            {tab === "ranking" ? <RankingView me={who?.name ?? null} /> : <TorneosView me={who?.name ?? null} />}
          </main>
        ) : (
          <main className="mx-auto grid w-full max-w-7xl gap-10 px-4 pb-28 pt-2 md:px-8 md:pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-start">
            {table ? <TableCard table={table} className="lg:col-span-2" /> : null}
            <div className="empty:hidden lg:col-span-2">
              <TorneoStrip me={who?.name ?? null} onOpen={() => changeTab("bracket")} />
            </div>
            <div className="flex min-w-0 flex-col gap-6 lg:order-2">
              {admin ? <GuestRoomCard state={own} options={admin.options} openTable={playing?.table ?? null} onOpen={go} onShut={() => setPlaying(null)} onChange={refresh} onLinkSeen={setLinkSeen} /> : null}
              {/* Llegó con el link: primero esa sala. Ya con mesa, lo dice `TableCard`. */}
              {invited && ready && invite.room ? (
                sala?.table || sala?.soon ? null : <LinkRoomCard link={link!} room={invite.room} who={who} onChange={update} onForget={leave} onWatch={(href) => go(href, null, true)} />
              ) : invited && ready && (invite.failed || invite.room === null) ? (
                <LinkClosed failed={invite.failed} />
              ) : null}
              {!ready || (invited && invite.room === undefined && !invite.failed) ? (
                <Skeleton className="h-44 w-full rounded-oh-card" />
              ) : invited && (!who || who.guest) && !sala?.table && !sala?.soon ? null : !who ? (
                <NameEntry onEnter={refresh} />
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <Avatar name={who.name} src={who.avatarUrl} className="h-10 w-10 text-lg" />
                    <span className="min-w-0 flex-1 truncate text-lg font-semibold text-oh-heading">{who.guest ? who.name : `@${who.name}`}</span>
                    {who.own ? null : (
                      <button type="button" onClick={() => void leave()} className="h-11 shrink-0 text-sm font-semibold text-oh-subtle underline underline-offset-4 hover:text-oh-heading">
                        {tx("No soy yo", "Not me")}
                      </button>
                    )}
                  </div>
                  {quickCard}
                  {sala && !table && !(invited && invite.room && !sala.bet && !sala.soon) ? <SalaCard sala={sala} onChange={refresh} /> : null}
                  {fichas ? <Fichas mine={{ fichas, expiresAt: mine?.fichas === fichas ? mine.expiresAt : null }} /> : null}
                </>
              )}
              {onAir ? <LivePanel /> : null}
              {mine?.plays.length ? (
                <section className="flex flex-col gap-3" aria-labelledby="mias">
                  <h2 id="mias" className="font-oh-display text-xl text-oh-heading">
                    {tx("Lo que has jugado", "What you’ve played")}
                  </h2>
                  <ChestPlays plays={mine.plays} limit={5} />
                </section>
              ) : null}
              {admin ? (
                <Link href="/studio/juegos" className={cn(btnGhost, "h-11 self-start")}>
                  <Settings2 className="h-4 w-4" aria-hidden />
                  {tx("Abrir en Studio", "Open in Studio")}
                </Link>
              ) : null}
            </div>
            <div className="min-w-0 lg:order-1">
              <GameShowcase now={sign.game} admin={admin} />
            </div>
          </main>
        )}
        {dock ? <LinkDock link={ownRoom!.link!} /> : null}
      </ShopShell>
    </div>
  );
}
