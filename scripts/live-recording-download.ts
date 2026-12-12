/**
 * Baja la repetición de un live de Palmstreet en mp4 (sin recomprimir) y, con
 * --clips, un clip por orden con la apertura de su sobre.
 *
 *   npm run live:video -- --live=<liveId> [--clips] [--out=~/Movies/Ohara]
 *   npm run live:video -- --url=<link .m3u8> [--clips]
 *
 * Necesita ffmpeg (brew install ffmpeg). Solo LEE la base (órdenes y link).
 * Los clips salen del mp4 ya bajado: segundos cada uno.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import prisma from "@/lib/prisma";
import { orderWindow, parseRecordingUrl, readTimeline, videoSecondAt } from "@/lib/live-stream/recordings";

const PLATFORM = "palmstreet";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : "1"];
  })
) as Record<string, string>;

const safe = (value: string) => value.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "x";
const hhmm = (date: Date) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false })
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
  if (!url) {
    const row = await prisma.liveStreamRecording.findUnique({ where: { platform_liveId: { platform: PLATFORM, liveId } } });
    if (!row) throw new Error("Ese live no tiene link de repetición todavía (abre el portal con la extensión o pásalo con --url=)");
    url = row.url;
  }
  if (!parseRecordingUrl(url)) throw new Error("El link no es una repetición de Palmstreet");
  liveId = parseRecordingUrl(url)!.liveId;

  const timeline = await readTimeline(url);
  if (!timeline) throw new Error("La repetición ya no existe en Palmstreet (caduca ~71 días después del live)");
  const day = timeline.videoStartAt.toISOString().slice(0, 10);
  const base = (args.out ?? join(homedir(), "Movies", "Ohara")).replace(/^~/, homedir());
  const dir = join(base, `${day}-${liveId}`);
  mkdirSync(dir, { recursive: true });

  const full = join(dir, "live.mp4");
  console.log(`\n▶ Live ${liveId} · ${(timeline.durationSec / 3600).toFixed(2)} h · ${timeline.anchors.length} tramo(s)`);
  if (existsSync(full) && !args.force) {
    console.log(`  Ya estaba bajado: ${full} (usa --force para volver a bajarlo)`);
  } else {
    console.log(`  Bajando a ${full} …`);
    ffmpeg(["-i", url, "-c", "copy", "-movflags", "+faststart", full]);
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
      // Con apertura: el sobre. Sin apertura: 1 min alrededor de la compra.
      let from = second(span.openFrom);
      let to = second(span.openTo);
      if (from === null || to === null) {
        const bought = second(span.purchaseAt);
        if (bought === null) continue;
        from = Math.max(0, bought - 15);
        to = bought + 45;
      }
      const name = `${hhmm(order.lastOpenedAt ?? order.createdAt)}-${safe(order.username)}-${safe(order.orderNumber ?? String(order.id))}.mp4`;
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
