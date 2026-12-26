"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Coins, FolderOpen, Gift, Loader2, Package, PackageCheck, RefreshCw, Truck, Undo2, TrainFront } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioDivider,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
  StudioSelect,
} from "@/components/studio/ui";
import { Avatar } from "@/components/shipping/board/ShippingBoardClient";
import type { Sale, SaleBuyer } from "@/lib/sales/center";
import { getPrefixIndex } from "@/lib/cards/sort";

/**
 * Studio → Pedidos: control de EMPACADO de lo que se vende por Ohara (Mystery y Carpeta). Decisión del dueño
 * 2026-12-17: aquí no se generan guías ni se ve el stream (se vende y prepara por fuera); solo «¿ya lo guardé?».
 * Cada carta trae su lugar en la carpeta para sacarla. Los envíos y guías viven en «Generar guía» / «Envíos J&T».
 */

const API = "/api/admin/sales";
/** Solo empacar (dueño 2026-12-17: «no quiero marcar todo dos veces»): lo enviado lo marca J&T y sale de aquí. */
type Stage = "todo" | "packed";
type Channel = "all" | "mystery" | "folder" | "reward" | "game";
type PackChannel = Exclude<Channel, "all">;

/** Cómo se ve cada grupo: Mystery, Carpeta, Canje de Berries (lib/berries/rewards.ts) y cartas ganadas en los juegos. */
const GROUP_UI: Record<PackChannel, { label: string; icon: typeof Gift; tone: string; ink: string }> = {
  mystery: { label: "Mystery", icon: Gift, tone: "bg-st-gold-soft text-st-gold-ink", ink: "text-st-gold" },
  folder: { label: "Carpeta", icon: FolderOpen, tone: "bg-st-info-soft text-st-info-ink", ink: "text-st-info-ink" },
  reward: { label: "Canje", icon: Coins, tone: "bg-st-ok-soft text-st-ok-ink", ink: "text-st-ok-ink" },
  game: { label: "Juego", icon: TrainFront, tone: "bg-st-warn-soft text-st-warn-ink", ink: "text-st-warn-ink" },
};
/** Por comprador (para armar cada paquete) o por carta (dueño 2026-12-18: «todas las cartas a empacar, ordenadas»). */
type View = "buyer" | "card";

const PERIODS = [
  ["all", "Todo"],
  ["30", "30 días"],
  ["90", "90 días"],
  ["365", "1 año"],
] as const;

const TZ = SHOP_TZ;
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso)).replace(".", "");
const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const priceOf = (sale: Sale) =>
  sale.amountMxn !== null ? mxn(sale.amountMxn) : sale.amountUsd !== null ? `US$${sale.amountUsd.toFixed(2)}` : "";
const norm = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Mystery: cada carta es su propia fila (dueño 2026-12-17: «todo individual»; una compra de 10 sobres no es UN pendiente).
 * La venta se parte en una por carta con llave `draw:<id>` y su propio empacado; el precio se reparte entre los sobres.
 */
const perCard = (sales: Sale[]): Sale[] =>
  sales.flatMap((sale) =>
    sale.channel === "mystery" && sale.items.length && sale.items.every((item) => item.drawId)
      ? sale.items.map((item) => ({
          ...sale,
          key: `draw:${item.drawId}`,
          title: item.name,
          items: [item],
          quantity: 1,
          packedAt: item.packedAt ?? null,
          amountMxn: sale.amountMxn !== null ? sale.amountMxn / sale.items.length : null,
          amountUsd: sale.amountUsd !== null ? sale.amountUsd / sale.items.length : null,
        }))
      : [sale]
  );

/** Mystery que solo trajo «sin carta» (reembolso): no hay nada que empacar. */
const packable = (sale: Sale) => !(sale.channel === "mystery" && sale.items.length === 0);
const stageOf = (sale: Sale): Stage => (sale.packedAt ? "packed" : "todo");

/** Premio que no es carta (sobre sellado, caja…): al final de la lista por carta. */
const isProduct = (sale: Sale) => sale.items.length > 0 && sale.items.every((item) => item.product);
/**
 * Orden de la lista por carta: el mismo de la colección (OP → EB → ST → P → PRB → otros), luego el código con los números
 * rellenos (OP01-002 antes que OP01-010) y el nombre; los productos al final.
 */
const cardSortKey = (sale: Sale) => {
  const code = (sale.items[0]?.code ?? "").toUpperCase().trim();
  const name = norm(sale.items[0]?.name ?? sale.title);
  if (isProduct(sale)) return `9|${code}|${name}`;
  if (!code) return `8|${name}`;
  return `${getPrefixIndex(code)}|${code.replace(/\d+/g, (m) => m.padStart(4, "0"))}|${name}`;
};

export default function PackingClient() {
  const [data, setData] = useState<{ sales: Sale[]; buyers: SaleBuyer[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<string>("all");
  const [stage, setStage] = useState<Stage>("todo");
  const [channel, setChannel] = useState<Channel>("all");
  const [view, setView] = useState<View>("buyer");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Lo último que se movió, para «Deshacer» (si el comprador desaparece de la pestaña, se regresa desde aquí). */
  const [undo, setUndo] = useState<{ keys: string[]; packed: boolean; label: string } | null>(null);
  /**
   * Ventas que se movieron desde la última carga: se quedan a la vista en su pestaña (en verde / pendiente) y el
   * comprador no cambia de lugar ni desaparece al empacar (dueño 2026-12-17: «¿por qué se mueve de lugar?»). Al recargar
   * o cambiar de pestaña se acomoda todo.
   */
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 10_000);
    return () => clearTimeout(timer);
  }, [undo]);

  // Links directos: ?channel=mystery|folder y ?q=<búsqueda>.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ch = params.get("channel");
    if (ch === "mystery" || ch === "folder" || ch === "reward" || ch === "game") setChannel(ch);
    const q = params.get("q");
    if (q) setQuery(q);
    if (params.get("view") === "cartas") setView("card");
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch(`${API}?packing=1&days=${period}`, { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudieron cargar las ventas");
      const json = (await res.json()) as { sales: Sale[]; buyers: SaleBuyer[] };
      setData({ ...json, sales: perCard(json.sales) });
      setTouched(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las ventas");
    } finally {
      setLoading(false);
    }
  }, [period]);
  useEffect(() => {
    load();
  }, [load]);

  /** Empacado sí/no, al momento (si falla, se regresa). */
  const pack = async (keys: string[], packed: boolean, busyKey: string, label?: string) => {
    if (!keys.length) return;
    setUndo(label ? { keys, packed, label } : null);
    setTouched((prev) => new Set([...Array.from(prev), ...keys]));
    const before = data;
    const now = new Date().toISOString();
    setData((d) =>
      d && {
        ...d,
        sales: d.sales.map((sale) =>
          keys.includes(sale.key)
            ? { ...sale, packedAt: packed ? sale.packedAt ?? now : null, items: sale.items.map((item) => ({ ...item, packed })) }
            : sale
        ),
      }
    );
    setBusy(busyKey);
    try {
      const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "pack", keys, packed }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || "No se pudo guardar");
    } catch (err) {
      setData(before);
      setUndo(null);
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setBusy(null);
    }
  };

  const buyersByKey = useMemo(() => new Map((data?.buyers ?? []).map((buyer) => [buyer.key, buyer])), [data?.buyers]);

  // Canal + búsqueda (sin la etapa, para los conteos).
  const base = useMemo(() => {
    const needle = norm(query.trim());
    return (data?.sales ?? []).filter((sale) => {
      if (!packable(sale) || sale.shippedAt) return false;
      if (channel !== "all" && sale.channel !== channel) return false;
      if (!needle) return true;
      const buyer = buyersByKey.get(sale.buyerKey);
      return norm(
        [buyer?.name, ...(buyer?.identities.map((m) => m.label) ?? []), sale.title, sale.origin, ...sale.items.map((i) => `${i.name} ${i.code ?? ""}`)]
          .filter(Boolean)
          .join(" ")
      ).includes(needle);
    });
  }, [data?.sales, channel, query, buyersByKey]);

  const counts = useMemo(() => {
    const result = { todo: 0, packed: 0 };
    for (const sale of base) result[stageOf(sale)] += 1;
    return result;
  }, [base]);
  const channelCounts = useMemo(() => {
    const result = { mystery: 0, folder: 0, reward: 0, game: 0 };
    for (const sale of data?.sales ?? []) if (packable(sale) && !sale.shippedAt && stageOf(sale) === "todo" && sale.channel !== "stream") result[sale.channel] += 1;
    return result;
  }, [data?.sales]);
  const refunds = (data?.sales ?? []).filter((sale) => !packable(sale) && !sale.shippedAt);

  // Cambiar de pestaña acomoda todo (lo empacado deja «Por empacar»).
  useEffect(() => setTouched(new Set()), [stage]);

  // Por comprador; primero quien lleva más tiempo esperando. Lo que se acaba de mover sigue contando (no salta).
  const groups = useMemo(() => {
    const visible = base.filter(
      (sale) => stageOf(sale) === stage || touched.has(sale.key)
    );
    const map = new Map<string, Sale[]>();
    for (const sale of visible) map.set(sale.buyerKey, [...(map.get(sale.buyerKey) ?? []), sale]);
    return Array.from(map.entries())
      .map(([key, sales]) => {
        const sorted = [...sales].sort((a, b) => a.at.localeCompare(b.at));
        return { key, buyer: buyersByKey.get(key), sales: sorted, oldest: sorted[0]?.at ?? "" };
      })
      .sort((a, b) => (stage === "todo" ? a.oldest.localeCompare(b.oldest) : b.oldest.localeCompare(a.oldest)));
  }, [base, stage, buyersByKey, touched]);

  // Por carta: todo lo visible en una sola lista, ordenada por código; los productos al final.
  const cardRows = useMemo(() => {
    const visible = base.filter((sale) => stageOf(sale) === stage || touched.has(sale.key));
    return visible.map((sale) => ({ sale, sort: cardSortKey(sale) })).sort((a, b) => a.sort.localeCompare(b.sort)).map((row) => row.sale);
  }, [base, stage, touched]);
  const firstProduct = cardRows.findIndex(isProduct);
  const buyerName = (sale: Sale) => buyersByKey.get(sale.buyerKey)?.name ?? "Comprador";
  const empty = view === "card" ? cardRows.length === 0 : groups.length === 0;

  return (
    <StudioPage size="default">
      {/* UNA barra de filtros (v2.1): buscar → etapa → canal; a la derecha la vista, el periodo y recargar. */}
      <div className="flex flex-wrap items-center gap-2">
        <StudioSearchInput
          controlSize="sm"
          value={query}
          onChange={setQuery}
          onClear={() => setQuery("")}
          placeholder="Comprador, carta, código, carpeta…"
          containerClassName="w-full sm:w-64"
        />
        <StudioChips
          label="Etapa"
          value={stage}
          onChange={setStage}
          options={[
            { value: "todo", label: "Por empacar", count: counts.todo },
            { value: "packed", label: "Empacadas sin enviar", count: counts.packed },
          ]}
        />
        <StudioDivider className="hidden sm:block" />
        <StudioChips
          label="Canal"
          value={channel}
          onChange={setChannel}
          options={[
            { value: "all", label: "Todo" },
            { value: "mystery", label: "Mystery", dot: "bg-st-gold", count: channelCounts.mystery },
            { value: "folder", label: "Carpeta", dot: "bg-st-info-dot", count: channelCounts.folder },
            ...(channelCounts.reward ? [{ value: "reward" as const, label: "Canje", dot: "bg-st-ok-dot", count: channelCounts.reward }] : []),
            ...(channelCounts.game ? [{ value: "game" as const, label: "Juego", dot: "bg-st-warn-dot", count: channelCounts.game }] : []),
          ]}
        />
        <div className="ml-auto flex items-center gap-2">
          <StudioSegmented
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: "buyer", label: "Por comprador" },
              { value: "card", label: "Por carta" },
            ]}
          />
          <StudioSelect controlSize="sm" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Periodo" className="w-28">
            {PERIODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </StudioSelect>
          <StudioButton size="icon-sm" variant="ghost" onClick={() => load()} aria-label="Recargar" title="Recargar">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </StudioButton>
        </div>
      </div>

      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}
      {refunds.length > 0 ? (
        <StudioBanner tone="warning">
          <b>{refunds.length}</b> Mystery sin carta por reembolsar ({refunds.map((sale) => buyersByKey.get(sale.buyerKey)?.name ?? "?").join(", ")}).
        </StudioBanner>
      ) : null}

      <StudioCard>
        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-st-subtle">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando ventas…
          </div>
        ) : empty ? (
          <StudioEmpty
            icon={PackageCheck}
            title={stage === "todo" ? "Todo empacado" : stage === "packed" ? "Nada empacado por enviar" : "Nada por aquí"}
            description={query ? "Prueba con otro nombre, carta o código." : "Cambia el filtro o el periodo para ver más."}
          />
        ) : view === "card" ? (
          <>
            <div className="border-b border-st-border-soft px-4 py-2 text-[11px] tabular-nums text-st-subtle">
              {firstProduct === -1 ? cardRows.length : firstProduct} carta{(firstProduct === -1 ? cardRows.length : firstProduct) === 1 ? "" : "s"}
              {firstProduct >= 0 ? ` · ${cardRows.length - firstProduct} producto${cardRows.length - firstProduct === 1 ? "" : "s"}` : ""} · ordenadas OP → EB → ST →
              P, productos al final
            </div>
            <ul className="divide-y divide-st-border-soft">
              {cardRows.map((sale, index) => (
                <li key={sale.key} className="list-none">
                  {index === firstProduct ? (
                    <div className="flex items-center gap-1.5 border-b border-st-border-soft bg-st-hover px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-st-subtle">
                      <Package className="h-3.5 w-3.5" /> Productos
                    </div>
                  ) : null}
                  <ul>
                    <SaleLine
                      sale={sale}
                      buyer={buyerName(sale)}
                      large
                      busy={busy === sale.key}
                      onToggle={() =>
                        pack([sale.key], !sale.packedAt, sale.key, `${buyerName(sale)}: ${sale.packedAt ? "regresada a por empacar" : "empacada"}`)
                      }
                    />
                  </ul>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <ul className="divide-y divide-st-border-soft">
            {groups.map((group) => (
              <BuyerRow
                key={group.key}
                buyer={group.buyer}
                sales={group.sales}
                busy={busy}
                onPack={(keys, packed, busyKey, label) => pack(keys, packed, busyKey, label)}
              />
            ))}
          </ul>
        )}
      </StudioCard>

      {undo ? (
        <div className="fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6">
          <div className="flex items-center gap-3 rounded-lg bg-st-primary py-2 pl-4 pr-2 text-sm text-st-on-primary shadow-lg">
            <span className="truncate">{undo.label}</span>
            <button
              type="button"
              onClick={() => pack(undo.keys, !undo.packed, "undo")}
              className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-st-on-primary underline underline-offset-4 hover:bg-st-on-primary/10"
            >
              <Undo2 className="h-3.5 w-3.5" /> Deshacer
            </button>
          </div>
        </div>
      ) : null}
    </StudioPage>
  );
}

function BuyerRow({
  buyer,
  sales,
  busy,
  onPack,
}: {
  buyer: SaleBuyer | undefined;
  sales: Sale[];
  busy: string | null;
  onPack: (keys: string[], packed: boolean, busyKey: string, label?: string) => void;
}) {
  const name = buyer?.name ?? "Comprador";
  const toPack = sales.filter((sale) => stageOf(sale) === "todo");
  const done = sales.length - toPack.length;
  const cards = sales.reduce((n, sale) => n + (sale.channel === "mystery" ? sale.items.length : sale.quantity), 0);
  const total = sales.reduce((sum, sale) => sum + (sale.amountMxn ?? 0), 0);
  const ps = buyer?.identities.find((m) => m.kind === "ps")?.label.replace(/^@+/, "");
  // Por comprador, separado en Mystery y Carpeta (dueño 2026-12-17): un botón para cada grupo.
  const groups = (["mystery", "folder", "reward", "game"] as const)
    .map((channel) => ({ channel, sales: sales.filter((sale) => sale.channel === channel) }))
    .filter((group) => group.sales.length);

  return (
    <li className="flex flex-col gap-2.5 px-4 py-3.5">
      <div className="flex items-center gap-3">
        <Avatar name={name} url={buyer?.avatarUrl ?? null} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {buyer ? (
              <Link href={`/studio/clientes/${buyer.customerId}`} className="truncate text-sm font-semibold text-st-ink hover:underline">
                {name}
              </Link>
            ) : (
              <span className="truncate text-sm font-semibold text-st-ink">{name}</span>
            )}
            {ps && ps !== name ? <span className="truncate text-xs text-st-subtle">@{ps}</span> : null}
          </div>
          <span className="truncate text-[11px] tabular-nums text-st-subtle">
            {[`${cards} carta${cards === 1 ? "" : "s"}`, total ? mxn(total) : null, buyer?.address].filter(Boolean).join(" · ")}
          </span>
        </div>
        {/* Progreso del paquete: cuántas ya están empacadas */}
        <div className="flex w-28 shrink-0 flex-col items-end gap-1 sm:w-36" title={`${done} de ${sales.length} empacadas`}>
          <span className={cn("text-[11px] font-semibold tabular-nums", toPack.length ? "text-st-warn-ink" : "text-st-ok-ink")}>
            {toPack.length ? `${done}/${sales.length} empacadas` : "Todo empacado"}
          </span>
          <span className="h-1.5 w-full overflow-hidden rounded-full bg-st-muted">
            <span
              className={cn("block h-full rounded-full transition-[width]", toPack.length ? "bg-st-warn-dot" : "bg-st-ok-dot")}
              style={{ width: `${sales.length ? (done / sales.length) * 100 : 0}%` }}
            />
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:ml-11">
        {groups.map((group) => (
          <ChannelGroup key={group.channel} name={name} channel={group.channel} sales={group.sales} buyerKey={buyer?.key ?? name} busy={busy} onPack={onPack} />
        ))}
      </div>
    </li>
  );
}

/** Un grupo del comprador (Mystery o Carpeta): encabezado con su botón y sus ventas. */
function ChannelGroup({
  name,
  channel,
  sales,
  buyerKey,
  busy,
  onPack,
}: {
  name: string;
  channel: PackChannel;
  sales: Sale[];
  buyerKey: string;
  busy: string | null;
  onPack: (keys: string[], packed: boolean, busyKey: string, label?: string) => void;
}) {
  const mystery = channel === "mystery";
  const { icon: Icon, label, tone } = GROUP_UI[channel];
  const toPack = sales.filter((sale) => stageOf(sale) === "todo");
  const packedOnly = sales.filter((sale) => stageOf(sale) === "packed");
  const cards = sales.reduce((n, sale) => n + (mystery ? sale.items.length : sale.quantity), 0);
  const groupKey = `${channel}-${buyerKey}`;

  return (
    <div className="overflow-hidden rounded-st-md border border-st-border">
      <div className="flex items-center gap-2 border-b border-st-border-soft bg-st-muted/40 px-3 py-1.5">
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-semibold",
            tone
          )}
        >
          <Icon className="h-3.5 w-3.5" /> {label}
        </span>
        <span className="min-w-0 truncate text-xs tabular-nums text-st-subtle">
          {cards} carta{cards === 1 ? "" : "s"}
          {toPack.length ? ` · ${toPack.length === sales.length ? "sin empacar" : `faltan ${toPack.length}`}` : " · empacado"}
        </span>
        <div className="ml-auto">
          {toPack.length ? (
            <StudioButton
              size="sm"
              variant="secondary"
              disabled={busy === groupKey}
              onClick={() => onPack(toPack.map((sale) => sale.key), true, groupKey, `${name}: ${label} empacado`)}
            >
              {busy === groupKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackageCheck className="h-3.5 w-3.5" />}
              <span className="sm:hidden">Empacar</span>
              <span className="hidden sm:inline">Empacar {label}</span>
            </StudioButton>
          ) : packedOnly.length ? (
            <StudioButton
              size="sm"
              variant="ghost"
              disabled={busy === groupKey}
              onClick={() => onPack(packedOnly.map((sale) => sale.key), false, groupKey, `${name}: ${label} regresado a por empacar`)}
              title="Regresa este grupo a «Por empacar»"
            >
              {busy === groupKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
              Regresar
            </StudioButton>
          ) : null}
        </div>
      </div>
      <ul className="divide-y divide-st-border-soft">
        {sales.map((sale) => (
          <SaleLine
            key={sale.key}
            sale={sale}
            busy={busy === sale.key}
            onToggle={() => onPack([sale.key], !sale.packedAt, sale.key, `${name}: ${sale.packedAt ? "regresada a por empacar" : "empacada"}`)}
          />
        ))}
      </ul>
    </div>
  );
}

/** Una venta: de dónde viene, cada carta con su lugar en la carpeta y su estado. El estado es un botón: Pendiente ⇄
 * Empacada (para corregir una equivocación en cualquier momento). Lo enviado ya no se mueve aquí. */
function SaleLine({
  sale,
  buyer,
  large,
  busy,
  onToggle,
}: {
  sale: Sale;
  buyer?: string;
  /** Lista por carta: la imagen grande para reconocerla al sacarla (dueño 2026-12-18). */
  large?: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  const packed = Boolean(sale.packedAt);
  const mystery = sale.channel === "mystery";
  const ui = GROUP_UI[sale.channel === "stream" ? "folder" : sale.channel];
  const Icon = ui.icon;
  // Mystery: las cartas que le salieron; Carpeta: la carta (con su lugar en `sale.spot`).
  const lines = mystery
    ? sale.items.map((item) => ({ name: item.name, code: item.code, spot: item.spot, image: item.imageUrl, hit: item.tier === "hit" }))
    : [{ name: sale.items[0]?.name ?? sale.title, code: sale.items[0]?.code ?? null, spot: sale.spot, image: sale.items[0]?.imageUrl ?? sale.imageUrl, hit: false }];

  // «Live 12 dic» ya trae la fecha.
  // En la lista por carta va primero de quién es.
  const meta = [buyer ? `@${buyer.replace(/^@+/, "")}` : null, sale.origin, sale.origin.startsWith("Live ") ? null : shortDate(sale.at), sale.kind === "cart" ? "carrito" : null, priceOf(sale) || null]
    .filter(Boolean)
    .join(" · ");

  return (
    <li
      className={cn(
        "flex items-center gap-3 transition-colors hover:bg-st-hover",
        large ? "px-4 py-3" : "px-3 py-2",
        sale.shippedAt ? "bg-st-hover/70" : packed ? "bg-st-ok-soft/40" : "bg-st-surface"
      )}
    >
      {/* Casilla: empacada sí/no (se puede corregir siempre). Lo enviado ya no se mueve aquí. */}
      {sale.shippedAt ? (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-st-muted text-st-subtle" title="Enviada">
          <Truck className="h-3 w-3" />
        </span>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={packed}
          onClick={onToggle}
          disabled={busy}
          title={packed ? "Regresar a «Por empacar»" : "Marcar como empacada"}
          aria-label={packed ? `Regresar ${lines[0]?.name ?? "la carta"} a por empacar` : `Marcar ${lines[0]?.name ?? "la carta"} como empacada`}
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors disabled:opacity-60",
            packed ? "border-st-ok-dot bg-st-ok-dot text-st-on-strong" : "border-st-subtle/50 bg-st-surface hover:border-st-ok-dot"
          )}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin text-st-subtle" /> : packed ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {lines.map((line, index) => (
          <div key={index} className="flex min-w-0 items-center gap-2.5">
            {line.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={line.image}
                alt=""
                className={cn("shrink-0 rounded object-cover", large ? "h-[140px] w-[100px] rounded-md shadow-sm ring-1 ring-st-border" : "h-14 w-10")}
                loading="lazy"
              />
            ) : (
              <span className={cn("shrink-0 rounded bg-st-muted", large ? "h-[140px] w-[100px]" : "h-14 w-10")} />
            )}
            <div className="flex min-w-0 flex-col">
              <span className={cn("flex min-w-0 items-center gap-1.5", large ? "text-base" : "text-[13px]")}>
                <span className={cn("truncate font-medium", packed || sale.shippedAt ? "text-st-subtle" : "text-st-ink")}>{line.name}</span>
                {line.hit ? <span className="shrink-0 text-[10px] font-bold text-st-warn-ink">HIT</span> : null}
              </span>
              <span className={cn("flex min-w-0 items-center gap-1.5 font-st-mono text-st-subtle", large ? "text-sm" : "text-xs")}>
                {line.code ? <span className="shrink-0">{line.code}</span> : null}
                {line.spot ? <span className="truncate font-semibold text-st-text">· {line.spot}</span> : null}
              </span>
              {index === lines.length - 1 ? (
                <span className="flex min-w-0 items-center gap-1 text-[11px] text-st-subtle">
                  <Icon className={cn("h-3 w-3 shrink-0", ui.ink)} />
                  <span className="truncate tabular-nums">{meta}</span>
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      {/* Estado: texto con punto, ancho fijo para que las filas no bailen (§8.4) */}
      <span
        className={cn(
          "hidden w-28 shrink-0 items-center justify-end gap-1.5 text-xs font-medium sm:flex",
          sale.shippedAt ? "text-st-subtle" : packed ? "text-st-ok-ink" : "text-st-warn-ink"
        )}
        title={sale.shippedAt ? `Enviada ${shortDate(sale.shippedAt)}${sale.trackingNumber ? ` · guía ${sale.trackingNumber}` : ""}` : undefined}
      >
        <span className={cn("h-1.5 w-1.5 rounded-full", sale.shippedAt ? "bg-st-faint" : packed ? "bg-st-ok-dot" : "bg-st-warn-dot")} />
        {sale.shippedAt ? "Enviada" : packed ? "Empacada" : "Pendiente"}
      </span>
    </li>
  );
}
