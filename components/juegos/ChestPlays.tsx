"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Play, RotateCcw } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { btnGhost, btnInk } from "@/components/shop/kit";
import { Badge, Button } from "@/components/oh";
import type { MyChestPlay } from "@/lib/chests";
import { GAMES, isTableGame, playHref, playsAnytime } from "@/lib/chests/rules";
import { browserTimeZone } from "@/lib/time/localZone";
import { cn } from "@/lib/utils";

/** Mis partidas de los juegos de Ohara chan (en /perfil y /juegos): jugar, seguir o ver la repetición. */
export function ChestPlays({ plays, limit = 60, locked = false }: { plays: MyChestPlay[]; limit?: number; /** No hay live: solo se ven repeticiones. */ locked?: boolean }) {
  const { tx, lang, locale } = useI18n();
  const [all, setAll] = useState(false);
  const shown = all ? plays : plays.slice(0, limit);
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: browserTimeZone() }).format(new Date(iso)).replace(".", "");
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
        {shown.map((play) => {
          const done = play.status === "DONE";
          const table = isTableGame(play.game);
          const facts = [play.place ? tx(`${play.place}.º lugar`, `Place ${play.place}`) : "", play.berries ? `+${play.berries} ฿` : ""].filter(Boolean).join(" · ");
          return (
            <li key={play.code} className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 text-[15px] font-semibold text-oh-heading">
                  {done || play.status === "PLAYING" ? GAMES[play.game].score(play.keys)[lang] : tx("Partida lista", "Game ready")}
                  {play.source === "tiebreak" ? <Badge tone="gold">{tx("Desempate", "Tiebreaker")}</Badge> : null}
                </span>
                <span className="text-[13px] text-oh-subtle">
                  {GAMES[play.game].name[lang]}
                  {" · "}
                  {day(play.createdAt)}
                  {" · "}
                  {done ? facts || tx("Terminada", "Finished") : play.status === "PLAYING" ? (play.game === "tren" ? tx("A medias: sigue antes de 15 min", "Halfway: resume within 15 min") : tx("Se quedó a medias", "Left halfway")) : tx("Sirve una vez", "Works once")}
                </span>
                {play.prize ? (
                  <span className="mt-1 flex items-center gap-2 text-[13px] font-semibold text-oh-gold-ink">
                    {play.prize.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={play.prize.image} alt="" loading="lazy" className="h-10 w-7 shrink-0 rounded-[3px] object-cover" />
                    ) : null}
                    <span className="min-w-0">{tx("Te ganaste ", "You won ") + [play.prize.name, play.prize.code].filter(Boolean).join(" ")}</span>
                  </span>
                ) : null}
              </div>
              {/* <a>, no <Link>: el juego es una página aparte (public/juegos/). */}
              {table || (locked && !done && !playsAnytime(play.source)) ? null : (
              <a href={playHref(play)} className={cn(done ? btnGhost : btnInk, "h-11 shrink-0")}>
                {done ? <RotateCcw className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4 fill-current" aria-hidden />}
                {done ? tx("Repetición", "Replay") : play.status === "PLAYING" ? tx("Seguir", "Resume") : tx("Jugar", "Play")}
              </a>
              )}
            </li>
          );
        })}
      </ul>
      {plays.length > shown.length ? (
        <Button variant="secondary" className="self-start" onClick={() => setAll(true)}>
          {tx(`Ver las ${plays.length}`, `See all ${plays.length}`)}
        </Button>
      ) : null}
    </div>
  );
}

/** Todavía no vincula su Palmstreet: lo que compre no le puede salir solo. */
export function LinkHint() {
  const { tx } = useI18n();
  return (
    <Link
      href="/perfil#vincular"
      className="flex items-center justify-between gap-3 rounded-oh-card border border-oh-border bg-oh-surface px-4 py-3.5 text-[15px] text-oh-ink shadow-oh-card hover:bg-oh-muted md:px-5"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-semibold text-oh-heading">{tx("Vincula tu Palmstreet", "Link your Palmstreet")}</span>
        <span className="text-[13px] text-oh-subtle">
          {tx("Así, cuando compres en el live, tu lugar en la fila sale aquí solo.", "Then, when you buy in the live, your place in line shows up here on its own.")}
        </span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-oh-subtle" aria-hidden />
    </Link>
  );
}
