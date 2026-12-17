/**
 * Huella de imagen en el navegador: DINOv2-small con transformers.js en un Web Worker (WebGPU; si no hay, WASM,
 * mucho más lento). El modelo (~88 MB) se descarga una vez y queda en la caché del navegador.
 * El preprocesado vive en `lib/cards/scanEmbedding.ts` y es el MISMO para la cámara y para las imágenes oficiales.
 */
import {
  SCAN_EMBED_HF_MODEL,
  SCAN_EMBED_MASK,
  SCAN_EMBED_SIZE,
  embeddingFromHidden,
  maskRows,
  pixelsToTensorData,
} from "@/lib/cards/scanEmbedding";
import { findCardBox, warpToSquare, type CardBox } from "@/lib/cards/scanRectify";

// La misma versión que la voz (components/live-voice/whisper.ts).
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

const WORKER_SOURCE = `
import { AutoModel, Tensor, env } from "${TRANSFORMERS_URL}";
env.allowLocalModels = false;
let model = null;
let device = null;
async function load(name) {
  if (model) return;
  const hasGpu = Boolean(self.navigator && self.navigator.gpu && (await self.navigator.gpu.requestAdapter().catch(() => null)));
  device = hasGpu ? "webgpu" : "wasm";
  // fp32: en WebGPU de Apple los modelos cuantizados (q8) son MÁS lentos (≈358 ms vs ≈20 ms).
  model = await AutoModel.from_pretrained(name, {
    device,
    dtype: "fp32",
    progress_callback: (p) => self.postMessage({ type: "progress", p }),
  });
}
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") {
      await load(data.model);
      self.postMessage({ type: "ready", device });
    } else if (data.type === "embed") {
      await load(data.model);
      const started = performance.now();
      const out = await model({ pixel_values: new Tensor("float32", data.pixels, [1, 3, data.size, data.size]) });
      const hs = out.last_hidden_state;
      const hidden = hs.data instanceof Float32Array ? hs.data : Float32Array.from(hs.data);
      self.postMessage({ type: "result", id: data.id, hidden, tokens: hs.dims[1], dim: hs.dims[2], ms: performance.now() - started }, [hidden.buffer]);
    }
  } catch (error) {
    self.postMessage({ type: "error", id: data.id, message: String((error && error.message) || error) });
  }
};
`;

type Pending = { resolve: (r: { embedding: Float32Array; ms: number }) => void; reject: (e: Error) => void };

export class CardEmbedder {
  private worker: Worker;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private ready: Promise<string> | null = null;
  device: string | null = null;

  constructor(private readonly onProgress?: (pct: number | null) => void) {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    this.worker = new Worker(url, { type: "module" });
    const files = new Map<string, { loaded: number; total: number }>();
    this.worker.onmessage = ({ data }) => {
      if (data.type === "progress") {
        const p = data.p as { file?: string; loaded?: number; total?: number; status?: string };
        if (p.file && p.total) files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
        let loaded = 0;
        let total = 0;
        files.forEach((f) => {
          loaded += f.loaded;
          total += f.total;
        });
        this.onProgress?.(total ? Math.round((100 * loaded) / total) : null);
      } else if (data.type === "result" || data.type === "error") {
        const job = this.pending.get(data.id);
        if (!job) return;
        this.pending.delete(data.id);
        if (data.type === "error") job.reject(new Error(data.message));
        else job.resolve({ embedding: embeddingFromHidden(data.hidden, data.tokens, data.dim), ms: Math.round(data.ms) });
      }
    };
  }

  load(): Promise<string> {
    this.ready ??= new Promise((resolve, reject) => {
      const onMessage = ({ data }: MessageEvent) => {
        if (data.type === "ready") {
          this.worker.removeEventListener("message", onMessage);
          this.device = data.device;
          resolve(data.device);
        } else if (data.type === "error" && data.id === undefined) {
          this.worker.removeEventListener("message", onMessage);
          reject(new Error(data.message));
        }
      };
      this.worker.addEventListener("message", onMessage);
      this.worker.postMessage({ type: "load", model: SCAN_EMBED_HF_MODEL });
    });
    return this.ready;
  }

  /** Huella de un lienzo SIZE×SIZE ya preparado (`drawForEmbedding`). */
  embed(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<{ embedding: Float32Array; ms: number }> {
    const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    const pixels = pixelsToTensorData(ctx.getImageData(0, 0, SCAN_EMBED_SIZE, SCAN_EMBED_SIZE).data, 4);
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ type: "embed", id, model: SCAN_EMBED_HF_MODEL, pixels, size: SCAN_EMBED_SIZE }, [pixels.buffer]);
    });
  }

  dispose() {
    this.worker.terminate();
    this.pending.forEach((p) => p.reject(new Error("cerrado")));
    this.pending.clear();
  }
}

/**
 * La carta (o el recuadro) estirada a SIZE×SIZE con la franja «SAMPLE» tapada. `rotate` = carta acostada
 * (se endereza 90°). Mismo paso para la cámara y para las imágenes oficiales.
 */
export function drawForEmbedding(
  source: CanvasImageSource,
  rect: { x: number; y: number; w: number; h: number },
  opts: { rotate?: 0 | 90 | -90; target?: HTMLCanvasElement | OffscreenCanvas } = {}
) {
  const size = SCAN_EMBED_SIZE;
  const canvas = opts.target ?? (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(size, size) : Object.assign(document.createElement("canvas"), { width: size, height: size }));
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (opts.rotate) {
    ctx.translate(size / 2, size / 2);
    ctx.rotate((opts.rotate * Math.PI) / 180);
    ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, -size / 2, -size / 2, size, size);
  } else {
    ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, size, size);
  }
  ctx.restore();
  const band = maskRows(size);
  const [r, g, b] = SCAN_EMBED_MASK.rgb;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, band.top, size, band.height);
  return canvas;
}

const DETECT_PX = 360;
const WARP_MAX_PX = 960;

function canvasOf(w: number, h: number) {
  return typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(w, h)
    : Object.assign(document.createElement("canvas"), { width: w, height: h });
}

function maskBand(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: number) {
  const band = maskRows(size);
  const [r, g, b] = SCAN_EMBED_MASK.rgb;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, band.top, size, band.height);
}

/**
 * Busca la carta dentro de `rect` (el recuadro con margen) y la dibuja ENDEREZADA a SIZE×SIZE: sin esto, un poco
 * de mesa o unos grados de giro bajan el acierto de ~92 % a ~15 % (experimento 2026-12-16). Si no se ve una carta
 * clara, cae a `fallback` (el recuadro tal cual, como antes).
 */
export function drawRectified(
  source: CanvasImageSource,
  rect: { x: number; y: number; w: number; h: number },
  fallback: { rect: { x: number; y: number; w: number; h: number }; rotate?: 0 | 90 | -90 }
): { canvas: HTMLCanvasElement | OffscreenCanvas; box: CardBox | null } {
  const big = Math.min(1, WARP_MAX_PX / Math.max(rect.w, rect.h));
  const bw = Math.max(1, Math.round(rect.w * big));
  const bh = Math.max(1, Math.round(rect.h * big));
  const bigCanvas = canvasOf(bw, bh);
  const bctx = bigCanvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  bctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, bw, bh);

  const small = Math.min(1, DETECT_PX / Math.max(bw, bh));
  const sw = Math.max(1, Math.round(bw * small));
  const sh = Math.max(1, Math.round(bh * small));
  const smallCanvas = canvasOf(sw, sh);
  const sctx = smallCanvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(bigCanvas, 0, 0, sw, sh);
  const found = findCardBox(sctx.getImageData(0, 0, sw, sh).data, sw, sh);
  if (!found) return { canvas: drawForEmbedding(source, fallback.rect, { rotate: fallback.rotate }), box: null };

  const box = { ...found, cx: found.cx / small, cy: found.cy / small, w: found.w / small, h: found.h / small };
  const size = SCAN_EMBED_SIZE;
  const px = warpToSquare(bctx.getImageData(0, 0, bw, bh).data, bw, bh, box, size);
  const canvas = canvasOf(size, size);
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.putImageData(new ImageData(px, size, size), 0, 0);
  maskBand(ctx, size);
  return { canvas, box: found };
}
