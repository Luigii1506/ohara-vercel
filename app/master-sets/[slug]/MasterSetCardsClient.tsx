"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { Check, Search } from "lucide-react";
import {
  ActiveFilterChips,
  BackLink,
  Badge,
  DisplayTitle,
  EmptyState,
  FilterPanel,
  FiltersButton,
  PageBand,
  ResponsiveModal,
  SortButton,
  type ActiveFilterChip,
} from "@/components/oh";
import { cn } from "@/lib/utils";
import type { MasterSetDetailCard } from "@/lib/master-sets/query";
import { getMasterSetRelationTypeLabel, getMasterSetVariantLabel } from "@/lib/master-sets/presentation";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import {
  Chip,
  ChipRow,
  CameoFilterSections,
  Progress,
  regionLabel as regionLabelOf,
  Stat,
  useCameoChips,
  usd,
  useUrlParams,
  type PriceField,
} from "../CameoUi";
import { useI18n } from "@/components/i18n/I18nProvider";

type Props = {
  character: { name: string; description: string | null };
  cards: MasterSetDetailCard[];
  region: string;
  priceField: PriceField;
  signedIn: boolean;
};

/**
 * /master-sets/[slug]: todas las cartas de un personaje. Noir & Oro (docs/DESIGN_NOIR_ORO.md):
 * celular = números en cuadrícula, filtros que se deslizan y 3 columnas de cartas; escritorio = números a la derecha
 * del nombre y 5–7 columnas. Las que tienes van a todo color con ✓; las que te faltan, apagadas pero legibles.
 * El detalle de una carta: hoja en celular, diálogo en escritorio.
 */

type Group = "all" | "cameo" | "own" | "other";
type Owned = "all" | "have" | "missing";
type Sort = "price-desc" | "price-asc" | "code" | "name";

const SORTS: { key: Sort; label: string; labelEn: string }[] = [
  { key: "price-desc", label: "Más caras", labelEn: "Most expensive" },
  { key: "price-asc", label: "Más baratas", labelEn: "Cheapest" },
  { key: "code", label: "Código", labelEn: "Code" },
  { key: "name", label: "Nombre", labelEn: "Name" },
];

/** Por qué está la carta (en inglés; en español sale de `getMasterSetRelationTypeLabel`). */
const RELATION_EN: Record<string, string> = {
  DEPICTED_IN_ART: "Cameo in the art",
  THEME_OF_CARD: "Card theme",
  MENTIONED_IN_NAME: "Mentioned in the name",
  MENTIONED_IN_TEXT: "Mentioned in the text",
  MENTIONED_IN_TRIGGER: "Mentioned in the trigger",
};

/** Solo el precio elegido: Market nunca toma el Listed Median (puede venir inflado). */
const priceOf = (card: MasterSetDetailCard, field: PriceField) =>
  field === "midPrice" ? card.midPrice : card.marketPrice;

const groupOf = (card: MasterSetDetailCard): Exclude<Group, "all"> =>
  card.relationTypes.includes("DEPICTED_IN_ART")
    ? "cameo"
    : card.relationTypes.includes("MENTIONED_IN_NAME")
      ? "own"
      : "other";

const variantOf = (card: MasterSetDetailCard, lang: "es" | "en" = "es") =>
  card.alternateArt
    ? card.variantCategory === "BASE"
      ? lang === "en"
        ? "Alt art"
        : "Alterna"
      : getMasterSetVariantLabel(card.variantCategory)
    : null;

const setOf = (card: MasterSetDetailCard) => card.setCode?.trim() || card.code.split("-")[0] || "—";

export default function MasterSetCardsClient({ character, cards, region, priceField, signedIn }: Props) {
  const { pending, set } = useUrlParams();
  const { tx, lang } = useI18n();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const cameoChips = useCameoChips(region, priceField);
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
      {
        key: "cameo",
        title: "Cameos",
        hint: tx(`Sale en el arte de otras cartas`, "Appears in the art of other cards"),
        list: groups.cameo,
      },
      {
        key: "own",
        title: tx(`Cartas de ${character.name}`, `${character.name} cards`),
        hint: tx("Llevan su nombre", "Carry their name"),
        list: groups.own,
      },
      {
        key: "other",
        title: tx("Otras", "Other"),
        hint: tx("Lo mencionan en el texto o el tema", "Mentioned in the text or theme"),
        list: groups.other,
      },
    ] as const
  )
    .filter((section) => group === "all" || group === section.key)
    .map((section) => ({ ...section, list: sortCards(section.list.filter(passOwned)) }))
    .filter((section) => section.list.length > 0);

  const tabs: { key: Group; label: string; count: number }[] = [
    { key: "all" as Group, label: tx("Todas", "All"), count: cards.length },
    { key: "cameo" as Group, label: "Cameos", count: groups.cameo.length },
    { key: "own" as Group, label: tx("Sus cartas", "Their cards"), count: groups.own.length },
    { key: "other" as Group, label: tx("Otras", "Other"), count: groups.other.length },
  ].filter((tab) => tab.key === "all" || tab.count > 0);

  const backQuery = new URLSearchParams();
  if (region !== "US") backQuery.set("region", region);
  if (priceField !== "marketPrice") backQuery.set("priceField", priceField);
  const regionLabel = regionLabelOf(region, lang);

  const percent = cards.length ? (totals.have / cards.length) * 100 : 0;
  // El orden tiene su botón (no es filtro).
  const chips: ActiveFilterChip[] = cameoChips;

  return (
    <div className="w-full font-oh-sans text-oh-ink">
      {/* Vitrina: banda azul marino como /master-sets y /tienda. */}
      <PageBand
        back={<BackLink href={`/master-sets${backQuery.toString() ? `?${backQuery}` : ""}`} label="Cameos" onBar />}
        title={character.name}
        description={
          character.description ||
          tx(
            `${cards.length} cartas donde aparece ${character.name}${region === "all" ? "" : ` · ${regionLabel}`}.`,
            `${cards.length} cards featuring ${character.name}${region === "all" ? "" : ` · ${regionLabel}`}.`
          )
        }
      />
      <div className="mx-auto flex w-full max-w-7xl flex-col px-4 pb-24 md:px-8">
      <div className="oh-rise mt-5 grid grid-cols-2 gap-2.5 md:mt-6 md:grid-cols-4 md:gap-3">
        {signedIn ? (
          <div className="col-span-2 flex min-w-0 flex-col gap-2 rounded-oh-card border border-oh-border bg-oh-surface px-4 py-3 shadow-oh-xs md:col-span-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{tx("Tu colección", "Your collection")}</span>
              <span className="text-xs font-semibold tabular-nums text-oh-heading">{Math.round(percent)}%</span>
            </div>
            <span className="truncate text-[15px] text-oh-subtle">
              {tx("Tienes", "You have")} <span className="text-2xl font-bold tabular-nums text-oh-ink">{totals.have}</span>{" "}
              {tx("de", "of")}{" "}
              <span className="tabular-nums text-oh-ink">{cards.length}</span>
            </span>
            <Progress value={percent} className="h-2" />
          </div>
        ) : (
          <Stat label={tx("La más cara", "Most expensive")} value={totals.top ? usd(priceOf(totals.top, priceField)) : "—"} />
        )}
        <Stat tone="dark" label={tx("Juntarlas todas", "Collect them all")} value={usd(totals.value)} />
        <Stat label={tx("Cartas", "Cards")} value={cards.length} />
        <Stat label="Cameos" value={groups.cameo.length} />
      </div>

      {/* Qué ver (pastillas) + Ordenar + Filtros (idioma, precio); se queda arriba al bajar. */}
      <div className="sticky top-0 z-20 -mx-4 mt-5 oh-sticky-bar flex flex-col gap-3 bg-oh-bg px-4 py-3 md:-mx-8 md:mt-6 md:px-8">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <ChipRow>
              {tabs.map((tab) => (
                <Chip key={tab.key} active={group === tab.key} onClick={() => setGroup(tab.key)} count={tab.count}>
                  {tab.label}
                </Chip>
              ))}
              {signedIn && (
                <>
                  <span className="mx-1 w-px self-stretch bg-oh-border" aria-hidden />
                  <Chip active={owned === "have"} onClick={() => setOwned(owned === "have" ? "all" : "have")} count={totals.have}>
                    {tx("Tengo", "I have")}
                  </Chip>
                  <Chip
                    active={owned === "missing"}
                    onClick={() => setOwned(owned === "missing" ? "all" : "missing")}
                    count={cards.length - totals.have}
                  >
                    {tx("Me faltan", "Missing")}
                  </Chip>
                </>
              )}
            </ChipRow>
          </div>
          <SortButton
            options={SORTS.map((item) => ({ value: item.key, label: lang === "en" ? item.labelEn : item.label }))}
            value={sort}
            defaultValue="price-desc"
            onChange={(value) => setSort(value)}
          />
          <FiltersButton count={chips.length} onClick={() => setFiltersOpen(true)} />
        </div>
        <ActiveFilterChips chips={chips} onClearAll={() => set({ region: "US", priceField: "marketPrice" })} />
      </div>
      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        canClear={chips.length > 0}
        onClear={() => set({ region: "US", priceField: "marketPrice" })}
        applyLabel={tx("Ver cartas", "Show cards")}
      >
        <CameoFilterSections region={region} priceField={priceField} />
      </FilterPanel>

      {/* Cartas */}
      <div className={cn("flex flex-col gap-8 pt-4 transition-opacity md:gap-10 md:pt-6", pending && "opacity-50")}>
        {sections.length === 0 ? (
          <div className="rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={tx("Nada por aquí", "Nothing here")}
              description={
                cards.length === 0
                  ? tx("No hay cartas en este idioma: prueba con «Todas».", "No cards in this language: try “All”.")
                  : tx("Prueba con otro filtro.", "Try another filter.")
              }
            />
          </div>
        ) : (
          sections.map((section) => (
            <section key={section.key} className="flex flex-col gap-3 md:gap-4">
              {(group === "all" || sections.length > 1) && (
                <div className="flex items-end justify-between gap-3 border-b border-oh-border pb-2.5">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <DisplayTitle as="h2" className="truncate text-[22px] md:text-[28px]">
                      {section.title}
                    </DisplayTitle>
                    <span className="text-[13px] text-oh-subtle">{section.hint}</span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="font-oh-mono text-sm font-semibold tabular-nums text-oh-gold-ink md:text-base">
                      {usd(section.list.reduce((sum, card) => sum + (priceOf(card, priceField) ?? 0), 0))}
                    </span>
                    <span className="text-xs text-oh-subtle">
                      <span className="font-oh-mono tabular-nums">{section.list.length}</span> {tx("cartas", "cards")}
                    </span>
                  </div>
                </div>
              )}
              <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 md:grid-cols-5 md:gap-x-4 md:gap-y-6 lg:grid-cols-6 xl:grid-cols-7">
                {section.list.map((card, index) => (
                  <li key={card.id} className="oh-rise" style={{ "--i": index } as CSSProperties}>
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

      <ResponsiveModal
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected?.name ?? ""}
        description={
          selected ? (
            <span className="font-oh-mono text-[13px] tabular-nums">
              {selected.code} · {setOf(selected)}
              {selected.region ? ` · ${selected.region}` : ""}
            </span>
          ) : undefined
        }
        size="lg"
      >
        {selected && <CardSheet card={selected} signedIn={signedIn} characterName={character.name} />}
      </ResponsiveModal>
      </div>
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
      className={cn("aspect-[5/7] w-full bg-oh-muted object-cover", className)}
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
  const { tx, lang } = useI18n();
  const variant = variantOf(card, lang);
  const missing = signedIn && !card.owned;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="oh-press group flex w-full flex-col gap-1.5 rounded-xl text-left outline-none"
      aria-label={`${card.name} ${card.code}${
        signedIn ? (card.owned ? tx(", la tienes", ", you have it") : tx(", te falta", ", missing")) : ""
      }`}
    >
      <span
        className={cn(
          "oh-sheen relative block overflow-hidden rounded-[10px] shadow-oh-xs ring-1 ring-oh-border transition duration-300 ease-oh group-focus-visible:ring-2 group-focus-visible:ring-oh-gold [@media(hover:hover)]:group-hover:-translate-y-1 [@media(hover:hover)]:group-hover:shadow-oh-card",
        )}
      >
        <CardImage
          src={card.src}
          alt={card.name}
          size="small"
          eager={eager}
          className={cn(
            "transition-[filter,opacity] duration-300",
            missing && "opacity-75 grayscale-[0.65] [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:grayscale-0",
          )}
        />
        {variant && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-oh-raised/90 px-2 py-0.5 text-[10px] font-semibold text-oh-ink shadow-oh-xs backdrop-blur-sm">
            {variant}
          </span>
        )}
        {signedIn && card.owned && (
          <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-oh-ok text-oh-surface shadow-oh-xs ring-2 ring-oh-surface">
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col px-0.5">
        <span className={cn("font-oh-mono text-[13px] font-semibold tabular-nums md:text-sm", missing ? "text-oh-subtle" : "text-oh-gold-ink")}>
          {usd(price)}
        </span>
        <span className="truncate text-[11px] text-oh-subtle">
          <span className="font-oh-mono tabular-nums">{card.code}</span>
          <span className="hidden sm:inline"> · {card.name}</span>
        </span>
      </span>
    </button>
  );
}

function CardSheet({ card, signedIn, characterName }: { card: MasterSetDetailCard; signedIn: boolean; characterName: string }) {
  const { tx, lang } = useI18n();
  const variant = variantOf(card, lang) ?? "Base";
  const relations = card.relationTypes.map((type) =>
    type === "DEPICTED_IN_ART"
      ? tx(`${characterName} sale en el arte`, `${characterName} appears in the art`)
      : type === "MENTIONED_IN_NAME"
        ? tx(`Carta de ${characterName}`, `${characterName} card`)
        : lang === "en"
          ? RELATION_EN[type] ?? type
          : getMasterSetRelationTypeLabel(type)
  );
  return (
    <div className="grid gap-5 pb-2 pt-1 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:gap-7">
      <div className="mx-auto w-[64%] max-w-[300px] md:w-full">
        <CardImage
          src={card.src}
          alt={card.name}
          size="large"
          eager
          className="oh-fade rounded-xl shadow-oh-card ring-1 ring-oh-border"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="gold">{variant}</Badge>
          {card.rarity && <Badge>{card.rarity}</Badge>}
          {card.category && <Badge>{card.category}</Badge>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Stat tone="dark" label="Market Price" value={usd(card.marketPrice)} />
          <Stat label="Listed Median" value={usd(card.midPrice)} />
        </div>

        <div className="flex flex-col gap-1.5 rounded-oh-card bg-oh-muted px-4 py-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{tx("Por qué está aquí", "Why it's here")}</span>
          {relations.map((text) => (
            <span key={text} className="text-sm font-medium text-oh-ink">
              {text}
            </span>
          ))}
        </div>

        {signedIn && (
          <div
            className={cn(
              "flex items-center gap-2 rounded-oh-card px-4 py-3 text-sm font-semibold",
              card.owned ? "bg-oh-ok-soft text-oh-ok" : "bg-oh-muted text-oh-subtle",
            )}
          >
            {card.owned ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : null}
            {card.owned ? tx("La tienes en tu colección", "It's in your collection") : tx("Todavía no la tienes", "You don't have it yet")}
          </div>
        )}
        <span className="text-xs text-oh-subtle">
          {tx("Precios de TCGplayer en dólares, se actualizan cada día.", "TCGplayer prices in US dollars, updated daily.")}
        </span>
      </div>
    </div>
  );
}
