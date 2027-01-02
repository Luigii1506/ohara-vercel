"use client";

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Swords, Trophy } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import { At, useWhen } from "@/components/juegos/ranking/parts";
import { Before, Bracket } from "@/components/juegos/torneo/Bracket";
import { Button, DisplayTitle, EmptyState, Skeleton } from "@/components/oh";
import { GAMES } from "@/lib/chests/rules";
import { formatText } from "@/lib/chests/torneo/bracket";
import type { PastTorneo, PublicTorneos } from "@/lib/chests/torneo/publico";
import { isIn, matchesOfView, type TorneoView } from "@/lib/chests/torneo/vista";
import { cn } from "@/lib/utils";

/** /juegos → Bracket (dueño 2027-01-01): la llave del torneo que se está jugando, al momento, y los de antes con quién ganó. `?torneo=<id>` abre uno de antes. */

async function ask<T>(query = ""): Promise<T> {
  const res = await fetch(`/api/juegos/torneos${query}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || String(res.status));
  return json as T;
}
/** `fast` = viendo la llave: se pone al día sola cada rato. */
export const useTorneosPublic = (fast: boolean) =>
  useQuery({
    queryKey: ["juegos-torneos"],
    queryFn: () => ask<PublicTorneos>(),
    staleTime: 4000,
    refetchOnMount: true,
    refetchInterval: (query) => (query.state.data?.active.length ? (fast ? 5000 : 15_000) : 60_000),
  });

/** La partida que le toca a esa persona (o la que sigue), mientras siga en el torneo. */
export function myMatch(view: TorneoView, me: string | null) {
  const who = me ? view.players.findIndex((p) => p.name.toLowerCase() === me.toLowerCase()) : -1;
  return who < 0 ? null : (matchesOfView(view).find((m) => m.state !== "fin" && m.state !== "pase" && m.slots.some((s) => isIn(s, who))) ?? null);
}

export function TorneosView({ me }: { me: string | null }) {
  const { tx } = useI18n();
  const { data, isError, refetch } = useTorneosPublic(true);
  const [open, setOpen] = useState<number | null>(() => Number(new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("torneo")) || null);
  const go = (id: number | null) => {
    setOpen(id);
    window.history.replaceState(null, "", `/juegos?ver=bracket${id ? `&torneo=${id}` : ""}`);
    if (id) window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const active = data?.active.find((t) => t.id === open);
  if (open && !active) return <One id={open} me={me} onBack={() => go(null)} />;
  if (isError && !data)
    return (
      <EmptyState
        icon={<Swords className="h-6 w-6" aria-hidden />}
        title={tx("No se pudo cargar", "Couldn’t load")}
        action={
          <Button variant="secondary" onClick={() => void refetch()}>
            {tx("Intentar otra vez", "Try again")}
          </Button>
        }
      />
    );
  if (!data) return <Skeleton className="h-96 w-full rounded-oh-card" />;
  if (!data.active.length && !data.past.length) return <EmptyState icon={<Swords className="h-6 w-6" aria-hidden />} title={tx("Todavía no hay torneos", "No tournaments yet")} description={tx("Cuando Ohara arme uno en el live, aquí vas a ver quién va contra quién.", "When Ohara sets one up in the live, you’ll see who plays who right here.")} />;
  return (
    <div className="flex min-w-0 flex-col gap-10">
      {data.active.map((t) => (
        <Sheet key={t.id} view={t} me={me} />
      ))}
      {data.past.length ? (
        <section className="flex min-w-0 flex-col gap-4" aria-labelledby="pasados">
          <DisplayTitle as="h2" id="pasados" className="text-[22px] md:text-[26px]">
            {tx("Torneos pasados", "Past tournaments")}
          </DisplayTitle>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.past.map((t) => (
              <li key={t.id}>
                <Past torneo={t} onOpen={() => go(t.id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Sheet({ view, me, lead }: { view: TorneoView; me: string | null; lead?: React.ReactNode }) {
  const { tx, lang } = useI18n();
  const { group } = useWhen();
  const live = view.status === "ACTIVE";
  const mine = live ? myMatch(view, me) : null;
  return (
    <section className="flex min-w-0 flex-col gap-5">
      {lead}
      <header className="flex flex-col gap-1">
        <DisplayTitle as="h2" className="text-[24px] md:text-[30px]">
          {view.name}
        </DisplayTitle>
        <p className="flex items-baseline gap-2 text-[15px] text-oh-subtle">
          {live ? <span className="oh-live-dot h-2 w-2 shrink-0 rounded-full bg-oh-live" aria-hidden /> : null}
          {[live ? tx("Se está jugando", "Being played now") : group(view.at), formatText(view.size, view.team)[lang], tx(`${view.players.length} personas`, `${view.players.length} players`)].join(" · ")}
        </p>
      </header>
      {mine ? <Mine view={view} match={mine} me={me!} /> : null}
      <Bracket view={view} skin="oh" lang={lang} me={me} />
      <Before view={view} skin="oh" lang={lang} me={me} />
    </section>
  );
}

/** «Tu siguiente partida»: contra quién y a qué. */
function Mine({ view, match, me }: { view: TorneoView; match: NonNullable<ReturnType<typeof myMatch>>; me: string }) {
  const { tx, lang } = useI18n();
  const mine = view.players.findIndex((p) => p.name.toLowerCase() === me.toLowerCase());
  const at = (who: number) => `@${view.players[who].name}`;
  const mates = (match.slots.find((s) => isIn(s, mine))?.team?.members ?? []).filter((who) => who !== mine).map(at);
  const rivals = match.slots.filter((s) => !isIn(s, mine)).flatMap((s): (string | null)[] => (s.who === null ? [null] : (s.team?.members ?? [s.who]).map(at)));
  const known = rivals.filter((r): r is string => r !== null);
  return (
    <div className="flex items-center gap-3.5 rounded-oh-card border border-oh-gold bg-oh-surface p-4 shadow-oh-card">
      {match.game ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={GAMES[match.game].cover} alt="" className="h-14 w-14 shrink-0 rounded-oh-control bg-oh-muted object-cover" />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[13px] text-oh-subtle">{match.state === "llamada" ? tx("¡Te toca!", "You’re up!") : match.state === "jugando" ? tx("Estás jugando", "You’re playing") : match.skipped ? tx("Tu partida quedó pendiente", "Your match is on hold") : tx("Tu siguiente partida", "Your next match")}</span>
        <span className="font-semibold text-oh-heading">{[match.name[lang], match.game ? GAMES[match.game].name[lang] : ""].filter(Boolean).join(" · ")}</span>
        {mates.length ? <span className="text-[14px] text-oh-heading">{tx(`Vas con ${new Intl.ListFormat("es").format(mates)}`, `You’re with ${new Intl.ListFormat("en").format(mates)}`)}</span> : null}
        <span className="text-[14px] text-oh-subtle">{known.length ? tx(`Contra ${new Intl.ListFormat("es").format(known)}`, `Against ${new Intl.ListFormat("en").format(known)}`) : view.team ? tx("El otro equipo sale de la partida que falta", "The other team comes from a match still to be played") : tx("Tu rival sale de la partida que falta", "Your rival comes from a match still to be played")}</span>
        {match.skipped ? <span className="text-[14px] text-oh-heading">{tx("Faltaba alguien. No cierres esta página: se juega en esta misma ronda.", "Someone was missing. Keep this page open: it’s played in this same round.")}</span> : null}
      </div>
    </div>
  );
}

function One({ id, me, onBack }: { id: number; me: string | null; onBack: () => void }) {
  const { tx } = useI18n();
  const { data, isError } = useQuery({ queryKey: ["juegos-torneo", id], queryFn: () => ask<TorneoView>(`?id=${id}`), staleTime: 60_000 });
  const back = (
    <button type="button" onClick={onBack} className="flex h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-oh-heading underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-oh-gold">
      <ArrowLeft className="h-4 w-4" aria-hidden />
      {tx("Todos los torneos", "All tournaments")}
    </button>
  );
  if (data) return <Sheet view={data} me={me} lead={back} />;
  return (
    <div className="flex flex-col gap-4">
      {back}
      {isError ? <EmptyState icon={<Swords className="h-6 w-6" aria-hidden />} title={tx("Ese torneo ya no está", "That tournament is gone")} /> : <Skeleton className="h-96 w-full rounded-oh-card" />}
    </div>
  );
}

function Past({ torneo, onOpen }: { torneo: PastTorneo; onOpen: () => void }) {
  const { tx, lang } = useI18n();
  const { day } = useWhen();
  // `?? []`: lo guardado en el teléfono antes de los torneos en equipos no lo trae.
  const { champions = [], games } = torneo as Partial<Pick<PastTorneo, "champions">> & PastTorneo;
  const [champion] = champions;
  return (
    <button type="button" onClick={onOpen} className="flex h-full w-full items-center gap-3.5 rounded-oh-card border border-oh-border bg-oh-surface p-4 text-left shadow-oh-card outline-none transition-colors hover:border-oh-border-strong focus-visible:ring-2 focus-visible:ring-oh-gold">
      <span className="relative shrink-0">
        <Avatar name={champion?.name ?? "?"} src={champion?.avatarUrl ?? null} className="h-14 w-14 text-xl ring-2 ring-oh-gold" />
        <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-oh-gold text-oh-navy">
          <Trophy className="h-3.5 w-3.5" aria-hidden />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13px] text-oh-subtle">{`${torneo.name} · ${day(torneo.at)}`}</span>
        <span className={cn("text-[17px] font-bold leading-snug text-oh-heading")}>{champions.length ? champions.map((c, i) => <Fragment key={c.name}>{i ? ", " : ""}<At name={c.name} /></Fragment>) : tx("Sin ganador", "No winner")}</span>
        <span className="truncate text-[13px] text-oh-subtle">{[formatText(torneo.size, torneo.team)[lang], tx(`${torneo.people} personas`, `${torneo.people} players`), games.length === 1 ? GAMES[games[0]].name[lang] : games.length ? tx(`${games.length} juegos`, `${games.length} games`) : ""].filter(Boolean).join(" · ")}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-oh-subtle" aria-hidden />
    </button>
  );
}

/** En «Jugar», mientras haya un torneo: que nadie se lo pierda por estar en la otra pestaña. */
export function TorneoStrip({ me, onOpen }: { me: string | null; onOpen: () => void }) {
  const { tx, lang } = useI18n();
  const { data } = useTorneosPublic(false);
  const view = data?.active[0];
  if (!view) return null;
  const mine = myMatch(view, me);
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3.5 rounded-oh-card border border-oh-gold bg-oh-surface p-4 text-left shadow-oh-card outline-none focus-visible:ring-2 focus-visible:ring-oh-gold">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-oh-gold text-oh-navy">
        <Trophy className="h-5 w-5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold text-oh-heading">{view.name}</span>
        <span className="text-[14px] text-oh-subtle">{mine?.skipped ? tx("Tu partida quedó pendiente: no te vayas", "Your match is on hold: stay here") : mine ? tx(`Tu siguiente partida: ${mine.name.es}`, `Your next match: ${mine.name.en}`) : tx(`Se está jugando: ${view.rounds[view.now].name.es}`, `Being played: ${view.rounds[view.now].name[lang]}`)}</span>
      </span>
      <span className="shrink-0 text-[14px] font-semibold text-oh-heading underline underline-offset-4">{tx("Ver", "View")}</span>
    </button>
  );
}
