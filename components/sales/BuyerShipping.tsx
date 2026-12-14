"use client";

import { useState } from "react";
import { AlertTriangle, Check, ClipboardCopy, Link2, Loader2, MapPin, Pencil, Send, Truck } from "lucide-react";
import type { ParcelPreset } from "@/lib/shipping/address";
import { addressText } from "@/lib/shipping/address";
import type { Sale, SaleBuyer } from "@/lib/sales/center";
import { EditAddressDialog } from "@/components/shipping/ShippingTab";
import {
  extensionCanMessage,
  extensionReady,
  JT_ORDER_URL,
  sendGuideToExtension,
  sendPalmstreetMessage,
} from "@/components/shipping/extensionBridge";

/**
 * Envío de un comprador dentro de Pedidos: su dirección (o qué falta), «Mandar
 * link», «Generar guía» con TODO lo que tiene sin enviar (una caja) y el número de
 * guía, que deja esas ventas enviadas. La guía la confirma el dueño en J&T
 * («Realizar pedido» nunca se aprieta solo).
 */

async function post(url: string, body: Record<string, unknown>) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.ok === false) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

const VERIFIED: Record<string, string> = { link: "la dio por su link", chat: "confirmada en el chat", owner: "escrita por ti" };

export default function BuyerShipping({
  buyer,
  unshipped,
  presets,
  ext,
  onChanged,
}: {
  buyer: SaleBuyer;
  /** Todas sus ventas sin enviar (sin importar el filtro de la lista). */
  unshipped: Sale[];
  presets: ParcelPreset[];
  ext: string | null;
  onChanged: () => void;
}) {
  const info = buyer.shipping;
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [presetKey, setPresetKey] = useState(presets[0]?.key ?? "");
  const [tracking, setTracking] = useState("");
  const [editing, setEditing] = useState(false);

  if (!info) return null;
  const shipment = info.shipment;
  if (!unshipped.length && !shipment && info.state !== "review") return null;

  const ps = info.palmstreet;
  const unpacked = unshipped.filter((sale) => !sale.packedAt).length;
  const say = (tone: "ok" | "warn", text: string) => setNotice({ tone, text });

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
    } catch (error) {
      say("warn", (error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const sendLink = () =>
    run("link", async () => {
      if (!ps) return;
      const { message } = (await post("/api/admin/shipping", { op: "link", username: ps.username, userId: ps.userId })) as { message: string };
      const sent = ps.userId && extensionCanMessage(ext) ? await sendPalmstreetMessage({ userId: ps.userId, username: ps.username, text: message }) : false;
      if (sent) say("ok", "Se abrió su chat de Palmstreet con el mensaje escrito: revísalo y presiona Enter.");
      else {
        await navigator.clipboard.writeText(message).catch(() => null);
        say("ok", "Mensaje con su link copiado: pégalo en su chat de Palmstreet (el link anterior ya no sirve).");
      }
    });

  const acceptReview = () =>
    run("review", async () => {
      if (!ps) return;
      await post("/api/admin/shipping", { op: "review_ok", buyerKey: ps.buyerKey });
      onChanged();
    });

  const guide = () =>
    run("guide", async () => {
      const summary = unshipped.map((sale) => `${sale.quantity > 1 ? `${sale.quantity}× ` : ""}${sale.title}`).join(" · ");
      const res = (await post("/api/admin/sales", {
        op: "guide",
        buyer: buyer.key,
        keys: unshipped.map((sale) => sale.key),
        presetKey,
        summary,
      })) as { payload: Parameters<typeof sendGuideToExtension>[0] };
      const sent = extensionReady(ext) ? await sendGuideToExtension(res.payload) : false;
      onChanged();
      if (sent) say("ok", "Abriendo J&T con todo escrito: revisa y da «Realizar pedido». Luego pega aquí el número de guía.");
      else {
        if (info.address) await navigator.clipboard.writeText(addressText(info.address)).catch(() => null);
        window.open(JT_ORDER_URL, "_blank", "noopener");
        say(
          "warn",
          "La extensión no respondió (¿tienes la 0.8.0?). Copié la dirección: en J&T usa «Relleno inteligente de direcciones» y pégala."
        );
      }
    });

  const saveTracking = () =>
    run("tracking", async () => {
      if (!shipment) return;
      await post("/api/admin/sales", { op: "tracking", shipmentId: shipment.id, tracking });
      setTracking("");
      onChanged();
    });

  const a = info.address;
  const tone =
    info.state === "ready" ? "bg-emerald-50/70 ring-emerald-100" : info.state === "web" ? "bg-slate-50 ring-slate-100" : "bg-amber-50 ring-amber-100";

  return (
    <div className={`mx-4 mb-3 flex flex-col gap-2 rounded-2xl p-3 text-sm ring-1 ${tone}`}>
      {/* Dirección */}
      <div className="flex items-start gap-2">
        <MapPin className={`mt-0.5 h-4 w-4 shrink-0 ${info.state === "ready" ? "text-emerald-600" : "text-amber-600"}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {info.state === "ready" && a ? (
            <>
              <span className="truncate font-semibold text-slate-900">
                {a.recipientName} · {a.phone.replace(/^(\d{2})(\d{4})(\d{4})$/, "$1 $2 $3")}
              </span>
              <span className="line-clamp-2 text-xs text-slate-600">
                {[a.street, a.interior ? `Int. ${a.interior}` : "", a.colonia, `${a.city}, ${a.state}`, a.postalCode].filter(Boolean).join(", ")}
              </span>
              <span className="text-[11px] text-slate-400">Dirección {VERIFIED[a.verifiedBy] ?? ""}</span>
            </>
          ) : info.state === "review" ? (
            <>
              <span className="font-semibold text-amber-900">Cambió su dirección por el link: revísala antes de la guía</span>
              {a ? (
                <span className="text-xs text-amber-900">
                  <b>Nueva:</b> {[a.street, a.colonia, `${a.city}, ${a.state}`, a.postalCode].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {info.previous ? (
                <span className="text-xs text-amber-800/80">
                  <b>Antes:</b> {[info.previous.street, info.previous.colonia, `${info.previous.city}, ${info.previous.state}`].filter(Boolean).join(", ")}
                </span>
              ) : null}
            </>
          ) : info.state === "extras" ? (
            <>
              <span className="font-semibold text-amber-900">Falta su teléfono y colonia</span>
              <span className="text-xs text-amber-800">
                Tenemos la dirección de su pedido en Palmstreet{info.base ? ` (${info.base.city}, ${info.base.state})` : ""}: mándale su link.
              </span>
            </>
          ) : info.state === "missing" ? (
            <>
              <span className="font-semibold text-amber-900">Sin dirección</span>
              <span className="text-xs text-amber-800">Mándale su link o escríbela tú si ya te la pasó.</span>
            </>
          ) : (
            <span className="text-xs text-slate-500">Compró por la carpeta: escribe su dirección en J&T y marca enviado.</span>
          )}
        </div>
        {ps && info.state !== "web" ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title={a ? "Editar dirección" : "Escribirla yo"}
            aria-label={a ? "Editar dirección" : "Escribirla yo"}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
          >
            <Pencil className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Qué hacer */}
      {info.state === "review" ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy === "review"}
            onClick={acceptReview}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-60"
          >
            {busy === "review" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Está bien, usarla
          </button>
          <button type="button" onClick={() => setEditing(true)} className="h-9 rounded-xl bg-white px-3 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
            Corregirla yo
          </button>
        </div>
      ) : info.state === "extras" || info.state === "missing" ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy === "link"}
            onClick={sendLink}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-60"
          >
            {busy === "link" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {ps?.userId && extensionCanMessage(ext) ? "Mandar link" : "Copiar mensaje con su link"}
          </button>
          <button type="button" onClick={() => setEditing(true)} className="h-9 rounded-xl bg-white px-3 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
            Escribirla yo
          </button>
        </div>
      ) : info.state === "ready" && unshipped.length ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={presetKey}
              onChange={(event) => setPresetKey(event.target.value)}
              title="Tamaño del paquete"
              className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-xs"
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
              className="flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-black text-white hover:bg-slate-700 disabled:opacity-60"
            >
              {busy === "guide" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
              {shipment ? "Abrir J&T otra vez" : "Generar guía"} · {unshipped.length}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500">
            {unpacked ? <span className="text-amber-700">{unpacked} sin empacar todavía</span> : <span>Todo empacado</span>}
            {a ? (
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(addressText(a)).then(() => say("ok", "Dirección copiada"))}
                className="flex items-center gap-1 hover:text-slate-800"
              >
                <ClipboardCopy className="h-3.5 w-3.5" /> Copiar dirección
              </button>
            ) : null}
            {ps ? (
              <button type="button" onClick={sendLink} className="flex items-center gap-1 hover:text-slate-800">
                <Link2 className="h-3.5 w-3.5" /> Link para que la cambie
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Guía abierta: el número la cierra y deja enviadas esas ventas */}
      {shipment ? (
        <form
          className="flex flex-col gap-1.5 rounded-xl bg-white p-2.5 ring-1 ring-slate-200"
          onSubmit={(event) => {
            event.preventDefault();
            if (tracking.trim()) saveTracking();
          }}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Guía abierta en J&T · {shipment.saleKeys.length} venta{shipment.saleKeys.length === 1 ? "" : "s"}
          </span>
          <div className="flex gap-2">
            <input
              value={tracking}
              onChange={(event) => setTracking(event.target.value)}
              placeholder="Pega el número de guía de J&T"
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs"
            />
            <button
              type="submit"
              disabled={busy === "tracking" || !tracking.trim()}
              className="flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white disabled:opacity-40"
            >
              {busy === "tracking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Enviado
            </button>
          </div>
        </form>
      ) : null}

      {notice ? (
        <p
          className={`flex items-start gap-2 rounded-xl px-2.5 py-2 text-xs ${
            notice.tone === "ok" ? "bg-white text-emerald-800 ring-1 ring-emerald-100" : "bg-white text-amber-900 ring-1 ring-amber-200"
          }`}
        >
          {notice.tone === "ok" ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {notice.text}
        </p>
      ) : null}

      <EditAddressDialog
        buyer={editing && ps ? { username: ps.username, userId: ps.userId, address: a } : null}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          say("ok", "Dirección guardada");
          onChanged();
        }}
      />
    </div>
  );
}
