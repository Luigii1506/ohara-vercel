"use client";

import { useState } from "react";
import { Check, ClipboardCopy, Link2, Loader2, MapPin, Pencil, Send, Truck } from "lucide-react";
import type { ParcelPreset } from "@/lib/shipping/address";
import { addressText } from "@/lib/shipping/address";
import type { Sale, SaleBuyer } from "@/lib/sales/center";
import { needsPacking } from "@/lib/sales/packing";
import { EditAddressDialog } from "@/components/shipping/ShippingTab";
import {
  StudioBanner,
  StudioButton,
  StudioIconButton,
  StudioInput,
  StudioSelect,
} from "@/components/studio/ui";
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
  onEditAddress,
}: {
  buyer: SaleBuyer;
  /** Todas sus ventas sin enviar (sin importar el filtro de la lista). */
  unshipped: Sale[];
  presets: ParcelPreset[];
  ext: string | null;
  onChanged: () => void;
  /** Si el padre provee un diálogo compartido, evita montar uno por tarjeta. */
  onEditAddress?: (target: { username: string; userId: string | null; address: NonNullable<SaleBuyer["shipping"]>["address"] }) => void;
}) {
  const info = buyer.shipping;
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [presetKey, setPresetKey] = useState(presets[0]?.key ?? "");
  const [tracking, setTracking] = useState("");
  const [editing, setEditing] = useState(false);

  if (!info || info.state === "web") return null;
  const shipment = info.shipment;
  if (!unshipped.length && !shipment && info.state !== "review") return null;

  const ps = info.palmstreet;
  const unpacked = unshipped.filter(needsPacking).length; // el stream no se empaca aquí
  // Jerarquía de acción única: mientras falte empacar, el botón primario es "Empacar" en el footer.
  const actionVariant = unpacked === 0 ? "primary" : "secondary";
  const openEdit = () => {
    if (!ps) return;
    if (onEditAddress) onEditAddress({ username: ps.username, userId: ps.userId, address: info.address });
    else setEditing(true);
  };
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
      if (sent)
        say(
          "ok",
          info.address
            ? "Abriendo J&T con todo escrito: revisa y da «Realizar pedido». Luego pega aquí el número de guía."
            : "Abriendo J&T con la dirección de Palmstreet: escribe su teléfono, revisa y da «Realizar pedido»."
        );
      else {
        const r = res.payload.receiver;
        const text = info.address
          ? addressText(info.address)
          : [r.receiverName, r.receiverDetailedAddress, r.receiverAreaName ? `Col. ${r.receiverAreaName}` : "", `${r.city}, ${r.state}`, `C.P. ${r.receiverPostalCode}`, r.receiverAlternateAddress]
              .filter(Boolean)
              .join("\n");
        await navigator.clipboard.writeText(text).catch(() => null);
        window.open(JT_ORDER_URL, "_blank", "noopener");
        say(
          "warn",
          "La extensión no respondió (¿tienes la 0.8.1?). Copié la dirección: en J&T usa «Relleno inteligente de direcciones» y pégala."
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
    info.state === "ready"
      ? "border-st-ok-line/80 bg-st-ok-soft/50"
      : "border-st-warn-line bg-st-warn-soft/60";

  return (
    <div className={`mx-4 mb-3 flex flex-col gap-2.5 rounded-xl border p-3 text-sm ${tone}`}>
      {/* Dirección */}
      <div className="flex items-start gap-2">
        <MapPin
          className={`mt-0.5 h-4 w-4 shrink-0 ${
            info.state === "ready" ? "text-st-ok-ink" : "text-st-warn-ink"
          }`}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {info.state === "ready" && a ? (
            <>
              <span className="truncate font-semibold text-st-ink">
                {a.recipientName} · {a.phone.replace(/^(\d{2})(\d{4})(\d{4})$/, "$1 $2 $3")}
              </span>
              <span className="line-clamp-2 text-xs text-st-subtle">
                {[a.street, a.interior ? `Int. ${a.interior}` : "", a.colonia, `${a.city}, ${a.state}`, a.postalCode].filter(Boolean).join(", ")}
              </span>
              <span className="text-[11px] text-st-subtle">Dirección {VERIFIED[a.verifiedBy] ?? ""}</span>
            </>
          ) : info.state === "review" ? (
            <>
              <span className="font-semibold text-st-warn-ink">Cambió su dirección por el link: revísala antes de la guía</span>
              {a ? (
                <span className="text-xs text-st-warn-ink">
                  <b>Nueva:</b> {[a.street, a.colonia, `${a.city}, ${a.state}`, a.postalCode].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {info.previous ? (
                <span className="text-xs text-st-warn-ink/80">
                  <b>Antes:</b> {[info.previous.street, info.previous.colonia, `${info.previous.city}, ${info.previous.state}`].filter(Boolean).join(", ")}
                </span>
              ) : null}
            </>
          ) : info.state === "extras" ? (
            <>
              <span className="font-semibold text-st-warn-ink">
                Dirección de Palmstreet{info.base ? ` · ${info.base.city}, ${info.base.state}` : ""}
              </span>
              <span className="text-xs text-st-warn-ink/90">
                Sin teléfono: la guía sale con esta dirección y el teléfono lo escribes tú en J&T. O mándale su link para que lo dé.
              </span>
            </>
          ) : (
            <>
              <span className="font-semibold text-st-warn-ink">Sin dirección</span>
              <span className="text-xs text-st-warn-ink/90">Mándale su link o escríbela tú si ya te la pasó.</span>
            </>
          )}
        </div>
        {ps ? (
          <StudioIconButton
            size="sm"
            variant="ghost"
            onClick={openEdit}
            title={a ? "Editar dirección" : "Escribirla yo"}
            aria-label={a ? "Editar dirección" : "Escribirla yo"}
          >
            <Pencil className="h-3.5 w-3.5" />
          </StudioIconButton>
        ) : null}
      </div>

      {/* Qué hacer */}
      {info.state === "review" ? (
        <div className="flex flex-wrap gap-2">
          <StudioButton size="sm" variant="primary" disabled={busy === "review"} onClick={acceptReview}>
            {busy === "review" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Está bien, usarla
          </StudioButton>
          <StudioButton size="sm" variant="secondary" onClick={openEdit}>
            Corregirla yo
          </StudioButton>
        </div>
      ) : info.state === "missing" || (info.state === "extras" && !unshipped.length) ? (
        <div className="flex flex-wrap gap-2">
          <StudioButton size="sm" variant={actionVariant} disabled={busy === "link"} onClick={sendLink}>
            {busy === "link" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {ps?.userId && extensionCanMessage(ext) ? "Mandar link" : "Copiar mensaje con su link"}
          </StudioButton>
          <StudioButton size="sm" variant="secondary" onClick={openEdit}>
            Escribirla yo
          </StudioButton>
        </div>
      ) : (info.state === "ready" || info.state === "extras") && unshipped.length ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StudioSelect
              controlSize="sm"
              value={presetKey}
              onChange={(event) => setPresetKey(event.target.value)}
              title="Tamaño del paquete"
              className="min-w-0 flex-1"
            >
              {presets.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} · {p.weightKg} kg · {p.lengthCm}×{p.widthCm}×{p.heightCm}
                </option>
              ))}
            </StudioSelect>
            <StudioButton size="sm" variant={shipment ? "secondary" : actionVariant} disabled={busy === "guide"} onClick={guide}>
              {busy === "guide" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
              {shipment ? "Abrir J&T otra vez" : "Generar guía"} · {unshipped.length}
            </StudioButton>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-st-subtle">
            {unpacked ? <span className="font-semibold text-st-warn-ink">{unpacked} sin empacar todavía</span> : <span>Todo empacado</span>}
            {a ? (
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(addressText(a)).then(() => say("ok", "Dirección copiada"))}
                className="flex items-center gap-1 hover:text-st-ink"
              >
                <ClipboardCopy className="h-3.5 w-3.5" /> Copiar dirección
              </button>
            ) : null}
            {ps ? (
              <button type="button" onClick={sendLink} className="flex items-center gap-1 hover:text-st-ink">
                <Link2 className="h-3.5 w-3.5" /> {a ? "Link para que la cambie" : "Mandar link para su teléfono"}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Guía abierta: el número la cierra y deja enviadas esas ventas */}
      {shipment ? (
        <form
          className="flex flex-col gap-1.5 rounded-lg border border-st-border bg-st-surface p-2.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (tracking.trim()) saveTracking();
          }}
        >
          <span className="text-[11px] font-medium text-st-subtle">
            Guía abierta en J&T · {shipment.saleKeys.length} venta{shipment.saleKeys.length === 1 ? "" : "s"}
          </span>
          <div className="flex gap-2">
            <StudioInput
              controlSize="sm"
              value={tracking}
              onChange={(event) => setTracking(event.target.value)}
              placeholder="Pega el número de guía de J&T"
              className="min-w-0 flex-1 font-mono"
            />
            <StudioButton type="submit" size="sm" variant="primary" disabled={busy === "tracking" || !tracking.trim()}>
              {busy === "tracking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Enviado
            </StudioButton>
          </div>
        </form>
      ) : null}

      {notice ? (
        <StudioBanner tone={notice.tone === "ok" ? "success" : "warning"} onDismiss={() => setNotice(null)}>
          {notice.text}
        </StudioBanner>
      ) : null}

      {!onEditAddress ? (
        <EditAddressDialog
          buyer={editing && ps ? { username: ps.username, userId: ps.userId, address: a } : null}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            say("ok", "Dirección guardada");
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
