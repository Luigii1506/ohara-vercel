"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Pause, Play, RotateCcw, RotateCw } from "lucide-react";

/**
 * Reproductor de la repetición de un live (HLS de Palmstreet). Safari lo lee
 * solo; en Chrome se usa hls.js. Arranca en `startSec` y deja saltar a marcas
 * (inicio del sobre, despacho…). Para bajarlo: botón que prepara el mp4 en el
 * servidor (sin recomprimir, segundos).
 */

export type VideoMark = { label: string; sec: number };

const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
};

export default function RecordingPlayer({
  liveId,
  url,
  startSec = 0,
  marks = [],
  clip,
  fileBase,
  autoPlay = true,
  jumpTo,
  onTime,
  compact = false,
}: {
  liveId: string;
  url: string;
  startSec?: number;
  marks?: VideoMark[];
  /** Tramo a descargar (p. ej. el clip del despacho). */
  clip?: { from: number; to: number; label: string } | null;
  /** Nombre base del archivo (sin extensión). */
  fileBase: string;
  autoPlay?: boolean;
  /** Saltar sin recargar el video (cambia `n` para repetir el mismo segundo). */
  jumpTo?: { sec: number; n: number } | null;
  /** Segundo actual del video (para sincronizar el chat). */
  onTime?: (sec: number) => void;
  /** Sin los botones de descarga (la página los pone en otro lado). */
  compact?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(startSec);
  const [playing, setPlaying] = useState(false);
  const onTimeRef = useRef(onTime);
  onTimeRef.current = onTime;
  useEffect(() => {
    onTimeRef.current?.(now);
  }, [now]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let destroyed = false;
    let hls: { destroy: () => void } | null = null;
    setError(null);
    const seek = () => {
      if (startSec > 0) video.currentTime = startSec;
      if (autoPlay) video.play().catch(() => {});
    };

    // hls.js primero (2026-12-17): Chrome 158 ya dice «maybe» a HLS nativo, pero no abre nuestro playlist del
    // respaldo (segmentos sin .ts en R2) y el video se quedaba en 0:00. Nativo solo donde hls.js no corre.
    const native = () => {
      if (!video.canPlayType("application/vnd.apple.mpegurl")) {
        setError("Este navegador no puede reproducir el video.");
        return;
      }
      video.src = url;
      video.addEventListener("loadedmetadata", seek, { once: true });
    };
    {
      import("hls.js").then(({ default: Hls }) => {
        if (destroyed) return;
        if (!Hls.isSupported()) {
          native();
          return;
        }
        const instance = new Hls({ startPosition: startSec, maxBufferLength: 30 });
        hls = instance;
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          const status = (data.response as { code?: number } | undefined)?.code;
          setError(
            status === 404 || status === 403
              ? "No se pudo abrir el video (link vencido o la repetición ya no existe). Recarga la página."
              : "No se pudo cargar el video."
          );
        });
        instance.loadSource(url);
        instance.attachMedia(video);
        instance.on(Hls.Events.MANIFEST_PARSED, () => {
          if (autoPlay) video.play().catch(() => {});
        });
      });
    }
    return () => {
      destroyed = true;
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [url, startSec, autoPlay]);

  useEffect(() => {
    if (jumpTo) jump(jumpTo.sec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo?.n]);

  const jump = (sec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, sec);
    setNow(Math.max(0, sec));
    video.play().catch(() => {});
  };

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto w-full max-w-[340px] overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          className="aspect-[9/16] max-h-[62vh] w-full bg-black object-contain"
          controls
          playsInline
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          onSeeked={(e) => setNow(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setNow(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        {error ? (
          <p className="absolute inset-x-3 top-3 rounded-lg bg-st-live-strong/95 p-2 text-center text-xs font-medium text-st-on-strong">{error}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button type="button" onClick={() => jump(now - 10)} className="flex h-7 items-center gap-1 rounded-lg border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-text hover:bg-st-hover">
          <RotateCcw className="h-3.5 w-3.5" /> 10 s
        </button>
        <button type="button" onClick={toggle} className="flex h-7 items-center gap-1 rounded-lg bg-st-primary px-3 text-xs font-medium tabular-nums text-st-on-primary hover:bg-st-primary-hover">
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {clock(now)}
        </button>
        <button type="button" onClick={() => jump(now + 10)} className="flex h-7 items-center gap-1 rounded-lg border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-text hover:bg-st-hover">
          10 s <RotateCw className="h-3.5 w-3.5" />
        </button>
        {marks.map((mark) => (
          <button
            key={mark.label}
            type="button"
            onClick={() => jump(mark.sec)}
            className="h-7 rounded-lg border border-st-info-line bg-st-info-soft px-2.5 text-xs font-medium tabular-nums text-st-info-ink hover:bg-st-info-soft"
          >
            {mark.label} · {clock(mark.sec)}
          </button>
        ))}
      </div>

      <div className={compact ? "hidden" : "flex flex-col gap-1.5"}>
        {clip ? (
          <DownloadButton liveId={liveId} from={clip.from} to={clip.to} name={fileBase} label={`Descargar ${clip.label} (mp4)`} primary />
        ) : null}
        <DownloadButton
          liveId={liveId}
          from={Math.max(0, now - 5)}
          to={Math.max(0, now - 5) + 60}
          name={`${fileBase}-${Math.floor(now)}s`}
          label={`Bajar a tu compu: 1 min desde ${clock(Math.max(0, now - 5))} (mp4)`}
        />
      </div>
    </div>
  );
}

/**
 * Prepara el mp4 en el servidor (segundos; lo ya hecho se reutiliza) y lo baja.
 * mp4 normal: abre en QuickTime, el iPhone y cualquier editor.
 */
export function DownloadButton({
  liveId,
  from,
  to,
  name,
  label,
  primary = false,
  icon = false,
}: {
  liveId: string;
  from: number;
  to: number;
  name: string;
  label: string;
  primary?: boolean;
  /** Solo el ícono (filas compactas). */
  icon?: boolean;
}) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setState("busy");
    setError(null);
    try {
      const res = await fetch("/api/admin/live-recordings/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liveId, from, to, name }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error(json.error ?? `Error ${res.status}`);
      const a = document.createElement("a");
      a.href = json.url;
      a.download = `${name}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setState("idle");
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  };
  if (icon) {
    return (
      <button
        type="button"
        onClick={run}
        disabled={state === "busy"}
        title={error ?? label}
        aria-label={label}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border transition-colors ${
          state === "error"
            ? "border-st-live-line bg-st-live-soft text-st-live-ink"
            : "border-st-border bg-st-surface text-st-subtle hover:border-st-subtle/40 hover:bg-st-hover hover:text-st-ink"
        }`}
      >
        {state === "busy" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={run}
      disabled={state === "busy"}
      className={`flex h-9 w-full min-w-0 items-center gap-2 rounded-lg border px-3 text-left text-xs font-medium transition-colors disabled:opacity-60 ${
        primary
          ? "border-st-primary bg-st-primary text-st-on-primary hover:bg-st-primary-hover"
          : "border-st-border bg-st-surface text-st-text hover:border-st-subtle/40 hover:bg-st-hover hover:text-st-ink"
      }`}
    >
      {state === "busy" ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <Download className="h-3.5 w-3.5 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{state === "busy" ? "Preparando el mp4…" : label}</span>
      {state === "error" && error ? <span className="shrink-0 text-[11px] font-medium text-st-live-ink">{error}</span> : null}
    </button>
  );
}
