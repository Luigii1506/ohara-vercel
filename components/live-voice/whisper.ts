/**
 * Whisper en el navegador (gratis y privado): transformers.js en un Web Worker.
 * Usa la tarjeta gráfica (WebGPU) si hay; si no, el procesador (WASM, lento).
 * El modelo se descarga una vez y queda en la caché del navegador.
 */

const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

export const WHISPER_MODELS = {
  base: { id: "onnx-community/whisper-base", label: "Rápido (base)", size: "~150 MB", note: "Cualquier compu; se equivoca más." },
  small: { id: "onnx-community/whisper-small", label: "Bueno (small)", size: "~500 MB", note: "Recomendado con tarjeta gráfica." },
  turbo: { id: "onnx-community/whisper-large-v3-turbo", label: "El mejor (turbo)", size: "~1 GB", note: "Solo compu potente (Mac M o GPU dedicada)." },
} as const;
export type WhisperModel = keyof typeof WHISPER_MODELS;

export type WhisperDevice = { device: "webgpu" | "wasm"; fp16: boolean };

/** ¿Qué puede usar esta compu? */
export async function detectWhisperDevice(): Promise<WhisperDevice> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string> } | null> } }).gpu;
  if (!gpu) return { device: "wasm", fp16: false };
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { device: "wasm", fp16: false };
    return { device: "webgpu", fp16: adapter.features.has("shader-f16") };
  } catch {
    return { device: "wasm", fp16: false };
  }
}

const WORKER_SOURCE = `
import { pipeline, env } from "${TRANSFORMERS_URL}";
env.allowLocalModels = false;
let asr = null;
let loadedKey = null;
async function load(model, device, fp16) {
  const key = model + "|" + device + "|" + fp16;
  if (asr && loadedKey === key) return;
  asr = null;
  // Encoder en fp32: en fp16 whisper-base/small sacan basura (">> >> >>", "¿").
  // Solo turbo va en fp16 (en fp32 pesaría ~2.5 GB).
  const dtype = device === "webgpu"
    ? { encoder_model: fp16 && model.includes("turbo") ? "fp16" : "fp32", decoder_model_merged: "q4" }
    : "q8";
  asr = await pipeline("automatic-speech-recognition", model, {
    device,
    dtype,
    progress_callback: (p) => self.postMessage({ type: "progress", p }),
  });
  loadedKey = key;
}
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") {
      await load(data.model, data.device, data.fp16);
      self.postMessage({ type: "ready" });
    } else if (data.type === "transcribe") {
      await load(data.model, data.device, data.fp16);
      const started = performance.now();
      const out = await asr(data.audio, { language: "spanish", task: "transcribe" });
      const text = Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text;
      self.postMessage({ type: "result", id: data.id, text, ms: Math.round(performance.now() - started) });
    }
  } catch (error) {
    self.postMessage({ type: "error", id: data.id, message: String((error && error.message) || error) });
  }
};
`;

type Progress = { status?: string; file?: string; progress?: number; loaded?: number; total?: number };

export class WhisperEngine {
  private worker: Worker;
  private pending = new Map<string, { resolve: (r: { text: string; ms: number }) => void; reject: (e: Error) => void }>();
  private readyPromise: Promise<void> | null = null;
  private files = new Map<string, { loaded: number; total: number }>();

  constructor(
    private readonly model: WhisperModel,
    private readonly device: WhisperDevice,
    private readonly onProgress?: (percent: number, label: string) => void
  ) {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    this.worker = new Worker(url, { type: "module" });
    URL.revokeObjectURL(url);
    this.worker.onmessage = (event) => this.onMessage(event.data);
    this.worker.onerror = (event) => {
      const error = new Error(event.message || "Whisper no pudo arrancar");
      this.pending.forEach((p) => p.reject(error));
      this.pending.clear();
    };
  }

  private onMessage(data: { type: string; id?: string; text?: string; ms?: number; message?: string; p?: Progress }) {
    if (data.type === "progress" && data.p) {
      const p = data.p;
      if (p.file && p.total) this.files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
      const all = Array.from(this.files.values());
      const total = all.reduce((n, f) => n + f.total, 0);
      const loaded = all.reduce((n, f) => n + f.loaded, 0);
      if (total) this.onProgress?.(Math.round((loaded / total) * 100), `${Math.round(loaded / 1e6)} / ${Math.round(total / 1e6)} MB`);
      return;
    }
    if (!data.id) return;
    const waiter = this.pending.get(data.id);
    if (!waiter) return;
    this.pending.delete(data.id);
    if (data.type === "result") waiter.resolve({ text: data.text ?? "", ms: data.ms ?? 0 });
    else waiter.reject(new Error(data.message ?? "Whisper falló"));
  }

  /** Descarga y prepara el modelo (la primera vez tarda). */
  ready() {
    this.readyPromise ??= new Promise<void>((resolve, reject) => {
      const onReady = (event: MessageEvent) => {
        if (event.data?.type === "ready") {
          this.worker.removeEventListener("message", onReady);
          resolve();
        } else if (event.data?.type === "error" && !event.data.id) {
          this.worker.removeEventListener("message", onReady);
          reject(new Error(event.data.message));
        }
      };
      this.worker.addEventListener("message", onReady);
      this.worker.postMessage({ type: "load", model: WHISPER_MODELS[this.model].id, device: this.device.device, fp16: this.device.fp16 });
    });
    return this.readyPromise;
  }

  transcribe(id: string, samples: Float32Array) {
    return new Promise<{ text: string; ms: number }>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const audio = samples.slice();
      this.worker.postMessage(
        { type: "transcribe", id, audio, model: WHISPER_MODELS[this.model].id, device: this.device.device, fp16: this.device.fp16 },
        [audio.buffer]
      );
    });
  }

  dispose() {
    this.worker.terminate();
    this.pending.forEach((p) => p.reject(new Error("Detenido")));
    this.pending.clear();
  }
}
