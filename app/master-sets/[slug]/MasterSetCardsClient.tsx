"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownUp, Check, ChevronLeft } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { MasterSetDetailCard } from "@/lib/master-sets/query";
import { getMasterSetRelationTypeLabel, getMasterSetVariantLabel } from "@/lib/master-sets/presentation";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import {
  Chip,
  ChipRow,
  PriceSegment,
  Progress,
  REGIONS,
  RegionPicker,
  Stat,
  usd,
  useUrlParams,
  type PriceField,
} from "../CameoUi";

type Props = {
  character: { name: string; description: string | null };
  cards: MasterSetDetailCard[];
  region: string;
  priceField: PriceField;
  signedIn: boolean;
};

type Group = "all" | "cameo" | "own" | "other";
type Owned = "all" | "have" | "missing";
type Sort = "price-desc" | "price-asc" | "code" | "name";

const SORTS: { key: Sort; label: string }[] = [
  { key: "price-desc", label: "Más caras" },
  { key: "price-asc", label: "Más baratas" },
  { key: "code", label: "Código" },
  { key: "name", label: "Nombre" },
];

/** Solo el precio elegido: Market nunca toma el Listed Median (puede venir inflado). */
const priceOf = (card: MasterSetDetailCard, field: PriceField) =>
  field === "midPrice" ? card.midPrice : card.marketPrice;

const groupOf = (card: MasterSetDetailCard): Exclude<Group, "all"> =>
  card.relationTypes.includes("DEPICTED_IN_ART")
    ? "cameo"
    : card.relationTypes.includes("MENTIONED_IN_NAME")
      ? "own"
      : "other";

const variantOf = (card: MasterSetDetailCard) =>
  card.alternateArt
    ? card.variantCategory === "BASE"
      ? "Alterna"
      : getMasterSetVariantLabel(card.variantCategory)
    : null;

const setOf = (card: MasterSetDetailCard) => card.setCode?.trim() || card.code.split("-")[0] || "—";

export default function MasterSetCardsClient({ character, cards, region, priceField, signedIn }: Props) {
  const { pending } = useUrlParams();
  const [group, setGroup] = useState<Group>("all");
  const [owned, setOwned] = useState<Owned>("all");
  const [sort, setSort] = useState<Sort>("price-desc");
  const [selected, setSelected] = useState<MasterSetDetailCard | null>(null);

  const groups = useMemo(() => {
    const by = { cameo: [] as MasterSetDetailCard[], own: [] as MasterSetDetailCard[], other: [] as MasterSetDetailCard[] };
    for (const card of cards) by[groupOf(card)].push(card);
    return by;
  }, [cards]);

  const totals = useMemo(() => {
    const value = cards.reduce((sum, card) => sum + (priceOf(card, priceField) ?? 0), 0);
    const have = cards.filter((card) => card.owned).length;
    const top = cards.reduce<MasterSetDetailCard | null>(
      (best, card) => ((priceOf(card, priceField) ?? 0) > (best ? priceOf(best, priceField) ?? 0 : -1) ? card : best),
      null
    );
    return { value, have, top };
  }, [cards, priceField]);

  const sortCards = (list: MasterSetDetailCard[]) =>
    [...list].sort((a, b) => {
      if (sort === "code") return a.code.localeCompare(b.code);
      if (sort === "name") return a.name.localeCompare(b.name) || a.code.localeCompare(b.code);
      const pa = priceOf(a, priceField) ?? -1;
      const pb = priceOf(b, priceField) ?? -1;
      return sort === "price-asc" ? (pa < 0 ? 1 : pb < 0 ? -1 : pa - pb) : pb - pa;
    });

  const passOwned = (card: MasterSetDetailCard) =>
    owned === "all" || (owned === "have" ? card.owned : !card.owned);

  const sections = (
    [
      { key: "cameo", title: "Cameos", hint: `Sale en el arte de otras cartas`, list: groups.cameo },
      { key: "own", title: `Cartas de ${character.name}`, hint: "Llevan su nombre", list: groups.own },
      { key: "other", title: "Otras", hint: "Lo mencionan en el texto o el tema", list: groups.other },
    ] as const
  )
    .filter((section) => group === "all" || group === section.key)
    .map((section) => ({ ...section, list: sortCards(section.list.filter(passOwned)) }))
    .filter((section) => section.list.length > 0);

  const tabs: { key: Group; label: string; count: number }[] = [
    { key: "all" as Group, label: "Todas", count: cards.length },
    { key: "cameo" as Group, label: "Cameos", count: groups.cameo.length },
    { key: "own" as Group, label: "Sus cartas", count: groups.own.length },
    { key: "other" as Group, label: "Otras", count: groups.other.length },
  ].filter((tab) => tab.key === "all" || tab.count > 0);

  const backQuery = new URLSearchParams();
  if (region !== "US") backQuery.set("region", region);
  if (priceField !== "marketPrice") backQuery.set("priceField", priceField);
  const regionLabel = REGIONS.find((item) => item.value === region)?.label ?? region;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col px-4 pb-24 pt-4 md:px-6 md:pt-6">
      <Link
        href={`/master-sets${backQuery.toString() ? `?${backQuery}` : ""}`}
        className="-ml-1 flex w-fit items-center gap-0.5 rounded-full py-1 pr-2 text-sm font-semibold text-neutral-500 transition hover:text-neutral-950"
      >
        <ChevronLeft className="h-4 w-4" />
        Cameos
      </Link>

      {/* Encabezado */}
      <header className="mt-2 flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="text-[30px] font-black leading-[1.05] tracking-tight text-neutral-950 md:text-5xl">
            {character.name}
          </h1>
          <p className="max-w-xl text-sm text-neutral-500 md:text-[15px]">
            {character.description ||
              `${cards.length} cartas donde aparece ${character.name}${region === "all" ? "" : ` · ${regionLabel}`}.`}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 md:flex md:shrink-0">
          <Stat tone="dark" label="Juntarlas todas" value={usd(totals.value)} className="col-span-3 md:min-w-[180px]" />
          {signedIn ? (
            <div className="flex min-w-0 flex-col gap-1.5 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-black/[0.06] md:min-w-[170px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Tienes</span>
              <span className="truncate text-xl font-black tabular-nums tracking-tight text-neutral-950 md:text-2xl">
                {totals.have}
                <span className="text-sm font-bold text-neutral-400">/{cards.length}</span>
              </span>
              <Progress value={cards.length ? (totals.have / cards.length) * 100 : 0} />
            </div>
          ) : (
            <Stat label="La más cara" value={totals.top ? usd(priceOf(totals.top, priceField)) : "—"} />
          )}
          <Stat label="Cartas" value={cards.length} />
          <Stat label="Cameos" value={groups.cameo.length} />
        </div>
      </header>

      {/* Filtros: se quedan arriba al bajar */}
      <div className="sticky top-0 z-20 -mx-4 mt-5 flex flex-col gap-2 bg-[#f0ecdc]/90 px-4 py-3 backdrop-blur-md md:-mx-6 md:px-6">
        <ChipRow>
          {tabs.map((tab) => (
            <Chip key={tab.key} active={group === tab.key} onClick={() => setGroup(tab.key)} count={tab.count}>
              {tab.label}
            </Chip>
          ))}
          {signedIn && (
            <>
              <span className="mx-1 w-px self-stretch bg-black/10" />
              <Chip active={owned === "have"} onClick={() => setOwned(owned === "have" ? "all" : "have")} count={totals.have}>
                Tengo
              </Chip>
              <Chip
                active={owned === "missing"}
                onClick={() => setOwned(owned === "missing" ? "all" : "missing")}
                count={cards.length - totals.have}
              >
                Me faltan
              </Chip>
            </>
          )}
        </ChipRow>
        <div className="flex min-w-0 items-center gap-2">
          <RegionPicker region={region} />
          <span className="flex-1 md:hidden" />
          <label className="relative flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white pl-3 pr-3 text-xs font-semibold text-neutral-700 ring-1 ring-black/[0.07]">
            <ArrowDownUp className="h-3.5 w-3.5 text-neutral-400" />
            <span>{SORTS.find((s) => s.key === sort)?.label}</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              aria-label="Ordenar"
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <PriceSegment value={priceField} />
        </div>
      </div>

      {/* Cartas */}
      <div className={`flex flex-col gap-8 pt-2 transition-opacity ${pending ? "opacity-50" : ""}`}>
        {sections.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-black/[0.06]">
            <b className="text-neutral-950">Nada por aquí</b>
            <span className="text-sm text-neutral-500">
              {cards.length === 0 ? "No hay cartas en este idioma: prueba con «Todas»." : "Prueba con otro filtro."}
            </span>
          </div>
        ) : (
          sections.map((section) => (
            <section key={section.key} className="flex flex-col gap-3">
              {(group === "all" || sections.length > 1) && (
                <div className="flex items-end justify-between gap-3 border-b border-black/[0.07] pb-2">
                  <div className="flex min-w-0 flex-col">
                    <h2 className="truncate text-lg font-black tracking-tight text-neutral-950 md:text-xl">
                      {section.title}
                    </h2>
                    <span className="text-xs text-neutral-500">{section.hint}</span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="text-sm font-bold tabular-nums text-neutral-950">
                      {usd(section.list.reduce((sum, card) => sum + (priceOf(card, priceField) ?? 0), 0))}
                    </span>
                    <span className="text-xs tabular-nums text-neutral-500">{section.list.length} cartas</span>
                  </div>
                </div>
              )}
              <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 md:grid-cols-5 md:gap-x-4 md:gap-y-6 lg:grid-cols-6 xl:grid-cols-7">
                {section.list.map((card, index) => (
                  <li key={card.id}>
                    <CardTile
                      card={card}
                      price={priceOf(card, priceField)}
                      signedIn={signedIn}
                      eager={index < 9}
                      onOpen={() => setSelected(card)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <BaseDrawer isOpen={Boolean(selected)} onClose={() => setSelected(null)} desktopModal desktopMaxWidth="max-w-3xl">
        {selected && <CardSheet card={selected} signedIn={signedIn} characterName={character.name} />}
      </BaseDrawer>
    </div>
  );
}

function CardImage({ src, alt, size, eager, className = "" }: { src: string; alt: string; size: "small" | "large"; eager?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getOptimizedImageUrl(src, size)}
      onError={(event) => {
        if (event.currentTarget.src !== src) event.currentTarget.src = src;
      }}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      className={`aspect-[5/7] w-full bg-black/5 object-cover ${className}`}
    />
  );
}

function CardTile({
  card,
  price,
  signedIn,
  eager,
  onOpen,
}: {
  card: MasterSetDetailCard;
  price: number | null;
  signedIn: boolean;
  eager: boolean;
  onOpen: () => void;
}) {
  const variant = variantOf(card);
  return (
    <button type="button" onClick={onOpen} className="group flex w-full flex-col gap-1.5 text-left">
      <span className="relative block overflow-hidden rounded-[7%] shadow-[0_2px_10px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.06] transition duration-200 group-hover:-translate-y-1 group-hover:shadow-[0_12px_28px_rgba(0,0,0,0.22)] group-active:scale-[0.98]">
        <CardImage src={card.src} alt={card.name} size="small" eager={eager} />
        {variant && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-black/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white backdrop-blur md:text-[10px]">
            {variant}
          </span>
        )}
        {signedIn && card.owned && (
          <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white shadow ring-2 ring-white">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col px-0.5">
        <span className="text-[13px] font-black tabular-nums tracking-tight text-neutral-950 md:text-sm">{usd(price)}</span>
        <span className="truncate text-[11px] text-neutral-500">
          {card.code}
          <span className="hidden sm:inline"> · {card.name}</span>
        </span>
      </span>
    </button>
  );
}

function CardSheet({ card, signedIn, characterName }: { card: MasterSetDetailCard; signedIn: boolean; characterName: string }) {
  const variant = variantOf(card) ?? "Base";
  const relations = card.relationTypes.map((type) =>
    type === "DEPICTED_IN_ART"
      ? `${characterName} sale en el arte`
      : type === "MENTIONED_IN_NAME"
        ? `Carta de ${characterName}`
        : getMasterSetRelationTypeLabel(type)
  );
  return (
    <div className="grid gap-5 px-5 pb-8 pt-2 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-7 md:p-7">
      <div className="mx-auto w-[64%] max-w-[300px] md:w-full">
        <CardImage
          src={card.src}
          alt={card.name}
          size="large"
          eager
          className="rounded-[5%] shadow-[0_18px_40px_rgba(0,0,0,0.3)] ring-1 ring-black/10"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-neutral-500">
            {card.code} · {setOf(card)}
            {card.region ? ` · ${card.region}` : ""}
          </span>
          <h2 className="text-2xl font-black leading-tight tracking-tight text-neutral-950">{card.name}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-neutral-950 px-2.5 py-1 text-[11px] font-bold text-white">{variant}</span>
            {card.rarity && (
              <span className="rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-bold text-neutral-700">{card.rarity}</span>
            )}
            {card.category && (
              <span className="rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-bold text-neutral-700">{card.category}</span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Stat tone="dark" label="Market Price" value={usd(card.marketPrice)} />
          <Stat label="Listed Median" value={usd(card.midPrice)} />
        </div>

        <div className="flex flex-col gap-1.5 rounded-2xl bg-black/[0.03] px-4 py-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Por qué está aquí</span>
          {relations.map((text) => (
            <span key={text} className="text-sm font-medium text-neutral-800">
              {text}
            </span>
          ))}
        </div>

        {signedIn && (
          <div
            className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ${
              card.owned ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/10" : "bg-black/[0.03] text-neutral-600"
            }`}
          >
            {card.owned ? <Check className="h-4 w-4" strokeWidth={3} /> : null}
            {card.owned ? "La tienes en tu colección" : "Todavía no la tienes"}
          </div>
        )}
        <span className="text-[11px] text-neutral-400">Precios de TCGplayer en dólares, se actualizan cada día.</span>
      </div>
    </div>
  );
}
