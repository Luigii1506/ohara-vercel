"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, MapPin, RefreshCw, Send, Sparkles, Truck, Users } from "lucide-react";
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
  type UnsavedGuide,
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
import type { AddressInput, JtGuidePayload } from "@/lib/shipping/address";
import type { BoardDestination, BoardShipment, GuideDirectory, GuideDirectoryRow } from "@/lib/shipping/board";
import { missingSummary, streetProblem } from "@/lib/shipping/addressDoctor";
import { guideStateOf, type GuideState } from "@/lib/shipping/guideStatus";
import { AddressDoctorDrawer } from "@/components/shipping/guide/AddressDoctorDrawer";

/**
 * Studio → Generar guía: el directorio de TODOS los clientes con la dirección con la que saldría su guía.
 * «Generar guía» la genera directo con lo de Mystery y Carpeta sin enviar (dueño 2026-12-20: sin preguntar qué va
 * y sin guías en curso a la vista) y «Llenar en J&T» la escribe en J&T con la extensión. Es el mismo envío del
 * tablero (lib/shipping/board.ts, `origin: "direct"`): el número de guía regresa solo. «Realizar pedido» en J&T
 * siempre lo aprieta el dueño. «Por enviar» = cartas de Mystery y Carpeta que siguen por empacar (empacadas o del stream no cuentan).
 */

const API = "/api/admin/shipping/board";
type Filter = "all" | "ready" | "review" | "missing" | "none" | "pending" | "colonia_ai";
type Panel = { kind: "draft"; shipment: BoardShipment } | { kind: "shipment"; id: number } | { kind: "address"; customerId: number } | null;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || "No se pudo completar");
  return json as T;
}

const missingText = (d: BoardDestination) => (d.address ? missingSummary(d.missing, d.address) : "toda la dirección");

/** Solo le falta la colonia (y quizá el teléfono) y Ohara ya tiene una propuesta: un clic y queda. */
const toConfirm = (row: GuideDirectoryRow) =>
  guideStateOf(row.destination) === "missing" &&
  row.colonia?.status === "review" &&
  row.destination.missing.every((m) => m === "colonia" || m === "phone") &&
  row.destination.missing.includes("colonia");
/** Cada cliente cae en UNO: lista · por revisar (tú decides) · le falta algo · sin dirección. */
const filterOf = (row: GuideDirectoryRow): GuideState => (toConfirm(row) ? "review" : guideStateOf(row.destination));
/** La colonia la puso Ohara (lib/shipping/coloniaFinder.ts). */
const byAi = (row: GuideDirectoryRow) => row.colonia?.status === "auto" || row.colonia?.status === "accepted";
/** Le falta la colonia, nadie se la ha buscado y su calle alcanza para buscarla. */
const canSearchColonia = (row: GuideDirectoryRow) =>
  Boolean(row.palmstreet && row.destination.address && !row.colonia) && guideStateOf(row.destination) === "missing" &&
  row.destination.missing.includes("colonia") &&
  !streetProblem(row.destination.address!.street);
const FIND_BATCH = 4;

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
  const [finding, setFinding] = useState<{ done: number; total: number } | null>(null);
  const stopFinding = useRef(false);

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
        // Quien no ha comprado no estorba en la lista; buscándolo sí sale (por si le mandas un regalo).
        if (!q) return row.bought;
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
    review: searched.filter((r) => filterOf(r) === "review").length,
    missing: searched.filter((r) => filterOf(r) === "missing").length,
    none: searched.filter((r) => filterOf(r) === "none").length,
    pending: searched.filter((r) => r.pending.count > 0).length,
    colonia_ai: searched.filter(byAi).length,
  };
  const shown = searched.filter((row) =>
    filter === "all" ? true : filter === "pending" ? row.pending.count > 0 : filter === "colonia_ai" ? byAi(row) : filterOf(row) === filter
  );
  const toSearch = rows.filter((row) => row.bought && canSearchColonia(row));

  // ─── Acciones ────────────────────────────────────────────────────────────

  /** Abre su guía para revisarla. NO guarda nada: se crea al dar «Llenar en J&T» (dueño 2026-12-28). */
  const start = (row: GuideDirectoryRow) =>
    run(`create-${row.customerId}`, async () => {
      const { shipment } = await call<{ shipment: BoardShipment }>({ op: "draft", customerId: row.customerId, presetKey: defaultKey });
      setPanel({ kind: "draft", shipment });
    });

  const fill = (shipment: BoardShipment, seen: AddressInput | null, unsaved?: UnsavedGuide) =>
    run(`fill-${shipment.id}`, async () => {
      const { name } = shipment;
      const { payload, id } = unsaved
        ? await call<{ payload: JtGuidePayload; id: number }>({ op: "send", customerId: shipment.customerId, seen, ...unsaved })
        : { ...(await call<{ payload: JtGuidePayload }>({ op: "fill", id: shipment.id, seen })), id: shipment.id };
      await load(true);
      setPanel({ kind: "shipment", id });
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

  /** Busca las colonias que faltan de 4 en 4 (tarda): pone las seguras y deja las demás con su evidencia. */
  const findColonias = () =>
    run("colonias", async () => {
      const ids = toSearch.map((r) => r.customerId);
      const tally: Record<string, number> = {};
      stopFinding.current = false;
      setFinding({ done: 0, total: ids.length });
      try {
        for (let i = 0; i < ids.length && !stopFinding.current; i += FIND_BATCH) {
          const { results } = await call<{ results: { status: string }[] }>({ op: "find_colonias", customerIds: ids.slice(i, i + FIND_BATCH) });
          for (const r of results) tally[r.status] = (tally[r.status] ?? 0) + 1;
          setFinding({ done: Math.min(i + FIND_BATCH, ids.length), total: ids.length });
          await load(true);
        }
      } finally {
        setFinding(null);
        await load(true);
      }
      const { auto = 0, review = 0, unknown = 0 } = tally;
      setFlash({ tone: "success", text: `Colonias: ${auto} puesta${auto === 1 ? "" : "s"} con certeza alta · ${review} por confirmar · ${unknown} sin certeza (no se tocaron).` });
    });

  const acceptColonia = (row: GuideDirectoryRow) =>
    run(`colonia-${row.customerId}`, async () => {
      await call({ op: "accept_colonia", customerId: row.customerId, colonia: row.colonia?.colonia });
      await load(true);
    });

  const syncNow = () =>
    run("sync", async () => {
      const res = await syncJtNow();
      await load(true);
      if (!res.ok) setFlash({ tone: "warning", text: res.error ?? "No pude leer J&T." });
      else setFlash({ tone: "success", text: res.shipped ? `J&T: ${res.shipped} guía${res.shipped === 1 ? "" : "s"} nueva${res.shipped === 1 ? "" : "s"}.` : "J&T leído: nada nuevo." });
    });

  const panelShipment = panel?.kind === "draft" ? panel.shipment : panel?.kind === "shipment" ? data?.shipments.find((s) => s.id === panel.id) ?? null : null;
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
            {finding ? (
              <StudioButton size="sm" onClick={() => (stopFinding.current = true)} title="Detener al terminar estas (lo encontrado se queda)">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Buscando colonias {finding.done} de {finding.total} · Detener
              </StudioButton>
            ) : toSearch.length ? (
              <StudioButton
                size="sm"
                onClick={findColonias}
                disabled={busy !== null}
                title="Busca en envíos anteriores, Google Maps y Google. Solo pone las de certeza alta; las demás te las enseña para que decidas"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Buscar colonias ({toSearch.length})
              </StudioButton>
            ) : null}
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
              { value: "ready", label: "Listas", count: counts.ready },
              { value: "review", label: "Por revisar", count: counts.review },
              { value: "missing", label: "Les falta algo", count: counts.missing },
              { value: "none", label: "Sin dirección", count: counts.none },
              { value: "pending", label: "Por enviar", count: counts.pending },
              // Solo sale cuando hay (o si estás parado ahí y se vació).
              ...(counts.colonia_ai || filter === "colonia_ai" ? [{ value: "colonia_ai" as const, label: "Colonia por IA", count: counts.colonia_ai }] : []),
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
                accepting={busy === `colonia-${row.customerId}`}
                onAccept={() => acceptColonia(row)}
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
          subtitle={[panelShipment.jtOrderId, panelShipment.palmstreet ? `@${panelShipment.palmstreet.username}` : ""].filter(Boolean).join(" · ")}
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
            onFill={(seen, unsaved) => fill(panelShipment, seen, unsaved)}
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
  accepting,
  onAccept,
  onStart,
  onAsk,
  onFix,
}: {
  row: GuideDirectoryRow;
  busy: boolean;
  asking: boolean;
  accepting: boolean;
  /** Acepta la colonia que propuso Ohara. */
  onAccept: () => void;
  onStart: () => void;
  onAsk: () => void;
  /** Abre «Corregir dirección»: qué falta, por qué y de dónde sale cada dato. */
  onFix: () => void;
}) {
  const state = filterOf(row);
  // Le falta algo y tiene Palmstreet: se le puede pedir por su link (lo que hay que revisar lo decides tú).
  const canAsk = Boolean(row.palmstreet) && (state === "missing" || state === "none" || (toConfirm(row) && row.destination.missing.includes("phone")));
  const colonia = row.colonia;
  const badge = toConfirm(row)
    ? { tone: "warning" as const, text: `Confirma su colonia${row.destination.missing.includes("phone") ? " · falta teléfono" : ""}`, title: colonia?.reason }
    : destinationBadge(row.destination);
  const fix = { ready: "Direcciones", review: "Revisar", missing: "Completar", none: "Escribir" }[state];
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
          {byAi(row) ? (
            <StudioBadge tone="info" title={`${colonia?.reason ?? ""} Toca «${fix}» para ver de dónde salió o quitarla.`}>
              <Sparkles className="h-3 w-3" /> Colonia por IA
            </StudioBadge>
          ) : null}
          {row.destination.fixes?.length && state === "ready" ? (
            <StudioBadge tone="info" title={row.destination.fixes.join(" · ")}>
              Corregida sola
            </StudioBadge>
          ) : null}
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
        {toConfirm(row) && colonia?.colonia ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-snug text-st-text">
            <span>
              ¿Es <b className="font-semibold text-st-ink">Col. {colonia.colonia}</b>? <span className="text-st-subtle">{colonia.reason}</span>
            </span>
            <StudioButton size="xs" disabled={accepting} onClick={onAccept}>
              {accepting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              Sí, usarla
            </StudioButton>
          </div>
        ) : state === "missing" && colonia?.status === "unknown" ? (
          <span className="text-xs leading-snug text-st-subtle">Colonia sin certeza: {colonia.reason}</span>
        ) : null}
        <span className="truncate text-[11px] text-st-subtle tabular-nums">
          {[
            row.bought ? null : "Sin compras",
            row.orders ? `${row.orders} compra${row.orders === 1 ? "" : "s"}` : null,
            row.lastOrderAt ? `última ${shortDate(row.lastOrderAt)}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {/* Tres botones de verdad (dueño 2026-12-20): Corregir y Pedir datos con borde; Generar guía, el principal, en tinta. */}
      <div className="flex w-full shrink-0 flex-wrap items-center gap-2 pl-12 sm:w-auto sm:pl-0">
        {state !== "ready" || row.palmstreet ? (
          <StudioButton
            size="sm"
            variant="secondary"
            onClick={onFix}
            title={state === "ready" ? "Sus direcciones: elegir cuál usa la guía o editarla" : state === "review" ? "Ver las direcciones y decir cuál es la buena" : `Completar: ${missingText(row.destination)}`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {fix}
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
