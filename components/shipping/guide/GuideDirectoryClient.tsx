"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, MapPin, RefreshCw, Send, Truck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioToolbar,
} from "@/components/studio/ui";
import {
  Avatar,
  Drawer,
  ShipmentPanel,
  Section,
  destinationBadge,
  shortDate,
  type Flash,
} from "@/components/shipping/board/ShippingBoardClient";
import {
  JT_ORDER_URL,
  extensionCanMessage,
  extensionReady,
  sendGuideToExtension,
  sendPalmstreetMessage,
  syncJtNow,
  useExtensionVersion,
} from "@/components/shipping/extensionBridge";
import type { JtGuidePayload } from "@/lib/shipping/address";
import type { BoardDestination, GuideDirectory, GuideDirectoryRow } from "@/lib/shipping/board";
import { missingSummary } from "@/lib/shipping/addressDoctor";
import { AddressDoctorDrawer } from "@/components/shipping/guide/AddressDoctorDrawer";

/**
 * Studio → Generar guía: el directorio de TODOS los clientes con la dirección con la que saldría su guía.
 * «Generar guía» la genera directo con lo de Mystery y Carpeta sin enviar (dueño 2026-12-20: sin preguntar qué va
 * y sin guías en curso a la vista) y «Llenar en J&T» la escribe en J&T con la extensión. Es el mismo envío del
 * tablero (lib/shipping/board.ts, `origin: "direct"`): el número de guía regresa solo. «Realizar pedido» en J&T
 * siempre lo aprieta el dueño. «Por enviar» = cartas de Mystery y Carpeta que siguen por empacar (empacadas o del stream no cuentan).
 */

const API = "/api/admin/shipping/board";
type Filter = "all" | "ready" | "missing" | "none" | "pending";
type Panel = { kind: "shipment"; id: number } | { kind: "address"; customerId: number } | null;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || "No se pudo completar");
  return json as T;
}

const missingText = (d: BoardDestination) => (d.address ? missingSummary(d.missing, d.address) : "toda la dirección");

const ready = (d: BoardDestination) => Boolean(d.address) && !d.missing.length && !d.review;
const filterOf = (row: GuideDirectoryRow): Exclude<Filter, "all" | "pending"> =>
  ready(row.destination) ? "ready" : row.destination.address ? "missing" : "none";

/** La dirección COMPLETA con la que sale la guía (la misma del panel), en dos líneas. */
const addressLines = (row: GuideDirectoryRow) => {
  const a = row.destination.address;
  if (!a) return null;
  const street = [a.street, a.interior ? `int. ${a.interior}` : null].filter(Boolean).join(" ");
  const place = [street, a.colonia ? `Col. ${a.colonia}` : null, a.city, a.state, a.postalCode ? `C.P. ${a.postalCode}` : null]
    .filter(Boolean)
    .join(", ");
  const who = [a.recipientName ? `Recibe: ${a.recipientName}` : null, a.phone ? `Tel. ${a.phone}` : null, a.references ? `Ref.: ${a.references}` : null]
    .filter(Boolean)
    .join(" · ");
  return { place, who };
};

export default function GuideDirectoryClient() {
  const [data, setData] = useState<GuideDirectory | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const ext = useExtensionVersion();

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch(`${API}?view=directory`, { cache: "no-store" });
      if (res.ok) setData((await res.json()) as GuideDirectory);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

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

  const presets = data?.presets ?? [];
  const defaultKey = presets.find((p) => p.isDefault)?.key ?? presets[0]?.key ?? "";
  const rows = data?.rows ?? [];

  const q = query.trim().toLowerCase();
  const searched = useMemo(
    () =>
      rows.filter((row) => {
        if (!q) return true;
        const a = row.destination.address;
        return [row.name, row.palmstreet?.username ?? "", a?.street ?? "", a?.colonia ?? "", a?.city ?? "", a?.state ?? "", a?.postalCode ?? "", a?.recipientName ?? "", a?.phone ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(q);
      }),
    [rows, q]
  );
  const counts = {
    all: searched.length,
    ready: searched.filter((r) => filterOf(r) === "ready").length,
    missing: searched.filter((r) => filterOf(r) === "missing").length,
    none: searched.filter((r) => filterOf(r) === "none").length,
    pending: searched.filter((r) => r.pending.count > 0).length,
  };
  const shown = searched.filter((row) => (filter === "all" ? true : filter === "pending" ? row.pending.count > 0 : filterOf(row) === filter));

  // ─── Acciones ────────────────────────────────────────────────────────────

  /** Genera su guía con lo de Mystery y Carpeta sin enviar y la abre para llenarla en J&T. */
  const start = (row: GuideDirectoryRow) =>
    run(`create-${row.customerId}`, async () => {
      const { id } = await call<{ id: number }>({ op: "direct", customerId: row.customerId, presetKey: defaultKey });
      await load(true);
      setPanel({ kind: "shipment", id });
    });

  const fill = (shipmentId: number, name: string) =>
    run(`fill-${shipmentId}`, async () => {
      const { payload } = await call<{ payload: JtGuidePayload }>({ op: "fill", id: shipmentId });
      await load(true);
      const sent = extensionReady(ext) ? await sendGuideToExtension(payload) : false;
      if (sent) setFlash({ tone: "success", text: `Se abrió J&T con la guía de ${name}. Revisa y da «Realizar pedido»: el número de guía llega solo.` });
      else {
        window.open(JT_ORDER_URL, "_blank", "noopener");
        setFlash({ tone: "warning", text: "Sin la extensión no se llena sola: instálala para que J&T se llene y la guía regrese sola." });
      }
    });

  // Pedir lo que falta: su link personal de /envio (el mismo de Direcciones). Con la extensión se
  // abre su chat de Palmstreet con el mensaje YA escrito (tú presionas Enter); sin ella se copia.
  const askData = (row: GuideDirectoryRow) =>
    run(`ask-${row.customerId}`, async () => {
      const ps = row.palmstreet;
      if (!ps) throw new Error("No tiene cuenta de Palmstreet: escribe su dirección tú con «Generar guía» → Corregir.");
      const res = await fetch("/api/admin/shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "link", username: ps.username, userId: ps.userId }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok || !json.message) throw new Error(json.error || "No se pudo crear su link");
      const sent = ps.userId && extensionCanMessage(ext) ? await sendPalmstreetMessage({ userId: ps.userId, username: ps.username, text: json.message }) : false;
      if (sent) setFlash({ tone: "success", text: `Se abrió el chat de @${ps.username} con el mensaje escrito: revísalo y presiona Enter.` });
      else {
        const copied = await navigator.clipboard.writeText(json.message).then(() => true, () => false);
        setFlash({
          tone: copied ? "success" : "warning",
          text: copied ? `Mensaje con el link de @${ps.username} copiado: pégalo en su chat de Palmstreet.` : "No pude copiar el mensaje; inténtalo otra vez.",
        });
      }
    });

  const syncNow = () =>
    run("sync", async () => {
      const res = await syncJtNow();
      await load(true);
      if (!res.ok) setFlash({ tone: "warning", text: res.error ?? "No pude leer J&T." });
      else setFlash({ tone: "success", text: res.shipped ? `J&T: ${res.shipped} guía${res.shipped === 1 ? "" : "s"} nueva${res.shipped === 1 ? "" : "s"}.` : "J&T leído: nada nuevo." });
    });

  const panelShipment = panel?.kind === "shipment" ? data?.shipments.find((s) => s.id === panel.id) ?? null : null;
  const panelAddress = panel?.kind === "address" ? rows.find((r) => r.customerId === panel.customerId) ?? null : null;

  // ─── Vista ───────────────────────────────────────────────────────────────

  return (
    <StudioPage size="default">
      <StudioToolbar
        left={
          <StudioSearchInput
            controlSize="sm"
            value={query}
            onChange={setQuery}
            placeholder="Nombre, @usuario, calle, ciudad, C.P.…"
            containerClassName="w-full sm:w-72"
          />
        }
        right={
          <>
            <StudioButton size="sm" onClick={syncNow} disabled={busy === "sync"} title="Lee «Pedidos en línea» de J&T y trae las guías">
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-st-border-soft px-4 py-2.5">
          <StudioChips
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Todos", count: counts.all },
              { value: "ready", label: "Listos para guía", count: counts.ready },
              { value: "missing", label: "Les falta algo", count: counts.missing },
              { value: "none", label: "Sin dirección", count: counts.none },
              { value: "pending", label: "Por enviar", count: counts.pending },
            ]}
          />
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-st-subtle">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando clientes…
          </div>
        ) : shown.length === 0 ? (
          <StudioEmpty icon={Users} title="Nadie por aquí" description={q ? "Prueba con otro nombre, @usuario o C.P." : "No hay clientes en este filtro."} />
        ) : (
          <ul className="divide-y divide-st-border-soft">
            {shown.map((row) => (
              <DirectoryRow
                key={row.customerId}
                row={row}
                busy={busy === `create-${row.customerId}`}
                asking={busy === `ask-${row.customerId}`}
                onStart={() => start(row)}
                onAsk={() => askData(row)}
                onFix={() => setPanel({ kind: "address", customerId: row.customerId })}
              />
            ))}
          </ul>
        )}
      </StudioCard>

      {panelAddress ? (
        <AddressDoctorDrawer
          key={panelAddress.customerId}
          customerId={panelAddress.customerId}
          title={panelAddress.palmstreet ? `${panelAddress.name} · @${panelAddress.palmstreet.username}` : panelAddress.name}
          canAsk={Boolean(panelAddress.palmstreet) && !panelAddress.destination.review}
          asking={busy === `ask-${panelAddress.customerId}`}
          onAsk={() => askData(panelAddress)}
          onSaved={() => void load(true)}
          onClose={() => setPanel(null)}
        />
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
            products={data?.products ?? []}
            busy={busy}
            ext={ext}
            run={run}
            reload={() => load(true)}
            onFill={() => fill(panelShipment.id, panelShipment.name)}
            onFlash={setFlash}
            onClose={() => setPanel(null)}
          />
        </Drawer>
      ) : null}
    </StudioPage>
  );
}

function DirectoryRow({
  row,
  busy,
  asking,
  onStart,
  onAsk,
  onFix,
}: {
  row: GuideDirectoryRow;
  busy: boolean;
  asking: boolean;
  onStart: () => void;
  onAsk: () => void;
  /** Abre «Corregir dirección»: qué falta, por qué y de dónde sale cada dato. */
  onFix: () => void;
}) {
  // Le falta algo y tiene Palmstreet: se le puede pedir por su link (si ya cambió su dirección, se revisa en el panel).
  const canAsk = Boolean(row.palmstreet) && !row.destination.review && !ready(row.destination);
  const badge = destinationBadge(row.destination);
  const address = addressLines(row);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
      <Avatar name={row.name} url={row.avatarUrl} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-semibold text-st-ink">{row.name}</span>
          {row.palmstreet && row.palmstreet.username !== row.name ? <span className="truncate text-xs text-st-subtle">@{row.palmstreet.username}</span> : null}
          {/* La etiqueta abre «Corregir dirección»: ahí se ve por qué y de dónde sale cada dato. */}
          <button type="button" onClick={onFix} className="rounded-md transition hover:opacity-80" title={badge.title ?? "Ver de dónde sale su dirección y corregirla"}>
            <StudioBadge tone={badge.tone} dot className="cursor-pointer underline-offset-2 hover:underline">
              {badge.text}
            </StudioBadge>
          </button>
          {row.pending.count ? (
            <StudioBadge tone="warning" title="Cartas de Mystery y Carpeta que siguen por empacar (las ya empacadas y lo del stream no cuentan)">
              {row.pending.count} por enviar
            </StudioBadge>
          ) : null}
        </div>
        {address ? (
          <>
            <span className="text-xs leading-snug text-st-text">{address.place}</span>
            {address.who ? <span className="text-xs leading-snug text-st-subtle tabular-nums">{address.who}</span> : null}
          </>
        ) : (
          <span className="text-xs text-st-subtle">Sin dirección</span>
        )}
        <span className="truncate text-[11px] text-st-subtle tabular-nums">
          {[
            row.orders ? `${row.orders} compra${row.orders === 1 ? "" : "s"}` : null,
            row.lastOrderAt ? `última ${shortDate(row.lastOrderAt)}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {/* Tres botones de verdad (dueño 2026-12-20): Corregir y Pedir datos con borde; Generar guía, el principal, en tinta. */}
      <div className="flex w-full shrink-0 flex-wrap items-center gap-2 pl-12 sm:w-auto sm:pl-0">
        {!ready(row.destination) ? (
          <StudioButton size="sm" variant="secondary" onClick={onFix} title={`Ver por qué y completar: ${missingText(row.destination)}`}>
            <MapPin className="h-3.5 w-3.5" />
            Corregir
          </StudioButton>
        ) : row.palmstreet ? (
          // Completa: igual se puede elegir otra de sus direcciones o editarla (dueño 2026-12-20).
          <StudioButton size="sm" variant="secondary" onClick={onFix} title="Sus direcciones: elegir cuál usa la guía o editarla">
            <MapPin className="h-3.5 w-3.5" />
            Direcciones
          </StudioButton>
        ) : null}
        {canAsk ? (
          <StudioButton size="sm" variant="secondary" disabled={asking} onClick={onAsk} title={`Le manda su link para que llene: ${missingText(row.destination)}`}>
            {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Pedir datos
          </StudioButton>
        ) : null}
        <StudioButton size="sm" variant="primary" disabled={busy} onClick={onStart} title="Genera su guía con lo de Mystery y Carpeta por enviar y la abre para llenarla en J&T">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
          Generar guía
        </StudioButton>
      </div>
    </li>
  );
}
