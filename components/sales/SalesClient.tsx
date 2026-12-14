"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  Check,
  Film,
  FolderOpen,
  Gift,
  Link2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Package,
  PackageCheck,
  Radio,
  RefreshCw,
  Search,
  Send,
  Truck,
  Undo2,
  Unlink,
  X,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar } from "@/components/live-stream/ui";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import type { Sale, SaleBuyer, SaleChannel, SaleKind } from "@/lib/sales/center";
import type { ParcelPreset } from "@/lib/shipping/address";
import { useExtensionVersion } from "@/components/shipping/extensionBridge";
import BuyerShipping from "./BuyerShipping";

/**
 * Centro de ventas: todo lo vendido (stream, Mystery, carpeta) por comprador o por
 * fecha, con dos pasos: Empacado y Enviado. Datos: /api/admin/sales.
 */

type Stage = "todo" | "packed" | "shipped";
type StageFilter = Stage | "all";
type ChannelFilter = SaleChannel | "all";
type View = "buyers" | "dates";

const PERIODS = [
  ["30", "30 días"],
  ["90", "90 días"],
  ["365", "1 año"],
  ["all", "Todo"],
] as const;

const CHANNEL: Record<SaleChannel, { label: string; icon: typeof Radio; tone: string; dot: string }> = {
  stream: { label: "Stream", icon: Radio, tone: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  mystery: { label: "Mystery", icon: Gift, tone: "bg-violet-50 text-violet-700", dot: "bg-violet-500" },
  folder: { label: "Carpeta", icon: FolderOpen, tone: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
};

const STAGES: [StageFilter, string][] = [
  ["todo", "Por empacar"],
  ["packed", "Por enviar"],
  ["shipped", "Enviadas"],
  ["all", "Todas"],
];

/** Mystery que solo trajo "sin carta" (reembolso): no hay nada que empacar. */
const packable = (sale: Sale) => !(sale.channel === "mystery" && sale.items.length === 0);
const stageOf = (sale: Sale): Stage => (sale.shippedAt ? "shipped" : sale.packedAt ? "packed" : "todo");

const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const priceOf = (sale: Sale) =>
  sale.amountMxn !== null ? mxn(sale.amountMxn) : sale.amountUsd !== null ? `US$${sale.amountUsd.toFixed(2)}` : "";

const TZ = "America/Mexico_City";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
const dayLabel = (iso: string) => {
  const key = dayKey(iso);
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 864e5).toISOString());
  if (key === today) return "Hoy";
  if (key === yesterday) return "Ayer";
  return new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));
};
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso)).replace(".", "");

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** presets: tamaños de paquete de J&T (Envíos → ajustes) para «Generar guía». */
type SalesData = { sales: Sale[]; buyers: SaleBuyer[]; presets?: ParcelPreset[] };

/** Ventas sin enviar de cada comprador, sin importar el filtro de la lista (van juntas en la caja). */
function useUnshipped(sales: Sale[] | undefined) {
  return useMemo(() => {
    const map = new Map<string, Sale[]>();
    for (const sale of sales ?? []) {
      if (sale.shippedAt || !packable(sale)) continue;
      map.set(sale.buyerKey, [...(map.get(sale.buyerKey) ?? []), sale]);
    }
    return map;
  }, [sales]);
}

/** Ventas de `url` + acciones (empacar, enviar, unir) con cambio al momento. */
function useSales(url: string) {
  const [data, setData] = useState<SalesData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar");
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load();
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [load]);

  /** Manda la acción; cambia la vista al momento y luego recarga. */
  const act = useCallback(
    async (payload: Record<string, unknown>, optimistic?: (sale: Sale) => Sale) => {
      setBusy(true);
      if (optimistic && Array.isArray(payload.keys)) {
        const keys = new Set(payload.keys as string[]);
        setData((prev) => (prev ? { ...prev, sales: prev.sales.map((sale) => (keys.has(sale.key) ? optimistic(sale) : sale)) } : prev));
      }
      try {
        const res = await fetch("/api/admin/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) setError(json?.error ?? `HTTP ${res.status}`);
        return res.ok;
      } finally {
        setBusy(false);
        load();
      }
    },
    [load]
  );

  const pack = (keys: string[], packed: boolean) =>
    act({ op: "pack", keys, packed }, (sale) => ({
      ...sale,
      packedAt: packed ? sale.packedAt ?? new Date().toISOString() : null,
      items: sale.items.map((item) => ({ ...item, packed })),
    }));
  const ship = (keys: string[], shipped: boolean, tracking?: string) =>
    act({ op: "ship", keys, shipped, tracking }, (sale) => ({
      ...sale,
      shippedAt: shipped ? new Date().toISOString() : null,
      trackingNumber: shipped ? tracking || sale.trackingNumber : sale.trackingNumber,
    }));

  return { data, error, setError, loading, busy, load, act, pack, ship };
}

/** Abrir una venta: orden del stream/Mystery (con su clip) o compra de carpeta. */
function useSaleDetail() {
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const [folderSale, setFolderSale] = useState<Sale | null>(null);
  const openSale = useCallback((sale: Sale) => {
    if (sale.channel === "folder") setFolderSale(sale);
    else if (sale.ref.orderId) setDetailOrderId(sale.ref.orderId);
  }, []);
  return { detailOrderId, setDetailOrderId, folderSale, setFolderSale, openSale };
}

export default function SalesClient() {
  const [period, setPeriod] = useState<string>("90");
  const { data, error, setError, loading, busy, load, act, pack, ship } = useSales(`/api/admin/sales?days=${period}`);
  const [view, setView] = useState<View>("buyers");
  const [stage, setStage] = useState<StageFilter>("todo");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [query, setQuery] = useState("");
  const [mergeFrom, setMergeFrom] = useState<SaleBuyer | null>(null);
  const [showBefore, setShowBefore] = useState(false);
  const { detailOrderId, setDetailOrderId, folderSale, setFolderSale, openSale } = useSaleDetail();
  const ext = useExtensionVersion();
  const unshippedByBuyer = useUnshipped(data?.sales);

  const buyersByKey = useMemo(() => new Map((data?.buyers ?? []).map((buyer) => [buyer.key, buyer])), [data?.buyers]);

  /** Mismo nombre en otro canal (Palmstreet ↔ carpeta): se sugiere unir, nunca solo. */
  const twins = useMemo(() => {
    const byName = new Map<string, SaleBuyer[]>();
    for (const buyer of data?.buyers ?? []) {
      for (const name of [buyer.name, buyer.contact]) {
        const key = name ? norm(name.trim().replace(/^@+/, "")) : "";
        if (key.length >= 3) byName.set(key, [...(byName.get(key) ?? []), buyer]);
      }
    }
    const result = new Map<string, SaleBuyer>();
    for (const group of Array.from(byName.values())) {
      for (const buyer of group) {
        const mine = sideOf(buyer);
        const other = group.find((item) => item.key !== buyer.key && sideOf(item) !== mine && sideOf(item) !== "both" && mine !== "both");
        if (other && !result.has(buyer.key)) result.set(buyer.key, other);
      }
    }
    return result;
  }, [data?.buyers]);

  // Ventas que pasan canal + búsqueda (sin el filtro de etapa, para los conteos).
  const base = useMemo(() => {
    const needle = norm(query.trim());
    return (data?.sales ?? []).filter((sale) => {
      if (!packable(sale)) return false;
      if (channel !== "all" && sale.channel !== channel) return false;
      if (!needle) return true;
      const buyer = buyersByKey.get(sale.buyerKey);
      const hay = norm(
        [
          buyer?.name,
          ...(buyer?.identities.map((m) => m.label) ?? []),
          buyer?.contact,
          sale.title,
          sale.origin,
          sale.trackingNumber,
          ...sale.items.map((item) => `${item.name} ${item.code ?? ""}`),
        ]
          .filter(Boolean)
          .join(" ")
      );
      return hay.includes(needle);
    });
  }, [data?.sales, channel, query, buyersByKey]);

  const counts = useMemo(() => {
    const result = { todo: 0, packed: 0, shipped: 0, all: base.length };
    for (const sale of base) result[stageOf(sale)] += 1;
    return result;
  }, [base]);
  const totalMxn = useMemo(() => base.reduce((sum, sale) => sum + (sale.amountMxn ?? 0), 0), [base]);
  const channelCounts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const sale of data?.sales ?? []) if (packable(sale)) result[sale.channel] = (result[sale.channel] ?? 0) + 1;
    return result;
  }, [data?.sales]);
  const refunds = (data?.sales ?? []).filter((sale) => !packable(sale) && !sale.shippedAt);

  const visible = useMemo(() => base.filter((sale) => stage === "all" || stageOf(sale) === stage), [base, stage]);

  const buyerGroups = useMemo(() => {
    const map = new Map<string, Sale[]>();
    for (const sale of visible) map.set(sale.buyerKey, [...(map.get(sale.buyerKey) ?? []), sale]);
    return Array.from(map.entries()).map(([key, sales]) => ({ buyer: buyersByKey.get(key), key, sales }));
  }, [visible, buyersByKey]);

  return (
    <OpenSaleContext.Provider value={openSale}>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 self-start px-3 pb-24 pt-4 sm:px-6 sm:pt-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Ventas</h1>
          <span className="text-sm text-slate-500">Stream, Mystery y carpeta en un solo lugar</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            aria-label="Periodo"
            className="h-9 rounded-full border-0 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-900/5"
          >
            {PERIODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => load()}
            aria-label="Actualizar"
            className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" aria-label="Más" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-white">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 rounded-2xl p-1.5">
              <button
                type="button"
                onClick={() => setShowBefore(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
              >
                <Truck className="h-4 w-4 text-slate-400" /> Marcar enviadas las de antes de…
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-100">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar" className="shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Números: tocar = filtrar */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["todo", "Por empacar", counts.todo, Package],
            ["packed", "Por enviar", counts.packed, PackageCheck],
            ["all", "Vendido", mxn(totalMxn), null],
          ] as const
        ).map(([key, label, value, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStage(key)}
            className={`flex min-w-0 flex-col items-start rounded-3xl px-3.5 py-3 text-left sm:px-4 shadow-sm ring-1 transition ${
              stage === key ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-900 ring-slate-900/5 hover:ring-slate-300"
            }`}
          >
            <span className={`flex items-center gap-1.5 text-xs font-semibold ${stage === key ? "text-white/70" : "text-slate-500"}`}>
              {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
              {label}
            </span>
            <span className="w-full truncate text-xl font-black tabular-nums tracking-tight sm:text-2xl">{value}</span>
          </button>
        ))}
      </div>

      {refunds.length > 0 && (
        <p className="rounded-2xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-100">
          <b>{refunds.length}</b> Mystery sin carta por reembolsar ({refunds.map((sale) => buyersByKey.get(sale.buyerKey)?.name).join(", ")}).
        </p>
      )}

      {/* Controles */}
      <div className="sticky top-0 z-20 -mx-3 flex flex-col gap-2 bg-[#f0ecdc]/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-2">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4 shadow-sm ring-1 ring-slate-900/5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Comprador, carta, producto, guía…"
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Borrar búsqueda" className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          <div className="flex shrink-0 items-center rounded-full bg-slate-900/5 p-1">
            {(
              [
                ["buyers", "Personas"],
                ["dates", "Fechas"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${view === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          <div className="flex shrink-0 items-center rounded-full bg-slate-900/5 p-1">
            {STAGES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStage(key)}
                className={`flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${
                  stage === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                }`}
              >
                {label}
                <span className="tabular-nums opacity-50">{counts[key]}</span>
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {(["all", "stream", "mystery", "folder"] as const).map((key) => {
              const meta = key === "all" ? null : CHANNEL[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannel(key)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${
                    channel === key ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200"
                  }`}
                >
                  {meta ? <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} /> : null}
                  {meta ? meta.label : "Todo"}
                  {meta ? <span className="tabular-nums opacity-50">{channelCounts[key] ?? 0}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!data ? (
        <p className="py-16 text-center text-sm text-slate-400">Cargando…</p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-3xl bg-white py-14 text-center shadow-sm ring-1 ring-slate-900/5">
          <PackageCheck className="h-8 w-8 text-slate-300" />
          <b className="text-slate-700">{stage === "todo" ? "Todo empacado" : stage === "packed" ? "Nada por enviar" : "Nada por aquí"}</b>
          <span className="text-sm text-slate-500">{query ? "Prueba con otra búsqueda." : "Cambia el filtro o el periodo para ver más."}</span>
        </div>
      ) : view === "buyers" ? (
        <div className="flex flex-col gap-3">
          {buyerGroups.map(({ key, buyer, sales }) => (
            <BuyerCard
              key={key}
              buyer={buyer}
              sales={sales}
              busy={busy}
              onPack={pack}
              onShip={ship}
              twin={twins.get(key) ?? null}
              onMerge={() => buyer && setMergeFrom(buyer)}
              onMergeWith={(into) => act({ op: "merge", from: key, into: into.key })}
              onUnmerge={(alias) => act({ op: "unmerge", key: alias })}
              shippingSlot={
                buyer ? (
                  <BuyerShipping
                    buyer={buyer}
                    unshipped={unshippedByBuyer.get(key) ?? []}
                    presets={data.presets ?? []}
                    ext={ext}
                    onChanged={load}
                  />
                ) : null
              }
            />
          ))}
        </div>
      ) : (
        <DateList
          sales={visible}
          buyersByKey={buyersByKey}
          busy={busy}
          onPack={pack}
          onBuyer={(name) => {
            setQuery(name);
            setView("buyers");
          }}
        />
      )}

      <MergeDrawer
        from={mergeFrom}
        buyers={data?.buyers ?? []}
        onClose={() => setMergeFrom(null)}
        onPick={async (into) => {
          if (!mergeFrom) return;
          if (await act({ op: "merge", from: mergeFrom.key, into: into.key })) setMergeFrom(null);
        }}
      />

      <ShipBeforeDrawer
        open={showBefore}
        onClose={() => setShowBefore(false)}
        sales={data?.sales ?? []}
        period={period}
        onShowAll={() => setPeriod("all")}
        onConfirm={async (keys) => {
          for (let i = 0; i < keys.length; i += 500) {
            const chunk = keys.slice(i, i + 500);
            await pack(chunk, true);
            await ship(chunk, true);
          }
          setShowBefore(false);
        }}
      />

      {/* Orden del stream / Mystery: todo de la compra + el clip del despacho. */}
      <OrderDetailDialog
        orderId={detailOrderId}
        onClose={() => setDetailOrderId(null)}
        refreshKey={data?.sales}
        onOpenOrder={setDetailOrderId}
      />
      <FolderSaleDrawer
        sale={folderSale}
        buyer={folderSale ? buyersByKey.get(folderSale.buyerKey) : undefined}
        onClose={() => setFolderSale(null)}
      />
    </div>
    </OpenSaleContext.Provider>
  );
}

// ─── Por comprador ─────────────────────────────────────────────────────────

function BuyerCard({
  buyer,
  sales,
  busy,
  onPack,
  onShip,
  twin,
  onMerge,
  onMergeWith,
  onUnmerge,
  compact = false,
  shippingSlot = null,
}: {
  compact?: boolean;
  /** Dirección y guía del comprador (BuyerShipping), arriba de las acciones del paquete. */
  shippingSlot?: React.ReactNode;
  buyer: SaleBuyer | undefined;
  sales: Sale[];
  busy: boolean;
  onPack: (keys: string[], packed: boolean) => void;
  onShip: (keys: string[], shipped: boolean, tracking?: string) => void;
  twin: SaleBuyer | null;
  onMerge: () => void;
  onMergeWith: (into: SaleBuyer) => void;
  onUnmerge: (alias: string) => void;
}) {
  const [shipping, setShipping] = useState(false);
  const [tracking, setTracking] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const toPack = sales.filter((sale) => stageOf(sale) === "todo");
  const toShip = sales.filter((sale) => !sale.shippedAt);
  const shipped = sales.filter((sale) => sale.shippedAt);
  const total = sales.reduce((sum, sale) => sum + (sale.amountMxn ?? 0), 0);
  const channels = Array.from(new Set(sales.map((sale) => sale.channel)));
  const name = buyer?.name ?? "Comprador";

  return (
    <article className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
      {!compact && (
      <div className="flex items-start gap-3 px-4 pb-2 pt-4">
        <Avatar name={name} url={buyer?.avatarUrl ?? null} size={44} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1.5">
            {buyer ? (
              <Link href={`/studio/clientes/${buyer.customerId}`} className="truncate text-base font-bold text-slate-900 hover:underline">
                {name}
              </Link>
            ) : (
              <b className="truncate text-base text-slate-900">{name}</b>
            )}
            {channels.map((channel) => (
              <span key={channel} className={`h-1.5 w-1.5 shrink-0 rounded-full ${CHANNEL[channel].dot}`} title={CHANNEL[channel].label} />
            ))}
          </span>
          {buyer && alsoKnownAs(buyer).length ? (
            <span className="truncate text-xs text-slate-400">también {alsoKnownAs(buyer).join(", ")}</span>
          ) : null}
          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
            {buyer?.contact && (
              <span className="flex min-w-0 items-center gap-1">
                <MessageCircle className="h-3 w-3 shrink-0" />
                <span className="truncate">{buyer.contact}</span>
              </span>
            )}
            {buyer?.address && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{buyer.address}</span>
              </span>
            )}
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <b className="text-base tabular-nums text-slate-900">{mxn(total)}</b>
          <span className="text-xs text-slate-400">
            {sales.length} venta{sales.length === 1 ? "" : "s"}
          </span>
        </div>
        {buyer && (
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`Más opciones de ${name}`}
                className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 rounded-2xl p-1.5">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onMerge();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
              >
                <Link2 className="h-4 w-4 text-slate-400" /> Es la misma persona que…
              </button>
              <Link
                href={`/studio/clientes/${buyer.customerId}`}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
              >
                <UserRound className="h-4 w-4 text-slate-400" /> Ver ficha del cliente
              </Link>
              {buyer.identities.length > 1 &&
                buyer.identities.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onUnmerge(m.key);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <Unlink className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate">
                      Separar {m.label} <span className="text-slate-400">· {IDENTITY_LABEL[m.kind]}</span>
                    </span>
                  </button>
                ))}
            </PopoverContent>
          </Popover>
        )}
      </div>

      )}

      {twin && !compact && (
        <div className="mx-4 mb-2 flex items-center gap-2 rounded-2xl bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">
            ¿Es <b>{twin.name}</b> de {sideOf(twin) === "ps" ? "Palmstreet" : "la carpeta"}?
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => onMergeWith(twin)}
            className="shrink-0 rounded-full bg-white px-3 py-1 font-semibold text-sky-800 ring-1 ring-sky-200 disabled:opacity-40"
          >
            Unir
          </button>
        </div>
      )}

      <ul className="divide-y divide-slate-100">
        {sales.map((sale) => (
          <SaleRow key={sale.key} sale={sale} busy={busy} onPack={onPack} />
        ))}
      </ul>

      {shippingSlot ? <div className="pt-3">{shippingSlot}</div> : null}

      {/* Acciones del paquete completo */}
      {(toPack.length > 0 || toShip.length > 0 || shipped.length > 0) && (
        <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
          {shipping ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onShip(
                  toShip.map((sale) => sale.key),
                  true,
                  tracking
                );
                setShipping(false);
                setTracking("");
              }}
            >
              <input
                autoFocus
                value={tracking}
                onChange={(event) => setTracking(event.target.value)}
                placeholder="Número de guía (opcional)"
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              />
              <button type="submit" disabled={busy} className="h-10 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40">
                Enviado
              </button>
              <button type="button" onClick={() => setShipping(false)} aria-label="Cancelar" className="px-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {toPack.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPack(toPack.map((sale) => sale.key), true)}
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-bold text-slate-800 ring-1 ring-slate-200 hover:ring-slate-300 disabled:opacity-40"
                >
                  <PackageCheck className="h-4 w-4" /> Empacar {toPack.length > 1 ? `las ${toPack.length}` : ""}
                </button>
              )}
              {toShip.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShipping(true)}
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40"
                >
                  <Send className="h-4 w-4" /> Marcar enviado
                </button>
              )}
              {shipped.length > 0 && (
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-emerald-700">
                  <Truck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Enviado {shortDate(shipped[0].shippedAt!)}
                    {shipped.find((sale) => sale.trackingNumber)?.trackingNumber
                      ? ` · guía ${shipped.find((sale) => sale.trackingNumber)!.trackingNumber}`
                      : ""}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onShip(shipped.map((sale) => sale.key), false)}
                    title="Deshacer envío"
                    aria-label="Deshacer envío"
                    className="ml-1 rounded-full p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function SaleThumb({ sale }: { sale: Sale }) {
  const meta = CHANNEL[sale.channel];
  if (sale.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={sale.imageUrl} alt="" className="h-14 w-10 shrink-0 rounded-md object-cover shadow-sm ring-1 ring-slate-900/10" />;
  }
  return (
    <span className={`grid h-14 w-10 shrink-0 place-items-center rounded-md ${meta.tone}`}>
      <meta.icon className="h-4 w-4" />
    </span>
  );
}

/** Una venta: imagen, qué, de dónde, precio y la palomita de empacado. */
const KIND_LABEL: Record<SaleKind, string> = {
  auction: "Subasta",
  fixed: "Precio fijo",
  giveaway: "🎁 Regalo",
  manual: "Manual",
  cart: "Carrito",
  claim: "Apartado",
};

const clock = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ }).format(new Date(iso));

/** Abre el detalle de una venta (orden del stream con su clip, o carta de la carpeta). */
const OpenSaleContext = createContext<(sale: Sale) => void>(() => {});

/** Una venta: imagen, qué es, cómo se vendió, de dónde, precio y la palomita de empacado. */
function SaleRow({ sale, busy, onPack }: { sale: Sale; busy: boolean; onPack: (keys: string[], packed: boolean) => void }) {
  const openSale = useContext(OpenSaleContext);
  const meta = CHANNEL[sale.channel];
  const packed = Boolean(sale.packedAt);
  const cards = sale.channel === "mystery" ? sale.items : [];
  const giveaway = sale.kind === "giveaway";
  // Línea de datos: orden + despacho (stream) · lugar, condición y pago (carpeta).
  const facts =
    sale.channel === "folder"
      ? [sale.items[0]?.code, sale.spot, sale.condition, sale.paidVia === "mercadopago" ? "Mercado Pago" : "pagada a mano"]
      : [
          sale.orderNumber ? `#${sale.orderNumber.split("-").pop()}` : null,
          sale.dispatchedAt ? `despachada ${clock(sale.dispatchedAt)}` : sale.flag === "in_queue" ? "en fila" : null,
        ];

  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <button type="button" onClick={() => openSale(sale)} className="shrink-0" aria-label="Ver detalle">
        <SaleThumb sale={sale} />
      </button>
      <button type="button" onClick={() => openSale(sale)} className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span className="truncate text-sm font-semibold text-slate-900">
          {sale.quantity > 1 && sale.channel !== "mystery" ? `${sale.quantity}× ` : ""}
          {sale.title}
        </span>
        {/* Mystery: cada carta con su lugar en la carpeta (para sacarla al empacar). */}
        {cards.map((card, index) => (
          <span key={index} className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600">
            {cards.length > 1 && <span className="truncate font-medium">{card.name}</span>}
            <span className="shrink-0 font-mono text-[11px]">{card.code}</span>
            {card.spot && <span className="truncate text-slate-400">· {card.spot}</span>}
            {card.tier === "hit" && <span className="shrink-0 text-[10px] font-bold text-orange-600">HIT</span>}
          </span>
        ))}
        {facts.some(Boolean) && (
          <span className="truncate text-xs text-slate-600">{facts.filter(Boolean).join(" · ")}</span>
        )}
        {sale.note && <span className="truncate text-xs italic text-slate-500">“{sale.note}”</span>}
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
          <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${meta.tone}`}>{meta.label}</span>
          {sale.kind && (
            <span
              className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${
                giveaway ? "bg-pink-50 text-pink-700" : "bg-slate-100 text-slate-600"
              }`}
            >
              {KIND_LABEL[sale.kind]}
            </span>
          )}
          <span className="truncate">
            {/* "Live 12 dic" ya trae la fecha. */}
            {sale.origin.startsWith("Live ") ? sale.origin : `${sale.origin} · ${shortDate(sale.at)}`}
          </span>
          {sale.flag === "no_card" && <span className="text-amber-600">· 1+ sin carta</span>}
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className={`text-sm font-semibold tabular-nums ${giveaway ? "text-pink-600" : "text-slate-700"}`}>
            {giveaway ? "Regalo" : priceOf(sale)}
          </span>
          {sale.shippedAt ? (
            <span
              title={`Enviado ${shortDate(sale.shippedAt)}`}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600"
            >
              <Truck className="h-4 w-4" />
            </span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPack([sale.key], !packed)}
              title={packed ? "Empacada · tocar para quitar" : "Marcar empacada"}
              aria-label={packed ? "Quitar empacada" : "Marcar empacada"}
              aria-pressed={packed}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition disabled:opacity-60 ${
                packed ? "bg-emerald-500 text-white shadow-sm" : "text-slate-300 ring-1 ring-slate-200 hover:text-emerald-600 hover:ring-emerald-300"
              }`}
            >
              <Check className="h-4 w-4" strokeWidth={3} />
            </button>
          )}
        </div>
        {sale.hasVideo && (
          <button
            type="button"
            onClick={() => openSale(sale)}
            className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
          >
            <Film className="h-3 w-3" /> Video
          </button>
        )}
      </div>
    </li>
  );
}

// ─── Detalle de una venta de carpeta ──────────────────────────────────────

function FolderSaleDrawer({ sale, buyer, onClose }: { sale: Sale | null; buyer: SaleBuyer | undefined; onClose: () => void }) {
  const card = sale?.items[0];
  const rows: [string, string | null | undefined][] = sale
    ? [
        ["Carpeta", sale.origin],
        ["Lugar", sale.spot],
        ["Condición", sale.condition],
        ["Cómo", sale.kind === "cart" ? "Carrito (pagó al momento)" : "Apartado (pagó después)"],
        ["Pago", sale.paidVia === "mercadopago" ? "Mercado Pago" : "La marcaste pagada a mano"],
        ["Precio", priceOf(sale)],
        ["Pagada", `${shortDate(sale.at)} · ${clock(sale.at)}`],
        ["Comprador", buyer?.name],
        ["Contacto", buyer?.contact],
        ["Envío", sale.shippedAt ? `Enviada ${shortDate(sale.shippedAt)}${sale.trackingNumber ? ` · guía ${sale.trackingNumber}` : ""}` : sale.packedAt ? "Empacada" : "Por empacar"],
      ]
    : [];
  return (
    <BaseDrawer isOpen={Boolean(sale)} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col overflow-y-auto px-5 pb-6 pt-2" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h2 className="truncate text-lg font-black text-slate-900">{card?.name ?? "Carta"}</h2>
            <span className="font-mono text-xs text-slate-500">{card?.code}</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 flex gap-4">
          {card?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.imageUrl} alt="" className="w-32 shrink-0 self-start rounded-xl shadow-md ring-1 ring-slate-900/10 sm:w-40" />
          ) : null}
          <dl className="grid min-w-0 flex-1 grid-cols-1 gap-2 text-sm">
            {rows
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="flex min-w-0 flex-col">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                  <dd className="break-words text-slate-800">{value}</dd>
                </div>
              ))}
          </dl>
        </div>
        {sale?.ref.listId && (
          <a
            href={`/lists/${sale.ref.listId}`}
            target="_blank"
            rel="noreferrer"
            className="mt-5 flex h-11 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-bold text-white"
          >
            <FolderOpen className="h-4 w-4" /> Abrir la carpeta
          </a>
        )}
      </div>
    </BaseDrawer>
  );
}

// ─── Por fecha ─────────────────────────────────────────────────────────────

/** Ventas seguidas del mismo comprador van bajo un solo nombre. */
const runsOf = (sales: Sale[]) => {
  const runs: Sale[][] = [];
  for (const sale of sales) {
    const last = runs[runs.length - 1];
    if (last && last[0].buyerKey === sale.buyerKey) last.push(sale);
    else runs.push([sale]);
  }
  return runs;
};

function DateList({
  sales,
  buyersByKey,
  busy,
  onPack,
  onBuyer,
}: {
  sales: Sale[];
  buyersByKey: Map<string, SaleBuyer>;
  busy: boolean;
  onPack: (keys: string[], packed: boolean) => void;
  onBuyer: (name: string) => void;
}) {
  const days = useMemo(() => {
    const map = new Map<string, Sale[]>();
    for (const sale of sales) {
      const key = dayKey(sale.at);
      map.set(key, [...(map.get(key) ?? []), sale]);
    }
    return Array.from(map.values());
  }, [sales]);

  return (
    <div className="flex flex-col gap-4">
      {days.map((day) => (
        <section key={dayKey(day[0].at)} className="flex flex-col gap-1.5">
          <h2 className="flex items-baseline justify-between px-1 text-xs font-bold uppercase tracking-wide text-slate-500">
            <span>{dayLabel(day[0].at)}</span>
            <span className="tabular-nums text-slate-400">{mxn(day.reduce((sum, sale) => sum + (sale.amountMxn ?? 0), 0))}</span>
          </h2>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
            {runsOf(day).map((run) => {
              const buyer = buyersByKey.get(run[0].buyerKey);
              return (
                <li key={run[0].key} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => buyer && onBuyer(buyer.name)}
                    className="flex items-center gap-1.5 px-4 pt-2.5 text-left text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    <Avatar name={buyer?.name ?? "?"} url={buyer?.avatarUrl ?? null} size={18} />
                    {buyer?.name ?? "Comprador"}
                  </button>
                  <ul>
                    {run.map((sale) => (
                      <SaleRow key={sale.key} sale={sale} busy={busy} onPack={onPack} />
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ─── Unir compradores ──────────────────────────────────────────────────────

const IDENTITY_LABEL = { ps: "Palmstreet", u: "cuenta web", g: "invitado" } as const;
const SIDE_LABEL = { ps: "Palmstreet", web: "Carpeta", both: "Palmstreet + carpeta" } as const;

/** De qué lado compra: Palmstreet, la carpeta (cuenta o invitado) o los dos. */
const sideOf = (buyer: SaleBuyer): keyof typeof SIDE_LABEL => {
  const ps = buyer.identities.some((i) => i.kind === "ps");
  const web = buyer.identities.some((i) => i.kind !== "ps");
  return ps && web ? "both" : ps ? "ps" : "web";
};

/** Otros nombres con los que aparece (cuentas unidas). */
const alsoKnownAs = (buyer: SaleBuyer) =>
  Array.from(new Set(buyer.identities.map((i) => i.label))).filter((label) => norm(label) !== norm(buyer.name));

const sameName = (a: SaleBuyer, b: SaleBuyer | null) => {
  if (!b) return false;
  const names = (buyer: SaleBuyer) =>
    [buyer.name, buyer.contact].filter(Boolean).map((name) => norm(name!.trim().replace(/^@+/, "")));
  const other = names(b);
  return names(a).some((name) => other.includes(name));
};

function MergeDrawer({
  from,
  buyers,
  onClose,
  onPick,
}: {
  from: SaleBuyer | null;
  buyers: SaleBuyer[];
  onClose: () => void;
  onPick: (into: SaleBuyer) => void;
}) {
  const [query, setQuery] = useState("");
  useEffect(() => setQuery(""), [from]);
  const needle = norm(query.trim());
  const options = buyers
    .filter((buyer) => buyer.key !== from?.key)
    .filter((buyer) => !needle || norm(`${buyer.name} ${buyer.contact ?? ""} ${buyer.identities.map((m) => m.label).join(" ")}`).includes(needle))
    // Primero los que se llaman igual (o como el contacto que dejó).
    .sort((a, b) => Number(sameName(b, from)) - Number(sameName(a, from)))
    .slice(0, 60);

  return (
    <BaseDrawer isOpen={Boolean(from)} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="85vh">
      <div className="flex max-h-[calc(85dvh-2.25rem)] flex-col md:max-h-[calc(80vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-lg font-black text-slate-900">¿Quién más es {from?.name}?</h2>
            <span className="text-xs text-slate-500">Sus compras se verán juntas. Se puede separar después.</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="shrink-0 px-5 pb-2">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar comprador…"
            className="h-11 w-full rounded-xl bg-slate-100 px-4 text-sm outline-none placeholder:text-slate-400"
          />
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-3 pb-3">
          {options.map((buyer) => (
            <li key={buyer.key}>
              <button
                type="button"
                onClick={() => onPick(buyer)}
                className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-slate-50"
              >
                <Avatar name={buyer.name} url={buyer.avatarUrl} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-sm text-slate-900">{buyer.name}</b>
                  <span className="truncate text-xs text-slate-400">
                    {SIDE_LABEL[sideOf(buyer)]}
                    {buyer.contact ? ` · ${buyer.contact}` : ""}
                  </span>
                </span>
                <Link2 className="h-4 w-4 shrink-0 text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BaseDrawer>
  );
}

// ─── Arranque: lo viejo ya se envió ────────────────────────────────────────

function ShipBeforeDrawer({
  open,
  onClose,
  sales,
  period,
  onShowAll,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  sales: Sale[];
  period: string;
  onShowAll: () => void;
  onConfirm: (keys: string[]) => Promise<void>;
}) {
  const [date, setDate] = useState(() => dayKey(new Date().toISOString()));
  const [working, setWorking] = useState(false);
  const keys = sales
    .filter((sale) => packable(sale) && !sale.shippedAt && dayKey(sale.at) < date)
    .map((sale) => sale.key);

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-md" maxHeight="70vh">
      <div className="flex flex-col gap-4 px-5 pb-6 pt-2" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col">
            <h2 className="text-lg font-black text-slate-900">Ya enviadas</h2>
            <span className="text-sm text-slate-500">Marca como empacado y enviado todo lo vendido antes de un día.</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Antes del
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="rounded-lg bg-white px-2 py-1 ring-1 ring-slate-200" />
        </label>
        {period !== "all" && (
          <button type="button" onClick={onShowAll} className="text-left text-xs font-semibold text-slate-500 underline">
            Solo cuenta lo del periodo elegido: ver «Todo» para incluir lo más viejo
          </button>
        )}
        <button
          type="button"
          disabled={!keys.length || working}
          onClick={async () => {
            setWorking(true);
            try {
              await onConfirm(keys);
            } finally {
              setWorking(false);
            }
          }}
          className="h-12 rounded-2xl bg-slate-900 text-sm font-bold text-white disabled:opacity-30"
        >
          {working ? "Marcando…" : `Marcar ${keys.length} como enviadas`}
        </button>
      </div>
    </BaseDrawer>
  );
}

// ─── Ficha del cliente: sus compras ────────────────────────────────────────

/** Compras de un cliente con las mismas acciones que /studio/pedidos (empacar, enviar, ver la orden). */
export function CustomerSales({ customerId, onChange }: { customerId: number; onChange?: () => void }) {
  const { data, error, setError, loading, busy, load, pack, ship } = useSales(`/api/admin/sales?days=all&customer=${customerId}`);
  const { detailOrderId, setDetailOrderId, folderSale, setFolderSale, openSale } = useSaleDetail();
  const ext = useExtensionVersion();
  const unshippedByBuyer = useUnshipped(data?.sales);
  const buyer = data?.buyers[0];
  const sales = (data?.sales ?? []).filter(packable);
  const after =
    (fn: (keys: string[], value: boolean, extra?: string) => Promise<boolean>) =>
    async (keys: string[], value: boolean, extra?: string) => {
      await fn(keys, value, extra);
      onChange?.();
    };

  return (
    <OpenSaleContext.Provider value={openSale}>
      {error && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-100">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar" className="shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!data && loading ? (
        <div className="h-40 animate-pulse rounded-3xl bg-slate-100" />
      ) : sales.length === 0 ? (
        <p className="rounded-3xl bg-white px-4 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-900/5">
          Todavía no tiene compras.
        </p>
      ) : (
        <BuyerCard
          compact
          buyer={buyer}
          sales={sales}
          busy={busy}
          onPack={after(pack)}
          onShip={after(ship)}
          twin={null}
          onMerge={() => {}}
          onMergeWith={() => {}}
          onUnmerge={() => {}}
          shippingSlot={
            buyer ? (
              <BuyerShipping
                buyer={buyer}
                unshipped={unshippedByBuyer.get(buyer.key) ?? []}
                presets={data?.presets ?? []}
                ext={ext}
                onChanged={() => {
                  load();
                  onChange?.();
                }}
              />
            ) : null
          }
        />
      )}
      <OrderDetailDialog
        orderId={detailOrderId}
        onClose={() => setDetailOrderId(null)}
        refreshKey={data?.sales}
        onOpenOrder={setDetailOrderId}
      />
      <FolderSaleDrawer sale={folderSale} buyer={buyer} onClose={() => setFolderSale(null)} />
    </OpenSaleContext.Provider>
  );
}
