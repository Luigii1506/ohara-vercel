"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Eye, Loader2, ScanLine, Send, Sparkles, X } from "lucide-react";
import type { LiveScanCard } from "@/app/api/admin/live-card-scan/route";

/**
 * Escáner en vivo: la cámara se ve todo el tiempo y, cuando una carta nueva se
 * queda quieta dentro de la zona, se manda a reconocer (Claude) y aparece una
 * etiqueta flotando con su precio.
 *
 * "Ver" (local, gratis, ~8 veces por segundo): se compara la zona con el cuadro
 * anterior (¿se mueve?) y con lo último que se reconoció (¿es algo nuevo?).
 * "Reconocer" (servidor): solo cuando hay algo nuevo y quieto.
 */

const SAMPLE_MS = 125;
const SIG_W = 36;
const SIG_H = 50;
const CARD_ASPECT = 63 / 88;
const HIT_USD = 20;

type Zone = { cx: number; cy: number; size: number; landscape: boolean };
type Tag =
  | { state: "reading" }
  | { state: "picking"; name: string | null; versions: LiveScanCard[] }
  | { state: "done"; card: LiveScanCard; versions: LiveScanCard[]; ms: number }
  | { state: "error"; message: string };
type HistoryItem = { card: LiveScanCard; at: number };

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 10 ? 2 : 0 })
    .format(n)
    .replace("$", "US$");
const mxn = (n: number) =>
  `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n)} MXN`;

export default function LiveScanClient({ overlayToken }: { overlayToken: string | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sigCanvas = useRef<HTMLCanvasElement | null>(null);
  const prevSig = useRef<Float32Array | null>(null);
  const lastScanSig = useRef<Float32Array | null>(null);
  /** Cómo se ve la zona sin carta (lo aprende cuando la IA dice "no hay carta"). */
  const emptySig = useRef<Float32Array | null>(null);
  const scanSig = useRef<Float32Array | null>(null);
  const stillTicks = useRef(0);
  const busy = useRef(false);
  const forceNext = useRef(false);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [camError, setCamError] = useState<string | null>(null);
  const [videoSize, setVideoSize] = useState<{ w: number; h: number } | null>(null);
  const [zone, setZone] = useState<Zone>({ cx: 0.5, cy: 0.5, size: 0.8, landscape: false });
  const [auto, setAuto] = useState(true);
  const [variants, setVariants] = useState(true);
  const [toOverlay, setToOverlay] = useState(false);
  const [mirror, setMirror] = useState(false);
  const [stillT, setStillT] = useState(0.03);
  const [changeT, setChangeT] = useState(0.1);
  const [meter, setMeter] = useState({ motion: 0, change: 0 });
  const [tag, setTag] = useState<Tag | null>(null);
  const [usdMxn, setUsdMxn] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const settings = useRef({ auto, variants, toOverlay, stillT, changeT, zone });
  settings.current = { auto, variants, toOverlay, stillT, changeT, zone };

  // ---- Cámara ----
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          // Se desmontó mientras pedía la cámara: soltarla para no dejarla abierta.
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setCamError(null);
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === "videoinput"));
      } catch (err: any) {
        setCamError(err?.message ?? "No se pudo abrir la cámara");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);

  /** Rectángulo de la zona en pixeles del video. */
  const zoneRect = useCallback((z: Zone, w: number, h: number, margin = 0) => {
    // Carta parada o acostada (cámara arriba de la mesa).
    const aspect = z.landscape ? 1 / CARD_ASPECT : CARD_ASPECT;
    const zh = Math.min(h, z.size * h * (z.landscape ? CARD_ASPECT : 1) * (1 + margin));
    const zw = Math.min(w, zh * aspect);
    const x = Math.max(0, Math.min(w - zw, z.cx * w - zw / 2));
    const y = Math.max(0, Math.min(h - zh, z.cy * h - zh / 2));
    return { x, y, w: zw, h: Math.min(h, zh) };
  }, []);

  // ---- Mandar al overlay ----
  const pushOverlay = useCallback(
    async (card: LiveScanCard | null) => {
      if (!settings.current.toOverlay || !overlayToken) return;
      await fetch("/api/admin/live-overlay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          card ? { token: overlayToken, action: "show_card", card } : { token: overlayToken, action: "clear_card" }
        ),
      }).catch(() => {});
    },
    [overlayToken]
  );

  const showFinal = useCallback(
    (card: LiveScanCard, versions: LiveScanCard[], ms: number) => {
      setTag({ state: "done", card, versions, ms });
      setHistory((h) => (h[0]?.card.id === card.id ? h : [{ card, at: Date.now() }, ...h].slice(0, 50)));
      void pushOverlay(card);
    },
    [pushOverlay]
  );

  // ---- Reconocer ----
  const scan = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || busy.current) return;
    busy.current = true;
    const started = performance.now();
    lastScanSig.current = prevSig.current ? new Float32Array(prevSig.current) : null;
    scanSig.current = lastScanSig.current;

    const r = zoneRect(settings.current.zone, video.videoWidth, video.videoHeight, 0.1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(r.w);
    canvas.height = Math.round(r.h);
    canvas.getContext("2d")!.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
    if (!blob) {
      busy.current = false;
      return;
    }

    setTag((t) => (t?.state === "done" ? t : { state: "reading" }));
    try {
      const form = new FormData();
      form.append("file", blob, "frame.jpg");
      form.append("mode", "read");
      const res = await fetch("/api/admin/live-card-scan", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Error al reconocer");
      if (data.usdMxn) setUsdMxn(data.usdMxn);

      const versions: LiveScanCard[] = data.versions ?? [];
      if (data.card) {
        showFinal(data.card, versions, performance.now() - started);
      } else if (versions.length === 0) {
        setTag(null); // no hay carta
        if (data.recognition && !data.recognition.hasCard) emptySig.current = scanSig.current;
        void pushOverlay(null);
      } else if (!settings.current.variants) {
        showFinal(versions[0], versions, performance.now() - started);
      } else {
        setTag({ state: "picking", name: data.recognition?.name ?? versions[0].name, versions });
        const pickForm = new FormData();
        pickForm.append("file", blob, "frame.jpg");
        pickForm.append("mode", "pick");
        pickForm.append("ids", versions.map((v) => v.id).join(","));
        const pickRes = await fetch("/api/admin/live-card-scan", { method: "POST", body: pickForm });
        const pick = await pickRes.json();
        if (!pickRes.ok) throw new Error(pick?.error ?? "Error al comparar versiones");
        showFinal(pick.card ?? versions[0], versions, performance.now() - started);
      }
    } catch (err: any) {
      setTag({ state: "error", message: err?.message ?? "Error" });
    } finally {
      busy.current = false;
    }
  }, [pushOverlay, showFinal, zoneRect]);

  // ---- Ver (detector local) ----
  useEffect(() => {
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      if (!videoSize || videoSize.w !== video.videoWidth) setVideoSize({ w: video.videoWidth, h: video.videoHeight });

      sigCanvas.current ??= Object.assign(document.createElement("canvas"), { width: SIG_W, height: SIG_H });
      const ctx = sigCanvas.current.getContext("2d", { willReadFrequently: true })!;
      const r = zoneRect(settings.current.zone, video.videoWidth, video.videoHeight);
      ctx.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, SIG_W, SIG_H);
      const px = ctx.getImageData(0, 0, SIG_W, SIG_H).data;
      const sig = new Float32Array(SIG_W * SIG_H);
      for (let i = 0; i < sig.length; i++) {
        sig[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
      }
      const diff = (a: Float32Array | null) => {
        if (!a) return 1;
        let s = 0;
        for (let i = 0; i < sig.length; i++) s += Math.abs(sig[i] - a[i]);
        return s / sig.length;
      };
      const motion = diff(prevSig.current);
      const change = diff(lastScanSig.current);
      const fromEmpty = diff(emptySig.current);
      prevSig.current = sig;
      setMeter({ motion, change });

      const s = settings.current;
      stillTicks.current = motion < s.stillT ? stillTicks.current + 1 : 0;
      const still = stillTicks.current >= 4; // ~0.5 s quieta
      if (forceNext.current && !busy.current) {
        forceNext.current = false;
        void scan();
      } else if (s.auto && still && change > s.changeT && !busy.current) {
        if (fromEmpty < s.changeT) {
          // Volvió a verse vacía: quitar la etiqueta sin preguntarle a la IA.
          lastScanSig.current = sig;
          setTag(null);
          void pushOverlay(null);
        } else {
          void scan();
        }
      }
    }, SAMPLE_MS);
    return () => window.clearInterval(id);
  }, [pushOverlay, scan, videoSize, zoneRect]);

  // Al mover la zona, lo que recordaba de ella ya no sirve.
  useEffect(() => {
    emptySig.current = null;
    lastScanSig.current = null;
  }, [zone]);

  // Espacio = escanear ya; Esc = quitar la etiqueta.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        forceNext.current = true;
      } else if (e.key === "Escape") {
        setTag(null);
        void pushOverlay(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pushOverlay]);

  // ---- Posición de la zona y la etiqueta (en % del video) ----
  const box = videoSize ? zoneRect(zone, videoSize.w, videoSize.h) : null;
  const boxPct = box && videoSize
    ? { left: (box.x / videoSize.w) * 100, top: (box.y / videoSize.h) * 100, width: (box.w / videoSize.w) * 100, height: (box.h / videoSize.h) * 100 }
    : null;
  // Con espejo, la zona se ve del otro lado.
  const shownLeft = boxPct ? (mirror ? 100 - boxPct.left - boxPct.width : boxPct.left) : 0;
  const tagOnLeft = boxPct ? shownLeft + boxPct.width > 64 : false;

  const total = history.reduce((s, h) => s + (h.card.price ?? 0), 0);

  return (
    <div className="min-h-screen w-full bg-neutral-950 p-4 text-white">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 xl:flex-row">
        {/* Cámara */}
        <div className="flex-1">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h1 className="flex items-center gap-2 text-lg font-bold">
              <ScanLine className="h-5 w-5 text-amber-400" /> Escáner en vivo
            </h1>
            <select
              className="rounded-lg border border-white/15 bg-neutral-900 px-2 py-1.5 text-sm"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              <option value="">Cámara por defecto</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Cámara"}
                </option>
              ))}
            </select>
            <button
              onClick={() => (forceNext.current = true)}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-black hover:bg-amber-400"
            >
              <Camera className="h-4 w-4" /> Escanear ya <kbd className="rounded bg-black/20 px-1 text-[10px]">Espacio</kbd>
            </button>
          </div>

          <div
            className="relative cursor-crosshair overflow-hidden rounded-2xl border border-white/10 bg-black"
            title="Clic para poner la zona ahí"
            onClick={(e) => {
              // Clic en el video = la zona se centra ahí (donde pones la carta).
              const rect = e.currentTarget.getBoundingClientRect();
              const fx = (e.clientX - rect.left) / rect.width;
              const fy = (e.clientY - rect.top) / rect.height;
              setZone((z) => ({ ...z, cx: mirror ? 1 - fx : fx, cy: fy }));
            }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className="block h-auto w-full"
              style={mirror ? { transform: "scaleX(-1)" } : undefined}
            />
            {camError ? (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-red-300">
                {camError}
              </div>
            ) : null}
            {boxPct ? (
              <div
                className={`pointer-events-none absolute rounded-xl border-2 transition-colors ${
                  tag?.state === "reading" || tag?.state === "picking"
                    ? "border-amber-400"
                    : tag?.state === "done"
                      ? "border-emerald-400"
                      : "border-white/50 border-dashed"
                }`}
                style={{ left: `${shownLeft}%`, top: `${boxPct.top}%`, width: `${boxPct.width}%`, height: `${boxPct.height}%` }}
              />
            ) : null}
            {boxPct && tag ? (
              <div
                className="absolute w-[min(300px,40%)]"
                style={{
                  top: `${boxPct.top + 4}%`,
                  ...(tagOnLeft
                    ? { right: `${100 - shownLeft + 1.5}%` }
                    : { left: `${shownLeft + boxPct.width + 1.5}%` }),
                }}
              >
                <PriceTag tag={tag} usdMxn={usdMxn} onPick={(c) => tag.state === "done" && showFinal(c, tag.versions, tag.ms)} />
              </div>
            ) : null}
          </div>
        </div>

        {/* Controles + historial */}
        <aside className="flex w-full flex-col gap-4 xl:w-[360px]">
          <section className="rounded-2xl border border-white/10 bg-neutral-900 p-4 text-sm">
            <h2 className="mb-3 font-semibold">Ajustes</h2>
            <Toggle label="Automático (al quedarse quieta)" on={auto} set={setAuto} />
            <Toggle label="Distinguir versión (alterna, manga, SP…)" on={variants} set={setVariants} />
            <Toggle label="Video en espejo" on={mirror} set={setMirror} />
            <Toggle
              label={overlayToken ? "Mandar al overlay del stream" : "Mandar al overlay (falta LIVE_OVERLAY_TOKEN)"}
              on={toOverlay && Boolean(overlayToken)}
              set={(v) => overlayToken && setToOverlay(v)}
              icon={<Send className="h-3.5 w-3.5" />}
            />
            <Toggle label="Carta acostada (horizontal)" on={zone.landscape} set={(v) => setZone((z) => ({ ...z, landscape: v }))} />
            <p className="mt-1 text-[11px] text-white/40">Haz clic en el video donde pones la carta para mover la zona.</p>
            <div className="mt-3 flex flex-col gap-2">
              <Slider label="Zona: tamaño" value={zone.size} min={0.3} max={1} step={0.02} onChange={(v) => setZone((z) => ({ ...z, size: v }))} />
              <Slider label="Zona: horizontal" value={zone.cx} min={0} max={1} step={0.01} onChange={(v) => setZone((z) => ({ ...z, cx: mirror ? 1 - v : v }))} display={mirror ? 1 - zone.cx : zone.cx} />
              <Slider label="Zona: vertical" value={zone.cy} min={0} max={1} step={0.01} onChange={(v) => setZone((z) => ({ ...z, cy: v }))} />
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-neutral-900 p-4 text-xs">
            <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              <Eye className="h-4 w-4" /> Detector
            </h2>
            <Meter label="Movimiento" value={meter.motion} threshold={stillT} hint="debajo de la línea = quieta" />
            <Meter label="Cambio vs. lo último reconocido" value={meter.change} threshold={changeT} hint="arriba de la línea = algo nuevo" />
            <div className="mt-2 flex flex-col gap-2">
              <Slider label="Quieta si el movimiento es menor a" value={stillT} min={0.005} max={0.1} step={0.005} onChange={setStillT} />
              <Slider label="Nuevo si cambió más de" value={changeT} min={0.02} max={0.3} step={0.01} onChange={setChangeT} />
            </div>
          </section>

          <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-neutral-900 p-4 text-sm">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-semibold">Salieron ({history.length})</h2>
              <div className="flex flex-col items-end">
                <span className="font-bold text-emerald-400">{usd(total)}</span>
                {usdMxn ? <span className="text-[11px] text-white/50">{mxn(total * usdMxn)}</span> : null}
              </div>
            </div>
            <ul className="flex max-h-[420px] flex-col gap-1.5 overflow-y-auto">
              {history.map((h) => (
                <li key={`${h.card.id}-${h.at}`}>
                  <button
                    onClick={() => showFinal(h.card, [], 0)}
                    className="flex w-full items-center gap-2 rounded-lg p-1.5 text-left hover:bg-white/5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={h.card.imageUrl ?? ""} alt="" className="h-12 w-auto rounded" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{h.card.name}</span>
                      <span className="truncate text-[11px] text-white/50">
                        {h.card.code} · {h.card.alternateArt ?? "Normal"}
                      </span>
                    </div>
                    <span className={h.card.price && h.card.price >= HIT_USD ? "font-bold text-amber-400" : "text-white/80"}>
                      {h.card.price !== null ? usd(h.card.price) : "—"}
                    </span>
                  </button>
                </li>
              ))}
              {history.length === 0 ? (
                <li className="py-6 text-center text-xs text-white/40">
                  Pon una carta dentro del recuadro y déjala quieta un momento.
                </li>
              ) : null}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function PriceTag({
  tag,
  usdMxn,
  onPick,
}: {
  tag: Tag;
  usdMxn: number | null;
  onPick: (card: LiveScanCard) => void;
}) {
  if (tag.state === "error") {
    return (
      <div className="rounded-2xl border border-red-400/40 bg-black/80 p-3 text-sm text-red-200 backdrop-blur">
        {tag.message}
      </div>
    );
  }
  if (tag.state === "reading" || tag.state === "picking") {
    return (
      <div className="flex flex-col gap-1 rounded-2xl border border-amber-400/40 bg-black/80 p-3 backdrop-blur">
        <span className="flex items-center gap-2 text-sm font-semibold text-amber-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          {tag.state === "reading" ? "Leyendo carta…" : tag.name ?? "Carta"}
        </span>
        {tag.state === "picking" ? (
          <span className="text-xs text-white/60">Eligiendo versión entre {tag.versions.length}…</span>
        ) : null}
      </div>
    );
  }

  const { card, versions, ms } = tag;
  const hit = card.price !== null && card.price >= HIT_USD;
  return (
    <div
      className={`animate-in fade-in slide-in-from-left-2 flex flex-col gap-2 rounded-2xl border bg-black/85 p-3 shadow-2xl backdrop-blur duration-300 ${
        hit ? "border-amber-400 shadow-amber-500/30" : "border-white/20"
      }`}
    >
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.imageUrl ?? ""} alt="" className="h-24 w-auto rounded-md" />
        <div className="flex min-w-0 flex-col">
          {hit ? (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400">
              <Sparkles className="h-3 w-3" /> Hit
            </span>
          ) : null}
          <span className="text-base font-bold leading-tight">{card.name}</span>
          <span className="text-xs text-white/60">{card.code}</span>
          <span className="text-xs text-white/60">{card.alternateArt ?? "Normal"}</span>
        </div>
      </div>
      <div className="flex flex-col">
        {card.price !== null ? (
          <>
            <span className={`text-3xl font-black leading-none ${hit ? "text-amber-300" : "text-emerald-400"}`}>
              {usd(card.price)}
            </span>
            {usdMxn ? <span className="text-sm text-white/70">≈ {mxn(card.price * usdMxn)}</span> : null}
          </>
        ) : (
          <span className="text-sm text-white/60">Sin precio de TCGplayer</span>
        )}
      </div>
      {versions.length > 1 ? (
        <div className="flex flex-col gap-1 border-t border-white/10 pt-2">
          <span className="text-[10px] uppercase tracking-wider text-white/40">¿Otra versión?</span>
          <div className="flex flex-wrap gap-1">
            {versions.map((v) => (
              <button
                key={v.id}
                onClick={() => onPick(v)}
                title={`${v.code} · ${v.alternateArt ?? "Normal"} · ${v.price !== null ? usd(v.price) : "sin precio"}`}
                className={`overflow-hidden rounded border ${v.id === card.id ? "border-emerald-400" : "border-white/10 opacity-70 hover:opacity-100"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.imageUrl ?? ""} alt="" className="h-10 w-auto" />
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {ms > 0 ? <span className="text-[10px] text-white/30">{(ms / 1000).toFixed(1)} s</span> : null}
    </div>
  );
}

function Toggle({ label, on, set, icon }: { label: string; on: boolean; set: (v: boolean) => void; icon?: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
      <span className="flex items-center gap-1.5 text-white/80">
        {icon}
        {label}
      </span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-amber-500" />
    </label>
  );
}

function Slider({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display?: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const shown = display ?? value;
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-white/60">
        <span>{label}</span>
        <span className="tabular-nums">{shown.toFixed(3)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={shown} onChange={(e) => onChange(Number(e.target.value))} className="accent-amber-500" />
    </label>
  );
}

function Meter({ label, value, threshold, hint }: { label: string; value: number; threshold: number; hint: string }) {
  const scale = 0.3;
  return (
    <div className="flex flex-col gap-1 py-1">
      <span className="flex justify-between text-white/60">
        <span>{label}</span>
        <span className="tabular-nums">{value.toFixed(3)}</span>
      </span>
      <div className="relative h-2 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-sky-400 transition-[width] duration-100" style={{ width: `${Math.min(100, (value / scale) * 100)}%` }} />
        <div className="absolute top-0 h-full w-0.5 bg-amber-400" style={{ left: `${Math.min(100, (threshold / scale) * 100)}%` }} />
      </div>
      <span className="text-[10px] text-white/30">{hint}</span>
    </div>
  );
}
