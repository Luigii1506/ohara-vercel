"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Trophy } from "lucide-react";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { GAMES, type Text } from "@/lib/chests/rules";
import { formatText } from "@/lib/chests/torneo/bracket";
import { championsOf, isIn, matchesOfView, type TorneoView, type ViewMatch, type ViewPlayer, type ViewSlot } from "@/lib/chests/torneo/vista";
import { cn } from "@/lib/utils";

/**
 * La llave de un torneo, la misma en Studio y en /juegos → Bracket (`skin`). En computadora se ve completa, ronda por ronda y con sus líneas; en celular, una ronda a la vez.
 * Puro dibujo: quién pasa y a dónde lo dice lib/chests/torneo/bracket.ts.
 */

const SKINS = {
  oh: {
    card: "rounded-oh-card border-oh-border bg-oh-surface shadow-oh-card",
    hot: "border-oh-gold ring-2 ring-oh-gold/30",
    line: "border-oh-border-strong",
    lineOn: "border-oh-gold",
    soft: "bg-oh-muted",
    rule: "divide-oh-border border-oh-border",
    ink: "text-oh-heading",
    subtle: "text-oh-subtle",
    gold: "text-oh-gold-ink",
    won: "bg-oh-gold text-oh-navy",
    me: "bg-oh-gold/15",
    live: "bg-oh-live",
    focus: "outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
    tab: "text-oh-subtle",
    tabOn: "text-oh-heading",
    bar: "bg-oh-gold",
  },
  st: {
    card: "rounded-st-md border-st-border bg-st-surface",
    hot: "border-st-gold ring-[3px] ring-st-gold/20",
    line: "border-st-border",
    lineOn: "border-st-gold",
    soft: "bg-st-muted",
    rule: "divide-st-border-soft border-st-border-soft",
    ink: "text-st-ink",
    subtle: "text-st-subtle",
    gold: "text-st-gold-ink",
    won: "bg-st-gold-soft text-st-gold-ink",
    me: "bg-st-gold-soft",
    live: "bg-st-live-dot",
    focus: "outline-none focus-visible:ring-2 focus-visible:ring-st-gold",
    tab: "text-st-subtle",
    tabOn: "text-st-ink",
    bar: "bg-st-gold",
  },
} as const;
type Skin = (typeof SKINS)[keyof typeof SKINS];

type Say = (es: string, en: string) => string;
export type BracketProps = {
  view: TorneoView;
  skin: keyof typeof SKINS;
  lang?: "es" | "en";
  /** El usuario de quien la ve, para encontrarse de un vistazo. */
  me?: string | null;
  /** Tocar una partida (Studio). */
  onMatch?: (id: string) => void;
  /** Tocar a alguien (Studio, al acomodar la llave), por su número en `players`. */
  onPerson?: (who: number) => void;
  /** A quién tocó primero. */
  picked?: number | null;
  /** Sin juego todavía: que se note (Studio). */
  askGame?: boolean;
};

export function Bracket(props: BracketProps) {
  const desktop = useIsDesktopNow();
  return desktop ? <Tree {...props} /> : <Rounds {...props} />;
}

/** Lo que se jugó antes de cambiar la llave a medio torneo; lo más nuevo primero. */
export function Before({ view, skin, lang = "es", me }: Pick<BracketProps, "view" | "skin" | "lang" | "me">) {
  const s = SKINS[skin];
  const { t, tx } = words(lang);
  const old = [...(view.before ?? [])].reverse().filter((v) => matchesOfView(v).length);
  if (!old.length) return null;
  return (
    <section className={cn("flex min-w-0 flex-col gap-5 border-t pt-5", s.line)}>
      <h3 className={cn("text-[15px] font-semibold", s.ink)}>{tx("Lo que ya se jugó", "Already played")}</h3>
      {old.map((v, i) => (
        <div key={i} className="flex flex-col gap-2.5">
          <p className={cn("text-[13px]", s.subtle)}>{t(formatText(v.size, v.team))}</p>
          <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {matchesOfView(v).map((m) => (
              <Match key={m.id} m={m} view={v} skin={skin} lang={lang} me={me} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

const words = (lang: "es" | "en") => ({ t: (text: Text) => text[lang], tx: ((es, en) => (lang === "en" ? en : es)) as Say });

// ─── Computadora: completa ────────────────────────────────────────────────

/** Lo que mide una ronda, como mínimo: se estiran todas igual si sobra lugar. */
const COL_W = 208;
const GAP_W = 36;
const COL = "min-w-0 max-w-[280px] flex-1 basis-0";
const GAP = "gap-9";
/** Mitad del espacio entre rondas: cada línea llega hasta ahí. */
const HALF = "w-[18px]";
/** Cuántos lugares de alto ocupa cada partida: los de las que van a ella. Así cada una queda en medio de las suyas. */
function spansOf(view: TorneoView): number[][] {
  const spans: number[][] = [];
  view.rounds.forEach((round, i) => spans.push(round.matches.map((m) => (i && m.feeds.length ? m.feeds.reduce((sum, n) => sum + spans[i - 1][n], 0) : 1))));
  return spans;
}

function Tree(props: BracketProps) {
  const { view, lang = "es" } = props;
  const s = SKINS[props.skin];
  const { t } = words(lang);
  const spans = spansOf(view);
  // Si no cabe completa: se va desvaneciendo del lado donde sigue, y arranca en la ronda que se juega.
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    const size = new ResizeObserver(look);
    size.observe(el);
    size.observe(el.firstElementChild!);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, []);
  useEffect(() => {
    const el = box.current;
    const column = el?.querySelectorAll<HTMLElement>("[data-round]")[view.now];
    if (el && column && view.status !== "DRAFT") el.scrollTo({ left: view.status === "DONE" ? el.scrollWidth : Math.max(0, column.offsetLeft - 40) });
  }, [view.now, view.status, view.id]);
  return (
    <div ref={box} className={cn("relative overflow-x-auto pb-3", more && "[mask-image:linear-gradient(to_right,#000_calc(100%-56px),transparent)]")}>
      <div className="flex flex-col gap-3" style={{ minWidth: view.rounds.length * (COL_W + GAP_W) - GAP_W }}>
        <div className={cn("flex", GAP)}>
          {view.rounds.map((round, i) => (
            <div key={i} data-round className={cn("border-b-2 pb-2 text-[15px] font-semibold", COL, s.ink, i === view.now && view.status === "ACTIVE" ? s.lineOn : s.line)}>
              {t(round.name)}
            </div>
          ))}
        </div>
        <div className={cn("flex items-stretch", GAP)}>
          {view.rounds.map((round, i) => {
            if (i === view.rounds.length - 1) return <Last key={i} {...props} m={round.matches[0]} inbound={view.tree && i > 0} />;
            if (!view.tree)
              return (
                <div key={i} className={cn("flex flex-col justify-center gap-4", COL)}>
                  {round.matches.map((m) => (
                    <Match key={m.id} m={m} {...props} />
                  ))}
                </div>
              );
            return (
              <div key={i} className={cn("grid grid-cols-[minmax(0,1fr)]", COL)} style={{ gridTemplateRows: spans[i].map((n) => `${n}fr`).join(" ") }}>
                {round.matches.map((m, n) => {
                  const mates = view.rounds[i + 1].matches.find((x) => x.feeds.includes(n))!.feeds;
                  const at = mates.indexOf(n);
                  const color = m.state === "fin" || (m.state === "pase" && m.slots[0].who !== null) ? s.lineOn : s.line;
                  return (
                    <div key={m.id} className="relative flex flex-col justify-center py-1.5">
                      {i > 0 ? <Stub s={s} on={ready(view, i, m)} /> : null}
                      {m.state === "pase" ? <Bye m={m} {...props} /> : <Match {...props} m={m} />}
                      {/* Hasta la mitad del espacio y, de ahí, hacia sus compañeras: juntas forman la línea que llega a la que sigue. */}
                      <span aria-hidden className={cn("pointer-events-none absolute left-full top-1/2 border-t-2", HALF, color)} />
                      {at > 0 ? <span aria-hidden className={cn("pointer-events-none absolute bottom-1/2 left-full top-0 border-r-2", HALF, color)} /> : null}
                      {at < mates.length - 1 ? <span aria-hidden className={cn("pointer-events-none absolute bottom-0 left-full top-1/2 border-r-2", HALF, color)} /> : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
/** La línea que llega a una partida. */
const Stub = ({ s, on }: { s: Skin; on: boolean }) => <span aria-hidden className={cn("pointer-events-none absolute right-full top-1/2 border-t-2", HALF, on ? s.lineOn : s.line)} />;
/** ¿Ya acabaron las que llegan a esta? */
const ready = (view: TorneoView, round: number, m: ViewMatch) => m.feeds.every((n) => { const x = view.rounds[round - 1].matches[n]; return x.state === "fin" || (x.state === "pase" && x.slots[0].who !== null); });

/** Pasó directo: se ve quién, para que nadie se pregunte por qué no juega esa ronda. */
function Bye({ m, view, skin, lang = "es", onPerson, picked }: BracketProps & { m: ViewMatch }) {
  const s = SKINS[skin];
  const { tx } = words(lang);
  const [slot] = m.slots;
  const who = slot.who === null ? null : view.players[slot.who];
  return (
    <div className={cn("overflow-hidden rounded-lg border border-dashed", s.line)}>
      <p className={cn("px-2.5 pt-1.5 text-[12px] leading-tight", s.subtle)}>{tx("Pasa directo", "Goes straight through")}</p>
      <ul>
        {slot.team ? (
          <TeamSlot slot={{ ...slot, rank: null, through: false }} view={view} done={false} s={s} lang={lang} mine={false} picked={picked} onPerson={onPerson} />
        ) : (
          <Slot slot={{ ...slot, rank: null, through: false }} who={who} group={false} done={false} s={s} lang={lang} mine={false} on={picked !== null && picked !== undefined && picked === slot.who} onPick={onPerson && slot.who !== null ? () => onPerson(slot.who!) : undefined} />
        )}
      </ul>
    </div>
  );
}

/** La final: arriba quien ganó y abajo el tercer lugar. Los dos espacios miden lo mismo, para que la final quede justo en medio. */
function Last(props: BracketProps & { m: ViewMatch; inbound: boolean }) {
  const { view, m, inbound, lang = "es" } = props;
  const s = SKINS[props.skin];
  const won = championsOf(view);
  const champion = won.length > 0;
  return (
    <div className={cn("grid", COL, champion || view.third ? "grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)]" : "content-center")}>
      {champion || view.third ? <div className="flex min-h-[118px] flex-col items-center justify-end gap-1.5 pb-4 text-center">{champion ? <Champion who={won} s={s} lang={lang} /> : null}</div> : null}
      <div className="relative">
        {inbound ? <Stub s={s} on={ready(view, view.rounds.length - 1, m)} /> : null}
        <Match {...props} m={m} />
      </div>
      {champion || view.third ? <div className="flex flex-col pt-4">{view.third ? <Match {...props} m={view.third} /> : null}</div> : null}
    </div>
  );
}

// ─── Celular: una ronda a la vez ──────────────────────────────────────────

function Rounds(props: BracketProps) {
  const { view, lang = "es" } = props;
  const s = SKINS[props.skin];
  const { t, tx } = words(lang);
  const [at, setAt] = useState<number | null>(null);
  // Al pasar de ronda, se va con ella.
  useEffect(() => setAt(null), [view.now, view.id]);
  const round = Math.min(at ?? view.now, view.rounds.length - 1);
  const won = championsOf(view);
  if (!view.rounds[round]) return null;
  const real = view.rounds[round].matches.filter((m) => m.state !== "pase");
  const byes = view.rounds[round].matches.flatMap((m) => (m.state === "pase" ? [m.slots[0].who === null ? (m.slots[0].from?.[lang] ?? "") : m.slots[0].team ? tx(`Equipo ${m.slots[0].team.n}`, `Team ${m.slots[0].team.n}`) : `@${view.players[m.slots[0].who].name}`] : []));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {won.length ? (
        <div className="flex flex-col items-center gap-1.5 text-center">
          <Champion who={won} s={s} lang={lang} />
        </div>
      ) : null}
      <div role="tablist" aria-label={tx("Rondas", "Rounds")} className={cn("flex gap-5 overflow-x-auto border-b", s.line)}>
        {view.rounds.map((r, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === round} onClick={() => setAt(i)} className={cn("relative h-11 shrink-0 text-[15px] font-semibold", s.focus, i === round ? s.tabOn : s.tab)}>
            {t(r.name)}
            <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm", i === round ? s.bar : "bg-transparent")} />
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {[...real, ...(round === view.rounds.length - 1 && view.third ? [view.third] : [])].map((m) => (
          <Match key={m.id} m={m} {...props} wide />
        ))}
      </div>
      {byes.length ? (
        <p className={cn("text-[13px]", s.subtle)}>
          {byes.length === 1 ? tx("Son impares, pasa directo: ", "Odd number, goes straight through: ") : tx("Pasan directo: ", "Through to the next round: ")}
          {byes.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

// ─── Una partida ──────────────────────────────────────────────────────────

/** Se saltó porque faltaba alguien. */
const SKIPPED: Text = { es: "Pendiente", en: "On hold" };
const STATE: Record<"lista" | "llamada" | "jugando", Text> = { lista: { es: "Sigue", en: "Next up" }, llamada: { es: "¡Les toca!", en: "Up now" }, jugando: { es: "Jugando", en: "Playing" } };

function Match({ m, view, skin, lang = "es", me, onMatch, onPerson, picked, askGame, wide }: BracketProps & { m: ViewMatch; wide?: boolean }) {
  const s = SKINS[skin];
  const { t, tx } = words(lang);
  const hot = m.state === "llamada" || m.state === "jugando";
  const many = m.games.length > 1;
  const meAt = me ? view.players.findIndex((p) => p.name.toLowerCase() === me.toLowerCase()) : -1;
  const title = (
    <>
      {m.game ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={GAMES[m.game].cover} alt="" loading="lazy" className={cn("h-8 w-8 shrink-0 rounded-md object-cover", s.soft)} />
      ) : (
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-md text-sm font-bold", s.soft, s.subtle)}>?</span>
      )}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className={cn("truncate text-[13px] font-semibold leading-tight", s.ink)}>{t(m.name)}</span>
        <span className={cn("truncate text-[12px] leading-tight", askGame && !m.game ? s.gold : s.subtle)}>
          {m.game ? GAMES[m.game].name[lang] : askGame ? tx("Elige el juego", "Pick the game") : tx("Juego por anunciar", "Game to be announced")}
          {many && m.state !== "fin" ? ` · ${Math.min(m.played + 1, m.games.length)}/${m.games.length}` : ""}
        </span>
      </span>
      {m.state === "jugando" || m.state === "llamada" || (m.state === "lista" && (m.next || m.skipped)) ? (
        <span className={cn("flex shrink-0 items-center gap-1.5 text-[11px] font-semibold", hot ? s.ink : s.subtle)}>
          {hot ? <i className={cn("h-2 w-2 rounded-full", m.state === "jugando" ? s.live : s.bar)} /> : null}
          {t(m.skipped && !m.next ? SKIPPED : STATE[m.state])}
        </span>
      ) : null}
    </>
  );
  const head = "flex w-full items-center gap-2.5 px-2.5 py-2";
  return (
    <div className={cn("overflow-hidden border", s.card, hot && s.hot)}>
      {onMatch ? (
        <button type="button" onClick={() => onMatch(m.id)} className={cn(head, "transition-colors hover:brightness-[0.98]", s.focus)}>
          {title}
        </button>
      ) : (
        <div className={head}>{title}</div>
      )}
      <ul className={cn("divide-y border-t", s.rule)}>
        {m.slots.map((slot, i) => slot.team ? (
          <TeamSlot key={i} slot={slot} view={view} done={m.state === "fin"} s={s} lang={lang} wide={wide} mine={meAt >= 0 && isIn(slot, meAt)} me={meAt} picked={picked} onPerson={onPerson} />
        ) : (
          <Slot key={i} slot={slot} who={slot.who === null ? null : view.players[slot.who]} group={m.slots.length > 2} done={m.state === "fin"} s={s} lang={lang} wide={wide} mine={meAt >= 0 && slot.who === meAt} on={picked !== null && picked !== undefined && picked === slot.who} onPick={onPerson && slot.who !== null ? () => onPerson(slot.who!) : undefined} />
        ))}
      </ul>
      {m.byHand ? <p className={cn("border-t px-2.5 py-1 text-[11px]", s.rule, s.subtle)}>{tx("Lo decidió Ohara", "Decided by Ohara")}</p> : null}
    </div>
  );
}

function Slot({ slot, who, group, done, s, lang, wide, mine, on, onPick }: { slot: ViewSlot; who: ViewPlayer | null; group: boolean; done: boolean; s: Skin; lang: "es" | "en"; wide?: boolean; mine: boolean; on: boolean; onPick?: () => void }) {
  const out = done && !slot.through;
  const row = (
    <>
      {group && done ? <span className={cn("w-4 shrink-0 text-center text-[13px] font-bold tabular-nums", slot.through ? s.ink : s.subtle)}>{slot.rank}</span> : null}
      {who ? <Face who={who} s={s} dim={out} /> : <span className={cn("h-6 w-6 shrink-0 rounded-full border-2 border-dashed", s.line)} />}
      <span title={who ? `@${who.name}` : undefined} className={cn("min-w-0 flex-1 truncate text-left text-[13px]", who ? cn(out ? s.subtle : s.ink, slot.through ? "font-semibold" : "font-medium") : s.subtle)}>{who ? `@${who.name}` : slot.from?.[lang]}</span>
      {slot.score !== null ? <b className={cn("shrink-0 text-[13px] tabular-nums", slot.through ? s.ink : s.subtle)}>{slot.score}</b> : null}
      {slot.through ? (
        <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full", s.won)}>
          <Check className="h-3.5 w-3.5" aria-label={lang === "en" ? "Advances" : "Pasa"} />
        </span>
      ) : null}
    </>
  );
  const box = cn("flex w-full items-center gap-2 px-2.5", wide ? "h-11" : "h-[34px]", (mine || on) && s.me);
  return (
    <li>
      {onPick ? (
        <button type="button" aria-pressed={on} onClick={onPick} className={cn(box, "hover:brightness-[0.97]", s.focus, on && "font-semibold")}>
          {row}
        </button>
      ) : (
        <div className={box}>{row}</div>
      )}
    </li>
  );
}

/** Un equipo: su número y TODOS los que van, cada quien con su foto. */
function TeamSlot({ slot, view, done, s, lang, wide, mine, me = -1, picked, onPerson }: { slot: ViewSlot; view: TorneoView; done: boolean; s: Skin; lang: "es" | "en"; wide?: boolean; mine: boolean; me?: number; picked?: number | null; onPerson?: (who: number) => void }) {
  const out = done && !slot.through;
  const { n, members } = slot.team!;
  return (
    <li className={cn("px-2.5 pb-2 pt-1.5", mine && s.me)}>
      <div className="flex h-6 items-center gap-2">
        <b className={cn("min-w-0 flex-1 truncate text-[13px] font-semibold", out ? s.subtle : s.ink)}>{lang === "en" ? `Team ${n}` : `Equipo ${n}`}</b>
        {slot.score !== null ? <b className={cn("shrink-0 text-[13px] tabular-nums", slot.through ? s.ink : s.subtle)}>{slot.score}</b> : null}
        {slot.through ? (
          <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full", s.won)}>
            <Check className="h-3.5 w-3.5" aria-label={lang === "en" ? "Advances" : "Pasa"} />
          </span>
        ) : null}
      </div>
      <ul className="grid grid-cols-2 gap-x-1.5">
        {members.map((who) => {
          const p = view.players[who];
          const on = picked === who;
          const row = (
            <>
              <Face who={p} s={s} dim={out} size={18} />
              <span title={`@${p.name}`} className={cn("min-w-0 flex-1 truncate text-left text-[12px]", out ? s.subtle : s.ink, who === me && "font-bold")}>
                @{p.name}
              </span>
            </>
          );
          const box = cn("flex w-full min-w-0 items-center gap-1.5 rounded", wide || onPerson ? "h-9" : "h-6");
          return (
            <li key={who} className="min-w-0">
              {onPerson ? (
                <button type="button" aria-pressed={on} onClick={() => onPerson(who)} className={cn(box, "px-1 hover:brightness-[0.97]", s.focus, on && cn(s.won, "font-semibold"))}>
                  {row}
                </button>
              ) : (
                <span className={box}>{row}</span>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

function Face({ who, s, dim, size = 24 }: { who: ViewPlayer; s: Skin; dim?: boolean; size?: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  const style = { width: size, height: size };
  return who.avatarUrl && broken !== who.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={who.avatarUrl} alt="" loading="lazy" style={style} onError={() => setBroken(who.avatarUrl)} className={cn("shrink-0 rounded-full object-cover", s.soft, dim && "opacity-50 grayscale")} />
  ) : (
    <span aria-hidden style={{ ...style, fontSize: size * 0.46 }} className={cn("grid shrink-0 place-items-center rounded-full font-bold uppercase", s.soft, dim ? s.subtle : s.ink)}>
      {who.name.charAt(0) || "?"}
    </span>
  );
}

function Champion({ who: all, s, lang }: { who: ViewPlayer[]; s: Skin; lang: "es" | "en" }) {
  const [who] = all;
  const label = all.length > 1 ? (lang === "en" ? "Champions" : "Ganaron el torneo") : lang === "en" ? "Champion" : "Ganó el torneo";
  if (all.length > 1)
    return (
      <>
        <span className="flex -space-x-2">
          {all.map((p) => (
            <Face key={p.name} who={p} s={s} size={44} />
          ))}
        </span>
        <span className="flex max-w-full flex-col">
          <span className={cn("text-xs", s.subtle)}>{label}</span>
          <span className={cn("text-balance text-sm font-bold leading-snug [overflow-wrap:anywhere]", s.ink)}>{all.map((p) => `@${p.name}`).join(", ")}</span>
        </span>
      </>
    );
  return (
    <>
      <span className="relative">
        <Face who={who} s={s} size={56} />
        <span className={cn("absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full", s.won)}>
          <Trophy className="h-3.5 w-3.5" aria-hidden />
        </span>
      </span>
      <span className="flex max-w-full flex-col">
        <span className={cn("text-xs", s.subtle)}>{label}</span>
        <span className={cn("truncate text-base font-bold", s.ink)}>@{who.name}</span>
      </span>
    </>
  );
}
