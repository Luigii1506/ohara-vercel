"use client";

import { useState } from "react";
import { RotateCcw, Ticket } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { btnGhost } from "@/components/shop/kit";
import { Badge, Button } from "@/components/oh";
import type { MyChestPlay, MyGames } from "@/lib/chests";
import { GAMES, isTableGame, playHref } from "@/lib/chests/rules";
import { browserTimeZone } from "@/lib/time/localZone";
import { cn } from "@/lib/utils";

const useDay = () => {
  const { locale } = useI18n();
  return (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: browserTimeZone() }).format(new Date(iso)).replace(".", "");
};

/** «Tienes 3 fichas»: sirven para cualquier juego y vencen a los 30 días. */
export function Fichas({ mine }: { mine: Pick<MyGames, "fichas" | "expiresAt"> }) {
  const { tx } = useI18n();
  const day = useDay();
  return (
    <div className="flex items-center gap-4 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-4 shadow-oh-card">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-oh-gold text-oh-on-gold">
        <Ticket className="h-6 w-6" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-oh-display text-xl text-oh-heading">{mine.fichas === 1 ? tx("Tienes 1 ficha", "You have 1 ticket") : tx(`Tienes ${mine.fichas} fichas`, `You have ${mine.fichas} tickets`)}</span>
        <span className="text-[13px] text-oh-subtle">
          {tx("Sirven para cualquier juego del live.", "Good for any game in the live.")}
          {mine.expiresAt ? ` ${mine.fichas === 1 ? tx("Vence el", "Expires") : tx("La primera vence el", "The first one expires")} ${day(mine.expiresAt)}.` : ""}
        </span>
      </div>
    </div>
  );
}

/** Lo que ya jugué (en /perfil y /juegos), con su repetición. */
export function ChestPlays({ plays, limit = 60 }: { plays: MyChestPlay[]; limit?: number }) {
  const { tx, lang } = useI18n();
  const day = useDay();
  const [all, setAll] = useState(false);
  const shown = all ? plays : plays.slice(0, limit);
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
        {shown.map((play) => {
          const facts = [play.place ? tx(`${play.place}.º lugar`, `Place ${play.place}`) : "", play.berries ? `+${play.berries} ฿` : ""].filter(Boolean).join(" · ");
          return (
            <li key={play.code} className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 text-[15px] font-semibold text-oh-heading">
                  {GAMES[play.game].score(play.keys)[lang]}
                  {play.source === "tiebreak" ? <Badge tone="gold">{tx("Desempate", "Tiebreaker")}</Badge> : null}
                </span>
                <span className="text-[13px] text-oh-subtle">
                  {GAMES[play.game].name[lang]}
                  {" · "}
                  {day(play.createdAt)}
                  {" · "}
                  {facts || tx("Terminada", "Finished")}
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
              {isTableGame(play.game) ? null : (
                <a href={playHref(play)} className={cn(btnGhost, "h-11 shrink-0")}>
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  {tx("Repetición", "Replay")}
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
