/**
 * Baja la repetición de un live de Palmstreet en mp4 (sin recomprimir) y, con
 * --clips, un clip por orden despachada: cuando la marcaste como despachada
 * (desde el despacho anterior, porque el sobre se abre antes de marcarla).
 *
 *   npm run live:video -- --live=<liveId> [--clips] [--out=~/Movies/Ohara]
 *   npm run live:video -- --url=<link .m3u8> [--clips]
 *
 * Necesita ffmpeg (brew install ffmpeg). Solo LEE la base (órdenes y link).
 * Si ya está respaldada en R2, baja del respaldo (aunque Palmstreet la haya borrado).
 * Los clips salen del mp4 ya bajado: segundos cada uno.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import prisma from "@/lib/prisma";
import { archivedPlaylist } from "@/lib/live-stream/recordingArchive";
import { orderWindow, parseRecordingUrl, readTimeline, videoSecondAt, type Anchor } from "@/lib/live-stream/recordings";
import { SHOP_TZ } from "@/lib/time/shopZone";

const PLATFORM = "palmstreet";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : "1"];
  })
) as Record<string, string>;

const safe = (value: string) => value.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "x";
const hhmm = (date: Date) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: SHOP_TZ, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(date)
    .replace(":", "");

function ffmpeg(params: string[]) {
  const result = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-stats", "-y", ...params], { stdio: "inherit" });
  if (result.error) throw new Error(`No se pudo correr ffmpeg (${result.error.message}). Instálalo con: brew install ffmpeg`);
  if (result.status !== 0) throw new Error(`ffmpeg terminó con código ${result.status}`);
}

async function main() {
  let url = args.url ?? null;
  let liveId = args.live ?? (url ? parseRecordingUrl(url)?.liveId : null) ?? null;
  if (!liveId) throw new Error("Falta --live=<liveId> o --url=<link .m3u8>");
  const row = await prisma.liveStreamRecording.findUnique({ where: { platform_liveId: { platform: PLATFORM, liveId } } });
  if (!url) {
    if (!row) throw new Error("Ese live no tiene link de repetición todavía (abre el portal con la extensión o pásalo con --url=)");
    url = row.url;
  }
  if (!parseRecordingUrl(url)) throw new Error("El link no es una repetición de Palmstreet");
  liveId = parseRecordingUrl(url)!.liveId;

  // Tramos: los guardados (sirven aunque Palmstreet ya la haya borrado) o del playlist.
  const stored = row && Array.isArray(row.anchors) && row.anchors.length && row.durationSec && row.videoStartAt;
  const timeline = stored
    ? { anchors: row!.anchors as Anchor[], durationSec: row!.durationSec!, videoStartAt: row!.videoStartAt! }
    : await readTimeline(url);
  if (!timeline) throw new Error("La repetición ya no existe en Palmstreet y no está respaldada");
  const day = timeline.videoStartAt.toISOString().slice(0, 10);
  const base = (args.out ?? join(homedir(), "Movies", "Ohara")).replace(/^~/, homedir());
  const dir = join(base, `${day}-${liveId}`);
  mkdirSync(dir, { recursive: true });

  // Respaldada en R2: playlist local con links prefirmados (no depende de Palmstreet).
  let input = url;
  const inputFlags: string[] = [];
  if (row?.archivedAt && row.archiveKey && !args.palmstreet) {
    input = join(dir, ".respaldo.m3u8");
    writeFileSync(input, await archivedPlaylist(row.archiveKey, 12 * 3600));
    inputFlags.push("-protocol_whitelist", "file,http,https,tcp,tls,crypto");
    console.log("  Desde el respaldo en R2");
  }

  const full = join(dir, "live.mp4");
  console.log(`\n▶ Live ${liveId} · ${(timeline.durationSec / 3600).toFixed(2)} h · ${timeline.anchors.length} tramo(s)`);
  if (existsSync(full) && !args.force) {
    console.log(`  Ya estaba bajado: ${full} (usa --force para volver a bajarlo)`);
  } else {
    console.log(`  Bajando a ${full} …`);
    ffmpeg([...inputFlags, "-i", input, "-c", "copy", "-movflags", "+faststart", full]);
  }

  if (args.clips) {
    const orders = await prisma.liveStreamOrder.findMany({
      where: { platform: PLATFORM, liveId, status: { not: "REJECTED" } },
      orderBy: { createdAt: "asc" },
      select: { id: true, username: true, orderNumber: true, quantity: true, createdAt: true, lastOpenedAt: true },
    });
    const dispatches = orders.map((o) => o.lastOpenedAt?.getTime() ?? 0).filter(Boolean).sort((a, b) => a - b);
    const clipsDir = join(dir, "ordenes");
    mkdirSync(clipsDir, { recursive: true });
    let made = 0;
    for (const order of orders) {
      const opened = order.lastOpenedAt?.getTime() ?? 0;
      const prev = opened ? [...dispatches].reverse().find((t) => t < opened) : undefined;
      const span = orderWindow(order, prev ? new Date(prev) : null);
      const second = (at: Date | null) => (at ? videoSecondAt(timeline.anchors, timeline.durationSec, at) : null);
      // Solo las despachadas: el clip es de cuando la marcaste.
      const from = second(span.openFrom);
      const to = second(span.openTo);
      if (!order.lastOpenedAt || from === null || to === null) continue;
      const name = `${hhmm(order.lastOpenedAt)}-${safe(order.username)}-${safe(order.orderNumber ?? String(order.id))}.mp4`;
      ffmpeg(["-ss", from.toFixed(2), "-i", full, "-t", (to - from).toFixed(2), "-c", "copy", "-avoid_negative_ts", "make_zero", join(clipsDir, name)]);
      made += 1;
    }
    console.log(`  ${made} clips en ${clipsDir}`);
  }
  console.log(`\n✓ Listo: ${dir}\n`);
}

main()
  .catch((error) => {
    console.error(`\n✗ ${error instanceof Error ? error.message : error}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
