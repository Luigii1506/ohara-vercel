"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ticket, Users } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople, type FoundPerson } from "@/components/customers/useFindPeople";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { PersonDrawer } from "@/components/juegos/studio/PersonDrawer";
import { Switch } from "@/components/juegos/studio/parts";
import { LEVELS, chestApi, dayLabel, errorText, fichasLabel, liveLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { STUDIO_TD, STUDIO_TH, STUDIO_TR, StudioBadge, StudioBanner, StudioButton, StudioCard, StudioChips, StudioEmpty, StudioPage, StudioSearchInput, StudioSelect, StudioStatStrip, StudioTable, StudioToolbar } from "@/components/studio/ui";
import type { FichaProduct } from "@/lib/chests/fichas";
import type { GamePerson, PeopleBoard } from "@/lib/chests/people";
import { FICHA_DAYS } from "@/lib/chests/rules";
import { foldName } from "@/lib/customers/names";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → Personas (dueño 2026-12-27: «poder ver sus fichas»): cuántas tiene cada quien, cuándo vencen y qué jugó. Tocar a alguien
 * abre su historia y sus fichas (− / +). «Qué da ficha» = qué productos la dan.
 */
const POLL_MS = 5000;
const SOON_MS = 5 * 24 * 3600_000;

const FILTERS = {
  all: { label: "Todos", is: () => true },
  fichas: { label: "Con fichas", is: (p: GamePerson) => p.fichas > 0 },
  here: { label: "Adentro", is: (p: GamePerson) => p.here },
  played: { label: "Ya jugaron", is: (p: GamePerson) => p.played > 0 },
  won: { label: "Ganaron", is: (p: GamePerson) => p.won > 0 || p.prizes.length > 0 },
} as const;
type Filter = keyof typeof FILTERS;
const SORTS = {
  fichas: { label: "Más fichas", by: (a: GamePerson, b: GamePerson) => b.fichas - a.fichas || b.lastAt.localeCompare(a.lastAt) },
  soon: { label: "Vencen antes", by: (a: GamePerson, b: GamePerson) => (a.expiresAt ?? "9").localeCompare(b.expiresAt ?? "9") },
  won: { label: "Más ganadas", by: (a: GamePerson, b: GamePerson) => b.won - a.won || b.berries - a.berries },
  berries: { label: "Más Berries", by: (a: GamePerson, b: GamePerson) => b.berries - a.berries },
  recent: { label: "Lo más nuevo", by: (a: GamePerson, b: GamePerson) => b.lastAt.localeCompare(a.lastAt) },
} as const;
type Sort = keyof typeof SORTS;

export default function PeopleClient() {
  const [board, setBoard] = useState<PeopleBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("fichas");
  const [person, setPerson] = useState<number | null>(null);
  const [products, setProducts] = useState(false);
  const wanted = useRef<string | null>(null);
  const desktop = useIsDesktopNow();
  const { people: found } = useFindPeople(query);

  const load = useCallback(async () => {
    const live = wanted.current;
    try {
      const next = await chestApi<PeopleBoard>(`?${new URLSearchParams({ people: "1", ...(live ? { live } : {}) })}`);
      if (live !== wanted.current) return;
      setBoard(next);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const people = useMemo(() => board?.people ?? [], [board]);
  const shown = useMemo(() => {
    const q = foldName(query.replace(/^@+/, "").trim());
    return people.filter((p) => FILTERS[filter].is(p) && (!q || foldName(p.name).includes(q))).sort(SORTS[sort].by);
  }, [people, filter, query, sort]);
  // Quien no tiene fichas ni ha jugado: para darle una.
  const others = found.filter((p) => !people.some((x) => x.id === p.customerId)).slice(0, 6);
  const openFound = (p: FoundPerson) => void ensurePerson(p).then(setPerson, (e) => setError(errorText(e)));

  if (!board) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;
  const sum = (of: (p: GamePerson) => number) => people.reduce((total, p) => total + of(p), 0);
  const who = (p: GamePerson) => (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar url={p.avatarUrl} name={p.name} size={30} />
      <span className="truncate font-medium text-st-ink">@{p.name}</span>
      {p.level ? <StudioBadge tone="gold">{LEVELS[p.level]}</StudioBadge> : null}
      {p.here ? <StudioBadge tone="success">Adentro</StudioBadge> : null}
    </div>
  );
  const ends = (p: GamePerson) => (p.expiresAt ? <span className={cn("whitespace-nowrap", Date.parse(p.expiresAt) - Date.now() < SOON_MS ? "text-st-warn-ink" : "text-st-text")}>{dayLabel(p.expiresAt)}</span> : "—");
  const prizes = (p: GamePerson) => p.prizes.map((x) => x.code || x.name).join(", ");

  return (
    <StudioPage>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      <StudioStatStrip
        items={[
          { label: "Fichas sin usar", value: sum((p) => p.fichas), tone: "gold", sub: `de ${people.filter((p) => p.fichas).length} personas` },
          { label: "Adentro ahorita", value: people.filter((p) => p.here).length },
          { label: "Jugadas", value: sum((p) => p.played), sub: `por ${people.filter((p) => p.played).length} personas` },
          { label: "Berries que ganaron", value: sum((p) => p.berries).toLocaleString("es-MX"), sub: `${sum((p) => p.prizes.length)} premios` },
        ]}
      />
      <StudioToolbar
        className="max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch"
        left={
          <>
            <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" className="w-full sm:w-56" containerClassName="max-sm:w-full" />
            <StudioChips
              className="max-sm:-mx-1 max-sm:w-[calc(100%+0.5rem)] max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-1 max-sm:[&>*]:shrink-0"
              label="Filtrar personas"
              value={filter}
              onChange={setFilter}
              options={(Object.keys(FILTERS) as Filter[]).map((value) => ({ value, label: FILTERS[value].label, count: people.filter(FILTERS[value].is).length }))}
            />
          </>
        }
        right={
          <>
            <StudioSelect
              aria-label="Live"
              value={board.liveId ?? "all"}
              onChange={(e) => {
                wanted.current = e.target.value;
                void load();
              }}
              className="max-sm:min-w-0 max-sm:flex-1 sm:w-48"
            >
              <option value="all">Todos los lives</option>
              {board.lives.map((l) => (
                <option key={l.id} value={l.id}>
                  {liveLabel(l)}
                  {l.plays ? ` (${l.plays})` : ""}
                </option>
              ))}
            </StudioSelect>
            <StudioSelect aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="max-sm:min-w-0 max-sm:flex-1 sm:w-40">
              {(Object.keys(SORTS) as Sort[]).map((value) => (
                <option key={value} value={value}>
                  {SORTS[value].label}
                </option>
              ))}
            </StudioSelect>
            <StudioButton className="max-sm:w-full" onClick={() => setProducts(true)}>
              <Ticket className="h-4 w-4" /> Qué da ficha
            </StudioButton>
          </>
        }
      />

      {!shown.length ? (
        others.length ? null : (
          <StudioCard>
            <StudioEmpty icon={Users} title={people.length ? "Nadie con ese filtro" : "Todavía nadie tiene fichas"} description={people.length ? undefined : "Salen solos con cada sobre que se compre en el live."} />
          </StudioCard>
        )
      ) : desktop ? (
        <StudioTable minWidth={760}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Persona</th>
              <th className={cn(STUDIO_TH, "text-right")}>Fichas</th>
              <th className={STUDIO_TH}>Vencen</th>
              <th className={cn(STUDIO_TH, "text-right")}>Jugó</th>
              <th className={cn(STUDIO_TH, "text-right")}>Ganó</th>
              <th className={cn(STUDIO_TH, "text-right")}>Berries</th>
              <th className={STUDIO_TH}>Premios</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className={cn(STUDIO_TR, "cursor-pointer")} onClick={() => setPerson(p.id)}>
                <td className={STUDIO_TD}>
                  <button type="button" className="max-w-full" onClick={() => setPerson(p.id)}>
                    {who(p)}
                  </button>
                </td>
                <td className={cn(STUDIO_TD, "text-right text-base font-semibold tabular-nums", p.fichas ? "text-st-ink" : "text-st-faint")}>{p.fichas}</td>
                <td className={STUDIO_TD}>{ends(p)}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>{p.played || "—"}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums", p.won && "font-semibold text-st-gold-ink")}>{p.won || "—"}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>{p.berries || "—"}</td>
                <td className={cn(STUDIO_TD, "max-w-[220px] truncate")}>{prizes(p) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard className="divide-y divide-st-border-soft">
          {shown.map((p) => (
            <button key={p.id} type="button" onClick={() => setPerson(p.id)} className="flex w-full flex-col gap-1.5 p-4 text-left">
              {who(p)}
              <span className="text-[13px] tabular-nums text-st-text">{[fichasLabel(p.fichas), p.expiresAt ? `vencen ${dayLabel(p.expiresAt)}` : "", p.played ? `jugó ${p.played}` : "", p.won ? `ganó ${p.won}` : "", p.berries ? `${p.berries} ฿` : ""].filter(Boolean).join(" · ")}</span>
              {p.prizes.length ? <span className="text-[13px] font-medium text-st-gold-ink">Ganó {prizes(p)}</span> : null}
            </button>
          ))}
        </StudioCard>
      )}

      {others.length ? (
        <StudioCard>
          <h2 className="border-b border-st-border-soft px-4 py-2.5 text-sm font-semibold text-st-ink">Sin fichas</h2>
          <ul className="divide-y divide-st-border-soft">
            {others.map((p) => (
              <li key={p.key} className="flex items-center gap-2.5 px-4 py-2.5">
                <Avatar url={p.avatarUrl} name={p.name} size={30} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-st-ink">{personTitle(p)}</span>
                  <span className="truncate text-xs text-st-subtle">{personHint(p)}</span>
                </div>
                <StudioButton size="sm" onClick={() => openFound(p)}>
                  Abrir
                </StudioButton>
              </li>
            ))}
          </ul>
        </StudioCard>
      ) : null}

      <PersonDrawer id={person} onClose={() => setPerson(null)} onChange={() => void load()} />
      <ProductsDrawer open={products} onClose={() => setProducts(false)} onChange={() => void load()} />
    </StudioPage>
  );
}

/** Qué productos dan ficha: los de la lista fija (lib/chests/fichas-productos.json) y lo demás que se vendió; cada uno se puede prender o apagar. */
function ProductsDrawer({ open, onClose, onChange }: { open: boolean; onClose: () => void; onChange: () => void }) {
  const [products, setProducts] = useState<FichaProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setError(null);
    chestApi<{ products: FichaProduct[] }>("?products=1").then((next) => setProducts(next.products), (e) => setError(errorText(e)));
  }, [open]);
  const set = async (product: FichaProduct, on: boolean) => {
    // En su lugar, para que no brinque: el orden se acomoda al volver a abrir.
    const mark = (value: boolean) => setProducts((now) => now?.map((p) => (p.key === product.key ? { ...p, on: value } : p)) ?? null);
    mark(on);
    try {
      await chestApi("", { op: "product", name: product.name, on });
      setError(null);
      onChange();
    } catch (e) {
      mark(!on);
      setError(errorText(e));
    }
  };
  return (
    <DrawerFrame open={open} title="Qué da ficha" onClose={onClose}>
      <p className="text-[13px] text-st-subtle">Tu lista de productos y lo que has vendido en los últimos {FICHA_DAYS} días. Al apagar uno se van las que dio y nadie ha usado.</p>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {products ? (
        products.length ? (
          <ul className="flex flex-col divide-y divide-st-border-soft">
            {products.map((p) => (
              <li key={p.key} className="py-2.5">
                <Switch label={p.name} hint={[p.orders === 0 ? "Sin compras todavía" : p.orders === 1 ? "1 compra" : `${p.orders} compras`, p.on ? `da ${p.gives.length > 1 ? `${new Intl.ListFormat("es", { type: "disjunction" }).format(p.gives.map(String))} fichas, según la opción` : fichasLabel(p.gives[0])}` : ""].filter(Boolean).join(" · ")} checked={p.on} onChange={(on) => void set(p, on)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-[13px] text-st-subtle">Todavía no hay compras.</p>
        )
      ) : error ? null : (
        <div className="h-40 animate-pulse rounded-st-md bg-st-muted" />
      )}
    </DrawerFrame>
  );
}
