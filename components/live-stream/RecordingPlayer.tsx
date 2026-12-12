"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Pause, Play, RotateCcw, RotateCw, Terminal } from "lucide-react";
import { absoluteUrl, ffmpegCommand } from "@/lib/live-stream/recordingTime";

/**
 * Reproductor de la repetición de un live (HLS de Palmstreet). Safari lo lee
 * solo; en Chrome se usa hls.js. Arranca en `startSec` y deja saltar a marcas
 * (compra, apertura del sobre…). Para bajarlo: comando de ffmpeg (mp4 sin
 * recomprimir, en segundos).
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
  url,
  startSec = 0,
  marks = [],
  clip,
  fileBase,
  autoPlay = true,
  jumpTo,
}: {
  url: string;
  startSec?: number;
  marks?: VideoMark[];
  /** Tramo a bajar con ffmpeg (p. ej. la apertura del sobre). */
  clip?: { from: number; to: number; label: string } | null;
  /** Nombre base del archivo (sin extensión). */
  fileBase: string;
  autoPlay?: boolean;
  /** Saltar sin recargar el video (cambia `n` para repetir el mismo segundo). */
  jumpTo?: { sec: number; n: number } | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(startSec);
  const [playing, setPlaying] = useState(false);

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

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      video.addEventListener("loadedmetadata", seek, { once: true });
    } else {
      import("hls.js").then(({ default: Hls }) => {
        if (destroyed) return;
        if (!Hls.isSupported()) {
          setError("Este navegador no puede reproducir el video.");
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
    video.play().catch(() => {});
  };

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  // El respaldo viene como ruta firmada de Ohara: ffmpeg necesita el link completo.
  const fullUrl = typeof window === "undefined" ? url : absoluteUrl(url, window.location.origin);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto w-full max-w-[340px] overflow-hidden rounded-2xl bg-black">
        <video
          ref={videoRef}
          className="aspect-[9/16] max-h-[62vh] w-full bg-black object-contain"
          controls
          playsInline
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        {error ? (
          <p className="absolute inset-x-3 top-3 rounded-xl bg-rose-600/90 p-2 text-center text-xs font-bold text-white">{error}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button type="button" onClick={() => jump(now - 10)} className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200">
          <RotateCcw className="h-3.5 w-3.5" /> 10 s
        </button>
        <button type="button" onClick={toggle} className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {clock(now)}
        </button>
        <button type="button" onClick={() => jump(now + 10)} className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200">
          10 s <RotateCw className="h-3.5 w-3.5" />
        </button>
        {marks.map((mark) => (
          <button
            key={mark.label}
            type="button"
            onClick={() => jump(mark.sec)}
            className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
          >
            {mark.label} · {clock(mark.sec)}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        {clip ? (
          <CopyCommand
            label={`Bajar ${clip.label} (mp4)`}
            command={ffmpegCommand(fullUrl, { from: clip.from, seconds: clip.to - clip.from, file: `${fileBase}.mp4` })}
          />
        ) : null}
        <CopyCommand
          label="Bajar desde aquí 1 min (mp4)"
          command={ffmpegCommand(fullUrl, { from: Math.max(0, now - 5), seconds: 60, file: `${fileBase}-${Math.floor(now)}s.mp4` })}
        />
      </div>
    </div>
  );
}

/** Botón que copia un comando de terminal (ffmpeg). */
export function CopyCommand({ label, command }: { label: string; command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={command}
      onClick={() =>
        navigator.clipboard.writeText(command).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })
      }
      className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
    >
      <Terminal className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{copied ? "Comando copiado: pégalo en la Terminal" : label}</span>
        <code className="truncate font-mono text-[10px] text-slate-400">{command}</code>
      </span>
      {copied ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <Copy className="h-4 w-4 shrink-0 text-slate-400" />}
    </button>
  );
}
