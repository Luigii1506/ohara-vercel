"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, ChevronRight, Crown, Link2, FolderOpen, MapPin, RefreshCw, Sparkles, StickyNote, Users } from "lucide-react";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";
import { Avatar } from "@/components/live-stream/ui";
import VipDrawer from "@/components/customers/VipDrawer";
import MergeCompareDrawer, { type MergeCandidates } from "@/components/customers/MergeCompareDrawer";
import {
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioIconButton,
  StudioPage,
  StudioSearchInput,
  StudioSelect,
  StudioTable,
} from "@/components/studio/ui";
import ClueList from "@/components/customers/ClueList";
import type { CustomerListItem, CustomerVip } from "@/lib/customers/profile";
import { supportLabel } from "@/lib/customers/supportLabel";
import type { WebAccount } from "@/lib/customers/facts";
import {
  cluesBetween,
  findIn,
  LEVEL_LABEL,
  matchGroups,
  matchLinks,
  notSamePairs,
  pairKey,
  weightOf,
  type MatchGroup,
  type MatchLevel,
} from "@/lib/customers/matching";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { CustomerLabelButton, LabelMenu, LabelNoticeLine } from "@/components/live-stream/labels/LabelControls";
import { LabelPrinterProvider, useLabelPrinterState, type LabelPrinter } from "@/components/live-stream/labels/useLabelPrinter";

/**
 * /studio/clientes: cada persona una vez, con todas sus cuentas (Palmstreet,
 * carpeta, invitado) y lo que Muse sabe de ella (antes Muse → Comunidad).
 * Tocar = su ficha. Aquí viven los VIPs y desde la ficha se une a la gente.
 */

type Filter = "all" | "buyers" | "toShip" | "vip" | "donors" | "chat" | "tiktok" | "notes" | "optout";
type Sort = "recent" | "spent" | "donated" | "chat" | "lives" | "new";

const FILTERS: { key: Filter; label: string }[] = [
  // Se abre aquí: sin quien nunca ha comprado (dueño 2026-12-28). Los demás siguen en «En el chat» y «Todos».
  { key: "buyers", label: "Compraron" },
  { key: "toShip", label: "Por enviar" },
  { key: "vip", label: "VIP" },
  { key: "donors", label: "Donaron" },
  { key: "chat", label: "En el chat" },
  { key: "tiktok", label: "TikTok" },
  { key: "notes", label: "Con notas" },
  { key: "optout", label: "!olvidame" },
  { key: "all", label: "Todos" },
];
const SORTS: { key: Sort; label: string }[] = [
  { key: "recent", label: "Recientes" },
  { key: "spent", label: "Más gastado" },
  { key: "donated", label: "Más donado" },
  { key: "chat", label: "Más mensajes" },
  { key: "lives", label: "Más lives" },
  { key: "new", label: "Nuevos" },
];

const matches = (c: CustomerListItem, filter: Filter) =>
  filter === "buyers"
    ? c.bought
    : filter === "toShip"
      ? c.stats.toShip > 0
      : filter === "vip"
        ? c.vip
        : filter === "donors"
          ? c.support.tips + c.support.gifts > 0
        : filter === "chat"
          ? c.messages > 0
          : filter === "tiktok"
            ? c.identities.some((i) => i.kind === "tt")
            : filter === "notes"
            ? c.hasNotes || c.museNotes
            : filter === "optout"
              ? c.optOut
              : true;

const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const ago = (iso: string | null) => {
  if (!iso) return null;
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} d`;
  if (days < 365) return `hace ${Math.floor(days / 30)} m`;
  return `hace ${Math.floor(days / 365)} a`;
};

/** Antes «No son la misma» se recordaba solo en este navegador (parejas de fichas): se pasa una vez a la base. */
const OLD_NOT_SAME_KEY = "ohara-studio-not-same";
/** Una ficha, o una cuenta web que todavía no tiene (id negativo; se le crea al unirla). */
type Person = CustomerListItem & { webOnly?: boolean };
type Group = MatchGroup<Person>;

const webPerson = (w: WebAccount): Person => ({
  id: -Number(w.key.slice(2)),
  name: w.name,
  avatarUrl: w.avatarUrl,
  identities: [{ key: w.key, label: w.name, kind: "u" }],
  stats: { salesCount: 0, totalMxn: 0, toPack: 0, toShip: 0, lastSaleAt: null },
  support: { tips: 0, tipsMxn: 0, gifts: 0, coins: 0 },
  bought: false,
  vip: false,
  hasAddress: false,
  hasMuse: false,
  messages: 0,
  lastSeenAt: null,
  hasNotes: false,
  museSummary: null,
  museNotes: false,
  lives: 0,
  firstSeenAt: null,
  optOut: false,
  facts: w.facts,
  webOnly: true,
});
const profileHref = (c: Person) => (c.webOnly ? `/studio/clientes/${encodeURIComponent(c.identities[0].key)}?name=${encodeURIComponent(c.name)}` : `/studio/clientes/${c.id}`);
/** La principal de un grupo: con Palmstreet, más compras, más chat. */
const weight = (c: Person) =>
  (c.identities.some((i) => i.kind === "ps") ? 1e9 : 0) + c.stats.salesCount * 1000 + c.messages - (c.webOnly ? 1 : 0);
const byWeight = (group: Group) => [...group.items].sort((a, b) => weight(b) - weight(a));

const lastActivity = (c: CustomerListItem) =>
  Math.max(c.stats.lastSaleAt ? Date.parse(c.stats.lastSaleAt) : 0, c.lastSeenAt ? Date.parse(c.lastSeenAt) : 0);

/** Etiquetas de la Zebra (mismos ajustes que la fila del live): 🖨 en cada cliente. */
export default function CustomersClient() {
  const printer = useLabelPrinterState();
  return (
    <LabelPrinterProvider value={printer}>
      <CustomersList printer={printer} />
    </LabelPrinterProvider>
  );
}

function CustomersList({ printer }: { printer: LabelPrinter }) {
  const [items, setItems] = useState<CustomerListItem[] | null>(null);
  const [vips, setVips] = useState<CustomerVip[]>([]);
  const [showVips, setShowVips] = useState(false);
  const [vipBusy, setVipBusy] = useState<string | null>(null);
  const [web, setWeb] = useState<Person[]>([]);
  const [notSame, setNotSame] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ names: string; pairs: [string, string][] } | null>(null);
  const [review, setReview] = useState<MergeCandidates | null>(null);
  const [dupOpen, setDupOpen] = useState(false);
  const links = useMemo(() => matchLinks(items ?? [], web), [items, web]);
  const groups = useMemo(() => matchGroups(links, notSame), [links, notSame]);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  // «No son la misma»: se guarda en la base para siempre (vale en cualquier compu). Cambia al instante; si falla, regresa.
  const markNotSame = async (pairs: [string, string][], on: boolean) => {
    const before = notSame;
    const next = new Set(before);
    for (const [a, b] of pairs) next[on ? "add" : "delete"](pairKey(a, b));
    setNotSame(next);
    const res = await fetch("/api/admin/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "not_same", pairs, on }),
    }).catch(() => null);
    if (res?.ok) return true;
    setNotSame(before);
    setError("No se pudo guardar «No son la misma»");
    return false;
  };
  const dismissGroup = async (group: Group) => {
    const pairs = notSamePairs(group.items);
    if (await markNotSame(pairs, true)) setUndo({ names: byWeight(group).map((c) => c.name).join(" · "), pairs });
  };
  const openGroup = (group: Group) => {
    const sorted = byWeight(group);
    const main = sorted[0];
    // Con 3 o más, solo entran marcadas las que comparten algo fuerte con la principal; las demás las decides tú.
    const picked = sorted.length === 2 ? sorted : sorted.filter((c) => c === main || weightOf(cluesBetween(main, c)) >= 3);
    setReview({ key: group.key, customers: sorted, mainId: main.id, picked: picked.map((c) => c.id), clues: group.clues });
  };

  // «Es la misma persona»: SOLO desde la comparación (MergeCompareDrawer); se puede separar en la ficha.
  const mergeInto = async (mainId: number, ids: number[]) => {
    try {
      // Una cuenta web sin ficha (id negativo) se une por su cuenta: la ruta le crea su ficha.
      const refOf = (id: number) => (id < 0 ? `u:${-id}` : String(id));
      for (const id of ids) {
        const res = await fetch(`/api/admin/customers/${encodeURIComponent(refOf(id))}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "merge", into: refOf(mainId) }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      }
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo unir");
      await load();
      return false;
    }
  };
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("buyers");
  const [sort, setSort] = useState<Sort>("recent");
  const [limit, setLimit] = useState(200);
  const desktop = useIsDesktopNow();

  useEffect(() => {
    setLimit(200);
  }, [query, filter, sort]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/customers", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      setItems(json.customers);
      setVips(json.vips ?? []);
      setWeb(((json.web ?? []) as WebAccount[]).map(webPerson));
      setNotSame(new Set(json.notSame ?? []));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // ?filter=chat (desde Muse) abre la lista ya filtrada.
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("filter");
    // ?misma=<id> (aviso de la ficha) abre directo la comparación de esa persona.
    if (params.has("misma")) setDupOpen(true);
    if (FILTERS.some((f) => f.key === fromUrl)) setFilter(fromUrl as Filter);
  }, []);

  const asked = useRef(false);
  useEffect(() => {
    if (!items || asked.current) return;
    asked.current = true;
    const id = Number(new URLSearchParams(window.location.search).get("misma"));
    const group = id ? groups.find((g) => g.items.some((c) => c.id === id)) : null;
    if (group) openGroup(group);
    try {
      const old = JSON.parse(localStorage.getItem(OLD_NOT_SAME_KEY) ?? "[]") as string[];
      const pairs = old.flatMap((key) => notSamePairs(items.filter((c) => key.split("-").includes(String(c.id)))));
      if (pairs.length) markNotSame(pairs, true).then((ok) => ok && localStorage.removeItem(OLD_NOT_SAME_KEY));
    } catch {
      /* nada guardado en este navegador */
    }
  }, [items]);

  // Agregar / quitar VIP: misma acción que el live (vip_add / vip_remove).
  const vipAct = async (payload: Record<string, unknown>, key: string) => {
    setVipBusy(key);
    try {
      const res = await fetch("/api/admin/live-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? `HTTP ${res.status}`);
        return false;
      }
      await load();
      return true;
    } finally {
      setVipBusy(null);
    }
  };

  const counts = useMemo(() => {
    const list = items ?? [];
    return Object.fromEntries(FILTERS.map((f) => [f.key, list.filter((c) => matches(c, f.key)).length])) as Record<Filter, number>;
  }, [items]);

  // Por cualquier dato (nombre, @ de antes, quién recibe, teléfono, dirección, correo) y por qué salió cada quien. Si nadie coincide
  // bien, los que se parecen por una letra.
  const found = useMemo(() => {
    const search = (list: Person[]) => {
      const run = (loose: boolean) =>
        new Map(list.flatMap((c) => {
          const hit = findIn(c, query, loose);
          return hit ? [[c.id, hit.why] as const] : [];
        }));
      const exact = run(false);
      return exact.size || query.trim().length < 5 ? { why: exact, loose: false } : { why: run(true), loose: true };
    };
    return query.trim() ? search([...(items ?? []), ...web]) : null;
  }, [items, web, query]);
  const webFound = found && filter === "all" ? web.filter((c) => found.why.has(c.id)).slice(0, 12) : [];
  const shownGroups = found ? groups.filter((g) => g.items.some((c) => found.why.has(c.id))) : groups;

  const visible = useMemo(() => {
    return (items ?? [])
      .filter((c) => matches(c, filter) && (!found || found.why.has(c.id)))
      .sort((a, b) =>
        sort === "spent"
          ? b.stats.totalMxn - a.stats.totalMxn
          : sort === "donated" // primero pesos, luego monedas de TikTok: no se convierten
            ? b.support.tipsMxn - a.support.tipsMxn || b.support.coins - a.support.coins
          : sort === "chat"
            ? b.messages - a.messages
            : sort === "lives"
              ? b.lives - a.lives
              : sort === "new"
                ? (b.firstSeenAt ? Date.parse(b.firstSeenAt) : lastActivity(b)) -
                  (a.firstSeenAt ? Date.parse(a.firstSeenAt) : lastActivity(a))
                : lastActivity(b) - lastActivity(a)
      );
  }, [items, found, filter, sort]);
  // Buscaste a alguien que sí está, pero no en este filtro (p. ej. nunca ha comprado).
  const elsewhere = found && filter !== "all" ? [...(items ?? []), ...web].filter((c) => found.why.has(c.id)).length - visible.length : 0;
  const seeAll = (
    <StudioButton size="xs" variant="secondary" onClick={() => setFilter("all")}>
      Ver {elsewhere === 1 ? "a 1 más" : `a ${elsewhere} más`} en «Todos»
    </StudioButton>
  );

  return (
    <StudioPage size="default">
      <VipDrawer open={showVips} onClose={() => setShowVips(false)} vips={vips} act={vipAct} busy={vipBusy} />

      {error && (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      )}

      <MergeCompareDrawer group={review} onClose={() => setReview(null)} onMerge={mergeInto} />

      {/* UNA barra (v2.1): buscar + filtros en chips; a la derecha «misma persona», VIPs, orden y recargar. */}
      <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 border-b border-st-border bg-st-canvas/95 px-4 py-2.5 backdrop-blur sm:-mx-7 sm:px-7">
        <div className="flex flex-wrap items-center gap-2">
          <StudioSearchInput
            controlSize="sm"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery("")}
            placeholder="Nombre, @, teléfono, dirección, correo…"
            containerClassName="w-full sm:w-80"
          />
          <StudioChips
            label="Filtrar clientes"
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setDupOpen(false);
            }}
            options={FILTERS.filter((f) => (f.key !== "optout" && f.key !== "tiktok") || counts[f.key] > 0 || filter === f.key).map((f) => ({
              value: f.key,
              label: f.label,
              count: counts[f.key],
            }))}
          />
          <div className="ml-auto flex items-center gap-1.5">
            {groups.length > 0 || dupOpen ? (
              <StudioButton
                size="sm"
                variant={dupOpen ? "gold" : "ghost"}
                onClick={() => setDupOpen((v) => !v)}
                aria-expanded={dupOpen}
                title="Cuentas que comparten correo, teléfono, dirección o nombre: compara antes de unir (nada se une solo)"
              >
                <Link2 className="h-3.5 w-3.5 text-st-info-ink" />
                <span className="hidden sm:inline">¿Misma persona?</span>
                <span className="font-st-mono text-[11px] text-st-info-ink">{groups.length}</span>
              </StudioButton>
            ) : null}
            <StudioButton size="sm" variant="ghost" onClick={() => setShowVips(true)} aria-label="Gestionar VIPs" title="Gestionar VIPs">
              <Crown className="h-3.5 w-3.5 text-st-warn-ink" />
              <span className="hidden sm:inline">VIPs</span>
              <span className="font-st-mono text-[11px] text-st-subtle">{vips.filter((v) => v.active).length}</span>
            </StudioButton>
            <LabelMenu />
            <StudioSelect
              controlSize="sm"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              aria-label="Ordenar"
              className="w-36"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </StudioSelect>
            <StudioIconButton variant="ghost" onClick={load} aria-label="Actualizar" title="Actualizar">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </StudioIconButton>
          </div>
        </div>
      </div>

      <LabelNoticeLine printer={printer} />

      {undo ? (
        <StudioBanner
          tone="success"
          onDismiss={() => setUndo(null)}
          action={
            <StudioButton size="xs" variant="secondary" onClick={() => markNotSame(undo.pairs, false).then((ok) => ok && setUndo(null))}>
              Deshacer
            </StudioButton>
          }
        >
          {undo.names}: no son la misma persona. Ya no se vuelven a sugerir.
        </StudioBanner>
      ) : null}

      {!items && loading ? (
        <div className="flex flex-col gap-1.5">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-st bg-st-muted" />
          ))}
        </div>
      ) : dupOpen ? (
        <SamePersonList groups={shownGroups} searching={Boolean(found)} onReview={openGroup} onDismiss={dismissGroup} />
      ) : visible.length === 0 && webFound.length === 0 ? (
        <StudioCard>
          <StudioEmpty
            icon={Users}
            title={elsewhere ? `“${query.trim()}” no está en este filtro` : query ? `Nadie con “${query}”` : "Sin resultados"}
            action={elsewhere ? seeAll : undefined}
            description={elsewhere ? "Sí tenemos a alguien así, pero no aquí." : query ? "Prueba con otro dato: su nombre, teléfono, calle, C.P. o correo." : "Todavía no hay personas en esta categoría."}
          />
        </StudioCard>
      ) : (
        <>
          <div className="-mb-2 flex flex-wrap items-center gap-2">
            <p className="text-xs tabular-nums text-st-subtle">
              {visible.length === counts[filter] ? `${visible.length} personas` : `${visible.length} de ${counts[filter]} personas`}
              {found?.loose ? " · nadie se llama exactamente así; estos se parecen" : ""}
            </p>
            {elsewhere > 0 ? seeAll : null}
          </div>
          {/* Escritorio: tabla (los números se comparan en columnas). Celular: lista. Solo se dibuja una (antes las
              dos: 200+ personas con foto, dos veces). */}
          {desktop ? (
            visible.length ? <CustomersTable customers={visible.slice(0, limit)} why={found?.why} /> : null
          ) : (
            <ul className="flex flex-col gap-2 md:hidden">
              {visible.slice(0, limit).map((c) => (
                <li key={c.id}>
                  <CustomerRow customer={c} why={found?.why.get(c.id)} />
                </li>
              ))}
            </ul>
          )}
          {visible.length > limit ? (
            <div className="flex justify-center pt-1">
              <StudioButton variant="secondary" size="sm" onClick={() => setLimit((n) => n + 200)}>
                Mostrar más ({visible.length - limit} restantes)
              </StudioButton>
            </div>
          ) : null}
          {webFound.length ? <WebAccounts people={webFound} why={found?.why} /> : null}
        </>
      )}
    </StudioPage>
  );
}

const KIND_LABEL = { ps: "Palmstreet", u: "cuenta web", g: "invitado", tt: "TikTok" } as const;

const LEVELS: { level: MatchLevel; hint: string }[] = [
  { level: "sure", hint: "Comparten dos datos o más" },
  { level: "likely", hint: "Mismo teléfono, mismo correo, o nombre y usuario muy parecidos" },
  { level: "maybe", hint: "Un solo dato: puede ser un familiar o alguien que se llama igual" },
];

/** «¿Misma persona?»: cada grupo con lo que comparten, lo más seguro arriba. */
function SamePersonList({
  groups,
  searching,
  onReview,
  onDismiss,
}: {
  groups: Group[];
  searching: boolean;
  onReview: (group: Group) => void;
  onDismiss: (group: Group) => void;
}) {
  if (!groups.length) {
    return (
      <StudioCard>
        <StudioEmpty
          icon={Link2}
          title={searching ? "Nadie de tu búsqueda tiene otra cuenta parecida" : "Nada por revisar"}
          description="Aquí salen las cuentas que comparten correo, teléfono, dirección o nombre."
        />
      </StudioCard>
    );
  }
  return (
    <>
      {LEVELS.map(({ level, hint }) => {
        const list = groups.filter((g) => g.level === level);
        if (!list.length) return null;
        return (
          <section key={level} className="flex flex-col gap-2">
            <h2 className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-st-ink">
              {LEVEL_LABEL[level]} · {list.length}
              <span className="text-xs font-normal text-st-subtle">{hint}</span>
            </h2>
            <ul className="divide-y divide-st-border-soft overflow-hidden rounded-st-lg border border-st-border bg-st-surface">
              {list.map((group) => (
                <li key={group.key} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="flex flex-wrap gap-x-4 gap-y-2">
                      {byWeight(group).map((c) => (
                        <Link key={c.id} href={profileHref(c)} className="group flex min-w-0 max-w-full items-center gap-2">
                          <Avatar name={c.name} url={c.avatarUrl} size={28} />
                          <span className="flex min-w-0 flex-col leading-tight">
                            <b className="truncate text-sm font-semibold text-st-ink group-hover:underline">{c.name}</b>
                            <span className="truncate text-[11px] text-st-subtle">
                              {c.webOnly
                                ? "cuenta web, sin ficha"
                                : `${Array.from(new Set(c.identities.map((i) => KIND_LABEL[i.kind]))).join(" + ")} · ${
                                    c.stats.salesCount ? `${c.stats.salesCount} compra${c.stats.salesCount === 1 ? "" : "s"}` : "sin compras"
                                  }`}
                            </span>
                          </span>
                        </Link>
                      ))}
                    </span>
                    <ClueList clues={group.clues} />
                  </span>
                  <span className="flex shrink-0 gap-2">
                    <StudioButton size="sm" variant="ghost" onClick={() => onDismiss(group)}>
                      No son la misma
                    </StudioButton>
                    <StudioButton size="sm" variant="secondary" onClick={() => onReview(group)}>
                      <Link2 className="h-3.5 w-3.5" /> Comparar
                    </StudioButton>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** Cuentas de la web que coinciden con lo buscado y todavía no tienen ficha (abrirla se la crea). */
function WebAccounts({ people, why }: { people: Person[]; why?: Map<number, string | null> }) {
  return (
    <section className="flex flex-col gap-2 pt-2">
      <h2 className="text-sm font-semibold text-st-ink">
        Cuentas de la web sin ficha · {people.length} <span className="text-xs font-normal text-st-subtle">Entraron a oharatcg.com, pero no han comprado ni escrito en el live</span>
      </h2>
      <ul className="divide-y divide-st-border-soft overflow-hidden rounded-st-lg border border-st-border bg-st-surface">
        {people.map((c) => (
          <li key={c.id}>
            <Link href={profileHref(c)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-st-hover">
              <Avatar name={c.name} url={c.avatarUrl} size={28} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-sm font-semibold text-st-ink">{c.name}</b>
                <span className="truncate text-xs text-st-subtle">{why?.get(c.id) ?? c.facts.emails[0]}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-st-faint" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CustomerRow({ customer: c, why }: { customer: CustomerListItem; why?: string | null }) {
  const onPalmstreet = c.identities.some((i) => i.kind === "ps");
  const onTiktok = c.identities.some((i) => i.kind === "tt");
  const onFolder = c.identities.some((i) => i.kind === "u" || i.kind === "g");
  const seen = ago(c.stats.lastSaleAt ?? c.lastSeenAt);
  return (
    <Link
      href={`/studio/clientes/${c.id}`}
      className="flex h-full items-center gap-3 rounded-st-lg border border-st-border bg-st-surface px-4 py-3 transition-colors hover:border-st-subtle/40 hover:bg-st-hover/50"
    >
      <span className="relative shrink-0">
        <Avatar name={c.name} url={c.avatarUrl} size={40} />
        {c.vip && (
          <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-st-warn-dot ring-2 ring-st-surface">
            <Crown className="h-3 w-3 text-st-warn-ink" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <b className="truncate text-sm font-semibold text-st-ink">{c.name}</b>
          {onPalmstreet && <PlatformIcon platform="palmstreet" className="h-3 w-3" />}
          {onTiktok && <PlatformIcon platform="tiktok" className="h-3 w-3" />}
          {onFolder && (
            <span title="Carpeta" className="shrink-0">
              <FolderOpen className="h-3 w-3 text-st-info-ink" aria-label="Carpeta" />
            </span>
          )}
        </span>
        {why ? (
          <span className="truncate text-xs font-medium text-st-info-ink">{why}</span>
        ) : c.optOut ? (
          <span className="flex min-w-0 items-center gap-1 text-xs text-st-live-ink">
            <Ban className="h-3 w-3 shrink-0" /> Pidió !olvidame
          </span>
        ) : c.museSummary ? (
          <span className="line-clamp-1 text-xs text-st-subtle">{c.museSummary}</span>
        ) : null}
        <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-st-subtle">
          {seen && <span className="shrink-0">{seen}</span>}
          {c.messages > 0 && <span className="shrink-0 tabular-nums">{c.messages.toLocaleString("es-MX")} msgs</span>}
          {supportLabel(c.support) && <span className="shrink-0 tabular-nums text-st-ok-ink">Donó {supportLabel(c.support)}</span>}
          {c.lives > 1 && <span className="shrink-0 tabular-nums">{c.lives} lives</span>}
          {c.hasMuse && (
            <span title="Tiene perfil de Muse" className="shrink-0">
              <Sparkles className="h-3 w-3 text-st-subtle" aria-label="Perfil de Muse" />
            </span>
          )}
          {c.hasAddress && (
            <span title="Tiene dirección guardada" className="shrink-0">
              <MapPin className="h-3 w-3 text-st-ok-ink" aria-label="Tiene dirección" />
            </span>
          )}
          {(c.hasNotes || c.museNotes) && (
            <span title="Tiene notas" className="shrink-0">
              <StickyNote className="h-3 w-3 text-st-warn-ink" aria-label="Tiene notas" />
            </span>
          )}
        </span>
      </span>
      {c.stats.salesCount > 0 && (
        <span className="flex shrink-0 flex-col items-end">
          <b className="text-sm font-semibold tabular-nums text-st-ink">{mxn(c.stats.totalMxn)}</b>
          {c.stats.toShip > 0 ? (
            <span className="text-xs font-medium text-st-warn-ink">{c.stats.toShip} por enviar</span>
          ) : (
            <span className="text-xs text-st-subtle">
              {c.stats.salesCount} compra{c.stats.salesCount === 1 ? "" : "s"}
            </span>
          )}
        </span>
      )}
      <CustomerLabelButton customerId={c.id} name={c.name} />
      <ChevronRight className="h-4 w-4 shrink-0 text-st-faint" />
    </Link>
  );
}

/** Clientes en tabla (≥ md): una fila por persona, la fila entera abre su ficha. */
function CustomersTable({ customers, why }: { customers: CustomerListItem[]; why?: Map<number, string | null> }) {
  const router = useRouter();
  return (
    <StudioTable className="hidden md:block" minWidth={960}>
      <thead>
        <tr>
          <th className={STUDIO_TH}>Cliente</th>
          <th className={`${STUDIO_TH} w-24`}>Último</th>
          <th className={`${STUDIO_TH} w-24 text-right`}>Mensajes</th>
          <th className={`${STUDIO_TH} w-20 text-right`}>Lives</th>
          <th className={`${STUDIO_TH} w-28 text-right`}>Gastado</th>
          <th className={`${STUDIO_TH} w-32 text-right`}>Donó</th>
          <th className={`${STUDIO_TH} w-28 text-right`}>Por enviar</th>
          <th className={`${STUDIO_TH} w-20`}>
            <span className="sr-only">Etiqueta y abrir</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {customers.map((c) => {
          const href = `/studio/clientes/${c.id}`;
          const onPalmstreet = c.identities.some((i) => i.kind === "ps");
          const onTiktok = c.identities.some((i) => i.kind === "tt");
          const onFolder = c.identities.some((i) => i.kind === "u" || i.kind === "g");
          return (
            <tr key={c.id} className={`${STUDIO_TR} cursor-pointer`} onClick={() => router.push(href)}>
              <td className={STUDIO_TD}>
                <span className="flex min-w-0 items-center gap-3">
                  <span className="relative shrink-0">
                    <Avatar name={c.name} url={c.avatarUrl} size={32} />
                    {c.vip ? (
                      <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-st-warn-soft ring-2 ring-st-surface">
                        <Crown className="h-2.5 w-2.5 text-st-warn-ink" />
                      </span>
                    ) : null}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Link href={href} onClick={(e) => e.stopPropagation()} className="truncate font-semibold text-st-ink hover:underline">
                        {c.name}
                      </Link>
                      {onPalmstreet ? <PlatformIcon platform="palmstreet" className="h-3 w-3" /> : null}
                      {onTiktok ? <PlatformIcon platform="tiktok" className="h-3 w-3" /> : null}
                      {onFolder ? <FolderOpen className="h-3 w-3 shrink-0 text-st-info-ink" aria-label="Carpeta" /> : null}
                      {c.hasMuse ? <Sparkles className="h-3 w-3 shrink-0 text-st-subtle" aria-label="Perfil de Muse" /> : null}
                      {c.hasAddress ? <MapPin className="h-3 w-3 shrink-0 text-st-ok-ink" aria-label="Tiene dirección" /> : null}
                      {c.hasNotes || c.museNotes ? <StickyNote className="h-3 w-3 shrink-0 text-st-warn-ink" aria-label="Tiene notas" /> : null}
                    </span>
                    {why?.get(c.id) ? (
                      <span className="max-w-[560px] truncate text-xs font-medium text-st-info-ink">{why.get(c.id)}</span>
                    ) : c.optOut ? (
                      <span className="flex items-center gap-1 text-xs text-st-live-ink">
                        <Ban className="h-3 w-3 shrink-0" /> Pidió !olvidame
                      </span>
                    ) : c.museSummary ? (
                      <span className="max-w-[560px] truncate text-xs text-st-subtle">{c.museSummary}</span>
                    ) : null}
                  </span>
                </span>
              </td>
              <td className={`${STUDIO_TD} whitespace-nowrap text-xs text-st-subtle`}>{ago(c.stats.lastSaleAt ?? c.lastSeenAt) ?? "—"}</td>
              <td className={`${STUDIO_TD} text-right font-st-mono text-xs tabular-nums text-st-text`}>
                {c.messages > 0 ? c.messages.toLocaleString("es-MX") : "—"}
              </td>
              <td className={`${STUDIO_TD} text-right font-st-mono text-xs tabular-nums text-st-text`}>{c.lives > 0 ? c.lives : "—"}</td>
              <td className={`${STUDIO_TD} text-right font-semibold tabular-nums text-st-ink`}>
                {c.stats.salesCount > 0 ? mxn(c.stats.totalMxn) : <span className="font-normal text-st-subtle">—</span>}
              </td>
              <td className={`${STUDIO_TD} text-right tabular-nums`}>
                <span className="flex flex-col items-end text-xs leading-tight">
                  {c.support.tipsMxn > 0 ? <b className="text-sm font-semibold text-st-ink">{supportLabel({ ...c.support, gifts: 0, coins: 0 })}</b> : null}
                  {c.support.gifts > 0 ? <span className="text-st-text">{supportLabel({ ...c.support, tipsMxn: 0 })}</span> : null}
                  {c.support.tips + c.support.gifts ? null : <span className="text-sm text-st-subtle">—</span>}
                </span>
              </td>
              <td className={`${STUDIO_TD} text-right tabular-nums`}>
                {c.stats.toShip > 0 ? (
                  <span className="font-semibold text-st-warn-ink">{c.stats.toShip}</span>
                ) : (
                  <span className="text-st-subtle">—</span>
                )}
              </td>
              <td className={`${STUDIO_TD} text-right`}>
                <span className="flex items-center justify-end gap-2">
                  <CustomerLabelButton customerId={c.id} name={c.name} />
                  <ChevronRight className="h-4 w-4 text-st-faint" />
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </StudioTable>
  );
}
