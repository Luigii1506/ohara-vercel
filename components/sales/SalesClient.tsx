"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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
  Send,
  Truck,
  Undo2,
  Unlink,
  X,
  UserRound,
  Coins,
  TrainFront,
} from "lucide-react";
import Link from "next/link";
import BaseDrawer from "@/components/ui/BaseDrawer";
import MergeDrawer from "@/components/customers/MergeDrawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar } from "@/components/live-stream/ui";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  studioButtonClass,
  StudioChips,
  StudioEmpty,
  StudioIconButton,
  StudioInput,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
  StudioSelect,
  StudioStat,
  StudioToolbar,
} from "@/components/studio/ui";
import type { Sale, SaleBuyer, SaleChannel, SaleKind } from "@/lib/sales/center";
import { tracksPacking } from "@/lib/sales/packing";
import type { AddressInput, ParcelPreset } from "@/lib/shipping/address";
import { useExtensionVersion } from "@/components/shipping/extensionBridge";
import { EditAddressDialog } from "@/components/shipping/ShippingTab";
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
  stream: { label: "Stream", icon: Radio, tone: "bg-st-info-soft text-st-info-ink", dot: "bg-st-info-dot" },
  mystery: { label: "Mystery", icon: Gift, tone: "bg-st-gold-soft text-st-gold-ink", dot: "bg-st-gold" },
  folder: { label: "Carpeta", icon: FolderOpen, tone: "bg-st-warn-soft text-st-warn-ink", dot: "bg-st-warn-dot" },
  reward: { label: "Canje", icon: Coins, tone: "bg-st-ok-soft text-st-ok-ink", dot: "bg-st-ok-dot" },
  game: { label: "Juego", icon: TrainFront, tone: "bg-st-warn-soft text-st-warn-ink", dot: "bg-st-warn-dot" },
};

const STAGES: [StageFilter, string][] = [
  ["todo", "Por empacar"],
  ["packed", "Por enviar"],
  ["shipped", "Enviadas"],
  ["all", "Todas"],
];

/** Mystery que solo trajo "sin carta" (reembolso): no hay nada que empacar. */
const packable = (sale: Sale) => !(sale.channel === "mystery" && sale.items.length === 0);
// Stream = solo informativo (se prepara en el live): nunca «por empacar», pasa directo a «por enviar» para la guía.
const stageOf = (sale: Sale): Stage =>
  sale.shippedAt ? "shipped" : sale.packedAt || !tracksPacking(sale.channel) ? "packed" : "todo";

const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const priceOf = (sale: Sale) =>
  sale.amountMxn !== null ? mxn(sale.amountMxn) : sale.amountUsd !== null ? `US$${sale.amountUsd.toFixed(2)}` : "";

const TZ = SHOP_TZ;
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
      const list = map.get(sale.buyerKey);
      if (list) list.push(sale);
      else map.set(sale.buyerKey, [sale]);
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
  const inFlight = useRef(false);
  const lastLoadedAt = useRef(0);

  const load = useCallback(async (force = true) => {
    if (inFlight.current) return;
    if (!force && Date.now() - lastLoadedAt.current < 15_000) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      setData(json);
      setError(null);
      lastLoadedAt.current = Date.now();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load(true);
    const onFocus = () => document.visibilityState === "visible" && load(false);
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
  const [editingAddress, setEditingAddress] = useState<{ username: string; userId: string | null; address: AddressInput | null } | null>(null);
  const { detailOrderId, setDetailOrderId, folderSale, setFolderSale, openSale } = useSaleDetail();
  const ext = useExtensionVersion();
  const unshippedByBuyer = useUnshipped(data?.sales);

  // Permite enlazar directo desde Mystery (?channel=mystery) o cualquier canal.
  useEffect(() => {
    const ch = new URLSearchParams(window.location.search).get("channel");
    if (ch === "stream" || ch === "mystery" || ch === "folder") setChannel(ch);
  }, []);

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
    for (const sale of visible) {
      const list = map.get(sale.buyerKey);
      if (list) list.push(sale);
      else map.set(sale.buyerKey, [sale]);
    }
    return Array.from(map.entries()).map(([key, sales]) => ({ buyer: buyersByKey.get(key), key, sales }));
  }, [visible, buyersByKey]);

  return (
    <OpenSaleContext.Provider value={openSale}>
      <StudioPage size="default">
        {/* Resumen KPI + periodo */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <div className="grid flex-1 grid-cols-3 gap-2.5">
            <StudioStat
              label="Por empacar"
              value={counts.todo}
              icon={Package}
              active={stage === "todo"}
              onClick={() => setStage("todo")}
            />
            <StudioStat
              label="Por enviar"
              value={counts.packed}
              icon={PackageCheck}
              active={stage === "packed"}
              onClick={() => setStage("packed")}
            />
            <StudioStat
              label="Vendido"
              value={mxn(totalMxn)}
              active={stage === "all"}
              onClick={() => setStage("all")}
            />
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1.5 self-end sm:self-center">
            <StudioSelect
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              aria-label="Periodo"
              className="w-28"
            >
              {PERIODS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </StudioSelect>
            <StudioIconButton variant="secondary" onClick={() => load()} aria-label="Actualizar" title="Actualizar">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </StudioIconButton>
            <Popover>
              <PopoverTrigger asChild>
                <StudioIconButton variant="secondary" aria-label="Más opciones" title="Más opciones">
                  <MoreHorizontal className="h-4 w-4" />
                </StudioIconButton>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 rounded-xl border-st-border p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => setShowBefore(true)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted"
                >
                  <Truck className="h-4 w-4 text-st-subtle" /> Marcar enviadas las de antes de…
                </button>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {error && (
          <StudioBanner tone="danger" onDismiss={() => setError(null)}>
            {error}
          </StudioBanner>
        )}

        {refunds.length > 0 && (
          <StudioBanner tone="warning">
            <b>{refunds.length}</b> Mystery sin carta por reembolsar ({refunds.map((sale) => buyersByKey.get(sale.buyerKey)?.name).join(", ")}).
          </StudioBanner>
        )}

        {/* Controles sticky */}
        <div className="sticky top-0 z-20 -mx-4 flex flex-col gap-2 border-b border-st-border/80 bg-st-canvas/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
          <StudioToolbar>
            <StudioSearchInput
              value={query}
              onChange={setQuery}
              onClear={() => setQuery("")}
              placeholder="Comprador, carta, producto, guía…"
              containerClassName="min-w-[200px] flex-1"
            />
            <StudioSegmented
              value={view}
              onChange={setView}
              options={[
                { value: "buyers", label: "Personas" },
                { value: "dates", label: "Fechas" },
              ]}
            />
          </StudioToolbar>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StudioChips
              value={stage}
              onChange={setStage}
              options={STAGES.map(([key, label]) => ({
                value: key,
                label,
                count: counts[key],
              }))}
            />
            <StudioChips
              value={channel}
              onChange={setChannel}
              options={[
                { value: "all", label: "Todo" },
                { value: "stream", label: "Stream", dot: CHANNEL.stream.dot, count: channelCounts.stream ?? 0 },
                { value: "mystery", label: "Mystery", dot: CHANNEL.mystery.dot, count: channelCounts.mystery ?? 0 },
                { value: "folder", label: "Carpeta", dot: CHANNEL.folder.dot, count: channelCounts.folder ?? 0 },
              ]}
            />
          </div>
        </div>

        {!data ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl border border-st-border bg-st-surface" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <StudioEmpty
            icon={PackageCheck}
            title={stage === "todo" ? "Todo empacado" : stage === "packed" ? "Nada por enviar" : "Nada por aquí"}
            description={query ? "Prueba con otra búsqueda." : "Cambia el filtro o el periodo para ver más."}
          />
        ) : view === "buyers" ? (
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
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
                      onEditAddress={(target) => setEditingAddress(target)}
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
          from={
            mergeFrom
              ? {
                  id: mergeFrom.customerId,
                  name: mergeFrom.name,
                  names: [mergeFrom.contact ?? "", ...mergeFrom.identities.map((m) => m.label)].filter(Boolean),
                }
              : null
          }
          onClose={() => setMergeFrom(null)}
          onPick={async (into) => {
            if (!mergeFrom) return;
            if (await act({ op: "merge", from: mergeFrom.key, into: `c:${into.id}` })) setMergeFrom(null);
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
        <EditAddressDialog
          buyer={editingAddress}
          onClose={() => setEditingAddress(null)}
          onSaved={() => {
            setEditingAddress(null);
            load();
          }}
        />
      </StudioPage>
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
  readOnly = false,
}: {
  compact?: boolean;
  /** Solo ver (ficha del cliente): sin empacar/enviar; lo de paquetes se hace en Pedidos. */
  readOnly?: boolean;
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
  const shippingInfo = buyer?.shipping ?? null;
  const showsShippingBox = Boolean(
    shippingSlot &&
      shippingInfo &&
      shippingInfo.state !== "web" &&
      (toShip.length > 0 || shippingInfo.shipment || shippingInfo.state === "review")
  );
  const hasOpenShipment = Boolean(showsShippingBox && shippingInfo?.shipment);
  const shippingOwnsPrimary = Boolean(showsShippingBox && toPack.length === 0);

  return (
    <article className="overflow-hidden rounded-xl border border-st-border bg-st-surface">
      {!compact && (
        <div className="flex items-start gap-3 border-b border-st-border-soft px-4 py-3.5">
          <Avatar name={name} url={buyer?.avatarUrl ?? null} size={40} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-1.5">
              {buyer ? (
                <Link href={`/studio/clientes/${buyer.customerId}`} className="truncate text-sm font-semibold text-st-ink hover:underline">
                  {name}
                </Link>
              ) : (
                <b className="truncate text-sm font-semibold text-st-ink">{name}</b>
              )}
              {channels.map((channel) => (
                <span key={channel} className={`h-1.5 w-1.5 shrink-0 rounded-full ${CHANNEL[channel].dot}`} title={CHANNEL[channel].label} />
              ))}
            </span>
            {buyer && alsoKnownAs(buyer).length ? (
              <span className="truncate text-xs text-st-subtle">también {alsoKnownAs(buyer).join(", ")}</span>
            ) : null}
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-st-subtle">
              {buyer?.contact && (
                <span className="flex min-w-0 items-center gap-1">
                  <MessageCircle className="h-3 w-3 shrink-0" />
                  <span className="truncate">{buyer.contact}</span>
                </span>
              )}
              {buyer?.address && !showsShippingBox && (
                <span className="flex min-w-0 items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">{buyer.address}</span>
                </span>
              )}
            </span>
          </div>
          <div className="flex shrink-0 flex-col items-end">
            <b className="text-sm font-semibold tabular-nums text-st-ink">{mxn(total)}</b>
            <span className="text-[11px] text-st-subtle">
              {sales.length} venta{sales.length === 1 ? "" : "s"}
            </span>
          </div>
          {buyer && (
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger asChild>
                <StudioIconButton
                  size="sm"
                  variant="ghost"
                  aria-label={`Más opciones de ${name}`}
                  className="-mr-1"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </StudioIconButton>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 rounded-xl border-st-border p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onMerge();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted"
                >
                  <Link2 className="h-4 w-4 text-st-subtle" /> Es la misma persona que…
                </button>
                <Link
                  href={`/studio/clientes/${buyer.customerId}`}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted"
                >
                  <UserRound className="h-4 w-4 text-st-subtle" /> Ver ficha del cliente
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
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted"
                    >
                      <Unlink className="h-4 w-4 shrink-0 text-st-subtle" />
                      <span className="truncate">
                        Separar {m.label} <span className="text-st-subtle">· {IDENTITY_LABEL[m.kind]}</span>
                      </span>
                    </button>
                  ))}
              </PopoverContent>
            </Popover>
          )}
        </div>
      )}

      {twin && !compact && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-st-info-line bg-st-info-soft px-3 py-2 text-xs text-st-info-ink">
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">
            ¿Es <b>{twin.name}</b> de {sideOf(twin) === "ps" ? "Palmstreet" : "la carpeta"}?
          </span>
          <StudioButton size="sm" variant="secondary" disabled={busy} onClick={() => onMergeWith(twin)}>
            Unir
          </StudioButton>
        </div>
      )}

      <ul className="divide-y divide-st-border-soft">
        {sales.map((sale) => (
          <SaleRow key={sale.key} sale={sale} busy={busy} onPack={onPack} readOnly={readOnly} />
        ))}
      </ul>

      {shippingSlot ? <div className="pt-3">{shippingSlot}</div> : null}

      {readOnly && sales.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-st-border-soft bg-st-hover/70 px-4 py-3 text-xs text-st-subtle">
          <span>
            <b className="font-semibold tabular-nums text-st-ink">{toPack.length}</b> por empacar
          </span>
          <span>
            <b className="font-semibold tabular-nums text-st-ink">{toShip.length}</b> por enviar
          </span>
          <span>
            <b className="font-semibold tabular-nums text-st-ink">{shipped.length}</b> enviadas
            {shipped.find((sale) => sale.trackingNumber)?.trackingNumber
              ? ` · última guía ${shipped.find((sale) => sale.trackingNumber)!.trackingNumber}`
              : ""}
          </span>
        </div>
      )}

      {/* Acciones del paquete completo */}
      {!readOnly && (toPack.length > 0 || toShip.length > 0 || shipped.length > 0) && (
        <div className="flex flex-col gap-2 border-t border-st-border-soft bg-st-hover/70 px-4 py-3">
          {shipping ? (
            <form
              className="flex items-center gap-2"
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
              <StudioInput
                autoFocus
                value={tracking}
                onChange={(event) => setTracking(event.target.value)}
                placeholder="Número de guía (opcional)"
                className="min-w-0 flex-1"
              />
              <StudioButton type="submit" variant="primary" disabled={busy}>
                Enviado
              </StudioButton>
              <StudioIconButton variant="ghost" onClick={() => setShipping(false)} aria-label="Cancelar">
                <X className="h-4 w-4" />
              </StudioIconButton>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {toPack.length > 0 && (
                <StudioButton
                  variant="primary"
                  disabled={busy}
                  onClick={() => onPack(toPack.map((sale) => sale.key), true)}
                >
                  <PackageCheck className="h-4 w-4" /> Empacar {toPack.length > 1 ? `las ${toPack.length}` : ""}
                </StudioButton>
              )}
              {toShip.length > 0 && (
                <StudioButton
                  variant={hasOpenShipment ? "ghost" : shippingOwnsPrimary || toPack.length > 0 ? "secondary" : "primary"}
                  size={hasOpenShipment ? "sm" : "md"}
                  disabled={busy}
                  onClick={() => setShipping(true)}
                >
                  <Send className="h-3.5 w-3.5" />
                  {hasOpenShipment ? "Marcar enviado sin guía" : "Marcar enviado"}
                </StudioButton>
              )}
              {shipped.length > 0 && (
                <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-st-ok-ink">
                  <Truck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Enviado {shortDate(shipped[0].shippedAt!)}
                    {shipped.find((sale) => sale.trackingNumber)?.trackingNumber
                      ? ` · guía ${shipped.find((sale) => sale.trackingNumber)!.trackingNumber}`
                      : ""}
                  </span>
                  <StudioIconButton
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => onShip(shipped.map((sale) => sale.key), false)}
                    title="Deshacer envío"
                    aria-label="Deshacer envío"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </StudioIconButton>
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
    return <img src={sale.imageUrl} alt="" className="h-14 w-10 shrink-0 rounded-md object-cover ring-1 ring-st-focus/10" />;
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
function SaleRow({ sale, busy, onPack, readOnly = false }: { sale: Sale; busy: boolean; onPack: (keys: string[], packed: boolean) => void; readOnly?: boolean }) {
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
        <span className="truncate text-sm font-semibold text-st-ink">
          {sale.quantity > 1 && sale.channel !== "mystery" ? `${sale.quantity}× ` : ""}
          {sale.title}
        </span>
        {/* Mystery: cada carta con su lugar en la carpeta (para sacarla al empacar). */}
        {cards.map((card, index) => (
          <span key={index} className="flex min-w-0 items-center gap-1.5 text-xs text-st-subtle">
            {cards.length > 1 && <span className="truncate font-medium">{card.name}</span>}
            <span className="shrink-0 font-mono text-[11px]">{card.code}</span>
            {card.spot && <span className="truncate text-st-subtle">· {card.spot}</span>}
            {card.tier === "hit" && <span className="shrink-0 text-[10px] font-bold text-st-warn-ink">HIT</span>}
          </span>
        ))}
        {facts.some(Boolean) && (
          <span className="truncate text-xs text-st-subtle">{facts.filter(Boolean).join(" · ")}</span>
        )}
        {sale.note && <span className="truncate text-xs italic text-st-subtle">“{sale.note}”</span>}
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-st-subtle">
          <StudioBadge tone={sale.channel === "stream" ? "info" : sale.channel === "folder" ? "warning" : "neutral"}>
            {meta.label}
          </StudioBadge>
          {sale.kind && (
            <StudioBadge tone={giveaway ? "danger" : "neutral"}>
              {KIND_LABEL[sale.kind]}
            </StudioBadge>
          )}
          <span className="truncate">
            {/* "Live 12 dic" ya trae la fecha. */}
            {sale.origin.startsWith("Live ") ? sale.origin : `${sale.origin} · ${shortDate(sale.at)}`}
          </span>
          {sale.flag === "no_card" && <span className="text-st-warn-ink">· 1+ sin carta</span>}
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className={`text-sm font-semibold tabular-nums ${giveaway ? "text-st-live-ink" : "text-st-text"}`}>
            {giveaway ? "Regalo" : priceOf(sale)}
          </span>
          {sale.shippedAt ? (
            <span
              title={`Enviado ${shortDate(sale.shippedAt)}`}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-st-ok-soft text-st-ok-ink"
            >
              <Truck className="h-4 w-4" />
            </span>
          ) : !tracksPacking(sale.channel) ? (
            // Stream: se prepara en el live; aquí solo se ve (sin palomita de empacado).
            <span title="Stream: se prepara en el live" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-st-faint">
              <Radio className="h-4 w-4" />
            </span>
          ) : readOnly ? (
            <span
              title={packed ? "Empacada" : "Por empacar"}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${packed ? "bg-st-ok-soft text-st-ok-ink" : "bg-st-hover text-st-faint"}`}
            >
              {packed ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <Package className="h-4 w-4" />}
            </span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPack([sale.key], !packed)}
              title={packed ? "Empacada · tocar para quitar" : "Marcar empacada"}
              aria-label={packed ? "Quitar empacada" : "Marcar empacada"}
              aria-pressed={packed}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-colors disabled:opacity-60 ${
                packed
                  ? "border-st-ok-dot bg-st-ok-strong text-st-on-strong"
                  : "border-st-border bg-st-surface text-st-faint hover:border-st-ok-line hover:text-st-ok-ink"
              }`}
            >
              <Check className="h-4 w-4" strokeWidth={2.5} />
            </button>
          )}
        </div>
        {sale.hasVideo && (
          <button
            type="button"
            onClick={() => openSale(sale)}
            className="inline-flex items-center gap-1 rounded-md border border-st-border bg-st-hover px-2 py-0.5 text-[11px] font-medium text-st-subtle hover:bg-st-muted hover:text-st-ink"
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
            <h2 className="truncate text-base font-semibold text-st-ink">{card?.name ?? "Carta"}</h2>
            <span className="font-mono text-xs text-st-subtle">{card?.code}</span>
          </div>
          <StudioIconButton size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div className="mt-4 flex gap-4">
          {card?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.imageUrl} alt="" className="w-32 shrink-0 self-start rounded-lg ring-1 ring-st-focus/10 sm:w-40" />
          ) : null}
          <dl className="grid min-w-0 flex-1 grid-cols-1 gap-2 text-sm">
            {rows
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="flex min-w-0 flex-col">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-st-subtle">{label}</dt>
                  <dd className="break-words text-st-text">{value}</dd>
                </div>
              ))}
          </dl>
        </div>
        {sale?.ref.listId && (
          <a
            href={`/lists/${sale.ref.listId}`}
            target="_blank"
            rel="noreferrer"
            className={studioButtonClass("primary", "md", "mt-5 w-full")}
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
          <h2 className="flex items-baseline justify-between px-1 text-xs font-semibold uppercase tracking-wide text-st-subtle">
            <span>{dayLabel(day[0].at)}</span>
            <span className="tabular-nums text-st-subtle">{mxn(day.reduce((sum, sale) => sum + (sale.amountMxn ?? 0), 0))}</span>
          </h2>
          <ul className="divide-y divide-st-border-soft overflow-hidden rounded-xl border border-st-border bg-st-surface">
            {runsOf(day).map((run) => {
              const buyer = buyersByKey.get(run[0].buyerKey);
              return (
                <li key={run[0].key} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => buyer && onBuyer(buyer.name)}
                    className="flex items-center gap-1.5 px-4 pt-2.5 text-left text-xs font-medium text-st-subtle hover:text-st-ink"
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

const IDENTITY_LABEL = { ps: "Palmstreet", u: "cuenta web", g: "invitado", tt: "TikTok" } as const;
const SIDE_LABEL = { ps: "Palmstreet", web: "Carpeta", both: "Palmstreet + carpeta" } as const;

/** De qué lado compra: Palmstreet, la carpeta (cuenta o invitado) o los dos. */
const sideOf = (buyer: SaleBuyer): keyof typeof SIDE_LABEL => {
  const ps = buyer.identities.some((i) => i.kind === "ps");
  const web = buyer.identities.some((i) => i.kind === "u" || i.kind === "g");
  return ps && web ? "both" : ps ? "ps" : "web";
};

/** Otros nombres con los que aparece (cuentas unidas). */
const alsoKnownAs = (buyer: SaleBuyer) =>
  Array.from(new Set(buyer.identities.map((i) => i.label))).filter((label) => norm(label) !== norm(buyer.name));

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
            <h2 className="text-base font-semibold text-st-ink">Ya enviadas</h2>
            <span className="text-xs text-st-subtle">Marca como empacado y enviado todo lo vendido antes de un día.</span>
          </div>
          <StudioIconButton size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-st-border bg-st-hover px-3.5 py-2.5 text-sm text-st-text">
          Antes del
          <StudioInput type="date" controlSize="sm" value={date} onChange={(event) => setDate(event.target.value)} className="w-auto" />
        </label>
        {period !== "all" && (
          <button type="button" onClick={onShowAll} className="text-left text-xs font-medium text-st-subtle underline hover:text-st-ink">
            Solo cuenta lo del periodo elegido: ver «Todo» para incluir lo más viejo
          </button>
        )}
        <StudioButton
          variant="primary"
          disabled={!keys.length || working}
          onClick={async () => {
            setWorking(true);
            try {
              await onConfirm(keys);
            } finally {
              setWorking(false);
            }
          }}
          className="w-full"
        >
          {working ? "Marcando…" : `Marcar ${keys.length} como enviadas`}
        </StudioButton>
      </div>
    </BaseDrawer>
  );
}

// ─── Ficha del cliente: sus compras ────────────────────────────────────────

/** Compras de un cliente con las mismas acciones que /studio/pedidos (empacar, enviar, ver la orden). */
export function CustomerSales({ customerId }: { customerId: number; onChange?: () => void }) {
  // Ficha del cliente = solo ver (decisión del dueño 2026-12-15): empacar, enviar, guías y direcciones se hacen
  // en Pedidos (Envíos J&T / Direcciones), para no tener dos lugares que hacen lo mismo.
  const { data, error, setError, loading, busy, pack, ship } = useSales(`/api/admin/sales?days=all&customer=${customerId}`);
  const { detailOrderId, setDetailOrderId, folderSale, setFolderSale, openSale } = useSaleDetail();
  const buyer = data?.buyers[0];
  const sales = (data?.sales ?? []).filter(packable);
  const q = encodeURIComponent(buyer?.shipping?.palmstreet?.username ?? buyer?.name ?? "");

  return (
    <OpenSaleContext.Provider value={openSale}>
      {error && (
        <StudioBanner tone="danger" className="mb-3" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      )}
      {!data && loading ? (
        <div className="h-40 animate-pulse rounded-xl border border-st-border bg-st-surface" />
      ) : sales.length === 0 ? (
        <StudioEmpty icon={Package} title="Sin compras" description="Todavía no tiene compras registradas." />
      ) : (
        <div className="flex flex-col gap-3">
          <BuyerCard
            compact
            readOnly
            buyer={buyer}
            sales={sales}
            busy={busy}
            onPack={pack}
            onShip={ship}
            twin={null}
            onMerge={() => {}}
            onMergeWith={() => {}}
            onUnmerge={() => {}}
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-st-subtle">
            <span>Empacar, enviar y guías:</span>
            <Link href={`/studio/pedidos/guias${q ? `?q=${q}` : ""}`} className="inline-flex items-center gap-1 font-medium text-st-ink hover:underline">
              <Truck className="h-3.5 w-3.5" /> Ir a Envíos J&amp;T
            </Link>
          </div>
        </div>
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
