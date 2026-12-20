"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Copy, Eye, Loader2, MessageCircle, Pencil, RefreshCw, UserRound } from "lucide-react";
import type { ConfirmRow } from "@/lib/shipping/confirmQueue";
import type { AddressInput } from "@/lib/shipping/address";
import { customerHref } from "@/lib/customers/links";
import { Avatar } from "@/components/live-stream/ui";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioIconButton,
  StudioSearchInput,
} from "@/components/studio/ui";
import { extensionCanMessage, sendPalmstreetMessage } from "./extensionBridge";

/**
 * «Por confirmar»: compradores con algo por enviar a los que les falta la
 * dirección completa (o la cambiaron por link y hay que revisarla). «Mandar link»
 * abre su chat de Palmstreet con el mensaje ESCRITO (tú presionas Enter);
 * «Copiar» lo deja en el portapapeles. Cada link nuevo anula el anterior.
 */

const FIELD_LABEL: Partial<Record<keyof AddressInput, string>> = {
  recipientName: "Recibe",
  phone: "Teléfono",
  street: "Calle",
  interior: "Interior",
  colonia: "Colonia",
  city: "Ciudad",
  state: "Estado",
  postalCode: "C.P.",
  references: "Referencias",
  email: "Correo",
};

const ago = (iso: string | null) => {
  if (!iso) return null;
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 60) return `hace ${Math.max(1, mins)} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
};

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/shipping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

export default function ConfirmQueueCard({
  ext,
  flash,
  refreshKey = 0,
  onSynced,
  onEditAddress,
}: {
  ext: string | null;
  flash: (text: string) => void;
  refreshKey?: number;
  onSynced?: () => void;
  onEditAddress?: (row: ConfirmRow) => void;
}) {
  const [rows, setRows] = useState<ConfirmRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/shipping?view=confirm", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setRows(json.rows);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleChanged = () => {
    load();
    onSynced?.();
  };

  const list = rows ?? [];
  const reviews = list.filter((r) => r.status === "review").length;
  const q = query.trim().replace(/^@+/, "").toLowerCase();
  const filtered = q
    ? list.filter((r) => r.name.toLowerCase().includes(q) || r.username.toLowerCase().includes(q))
    : list;
  const visible = showAll ? filtered : filtered.slice(0, 8);

  return (
    <StudioCard className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 flex-col text-left">
          <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-st-ink">
            Por confirmar dirección
            <StudioBadge tone="neutral">{rows ? list.length : "…"}</StudioBadge>
            {reviews ? <StudioBadge tone="warning">{reviews} por revisar</StudioBadge> : null}
            <ChevronDown className={`h-4 w-4 text-st-subtle transition ${open ? "rotate-180" : ""}`} />
          </span>
          <span className="mt-0.5 text-xs text-st-subtle">
            Mándales su link para confirmar datos o escribe su dirección directo.
          </span>
        </button>
        <StudioIconButton size="sm" variant="secondary" onClick={load} title="Actualizar" aria-label="Actualizar">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </StudioIconButton>
      </div>

      {open ? (
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          {rows && !list.length ? (
            <StudioBanner tone="success">Todos los que esperan envío ya tienen su dirección.</StudioBanner>
          ) : null}
          {list.length > 5 ? (
            <StudioSearchInput
              controlSize="sm"
              value={query}
              onChange={setQuery}
              onClear={() => setQuery("")}
              placeholder="Buscar comprador o @usuario…"
            />
          ) : null}
          <ul className="flex flex-col divide-y divide-st-border-soft">
            {visible.map((row) => (
              <ConfirmItem
                key={row.buyerKey}
                row={row}
                canMessage={extensionCanMessage(ext)}
                flash={flash}
                onChanged={handleChanged}
                onEditAddress={onEditAddress}
              />
            ))}
          </ul>
          {filtered.length > visible.length ? (
            <StudioButton size="sm" variant="ghost" onClick={() => setShowAll(true)} className="self-center">
              Ver los {filtered.length}
            </StudioButton>
          ) : null}
        </>
      ) : null}
    </StudioCard>
  );
}

function ConfirmItem({
  row,
  canMessage,
  flash,
  onChanged,
  onEditAddress,
}: {
  row: ConfirmRow;
  canMessage: boolean;
  flash: (text: string) => void;
  onChanged: () => void;
  onEditAddress?: (row: ConfirmRow) => void;
}) {
  const [busy, setBusy] = useState<"send" | "copy" | "review" | null>(null);

  const newLink = () => post({ op: "link", username: row.username, userId: row.userId }) as Promise<{ url: string; message: string }>;

  const send = async () => {
    setBusy("send");
    try {
      const { message } = await newLink();
      const ok = row.userId ? await sendPalmstreetMessage({ userId: row.userId, username: row.username, text: message }) : false;
      if (ok) flash("Se abrió su chat con el mensaje escrito: revísalo y presiona Enter");
      else {
        await navigator.clipboard.writeText(message).catch(() => null);
        flash("No respondió la extensión: el mensaje quedó copiado");
      }
      onChanged();
    } catch (e) {
      flash((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    setBusy("copy");
    try {
      const { message } = await newLink();
      await navigator.clipboard.writeText(message);
      flash("Mensaje copiado (el link anterior ya no sirve)");
      onChanged();
    } catch (e) {
      flash((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const reviewed = async () => {
    setBusy("review");
    try {
      await post({ op: "review_ok", buyerKey: row.buyerKey });
      flash("Listo: la nueva dirección ya se puede usar");
      onChanged();
    } catch (e) {
      flash((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const changed = row.review?.previous
    ? (Object.keys(FIELD_LABEL) as (keyof AddressInput)[]).filter(
        (key) => String(row.review!.previous![key] ?? "").trim() !== String(row.review!.current[key] ?? "").trim()
      )
    : [];

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start gap-2.5">
        <Avatar name={row.name} url={row.avatarUrl} size={36} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <b className="truncate text-sm font-semibold text-st-ink">{row.name}</b>
            {row.customerId ? (
              <Link href={customerHref(row.customerId)} title="Ficha del cliente" className="shrink-0 text-st-subtle hover:text-st-text">
                <UserRound className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </span>
          <span className="truncate text-xs text-st-subtle">
            @{row.username}
            {row.toShip ? ` · ${row.toShip} por enviar` : row.palmstreet ? ` · ${row.palmstreet.pendingOrders} en Ready to ship` : ""}
          </span>
          <span className="flex flex-wrap gap-1 pt-0.5">
            {row.status === "review" ? (
              <StudioBadge tone="warning">
                <AlertTriangle className="h-3 w-3" /> Cambió su dirección {ago(row.review?.changedAt ?? null)}
              </StudioBadge>
            ) : row.status === "palmstreet" ? (
              <StudioBadge tone="info">
                Palmstreet: {row.palmstreet?.city}, {row.palmstreet?.state} · falta{" "}
                {row.palmstreet?.missing.map((m) => (m === "phone" ? "teléfono" : "colonia")).join(" y ")}
              </StudioBadge>
            ) : (
              <StudioBadge tone="neutral">Sin dirección</StudioBadge>
            )}
            {row.extrasAt ? (
              <StudioBadge tone="success">
                <Check className="h-3 w-3" /> Dio su teléfono {ago(row.extrasAt)} · falta su dirección de Palmstreet
              </StudioBadge>
            ) : null}
            {row.link ? (
              <StudioBadge tone="neutral">
                <Eye className="h-3 w-3" />
                {row.link.used ? "Link usado" : row.link.alive ? "Link" : "Link vencido"} {ago(row.link.createdAt)} ·{" "}
                {row.link.openCount ? `abierto ${row.link.openCount}×` : "sin abrir"}
              </StudioBadge>
            ) : null}
          </span>
        </div>
      </div>

      {row.status === "review" && row.review ? (
        <div className="ml-11 flex flex-col gap-2 rounded-lg border border-st-warn-line bg-st-warn-soft/70 p-2.5 text-xs text-st-warn-ink">
          <span className="font-semibold">Antes de hacer otra guía, revisa que el cambio sea suyo:</span>
          {changed.length ? (
            <ul className="flex flex-col gap-1">
              {changed.map((key) => (
                <li key={key} className="flex flex-col">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-st-warn-ink">{FIELD_LABEL[key]}</span>
                  <span className="text-st-warn-ink/60 line-through">{String(row.review!.previous![key] ?? "—") || "—"}</span>
                  <span className="font-semibold">{String(row.review!.current[key] ?? "—") || "—"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span>No hay dirección anterior para comparar.</span>
          )}
          <div className="flex flex-wrap gap-1.5">
            <StudioButton size="sm" variant="secondary" onClick={reviewed} disabled={busy !== null}>
              {busy === "review" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Está bien, usarla
            </StudioButton>
            {onEditAddress ? (
              <StudioButton size="sm" variant="secondary" onClick={() => onEditAddress(row)}>
                <Pencil className="h-3.5 w-3.5" /> Corregir
              </StudioButton>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="ml-11 flex flex-wrap gap-1.5">
          {row.userId ? (
            <StudioButton size="sm" variant="secondary" onClick={canMessage ? send : copy} disabled={busy !== null}>
              {busy === "send" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
              {row.link?.alive ? "Mandar otro link" : "Mandar link"}
            </StudioButton>
          ) : null}
          <StudioButton size="sm" variant="secondary" onClick={copy} disabled={busy !== null}>
            {busy === "copy" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
            Copiar mensaje
          </StudioButton>
          {onEditAddress ? (
            <StudioButton size="sm" variant="ghost" onClick={() => onEditAddress(row)}>
              <Pencil className="h-3.5 w-3.5" /> Escribirla yo
            </StudioButton>
          ) : null}
        </div>
      )}
    </li>
  );
}
