"use client";

import React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import {
  categoryOptions,
  colorOptions,
  costOptions,
  effectsOptions,
  rarityOptions,
  setCodesOptions,
  setOptions,
} from "@/helpers/constants";
import { getColors } from "@/helpers/functions";
import { Chip } from "@/components/oh/primitives";
import { rarityStyle } from "@/components/card-list/rarity";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { Lang } from "@/lib/i18n/lang";

/**
 * Lo de adentro de cada filtro a la vista (dueño 2026-12-21, eligió el diseño «A + Mostrar» en el lienzo): cada filtro
 * con la forma que le queda a SUS opciones, no una pared de pastillas iguales. Código agrupado (lo más nuevo, booster,
 * extra, mazos de inicio), Color con muestras grandes + «Rojo o Azul / Rojo y Azul», Tipo y Rareza en cuadros, Costo
 * como teclado de números, Efecto con los más usados arriba. Lo elegido = borde marino + palomita. Lo usa
 * `CardQuickFilters` (menú en escritorio, hoja en celular).
 */

type Opt = { value: string; label: string };

/* ───────────────────────────── Inglés de las opciones ─────────────────────────────
 * Las opciones de `helpers/constants` traen la etiqueta en español; en inglés se arma con su `value` (que ya es el
 * nombre en inglés del juego: «3 Cost», «Slash», «Leader»…). */

const COLOR_EN: Record<string, string> = {
  red: "Red",
  green: "Green",
  blue: "Blue",
  purple: "Purple",
  black: "Black",
  yellow: "Yellow",
};
const CATEGORY_EN: Record<string, string> = { DON: "DON!!" };
const TRIGGER_EN: Record<string, string> = { Trigger: "With Trigger", "No trigger": "No Trigger" };

export type CardOptionKind = "color" | "category" | "cost" | "power" | "counter" | "trigger" | "attribute" | "block" | "effect" | "plain";

/** La etiqueta de una opción en el idioma de la página (en español, la de siempre). */
export function cardOptionLabel(kind: CardOptionKind, option: Opt, lang: Lang): string {
  if (lang === "es") return option.label;
  const v = option.value;
  switch (kind) {
    case "color":
      return COLOR_EN[v] ?? option.label;
    case "category":
      return CATEGORY_EN[v] ?? v;
    case "cost":
      return `Cost ${v.replace(/\s*Cost$/i, "")}`;
    case "power":
      return `Power ${v.replace(/\s*Power$/i, "")}`;
    case "counter":
      return v === "No counter" ? "No Counter" : option.label;
    case "trigger":
      return TRIGGER_EN[v] ?? option.label;
    case "attribute":
    case "effect":
      return v;
    case "block":
      return /rotado/i.test(option.label) ? `Block ${v} (rotated)` : `Block ${v}`;
    default:
      return option.label;
  }
}

/** Las opciones con su etiqueta en el idioma de la página; `search` conserva las dos para buscar en cualquiera. */
export function localizeCardOptions(options: Opt[], kind: CardOptionKind, lang: Lang) {
  return options.map((option) => ({
    value: option.value,
    label: cardOptionLabel(kind, option, lang),
    search: `${option.label} ${option.value}`,
  }));
}

const toggleIn = (list: string[], value: string) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

/** Cuadro elegible: blanco con borde; elegido = borde marino + palomita arriba a la derecha. */
function Tile({
  selected,
  disabled,
  onClick,
  className,
  children,
  label,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
  /** Para lectores de pantalla cuando el contenido es solo visual. */
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "oh-press relative flex min-w-0 items-center justify-center rounded-oh-control border bg-oh-surface text-oh-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-40",
        selected
          ? "border-oh-primary ring-1 ring-inset ring-oh-primary"
          : "border-oh-border-strong hover:bg-oh-muted",
        className,
      )}
    >
      {children}
      {selected ? (
        <span
          aria-hidden
          className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-oh-primary text-oh-on-primary"
        >
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      ) : null}
    </button>
  );
}

function GroupTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-oh-subtle">{children}</h4>
      {aside}
    </div>
  );
}

function MoreLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 self-start text-sm font-semibold text-oh-gold-ink underline-offset-4 hover:underline"
    >
      {children}
      <ChevronDown className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="flex h-11 items-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface px-3 text-oh-subtle focus-within:border-oh-primary focus-within:ring-2 focus-within:ring-oh-primary/15">
      <Search className="h-4 w-4 shrink-0" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-base text-oh-ink outline-none placeholder:text-oh-subtle md:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
    </label>
  );
}

/* ───────────────────────────── Código ───────────────────────────── */

/** «OP18» → «The Dominance of God» (de `setOptions`, sin el código ni «One Piece»). */
const SET_NAMES: Record<string, string> = Object.fromEntries(
  (setOptions as Opt[]).map((option) => [
    option.value,
    option.label
      .replace(new RegExp(`^${option.value}\\s*`), "")
      .replace(/^One Piece( Card)?\s+/i, "")
      .trim(),
  ]),
);
export const setNameOf = (code: string) => SET_NAMES[code] ?? "";

const CODES = (setCodesOptions as Opt[]).map((option) => option.value);
const byNewest = (prefix: string) =>
  CODES.filter((code) => code.startsWith(prefix) && /\d$/.test(code)).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
const OP_CODES = byNewest("OP");
const EB_CODES = byNewest("EB");
const PRB_CODES = byNewest("PRB");
const ST_CODES = byNewest("ST").reverse();
const OTHER_CODES = CODES.filter(
  (code) => !OP_CODES.includes(code) && !EB_CODES.includes(code) && !PRB_CODES.includes(code) && !ST_CODES.includes(code),
);
const codeLabel = (code: string) => (setCodesOptions as Opt[]).find((option) => option.value === code)?.label ?? code;

export function CodePicker({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const { tx } = useI18n();
  const [query, setQuery] = React.useState("");
  const [allOp, setAllOp] = React.useState(false);
  const [allSt, setAllSt] = React.useState(false);
  const toggle = (code: string) => onChange(toggleIn(selected, code));
  const q = query.trim().toLowerCase();

  const codeTile = (code: string) => (
    <Tile key={code} selected={selected.includes(code)} onClick={() => toggle(code)} className="h-11 px-1 text-sm font-semibold tabular-nums">
      {codeLabel(code)}
    </Tile>
  );
  const grid = (codes: string[]) => <div className="grid grid-cols-4 gap-2">{codes.map(codeTile)}</div>;

  if (q) {
    const matches = CODES.filter((code) => `${code} ${codeLabel(code)} ${setNameOf(code)}`.toLowerCase().includes(q));
    return (
      <div className="flex flex-col gap-4">
        <SearchBox value={query} onChange={setQuery} placeholder={tx("Buscar set: OP18, EB05, ST21…", "Search set: OP18, EB05, ST21…")} />
        {matches.length ? grid(matches) : <p className="text-sm text-oh-subtle">{tx(`Nada con «${query}».`, `Nothing matches “${query}”.`)}</p>}
      </div>
    );
  }

  const newest = [OP_CODES[0], EB_CODES[0]].filter(Boolean);
  // Lo elegido siempre se ve aunque su grupo esté cerrado.
  const opVisible = allOp ? OP_CODES : Array.from(new Set([...OP_CODES.slice(0, 8), ...OP_CODES.filter((code) => selected.includes(code))]));
  const stVisible = allSt ? ST_CODES : ST_CODES.filter((code) => selected.includes(code));
  return (
    <div className="flex flex-col gap-5">
      <SearchBox value={query} onChange={setQuery} placeholder={tx("Buscar set: OP18, EB05, ST21…", "Search set: OP18, EB05, ST21…")} />
      <section className="flex flex-col gap-2.5">
        <GroupTitle>{tx("Lo más nuevo", "Newest")}</GroupTitle>
        <div className="grid grid-cols-2 gap-2">
          {newest.map((code) => (
            <Tile
              key={code}
              selected={selected.includes(code)}
              onClick={() => toggle(code)}
              className="h-auto min-h-[64px] flex-col items-start justify-center gap-0.5 px-3 py-2.5 text-left"
            >
              <span className="text-base font-bold tabular-nums text-oh-heading">{code}</span>
              <span className="line-clamp-2 pr-4 text-xs leading-snug text-oh-subtle">{setNameOf(code)}</span>
            </Tile>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-2.5">
        <GroupTitle>Booster</GroupTitle>
        {grid(opVisible)}
        {!allOp && OP_CODES.length > opVisible.length ? (
          <MoreLink onClick={() => setAllOp(true)}>{tx(`Ver los ${OP_CODES.length}`, `Show all ${OP_CODES.length}`)}</MoreLink>
        ) : null}
      </section>
      <section className="flex flex-col gap-2.5">
        <GroupTitle>Extra booster</GroupTitle>
        {grid(EB_CODES)}
      </section>
      {PRB_CODES.length || OTHER_CODES.length ? (
        <section className="flex flex-col gap-2.5">
          <GroupTitle>{tx("Premium y promos", "Premium & promos")}</GroupTitle>
          {grid([...PRB_CODES, ...OTHER_CODES])}
        </section>
      ) : null}
      <section className="flex flex-col gap-2.5">
        <GroupTitle>{tx("Mazos de inicio", "Starter decks")}</GroupTitle>
        {stVisible.length ? grid(stVisible) : null}
        {!allSt ? (
          <MoreLink onClick={() => setAllSt(true)}>
            {tx(`Ver los ${ST_CODES.length} (ST01–ST${ST_CODES.length})`, `Show all ${ST_CODES.length} (ST01–ST${ST_CODES.length})`)}
          </MoreLink>
        ) : null}
      </section>
    </div>
  );
}

/* ───────────────────────────── Color ───────────────────────────── */

/** Nombres en el orden de siempre (Rojo, Verde, Azul…), no en el que se tocaron: «Rojo y Azul». */
const colorNames = (selected: string[], lang: Lang = "es") =>
  (colorOptions as Opt[])
    .filter((option) => selected.includes(option.value))
    .map((option) => cardOptionLabel("color", option, lang));

export function ColorPicker({
  selected,
  onChange,
  disabled,
  matchAll,
  onMatchAllChange,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: string[];
  /** «Rojo y Azul» (la carta trae todos) vs «Rojo o Azul» (cualquiera). Sin `onMatchAllChange` no se ofrece. */
  matchAll?: boolean;
  onMatchAllChange?: (next: boolean) => void;
}) {
  const { tx, lang } = useI18n();
  const names = colorNames(selected, lang);
  const pair = names.length > 2 ? `${names.slice(0, -1).join(", ")} ${"%s"} ${names[names.length - 1]}` : `${names[0]} %s ${names[1]}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        {(colorOptions as Opt[]).map((option) => (
          <Tile
            key={option.value}
            selected={selected.includes(option.value)}
            disabled={disabled?.includes(option.value)}
            onClick={() => onChange(toggleIn(selected, option.value))}
            className="h-auto flex-col gap-1.5 py-3"
          >
            <span
              aria-hidden
              className="h-8 w-8 rounded-full ring-1 ring-black/10"
              style={{ backgroundColor: getColors(option.value) }}
            />
            <span className="text-sm font-semibold">{cardOptionLabel("color", option, lang)}</span>
          </Tile>
        ))}
      </div>
      {onMatchAllChange && selected.length >= 2 ? (
        <div className="oh-fade flex flex-col gap-2">
          <GroupTitle>{tx("Que tenga", "Must have")}</GroupTitle>
          <div className="grid grid-cols-2 gap-2">
            <Tile selected={!matchAll} onClick={() => onMatchAllChange(false)} className="h-auto flex-col items-start gap-0.5 px-3 py-2.5 text-left">
              <span className="pr-4 text-sm font-semibold">{pair.replace("%s", tx("o", "or"))}</span>
              <span className="text-xs text-oh-subtle">{tx("Cualquiera de esos colores", "Any of those colors")}</span>
            </Tile>
            <Tile selected={!!matchAll} onClick={() => onMatchAllChange(true)} className="h-auto flex-col items-start gap-0.5 px-3 py-2.5 text-left">
              <span className="pr-4 text-sm font-semibold">{pair.replace("%s", tx("y", "and"))}</span>
              <span className="text-xs text-oh-subtle">{tx("Cartas de varios colores", "Multicolor cards")}</span>
            </Tile>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Lo que dice el botón de Color: «Rojo», «Rojo +1» o «Rojo y Azul». */
export function colorSummary(selected: string[], matchAll?: boolean, lang: Lang = "es"): string | undefined {
  if (selected.length === 0) return undefined;
  const names = colorNames(selected, lang);
  if (names.length === 1) return names[0];
  if (matchAll) {
    if (lang === "en") return names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]} and ${names.length - 1} more`;
    return names.length === 2 ? `${names[0]} y ${names[1]}` : `${names[0]} y ${names.length - 1} más`;
  }
  return `${names[0]} +${names.length - 1}`;
}

/* ───────────────────────────── Tipo ───────────────────────────── */

const CATEGORY_HINT: Record<string, string> = {
  Leader: "Encabeza el mazo",
  Character: "Atacan y bloquean",
  Event: "Un efecto y se va",
  Stage: "Se queda en la mesa",
  DON: "Las cartas de energía",
};
const CATEGORY_HINT_EN: Record<string, string> = {
  Leader: "Leads the deck",
  Character: "Attack and block",
  Event: "One effect, then gone",
  Stage: "Stays on the field",
  DON: "The energy cards",
};

export function CategoryPicker({
  selected,
  onChange,
  disabled,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: string[];
}) {
  const { lang } = useI18n();
  const hints = lang === "en" ? CATEGORY_HINT_EN : CATEGORY_HINT;
  return (
    <div className="grid grid-cols-2 gap-2">
      {(categoryOptions as Opt[]).map((option) => (
        <Tile
          key={option.value}
          selected={selected.includes(option.value)}
          disabled={disabled?.includes(option.value)}
          onClick={() => onChange(toggleIn(selected, option.value))}
          className="h-auto min-h-[60px] flex-col items-start justify-center gap-0.5 px-3 py-2.5 text-left"
        >
          <span className="pr-4 text-[15px] font-semibold">{cardOptionLabel("category", option, lang)}</span>
          {hints[option.value] ? <span className="text-xs text-oh-subtle">{hints[option.value]}</span> : null}
        </Tile>
      ))}
    </div>
  );
}

/* ───────────────────────────── Costo ───────────────────────────── */

export function CostPad({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const { tx, lang } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-6 gap-2">
        {(costOptions as Opt[]).map((option) => {
          const number = option.label.replace(/^Costo\s*/i, "");
          return (
            <Tile
              key={option.value}
              selected={selected.includes(option.value)}
              onClick={() => onChange(toggleIn(selected, option.value))}
              label={cardOptionLabel("cost", option, lang)}
              className="aspect-square h-auto text-lg font-bold tabular-nums"
            >
              {number}
            </Tile>
          );
        })}
      </div>
      <p className="text-xs text-oh-subtle">{tx("Puedes elegir varios.", "You can pick more than one.")}</p>
    </div>
  );
}

/* ───────────────────────────── Rareza ───────────────────────────── */

const RARITY_ES: Record<string, string> = {
  Leader: "Líder",
  Common: "Común",
  Uncommon: "Poco común",
  Rare: "Rara",
  "Super Rare": "Súper rara",
  "Secret Rare": "Secreta",
  Promo: "Promo",
};

export function RarityPicker({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const { lang } = useI18n();
  return (
    <div className="grid grid-cols-3 gap-2">
      {(rarityOptions as Opt[]).map((option) => {
        const style = rarityStyle(option.value);
        return (
          <Tile
            key={option.value}
            selected={selected.includes(option.value)}
            onClick={() => onChange(toggleIn(selected, option.value))}
            className="h-auto flex-col gap-0.5 px-1 py-3"
          >
            <span className={cn("text-lg font-extrabold tracking-tight", style?.className ?? "text-oh-heading")}>
              {style?.short ?? option.label}
            </span>
            <span className="text-xs text-oh-subtle">{lang === "en" ? option.value : RARITY_ES[option.value] ?? option.value}</span>
          </Tile>
        );
      })}
    </div>
  );
}

/* ───────────────────────────── Efecto ───────────────────────────── */

const POPULAR_EFFECTS = ["Blocker", "Rush", "On Play", "When Attacking", "Activate: Main", "Trigger", "Banish", "Double Attack"];

export function EffectPicker({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const { tx, lang } = useI18n();
  const [query, setQuery] = React.useState("");
  const all = (effectsOptions as Opt[]).filter((option) => option.value);
  const q = query.trim().toLowerCase();
  const popular = POPULAR_EFFECTS.filter((value) => all.some((option) => option.value === value));
  const list = [...all]
    .filter((option) => !q || `${option.value} ${option.label}`.toLowerCase().includes(q))
    .sort((a, b) => a.value.localeCompare(b.value, "en"));
  const toggle = (value: string) => onChange(toggleIn(selected, value));
  return (
    <div className="flex flex-col gap-4">
      <SearchBox value={query} onChange={setQuery} placeholder={tx("Buscar efecto (Blocker, Rush…)", "Search effect (Blocker, Rush…)")} />
      {!q ? (
        <section className="flex flex-col gap-2.5">
          <GroupTitle>{tx("Los más usados", "Most used")}</GroupTitle>
          <div className="flex flex-wrap gap-2">
            {popular.map((value) => (
              <Chip key={value} active={selected.includes(value)} onClick={() => toggle(value)}>
                {value}
              </Chip>
            ))}
          </div>
        </section>
      ) : null}
      <section className="flex flex-col gap-1">
        {!q ? <GroupTitle>{tx("Todos (A–Z)", "All (A–Z)")}</GroupTitle> : null}
        {list.length === 0 ? <p className="text-sm text-oh-subtle">{tx(`Nada con «${query}».`, `Nothing matches “${query}”.`)}</p> : null}
        <div className="flex flex-col">
          {list.map((option) => {
            const on = selected.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(option.value)}
                className="flex min-h-11 items-center justify-between gap-3 border-b border-oh-border py-2 text-left outline-none last:border-b-0 focus-visible:bg-oh-muted"
              >
                <span className="flex min-w-0 flex-col">
                  <span className={cn("text-[15px] font-semibold", on ? "text-oh-heading" : "text-oh-ink")}>{option.value}</span>
                  {lang === "es" && option.label && option.label !== option.value ? (
                    <span className="truncate text-xs text-oh-subtle">{option.label}</span>
                  ) : null}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
                    on ? "border-oh-primary bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-surface",
                  )}
                >
                  {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────────── Mostrar ───────────────────────────── */

/** Renglón con interruptor (dentro de «Mostrar»). */
export function SwitchRow({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="oh-press flex min-h-[60px] w-full items-center gap-3 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 py-2.5 text-left outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold text-oh-ink">{label}</span>
        <span className="text-xs text-oh-subtle">{hint}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200",
          on ? "bg-oh-gold" : "bg-oh-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-transform duration-200 ease-oh",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

export type ShowToggle = { on: boolean; onChange: (next: boolean) => void };

/** «Solo legales» + «Solo cartas base». */
export function ShowOptions({ legal, baseOnly }: { legal?: ShowToggle; baseOnly?: ShowToggle }) {
  const { tx } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      {legal ? (
        <SwitchRow
          on={legal.on}
          onChange={legal.onChange}
          label={tx("Solo legales", "Legal only")}
          hint={tx("Solo las que se juegan en Standard", "Only cards playable in Standard")}
        />
      ) : null}
      {baseOnly ? (
        <SwitchRow
          on={baseOnly.on}
          onChange={baseOnly.onChange}
          label={tx("Solo cartas base", "Base cards only")}
          hint={tx("Esconde las alternas", "Hides alt arts")}
        />
      ) : null}
    </div>
  );
}

/** «Legales», «Base» o «Legales · Base» (vacío = nada prendido). */
export function showSummary(legal?: ShowToggle, baseOnly?: ShowToggle, lang: Lang = "es"): string | undefined {
  const parts = [legal?.on ? (lang === "en" ? "Legal" : "Legales") : null, baseOnly?.on ? "Base" : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}
