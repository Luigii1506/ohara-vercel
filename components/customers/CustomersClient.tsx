"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ban, ChevronDown, ChevronRight, Crown, Link2, FolderOpen, MapPin, Radio, RefreshCw, Search, Sparkles, StickyNote, X } from "lucide-react";
import { Avatar } from "@/components/live-stream/ui";
import VipDrawer from "@/components/customers/VipDrawer";
import type { CustomerListItem, CustomerVip } from "@/lib/customers/profile";

/**
 * /studio/clientes: cada persona una vez, con todas sus cuentas (Palmstreet,
 * carpeta, invitado) y lo que Muse sabe de ella (antes Muse → Comunidad).
 * Tocar = su ficha. Aquí viven los VIPs y desde la ficha se une a la gente.
 */

type Filter = "all" | "buyers" | "toShip" | "vip" | "chat" | "notes" | "optout";
type Sort = "recent" | "spent" | "chat" | "lives" | "new";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "buyers", label: "Compraron" },
  { key: "toShip", label: "Por enviar" },
  { key: "vip", label: "VIP" },
  { key: "chat", label: "En el chat" },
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
/**
 * Posibles repetidos: clientes distintos con el mismo nombre (la cuenta web o el
 * invitado de la carpeta casi siempre usan su usuario de Palmstreet). Se agrupan
 * por nombre; el principal es el de Palmstreet con más compras y chat. Nada se
 * une solo: el dueño toca «Unir» o «No son la misma» (se recuerda en este navegador).
 */
type DupGroup = { key: string; main: CustomerListItem; others: CustomerListItem[] };
const NOT_SAME_KEY = "ohara-studio-not-same";
const nameKeys = (c: CustomerListItem) =>
  Array.from(new Set([c.name, ...c.identities.filter((i) => i.kind !== "g").map((i) => i.label)].map(norm).map((n) => n.replace(/^@+/, "").trim())))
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

export default function CustomersClient() {
  const [items, setItems] = useState<CustomerListItem[] | null>(null);
  const [vips, setVips] = useState<CustomerVip[]>([]);
  const [showVips, setShowVips] = useState(false);
  const [vipBusy, setVipBusy] = useState<string | null>(null);
  const [notSame, setNotSame] = useState<Set<string>>(new Set());
  const [merging, setMerging] = useState<string | null>(null);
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
  // «Es la misma persona»: los demás pasan al principal (se puede separar en la ficha).
  const mergeGroup = async (group: DupGroup) => {
    setMerging(group.key);
    try {
      for (const other of group.others) {
        const res = await fetch(`/api/admin/customers/${other.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "merge", into: String(group.main.id) }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo unir");
    } finally {
      setMerging(null);
    }
  };
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");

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
            : lastActivity(b) - lastActivity(a)
      );
  }, [items, query, filter, sort]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-4 sm:px-4 [&>*]:shrink-0">
      <header className="flex items-center justify-between gap-3">
        <span className="text-sm text-slate-500">{items ? `${counts.all} personas` : "Cargando…"}</span>
        <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setShowVips(true)}
          aria-label="VIPs"
          className="flex h-10 items-center gap-1.5 rounded-full bg-amber-400 px-3.5 text-xs font-bold text-amber-950 shadow-sm hover:bg-amber-300"
        >
          <Crown className="h-4 w-4" />
          <span className="hidden sm:inline">VIPs</span>
          <span className="tabular-nums text-amber-900/60">{vips.filter((v) => v.active).length}</span>
        </button>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as Sort)}
          aria-label="Ordenar"
          className="h-10 rounded-full bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-900/5"
        >
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={load}
          aria-label="Actualizar"
          className="grid h-10 w-10 place-items-center rounded-full bg-white text-slate-500 shadow-sm ring-1 ring-slate-900/5 hover:text-slate-900"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
        </div>
      </header>

      <VipDrawer open={showVips} onClose={() => setShowVips(false)} vips={vips} act={vipAct} busy={vipBusy} />

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-100">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {groups.length > 0 && <DuplicatesCard groups={groups} merging={merging} onMerge={mergeGroup} onDismiss={dismissGroup} />}

      <div className="sticky top-0 z-10 -mx-3 flex flex-col gap-2 bg-slate-50/90 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
        <label className="flex h-11 items-center gap-2 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-slate-900/5">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nombre o @usuario…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Borrar búsqueda" className="text-slate-400">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          <div className="flex gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                  filter === f.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                {f.label}
                <span className={filter === f.key ? "text-white/60" : "text-slate-400"}>{counts[f.key]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {!items && loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-white/70" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-3xl bg-white px-4 py-12 text-center text-sm text-slate-500 ring-1 ring-slate-900/5">
          {query ? `Nadie con “${query}”.` : "Nadie por aquí todavía."}
        </p>
      ) : (
        <ul className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
          {visible.slice(0, 400).map((c) => (
            <li key={c.id} className="border-b border-slate-100 last:border-0">
              <CustomerRow customer={c} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const KIND_LABEL = { ps: "Palmstreet", u: "cuenta web", g: "invitado" } as const;

function DuplicatesCard({
  groups,
  merging,
  onMerge,
  onDismiss,
}: {
  groups: DupGroup[];
  merging: string | null;
  onMerge: (group: DupGroup) => void;
  onDismiss: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-3xl bg-sky-50/70 ring-1 ring-sky-100">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
        <Link2 className="h-4 w-4 shrink-0 text-sky-600" />
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-sm text-sky-950">¿Son la misma persona? · {groups.length}</b>
          <span className="text-xs text-sky-800/70">Mismo nombre en Palmstreet y en la carpeta. Al unir, todo queda en una ficha.</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-sky-700 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="divide-y divide-sky-100 border-t border-sky-100 bg-white/60">
          {groups.map((group) => (
            <li key={group.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <Avatar name={group.main.name} url={group.main.avatarUrl} size={32} />
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-sm text-slate-900">{group.main.name}</b>
                  <span className="truncate text-xs text-slate-500">
                    {[group.main, ...group.others]
                      .map((c) => {
                        const kinds = Array.from(new Set(c.identities.map((i) => KIND_LABEL[i.kind]))).join(" + ");
                        return `${kinds}${c.stats.salesCount ? ` (${c.stats.salesCount} compras)` : ""}`;
                      })
                      .join(" · ")}
                  </span>
                </span>
              </span>
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={merging !== null}
                  onClick={() => onDismiss(group.key)}
                  className="h-8 rounded-full px-3 text-xs font-semibold text-slate-500 ring-1 ring-slate-200 hover:bg-white disabled:opacity-40"
                >
                  No son la misma
                </button>
                <button
                  type="button"
                  disabled={merging !== null}
                  onClick={() => onMerge(group)}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-sky-600 px-3 text-xs font-bold text-white disabled:opacity-40"
                >
                  {merging === group.key ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  Unir{group.others.length > 1 ? ` ${group.others.length + 1}` : ""}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CustomerRow({ customer: c }: { customer: CustomerListItem }) {
  const onPalmstreet = c.identities.some((i) => i.kind === "ps");
  const onFolder = c.identities.some((i) => i.kind !== "ps");
  const seen = ago(c.stats.lastSaleAt ?? c.lastSeenAt);
  return (
    <Link href={`/studio/clientes/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50">
      <span className="relative">
        <Avatar name={c.name} url={c.avatarUrl} size={40} />
        {c.vip && (
          <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-amber-400 ring-2 ring-white">
            <Crown className="h-3 w-3 text-amber-950" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <b className="truncate text-sm text-slate-900">{c.name}</b>
          {onPalmstreet && <Radio className="h-3 w-3 shrink-0 text-rose-400" aria-label="Palmstreet" />}
          {onFolder && <FolderOpen className="h-3 w-3 shrink-0 text-sky-400" aria-label="Carpeta" />}
        </span>
        {c.optOut ? (
          <span className="flex min-w-0 items-center gap-1 text-xs text-rose-500">
            <Ban className="h-3 w-3 shrink-0" /> Pidió !olvidame
          </span>
        ) : c.museSummary ? (
          <span className="line-clamp-1 text-xs text-slate-500">{c.museSummary}</span>
        ) : null}
        <span className="flex min-w-0 items-center gap-2 text-xs text-slate-400">
          {seen && <span className="shrink-0">{seen}</span>}
          {c.messages > 0 && <span className="shrink-0">{c.messages.toLocaleString("es-MX")} msgs</span>}
          {c.lives > 1 && <span className="shrink-0">{c.lives} lives</span>}
          {c.hasMuse && <Sparkles className="h-3 w-3 shrink-0 text-violet-400" aria-label="Perfil de Muse" />}
          {c.hasAddress && <MapPin className="h-3 w-3 shrink-0 text-emerald-500" aria-label="Tiene dirección" />}
          {(c.hasNotes || c.museNotes) && <StickyNote className="h-3 w-3 shrink-0 text-amber-500" aria-label="Tiene notas" />}
        </span>
      </span>
      {c.stats.salesCount > 0 && (
        <span className="flex shrink-0 flex-col items-end">
          <b className="text-sm tabular-nums text-slate-900">{mxn(c.stats.totalMxn)}</b>
          {c.stats.toShip > 0 ? (
            <span className="text-xs font-semibold text-amber-600">{c.stats.toShip} por enviar</span>
          ) : (
            <span className="text-xs text-slate-400">
              {c.stats.salesCount} compra{c.stats.salesCount === 1 ? "" : "s"}
            </span>
          )}
        </span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
    </Link>
  );
}
