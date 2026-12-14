"use client";

import ConfirmQueueCard from "./ConfirmQueueCard";
import FormSubmissionsCard from "./FormSubmissionsCard";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ClipboardCopy,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  PackageCheck,
  Pencil,
  RefreshCw,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { customerHrefForViewer } from "@/lib/customers/links";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Avatar, EmptyState, money } from "@/components/live-stream/ui";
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
import { extensionCanMessage, extensionReady, extensionVersion, EXT_LATEST_VERSION, EXT_MIN_VERSION, JT_ORDER_URL, sendGuideToExtension } from "./extensionBridge";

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
export default function ShippingTab({ liveId, mode = "live" }: { liveId: string | null; mode?: "live" | "addresses" }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState<Buyer | null>(null);
  const [ext, setExt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/shipping${liveId ? `?liveId=${encodeURIComponent(liveId)}` : ""}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setData(json);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [liveId]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 15_000);
    return () => window.clearInterval(t);
  }, [load]);

  // ¿Está la extensión? (marca <html data-ohara-ext>).
  useEffect(() => {
    const read = () => setExt(extensionVersion());
    read();
    const onMessage = (event: MessageEvent) => {
      if (event.source === window && (event.data as { source?: string })?.source === "ohara-ext") read();
    };
    window.addEventListener("message", onMessage);
    const t = window.setTimeout(read, 1500);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(t);
    };
  }, []);

  const flash = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((current) => (current === text ? null : current)), 2600);
  };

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

  if (error && !data) return <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>;
  if (!data) return <p className="py-10 text-center text-sm text-slate-400">Cargando…</p>;

  return (
    <section className="flex flex-col gap-3">
      <ExtensionBanner version={ext} />

      {mode === "live" ? (
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Compradores", counts.all],
          ["Con dirección", buyers.length - counts.missing],
          ["Guías hechas", counts.done],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col rounded-2xl border border-slate-200 bg-white px-3 py-2">
            <span className="text-xs text-slate-500">{label}</span>
            <span className="text-lg font-black tabular-nums text-slate-900">{value}</span>
          </div>
        ))}
      </div>
      ) : (
        <p className="rounded-xl bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
          Las guías se hacen en <b>Ventas</b>: cada comprador trae su dirección, «Generar guía» con todo lo que tiene sin enviar y
          el número de guía, que lo marca enviado. Aquí llegan las direcciones.
        </p>
      )}

      <FormSubmissionsCard flash={flash} />
      <ConfirmQueueCard ext={ext} flash={flash} />

      <OpenFormCard />

      {data.drafts.length ? <DraftsCard drafts={data.drafts} buyers={buyers} onDone={load} flash={flash} /> : null}

      {mode === "live" ? (
      <>
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
              filter === key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            {label}
            <span className="opacity-60">{counts[key]}</span>
          </button>
        ))}
        <button type="button" onClick={load} className="ml-auto rounded-full p-1.5 text-slate-500 ring-1 ring-slate-200 hover:bg-white" title="Actualizar">
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {!data.liveId ? (
        <EmptyState icon={Truck} title="Sin live" text="Cuando haya compras en un live, aquí aparece cada comprador para su guía." />
      ) : visible.length === 0 ? (
        <EmptyState icon={Truck} title="Nadie aquí" text={buyers.length ? "Cambia el filtro para ver a los demás." : "Todavía no hay compras en este live."} />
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
      ) : null}

      <SettingsCard settings={data.settings} onSaved={load} flash={flash} />

      <EditAddressDialog
        buyer={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
          flash("Dirección guardada");
        }}
      />

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-lg">{toast}</div>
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
    ? { label: "Guía hecha", tone: "bg-sky-100 text-sky-800" }
    : buyer.address
      ? { label: shipment ? "J&T abierto" : "Lista para guía", tone: "bg-emerald-100 text-emerald-800" }
      : { label: "Falta dirección", tone: "bg-amber-100 text-amber-800" };

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <header className="flex items-start gap-2">
        <Avatar name={buyer.username} url={buyer.avatarUrl} size={36} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Link href={customerHrefForViewer(buyer)} title="Ver ficha del cliente" className="truncate font-bold text-slate-900 hover:underline">
            @{buyer.username}
          </Link>
          <span className="line-clamp-2 text-xs text-slate-500">{buyer.summary}</span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.tone}`}>{status.label}</span>
          <span className="text-xs font-semibold text-slate-600">{money(buyer.totalCents, buyer.currency)}</span>
        </div>
      </header>

      {buyer.address ? (
        <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <AddressSummary address={toDraft(buyer.address)} className="text-xs" />
            <span className="text-[11px] text-slate-400">Dirección {VERIFIED_LABEL[buyer.address.verifiedBy] ?? ""}</span>
            {buyer.address.pendingReview ? (
              <span className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800">
                Cambió su dirección por el link: revísala en «Por confirmar» antes de la guía.
              </span>
            ) : null}
          </div>
          <button type="button" onClick={onEdit} title="Editar dirección" className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700">
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">
          <span>Mándale su link para que llene su dirección (o escríbela tú si ya te la pasó).</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy === "link"}
              onClick={copyLink}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-white hover:bg-amber-600 disabled:opacity-60"
            >
              {busy === "link" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Copiar link para pedirla
            </button>
            <button type="button" onClick={onEdit} className="rounded-lg bg-white px-3 py-1.5 font-bold text-amber-900 ring-1 ring-amber-200">
              Escribirla yo
            </button>
          </div>
        </div>
      )}

      {buyer.address ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={presetKey}
              onChange={(e) => setPresetKey(e.target.value)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs"
              title="Tamaño del paquete"
            >
              {presets.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} · {p.weightKg} kg · {p.lengthCm}×{p.widthCm}×{p.heightCm}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy === "guide"}
              onClick={guide}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-black text-white hover:bg-slate-700 disabled:opacity-60"
            >
              {busy === "guide" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
              {shipment ? "Abrir J&T otra vez" : "Generar guía"}
            </button>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-500">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(addressText(buyer.address!)).then(() => flash("Dirección copiada"))}
              className="flex items-center gap-1 hover:text-slate-800"
            >
              <ClipboardCopy className="h-3.5 w-3.5" /> Copiar dirección
            </button>
            <button type="button" onClick={copyLink} className="flex items-center gap-1 hover:text-slate-800">
              <Link2 className="h-3.5 w-3.5" /> Link para que la cambie
            </button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </p>
      ) : null}

      {shipment ? (
        <div className={`flex flex-col gap-1.5 rounded-xl p-2.5 ${done ? "bg-sky-50" : "bg-slate-50"}`}>
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Número de guía de J&T</span>
          <div className="flex gap-2">
            <input
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="Pégalo cuando J&T te lo dé"
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs"
            />
            <button
              type="button"
              disabled={busy === "tracking" || tracking.trim() === (shipment.trackingNumber ?? "")}
              onClick={saveTracking}
              className="flex h-9 items-center gap-1 rounded-lg bg-white px-3 text-xs font-bold text-slate-800 ring-1 ring-slate-200 disabled:opacity-40"
            >
              {done ? <PackageCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />} Guardar
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

// ─── Extensión ─────────────────────────────────────────────────────────────

function ExtensionBanner({ version }: { version: string | null }) {
  if (extensionReady(version) && extensionCanMessage(version)) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
        <Check className="h-4 w-4" /> Extensión lista (v{version}): «Generar guía» llena J&T sola y «Mandar link» deja el mensaje escrito en Palmstreet.
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        {version ? `Tienes la extensión v${version}.` : "No veo la extensión Ohara Live en este navegador."} Instala la{" "}
        <b>v{EXT_LATEST_VERSION}</b> (integrations/chrome-extension) y recarga: llena J&T sola y deja escrito el mensaje del link en
        Palmstreet. Mientras, «Generar guía» copia la dirección para el «Relleno inteligente» de J&T y «Mandar link» copia el mensaje.
      </span>
    </p>
  );
}

// ─── Formulario abierto + pendientes ───────────────────────────────────────

function OpenFormCard() {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? "/envio" : `${window.location.origin}/envio`;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 sm:flex-row sm:items-center">
      <span className="flex-1">
        <b>Link para todos:</b> {url} — ponen su usuario, teléfono y colonia y se junta con la dirección de su pedido. Otra
        dirección o un teléfono distinto te llegan a revisar.
      </span>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}
        className="flex shrink-0 items-center gap-1.5 self-start rounded-lg bg-white px-3 py-1.5 font-bold ring-1 ring-sky-200"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <ClipboardCopy className="h-3.5 w-3.5" />} Copiar
      </button>
    </div>
  );
}

function DraftsCard({ drafts, buyers, onDone, flash }: { drafts: Draft[]; buyers: Buyer[]; onDone: () => void; flash: (t: string) => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-violet-200 bg-violet-50 p-3">
      <span className="text-sm font-black text-violet-950">Por confirmar ({drafts.length})</span>
      <span className="text-xs text-violet-900">
        Llenaron el link para todos pero aún no escriben su código en el chat. Si te lo mandaron por mensaje, confírmala tú.
      </span>
      <ul className="flex flex-col gap-2">
        {drafts.map((draft) => (
          <DraftRow key={draft.id} draft={draft} buyers={buyers} onDone={onDone} flash={flash} />
        ))}
      </ul>
    </div>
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
    <li className="flex flex-col gap-2 rounded-xl bg-white p-2.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col text-xs">
        <span className="font-bold text-slate-900">
          @{draft.claimedUsername} · código <code>{draft.code}</code>
        </span>
        {draft.address ? (
          <span className="truncate text-slate-500">
            {draft.address.recipientName} · {draft.address.colonia}, {draft.address.city} · C.P. {draft.address.postalCode}
          </span>
        ) : draft.extras ? (
          <span className="truncate text-slate-500">
            Solo teléfono y colonia ({draft.extras.colonia}) · usa su dirección de Palmstreet
          </span>
        ) : null}
      </div>
      <select value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 rounded-lg border border-slate-200 px-2 text-xs">
        <option value="">{draft.claimedUsername ? `@${draft.claimedUsername} (como lo escribió)` : "Elige comprador"}</option>
        {buyers.map((b) => (
          <option key={b.buyerKey} value={b.buyerKey}>
            @{b.username}
          </option>
        ))}
      </select>
      <div className="flex gap-1.5">
        <button type="button" disabled={busy} onClick={confirm} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60">
          Confirmar
        </button>
        <button type="button" onClick={discard} title="Descartar" className="rounded-lg p-1.5 text-slate-400 ring-1 ring-slate-200 hover:text-rose-600">
          <X className="h-4 w-4" />
        </button>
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
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogTitle>Dirección de @{buyer?.username}</DialogTitle>
        <AddressFields value={draft} onChange={setDraft} errors={errors} compact />
        {error ? <p className="rounded-xl bg-rose-50 p-2 text-sm text-rose-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Ajustes de la guía ────────────────────────────────────────────────────

function SettingsCard({
  settings,
  onSaved,
  flash,
}: {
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
  }, [settings]);

  const save = async () => {
    setBusy(true);
    const res = await api({ op: "settings", defaults, presets });
    setBusy(false);
    flash(res.ok ? "Ajustes guardados" : res.error ?? "No se pudo guardar");
    if (res.ok) onSaved();
  };
  const setPreset = (i: number, patch: Partial<ParcelPreset>) => setPresets((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const input = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs";

  return (
    <details className="group rounded-2xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3">
        <span className="flex flex-col">
          <span className="text-sm font-black text-slate-900">Ajustes de la guía</span>
          <span className="text-xs text-slate-500">
            {defaults.itemType} · «{defaults.content}» · {defaults.payment} · {defaults.service} · seguro {defaults.insured}
          </span>
        </span>
        <ChevronDown className="h-5 w-5 text-slate-400 transition group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-4 border-t border-slate-100 p-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Tipo de artículo
            <select value={defaults.itemType} onChange={(e) => setDefaults({ ...defaults, itemType: e.target.value })} className={input}>
              {J_T_ITEM_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Contenido (máx. 20)
            <input value={defaults.content} maxLength={20} onChange={(e) => setDefaults({ ...defaults, content: e.target.value })} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Tipo de cobro
            <select value={defaults.payment} onChange={(e) => setDefaults({ ...defaults, payment: e.target.value })} className={input}>
              <option>PP_PM</option>
              <option>PP_CASH</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Tipo de servicio
            <input value={defaults.service} onChange={(e) => setDefaults({ ...defaults, service: e.target.value })} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Seguro
            <select value={defaults.insured} onChange={(e) => setDefaults({ ...defaults, insured: e.target.value === "Sí" ? "Sí" : "No" })} className={input}>
              <option>No</option>
              <option>Sí</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Observaciones
            <input value={defaults.remarks} maxLength={256} onChange={(e) => setDefaults({ ...defaults, remarks: e.target.value })} className={input} />
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Tamaños de paquete</span>
          {presets.map((p, i) => (
            <div key={i} className="grid grid-cols-[1.6fr_repeat(4,1fr)_auto] items-center gap-1.5">
              <input value={p.label} onChange={(e) => setPreset(i, { label: e.target.value })} className={input} placeholder="Nombre" />
              <input type="number" step="0.1" value={p.weightKg} onChange={(e) => setPreset(i, { weightKg: Number(e.target.value) })} className={input} title="Peso (kg)" />
              <input type="number" value={p.lengthCm} onChange={(e) => setPreset(i, { lengthCm: Number(e.target.value) })} className={input} title="Largo (cm)" />
              <input type="number" value={p.widthCm} onChange={(e) => setPreset(i, { widthCm: Number(e.target.value) })} className={input} title="Ancho (cm)" />
              <input type="number" value={p.heightCm} onChange={(e) => setPreset(i, { heightCm: Number(e.target.value) })} className={input} title="Alto (cm)" />
              <button type="button" onClick={() => setPresets((list) => list.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600" title="Quitar">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <span className="text-[11px] text-slate-400">Nombre · peso (kg) · largo · ancho · alto (cm)</span>
          <button
            type="button"
            onClick={() => setPresets((list) => [...list, { key: `tam-${Date.now()}`, label: "Nuevo tamaño", weightKg: 1, lengthCm: 20, widthCm: 15, heightCm: 5 }])}
            className="self-start text-xs font-bold text-sky-700 hover:underline"
          >
            + Agregar tamaño
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <a href={JT_ORDER_URL} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800">
            <ExternalLink className="h-3.5 w-3.5" /> Abrir J&T
          </a>
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar ajustes
          </button>
        </div>
      </div>
    </details>
  );
}
