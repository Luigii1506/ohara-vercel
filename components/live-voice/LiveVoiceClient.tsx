"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Cpu, Headphones, Loader2, Mic, Pause, Sparkles, Trash2 } from "lucide-react";
import { useAire, type Aire } from "./useAire";
import { encodeWav, VoiceCapture, type LevelInfo, type VoiceSegment } from "./audio";
import { detectWhisperDevice, WhisperEngine, WHISPER_MODELS, type WhisperDevice, type WhisperModel } from "./whisper";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioIconButton,
  StudioPage,
  StudioSelect,
  StudioStat,
  StudioToolbar,
} from "@/components/studio/ui";

/**
 * Voz del live: transcribe lo que dice Ohara mientras transmite y lo guarda
 * con su hora junto al chat, para que Ohara chan (Muse) sepa a qué le
 * responde la gente. Ver lib/live-assistant/voice.ts.
 */

type Engine = "gemini" | "whisper";
type Settings = { engine: Engine; whisperModel: WhisperModel; deviceId: string; delaySec: number; sensitivity: number; save: boolean; /** Que lo oigan en los juegos durante el live. */ games: boolean };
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
const DEFAULTS: Settings = { engine: "gemini", whisperModel: "small", deviceId: "", delaySec: 5, sensitivity: 6, save: true, games: true };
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

export type LiveVoiceHandle = {
  toggle: () => void;
};

/** onRunningChange / onStateChange: Ohara Studio controla «Mic» en 1 clic desde el encabezado. */
const LiveVoiceClient = forwardRef<
  LiveVoiceHandle,
  {
    onRunningChange?: (running: boolean) => void;
    /** `oyen` = cuántos lo oyen en los juegos; null = su voz no va al aire ahí. */
    onStateChange?: (state: { running: boolean; starting: boolean; oyen: number | null }) => void;
    autoStart?: boolean;
  }
>(function LiveVoiceClient({ onRunningChange, onStateChange, autoStart = false }, ref) {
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

  // La misma voz, en los juegos (dueño 2026-12-26): quien se sale de Palmstreet a jugar lo sigue oyendo.
  const [mic, setMic] = useState<MediaStreamTrack | null>(null);
  const [testAire, setTestAire] = useState(false);
  const aire = useAire({ mic: running ? mic : null, speaking: level.speaking, on: settings.games, test: testAire });
  const oyen = aire.state === "aire" ? aire.oyen : null;

  useEffect(() => {
    onRunningChange?.(running);
    onStateChange?.({ running, starting, oyen });
  }, [running, starting, oyen, onRunningChange, onStateChange]);

  const autoStartedRef = useRef(false);
  useEffect(() => {
    const loaded = loadSettings();
    settingsRef.current = loaded;
    setSettings(loaded);
    detectWhisperDevice().then(setGpu);
    navigator.mediaDevices?.enumerateDevices().then((list) => setDevices(list.filter((d) => d.kind === "audioinput")));
    if (autoStart && !autoStartedRef.current) {
      autoStartedRef.current = true;
      window.setTimeout(() => {
        void startRef.current();
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<Settings>) =>
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(STORAGE, JSON.stringify(next));
      if (patch.sensitivity !== undefined) captureRef.current?.setSettings({ sensitivity: patch.sensitivity });
      return next;
    });

  const statusInFlight = useRef(false);
  const loadStatus = useCallback(async () => {
    if (statusInFlight.current) return;
    statusInFlight.current = true;
    try {
      const res = await fetch("/api/admin/live-voice", { cache: "no-store" });
      if (res.ok) setStatus(await res.json());
    } finally {
      statusInFlight.current = false;
    }
  }, []);
  useEffect(() => {
    loadStatus();
    const t = window.setInterval(() => {
      // Solo consulta cada 10s si la pestaña está visible y (el micro está activo o estamos en /ajustes/voz).
      if (document.visibilityState !== "visible") return;
      if (!running && !window.location.pathname.includes("/voz")) return;
      loadStatus();
    }, 10_000);
    const onVisible = () => {
      if (document.visibilityState === "visible" && (running || window.location.pathname.includes("/voz"))) {
        loadStatus();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadStatus, running]);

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
    if (starting || running) return;
    const current = settingsRef.current;
    setError(null);
    setStarting(true);
    try {
      if (current.engine === "whisper") {
        const device = gpu ?? (await detectWhisperDevice());
        const model = current.whisperModel === "turbo" && !(device.device === "webgpu" && device.fp16) ? "small" : current.whisperModel;
        if (model !== current.whisperModel) update({ whisperModel: model });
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
        deviceId: current.deviceId || undefined,
        settings: { sensitivity: current.sensitivity },
        onSegment,
        onLevel: setLevel,
      });
      await capture.start();
      captureRef.current = capture;
      setMic(capture.track);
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
    setMic(null);
    setTestAire(false);
    setRunning(false);
    setLevel({ rms: 0, threshold: level.threshold, speaking: false });
    await wakeRef.current?.release().catch(() => {});
    wakeRef.current = null;
    // Whisper se queda cargado hasta que termine la cola.
  };

  const startRef = useRef(start);
  const stopRef = useRef(stop);
  startRef.current = start;
  stopRef.current = stop;

  useImperativeHandle(
    ref,
    () => ({
      toggle: () => {
        if (starting) return;
        if (running) void stopRef.current();
        else void startRef.current();
      },
    }),
    [running, starting]
  );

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
      ? { tone: "amber", title: "Modo prueba", text: "Escuchando, pero no se guarda nada (activaste el modo prueba a la derecha)." }
      : live
        ? { tone: "emerald", title: target?.sandbox ? "Guardando en el sandbox" : "Guardando en el live", text: "Todo lo que digas queda con su hora junto al chat. Puedes cambiar de sección en Studio sin apagar el micrófono." }
        : { tone: "sky", title: "Escuchando · esperando el live", text: "Todavía no hay live al aire, así que esto no se guarda. En cuanto empiece el live se guarda solo." };
  const heroTone: Record<string, string> = {
    slate: "border-st-border bg-st-hover text-st-text",
    amber: "border-st-warn-line bg-st-warn-soft text-st-warn-ink",
    emerald: "border-st-ok-line bg-st-ok-soft text-st-ok-ink",
    sky: "border-st-info-line bg-st-info-soft text-st-info-ink",
  };

  return (
    <StudioPage size="default">
      <StudioToolbar
        left={
          <span className="text-xs text-st-subtle">
            Lo que dices se transcribe y se guarda con su hora junto al chat para Ohara chan. También puedes prenderla en 1 clic desde el botón <b>Voz</b> arriba.
          </span>
        }
        right={
          <StudioButton variant="secondary" size="sm" onClick={() => setShowHelp((v) => !v)}>
            {showHelp ? "Ocultar ayuda" : "¿Cómo se usa?"}
          </StudioButton>
        }
      />

      {showHelp ? <HowTo /> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        {/* Columna izquierda: Estado + Mic + Frases */}
        <div className="flex min-w-0 flex-col gap-4">
          <StudioCard>
            <StudioCardBody className="flex flex-col gap-4">
              <div className={`flex flex-col gap-1 rounded-xl border p-3.5 ${heroTone[hero.tone]}`}>
                <div className="flex flex-wrap items-center gap-2">
                  {running ? (
                    <span className={`h-2 w-2 shrink-0 rounded-full ${live && settings.save ? "animate-pulse bg-st-ok-dot" : "bg-st-info-dot"}`} />
                  ) : null}
                  <span className="text-sm font-semibold">{hero.title}</span>
                </div>
                <p className="text-xs">{hero.text}</p>
              </div>

              <div className="flex flex-col items-center gap-3 sm:flex-row">
                <StudioButton
                  id="voice-toggle"
                  variant={running ? "secondary" : "primary"}
                  size="lg"
                  disabled={starting}
                  onClick={running ? stop : start}
                  className="w-full sm:w-56"
                >
                  {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : running ? <Pause className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {starting ? "Preparando…" : running ? "Pausar" : session ? "Reanudar" : "Empezar a escuchar"}
                </StudioButton>
                <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
                  <div className="relative h-3 overflow-hidden rounded-full bg-st-muted">
                    <div className={`h-full rounded-full transition-[width] duration-75 ${level.speaking ? "bg-st-ok-dot" : "bg-st-faint"}`} style={{ width: `${meter * 100}%` }} />
                    <div className="absolute top-0 h-full w-0.5 bg-st-live-dot" style={{ left: `${mark * 100}%` }} title="Umbral de voz" />
                  </div>
                  <span className="text-xs text-st-subtle">
                    {running ? (level.speaking ? "Escuchando voz…" : "Esperando que hables") : "Micrófono apagado"}
                  </span>
                </div>
              </div>

              {session ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StudioStat label="Desde" value={timeShort.format(new Date(session.startedAt))} sub={formatElapsed(now - session.startedAt)} />
                  <StudioStat label="Frases" value={String(savedCount)} sub={queue ? `${queue} en cola` : "al día"} />
                  <StudioStat label="Hablando" value={formatElapsed(usage.voiceMs)} sub="solo voz" />
                  <StudioStat
                    label="Costo"
                    value={settings.engine === "gemini" ? `US$${geminiCost.toFixed(2)}` : "Gratis"}
                    sub={settings.engine === "gemini" ? "Gemini aprox." : "Whisper local"}
                  />
                </div>
              ) : null}

              {whisperLoad ? (
                <div className="flex flex-col gap-1.5 rounded-lg border border-st-info-line bg-st-info-soft p-3 text-xs text-st-info-ink">
                  <span className="font-semibold">Descargando Whisper ({WHISPER_MODELS[settings.whisperModel].size}, solo la primera vez)…</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-st-info-soft">
                    <div className="h-full bg-st-info-dot transition-all" style={{ width: `${whisperLoad.percent}%` }} />
                  </div>
                  <span>{whisperLoad.label}</span>
                </div>
              ) : null}
              {settings.engine === "whisper" && queue > 4 ? (
                <StudioBanner tone="warning">Whisper va atrasado ({queue} en cola): usa un modelo más chico o Gemini.</StudioBanner>
              ) : null}
              {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
              {geminiDown && settings.engine === "gemini" ? (
                <StudioBanner tone="danger">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{geminiDown}</span>
                    <StudioButton
                      variant="danger"
                      size="xs"
                      onClick={async () => {
                        const wasRunning = running;
                        if (wasRunning) await stop();
                        update({ engine: "whisper" });
                        setGeminiDown(null);
                        if (wasRunning) window.setTimeout(() => start(), 50);
                      }}
                    >
                      Cambiar a Whisper (gratis)
                    </StudioButton>
                  </div>
                </StudioBanner>
              ) : null}

              <p className="flex items-start gap-2 text-xs text-st-subtle">
                <Headphones className="mt-0.5 h-3.5 w-3.5 shrink-0 text-st-subtle" />
                Usa audífonos para Ohara chan (si su voz sale por bocinas se transcribe como si fueras tú). Puedes cambiar de sección dentro de Studio sin apagar la voz.
              </p>
            </StudioCardBody>
          </StudioCard>

          {/* Frases */}
          <StudioCard>
            <StudioCardHeader
              title={items.length ? "Lo que vas diciendo" : "Guardado en este live"}
              description={`Dicho → el chat lo oyó (+${settings.delaySec} s)`}
            />
            <StudioCardBody>
              {!items.length && !status?.recent.length ? (
                <p className="py-8 text-center text-xs text-st-subtle">Cuando empieces a escuchar, aquí aparece cada frase con su hora.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {items.length
                    ? items.map((item) => (
                        <li key={item.id} className={`flex items-start gap-3 rounded-lg border px-3 py-2 ${item.state === "error" ? "border-st-live-line bg-st-live-soft" : "border-st-border-soft bg-st-hover/70"}`}>
                          <TimePair spoken={item.spokenAt} chat={item.chatAt} />
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className={`whitespace-pre-line break-words text-sm ${item.text ? "text-st-ink" : "italic text-st-subtle"}`}>
                              {item.text ??
                                (item.state === "cola" ? "En cola…" : item.state === "transcribiendo" ? "Transcribiendo…" : item.state === "vacío" ? "(no se entendió voz)" : item.error)}
                            </span>
                            <span className="text-[11px] tabular-nums text-st-subtle">
                              {item.engine === "gemini" ? "Gemini" : "Whisper"} · {(item.durationMs / 1000).toFixed(1)} s{item.ms ? ` · listo en ${(item.ms / 1000).toFixed(1)} s` : ""}
                            </span>
                          </div>
                          <StateBadge state={item.state} live={live} />
                          {item.eventId ? (
                            <StudioIconButton
                              size="sm"
                              variant="danger-ghost"
                              title="Borrar del live"
                              aria-label="Borrar del live"
                              onClick={() => remove(item)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </StudioIconButton>
                          ) : null}
                        </li>
                      ))
                    : status?.recent.map((row) => {
                        const p = (row.payload ?? {}) as { spokenAt?: string; engine?: string };
                        const chat = new Date(row.createdAt).getTime();
                        return (
                          <li key={row.id} className="flex items-start gap-3 rounded-lg border border-st-border-soft bg-st-hover/70 px-3 py-2">
                            <TimePair spoken={p.spokenAt ? new Date(p.spokenAt).getTime() : chat} chat={chat} />
                            <span className="min-w-0 flex-1 break-words text-sm text-st-ink">{row.text}</span>
                          </li>
                        );
                      })}
                </ul>
              )}
            </StudioCardBody>
          </StudioCard>
        </div>

        {/* Columna derecha: Ajustes */}
        <div className="flex min-w-0 flex-col gap-4">
        <AireCard aire={aire} running={running} on={settings.games} onToggle={(games) => update({ games })} test={testAire} onTest={setTestAire} />
        <StudioCard className="h-fit">
          <StudioCardHeader
            title="Ajustes de voz"
            description={`${settings.engine === "gemini" ? "Gemini" : `Whisper ${WHISPER_MODELS[settings.whisperModel].label.toLowerCase()}`} · retraso ${settings.delaySec} s${settings.save ? "" : " · prueba"}`}
          />
          <StudioCardBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-st-subtle">Motor (pausa primero para cambiarlo)</span>
              <div className="flex flex-col gap-2">
                <EngineCard
                  active={settings.engine === "gemini"}
                  disabled={running || !status?.gemini.available}
                  onClick={() => update({ engine: "gemini" })}
                  icon={Sparkles}
                  title="Gemini · recomendado"
                  lines={[
                    status && !status.gemini.available ? "Falta GEMINI_API_KEY en Vercel." : "Muy buena calidad y escribe bien los @usuarios.",
                    "≈ US$0.35–0.50 por live de 4 h.",
                  ]}
                />
                <EngineCard
                  active={settings.engine === "whisper"}
                  disabled={running}
                  onClick={() => update({ engine: "whisper" })}
                  icon={Cpu}
                  title="Whisper · local y gratis"
                  lines={[
                    "Corre en tu compu sin mandar audio afuera.",
                    gpu ? (gpu.device === "webgpu" ? `GPU detectada${gpu.fp16 ? " (rápida)" : ""}.` : "Sin GPU: será lento.") : "Revisando tu compu…",
                  ]}
                />
              </div>
            </div>

            {settings.engine === "whisper" ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-st-subtle">Modelo de Whisper</span>
                <div className="grid gap-1.5">
                  {(Object.keys(WHISPER_MODELS) as WhisperModel[]).map((key) => {
                    const m = WHISPER_MODELS[key];
                    const blocked = key === "turbo" && !(gpu?.device === "webgpu" && gpu.fp16);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={running || blocked}
                        onClick={() => update({ whisperModel: key })}
                        className={`flex flex-col gap-0.5 rounded-lg border p-2.5 text-left text-xs transition-colors disabled:opacity-40 ${
                          settings.whisperModel === key ? "border-st-primary bg-st-primary text-st-on-primary" : "border-st-border hover:border-st-subtle/40"
                        }`}
                      >
                        <span className="font-semibold">{m.label}</span>
                        <span className={settings.whisperModel === key ? "text-st-on-primary/70" : "text-st-subtle"}>
                          {m.size} · {blocked ? "tu compu no lo soporta" : m.note}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-st-subtle">Micrófono</span>
              <StudioSelect
                value={settings.deviceId}
                disabled={running}
                onChange={(e) => update({ deviceId: e.target.value })}
              >
                <option value="">El predeterminado</option>
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Micrófono ${i + 1}`}
                  </option>
                ))}
              </StudioSelect>
              <span className="text-[11px] text-st-subtle">El mismo que usas en OBS.</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between text-xs font-medium text-st-subtle">
                <span>Sensibilidad</span>
                <span className="tabular-nums text-st-ink">{settings.sensitivity}</span>
              </span>
              <input type="range" min={1} max={10} value={settings.sensitivity} onChange={(e) => update({ sensitivity: Number(e.target.value) })} className="accent-st-ink" />
              <span className="text-[11px] text-st-subtle">Si agarra ruido, bájala; si se come palabras, súbela.</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between text-xs font-medium text-st-subtle">
                <span>Retraso del stream</span>
                <span className="tabular-nums text-st-ink">{settings.delaySec} s</span>
              </span>
              <input type="range" min={0} max={20} value={settings.delaySec} onChange={(e) => update({ delaySec: Number(e.target.value) })} className="accent-st-ink" />
              <span className="text-[11px] text-st-subtle">Cuánto tarda el chat en escucharte.</span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-st-border bg-st-hover/70 p-3">
              <input type="checkbox" className="mt-0.5 accent-st-ink" checked={!settings.save} onChange={(e) => update({ save: !e.target.checked })} />
              <span className="flex flex-col">
                <span className="text-xs font-semibold text-st-ink">Modo prueba</span>
                <span className="text-[11px] text-st-subtle">Transcribe pero no guarda nada, aunque haya live.</span>
              </span>
            </label>
          </StudioCardBody>
        </StudioCard>
        </div>
      </div>
    </StudioPage>
  );
});

/** Tu voz en los juegos: si va al aire, cuántos te oyen y cómo probarlo antes del live. */
function AireCard({ aire, running, on, onToggle, test, onTest }: { aire: Aire; running: boolean; on: boolean; onToggle: (on: boolean) => void; test: boolean; onTest: (on: boolean) => void }) {
  const says: Record<Aire["state"], { tone: "neutral" | "success" | "warning" | "danger" | "info"; badge: string; text: string }> = {
    off: { tone: "neutral", badge: "Apagada", text: on ? "Prende tu voz con «Empezar a escuchar» y sale sola durante el live." : "Quien esté jugando no te oye." },
    espera: { tone: "neutral", badge: "Esperando el live", text: "Sale sola cuando empiece el live y se corta sola cuando termine." },
    conectando: { tone: "info", badge: "Conectando", text: "Un momento…" },
    aire: { tone: "success", badge: "Al aire", text: `${aire.oyen === 1 ? "1 persona te oye" : `${aire.oyen} personas te oyen`} · ${aire.leen} en Juegos viendo el chat.` },
    otra: { tone: "warning", badge: "En otra pestaña", text: "Tu voz sale desde otra pestaña o computadora. Para traerla aquí, pausa y vuelve a prender." },
    falta: { tone: "warning", badge: "Falta conectarla", text: "Faltan las llaves de Cloudflare Realtime en el servidor de los juegos. El chat sí funciona." },
    falla: { tone: "danger", badge: "Sin conexión", text: "No se pudo mandar tu voz. Se sigue intentando sola." },
  };
  const now = says[aire.state];
  return (
    <StudioCard className="h-fit">
      <StudioCardHeader title="Tu voz en los juegos" actions={<StudioBadge tone={now.tone}>{now.badge}</StudioBadge>} />
      <StudioCardBody className="flex flex-col gap-3">
        <p className="text-xs text-st-text" aria-live="polite">
          {now.text}
        </p>
        <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-st-ink">
          <input type="checkbox" className="accent-st-ink" checked={on} onChange={(e) => onToggle(e.target.checked)} />
          Que me oigan mientras juegan
        </label>
        {on && running ? (
          <div className="flex flex-col gap-1.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-st-ink">
              <input type="checkbox" className="accent-st-ink" checked={test} onChange={(e) => onTest(e.target.checked)} />
              Probar sin live
            </label>
            {test ? (
              <span className="text-[11px] text-st-subtle">
                Abre <b className="select-all text-st-ink">oharatcg.com/juegos#vivo</b> en tu teléfono y toca «Oír a Ohara». Apágalo al terminar.
              </span>
            ) : null}
          </div>
        ) : null}
      </StudioCardBody>
    </StudioCard>
  );
}

export default LiveVoiceClient;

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

/** Hora en que lo dijo y hora en que el chat lo escuchó (la que se guarda). */
function TimePair({ spoken, chat }: { spoken: number; chat: number }) {
  return (
    <span className="flex w-[72px] shrink-0 flex-col pt-0.5 font-mono text-[11px] leading-tight">
      <span className="text-st-subtle">{timeFmt.format(new Date(spoken))}</span>
      <span className="text-st-subtle">→ {timeFmt.format(new Date(chat))}</span>
    </span>
  );
}

function HowTo() {
  const steps = [
    ["Antes del live", "Prende el botón «Voz» arriba a la derecha (o dale Empezar aquí). La primera vez el navegador pide permiso de micrófono."],
    ["Durante el live", "Déjalo prendido todo el live. Cuando empieza el stream lo que dices se guarda solo; los silencios no se mandan ni cuestan."],
    ["Si algo no debe quedar", "Pausa y reanuda cuando quieras, o borra cualquier frase de la lista con el ícono de basura."],
    ["Al terminar", "Pausa el micrófono o cierra la pestaña. Ohara chan ya recuerda todo lo que dijiste."],
  ];
  return (
    <StudioCard>
      <StudioCardHeader title="Cómo se usa la voz del live" />
      <StudioCardBody className="flex flex-col gap-3">
        <ol className="grid gap-2.5 sm:grid-cols-2">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-2.5 rounded-lg border border-st-border/80 bg-st-hover/70 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-st-primary text-xs font-semibold text-st-on-primary">{i + 1}</span>
              <span className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-st-ink">{title}</span>
                <span className="text-xs text-st-subtle">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </StudioCardBody>
    </StudioCard>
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
      className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed ${
        active ? "border-st-primary bg-st-primary text-st-on-primary" : "border-st-border hover:border-st-subtle/40 disabled:opacity-50"
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold">{title}</span>
        {lines.map((line) => (
          <span key={line} className={`text-[11px] ${active ? "text-st-on-primary/65" : "text-st-subtle"}`}>
            {line}
          </span>
        ))}
      </span>
    </button>
  );
}

function StateBadge({ state, live }: { state: Item["state"]; live: boolean }) {
  const map: Record<Item["state"], [string, "neutral" | "info" | "success" | "warning" | "danger"]> = {
    cola: ["En cola", "neutral"],
    transcribiendo: ["…", "info"],
    guardado: ["Guardado", "success"],
    prueba: [live ? "No guardado" : "Sin live", "warning"],
    vacío: ["Vacío", "neutral"],
    error: ["Error", "danger"],
  };
  const [label, tone] = map[state];
  return <StudioBadge tone={tone}>{label}</StudioBadge>;
}
