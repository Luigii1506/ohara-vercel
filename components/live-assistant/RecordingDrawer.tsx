"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Film, Loader2, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import RecordingPlayer, { DownloadButton } from "@/components/live-stream/RecordingPlayer";
import { isPlayable, PART_SEC, type RecordingView } from "@/lib/live-stream/recordingTime";
import { formatLongDay, formatTime, inputClass, type LiveItem } from "./shared";

/**
 * Repetición de un live: el video completo, cada orden con su apertura de
 * sobre (un clic y salta) y cómo bajarlo. Si aún no tenemos el link, se pega
 * el de «Ver repetición» de Palmstreet.
 */

type OrderRow = {
  id: number;
  username: string;
  avatarUrl: string | null;
  productName: string;
  quantity: number;
  orderNumber: string | null;
  createdAt: string;
  openedAt: string | null;
  purchaseSec: number | null;
  openFromSec: number | null;
  openToSec: number | null;
};
type Data = { recording: RecordingView | null; orders: OrderRow[] };

const clockOf = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}`;
};

/** El live completo en partes de 20 min (mp4 normal, se prepara al tocar). */
function FullLiveParts({ liveId, durationSec, day }: { liveId: string; durationSec: number | null; day: string }) {
  if (!durationSec) return null;
  const parts = Math.ceil(durationSec / PART_SEC);
  return (
    <details className="group rounded-xl ring-1 ring-slate-200">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-slate-700">
        <span>Descargar el live completo ({parts} partes de 20 min, mp4)</span>
        <span className="text-slate-400 transition group-open:rotate-180">▾</span>
      </summary>
      <div className="grid grid-cols-2 gap-1.5 px-2 pb-2">
        {Array.from({ length: parts }, (_, i) => {
          const from = i * PART_SEC;
          const to = Math.min(durationSec, from + PART_SEC);
          return (
            <DownloadButton
              key={i}
              liveId={liveId}
              from={from}
              to={Math.ceil(to)}
              name={`ohara-live-${day}-parte-${i + 1}`}
              label={`Parte ${i + 1} · ${clockOf(from)}–${clockOf(to)}`}
            />
          );
        })}
      </div>
    </details>
  );
}

/** Estado del respaldo en R2 (Palmstreet la borra a los ~71 días). */
function archiveLabel(recording: RecordingView) {
  if (recording.archived) return "✓ Respaldada en Ohara (no caduca)";
  if (recording.archive.error) return `⚠️ ${recording.archive.error}`;
  const until = recording.expiresAt ? `; Palmstreet la borra aprox. el ${formatLongDay(recording.expiresAt)}` : "";
  if (recording.archive.total && recording.archive.done) {
    return `Respaldando… ${Math.round((recording.archive.done / recording.archive.total) * 100)}%${until}`;
  }
  return `Se respalda sola ~30 min después del live${until}`;
}

export default function RecordingDrawer({ live, isOpen, onClose }: { live: LiveItem; isOpen: boolean; onClose: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [saving, setSaving] = useState(false);
  const [jumpTo, setJumpTo] = useState<{ sec: number; n: number } | null>(null);
  const [selected, setSelected] = useState<OrderRow | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/live-recordings?liveId=${encodeURIComponent(live.liveId)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      setData(json as Data);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [live.liveId]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/live-recordings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      if (json.recording?.liveId && json.recording.liveId !== live.liveId) {
        throw new Error("Guardado, pero ese link es de otro live.");
      }
      setLink("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const recording = data?.recording ?? null;
  const day = new Date(live.startedAt).toISOString().slice(0, 10);
  const playerRef = useRef<HTMLDivElement>(null);
  // En celular el video queda arriba de la lista: subir a verlo.
  const jump = (sec: number) => {
    setJumpTo((prev) => ({ sec, n: (prev?.n ?? 0) + 1 }));
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-4xl" maxHeight="94vh" fullScreenMobile>
      <div className="flex max-h-[calc(94dvh-2rem)] flex-col md:max-h-[calc(90vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <header className="flex items-start gap-3 border-b border-slate-100 px-4 pb-3 pt-1 sm:px-5">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Film className="h-5 w-5 text-violet-600" /> Repetición del live
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {formatLongDay(live.startedAt)} · {formatTime(live.startedAt)} – {formatTime(live.endedAt)}
              {recording ? ` · ${archiveLabel(recording)}` : ""}
            </span>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {error ? <p className="mb-3 rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
          {!data ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : !recording ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-slate-600">
                Aún no tenemos el video de este live. Con la extensión 0.5.0 llega solo al abrir el portal de Palmstreet
                (Seller Hub). También puedes pegar aquí el link de <b>Show performance → Ver repetición</b>:
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://media.palmstreet.com/live/recordings/…m3u8" className={inputClass} />
                <button
                  type="button"
                  onClick={save}
                  disabled={saving || !link.trim()}
                  className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Guardar link
                </button>
              </div>
            </div>
          ) : !isPlayable(recording) ? (
            <p className="text-sm text-slate-500">La repetición ya caducó en Palmstreet.</p>
          ) : (
            <div className="flex flex-col gap-4 md:flex-row md:items-start">
              <div ref={playerRef} className="flex scroll-mt-2 flex-col gap-3 md:w-[360px] md:shrink-0">
                <RecordingPlayer
                  liveId={live.liveId}
                  url={recording.playUrl}
                  fileBase={selected ? `ohara-${selected.username}-${selected.orderNumber ?? selected.id}` : `ohara-live-${day}`}
                  autoPlay={false}
                  jumpTo={jumpTo}
                  marks={
                    selected?.openFromSec != null && selected.openToSec != null
                      ? [
                          { label: "Inicio", sec: selected.openFromSec },
                          { label: "Despacho", sec: Math.max(0, selected.openToSec - 15) },
                        ]
                      : []
                  }
                  clip={
                    selected?.openFromSec != null && selected.openToSec != null
                      ? { from: selected.openFromSec, to: selected.openToSec, label: `el clip de @${selected.username}` }
                      : null
                  }
                />
                <FullLiveParts liveId={live.liveId} durationSec={recording.durationSec} day={day} />
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  Órdenes ({data.orders.length}) · el clip es de cuando la despachaste
                </span>
                {data.orders.length === 0 ? <p className="text-sm text-slate-400">Sin órdenes en este live.</p> : null}
                <ol className="flex flex-col gap-1">
                  {data.orders.map((order) => (
                    <li key={order.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5">
                      {order.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={order.avatarUrl} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" loading="lazy" />
                      ) : (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-black uppercase text-slate-600">
                          {order.username.slice(0, 1)}
                        </span>
                      )}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-bold text-slate-800">@{order.username}</span>
                        <span className="truncate text-[11px] text-slate-500">
                          {order.openedAt ? `Despachada ${formatTime(order.openedAt)}` : "Sin despachar"} · {order.quantity > 1 ? `${order.quantity}× ` : ""}
                          {order.productName}
                        </span>
                      </span>
                      {order.openFromSec != null ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(order);
                            jump(order.openFromSec!);
                          }}
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                            selected?.id === order.id ? "bg-slate-900 text-white" : "bg-violet-600 text-white hover:bg-violet-700"
                          }`}
                        >
                          Ver clip
                        </button>
                      ) : null}
                      {order.openFromSec != null && order.openToSec != null ? (
                        <DownloadButton
                          icon
                          liveId={live.liveId}
                          from={order.openFromSec}
                          to={order.openToSec}
                          name={`ohara-${order.username}-${order.orderNumber ?? order.id}`}
                          label={`Descargar el clip de @${order.username} (mp4)`}
                        />
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </BaseDrawer>
  );
}
