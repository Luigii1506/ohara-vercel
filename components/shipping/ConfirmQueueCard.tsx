"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Copy, Eye, Loader2, MessageCircle, RefreshCw, UserRound } from "lucide-react";
import type { ConfirmRow } from "@/lib/shipping/confirmQueue";
import type { AddressInput } from "@/lib/shipping/address";
import { customerHref } from "@/lib/customers/links";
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

export default function ConfirmQueueCard({ ext, flash }: { ext: string | null; flash: (text: string) => void }) {
  const [rows, setRows] = useState<ConfirmRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(true);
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
  }, [load]);

  const list = rows ?? [];
  const reviews = list.filter((r) => r.status === "review").length;
  const visible = showAll ? list : list.slice(0, 8);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 flex-col text-left">
          <span className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            Por confirmar dirección
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-600">{rows ? list.length : "…"}</span>
            {reviews ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{reviews} por revisar</span>
            ) : null}
            <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
          </span>
          <span className="text-xs text-slate-500">
            Mándales su link: ven sus datos tapados, los confirman y agregan su teléfono.
          </span>
        </button>
        <button type="button" onClick={load} title="Actualizar" className="rounded-full p-1.5 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {open ? (
        <>
          {error ? <p className="rounded-xl bg-rose-50 p-2 text-xs text-rose-700">{error}</p> : null}
          {rows && !list.length ? (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
              <Check className="h-4 w-4" /> Todos los que esperan envío ya tienen su dirección.
            </p>
          ) : null}
          {!extensionCanMessage(ext) && list.some((r) => r.userId) ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Con la extensión 0.7.0, «Mandar link» abre su chat de Palmstreet con el mensaje ya escrito. Mientras, usa «Copiar».
            </p>
          ) : null}
          <ul className="flex flex-col divide-y divide-slate-100">
            {visible.map((row) => (
              <ConfirmItem key={row.buyerKey} row={row} canMessage={extensionCanMessage(ext)} flash={flash} onChanged={load} />
            ))}
          </ul>
          {list.length > visible.length ? (
            <button type="button" onClick={() => setShowAll(true)} className="self-center text-xs font-bold text-sky-700 hover:underline">
              Ver los {list.length}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ConfirmItem({
  row,
  canMessage,
  flash,
  onChanged,
}: {
  row: ConfirmRow;
  canMessage: boolean;
  flash: (text: string) => void;
  onChanged: () => void;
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
    <li className="flex flex-col gap-2 py-2.5">
      <div className="flex items-start gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-sm font-black text-slate-500">
          {row.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            row.name.charAt(0).toUpperCase()
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <b className="truncate text-sm text-slate-900">{row.name}</b>
            {row.customerId ? (
              <Link href={customerHref(row.customerId)} title="Ficha del cliente" className="shrink-0 text-slate-400 hover:text-slate-700">
                <UserRound className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </span>
          <span className="truncate text-xs text-slate-500">
            @{row.username}
            {row.toShip ? ` · ${row.toShip} por enviar` : row.palmstreet ? ` · ${row.palmstreet.pendingOrders} en Ready to ship` : ""}
          </span>
          <span className="flex flex-wrap gap-1 pt-0.5">
            {row.status === "review" ? (
              <Chip tone="amber">
                <AlertTriangle className="h-3 w-3" /> Cambió su dirección {ago(row.review?.changedAt ?? null)}
              </Chip>
            ) : row.status === "palmstreet" ? (
              <Chip tone="sky">
                Palmstreet: {row.palmstreet?.city}, {row.palmstreet?.state} · falta{" "}
                {row.palmstreet?.missing.map((m) => (m === "phone" ? "teléfono" : "colonia")).join(" y ")}
              </Chip>
            ) : (
              <Chip tone="slate">Sin dirección</Chip>
            )}
            {row.extrasAt ? (
              <Chip tone="emerald">
                <Check className="h-3 w-3" /> Dio su teléfono {ago(row.extrasAt)} · falta su dirección de Palmstreet
              </Chip>
            ) : null}
            {row.link ? (
              <Chip tone={row.link.alive ? "slate" : "muted"}>
                <Eye className="h-3 w-3" />
                {row.link.used ? "Link usado" : row.link.alive ? "Link" : "Link vencido"} {ago(row.link.createdAt)} ·{" "}
                {row.link.openCount ? `abierto ${row.link.openCount}×` : "sin abrir"}
              </Chip>
            ) : null}
          </span>
        </div>
      </div>

      {row.status === "review" && row.review ? (
        <div className="ml-11 flex flex-col gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-950 ring-1 ring-amber-200">
          <span className="font-bold">Antes de hacer otra guía, revisa que el cambio sea suyo:</span>
          {changed.length ? (
            <ul className="flex flex-col gap-1">
              {changed.map((key) => (
                <li key={key} className="flex flex-col">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">{FIELD_LABEL[key]}</span>
                  <span className="text-amber-900/60 line-through">{String(row.review!.previous![key] ?? "—") || "—"}</span>
                  <span className="font-semibold">{String(row.review!.current[key] ?? "—") || "—"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span>No hay dirección anterior para comparar.</span>
          )}
          <button
            type="button"
            onClick={reviewed}
            disabled={busy !== null}
            className="flex h-8 items-center justify-center gap-1.5 self-start rounded-full bg-amber-900 px-3 font-bold text-white disabled:opacity-60"
          >
            {busy === "review" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Está bien, usarla
          </button>
        </div>
      ) : (
        <div className="ml-11 flex gap-1.5">
          {row.userId ? (
            <button
              type="button"
              onClick={canMessage ? send : copy}
              disabled={busy !== null}
              className="flex h-8 items-center gap-1.5 rounded-full bg-slate-900 px-3 text-xs font-bold text-white disabled:opacity-60"
            >
              {busy === "send" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
              {row.link?.alive ? "Mandar otro link" : "Mandar link"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={copy}
            disabled={busy !== null}
            className="flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-slate-700 ring-1 ring-slate-200 disabled:opacity-60"
          >
            {busy === "copy" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />} Copiar mensaje
          </button>
        </div>
      )}
    </li>
  );
}

function Chip({ tone, children }: { tone: "amber" | "sky" | "slate" | "muted" | "emerald"; children: React.ReactNode }) {
  const cls = {
    amber: "bg-amber-100 text-amber-900",
    sky: "bg-sky-50 text-sky-800",
    slate: "bg-slate-100 text-slate-600",
    muted: "bg-slate-50 text-slate-400",
    emerald: "bg-emerald-50 text-emerald-800",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
}
