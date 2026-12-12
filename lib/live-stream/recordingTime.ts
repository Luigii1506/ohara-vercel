/**
 * Lo puro de las repeticiones (sirve en el navegador): hora real → segundo del
 * video y el comando de ffmpeg para bajar un tramo.
 */

/** [horaReal ms, segundo del video] al inicio de cada tramo continuo. */
export type Anchor = [number, number];

export type RecordingView = {
  liveId: string;
  url: string;
  title: string | null;
  startedAt: string | null;
  endedAt: string | null;
  videoStartAt: string | null;
  durationSec: number | null;
  anchors: Anchor[];
  expiresAt: string | null;
  /** Palmstreet ya la borró (puede seguir viéndose si está respaldada). */
  gone: boolean;
  /** Respaldada en R2. */
  archived: boolean;
  /** De dónde reproducir: el respaldo (link firmado de Ohara, 24 h) o Palmstreet. */
  playUrl: string;
  archive: { done: number; total: number | null; error: string | null };
};

/** El live completo se baja en partes de esto (límite de /tmp en el servidor). */
export const PART_SEC = 20 * 60;

/** ¿Se puede ver? (Palmstreet la tiene o ya está respaldada.) */
export const isPlayable = (r: RecordingView) => r.archived || !r.gone;

/** Link absoluto (para ffmpeg): el respaldo viene como ruta de Ohara. */
export const absoluteUrl = (url: string, origin: string) => (url.startsWith("/") ? origin + url : url);

/** Segundo del video en que pasó `at`, o null si cae fuera de la grabación. */
export function videoSecondAt(anchors: Anchor[], durationSec: number, at: Date | number): number | null {
  const t = typeof at === "number" ? at : at.getTime();
  if (!anchors.length || t < anchors[0][0] - 60_000) return null;
  let index = 0;
  for (let i = 0; i < anchors.length; i += 1) if (anchors[i][0] <= t) index = i;
  const [wall, video] = anchors[index];
  const end = index + 1 < anchors.length ? anchors[index + 1][1] : durationSec;
  const second = video + (t - wall) / 1000;
  if (second > end + 60) return null; // en un corte o después del final
  return Math.max(0, Math.min(second, end));
}

/** Comando de ffmpeg para bajar un tramo (o todo) en mp4 sin recomprimir. */
export function ffmpegCommand(url: string, opts: { from?: number; seconds?: number; file: string }) {
  const parts = ["ffmpeg"];
  if (opts.from && opts.from > 0) parts.push("-ss", String(Math.floor(opts.from)));
  parts.push("-i", `"${url}"`);
  if (opts.seconds && opts.seconds > 0) parts.push("-t", String(Math.ceil(opts.seconds)));
  parts.push("-c", "copy", "-movflags", "+faststart", `"${opts.file}"`);
  return parts.join(" ");
}
