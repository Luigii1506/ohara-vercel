"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  Send,
  Truck,
  Undo2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioField,
  StudioInput,
  StudioPage,
  StudioSearchInput,
  StudioSelect,
  StudioToolbar,
  type StudioTone,
} from "@/components/studio/ui";
import { AddressFields, AddressSummary, toDraft, type AddressDraft } from "@/components/shipping/AddressFields";
import {
  JT_BATCH_URL,
  JT_ORDER_URL,
  downloadBase64File,
  extensionCanBatch,
  extensionCanMessage,
  extensionReady,
  sendBatchToExtension,
  sendGuideToExtension,
  sendPalmstreetMessage,
  syncJtNow,
  useExtensionVersion,
  EXT_LATEST_VERSION,
} from "@/components/shipping/extensionBridge";
import { AddressDesk } from "@/components/shipping/guide/AddressDesk";
import { unpackedOf } from "@/lib/sales/packing";
import type { AddressFieldErrors, AddressInput, JtGuidePayload, Parcel, ParcelPreset } from "@/lib/shipping/address";
import { CONTENT_MAX, guideContent, guideRemarks, LABEL_REMARKS_MAX, validateAddress, type ContentProduct, type DeclaredLine } from "@/lib/shipping/address";
import { matchColonia } from "@/lib/shipping/colonia";
import { guideBlock, guideLabel, guideStateOf } from "@/lib/shipping/guideStatus";
import type {
  BoardBuyer,
  BoardDestination,
  BoardSale,
  BoardShipment,
  CarrierStatus,
  ShippingBoard,
} from "@/lib/shipping/board";

/**
 * Pedidos → Envíos: «Preparar órdenes» como en Skydropx, pero con J&T.
 * Por preparar → Preparadas (caja + contenido; de aquí se manda a J&T: Excel de Pedido múltiple o uno por uno)
 * → Enviadas (la extensión trae el número de guía de cada OHARA-<id>).
 * «Realizar pedido» en J&T siempre lo aprieta el dueño.
 */

/**
 * Sin etapa «En J&T» (dueño 2026-12-17: mandarla a J&T no quiere decir que se hizo el pedido ni que se imprimió): lo
 * mandado a J&T (`status: "opened"`) se queda en Preparadas con su aviso hasta que J&T da el número de guía → Enviadas.
 */
type Stage = "todo" | "prepared" | "created";
type Panel = { kind: "buyer"; id: number } | { kind: "shipment"; id: number } | null;
export type Flash = { tone: "success" | "warning" | "danger" | "info"; text: string } | null;

const API = "/api/admin/shipping/board";

async function call<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 422) throw new Error((json as { error?: string }).error || "No se pudo completar");
  return json as T;
}

export const mxn = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

export const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "—";

type AddrFilter = "ready" | "missing" | "all";

/** Lista para mandar: la misma regla en todas partes (lib/shipping/guideStatus.ts). */
const readyForGuide = (d: BoardDestination) => guideStateOf(d) === "ready";
export const destinationBadge = guideLabel;

const CARRIER: Record<CarrierStatus, { tone: StudioTone; text: string }> = {
  wait_print: { tone: "info", text: "Por imprimir" },
  printed: { tone: "neutral", text: "Etiqueta impresa" },
  picked: { tone: "success", text: "Recolectada" },
  cancelled: { tone: "danger", text: "Cancelada en J&T" },
};

const parcelText = (p: Parcel, presets: ParcelPreset[]) => {
  const preset = presets.find((x) => x.key === p.presetKey);
  const dims = p.lengthCm && p.widthCm && p.heightCm ? `${p.lengthCm}×${p.widthCm}×${p.heightCm} cm` : "sin medidas";
  return `${preset?.label ?? "Paquete"} · ${dims} · ${p.weightKg} kg`;
};

export function Avatar({ name, url, className }: { name: string; url: string | null; className?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={cn("h-8 w-8 shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full bg-st-muted text-xs font-semibold text-st-subtle", className)}>
      {name.replace(/^@/, "").slice(0, 1).toUpperCase()}
    </span>
  );
}

function Thumbs({ sales }: { sales: BoardSale[] }) {
  const images = sales.flatMap((s) => (s.items.length ? s.items.map((i) => i.imageUrl) : [s.imageUrl])).filter(Boolean) as string[];
  if (!images.length) return null;
  return (
    <div className="flex -space-x-2">
      {images.slice(0, 5).map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${src}-${i}`} src={src} alt="" className="h-8 w-6 rounded border border-st-surface object-cover shadow-sm" />
      ))}
      {images.length > 5 ? (
        <span className="grid h-8 w-6 place-items-center rounded border border-st-surface bg-st-muted text-[10px] font-semibold text-st-subtle">
          +{images.length - 5}
        </span>
      ) : null}
    </div>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 shrink-0 cursor-pointer rounded border-st-subtle/40 accent-st-ink"
    />
  );
}

export default function ShippingBoardClient() {
  const [board, setBoard] = useState<ShippingBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<Stage>("todo");
  // ?q= = abrir filtrado en un comprador (desde su ficha de cliente).
  const initialQuery = useSearchParams()?.get("q") ?? "";
  const [query, setQuery] = useState(initialQuery);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [bulkPreset, setBulkPreset] = useState("");
  // Por preparar / Preparadas: la guía solo sale con la dirección completa → se separan los listos de los que les falta.
  const [addr, setAddr] = useState<AddrFilter>(initialQuery ? "all" : "ready");
  const ext = useExtensionVersion();

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch(API, { cache: "no-store" });
      if (res.ok) setBoard((await res.json()) as ShippingBoard);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Mientras hay envíos esperando en J&T, se vuelve a leer solo (la extensión trae las guías).
  const waiting = board?.shipments.some((s) => s.status === "opened") ?? false;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, 30_000);
    return () => window.clearInterval(t);
  }, [waiting, load]);

  useEffect(() => setSelected(new Set()), [stage]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setFlash(null);
    try {
      await fn();
    } catch (error) {
      setFlash({ tone: "danger", text: error instanceof Error ? error.message : "No se pudo completar" });
    } finally {
      setBusy(null);
    }
  };

  const presets = board?.presets ?? [];
  const products = board?.products ?? [];
  const defaultKey = presets.find((p) => p.isDefault)?.key ?? presets[0]?.key ?? "";
  useEffect(() => {
    if (!bulkPreset && defaultKey) setBulkPreset(defaultKey);
  }, [bulkPreset, defaultKey]);

  const q = query.trim().toLowerCase();
  const matches = (p: { name: string; palmstreet: { username: string } | null; sales: BoardSale[] }, extra = "") =>
    !q ||
    [p.name, p.palmstreet?.username ?? "", extra, ...p.sales.flatMap((s) => [s.title, ...s.items.map((i) => `${i.name} ${i.code ?? ""}`)])]
      .join(" ")
      .toLowerCase()
      .includes(q);

  const byStage = useMemo(() => {
    const shipments = board?.shipments ?? [];
    return {
      todo: (board?.todo ?? []).filter((b) => matches(b)),
      prepared: shipments.filter((s) => (s.status === "prepared" || s.status === "opened") && matches(s, `${s.jtOrderId} ${s.trackingNumber ?? ""}`)),
      created: shipments.filter((s) => s.status === "created" && matches(s, `${s.jtOrderId} ${s.trackingNumber ?? ""}`)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, q]);

  // Llegó con ?q= (desde la ficha del cliente): abrir en la etapa donde está, una sola vez.
  const [jumped, setJumped] = useState(false);
  useEffect(() => {
    if (jumped || !initialQuery || !board) return;
    setJumped(true);
    if (byStage[stage].length) return;
    const found = (["todo", "prepared", "created"] as Stage[]).find((key) => byStage[key].length);
    if (found) setStage(found);
  }, [jumped, initialQuery, board, byStage, stage]);

  const counts = {
    todo: board?.todo.length ?? 0,
    prepared: board?.shipments.filter((s) => s.status === "prepared" || s.status === "opened").length ?? 0,
    created: board?.shipments.filter((s) => s.status === "created").length ?? 0,
  };

  const splitByAddress = stage === "todo" || stage === "prepared";
  const stageRows: (BoardBuyer | BoardShipment)[] = byStage[stage];
  const addrCounts = {
    all: stageRows.length,
    ready: stageRows.filter((r) => readyForGuide(r.destination)).length,
    missing: stageRows.filter((r) => !readyForGuide(r.destination)).length,
  };
  const rows = splitByAddress
    ? stageRows.filter((r) => addr === "all" || (addr === "ready") === readyForGuide(r.destination))
    : stageRows;
  const idOf = (row: BoardBuyer | BoardShipment) => ("id" in row ? row.id : row.customerId);
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(idOf(r)));
  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const chosen = Array.from(selected).filter((id) => rows.some((r) => idOf(r) === id));

  // ─── Acciones ────────────────────────────────────────────────────────────

  const prepare = (customerIds: number[], presetKey: string, keys?: string[]) =>
    run("prepare", async () => {
      const { ids } = await call<{ ids: number[] }>({ op: "prepare", customerIds, presetKey, keys });
      await load(true);
      setSelected(new Set());
      setFlash({ tone: "success", text: `${ids.length} envío${ids.length === 1 ? "" : "s"} en Preparadas.` });
      if (customerIds.length === 1 && ids[0]) setPanel({ kind: "shipment", id: ids[0] });
      else setPanel(null);
    });

  const shipWithoutGuide = (keys: string[]) =>
    run("without", async () => {
      if (!window.confirm(`¿Marcar ${keys.length} venta${keys.length === 1 ? "" : "s"} como enviadas sin guía? (ya se mandaron por fuera)`)) return;
      const { count } = await call<{ count: number }>({ op: "ship_without_guide", keys });
      await load(true);
      setSelected(new Set());
      setPanel(null);
      setFlash({ tone: "success", text: `${count} venta${count === 1 ? "" : "s"} marcadas como enviadas.` });
    });

  const assignPreset = (ids: number[], presetKey: string) =>
    run("assign", async () => {
      for (const id of ids) await call({ op: "update", id, presetKey });
      await load(true);
      setFlash({ tone: "success", text: `Paquete cambiado en ${ids.length} envío${ids.length === 1 ? "" : "s"}.` });
    });

  const batch = (ids: number[]) =>
    run("batch", async () => {
      const res = await call<{ file: string | null; filename: string | null; count: number; skipped: { name: string; reason: string }[] }>({
        op: "batch",
        ids,
      });
      await load(true);
      setSelected(new Set());
      const skippedText = res.skipped.length
        ? ` Se quedaron fuera: ${res.skipped.map((s) => `${s.name} (${s.reason})`).join(", ")}.`
        : "";
      if (!res.file || !res.filename) {
        setFlash({ tone: "warning", text: `Ninguno estaba completo para el Excel.${skippedText}` });
        return;
      }
      const sent = extensionCanBatch(ext) ? await sendBatchToExtension({ name: res.filename, b64: res.file, count: res.count }) : false;
      if (sent) {
        setFlash({
          tone: res.skipped.length ? "warning" : "success",
          text: `Se abrió «Pedido múltiple» de J&T y se sube el Excel (${res.count}). Revisa y da «Realizar pedido»: las guías llegan solas.${skippedText}`,
        });
      } else {
        downloadBase64File(res.filename, res.file);
        window.open(JT_BATCH_URL, "_blank", "noopener");
        setFlash({
          tone: "warning",
          text: `Excel descargado (${res.count}). En J&T: «Importar Excel» → primera plantilla → «Cargar ahora» → «Realizar pedido».${skippedText}`,
        });
      }
    });

  const fill = (shipment: BoardShipment, seen: AddressInput | null) =>
    run(`fill-${shipment.id}`, async () => {
      const { payload } = await call<{ payload: JtGuidePayload }>({ op: "fill", id: shipment.id, seen });
      await load(true);
      const sent = extensionReady(ext) ? await sendGuideToExtension(payload) : false;
      if (sent) setFlash({ tone: "success", text: `Se abrió J&T con la guía de ${shipment.name}. Revisa y da «Realizar pedido».` });
      else {
        window.open(JT_ORDER_URL, "_blank", "noopener");
        setFlash({ tone: "warning", text: "Sin la extensión no se llena sola: instálala para que J&T se llene y la guía regrese sola." });
      }
    });

  const syncNow = () =>
    run("sync", async () => {
      const res = await syncJtNow();
      await load(true);
      if (!res.ok) setFlash({ tone: "warning", text: res.error ?? "No pude leer J&T." });
      else
        setFlash({
          tone: "success",
          text: res.shipped ? `J&T: ${res.shipped} guía${res.shipped === 1 ? "" : "s"} nueva${res.shipped === 1 ? "" : "s"}.` : "J&T leído: nada nuevo.",
        });
    });

  const panelBuyer = panel?.kind === "buyer" ? board?.todo.find((b) => b.customerId === panel.id) ?? null : null;
  const panelShipment = panel?.kind === "shipment" ? board?.shipments.find((s) => s.id === panel.id) ?? null : null;

  // ─── Vista ───────────────────────────────────────────────────────────────

  const STAGES: { value: Stage; label: string; count: number }[] = [
    { value: "todo", label: "Por preparar", count: counts.todo },
    { value: "prepared", label: "Preparadas", count: counts.prepared },
    { value: "created", label: "Enviadas", count: counts.created },
  ];

  const HINT: Record<Stage, string> = {
    todo: "Compradores con ventas sin enviar. Elige a quién mandar y con qué paquete.",
    prepared: "Revisa destino, paquete y contenido y mándalas a J&T (Excel para varias o «Llenar en J&T» para una). Se quedan aquí hasta que imprimes la guía en J&T; entonces pasan solas a Enviadas.",
    created: "Guía impresa en J&T (últimos 30 días). Las ventas ya cuentan como enviadas.",
  };

  const stageCanBatch = extensionCanBatch(ext);

  return (
    <StudioPage size="default">
      <StudioToolbar
        left={
          <>
            <StudioSearchInput controlSize="sm" value={query} onChange={setQuery} placeholder="Comprador, carta, OHARA-…" containerClassName="w-full sm:w-64" />
            <StudioChips value={stage} onChange={setStage} options={STAGES} />
          </>
        }
        right={
          <>
            {ext && !stageCanBatch ? (
              <StudioBadge tone="warning" title="El Excel y las guías automáticas necesitan la extensión nueva">
                Extensión {ext} → {EXT_LATEST_VERSION}
              </StudioBadge>
            ) : null}
            <StudioButton size="sm" onClick={syncNow} disabled={!stageCanBatch || busy === "sync"} title="Lee «Pedidos en línea» de J&T y trae las guías">
              {busy === "sync" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
              Revisar J&T
            </StudioButton>
            <StudioButton size="sm" variant="ghost" onClick={() => load()} aria-label="Recargar">
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </StudioButton>
          </>
        }
      />

      {flash ? (
        <StudioBanner tone={flash.tone} onDismiss={() => setFlash(null)}>
          {flash.text}
        </StudioBanner>
      ) : null}

      <StudioCard>
        {splitByAddress && addrCounts.all ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-st-border-soft px-4 py-2.5">
            <StudioChips
              value={addr}
              onChange={(value) => {
                setAddr(value);
                setSelected(new Set());
              }}
              options={[
                { value: "ready", label: "Listos para guía", count: addrCounts.ready },
                { value: "missing", label: "Por revisar o completar", count: addrCounts.missing },
                { value: "all", label: "Todos", count: addrCounts.all },
              ]}
            />
            <span className="min-w-0 flex-1 text-xs text-st-subtle">
              {addr === "missing" ? (
                <>
                  Puedes {stage === "todo" ? "prepararlos (armar la caja)" : "dejarlos aquí"} sin dirección, pero la guía de J&T no sale hasta
                  que esté completa.{" "}
                  <Link href="/studio/pedidos/envios" className="font-medium text-st-ink underline underline-offset-2">
                    Mandarles su link en Direcciones
                  </Link>
                </>
              ) : addr === "ready" ? (
                "Dirección completa: de aquí puede salir la guía."
              ) : (
                "Los que no tienen dirección completa se quedan fuera del Excel de J&T."
              )}
            </span>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 border-b border-st-border-soft px-4 py-2.5">
          {stage !== "created" && rows.length ? (
            <Checkbox
              label="Elegir todos"
              checked={allSelected}
              onChange={(on) => setSelected(on ? new Set(rows.map(idOf)) : new Set())}
            />
          ) : null}
          <span className="min-w-0 flex-1 text-xs text-st-subtle">
            {chosen.length ? <b className="text-st-ink">{chosen.length} elegidos · </b> : null}
            {HINT[stage]}
          </span>
          {stage === "todo" && chosen.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <StudioSelect controlSize="sm" value={bulkPreset} onChange={(e) => setBulkPreset(e.target.value)} className="w-44">
                {presets.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </StudioSelect>
              <StudioButton size="sm" variant="primary" disabled={busy === "prepare"} onClick={() => prepare(chosen, bulkPreset)}>
                {busy === "prepare" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Package className="h-3.5 w-3.5" />}
                Preparar {chosen.length}
              </StudioButton>
              <StudioButton
                size="sm"
                variant="ghost"
                disabled={busy === "without"}
                onClick={() =>
                  shipWithoutGuide((board?.todo ?? []).filter((b) => chosen.includes(b.customerId)).flatMap((b) => b.sales.map((s) => s.key)))
                }
              >
                Ya se enviaron
              </StudioButton>
            </div>
          ) : null}
          {stage === "prepared" && chosen.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <StudioSelect
                controlSize="sm"
                value=""
                onChange={(e) => e.target.value && assignPreset(chosen, e.target.value)}
                className="w-44"
                disabled={busy === "assign"}
              >
                <option value="">Asignar paquete…</option>
                {presets.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </StudioSelect>
              <StudioButton size="sm" variant="primary" disabled={busy === "batch"} onClick={() => batch(chosen)}>
                {busy === "batch" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                Mandar {chosen.length} a J&T
              </StudioButton>
            </div>
          ) : null}
        </div>

        {loading && !board ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-st-subtle">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        ) : !rows.length ? (
          <StudioEmpty
            icon={stage === "created" ? Truck : Package}
            title={
              q
                ? "Nada con esa búsqueda"
                : stageRows.length
                  ? addr === "ready"
                    ? "Nadie tiene la dirección completa todavía"
                    : "A todos les tienes la dirección completa"
                  : stage === "todo"
                    ? "Todo está preparado"
                    : "Nada aquí"
            }
            description={q ? undefined : stageRows.length ? "Cambia el filtro de arriba para ver a los demás." : HINT[stage]}
          />
        ) : (
          <ul className="divide-y divide-st-border-soft">
            {stage === "todo"
              ? (rows as BoardBuyer[]).map((buyer) => (
                  <BuyerRow
                    key={buyer.customerId}
                    buyer={buyer}
                    checked={selected.has(buyer.customerId)}
                    onCheck={(on) => toggle(buyer.customerId, on)}
                    onOpen={() => setPanel({ kind: "buyer", id: buyer.customerId })}
                    active={panel?.kind === "buyer" && panel.id === buyer.customerId}
                  />
                ))
              : (rows as BoardShipment[]).map((shipment) => (
                  <ShipmentRow
                    key={shipment.id}
                    shipment={shipment}
                    presets={presets}
                    selectable={stage !== "created"}
                    checked={selected.has(shipment.id)}
                    onCheck={(on) => toggle(shipment.id, on)}
                    onOpen={() => setPanel({ kind: "shipment", id: shipment.id })}
                    active={panel?.kind === "shipment" && panel.id === shipment.id}
                  />
                ))}
          </ul>
        )}
      </StudioCard>

      {panelBuyer ? (
        <Drawer onClose={() => setPanel(null)} title={panelBuyer.name} subtitle={panelBuyer.palmstreet ? `@${panelBuyer.palmstreet.username}` : undefined}>
          <BuyerPanel
            buyer={panelBuyer}
            presets={presets}
            defaultKey={defaultKey}
            busy={busy}
            onPrepare={(presetKey, keys) => prepare([panelBuyer.customerId], presetKey, keys)}
            onShipWithout={(keys) => shipWithoutGuide(keys)}
            onAddressChanged={() => load(true)}
          />
        </Drawer>
      ) : null}

      {panelShipment ? (
        <Drawer
          onClose={() => setPanel(null)}
          title={panelShipment.name}
          subtitle={`${panelShipment.jtOrderId}${panelShipment.palmstreet ? ` · @${panelShipment.palmstreet.username}` : ""}`}
        >
          <ShipmentPanel
            key={`${panelShipment.id}-${panelShipment.updatedAt}`}
            shipment={panelShipment}
            presets={presets}
            products={products}
            busy={busy}
            ext={ext}
            run={run}
            reload={() => load(true)}
            onFill={(seen) => fill(panelShipment, seen)}
            onFlash={setFlash}
            onClose={() => setPanel(null)}
          />
        </Drawer>
      ) : null}
    </StudioPage>
  );
}

// ─── Filas ─────────────────────────────────────────────────────────────────

function BuyerRow({
  buyer,
  checked,
  onCheck,
  onOpen,
  active,
}: {
  buyer: BoardBuyer;
  checked: boolean;
  onCheck: (on: boolean) => void;
  onOpen: () => void;
  active: boolean;
}) {
  const badge = destinationBadge(buyer.destination);
  return (
    <li
      onClick={onOpen}
      className={cn("flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-st-hover", active && "bg-st-hover")}
    >
      <Checkbox label={`Elegir a ${buyer.name}`} checked={checked} onChange={onCheck} />
      <Avatar name={buyer.name} url={buyer.avatarUrl} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-semibold text-st-ink">{buyer.name}</span>
          {buyer.palmstreet && buyer.palmstreet.username !== buyer.name ? (
            <span className="truncate text-xs text-st-subtle">@{buyer.palmstreet.username}</span>
          ) : null}
          <StudioBadge tone={badge.tone} dot title={badge.title}>
            {badge.text}
          </StudioBadge>
          <UnpackedBadge sales={buyer.sales} />
        </div>
        <span className="text-xs text-st-subtle tabular-nums">
          {buyer.sales.length} venta{buyer.sales.length === 1 ? "" : "s"} · {mxn(buyer.totalMxn)} ·{" "}
          {buyer.oldestAt === buyer.newestAt ? shortDate(buyer.newestAt) : `${shortDate(buyer.oldestAt)} – ${shortDate(buyer.newestAt)}`}
        </span>
      </div>
      <div className="hidden sm:block">
        <Thumbs sales={buyer.sales} />
      </div>
    </li>
  );
}

function ShipmentRow({
  shipment,
  presets,
  selectable,
  checked,
  onCheck,
  onOpen,
  active,
}: {
  shipment: BoardShipment;
  presets: ParcelPreset[];
  selectable: boolean;
  checked: boolean;
  onCheck: (on: boolean) => void;
  onOpen: () => void;
  active: boolean;
}) {
  const badge = destinationBadge(shipment.destination);
  const carrier = shipment.carrierStatus ? CARRIER[shipment.carrierStatus] : null;
  return (
    <li
      onClick={onOpen}
      className={cn("flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-st-hover", active && "bg-st-hover")}
    >
      {selectable ? <Checkbox label={`Elegir ${shipment.jtOrderId}`} checked={checked} onChange={onCheck} /> : null}
      <Avatar name={shipment.name} url={shipment.avatarUrl} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-semibold text-st-ink">{shipment.name}</span>
          <span className="font-mono text-[11px] text-st-subtle">{shipment.jtOrderId}</span>
          {shipment.status === "created" ? (
            <>
              {shipment.trackingNumber ? <span className="font-mono text-xs font-semibold text-st-text">{shipment.trackingNumber}</span> : null}
              {carrier ? <StudioBadge tone={carrier.tone}>{carrier.text}</StudioBadge> : null}
            </>
          ) : (
            <StudioBadge tone={badge.tone} dot title={badge.title}>
              {badge.text}
            </StudioBadge>
          )}
          {shipment.status === "opened" ? shipment.trackingNumber ? (
            <StudioBadge tone="warning" title="J&T ya le dio guía; pasa a Enviadas cuando la imprimas en J&T">
              Guía <span className="font-mono">{shipment.trackingNumber}</span> · falta imprimir
            </StudioBadge>
          ) : (
            <StudioBadge tone="info" title="Ya se mandó a J&T; falta «Realizar pedido» allá">
              Ya se mandó a J&T · sin guía
            </StudioBadge>
          ) : null}
          {shipment.status !== "created" ? <UnpackedBadge sales={shipment.sales} /> : null}
        </div>
        <span className="truncate text-xs text-st-subtle tabular-nums">
          {parcelText(shipment.parcel, presets)} ·{" "}
          {shipment.sales.length
            ? `${shipment.sales.length} venta${shipment.sales.length === 1 ? "" : "s"} · ${mxn(shipment.totalMxn)}`
            : "Guía suelta (Generar guía)"}
          {shipment.freightMxn ? ` · envío ${mxn(shipment.freightMxn)}` : ""}
        </span>
      </div>
      <div className="hidden sm:block">
        <Thumbs sales={shipment.sales} />
      </div>
    </li>
  );
}

// ─── Panel lateral ─────────────────────────────────────────────────────────

export function Drawer({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Cerrar" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <aside className="relative flex h-full w-full max-w-[480px] flex-col border-l border-st-border bg-st-surface shadow-xl">
        <header className="flex items-center gap-3 border-b border-st-border-soft px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-st-ink">{title}</span>
            {subtitle ? <span className="truncate text-xs text-st-subtle">{subtitle}</span> : null}
          </div>
          <StudioButton size="icon-sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioButton>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </aside>
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-b border-st-border-soft px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Aviso (no bloquea) si la caja lleva cartas de Mystery o Carpeta que todavía no se empacan (dueño 2026-12-17): J&T no
 * espera al empaque y así se iba un paquete incompleto. Lo del stream no cuenta (se prepara en el live).
 */
function UnpackedBadge({ sales }: { sales: BoardSale[] }) {
  const n = unpackedOf(sales);
  if (!n) return null;
  return (
    <StudioBadge tone="warning" title="Cartas de Mystery o Carpeta que todavía no marcas como empacadas en Empaque">
      ⚠ Faltan {n} por empacar
    </StudioBadge>
  );
}

function UnpackedBanner({ sales, name }: { sales: BoardSale[]; name: string }) {
  const n = unpackedOf(sales);
  if (!n) return null;
  return (
    <div className="px-4 pt-4">
      <StudioBanner tone="warning">
        Faltan <b>{n}</b> carta{n === 1 ? "" : "s"} por empacar (Mystery o Carpeta). Revisa que estén en la caja antes de mandarla.{" "}
        <Link href={`/studio/pedidos?q=${encodeURIComponent(name)}`} className="font-semibold underline">
          Ir a Empaque
        </Link>
      </StudioBanner>
    </div>
  );
}

function SaleList({
  sales,
  picked,
  onPick,
}: {
  sales: BoardSale[];
  picked?: Set<string>;
  onPick?: (key: string, on: boolean) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {sales.map((sale) => {
        const img = sale.items[0]?.imageUrl ?? sale.imageUrl;
        return (
          <li key={sale.key} className="flex items-start gap-2.5 rounded-lg border border-st-border-soft p-2">
            {picked && onPick ? <Checkbox label={sale.title} checked={picked.has(sale.key)} onChange={(on) => onPick(sale.key, on)} /> : null}
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="" className="h-12 w-9 shrink-0 rounded object-cover" />
            ) : (
              <span className="grid h-12 w-9 shrink-0 place-items-center rounded bg-st-muted text-st-subtle">
                <Package className="h-4 w-4" />
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-medium text-st-ink">
                {sale.quantity > 1 ? `${sale.quantity}× ` : ""}
                {sale.title}
              </span>
              <span className="truncate text-xs text-st-subtle">
                {sale.origin} · {shortDate(sale.at)}
                {sale.unpacked ? null : sale.packedAt ? " · empacada" : ""}
              </span>
              {sale.unpacked ? (
                <span className="truncate text-[11px] font-medium text-st-warn-ink">
                  ⚠ {sale.items.length > 1 && sale.unpacked < sale.items.length ? `faltan ${sale.unpacked} de ${sale.items.length}` : "falta"} por
                  empacar
                </span>
              ) : null}
              {sale.items.length > 1 ? (
                <span className="truncate text-[11px] text-st-subtle">{sale.items.map((i) => i.code ?? i.name).join(" · ")}</span>
              ) : null}
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-st-text">{mxn(sale.amountMxn)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function DestinationView({ destination }: { destination: BoardDestination }) {
  const badge = destinationBadge(destination);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <StudioBadge tone={badge.tone} dot>
          {badge.text}
        </StudioBadge>
        <StudioBadge>
          {destination.source === "saved"
            ? "Guardada"
            : destination.source === "palmstreet"
              ? "De su pedido en Palmstreet"
              : destination.source === "manual"
                ? "Escrita para este envío"
                : "Sin dirección"}
        </StudioBadge>
      </div>
      {destination.address ? <AddressSummary address={toDraft(destination.address)} /> : null}
    </div>
  );
}

function BuyerPanel({
  buyer,
  presets,
  defaultKey,
  busy,
  onPrepare,
  onShipWithout,
  onAddressChanged,
}: {
  buyer: BoardBuyer;
  presets: ParcelPreset[];
  defaultKey: string;
  busy: string | null;
  onPrepare: (presetKey: string, keys: string[]) => void;
  onShipWithout: (keys: string[]) => void;
  onAddressChanged: () => Promise<void>;
}) {
  const [presetKey, setPresetKey] = useState(defaultKey);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(buyer.sales.map((s) => s.key)));
  const keys = buyer.sales.map((s) => s.key).filter((k) => picked.has(k));
  return (
    <>
      <Section title="Destino">
        {buyer.palmstreet ? (
          <AddressDesk customerId={buyer.customerId} onChanged={() => void onAddressChanged()} />
        ) : (
          <>
            <DestinationView destination={buyer.destination} />
            <span className="text-[11px] text-st-subtle">Al prepararlo puedes corregirla o escribir el teléfono.</span>
          </>
        )}
      </Section>
      <Section title="Paquete">
        <StudioSelect value={presetKey} onChange={(e) => setPresetKey(e.target.value)}>
          {presets.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label} · {p.lengthCm}×{p.widthCm}×{p.heightCm} cm · {p.weightKg} kg
            </option>
          ))}
        </StudioSelect>
      </Section>
      <UnpackedBanner sales={buyer.sales.filter((s) => picked.has(s.key))} name={buyer.palmstreet?.username ?? buyer.name} />
      <Section title={`Contenido · ${keys.length} de ${buyer.sales.length}`}>
        <SaleList
          sales={buyer.sales}
          picked={picked}
          onPick={(key, on) =>
            setPicked((prev) => {
              const next = new Set(prev);
              if (on) next.add(key);
              else next.delete(key);
              return next;
            })
          }
        />
      </Section>
      <div className="sticky bottom-0 mt-auto flex flex-wrap items-center gap-2 border-t border-st-border-soft bg-st-hover px-4 py-3">
        <StudioButton variant="primary" disabled={!keys.length || busy === "prepare"} onClick={() => onPrepare(presetKey, keys)}>
          {busy === "prepare" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
          Preparar envío
        </StudioButton>
        <StudioButton variant="ghost" disabled={!keys.length || busy === "without"} onClick={() => onShipWithout(keys)}>
          Ya se enviaron
        </StudioButton>
      </div>
    </>
  );
}

/**
 * ¿La colonia es de las de su C.P.? J&T solo acepta las de su lista: si escribió su fraccionamiento o el
 * municipio, la guía sale mal. Se elige la correcta aquí (la anterior pasa a referencias).
 */
function ColoniaCheck({
  postalCode,
  colonia,
  busy,
  onPick,
}: {
  postalCode: string;
  colonia: string;
  busy: boolean;
  onPick: (colonia: string) => void;
}) {
  const [list, setList] = useState<string[] | null>(null);
  const [picked, setPicked] = useState("");
  useEffect(() => {
    if (!/^\d{5}$/.test(postalCode)) return;
    fetch(`/api/envio/cp/${postalCode}`)
      .then((res) => res.json())
      .then((info: { colonias?: string[] }) => setList(info.colonias ?? []))
      .catch(() => setList([]));
  }, [postalCode]);
  if (!list) return null;
  if (!list.length) {
    return <span className="text-[11px] text-st-subtle">No tengo la lista de colonias del C.P. {postalCode}: revísala en J&T.</span>;
  }
  const match = matchColonia(list, colonia);
  if (match) {
    return (
      <span className="flex items-center gap-1 text-[11px] text-st-ok-ink">
        <Check className="h-3 w-3" /> «{match}» es colonia del C.P. {postalCode}
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-st-warn-line bg-st-warn-soft p-3">
      <span className="text-xs text-st-warn-ink">
        <b>«{colonia || "sin colonia"}»</b> no es colonia del C.P. {postalCode}. J&T solo acepta una de su lista: elige la correcta (la
        que tenía pasa a referencias).
      </span>
      <div className="flex gap-2">
        <StudioSelect controlSize="sm" value={picked} onChange={(e) => setPicked(e.target.value)} className="min-w-0 flex-1">
          <option value="">Elegir colonia…</option>
          {list.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </StudioSelect>
        <StudioButton size="sm" variant="primary" disabled={!picked || busy} onClick={() => onPick(picked)}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Usar esta
        </StudioButton>
      </div>
    </div>
  );
}

const PARCEL_NUM = ["lengthCm", "widthCm", "heightCm", "weightKg", "pieces"] as const;
type LineDraft = { name: string; qty: string; unitMxn: string };
type ParcelDraft = Record<(typeof PARCEL_NUM)[number], string> & {
  presetKey: string;
  content: string;
  remarks: string;
  insured: "No" | "Sí";
  innerPackets: string;
  declared: LineDraft[];
};

const lineDraft = (l: DeclaredLine): LineDraft => ({ name: l.name, qty: String(l.qty), unitMxn: String(l.unitMxn) });
const linesOf = (lines: LineDraft[]): DeclaredLine[] =>
  lines
    .map((l) => ({ name: l.name.trim(), qty: Math.max(1, Math.round(Number(l.qty)) || 1), unitMxn: Math.max(0, Number(l.unitMxn) || 0) }))
    .filter((l) => l.name);

const parcelDraft = (p: Parcel): ParcelDraft => ({
  innerPackets: p.innerPackets ? String(p.innerPackets) : "",
  declared: (p.declared ?? []).map(lineDraft),
  presetKey: p.presetKey ?? "",
  lengthCm: p.lengthCm == null ? "" : String(p.lengthCm),
  widthCm: p.widthCm == null ? "" : String(p.widthCm),
  heightCm: p.heightCm == null ? "" : String(p.heightCm),
  weightKg: String(p.weightKg),
  pieces: String(p.pieces),
  content: p.content,
  remarks: p.remarks,
  insured: p.insured,
});

/** Lo que lleva una guía que todavía no existe (Generar guía): se crea con esto al dar «Llenar en J&T». */
export type UnsavedGuide = { parcel: Record<string, unknown>; keys: string[]; address?: AddressInput };

const num = (v: string) => (v.trim() === "" ? null : Number(v));
const parcelBody = (draft: ParcelDraft) => ({
  presetKey: draft.presetKey,
  lengthCm: num(draft.lengthCm),
  widthCm: num(draft.widthCm),
  heightCm: num(draft.heightCm),
  weightKg: num(draft.weightKg) ?? undefined,
  pieces: num(draft.pieces) ?? undefined,
  content: draft.content,
  remarks: "",
  insured: draft.insured,
  // Ya no se usan (dueño 2026-12-16): se limpian para que no salgan escondidos en la guía.
  innerPackets: 0,
  declared: linesOf(draft.declared),
});

/**
 * Panel de un envío (también lo usa Studio → Generar guía, components/shipping/guide). `id: 0` = todavía no existe: nada se
 * guarda hasta «Llenar en J&T», así que no hay nada que cancelar (dueño 2026-12-28).
 */
export function ShipmentPanel({
  shipment,
  presets,
  products,
  busy,
  ext,
  run,
  reload,
  onFill,
  onFlash,
  onClose,
}: {
  shipment: BoardShipment;
  presets: ParcelPreset[];
  products: ContentProduct[];
  busy: string | null;
  ext: string | null;
  run: (key: string, fn: () => Promise<void>) => Promise<void>;
  reload: () => Promise<void>;
  /** `seen` = la dirección que está en pantalla: si cambió mientras tanto, el servidor no la manda. */
  onFill: (seen: AddressInput | null, unsaved?: UnsavedGuide) => void;
  onFlash: (f: Flash) => void;
  onClose: () => void;
}) {
  const editable = shipment.status === "prepared" || shipment.status === "opened";
  const unsaved = shipment.id === 0;
  /** Sin cuenta de Palmstreet: la dirección que se escribe aquí va solo en esta guía. */
  const [typed, setTyped] = useState<AddressInput | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AddressDraft>(() => toDraft(shipment.destination.address));
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [parcel, setParcel] = useState<ParcelDraft>(() => parcelDraft(shipment.parcel));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(shipment.sales.map((s) => s.key)));
  const [tracking, setTracking] = useState("");
  const ps = shipment.palmstreet;
  // Con cuenta de Palmstreet: AddressDesk (qué falta, elegir y editar ahí mismo). Escrita a mano para ESTE envío
  // (`manual`) o sin cuenta: como antes («Corregir»).
  const chooser = editable && Boolean(ps) && Boolean(shipment.customerId) && shipment.destination.source !== "manual";
  // Lo que se acaba de leer o corregir en AddressDesk manda sobre la lista (que tarda en recargar).
  const [desk, setDesk] = useState<BoardDestination | null>(null);
  const destination: BoardDestination = typed ? { address: typed, source: "manual", missing: [], review: false, fixes: [] } : (chooser && desk) || shipment.destination;
  const [deskEditing, setDeskEditing] = useState(false);
  const block = deskEditing || editing ? "Guarda o cancela lo que estás editando." : guideBlock(destination);

  // «Qué lleva» y el paquete se guardan SOLOS (decisión del dueño 2026-12-15: nada de «Guardar paquete»):
  // 0.8 s después de dejar de escribir, al cerrar el panel y antes de «Llenar en J&T».
  const serverParcel = JSON.stringify(parcelDraft(shipment.parcel));
  const savedRef = useRef(serverParcel);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const parcelJson = JSON.stringify(parcel);
  const parcelDirty = parcelJson !== savedRef.current;
  // El servidor cambió el paquete (otra caja, recarga): se toma su versión.
  useEffect(() => {
    if (serverParcel === savedRef.current) return;
    savedRef.current = serverParcel;
    setParcel(JSON.parse(serverParcel) as ParcelDraft);
  }, [serverParcel]);
  const persistParcel = useCallback(
    async (draft: ParcelDraft) => {
      const json = JSON.stringify(draft);
      if (unsaved || json === savedRef.current) return true;
      setSaveState("saving");
      try {
        await call({
          op: "update",
          id: shipment.id,
          parcel: parcelBody(draft),
        });
        savedRef.current = json;
        setSaveState("saved");
        return true;
      } catch {
        setSaveState("error");
        return false;
      }
    },
    [shipment.id, unsaved]
  );
  useEffect(() => {
    if (!editable || unsaved || parcelJson === savedRef.current) return;
    const timer = setTimeout(() => void persistParcel(JSON.parse(parcelJson) as ParcelDraft), 800);
    return () => clearTimeout(timer);
  }, [editable, unsaved, parcelJson, persistParcel]);
  const latestParcel = useRef(parcel);
  latestParcel.current = parcel;
  useEffect(
    () => () => {
      if (editable) void persistParcel(latestParcel.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  // Elegir de «Mis productos»: entra con SU precio (el que puso el dueño), editable aquí.
  const addProduct = (key: string) => {
    if (key === "__other__") {
      setParcel({ ...parcel, declared: [...parcel.declared, { name: "", qty: "1", unitMxn: "" }] });
      return;
    }
    const product = products.find((p) => p.key === key);
    if (!product) return;
    const at = parcel.declared.findIndex((l) => l.name === product.name);
    if (at >= 0) {
      setParcel({ ...parcel, declared: parcel.declared.map((l, j) => (j === at ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l)) });
      return;
    }
    setParcel({ ...parcel, declared: [...parcel.declared, { name: product.name, qty: "1", unitMxn: product.unitMxn ? String(product.unitMxn) : "" }] });
  };
  const remarksPreview = guideRemarks({ declared: linesOf(parcel.declared) });
  const contentPreview = guideContent({ declared: linesOf(parcel.declared), content: parcel.content });
  const setLine = (i: number, patch: Partial<LineDraft>) =>
    setParcel({ ...parcel, declared: parcel.declared.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const keysDirty = picked.size !== shipment.sales.length;

  /** Escribir la dirección de una guía que aún no existe: se queda aquí hasta mandarla. */
  const typeAddress = (raw: AddressDraft) => {
    const valid = validateAddress(raw as unknown as Record<string, unknown>);
    if (!valid.ok) return setErrors(valid.errors);
    setErrors({});
    setTyped(valid.address);
    setEditing(false);
  };

  const saveAddress = () =>
    run("address", async () => {
      if (unsaved) return typeAddress(draft);
      const res = await call<{ ok: boolean; error?: string; errors?: AddressFieldErrors }>({ op: "update", id: shipment.id, address: draft });
      if (!res.ok) {
        setErrors(res.errors ?? {});
        onFlash({ tone: "warning", text: res.error ?? "Revisa los campos marcados." });
        return;
      }
      setErrors({});
      setEditing(false);
      await reload();
      onFlash({ tone: "success", text: ps ? "Dirección guardada (también para sus próximos envíos)." : "Dirección guardada para este envío." });
    });

  const changePreset = (presetKey: string) => {
    if (unsaved) {
      // Otra caja = sus medidas; lo que lleva adentro se queda.
      const p = presets.find((x) => x.key === presetKey);
      if (!p) return;
      const text = (n: number | null | undefined) => (n == null ? "" : String(n));
      return setParcel({ ...parcel, presetKey, lengthCm: text(p.lengthCm), widthCm: text(p.widthCm), heightCm: text(p.heightCm), weightKg: text(p.weightKg), content: p.content || parcel.content });
    }
    return run("parcel", async () => {
      await call({ op: "update", id: shipment.id, presetKey });
      await reload();
    });
  };

  const saveKeys = () =>
    run("keys", async () => {
      const keys = shipment.sales.map((s) => s.key).filter((k) => picked.has(k));
      await call({ op: "update", id: shipment.id, keys });
      await reload();
      onFlash({ tone: "success", text: "Las ventas que quitaste regresan a «Por preparar»." });
    });

  const acceptReview = () =>
    run("review", async () => {
      if (!ps) return;
      const res = await fetch("/api/admin/shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "review_ok", buyerKey: ps.buyerKey }),
      });
      if (!res.ok) throw new Error("No se pudo aceptar");
      await reload();
    });

  const sendLink = () =>
    run("link", async () => {
      if (!ps) return;
      const res = await fetch("/api/admin/shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "link", username: ps.username, userId: ps.userId }),
      });
      const { message } = (await res.json()) as { message?: string };
      if (!message) throw new Error("No se pudo crear el link");
      const sent = ps.userId && extensionCanMessage(ext) ? await sendPalmstreetMessage({ userId: ps.userId, username: ps.username, text: message }) : false;
      if (sent) onFlash({ tone: "success", text: "Se abrió su chat de Palmstreet con el mensaje escrito: revísalo y presiona Enter." });
      else {
        await navigator.clipboard.writeText(message).catch(() => null);
        onFlash({ tone: "success", text: "Mensaje con su link copiado: pégalo en su chat de Palmstreet." });
      }
    });

  const op = (name: "remove" | "reopen", confirmText: string, done: string) =>
    run(name, async () => {
      if (!window.confirm(confirmText)) return;
      await call({ op: name, id: shipment.id });
      await reload();
      onFlash({ tone: "success", text: done });
      if (name === "remove") onClose();
    });

  const saveTracking = () =>
    run("tracking", async () => {
      await call({ op: "tracking", id: shipment.id, tracking });
      await reload();
      onFlash({ tone: "success", text: "Guía guardada: esas ventas quedan enviadas." });
    });

  return (
    <>
      {shipment.status === "created" ? (
        <Section title="Guía de J&T">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-lg font-semibold tracking-tight text-st-ink">{shipment.trackingNumber ?? "—"}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {shipment.carrierStatus ? <StudioBadge tone={CARRIER[shipment.carrierStatus].tone}>{CARRIER[shipment.carrierStatus].text}</StudioBadge> : null}
              {shipment.freightMxn ? <StudioBadge>Envío {mxn(shipment.freightMxn)}</StudioBadge> : null}
              {shipment.printedAt ? <StudioBadge>Impresa {shortDate(shipment.printedAt)}</StudioBadge> : null}
              {shipment.pickedAt ? <StudioBadge tone="success">Recolectada {shortDate(shipment.pickedAt)}</StudioBadge> : null}
            </div>
            <span className="text-[11px] text-st-subtle">La etiqueta se imprime en J&T → Pedidos en línea.</span>
          </div>
        </Section>
      ) : null}

      {shipment.status === "opened" ? (
        <div className="px-4 pt-4">
          <StudioBanner tone="info">
            {shipment.trackingNumber ? (
              <>
                J&T ya le dio la guía <b className="font-mono">{shipment.trackingNumber}</b> (pedido{" "}
                <b className="font-mono">{shipment.jtOrderId}</b>). Cuando la imprimas en J&T → Pedidos en línea, pasa sola a Enviadas.
              </>
            ) : (
              <>
                Ya se mandó a J&T con el número de pedido <b className="font-mono">{shipment.jtOrderId}</b>, pero todavía no tiene guía. Si
                diste «Realizar pedido», la guía llega sola; si no, se queda aquí (puedes volver a llenarla).
              </>
            )}
          </StudioBanner>
        </div>
      ) : null}

      {shipment.status !== "created" ? (
        <UnpackedBanner sales={shipment.sales} name={shipment.palmstreet?.username ?? shipment.name} />
      ) : null}

      <Section
        title="Destino"
        action={
          <div className="flex items-center gap-2">
            {editable && !editing && !chooser ? (
              <StudioButton size="xs" variant="ghost" onClick={() => setEditing(true)}>
                <MapPin className="h-3.5 w-3.5" />
                {destination.address ? "Corregir" : "Escribir"}
              </StudioButton>
            ) : null}
          </div>
        }
      >
        {editing ? (
          <div className="flex flex-col gap-3">
            <AddressFields value={draft} onChange={setDraft} errors={errors} compact />
            <div className="flex gap-2">
              <StudioButton size="sm" variant="primary" disabled={busy === "address"} onClick={saveAddress}>
                {busy === "address" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Guardar dirección
              </StudioButton>
              <StudioButton size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </StudioButton>
            </div>
          </div>
        ) : (
          <>
            {chooser && shipment.customerId ? (
              <AddressDesk
                customerId={shipment.customerId}
                onChanged={() => void reload()}
                onLoaded={(doctor) => setDesk(doctor.destination)}
                onAsk={sendLink}
                asking={busy === "link"}
                onEditing={setDeskEditing}
              />
            ) : (
              <DestinationView destination={destination} />
            )}
            {editable && destination.address && !chooser ? (
              <ColoniaCheck
                key={`${destination.address.postalCode}-${destination.address.colonia}`}
                postalCode={destination.address.postalCode}
                colonia={destination.address.colonia}
                busy={busy === "colonia"}
                onPick={(colonia) =>
                  run("colonia", async () => {
                    const a = destination.address!;
                    // La que tenía (su fraccionamiento, el municipio…) no se pierde: pasa a referencias.
                    const references = [a.colonia, a.references].filter((x) => x && x.trim()).join(" · ").slice(0, 200);
                    if (unsaved) return setTyped({ ...a, colonia, references });
                    const res = await call<{ ok: boolean; error?: string }>({ op: "update", id: shipment.id, address: { ...a, colonia, references } });
                    if (!res.ok) return onFlash({ tone: "warning", text: res.error ?? "No se pudo guardar la colonia." });
                    await reload();
                    onFlash({ tone: "success", text: `Colonia: ${colonia}. La anterior quedó en referencias.` });
                  })
                }
              />
            ) : null}
            {!chooser && destination.review && ps ? (
              <StudioBanner
                tone="warning"
                action={
                  <StudioButton size="xs" onClick={acceptReview} disabled={busy === "review"}>
                    Está bien, usarla
                  </StudioButton>
                }
              >
                La cambió por su link. Revísala antes de la guía.
              </StudioBanner>
            ) : null}
            {editable && !chooser && destination.missing.length && ps ? (
              <div className="flex flex-wrap items-center gap-2">
                <StudioButton size="xs" onClick={sendLink} disabled={busy === "link"}>
                  <Send className="h-3.5 w-3.5" />
                  Mandarle su link
                </StudioButton>
                <span className="text-[11px] text-st-subtle">
                  {destination.missing.length === 1 && destination.missing[0] === "phone"
                    ? "o deja el teléfono vacío y escríbelo en J&T"
                    : "o escríbela tú con «Corregir»"}
                </span>
              </div>
            ) : null}
          </>
        )}
      </Section>

      <Section title="Paquete">
        {editable ? (
          <div className="flex flex-col gap-3">
            <StudioSelect value={parcel.presetKey} onChange={(e) => changePreset(e.target.value)} disabled={busy === "parcel"}>
              {presets.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} · {p.lengthCm}×{p.widthCm}×{p.heightCm} cm · {p.weightKg} kg
                </option>
              ))}
            </StudioSelect>
            <div className="grid grid-cols-5 gap-2">
              {(
                [
                  ["lengthCm", "Largo"],
                  ["widthCm", "Ancho"],
                  ["heightCm", "Alto"],
                  ["weightKg", "Kg"],
                  ["pieces", "Cajas"],
                ] as const
              ).map(([key, label]) => (
                <StudioField key={key} label={label}>
                  <StudioInput
                    controlSize="sm"
                    inputMode="decimal"
                    value={parcel[key]}
                    onChange={(e) => setParcel({ ...parcel, [key]: e.target.value.replace(/[^\d.]/g, "") })}
                  />
                </StudioField>
              ))}
            </div>
            <span className="-mt-1 text-[11px] text-st-subtle">
              Cajas = «Piezas» en J&T: cuántos bultos le entregas a J&T con esta guía (cada uno lleva etiqueta). Los paquetitos o
              cartas DENTRO de la caja no cuentan: una caja = 1, aunque lleve varios adentro.
            </span>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <StudioField label="Contenido general">
                <StudioInput controlSize="sm" maxLength={CONTENT_MAX} value={parcel.content} onChange={(e) => setParcel({ ...parcel, content: e.target.value })} />
              </StudioField>
              <StudioField label="Seguro">
                <StudioSelect controlSize="sm" value={parcel.insured} onChange={(e) => setParcel({ ...parcel, insured: e.target.value as "No" | "Sí" })}>
                  <option>No</option>
                  <option>Sí</option>
                </StudioSelect>
              </StudioField>
            </div>
            <div className="flex flex-col gap-2 rounded-lg border border-st-border bg-st-surface p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-st-ink">Qué lleva (aduana)</span>
                <Link href="/studio/pedidos/paquetes#productos" className="text-[11px] text-st-subtle hover:text-st-ink">
                  Mis productos
                </Link>
              </div>
              {parcel.declared.length ? (
                <div className="grid grid-cols-[1fr_56px_84px_28px] gap-1.5 text-[11px] font-medium text-st-subtle">
                  <span>Producto</span>
                  <span>Cant.</span>
                  <span>Valor c/u</span>
                  <span />
                </div>
              ) : (
                <span className="text-xs text-st-subtle">Elige qué va en la caja: entra con el valor que le pusiste y aquí lo cambias si quieres.</span>
              )}
              {parcel.declared.map((line, i) => (
                <div key={i} className="grid grid-cols-[1fr_56px_84px_28px] items-center gap-1.5">
                  <StudioInput controlSize="sm" maxLength={40} placeholder="Cartas TCG, revista…" value={line.name} onChange={(e) => setLine(i, { name: e.target.value })} />
                  <StudioInput controlSize="sm" inputMode="numeric" value={line.qty} onChange={(e) => setLine(i, { qty: e.target.value.replace(/\D/g, "") })} />
                  <StudioInput
                    controlSize="sm"
                    inputMode="decimal"
                    placeholder="$"
                    value={line.unitMxn}
                    onChange={(e) => setLine(i, { unitMxn: e.target.value.replace(/[^\d.]/g, "") })}
                  />
                  <button
                    type="button"
                    aria-label="Quitar producto"
                    onClick={() => setParcel({ ...parcel, declared: parcel.declared.filter((_, j) => j !== i) })}
                    className="grid h-7 w-7 place-items-center rounded-md text-st-subtle hover:bg-st-muted hover:text-st-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2">
                <StudioSelect
                  controlSize="sm"
                  className="w-48"
                  value=""
                  disabled={parcel.declared.length >= 12}
                  onChange={(e) => e.target.value && addProduct(e.target.value)}
                >
                  <option value="">+ Agregar producto…</option>
                  {products.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name}
                      {p.unitMxn ? ` · ${mxn(p.unitMxn)}` : ""}
                    </option>
                  ))}
                  <option value="__other__">Otro (escribirlo)</option>
                </StudioSelect>
                <span className="text-xs tabular-nums text-st-subtle">
                  Total declarado <b className="text-st-ink">{mxn(remarksPreview.total)}</b>
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-1 rounded-lg bg-st-muted/70 px-3 py-2">
              <span className="flex justify-between text-[11px] font-medium text-st-subtle">
                En «Contenido» de J&T
                <span className="tabular-nums">
                  {contentPreview.text.length}/{CONTENT_MAX}
                </span>
              </span>
              <span className="break-words text-xs text-st-text">{contentPreview.text}</span>
              {contentPreview.general && remarksPreview.text ? (
                <span className="text-[11px] text-st-subtle">Lo que lleva no cabe en {CONTENT_MAX} letras: ahí va el contenido general. Completo sale en Observaciones.</span>
              ) : null}
            </div>
            <div className="flex flex-col gap-1 rounded-lg bg-st-muted/70 px-3 py-2">
              <span className="flex justify-between text-[11px] font-medium text-st-subtle">
                En «Observaciones» (sale impreso en la etiqueta)
                <span className={cn("tabular-nums", remarksPreview.truncated && "text-st-live-ink")}>
                  {remarksPreview.text.length}/{LABEL_REMARKS_MAX}
                </span>
              </span>
              <span className="break-words text-xs text-st-text">{remarksPreview.text}</span>
              {remarksPreview.truncated ? <span className="text-[11px] text-st-live-ink">No cabe en la etiqueta: lo que pase de {LABEL_REMARKS_MAX} letras no se imprime. Junta productos o acorta nombres.</span> : null}
            </div>
            {unsaved ? null : (
            <span className={cn("text-[11px]", saveState === "error" ? "text-st-live-ink" : "text-st-subtle")}>
              {saveState === "error"
                ? "No se pudo guardar: revisa tu conexión (se vuelve a intentar al escribir)."
                : parcelDirty || saveState === "saving"
                  ? "Guardando…"
                  : saveState === "saved"
                    ? "Guardado ✓"
                    : "Se guarda solo."}
            </span>
            )}
          </div>
        ) : (
          <span className="text-sm text-st-text">{parcelText(shipment.parcel, presets)}</span>
        )}
      </Section>

      {/* Guía suelta (Generar guía) sin ventas: no hay lista que mostrar. */}
      {shipment.sales.length ? (
      <Section
        title={`Contenido · ${shipment.sales.length} venta${shipment.sales.length === 1 ? "" : "s"} · ${mxn(shipment.totalMxn)}`}
        action={
          editable && !unsaved && keysDirty && picked.size ? (
            <StudioButton size="xs" variant="secondary" disabled={busy === "keys"} onClick={saveKeys}>
              Quitar {shipment.sales.length - picked.size}
            </StudioButton>
          ) : null
        }
      >
        <SaleList
          sales={shipment.sales}
          picked={editable ? picked : undefined}
          onPick={
            editable
              ? (key, on) =>
                  setPicked((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(key);
                    else next.delete(key);
                    return next;
                  })
              : undefined
          }
        />
      </Section>
      ) : null}

      {editable && !unsaved ? (
        <Section title="Ya tiene guía">
          <div className="flex gap-2">
            <StudioInput controlSize="sm" placeholder="Número de guía de J&T" value={tracking} onChange={(e) => setTracking(e.target.value)} />
            <StudioButton size="sm" disabled={!tracking.trim() || busy === "tracking"} onClick={saveTracking}>
              Guardar
            </StudioButton>
          </div>
          <span className="text-[11px] text-st-subtle">Solo si no llegó sola (la extensión la lee de J&T).</span>
        </Section>
      ) : null}

      <div className="sticky bottom-0 mt-auto flex flex-wrap items-center gap-2 border-t border-st-border-soft bg-st-hover px-4 py-3">
        {editable ? (
          <>
            {/* Último vistazo antes de J&T: a dónde va, o por qué todavía no (dueño 2026-12-28). */}
            <p className={cn("w-full text-[13px] leading-snug", block ? "font-semibold text-st-live-ink" : "text-st-text")}>
              {block ? (
                `Todavía no se puede mandar. ${block}`
              ) : (
                <>
                  <b className="font-semibold text-st-ink">Se manda a:</b> {[destination.address!.recipientName, `${destination.address!.street}${destination.address!.interior ? ` int. ${destination.address!.interior}` : ""}`, `Col. ${destination.address!.colonia}`, `C.P. ${destination.address!.postalCode}`, destination.address!.city].filter(Boolean).join(", ")}
                  {destination.missing.includes("phone") ? <b className="font-semibold text-st-live-ink"> · Sin teléfono: escríbelo en J&T</b> : null}
                </>
              )}
            </p>
            <StudioButton
              variant="primary"
              disabled={busy === `fill-${shipment.id}` || saveState === "saving" || Boolean(block)}
              onClick={async () => {
                // Lo que acaba de escribir va en la guía: se guarda antes de llenar.
                if (unsaved) onFill(destination.address, { parcel: parcelBody(parcel), keys: Array.from(picked), ...(typed ? { address: typed } : {}) });
                else if (await persistParcel(parcel)) onFill(destination.address);
                else onFlash({ tone: "warning", text: "No se pudo guardar el paquete: inténtalo otra vez." });
              }}
            >
              {busy === `fill-${shipment.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
              {shipment.status === "opened" ? "Volver a llenar en J&T" : "Llenar en J&T"}
            </StudioButton>
            {/* Dos maneras de regresar, con el nombre de a dónde va (antes «Regresar» y «Quitar envío» confundían). */}
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {unsaved ? (
                // Todavía no existe: solo se cierra.
                <StudioButton variant="ghost" onClick={onClose}>
                  Cerrar
                </StudioButton>
              ) : shipment.sales.length ? (
              <StudioButton
                variant="danger-ghost"
                title="Deshace el envío: sus ventas regresan sueltas a «Por preparar»"
                onClick={() =>
                  op(
                    "remove",
                    shipment.status === "opened"
                      ? "¿Deshacer el envío? Sus ventas regresan sueltas a «Por preparar». Si ya hiciste el pedido en J&T, cancélalo allá."
                      : "¿Deshacer el envío? Sus ventas regresan sueltas a «Por preparar».",
                    "Envío deshecho: sus ventas regresaron a «Por preparar»."
                  )
                }
              >
                <Undo2 className="h-3.5 w-3.5" /> A Por preparar
              </StudioButton>
              ) : (
              <StudioButton
                variant="danger-ghost"
                title="Borra esta guía suelta de Ohara"
                onClick={() =>
                  op(
                    "remove",
                    shipment.status === "opened"
                      ? "¿Cancelar esta guía? Si ya hiciste el pedido en J&T, cancélalo allá."
                      : "¿Cancelar esta guía?",
                    "Guía cancelada."
                  )
                }
              >
                <X className="h-3.5 w-3.5" /> Cancelar guía
              </StudioButton>
              )}
            </div>
          </>
        ) : (
          <StudioButton
            variant="danger-ghost"
            onClick={() =>
              op(
                "reopen",
                "¿Deshacer la guía en Ohara? Las ventas vuelven a «sin enviar». En J&T cancélala allá.",
                "Guía deshecha: el envío regresó a Preparadas."
              )
            }
          >
            Deshacer guía
          </StudioButton>
        )}
      </div>
    </>
  );
}
