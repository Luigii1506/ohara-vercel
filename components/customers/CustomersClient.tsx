"use client";

import { useEffect, useMemo, useState } from "react";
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
import type { CustomerListItem, CustomerVip } from "@/lib/customers/profile";
import { useIsDesktopNow } from "@/components/oh/useMedia";
import { CustomerLabelButton, LabelMenu, LabelNoticeLine } from "@/components/live-stream/labels/LabelControls";
import { LabelPrinterProvider, useLabelPrinterState, type LabelPrinter } from "@/components/live-stream/labels/useLabelPrinter";

/**
 * /studio/clientes: cada persona una vez, con todas sus cuentas (Palmstreet,
 * carpeta, invitado) y lo que Muse sabe de ella (antes Muse → Comunidad).
 * Tocar = su ficha. Aquí viven los VIPs y desde la ficha se une a la gente.
 */

type Filter = "all" | "buyers" | "toShip" | "vip" | "chat" | "tiktok" | "notes" | "optout";
type Sort = "recent" | "spent" | "chat" | "lives" | "new";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "buyers", label: "Compraron" },
  { key: "toShip", label: "Por enviar" },
  { key: "vip", label: "VIP" },
  { key: "chat", label: "En el chat" },
  { key: "tiktok", label: "TikTok" },
  { key: "notes", label: "Con notas" },
  { key: "optout", label: "!olvidame" },
];
const SORTS: { key: Sort; label: string }[] = [
  { key: "recent", label: "Recientes" },
  { key: "spent", label: "Más gastado" },
  { key: "chat", label: "Más mensajes" },
  { key: "lives", label: "Más lives" },
  { key: "new", label: "Nuevos" },
];

const matches = (c: CustomerListItem, filter: Filter) =>
  filter === "buyers"
    ? c.stats.salesCount > 0
    : filter === "toShip"
      ? c.stats.toShip > 0
      : filter === "vip"
        ? c.vip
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
const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const ago = (iso: string | null) => {
  if (!iso) return null;
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} d`;
  if (days < 365) return `hace ${Math.floor(days / 30)} m`;
  return `hace ${Math.floor(days / 365)} a`;
};

type DupGroup = { key: string; main: CustomerListItem; others: CustomerListItem[] };
const NOT_SAME_KEY = "ohara-studio-not-same";
/**
 * Nombre comparable: sin mayúsculas, acentos, espacios, guiones bajos, puntos ni @ (dueño 2026-12-17: «Che_ques» y
 * «cheques», «Gera dewitt» y «GeraDeWitt» son la misma persona). Solo sugiere: unir sigue siendo a mano.
 */
const nameKeys = (c: CustomerListItem) =>
  Array.from(new Set([c.name, ...c.identities.filter((i) => i.kind !== "g").map((i) => i.label)].map((n) => norm(n).replace(/[^a-z0-9]/g, ""))))
    .filter((n) => n.length >= 3);
const weight = (c: CustomerListItem) =>
  (c.identities.some((i) => i.kind === "ps") ? 1e9 : 0) + c.stats.salesCount * 1000 + c.messages;

function duplicateGroups(items: CustomerListItem[], notSame: Set<string>): DupGroup[] {
  const parent = new Map<number, number>();
  const find = (id: number): number => {
    const up = parent.get(id) ?? id;
    if (up === id) return id;
    const root = find(up);
    parent.set(id, root);
    return root;
  };
  const owner = new Map<string, number>();
  for (const c of items) {
    for (const name of nameKeys(c)) {
      const other = owner.get(name);
      if (other === undefined) owner.set(name, c.id);
      else parent.set(find(c.id), find(other));
    }
  }
  const byRoot = new Map<number, CustomerListItem[]>();
  for (const c of items) byRoot.set(find(c.id), [...(byRoot.get(find(c.id)) ?? []), c]);
  return Array.from(byRoot.values())
    .filter((group) => group.length > 1)
    .map((group) => {
      const sorted = [...group].sort((a, b) => weight(b) - weight(a));
      return { key: sorted.map((c) => c.id).sort((a, b) => a - b).join("-"), main: sorted[0], others: sorted.slice(1) };
    })
    .filter((group) => !notSame.has(group.key))
    .sort((a, b) => weight(b.main) - weight(a.main));
}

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
  const [notSame, setNotSame] = useState<Set<string>>(new Set());
  const [review, setReview] = useState<MergeCandidates | null>(null);
  const [dupOpen, setDupOpen] = useState(false);
  useEffect(() => {
    try {
      setNotSame(new Set(JSON.parse(localStorage.getItem(NOT_SAME_KEY) ?? "[]")));
    } catch {
      /* sin memoria: se vuelven a sugerir */
    }
  }, []);
  const groups = useMemo(() => duplicateGroups(items ?? [], notSame), [items, notSame]);

  const dismissGroup = (key: string) => {
    const next = new Set(notSame).add(key);
    setNotSame(next);
    localStorage.setItem(NOT_SAME_KEY, JSON.stringify(Array.from(next)));
  };
  // «Es la misma persona»: SOLO desde la comparación (MergeCompareDrawer); se puede separar en la ficha.
  const mergeInto = async (mainId: number, ids: number[]) => {
    try {
      for (const id of ids) {
        const res = await fetch(`/api/admin/customers/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "merge", into: String(mainId) }),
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
  const [filter, setFilter] = useState<Filter>("all");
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
    const fromUrl = new URLSearchParams(window.location.search).get("filter");
    if (FILTERS.some((f) => f.key === fromUrl)) setFilter(fromUrl as Filter);
  }, []);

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

  const visible = useMemo(() => {
    const needle = norm(query.trim().replace(/^@+/, ""));
    return (items ?? [])
      .filter((c) => {
        if (!matches(c, filter)) return false;
        if (!needle) return true;
        return norm([c.name, ...c.identities.map((i) => i.label)].join(" ")).includes(needle);
      })
      .sort((a, b) =>
        sort === "spent"
          ? b.stats.totalMxn - a.stats.totalMxn
          : sort === "chat"
            ? b.messages - a.messages
            : sort === "lives"
              ? b.lives - a.lives
              : sort === "new"
                ? (b.firstSeenAt ? Date.parse(b.firstSeenAt) : lastActivity(b)) -
                  (a.firstSeenAt ? Date.parse(a.firstSeenAt) : lastActivity(a))
                : lastActivity(b) - lastActivity(a)
      );
  }, [items, query, filter, sort]);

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
            placeholder="Buscar por nombre o @usuario…"
            containerClassName="w-full sm:w-64"
          />
          <StudioChips
            label="Filtrar clientes"
            value={filter}
            onChange={setFilter}
            options={FILTERS.filter((f) => (f.key !== "optout" && f.key !== "tiktok") || counts[f.key] > 0 || filter === f.key).map((f) => ({
              value: f.key,
              label: f.label,
              count: counts[f.key],
            }))}
          />
          <div className="ml-auto flex items-center gap-1.5">
            {groups.length > 0 ? (
              <StudioButton
                size="sm"
                variant={dupOpen ? "gold" : "ghost"}
                onClick={() => setDupOpen((v) => !v)}
                aria-expanded={dupOpen}
                title="Fichas distintas con el mismo nombre: compara antes de unir (nada se une solo)"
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

      {dupOpen && groups.length > 0 ? (
        <DuplicatesCard
          groups={groups}
          onReview={(group) => setReview({ key: group.key, customers: [group.main, ...group.others], mainId: group.main.id })}
          onDismiss={dismissGroup}
        />
      ) : null}

      {!items && loading ? (
        <div className="flex flex-col gap-1.5">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-st bg-st-muted" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <StudioCard>
          <StudioEmpty
            icon={Users}
            title={query ? `Nadie con “${query}”` : "Sin resultados"}
            description={query ? "Prueba buscando por otro nombre o usuario." : "Todavía no hay personas en esta categoría."}
          />
        </StudioCard>
      ) : (
        <>
          <p className="-mb-2 text-xs tabular-nums text-st-subtle">
            {visible.length === counts.all ? `${counts.all} personas` : `${visible.length} de ${counts.all} personas`}
          </p>
          {/* Escritorio: tabla (los números se comparan en columnas). Celular: lista. Solo se dibuja una (antes las
              dos: 200+ personas con foto, dos veces). */}
          {desktop ? (
            <CustomersTable customers={visible.slice(0, limit)} />
          ) : (
            <ul className="flex flex-col gap-2 md:hidden">
              {visible.slice(0, limit).map((c) => (
                <li key={c.id}>
                  <CustomerRow customer={c} />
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
        </>
      )}
    </StudioPage>
  );
}

const KIND_LABEL = { ps: "Palmstreet", u: "cuenta web", g: "invitado", tt: "TikTok" } as const;

function DuplicatesCard({
  groups,
  onReview,
  onDismiss,
}: {
  groups: DupGroup[];
  onReview: (group: DupGroup) => void;
  onDismiss: (key: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded-st-lg border border-st-info-line bg-st-surface">
      <div className="flex items-center gap-2 border-b border-st-info-line/70 bg-st-info-soft/60 px-4 py-2 text-[13px] text-st-info-ink">
        <Link2 className="h-4 w-4 shrink-0" />
        <b className="font-semibold">¿Son la misma persona? · {groups.length}</b>
        <span className="hidden truncate text-xs opacity-80 sm:inline">«Comparar» te enseña cada ficha antes de unir; nada se une solo.</span>
      </div>
      <ul className="divide-y divide-st-border-soft">
          {groups.map((group) => {
            const all = [group.main, ...group.others];
            return (
              <li key={group.key} className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center">
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <b className="truncate text-sm font-semibold text-st-ink">
                    {group.main.name} <span className="font-normal text-st-subtle">· {all.length} fichas</span>
                  </b>
                  <span className="flex flex-wrap gap-1.5">
                    {all.map((c) => (
                      <span
                        key={c.id}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-st-border bg-st-hover py-0.5 pl-0.5 pr-2 text-[11px] text-st-subtle"
                      >
                        <Avatar name={c.name} url={c.avatarUrl} size={18} />
                        <span className="truncate">
                          {Array.from(new Set(c.identities.map((i) => KIND_LABEL[i.kind]))).join(" + ")}
                          {c.stats.salesCount ? ` · ${c.stats.salesCount} compra${c.stats.salesCount === 1 ? "" : "s"}` : " · sin compras"}
                        </span>
                      </span>
                    ))}
                  </span>
                </span>
                <span className="flex shrink-0 gap-2">
                  <StudioButton size="sm" variant="ghost" onClick={() => onDismiss(group.key)}>
                    No son la misma
                  </StudioButton>
                  <StudioButton size="sm" variant="secondary" onClick={() => onReview(group)}>
                    <Link2 className="h-3.5 w-3.5" /> Comparar y unir
                  </StudioButton>
                </span>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

function CustomerRow({ customer: c }: { customer: CustomerListItem }) {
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
        {c.optOut ? (
          <span className="flex min-w-0 items-center gap-1 text-xs text-st-live-ink">
            <Ban className="h-3 w-3 shrink-0" /> Pidió !olvidame
          </span>
        ) : c.museSummary ? (
          <span className="line-clamp-1 text-xs text-st-subtle">{c.museSummary}</span>
        ) : null}
        <span className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-st-subtle">
          {seen && <span className="shrink-0">{seen}</span>}
          {c.messages > 0 && <span className="shrink-0 tabular-nums">{c.messages.toLocaleString("es-MX")} msgs</span>}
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
function CustomersTable({ customers }: { customers: CustomerListItem[] }) {
  const router = useRouter();
  return (
    <StudioTable className="hidden md:block" minWidth={860}>
      <thead>
        <tr>
          <th className={STUDIO_TH}>Cliente</th>
          <th className={`${STUDIO_TH} w-24`}>Último</th>
          <th className={`${STUDIO_TH} w-24 text-right`}>Mensajes</th>
          <th className={`${STUDIO_TH} w-20 text-right`}>Lives</th>
          <th className={`${STUDIO_TH} w-28 text-right`}>Gastado</th>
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
                    {c.optOut ? (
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
