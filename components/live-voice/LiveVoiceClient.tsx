"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Cpu, Headphones, Loader2, Mic, Pause, Radio, Sparkles, Trash2 } from "lucide-react";
import { encodeWav, VoiceCapture, type LevelInfo, type VoiceSegment } from "./audio";
import { detectWhisperDevice, WhisperEngine, WHISPER_MODELS, type WhisperDevice, type WhisperModel } from "./whisper";

/**
 * Voz del live: transcribe lo que dice Ohara mientras transmite y lo guarda
 * con su hora junto al chat, para que Ohara chan (Muse) sepa a qué le
 * responde la gente. Ver lib/live-assistant/voice.ts.
 */

type Engine = "gemini" | "whisper";
type Settings = { engine: Engine; whisperModel: WhisperModel; deviceId: string; delaySec: number; sensitivity: number; save: boolean };
type Status = { target: { liveId: string | null; online: boolean; sandbox: boolean }; gemini: { available: boolean; model: string }; recent: SavedRow[] };
type SavedRow = { id: number; text: string | null; createdAt: string; liveId: string | null; payload: { engine?: string } | null };
type Item = {
  id: string;
  spokenAt: number;
  durationMs: number;
  engine: Engine;
  state: "cola" | "transcribiendo" | "guardado" | "prueba" | "vacío" | "error";
  text?: string;
  error?: string;
  eventId?: number | null;
  ms?: number;
  /** Cuándo lo oyó el chat (dicho + retraso). */
  chatAt: number;
};

const STORAGE = "ohara-live-voice";
const DEFAULTS: Settings = { engine: "gemini", whisperModel: "small", deviceId: "", delaySec: 5, sensitivity: 6, save: true };
// gemini-3.5-flash-lite, precio oficial por millón de tokens (entrada audio+texto / salida).
const GEMINI_PRICE = { input: 0.3, output: 2.5 };

const timeFmt = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
}

/** onRunningChange: Ohara Studio pinta «Mic» en su encabezado mientras transcribe. */
export default function LiveVoiceClient({ onRunningChange }: { onRunningChange?: (running: boolean) => void } = {}) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [status, setStatus] = useState<Status | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [gpu, setGpu] = useState<WhisperDevice | null>(null);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [level, setLevel] = useState<LevelInfo>({ rms: 0, threshold: 0.01, speaking: false });
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [whisperLoad, setWhisperLoad] = useState<{ percent: number; label: string } | null>(null);
  const [usage, setUsage] = useState({ voiceMs: 0, inputTokens: 0, outputTokens: 0 });
  const [geminiDown, setGeminiDown] = useState<string | null>(null);
  const [session, setSession] = useState<{ startedAt: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [showHelp, setShowHelp] = useState(false);

  const captureRef = useRef<VoiceCapture | null>(null);
  const whisperRef = useRef<WhisperEngine | null>(null);
  const whisperKeyRef = useRef<WhisperModel | null>(null);
  const queueRef = useRef<VoiceSegment[]>([]);
  const activeRef = useRef(0);
  const settingsRef = useRef(settings);
  const statusRef = useRef(status);
  const wakeRef = useRef<{ release: () => Promise<void> } | null>(null);
  settingsRef.current = settings;
  statusRef.current = status;

  useEffect(() => {
    onRunningChange?.(running);
  }, [running, onRunningChange]);

  useEffect(() => {
    setSettings(loadSettings());
    detectWhisperDevice().then(setGpu);
    navigator.mediaDevices?.enumerateDevices().then((list) => setDevices(list.filter((d) => d.kind === "audioinput")));
  }, []);

  const update = (patch: Partial<Settings>) =>
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(STORAGE, JSON.stringify(next));
      if (patch.sensitivity !== undefined) captureRef.current?.setSettings({ sensitivity: patch.sensitivity });
      return next;
    });

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/admin/live-voice", { cache: "no-store" });
    if (res.ok) setStatus(await res.json());
  }, []);
  useEffect(() => {
    loadStatus();
    const t = window.setInterval(loadStatus, 10_000);
    return () => window.clearInterval(t);
  }, [loadStatus]);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    // El navegador suelta el "no apagar pantalla" al cambiar de pestaña: se pide otra vez al volver.
    const onVisible = async () => {
      if (document.visibilityState !== "visible") return;
      const wake = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      wakeRef.current = (await wake?.request("screen").catch(() => null)) ?? null;
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running]);

  useEffect(() => {
    if (!localStorage.getItem(STORAGE)) setShowHelp(true);
  }, []);

  const patchItem = (id: string, patch: Partial<Item>) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  // ─── Transcribir y guardar ───────────────────────────────────────────────

  const processSegment = useCallback(async (segment: VoiceSegment) => {
    const s = settingsRef.current;
    // El servidor decide si hay live (al instante); aquí solo si el modo prueba está apagado.
    const save = s.save;
    const delayMs = Math.round(s.delaySec * 1000);
    patchItem(segment.id, { state: "transcribiendo" });
    try {
      if (s.engine === "gemini") {
        const res = await fetch("/api/admin/live-voice", {
          method: "POST",
          headers: {
            "Content-Type": "audio/wav",
            "x-segment-id": segment.id,
            "x-spoken-at": String(segment.spokenAt),
            "x-duration-ms": String(segment.durationMs),
            "x-time-map": JSON.stringify(segment.timeMap ?? [[0, 0]]),
            "x-delay-ms": String(delayMs),
            "x-save": save ? "1" : "0",
          },
          body: encodeWav(segment.samples),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.code === "no_credits") setGeminiDown(data.error);
          throw new Error(data.error ?? `Error ${res.status}`);
        }
        setUsage((u) => ({ ...u, inputTokens: u.inputTokens + (data.inputTokens ?? 0), outputTokens: u.outputTokens + (data.outputTokens ?? 0) }));
        patchItem(segment.id, {
          text: data.text,
          ms: data.ms,
          eventId: data.eventId ?? null,
          state: !data.text ? "vacío" : data.saved ? "guardado" : "prueba",
        });
        if (data.saved && !statusRef.current?.target.liveId) loadStatus();
      } else {
        const engine = whisperRef.current;
        if (!engine) throw new Error("Whisper no está listo");
        const { text, ms } = await engine.transcribe(segment.id, segment.samples);
        const clean = text.trim();
        if (!clean) return patchItem(segment.id, { state: "vacío", ms });
        if (!save) return patchItem(segment.id, { text: clean, ms, state: "prueba" });
        const res = await fetch("/api/admin/live-voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "save", engine: "whisper", segmentId: segment.id, text: clean, spokenAt: segment.spokenAt, durationMs: segment.durationMs, delayMs }),
        });
        const data = await res.json();
        patchItem(segment.id, { text: data.text ?? clean, ms, eventId: data.eventId ?? null, state: data.saved ? "guardado" : data.reason === "vacío" ? "vacío" : "prueba" });
        if (data.saved && !statusRef.current?.target.liveId) loadStatus();
      }
    } catch (e) {
      patchItem(segment.id, { state: "error", error: (e as Error).message });
    }
  }, [loadStatus]);

  /** Cola: Gemini de 2 en 2; Whisper de uno en uno (una sola tarjeta gráfica). */
  const pump = useCallback(() => {
    const limit = settingsRef.current.engine === "gemini" ? 2 : 1;
    while (activeRef.current < limit && queueRef.current.length) {
      const next = queueRef.current.shift()!;
      activeRef.current += 1;
      processSegment(next).finally(() => {
        activeRef.current -= 1;
        pump();
      });
    }
  }, [processSegment]);

  const onSegment = useCallback(
    (segment: VoiceSegment) => {
      setUsage((u) => ({ ...u, voiceMs: u.voiceMs + segment.durationMs }));
      const chatAt = segment.spokenAt + settingsRef.current.delaySec * 1000;
      setItems((list) => [{ id: segment.id, spokenAt: segment.spokenAt, chatAt, durationMs: segment.durationMs, engine: settingsRef.current.engine, state: "cola" as const }, ...list].slice(0, 300));
      queueRef.current.push(segment);
      pump();
    },
    [pump]
  );

  // ─── Prender / apagar ────────────────────────────────────────────────────

  const start = async () => {
    setError(null);
    setStarting(true);
    try {
      if (settings.engine === "whisper") {
        const device = gpu ?? (await detectWhisperDevice());
        const model = settings.whisperModel === "turbo" && !(device.device === "webgpu" && device.fp16) ? "small" : settings.whisperModel;
        if (model !== settings.whisperModel) update({ whisperModel: model });
        // Al reanudar con el mismo modelo, Whisper ya está cargado.
        if (!whisperRef.current || whisperKeyRef.current !== model) {
          whisperRef.current?.dispose();
          const engine = new WhisperEngine(model, device, (percent, label) => setWhisperLoad({ percent, label }));
          whisperRef.current = engine;
          whisperKeyRef.current = model;
          setWhisperLoad({ percent: 0, label: "preparando…" });
          await engine.ready();
          setWhisperLoad(null);
        }
      }
      const capture = new VoiceCapture({
        deviceId: settings.deviceId || undefined,
        settings: { sensitivity: settings.sensitivity },
        onSegment,
        onLevel: setLevel,
      });
      await capture.start();
      captureRef.current = capture;
      setRunning(true);
      setSession((prev) => prev ?? { startedAt: Date.now() });
      navigator.mediaDevices.enumerateDevices().then((list) => setDevices(list.filter((d) => d.kind === "audioinput")));
      const wake = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      wakeRef.current = (await wake?.request("screen").catch(() => null)) ?? null;
    } catch (e) {
      setWhisperLoad(null);
      whisperRef.current?.dispose();
      whisperRef.current = null;
      whisperKeyRef.current = null;
      const message = (e as Error).message || String(e);
      setError(/permission|denied|NotAllowed/i.test(message) ? "El navegador no dio permiso al micrófono." : message);
    } finally {
      setStarting(false);
    }
  };

  const stop = async () => {
    await captureRef.current?.stop();
    captureRef.current = null;
    setRunning(false);
    setLevel({ rms: 0, threshold: level.threshold, speaking: false });
    await wakeRef.current?.release().catch(() => {});
    wakeRef.current = null;
    // Whisper se queda cargado hasta que termine la cola.
  };

  useEffect(
    () => () => {
      captureRef.current?.stop();
      whisperRef.current?.dispose();
      wakeRef.current?.release().catch(() => {});
    },
    []
  );

  const remove = async (item: Item) => {
    if (!item.eventId || !window.confirm("¿Borrar esta frase del live?")) return;
    await fetch("/api/admin/live-voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "delete", id: item.eventId }) });
    patchItem(item.id, { state: "prueba", eventId: null });
  };

  // ─── Vista ───────────────────────────────────────────────────────────────

  const target = status?.target;
  const live = Boolean(target?.liveId);
  const queue = items.filter((i) => i.state === "cola" || i.state === "transcribiendo").length;
  const savedCount = items.filter((i) => i.state === "guardado").length;
  const geminiCost = (usage.inputTokens * GEMINI_PRICE.input + usage.outputTokens * GEMINI_PRICE.output) / 1e6;
  const meter = Math.min(1, level.rms / 0.12);
  const mark = Math.min(1, level.threshold / 0.12);

  // Un solo estado que explica qué está pasando.
  const hero = !running
    ? session
      ? { tone: "slate", title: "En pausa", text: "No se está escuchando. Dale Reanudar para seguir." }
      : { tone: "slate", title: "Apagado", text: "Dale Empezar antes del live y déjalo prendido todo el live." }
    : !settings.save
      ? { tone: "amber", title: "Modo prueba", text: "Escuchando, pero no se guarda nada (activaste el modo prueba en Ajustes)." }
      : live
        ? { tone: "emerald", title: target?.sandbox ? "Guardando en el sandbox" : "Guardando en el live", text: "Todo lo que digas queda con su hora junto al chat. No tienes que hacer nada más." }
        : { tone: "sky", title: "Escuchando · esperando el live", text: "Todavía no hay live al aire, así que esto no se guarda. En cuanto empiece el live se guarda solo." };
  const heroTone: Record<string, string> = {
    slate: "border-slate-200 bg-slate-50 text-slate-800",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    sky: "border-sky-200 bg-sky-50 text-sky-900",
  };

  return (
    <div className="mx-auto flex h-fit w-full max-w-4xl flex-col gap-4 self-start p-3 pb-24 sm:p-6">
      <header className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <Mic className="h-6 w-6" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Voz del live</h1>
          <p className="text-sm text-slate-500">Lo que dices se transcribe y se guarda con su hora junto al chat, para que Ohara chan sepa a qué responde la gente.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-slate-400"
        >
          {showHelp ? "Ocultar ayuda" : "¿Cómo se usa?"}
        </button>
      </header>

      {showHelp ? <HowTo /> : null}

      {/* Estado + botón */}
      <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className={`flex flex-col gap-1 rounded-2xl border p-4 ${heroTone[hero.tone]}`}>
          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${live && settings.save ? "animate-pulse bg-emerald-500" : "bg-sky-500"}`} />
            ) : null}
            <span className="text-lg font-black">{hero.title}</span>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-bold">
              <Radio className="h-3.5 w-3.5" />
              {!status ? "Revisando…" : target?.online ? (target.sandbox ? "Sandbox local" : "Live al aire") : "Sin live al aire"}
            </span>
          </div>
          <p className="text-sm">{hero.text}</p>
        </div>

        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <button
            id="voice-toggle"
            type="button"
            disabled={starting}
            onClick={running ? stop : start}
            className={`flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-lg font-black transition sm:w-64 ${
              running ? "bg-white text-slate-900 ring-2 ring-slate-300 hover:ring-slate-500" : "bg-slate-900 text-white hover:bg-slate-700"
            } disabled:opacity-60`}
          >
            {starting ? <Loader2 className="h-6 w-6 animate-spin" /> : running ? <Pause className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            {starting ? "Preparando…" : running ? "Pausar" : session ? "Reanudar" : "Empezar a escuchar"}
          </button>
          <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
            <div className="relative h-4 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full transition-[width] duration-75 ${level.speaking ? "bg-emerald-500" : "bg-slate-400"}`} style={{ width: `${meter * 100}%` }} />
              <div className="absolute top-0 h-full w-0.5 bg-rose-500" style={{ left: `${mark * 100}%` }} title="Umbral de voz" />
            </div>
            <span className="text-xs text-slate-500">{running ? (level.speaking ? "🟢 Te está oyendo…" : "Esperando que hables") : "Micrófono apagado"}</span>
          </div>
        </div>

        {session ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Escuchando desde" value={timeShort.format(new Date(session.startedAt))} sub={formatElapsed(now - session.startedAt)} />
            <Stat label="Frases guardadas" value={String(savedCount)} sub={queue ? `${queue} en cola` : "al día"} />
            <Stat label="Tiempo hablando" value={formatElapsed(usage.voiceMs)} sub="solo se manda la voz" />
            <Stat
              label="Costo"
              value={settings.engine === "gemini" ? `US$${geminiCost.toFixed(2)}` : "Gratis"}
              sub={settings.engine === "gemini" ? "Gemini, aprox." : "Whisper en esta compu"}
            />
          </div>
        ) : null}

        {whisperLoad ? (
          <div className="flex flex-col gap-1 rounded-2xl bg-sky-50 p-3 text-sm text-sky-900">
            <span className="font-bold">Descargando Whisper ({WHISPER_MODELS[settings.whisperModel].size}, solo la primera vez)…</span>
            <div className="h-2 overflow-hidden rounded-full bg-sky-100">
              <div className="h-full bg-sky-500 transition-all" style={{ width: `${whisperLoad.percent}%` }} />
            </div>
            <span className="text-xs">{whisperLoad.label}</span>
          </div>
        ) : null}
        {settings.engine === "whisper" && queue > 4 ? (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Whisper va atrasado ({queue} en cola): usa un modelo más chico o Gemini.</p>
        ) : null}
        {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
        {geminiDown && settings.engine === "gemini" ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-rose-50 p-3 text-sm text-rose-800 sm:flex-row sm:items-center">
            <p className="flex-1 font-semibold">{geminiDown}</p>
            <button
              type="button"
              onClick={async () => {
                const wasRunning = running;
                if (wasRunning) await stop();
                update({ engine: "whisper" });
                setGeminiDown(null);
                if (wasRunning) window.setTimeout(() => document.getElementById("voice-toggle")?.click(), 50);
              }}
              className="shrink-0 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
            >
              Cambiar a Whisper (gratis)
            </button>
          </div>
        ) : null}
        <p className="flex items-start gap-2 text-xs text-slate-500">
          <Headphones className="mt-0.5 h-4 w-4 shrink-0" />
          Usa audífonos para Ohara chan (si su voz sale por las bocinas, se transcribe como si fueras tú) y deja esta pestaña abierta; puede estar atrás.
        </p>
      </section>

      {/* Frases */}
      <section className="flex flex-col gap-2 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-black text-slate-900">{items.length ? "Lo que vas diciendo" : "Guardado en este live"}</h2>
          <span className="text-[11px] text-slate-400">Dicho → el chat lo oyó (+{settings.delaySec} s)</span>
        </div>
        {!items.length && !status?.recent.length ? (
          <p className="py-6 text-center text-sm text-slate-400">Cuando empieces a escuchar, aquí aparece cada frase con su hora.</p>
        ) : null}
        <ul className="flex flex-col gap-1.5">
          {items.length
            ? items.map((item) => (
                <li key={item.id} className={`flex items-start gap-3 rounded-2xl px-3 py-2 ${item.state === "error" ? "bg-rose-50" : "bg-slate-50"}`}>
                  <TimePair spoken={item.spokenAt} chat={item.chatAt} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={`whitespace-pre-line break-words text-sm ${item.text ? "text-slate-800" : "italic text-slate-400"}`}>
                      {item.text ??
                        (item.state === "cola" ? "En cola…" : item.state === "transcribiendo" ? "Transcribiendo…" : item.state === "vacío" ? "(no se entendió voz)" : item.error)}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {item.engine === "gemini" ? "Gemini" : "Whisper"} · {(item.durationMs / 1000).toFixed(1)} s de voz{item.ms ? ` · listo en ${(item.ms / 1000).toFixed(1)} s` : ""}
                    </span>
                  </div>
                  <StateBadge state={item.state} live={live} />
                  {item.eventId ? (
                    <button type="button" title="Borrar del live" onClick={() => remove(item)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </li>
              ))
            : status?.recent.map((row) => {
                const p = (row.payload ?? {}) as { spokenAt?: string; engine?: string };
                const chat = new Date(row.createdAt).getTime();
                return (
                  <li key={row.id} className="flex items-start gap-3 rounded-2xl bg-slate-50 px-3 py-2">
                    <TimePair spoken={p.spokenAt ? new Date(p.spokenAt).getTime() : chat} chat={chat} />
                    <span className="min-w-0 flex-1 break-words text-sm text-slate-800">{row.text}</span>
                  </li>
                );
              })}
        </ul>
      </section>

      {/* Ajustes */}
      <details className="group rounded-3xl border border-slate-200 bg-white shadow-sm" open={!session}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 sm:p-5">
          <span className="flex flex-col">
            <span className="text-base font-black text-slate-900">Ajustes</span>
            <span className="text-xs text-slate-500">
              {settings.engine === "gemini" ? "Gemini" : `Whisper ${WHISPER_MODELS[settings.whisperModel].label.toLowerCase()}`} · retraso {settings.delaySec} s
              {settings.save ? "" : " · modo prueba"}
            </span>
          </span>
          <ChevronDown className="h-5 w-5 text-slate-400 transition group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 border-t border-slate-100 p-4 sm:grid-cols-2 sm:p-5">
          <div className="flex flex-col gap-2 sm:col-span-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Motor (para cambiarlo, pausa primero)</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <EngineCard
                active={settings.engine === "gemini"}
                disabled={running || !status?.gemini.available}
                onClick={() => update({ engine: "gemini" })}
                icon={Sparkles}
                title="Gemini · el mejor"
                lines={[
                  status && !status.gemini.available ? "Falta GEMINI_API_KEY en Vercel." : "Muy buena calidad y escribe bien los @usuarios.",
                  "≈ US$0.35–0.50 por live de 4 h. El audio va a Google.",
                ]}
              />
              <EngineCard
                active={settings.engine === "whisper"}
                disabled={running}
                onClick={() => update({ engine: "whisper" })}
                icon={Cpu}
                title="Whisper · gratis"
                lines={[
                  "Corre en esta compu: gratis y nada sale de aquí.",
                  gpu ? (gpu.device === "webgpu" ? `Tarjeta gráfica detectada${gpu.fp16 ? " (rápida)" : ""}.` : "Sin tarjeta gráfica: será lento.") : "Revisando tu compu…",
                ]}
              />
            </div>
          </div>

          {settings.engine === "whisper" ? (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Modelo de Whisper</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(WHISPER_MODELS) as WhisperModel[]).map((key) => {
                  const m = WHISPER_MODELS[key];
                  const blocked = key === "turbo" && !(gpu?.device === "webgpu" && gpu.fp16);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={running || blocked}
                      onClick={() => update({ whisperModel: key })}
                      className={`flex flex-col gap-0.5 rounded-2xl border p-3 text-left text-xs transition disabled:opacity-40 ${
                        settings.whisperModel === key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      <span className="text-sm font-bold">{m.label}</span>
                      <span className={settings.whisperModel === key ? "text-slate-300" : "text-slate-500"}>
                        {m.size} · {blocked ? "tu compu no lo soporta" : m.note}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Micrófono</span>
            <select
              value={settings.deviceId}
              disabled={running}
              onChange={(e) => update({ deviceId: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">El predeterminado</option>
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Micrófono ${i + 1}`}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">El mismo que usas en OBS.</span>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Sensibilidad · {settings.sensitivity}</span>
            <input type="range" min={1} max={10} value={settings.sensitivity} onChange={(e) => update({ sensitivity: Number(e.target.value) })} />
            <span className="text-xs text-slate-500">Si agarra ruido, bájala; si se come palabras, súbela. La rayita roja de la barra es el umbral.</span>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Retraso del stream · {settings.delaySec} s</span>
            <input type="range" min={0} max={20} value={settings.delaySec} onChange={(e) => update({ delaySec: Number(e.target.value) })} />
            <span className="text-xs text-slate-500">Cuánto tarda el chat en escucharte. La frase se acomoda a esa hora, justo antes de las reacciones.</span>
          </label>

          <label className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3">
            <input type="checkbox" className="mt-1" checked={!settings.save} onChange={(e) => update({ save: !e.target.checked })} />
            <span className="flex flex-col">
              <span className="text-sm font-bold text-slate-800">Modo prueba</span>
              <span className="text-xs text-slate-500">Para probar el micrófono: transcribe pero no guarda nada, aunque haya live.</span>
            </span>
          </label>
        </div>
      </details>
    </div>
  );
}

const timeShort = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false });

function formatElapsed(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min ${sec} s`;
  return `${sec} s`;
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl bg-slate-50 p-3">
      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-lg font-black text-slate-900">{value}</span>
      <span className="text-[11px] text-slate-500">{sub}</span>
    </div>
  );
}

/** Hora en que lo dijo y hora en que el chat lo escuchó (la que se guarda). */
function TimePair({ spoken, chat }: { spoken: number; chat: number }) {
  return (
    <span className="flex w-[72px] shrink-0 flex-col pt-0.5 font-mono text-[11px] leading-tight">
      <span className="text-slate-600">{timeFmt.format(new Date(spoken))}</span>
      <span className="text-slate-400">→ {timeFmt.format(new Date(chat))}</span>
    </span>
  );
}

function HowTo() {
  const steps = [
    ["Antes del live", "Abre esta página en la compu donde está tu micrófono (con tu cuenta de Ohara) y dale «Empezar a escuchar». La primera vez el navegador pide permiso del micrófono: acéptalo."],
    ["Durante el live", "Déjalo prendido las 4 horas, no hay que tocar nada. Cuando el live empieza (la extensión de Palmstreet lo avisa), lo que dices se guarda solo. Los silencios no se mandan ni cuestan."],
    ["Si quieres decir algo que no quede", "Dale «Pausar» y luego «Reanudar». Si una frase salió mal, bórrala con el botón 🗑️ de la lista."],
    ["Al terminar", "Dale «Pausar» o cierra la pestaña. Ohara chan ya puede usar lo que dijiste («¿qué dije de…?»)."],
  ];
  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-sky-200 bg-sky-50 p-4 sm:p-5">
      <h2 className="text-base font-black text-sky-950">Cómo se usa</h2>
      <ol className="grid gap-2 sm:grid-cols-2">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3 rounded-2xl bg-white p-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-600 text-sm font-black text-white">{i + 1}</span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-bold text-slate-900">{title}</span>
              <span className="text-xs text-slate-600">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-sky-900">
        Cada frase se guarda con dos horas: cuando la dijiste y cuando el chat la escuchó (dicho + retraso del stream). Ohara chan usa la segunda para saber a qué le está
        respondiendo la gente.
      </p>
    </section>
  );
}

function EngineCard({
  active,
  disabled,
  onClick,
  icon: Icon,
  title,
  lines,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  icon: typeof Mic;
  title: string;
  lines: string[];
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed ${
        active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 hover:border-slate-400 disabled:opacity-50"
      }`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-black">{title}</span>
        {lines.map((line) => (
          <span key={line} className={`text-xs ${active ? "text-slate-300" : "text-slate-500"}`}>
            {line}
          </span>
        ))}
      </span>
    </button>
  );
}

function StateBadge({ state, live }: { state: Item["state"]; live: boolean }) {
  const map: Record<Item["state"], [string, string]> = {
    cola: ["En cola", "bg-slate-200 text-slate-600"],
    transcribiendo: ["…", "bg-sky-100 text-sky-700"],
    guardado: ["Guardado", "bg-emerald-100 text-emerald-700"],
    prueba: [live ? "No guardado" : "Sin live", "bg-amber-100 text-amber-800"],
    vacío: ["Vacío", "bg-slate-100 text-slate-500"],
    error: ["Error", "bg-rose-100 text-rose-700"],
  };
  const [label, tone] = map[state];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>{label}</span>;
}
