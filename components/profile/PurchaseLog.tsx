"use client";

import { useMemo, useState } from "react";
import { Folder, Gift, Gavel, Package, SearchX, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { Badge, Button, SearchField, Segmented } from "@/components/oh";
import type { PurchaseCard, PurchaseChannel, PurchaseDay, PurchaseHistory, PurchaseLine } from "@/lib/profile/purchases";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * «Tus compras» del perfil (dueño 2026-12-21): un diario por día de TODO lo que se llevó —Palmstreet, Mystery y
 * carpetas— sin un solo precio. Hecho para quien tiene cientos de compras: filtro por tipo, buscador y «Ver más».
 */

type Filter = "all" | PurchaseChannel;

const LABEL: Record<PurchaseChannel, string> = { palmstreet: "Palmstreet", mystery: "Mystery", folder: "Carpeta" };
const LABEL_EN: Record<PurchaseChannel, string> = { palmstreet: "Palmstreet", mystery: "Mystery", folder: "Folder" };
const PAGE = 8;

const monthOf = (day: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
const weekdayOf = (day: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(".", "");
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const count = (n: number, locale = "es-MX") => n.toLocaleString(locale);

export function PurchaseLog({ history }: { history: PurchaseHistory }) {
  const { tx, locale } = useI18n();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);

  const { counts } = history;
  const total = counts.palmstreet + counts.mystery + counts.folder;
  const options = (
    [
      { value: "all", label: tx("Todo", "All"), count: total },
      { value: "palmstreet", label: "Palmstreet", count: counts.palmstreet },
      { value: "mystery", label: "Mystery", count: counts.mystery },
      { value: "folder", label: tx("Carpetas", "Folders"), count: counts.folder },
    ] as { value: Filter; label: string; count: number }[]
  ).filter((option) => option.value === "all" || option.count > 0);

  const days = useMemo(() => {
    const q = fold(query.trim());
    return history.days
      .map((day) => ({
        ...day,
        lines: day.lines.filter((line) => {
          if (filter !== "all" && line.channel !== filter) return false;
          if (!q) return true;
          return (
            fold(line.title).includes(q) ||
            line.cards.some((card) => fold(card.name).includes(q) || (card.code ? fold(card.code).includes(q) : false))
          );
        }),
      }))
      .filter((day) => day.lines.length);
  }, [history.days, filter, query]);

  const visible = days.slice(0, shown);
  const months = groupByMonth(visible, locale);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {options.length > 2 ? (
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
            <Segmented
              ariaLabel={tx("Qué compras ver", "Which purchases to show")}
              options={options.map((o) => ({ value: o.value, label: o.label, count: count(o.count, locale) }))}
              value={filter}
              onChange={(value) => {
                setFilter(value);
                setShown(PAGE);
              }}
            />
          </div>
        ) : (
          <span />
        )}
        <SearchField
          wrapperClassName="md:w-80"
          placeholder={tx("Buscar carta o producto", "Search card or product")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(PAGE);
          }}
          onClear={() => setQuery("")}
          aria-label={tx("Buscar en tus compras", "Search your purchases")}
        />
      </div>

      {months.length ? (
        <div className="flex flex-col gap-8">
          {months.map((month) => (
            <section key={month.key} aria-label={month.label} className="flex flex-col gap-3">
              <div className="flex items-baseline gap-3">
                <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-oh-heading first-letter:uppercase">{month.label}</h3>
                <span className="text-[13px] text-oh-subtle">
                  {tx(
                    `${month.days.length} ${month.days.length === 1 ? "día" : "días"} con compras`,
                    `${month.days.length} ${month.days.length === 1 ? "day" : "days"} with purchases`,
                  )}
                </span>
              </div>
              <ol className="relative flex flex-col gap-3 before:absolute before:bottom-6 before:left-[23px] before:top-6 before:w-px before:bg-oh-line md:before:left-[35px]">
                {month.days.map((day) => (
                  <DayCard key={day.day} day={day} />
                ))}
              </ol>
            </section>
          ))}
          {days.length > shown ? (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => setShown((n) => n + PAGE * 2)}>
                {tx("Ver más días", "Show more days")}
                <span className="text-oh-subtle">{tx(`· quedan ${days.length - shown}`, `· ${days.length - shown} left`)}</span>
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-oh-card border border-dashed border-oh-border-strong bg-oh-surface px-6 py-10 text-center">
          <SearchX className="h-6 w-6 text-oh-faint" aria-hidden />
          <p className="block text-[15px] font-semibold text-oh-heading">{tx("No encontramos nada así", "Nothing matches that")}</p>
          <p className="block text-[14px] text-oh-subtle">{tx("Prueba con otro nombre o código de carta.", "Try another card name or code.")}</p>
        </div>
      )}
    </div>
  );
}

function groupByMonth(days: PurchaseDay[], locale = "es-MX") {
  const out: { key: string; label: string; days: PurchaseDay[] }[] = [];
  for (const day of days) {
    const key = day.day.slice(0, 7);
    const last = out[out.length - 1];
    if (last?.key === key) last.days.push(day);
    else out.push({ key, label: monthOf(day.day, locale), days: [day] });
  }
  return out;
}

function DayCard({ day }: { day: PurchaseDay }) {
  const { locale } = useI18n();
  return (
    <li className="oh-rise relative flex gap-2.5 md:gap-4">
      {/* La fecha, como en un diario: número grande y el día de la semana. */}
      <div className="relative z-[1] flex w-12 shrink-0 flex-col items-center pt-3 md:w-[72px]">
        <span className="flex h-12 w-12 flex-col items-center justify-center rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs md:h-[72px] md:w-[72px]">
          <span className="font-oh-display text-[19px] leading-none text-oh-heading md:text-[28px]">{Number(day.day.slice(8, 10))}</span>
          <span className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-oh-subtle md:text-[11px]">{weekdayOf(day.day, locale)}</span>
        </span>
      </div>
      <ul className="min-w-0 flex-1 divide-y divide-oh-line/70 overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card">
        {day.lines.map((line) => (
          <Line key={line.key} line={line} />
        ))}
      </ul>
    </li>
  );
}

function Line({ line }: { line: PurchaseLine }) {
  const { tx, lang, locale } = useI18n();
  const unit =
    line.channel === "mystery"
      ? line.quantity === 1
        ? tx("sobre", "pack")
        : tx("sobres", "packs")
      : line.channel === "folder"
        ? line.quantity === 1
          ? tx("carta", "card")
          : tx("cartas", "cards")
        : null;
  return (
    <li className="pf-row flex flex-col gap-3 px-4 py-3.5">
      <div className="flex items-center gap-3">
        <LineIcon line={line} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-oh-heading">{line.title}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-oh-subtle">
            {(lang === "en" ? LABEL_EN : LABEL)[line.channel]}
            {line.channel === "palmstreet" && line.orders > 1 ? <span>· {tx(`${line.orders} compras`, `${line.orders} purchases`)}</span> : null}
            {line.tag ? (
              <Badge tone={line.tag === "giveaway" ? "gold" : "neutral"} className="h-5 gap-1 px-1.5 text-[11px]">
                {line.tag === "giveaway" ? <Gift className="h-3 w-3" aria-hidden /> : <Gavel className="h-3 w-3" aria-hidden />}
                {line.tag === "giveaway" ? tx("Regalo", "Giveaway") : tx("Subasta", "Auction")}
              </Badge>
            ) : null}
          </span>
        </div>
        <span className="shrink-0 rounded-oh-badge bg-oh-muted px-2 py-1 text-[13px] font-bold tabular-nums text-oh-heading">
          {unit ? `${count(line.quantity, locale)} ${unit}` : `×${count(line.quantity, locale)}`}
        </span>
      </div>
      {line.cards.length ? <CardStrip cards={line.cards} total={line.quantity} /> : null}
    </li>
  );
}

function LineIcon({ line }: { line: PurchaseLine }) {
  const Icon = line.channel === "mystery" ? Sparkles : line.channel === "folder" ? Folder : Package;
  if (line.channel === "palmstreet" && line.imageUrl) {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-oh-control bg-oh-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getOptimizedImageUrl(line.imageUrl, "thumb")} alt="" loading="lazy" className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-oh-control",
        line.channel === "mystery" ? "bg-oh-gold-soft text-oh-gold-ink" : "bg-oh-muted text-oh-heading",
      )}
      aria-hidden
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}

/** Las cartas que se llevó, en fila (se desliza si son muchas). Los hits llevan filo dorado. */
function CardStrip({ cards, total }: { cards: PurchaseCard[]; total: number }) {
  const extra = Math.max(0, total - cards.length);
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:thin]">
      <ul className="flex gap-2">
        {cards.map((card, i) => (
          <li key={`${card.code ?? card.name}-${i}`} className="group flex w-[68px] shrink-0 flex-col gap-1 md:w-[76px]">
            <div
              className={cn(
                "pf-holo oh-lift relative aspect-[63/88] overflow-hidden rounded-[6px] bg-oh-muted",
                card.hit ? "ring-2 ring-oh-gold" : "ring-1 ring-oh-border",
              )}
              title={`${card.name}${card.code ? ` · ${card.code}` : ""}`}
            >
              <Thumb card={card} />
              {card.hit ? (
                <span className="absolute inset-x-0 bottom-0 bg-oh-gold py-0.5 text-center text-[9px] font-bold uppercase tracking-[0.1em] text-oh-navy">
                  Hit
                </span>
              ) : null}
            </div>
            <span className="truncate text-[11px] font-medium text-oh-subtle">{card.code ?? card.name}</span>
          </li>
        ))}
        {extra ? (
          <li className="flex w-[68px] shrink-0 items-start md:w-[76px]">
            <span className="flex aspect-[63/88] w-full items-center justify-center rounded-[6px] border border-dashed border-oh-border-strong text-[13px] font-bold text-oh-subtle">
              +{count(extra)}
            </span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function Thumb({ card }: { card: PurchaseCard }) {
  const [broken, setBroken] = useState(false);
  if (!card.imageUrl || broken) {
    return <span className="flex h-full w-full items-center justify-center p-1 text-center text-[10px] font-semibold leading-tight text-oh-subtle">{card.name}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getOptimizedImageUrl(card.imageUrl, "thumb")}
      alt={card.name}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className="h-full w-full object-cover"
    />
  );
}
