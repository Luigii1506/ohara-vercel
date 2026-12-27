/**
 * Micrófono → trozos de voz (16 kHz mono) cortados en las pausas.
 *
 * Detector de voz por energía con piso de ruido adaptable: solo se manda lo
 * que suena a habla (no silencio, ni el ruido de fondo constante). Cada trozo
 * lleva cuándo empezó a hablar y cuánto duró.
 *
 * Las frases cortas se juntan en trozos de ~12 s (cada envío a Gemini repite
 * las instrucciones y la lista de nombres: menos envíos = más barato). Un trozo
 * se cierra en una pausa normal cuando ya es largo, o en una pausa larga. Los
 * silencios de en medio se recortan a 300 ms (no se paga audio callado).
 */

export const TARGET_RATE = 16000;
const FRAME_MS = 30;

/**
 * `timeMap`: [ms del audio, ms reales desde spokenAt] en cada pausa recortada.
 * El audio va sin silencios largos; con esto el servidor pone cada parte de lo
 * que dijo en su hora real.
 */
export type VoiceSegment = { id: string; samples: Float32Array; spokenAt: number; durationMs: number; timeMap: [number, number][] };

export type VadSettings = {
  /** 1 (solo voz fuerte) – 10 (agarra todo). */
  sensitivity: number;
  /** Pausa normal entre frases: cierra el trozo solo si ya llegó a targetMs. */
  silenceMs: number;
  /** Pausa larga: cierra el trozo aunque sea corto. */
  longSilenceMs: number;
  /** Largo buscado de cada trozo (audio). */
  targetMs: number;
  /** Tope de reloj: un trozo no abarca más de esto aunque tenga poco audio. */
  maxWallMs: number;
  /** Tope de audio: se corta aunque siga hablando. */
  maxMs: number;
  minSpeechMs: number;
  preRollMs: number;
  /** Cuánto de cada pausa se queda dentro del trozo. */
  keepPauseMs: number;
};

export const DEFAULT_VAD: VadSettings = {
  sensitivity: 6,
  silenceMs: 700,
  longSilenceMs: 2500,
  targetMs: 12_000,
  maxWallMs: 25_000,
  maxMs: 25_000,
  minSpeechMs: 500,
  preRollMs: 300,
  keepPauseMs: 300,
};

export type LevelInfo = { rms: number; threshold: number; speaking: boolean };

const WORKLET = `
class OharaTap extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.size = options.processorOptions.frameSize;
    this.buf = new Float32Array(this.size);
    this.n = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.size) { this.port.postMessage(this.buf.slice()); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("ohara-tap", OharaTap);
`;

function resample(input: Float32Array, from: number, to: number) {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const pos = i * ratio;
    const left = Math.floor(pos);
    const right = Math.min(left + 1, input.length - 1);
    out[i] = input[left] + (input[right] - input[left]) * (pos - left);
  }
  return out;
}

function concat(frames: Float32Array[]) {
  const total = frames.reduce((n, f) => n + f.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const f of frames) {
    out.set(f, offset);
    offset += f.length;
  }
  return out;
}

const rmsOf = (frame: Float32Array) => {
  let sum = 0;
  for (let i = 0; i < frame.length; i += 1) sum += frame[i] * frame[i];
  return Math.sqrt(sum / frame.length);
};

export class VoiceCapture {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private rate = TARGET_RATE;
  private settings: VadSettings;

  // Estado del detector.
  private floor = 0.003;
  private preRoll: Float32Array[] = [];
  private segment: Float32Array[] = [];
  private speaking = false;
  private above = 0;
  private silence = 0;
  private voiced = 0;
  private startedAt = 0;
  private timeMap: [number, number][] = [];
  private skipped = false;
  private frameCount = 0;

  constructor(
    private readonly opts: {
      deviceId?: string;
      settings?: Partial<VadSettings>;
      onSegment: (segment: VoiceSegment) => void;
      onLevel?: (level: LevelInfo) => void;
    }
  ) {
    this.settings = { ...DEFAULT_VAD, ...opts.settings };
  }

  setSettings(settings: Partial<VadSettings>) {
    this.settings = { ...this.settings, ...settings };
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: this.opts.deviceId ? { exact: this.opts.deviceId } : undefined,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    try {
      this.ctx = new AudioContext({ sampleRate: TARGET_RATE });
    } catch {
      this.ctx = new AudioContext();
    }
    this.rate = this.ctx.sampleRate;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, "ohara-tap", {
      processorOptions: { frameSize: Math.round((this.rate * FRAME_MS) / 1000) },
    });
    this.node.port.onmessage = (event: MessageEvent<Float32Array>) => this.onFrame(event.data);
    // El nodo tiene que llegar al destino para que el navegador lo procese (en silencio).
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    source.connect(this.node);
    this.node.connect(mute);
    mute.connect(this.ctx.destination);
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  /** El micrófono tal cual (48 kHz): lo que oyen en los juegos (useAire.ts). */
  get track() {
    return this.stream?.getAudioTracks()[0] ?? null;
  }

  /** Detiene; si estaba hablando, manda lo último. */
  async stop() {
    if (this.speaking) this.finish(true);
    this.node?.port.close();
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    await this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.stream = null;
    this.node = null;
  }

  private threshold() {
    const s = Math.min(Math.max(this.settings.sensitivity, 1), 10);
    const base = 0.004 + (10 - s) * 0.0018;
    return Math.max(this.floor * (2.2 + (10 - s) * 0.35), base);
  }

  private onFrame(frame: Float32Array) {
    const rms = rmsOf(frame);
    const threshold = this.threshold();
    const preRollFrames = Math.ceil(this.settings.preRollMs / FRAME_MS);

    if (!this.speaking) {
      this.preRoll.push(frame);
      if (this.preRoll.length > preRollFrames) this.preRoll.shift();
      // El piso de ruido solo se ajusta mientras no habla (y sin dejarse jalar por golpes).
      this.floor = this.floor * 0.97 + Math.min(rms, this.floor * 3) * 0.03;
      this.above = rms > threshold ? this.above + 1 : 0;
      if (this.above >= 3) {
        this.speaking = true;
        this.segment = [...this.preRoll];
        this.startedAt = Date.now() - this.segment.length * FRAME_MS;
        this.timeMap = [[0, 0]];
        this.skipped = false;
        this.preRoll = [];
        this.silence = 0;
        this.voiced = this.above;
      }
    } else {
      if (rms > threshold * 0.7) {
        this.silence = 0;
        this.voiced += 1;
        this.keep(frame);
      } else {
        this.silence += 1;
        // De cada pausa solo se guarda un respiro; el resto no se manda.
        if (this.silence * FRAME_MS <= this.settings.keepPauseMs) this.keep(frame);
        else this.skipped = true;
      }
      const audioMs = this.segment.length * FRAME_MS;
      const wallMs = Date.now() - this.startedAt;
      const silentMs = this.silence * FRAME_MS;
      const longEnough = audioMs >= this.settings.targetMs || wallMs >= this.settings.maxWallMs;
      if (silentMs >= this.settings.longSilenceMs || (silentMs >= this.settings.silenceMs && longEnough)) this.finish(true);
      else if (audioMs >= this.settings.maxMs) this.finish(false);
    }

    this.frameCount += 1;
    if (this.frameCount % 3 === 0) this.opts.onLevel?.({ rms, threshold, speaking: this.speaking });
  }

  /** Guarda un cuadro; si antes se saltó una pausa, anota dónde cae en el reloj. */
  private keep(frame: Float32Array) {
    if (this.skipped) {
      this.timeMap.push([this.segment.length * FRAME_MS, Math.max(0, Date.now() - this.startedAt - FRAME_MS)]);
      this.skipped = false;
    }
    this.segment.push(frame);
  }

  /** Cierra el trozo. `ended`: terminó de hablar (si no, se cortó por largo y sigue). */
  private finish(ended: boolean) {
    // Las pausas ya vienen recortadas al guardar los cuadros.
    const frames = this.segment;
    const voicedMs = this.voiced * FRAME_MS;
    if (voicedMs >= this.settings.minSpeechMs && frames.length) {
      const samples = resample(concat(frames), this.rate, TARGET_RATE);
      this.opts.onSegment({
        id: `${this.startedAt}-${Math.random().toString(36).slice(2, 8)}`,
        samples,
        spokenAt: this.startedAt,
        durationMs: Math.round((samples.length / TARGET_RATE) * 1000),
        timeMap: this.timeMap.slice(0, 300),
      });
    }
    this.segment = [];
    this.timeMap = [[0, 0]];
    this.skipped = false;
    this.voiced = 0;
    this.silence = 0;
    if (ended) {
      this.speaking = false;
      this.above = 0;
    } else {
      this.startedAt = Date.now();
    }
  }
}

/** WAV PCM 16 bits mono. */
export function encodeWav(samples: Float32Array, sampleRate = TARGET_RATE) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}
