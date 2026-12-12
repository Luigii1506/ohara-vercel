import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createReadStream, promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import ffmpegPath from "ffmpeg-static";
import prisma from "@/lib/prisma";
import { archivedPlaylist, r2, r2Bucket } from "./recordingArchive";

/**
 * Descargas de la repetición en mp4 NORMAL (QuickTime, iPhone, editores):
 * ffmpeg copia el tramo sin recomprimir (segundos), se guarda en R2 y se baja
 * con un link prefirmado. Lo ya preparado se reutiliza.
 *
 * - Sale del respaldo si existe (aunque Palmstreet ya lo haya borrado).
 * - Máx. 25 min por archivo: /tmp de Vercel tiene ~512 MB. El live completo se
 *   baja en partes de 20 min (`PART_SEC`).
 */

export { PART_SEC } from "./recordingTime";
export const MAX_SEC = 25 * 60;
const FFMPEG_TIMEOUT_MS = 100_000;

/** Carpeta difícil de adivinar (el Worker público sí sirve .mp4 del bucket). */
function folderFor(liveId: string) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET no configurado");
  const tag = createHmac("sha256", secret).update(`live-download:${liveId}`).digest("hex").slice(0, 16);
  return `live-downloads/${liveId}-${tag}`;
}

const safeName = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "ohara-video";

function runFfmpeg(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg no está disponible en el servidor"));
    const child = spawn(ffmpegPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), FFMPEG_TIMEOUT_MS);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg falló (${code}): ${stderr.trim().split("\n").pop() ?? ""}`));
    });
  });
}

/**
 * Prepara (o reutiliza) el mp4 de [from, to] segundos del video y devuelve un
 * link de descarga (1 h).
 */
export async function prepareDownload(opts: { platform?: string; liveId: string; from: number; to: number; name: string }) {
  const platform = opts.platform ?? "palmstreet";
  const from = Math.max(0, Math.floor(opts.from));
  const to = Math.ceil(opts.to);
  if (!(to > from)) throw new Error("Tramo inválido");
  if (to - from > MAX_SEC) throw new Error("Máximo 25 min por archivo");

  const row = await prisma.liveStreamRecording.findUnique({ where: { platform_liveId: { platform, liveId: opts.liveId } } });
  if (!row) throw new Error("Ese live no tiene repetición");
  const archived = Boolean(row.archivedAt && row.archiveKey);
  if (!archived && row.goneAt) throw new Error("La repetición ya no existe en Palmstreet y no está respaldada");

  const key = `${folderFor(row.liveId)}/${from}-${to}.mp4`;
  const filename = `${safeName(opts.name)}.mp4`;
  const link = () =>
    getSignedUrl(
      r2(),
      new GetObjectCommand({ Bucket: r2Bucket(), Key: key, ResponseContentDisposition: `attachment; filename="${filename}"` }),
      { expiresIn: 3600 }
    );

  const exists = await r2()
    .send(new HeadObjectCommand({ Bucket: r2Bucket(), Key: key }))
    .then(() => true)
    .catch(() => false);
  if (exists) return { url: await link(), cached: true };

  const work = join(tmpdir(), `ohara-${randomBytes(6).toString("hex")}`);
  await fs.mkdir(work, { recursive: true });
  const out = join(work, "out.mp4");
  try {
    const input: string[] = [];
    if (archived) {
      const playlist = join(work, "index.m3u8");
      await fs.writeFile(playlist, await archivedPlaylist(row.archiveKey!, 3600));
      input.push("-protocol_whitelist", "file,http,https,tcp,tls,crypto", "-i", playlist);
    } else {
      input.push("-i", row.url);
    }
    const seconds = to - from;
    await runFfmpeg([
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      String(from),
      ...input,
      "-t",
      String(seconds),
      "-c",
      "copy",
      "-avoid_negative_ts",
      "make_zero",
      // faststart reescribe el archivo (doble espacio): solo en los cortos.
      ...(seconds <= 10 * 60 ? ["-movflags", "+faststart"] : []),
      out,
    ]);
    const { size } = await fs.stat(out);
    await r2().send(
      new PutObjectCommand({ Bucket: r2Bucket(), Key: key, Body: createReadStream(out), ContentLength: size, ContentType: "video/mp4" })
    );
    return { url: await link(), cached: false, mb: Math.round(size / 1e5) / 10 };
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}
