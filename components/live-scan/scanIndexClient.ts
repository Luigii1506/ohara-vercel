/**
 * Índice de huellas en el navegador: lo baja (con ETag: si no cambió, sale de la caché) y calcula aquí las huellas
 * de las cartas US que falten (sets nuevos), con el mismo modelo y preprocesado que la cámara.
 */
import { SCAN_EMBED_MODEL, decodeScanIndex, quantize, type ScanIndexCard } from "@/lib/cards/scanEmbedding";
import { drawForEmbedding, type CardEmbedder } from "./embedder";

export type ScanIndex = { cards: ScanIndexCard[]; vectors: Int8Array; dim: number };

const API = "/api/admin/live-card-scan/index";

export async function fetchScanIndex(): Promise<ScanIndex | null> {
  const res = await fetch(API, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Índice: HTTP ${res.status}`);
  const decoded = decodeScanIndex(await res.arrayBuffer());
  if (decoded.model !== SCAN_EMBED_MODEL) return null;
  return { cards: decoded.cards, vectors: decoded.vectors, dim: decoded.dim };
}

const toBase64 = (q: Int8Array) => {
  let s = "";
  const bytes = new Uint8Array(q.buffer, q.byteOffset, q.byteLength);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};

/**
 * Calcula y sube las huellas que faltan. `onProgress(hechas, total)`. Para con `signal`.
 * Una imagen que no carga se salta (se reintenta la próxima vez).
 */
export async function buildMissingEmbeddings(
  embedder: CardEmbedder,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal
): Promise<number> {
  let done = 0;
  let skipped = 0;
  let total: number | null = null;
  let before = 0;
  for (;;) {
    if (signal?.aborted) return done;
    const res = await fetch(`${API}?missing=1&limit=60${before ? `&before=${before}` : ""}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Faltantes: HTTP ${res.status}`);
    const page = (await res.json()) as { total: number; cards: { id: number; src: string }[] };
    total ??= page.total;
    const progress = () => onProgress(done, Math.max(done, total! - skipped));
    progress();
    if (!page.cards.length) return done;
    before = page.cards[page.cards.length - 1].id;
    const batch: { cardId: number; src: string; vector: string }[] = [];
    for (const card of page.cards) {
      if (signal?.aborted) break;
      try {
        const img = await fetch(card.src.trim(), { signal });
        if (!img.ok) throw new Error(String(img.status));
        const bitmap = await createImageBitmap(await img.blob());
        const canvas = drawForEmbedding(bitmap, { x: 0, y: 0, w: bitmap.width, h: bitmap.height });
        bitmap.close();
        const { embedding } = await embedder.embed(canvas);
        batch.push({ cardId: card.id, src: card.src, vector: toBase64(quantize(embedding)) });
      } catch {
        // Se salta; la próxima vez que se abra el escáner se vuelve a intentar.
        skipped += 1;
      }
      if (batch.length >= 20) {
        done += await upload(batch.splice(0));
        progress();
      }
    }
    if (batch.length) done += await upload(batch);
  }
}

async function upload(items: { cardId: number; src: string; vector: string }[]) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: SCAN_EMBED_MODEL, items }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return Number(json.saved) || 0;
}
