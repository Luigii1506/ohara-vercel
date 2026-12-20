"use client";

import ConfirmQueueCard from "./ConfirmQueueCard";
import FormSubmissionsCard from "./FormSubmissionsCard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ClipboardCopy,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  PackageCheck,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { customerHrefForViewer } from "@/lib/customers/links";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Avatar, money } from "@/components/live-stream/ui";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioEmpty,
  StudioField,
  StudioIconButton,
  StudioInput,
  StudioSegmented,
  StudioSelect,
  StudioStat,
  StudioToolbar,
} from "@/components/studio/ui";
import {
  addressText,
  J_T_ITEM_TYPES,
  type AddressFieldErrors,
  type AddressInput,
  type GuideDefaults,
  type Parcel,
  type ParcelPreset,
} from "@/lib/shipping/address";
import { AddressFields, AddressSummary, toDraft, type AddressDraft } from "./AddressFields";
import {
  extensionCanMessage,
  extensionReady,
  EXT_LATEST_VERSION,
  EXT_MIN_VERSION,
  JT_ORDER_URL,
  sendGuideToExtension,
  useExtensionVersion,
} from "./extensionBridge";

/**
 * Envíos del live (/studio/en-vivo/stream → Envíos): quién compró, si ya tenemos
 * su dirección, el link para pedírsela y "Generar guía" (la extensión abre J&T
 * y la llena; el dueño revisa y da "Realizar pedido").
 */

type BuyerAddress = AddressInput & { verifiedBy: string; updatedAt: string; lastUsedAt: string | null; pendingReview?: boolean };
type Buyer = {
  buyerKey: string;
  username: string;
  userId: string | null;
  avatarUrl: string | null;
  orders: { id: number; productName: string; quantity: number; priceCents: number | null; currency: string | null; status: string; orderNumber: string | null }[];
  totalCents: number;
  currency: string | null;
  summary: string;
  address: BuyerAddress | null;
  shipment: { id: number; status: string; trackingNumber: string | null; orderIds: number[]; parcel: Parcel; createdAt: string; updatedAt: string } | null;
};
type Draft = {
  id: number;
  claimedUsername: string | null;
  code: string | null;
  address: AddressInput | null;
  /** Formulario "solo lo que falta": teléfono y colonia sobre su dirección de Palmstreet. */
  extras: { phone: string; colonia: string } | null;
  submittedAt: string;
  expiresAt: string;
};
type Overview = { liveId: string | null; settings: { defaults: GuideDefaults; presets: ParcelPreset[] }; drafts: Draft[]; buyers: Buyer[] };

const FILTERS = [
  ["all", "Todos"],
  ["missing", "Falta dirección"],
  ["ready", "Listos para guía"],
  ["done", "Con guía"],
] as const;
type Filter = (typeof FILTERS)[number][0];

const VERIFIED_LABEL: Record<string, string> = { link: "por su link", chat: "confirmada en el chat", owner: "escrita por ti" };

async function api<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { ok?: boolean; error?: string; errors?: AddressFieldErrors }> {
  const res = await fetch("/api/admin/shipping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { ...json, ok: res.ok && json.ok !== false };
}

/**
 * mode "addresses" (Ohara Studio → Pedidos → Direcciones): solo lo de direcciones
 * (formulario, por confirmar, link para todos, pendientes y ajustes de J&T). Las
 * guías se hacen desde Ventas, por comprador. "live" = el panel del stream (por live).
 */
export default function ShippingTab({
  liveId,
  mode = "live",
  hideConfirmQueue = false,
}: {
  liveId: string | null;
  mode?: "live" | "addresses";
  /** Pedidos → Direcciones: la libreta ya muestra a quién le falta (y su link). */
  hideConfirmQueue?: boolean;
}) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ username: string; userId: string | null; address: AddressInput | null } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncKey, setSyncKey] = useState(0);
  const ext = useExtensionVersion();
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const qs =
        mode === "addresses"
          ? "?mode=addresses"
          : liveId
            ? `?liveId=${encodeURIComponent(liveId)}`
            : "";
      const res = await fetch(`/api/admin/shipping${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setData(json);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
    }
  }, [liveId, mode]);

  useEffect(() => {
    load();
    // En mode="addresses" no hace falta polling cada 15 s (las tarjetas tienen su propio botón de refrescar).
    if (mode === "addresses") return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 15_000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, mode]);

  const flash = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((current) => (current === text ? null : current)), 2600);
  };
  const bumpSync = () => setSyncKey((k) => k + 1);

  const buyers = data?.buyers ?? [];
  const counts = useMemo(
    () => ({
      all: buyers.length,
      missing: buyers.filter((b) => !b.address).length,
      ready: buyers.filter((b) => b.address && b.shipment?.status !== "created").length,
      done: buyers.filter((b) => b.shipment?.status === "created").length,
    }),
    [buyers]
  );
  const visible = buyers.filter((b) =>
    filter === "missing" ? !b.address : filter === "ready" ? b.address && b.shipment?.status !== "created" : filter === "done" ? b.shipment?.status === "created" : true
  );

  if (error && !data) return <StudioBanner tone="danger">{error}</StudioBanner>;

  return (
    <section className="flex flex-col gap-4">
      {/* Solo avisamos si falta la extensión o está desactualizada (si está bien, el header de Studio ya lo indica). */}
      {!extensionReady(ext) || !extensionCanMessage(ext) ? <ExtensionWarning version={ext} /> : null}

      {mode === "live" ? (
        <div className="grid grid-cols-3 gap-3">
          <StudioStat label="Compradores" value={data ? counts.all : "—"} />
          <StudioStat label="Con dirección" value={data ? buyers.length - counts.missing : "—"} />
          <StudioStat label="Guías hechas" value={data ? counts.done : "—"} />
        </div>
      ) : null}

      {/* Barra compacta superior: link público /envio + ajustes J&T en modal */}
      <OpenFormToolbar
        onOpenSettings={data ? () => setSettingsOpen(true) : undefined}
        settingsSummary={data ? `${data.settings.presets.length} tamaños · ${data.settings.defaults.service}` : undefined}
      />

      {data?.drafts.length ? <DraftsCard drafts={data.drafts} buyers={buyers} onDone={load} flash={flash} /> : null}

      <div className={mode === "addresses" && !hideConfirmQueue ? "grid grid-cols-1 items-start gap-4 lg:grid-cols-2" : "flex flex-col gap-4"}>
        {hideConfirmQueue ? null : (
        <ConfirmQueueCard
          ext={ext}
          flash={flash}
          refreshKey={syncKey}
          onSynced={bumpSync}
          onEditAddress={(row) =>
            setEditing({
              username: row.username,
              userId: row.userId,
              address: row.review?.current ?? null,
            })
          }
        />
        )}
        <FormSubmissionsCard flash={flash} refreshKey={syncKey} onSynced={bumpSync} />
      </div>

      {mode === "live" ? (
        !data ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-44 animate-pulse rounded-xl border border-st-border bg-st-surface" />
            <div className="h-44 animate-pulse rounded-xl border border-st-border bg-st-surface" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StudioSegmented
                size="sm"
                value={filter}
                onChange={setFilter}
                options={FILTERS.map(([key, label]) => ({ value: key, label, count: counts[key] }))}
              />
              <StudioIconButton size="sm" variant="secondary" onClick={load} title="Actualizar" aria-label="Actualizar">
                <RefreshCw className="h-3.5 w-3.5" />
              </StudioIconButton>
            </div>

            {!data.liveId ? (
              <StudioCard>
                <StudioEmpty icon={Truck} title="Sin live" description="Cuando haya compras en un live, aquí aparece cada comprador para su guía." />
              </StudioCard>
            ) : visible.length === 0 ? (
              <StudioCard>
                <StudioEmpty
                  icon={Truck}
                  title="Nadie aquí"
                  description={buyers.length ? "Cambia el filtro para ver a los demás." : "Todavía no hay compras en este live."}
                />
              </StudioCard>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {visible.map((buyer) => (
                  <BuyerCard
                    key={buyer.buyerKey}
                    buyer={buyer}
                    liveId={data.liveId!}
                    presets={data.settings.presets}
                    extOk={extensionReady(ext)}
                    onEdit={() => setEditing(buyer)}
                    onChanged={load}
                    flash={flash}
                  />
                ))}
              </div>
            )}
          </>
        )
      ) : null}

      {data ? (
        <SettingsDialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={data.settings}
          onSaved={() => {
            setSettingsOpen(false);
            load();
          }}
          flash={flash}
        />
      ) : null}

      <EditAddressDialog
        buyer={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
          bumpSync();
          flash("Dirección guardada");
        }}
      />

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-st-primary px-4 py-2 text-xs font-semibold text-st-on-primary shadow-lg">{toast}</div>
      ) : null}
    </section>
  );
}

// ─── Comprador ─────────────────────────────────────────────────────────────

function BuyerCard({
  buyer,
  liveId,
  presets,
  extOk,
  onEdit,
  onChanged,
  flash,
}: {
  buyer: Buyer;
  liveId: string;
  presets: ParcelPreset[];
  extOk: boolean;
  onEdit: () => void;
  onChanged: () => void;
  flash: (text: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [presetKey, setPresetKey] = useState(buyer.shipment?.parcel?.presetKey ?? presets[0]?.key ?? "");
  const [tracking, setTracking] = useState(buyer.shipment?.trackingNumber ?? "");
  const [notice, setNotice] = useState<string | null>(null);
  const shipment = buyer.shipment;
  const done = shipment?.status === "created";

  useEffect(() => setTracking(buyer.shipment?.trackingNumber ?? ""), [buyer.shipment?.trackingNumber]);

  const copyLink = async () => {
    setBusy("link");
    const res = await api<{ url?: string }>({ op: "link", username: buyer.username, userId: buyer.userId });
    setBusy(null);
    if (!res.url) return flash(res.error ?? "No se pudo crear el link");
    const text = `¡Hola @${buyer.username}! Para enviarte tu pedido de Ohara TCG, llena tus datos aquí: ${res.url}`;
    await navigator.clipboard.writeText(text).catch(() => {});
    flash("Link copiado: pégalo en el chat de Palmstreet");
  };

  const guide = async () => {
    setBusy("guide");
    setNotice(null);
    const res = await api<{ payload?: Parameters<typeof sendGuideToExtension>[0] }>({ op: "guide", buyerKey: buyer.buyerKey, liveId, presetKey });
    if (!res.payload) {
      setBusy(null);
      return flash(res.error ?? "No se pudo preparar la guía");
    }
    const sent = extOk ? await sendGuideToExtension(res.payload) : false;
    setBusy(null);
    onChanged();
    if (sent) {
      flash("Abriendo J&T… revisa y da «Realizar pedido»");
    } else {
      // Plan B: texto para el "Relleno inteligente" de J&T.
      if (buyer.address) await navigator.clipboard.writeText(addressText(buyer.address)).catch(() => {});
      window.open(JT_ORDER_URL, "_blank", "noopener");
      setNotice(
        extOk
          ? "La extensión no respondió. Copié la dirección: en J&T usa «Relleno inteligente de direcciones» y pégala."
          : `Sin la extensión ${EXT_MIN_VERSION}+ no se puede llenar sola. Copié la dirección: en J&T usa «Relleno inteligente de direcciones» y pégala.`
      );
    }
  };

  const saveTracking = async () => {
    setBusy("tracking");
    await api({ op: "tracking", shipmentId: shipment?.id, trackingNumber: tracking });
    setBusy(null);
    onChanged();
    flash(tracking.trim() ? "Guía guardada" : "Guía quitada");
  };

  const status = done
    ? { label: "Guía hecha", tone: "info" as const }
    : buyer.address
      ? { label: shipment ? "J&T abierto" : "Lista para guía", tone: "success" as const }
      : { label: "Falta dirección", tone: "warning" as const };

  return (
    <StudioCard className="flex flex-col gap-3 p-3.5">
      <header className="flex items-start gap-2.5">
        <Avatar name={buyer.username} url={buyer.avatarUrl} size={36} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Link href={customerHrefForViewer(buyer)} title="Ver ficha del cliente" className="truncate text-sm font-semibold text-st-ink hover:underline">
            @{buyer.username}
          </Link>
          <span className="line-clamp-2 text-xs text-st-subtle">{buyer.summary}</span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StudioBadge tone={status.tone}>{status.label}</StudioBadge>
          <span className="text-xs font-medium tabular-nums text-st-subtle">{money(buyer.totalCents, buyer.currency)}</span>
        </div>
      </header>

      {buyer.address ? (
        <div className="flex items-start gap-2 rounded-lg border border-st-border/80 bg-st-hover p-2.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-st-subtle" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <AddressSummary address={toDraft(buyer.address)} className="text-xs" />
            <span className="text-[11px] text-st-subtle">Dirección {VERIFIED_LABEL[buyer.address.verifiedBy] ?? ""}</span>
            {buyer.address.pendingReview ? (
              <span className="rounded-md border border-st-warn-line bg-st-warn-soft px-2 py-1 text-[11px] font-medium text-st-warn-ink">
                Cambió su dirección por el link: revísala en «Por confirmar» antes de la guía.
              </span>
            ) : null}
          </div>
          <StudioIconButton size="sm" variant="ghost" onClick={onEdit} title="Editar dirección" aria-label="Editar dirección">
            <Pencil className="h-3.5 w-3.5" />
          </StudioIconButton>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-lg border border-st-warn-line bg-st-warn-soft/70 p-2.5 text-xs text-st-warn-ink">
          <span>Mándale su link para que llene su dirección (o escríbela tú si ya te la pasó).</span>
          <div className="flex flex-wrap gap-2">
            <StudioButton size="sm" variant="primary" disabled={busy === "link"} onClick={copyLink}>
              {busy === "link" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              Copiar link para pedirla
            </StudioButton>
            <StudioButton size="sm" variant="secondary" onClick={onEdit}>
              Escribirla yo
            </StudioButton>
          </div>
        </div>
      )}

      {buyer.address ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StudioSelect
              controlSize="sm"
              value={presetKey}
              onChange={(e) => setPresetKey(e.target.value)}
              className="min-w-0 flex-1"
              title="Tamaño del paquete"
            >
              {presets.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} · {p.weightKg} kg · {p.lengthCm}×{p.widthCm}×{p.heightCm}
                </option>
              ))}
            </StudioSelect>
            <StudioButton size="sm" variant="primary" disabled={busy === "guide"} onClick={guide}>
              {busy === "guide" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
              {shipment ? "Abrir J&T otra vez" : "Generar guía"}
            </StudioButton>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-medium text-st-subtle">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(addressText(buyer.address!)).then(() => flash("Dirección copiada"))}
              className="flex items-center gap-1 hover:text-st-ink"
            >
              <ClipboardCopy className="h-3.5 w-3.5" /> Copiar dirección
            </button>
            <button type="button" onClick={copyLink} className="flex items-center gap-1 hover:text-st-ink">
              <Link2 className="h-3.5 w-3.5" /> Link para que la cambie
            </button>
          </div>
        </div>
      ) : null}

      {notice ? <StudioBanner tone="warning">{notice}</StudioBanner> : null}

      {shipment ? (
        <div className={`flex flex-col gap-1.5 rounded-lg border p-2.5 ${done ? "border-st-info-line bg-st-info-soft/50" : "border-st-border bg-st-hover"}`}>
          <span className="text-[11px] font-medium text-st-subtle">Número de guía de J&T</span>
          <div className="flex gap-2">
            <StudioInput
              controlSize="sm"
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="Pégalo cuando J&T te lo dé"
              className="min-w-0 flex-1 font-mono"
            />
            <StudioButton
              size="sm"
              variant="secondary"
              disabled={busy === "tracking" || tracking.trim() === (shipment.trackingNumber ?? "")}
              onClick={saveTracking}
            >
              {done ? <PackageCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />} Guardar
            </StudioButton>
          </div>
        </div>
      ) : null}
    </StudioCard>
  );
}

// ─── Extensión ─────────────────────────────────────────────────────────────

function ExtensionWarning({ version }: { version: string | null }) {
  return (
    <StudioBanner tone="warning">
      {version ? `Extensión v${version} desactualizada.` : "Extensión Ohara Live no detectada."} Actualiza a{" "}
      <b>v{EXT_LATEST_VERSION}</b> para llenar J&amp;T y abrir el chat de Palmstreet automático (mientras, los botones copian el texto).
    </StudioBanner>
  );
}

// ─── Formulario abierto + pendientes ───────────────────────────────────────

function OpenFormToolbar({
  onOpenSettings,
  settingsSummary,
}: {
  onOpenSettings?: () => void;
  settingsSummary?: string;
}) {
  const [copied, setCopied] = useState(false);
  // El origen se pone al montar: en el render del servidor no existe (evita el error de hidratación).
  const [url, setUrl] = useState("/envio");
  useEffect(() => setUrl(`${window.location.origin}/envio`), []);
  return (
    <StudioCard className="px-4 py-3">
      <StudioToolbar>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-st-ink">Link para todos</span>
          <code className="truncate rounded-md border border-st-border bg-st-hover px-2 py-1 font-mono text-xs text-st-text">{url}</code>
          <StudioButton
            size="sm"
            variant="secondary"
            onClick={() => {
              navigator.clipboard.writeText(url).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-st-ok-ink" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            {copied ? "Copiado" : "Copiar link"}
          </StudioButton>
        </div>
        {onOpenSettings ? (
          <StudioButton size="sm" variant="secondary" onClick={onOpenSettings} title={settingsSummary}>
            <SlidersHorizontal className="h-3.5 w-3.5" /> Ajustes J&amp;T
          </StudioButton>
        ) : null}
      </StudioToolbar>
    </StudioCard>
  );
}

function DraftsCard({ drafts, buyers, onDone, flash }: { drafts: Draft[]; buyers: Buyer[]; onDone: () => void; flash: (t: string) => void }) {
  return (
    <StudioCard className="border-st-warn-line bg-st-warn-soft/40 p-4">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-st-ink">Códigos pendientes (!envio) ({drafts.length})</span>
        <span className="text-xs text-st-subtle">
          Llenaron el formulario con código viejo sin confirmar en el chat. Si te lo pasaron por mensaje, confírmalo aquí.
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {drafts.map((draft) => (
          <DraftRow key={draft.id} draft={draft} buyers={buyers} onDone={onDone} flash={flash} />
        ))}
      </ul>
    </StudioCard>
  );
}

function DraftRow({ draft, buyers, onDone, flash }: { draft: Draft; buyers: Buyer[]; onDone: () => void; flash: (t: string) => void }) {
  const claimed = (draft.claimedUsername ?? "").toLowerCase();
  const guess = buyers.find((b) => b.username.toLowerCase() === claimed);
  const [target, setTarget] = useState(guess?.buyerKey ?? "");
  const [busy, setBusy] = useState(false);
  const buyer = buyers.find((b) => b.buyerKey === target);

  const confirm = async () => {
    const who = buyer ?? (draft.claimedUsername ? { username: draft.claimedUsername, userId: null } : null);
    if (!who) return;
    setBusy(true);
    const res = await api({ op: "confirm_draft", linkId: draft.id, username: who.username, userId: who.userId });
    setBusy(false);
    flash(res.ok ? `Confirmada para @${who.username}` : res.error ?? "No se pudo");
    onDone();
  };
  const discard = async () => {
    if (!window.confirm("¿Descartar esta dirección?")) return;
    await api({ op: "delete_draft", linkId: draft.id });
    onDone();
  };

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-st-border bg-st-surface p-2.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col text-xs">
        <span className="font-semibold text-st-ink">
          @{draft.claimedUsername} · código <code className="rounded bg-st-muted px-1 py-0.5 font-mono">{draft.code}</code>
        </span>
        {draft.address ? (
          <span className="truncate text-st-subtle">
            {draft.address.recipientName} · {draft.address.colonia}, {draft.address.city} · C.P. {draft.address.postalCode}
          </span>
        ) : draft.extras ? (
          <span className="truncate text-st-subtle">
            Solo teléfono y colonia ({draft.extras.colonia}) · usa su dirección de Palmstreet
          </span>
        ) : null}
      </div>
      <StudioSelect controlSize="sm" value={target} onChange={(e) => setTarget(e.target.value)} className="sm:w-52">
        <option value="">{draft.claimedUsername ? `@${draft.claimedUsername} (como lo escribió)` : "Elige comprador"}</option>
        {buyers.map((b) => (
          <option key={b.buyerKey} value={b.buyerKey}>
            @{b.username}
          </option>
        ))}
      </StudioSelect>
      <div className="flex gap-1.5">
        <StudioButton size="sm" variant="primary" disabled={busy} onClick={confirm}>
          Confirmar
        </StudioButton>
        <StudioIconButton size="sm" variant="secondary" onClick={discard} title="Descartar" aria-label="Descartar">
          <X className="h-3.5 w-3.5" />
        </StudioIconButton>
      </div>
    </li>
  );
}

// ─── Editar dirección ──────────────────────────────────────────────────────

/** También lo usa Pedidos (SalesClient): solo necesita el usuario de Palmstreet y la dirección de hoy. */
export function EditAddressDialog({
  buyer,
  onClose,
  onSaved,
}: {
  buyer: { username: string; userId: string | null; address: AddressInput | null } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<AddressDraft>(toDraft(null));
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!buyer) return;
    setDraft(toDraft(buyer.address));
    setErrors({});
    setError(null);
  }, [buyer]);

  const save = async () => {
    if (!buyer) return;
    setBusy(true);
    const res = await api({ op: "save_address", username: buyer.username, userId: buyer.userId, address: draft });
    setBusy(false);
    if (!res.ok) {
      setErrors(res.errors ?? {});
      setError(res.error ?? "No se pudo guardar");
      return;
    }
    onSaved();
  };

  return (
    <Dialog open={buyer !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-xl border-st-border">
        <DialogTitle className="text-base font-semibold text-st-ink">Dirección de @{buyer?.username}</DialogTitle>
        <AddressFields value={draft} onChange={setDraft} errors={errors} compact />
        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
        <div className="flex justify-end gap-2 pt-2">
          <StudioButton variant="secondary" onClick={onClose}>
            Cancelar
          </StudioButton>
          <StudioButton variant="primary" disabled={busy} onClick={save}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
          </StudioButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Ajustes de la guía ────────────────────────────────────────────────────

function SettingsDialog({
  open,
  onClose,
  settings,
  onSaved,
  flash,
}: {
  open: boolean;
  onClose: () => void;
  settings: Overview["settings"];
  onSaved: () => void;
  flash: (t: string) => void;
}) {
  const [defaults, setDefaults] = useState(settings.defaults);
  const [presets, setPresets] = useState(settings.presets);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDefaults(settings.defaults);
    setPresets(settings.presets);
  }, [settings, open]);

  const save = async () => {
    setBusy(true);
    const res = await api({ op: "settings", defaults, presets });
    setBusy(false);
    flash(res.ok ? "Ajustes guardados" : res.error ?? "No se pudo guardar");
    if (res.ok) onSaved();
  };
  const setPreset = (i: number, patch: Partial<ParcelPreset>) => setPresets((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-xl border-st-border">
        <DialogTitle className="text-base font-semibold text-st-ink">Ajustes de la guía J&amp;T</DialogTitle>
        <div className="flex flex-col gap-4 pt-1">
          <div className="grid gap-3 sm:grid-cols-3">
            <StudioField label="Tipo de artículo">
              <StudioSelect controlSize="sm" value={defaults.itemType} onChange={(e) => setDefaults({ ...defaults, itemType: e.target.value })}>
                {J_T_ITEM_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </StudioSelect>
            </StudioField>
            <StudioField label="Contenido (máx. 20)">
              <StudioInput controlSize="sm" value={defaults.content} maxLength={20} onChange={(e) => setDefaults({ ...defaults, content: e.target.value })} />
            </StudioField>
            <StudioField label="Tipo de cobro">
              <StudioSelect controlSize="sm" value={defaults.payment} onChange={(e) => setDefaults({ ...defaults, payment: e.target.value === "PP_CASH" ? "PP_CASH" : "PP_PM" })}>
                <option value="PP_PM">PP_PM</option>
                <option value="PP_CASH">PP_CASH</option>
              </StudioSelect>
            </StudioField>
            <StudioField label="Tipo de servicio">
              <StudioInput controlSize="sm" value={defaults.service} onChange={(e) => setDefaults({ ...defaults, service: e.target.value })} />
            </StudioField>
            <StudioField label="Seguro">
              <StudioSelect controlSize="sm" value={defaults.insured} onChange={(e) => setDefaults({ ...defaults, insured: e.target.value === "Sí" ? "Sí" : "No" })}>
                <option value="No">No</option>
                <option value="Sí">Sí</option>
              </StudioSelect>
            </StudioField>
            <StudioField label="Observaciones">
              <StudioInput controlSize="sm" value={defaults.remarks} maxLength={256} onChange={(e) => setDefaults({ ...defaults, remarks: e.target.value })} />
            </StudioField>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-st-subtle">Tamaños de paquete</span>
            <div className="grid grid-cols-[1.6fr_repeat(4,1fr)_32px] gap-1.5 px-0.5 text-[11px] font-medium text-st-subtle">
              <span>Nombre</span>
              <span>Peso (kg)</span>
              <span>Largo</span>
              <span>Ancho</span>
              <span>Alto</span>
              <span />
            </div>
            {presets.map((p, i) => (
              <div key={i} className="grid grid-cols-[1.6fr_repeat(4,1fr)_auto] items-center gap-1.5">
                <StudioInput controlSize="sm" value={p.label} onChange={(e) => setPreset(i, { label: e.target.value })} placeholder="Nombre" />
                <StudioInput controlSize="sm" type="number" step="0.1" value={p.weightKg} onChange={(e) => setPreset(i, { weightKg: Number(e.target.value) })} title="Peso (kg)" />
                <StudioInput controlSize="sm" type="number" value={p.lengthCm} onChange={(e) => setPreset(i, { lengthCm: Number(e.target.value) })} title="Largo (cm)" />
                <StudioInput controlSize="sm" type="number" value={p.widthCm} onChange={(e) => setPreset(i, { widthCm: Number(e.target.value) })} title="Ancho (cm)" />
                <StudioInput controlSize="sm" type="number" value={p.heightCm} onChange={(e) => setPreset(i, { heightCm: Number(e.target.value) })} title="Alto (cm)" />
                <StudioIconButton size="sm" variant="ghost" onClick={() => setPresets((list) => list.filter((_, j) => j !== i))} title="Quitar" aria-label="Quitar">
                  <X className="h-3.5 w-3.5" />
                </StudioIconButton>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setPresets((list) => [...list, { key: `tam-${Date.now()}`, label: "Nuevo tamaño", weightKg: 1, lengthCm: 20, widthCm: 15, heightCm: 5 }])}
              className="self-start text-xs font-medium text-st-text underline decoration-st-faint underline-offset-2 hover:text-st-ink"
            >
              + Agregar tamaño
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-st-border-soft pt-3">
            <a href={JT_ORDER_URL} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs font-medium text-st-subtle hover:text-st-ink">
              <ExternalLink className="h-3.5 w-3.5" /> Abrir J&amp;T
            </a>
            <div className="flex gap-2">
              <StudioButton variant="secondary" onClick={onClose}>
                Cancelar
              </StudioButton>
              <StudioButton variant="primary" disabled={busy} onClick={save}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar ajustes
              </StudioButton>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
