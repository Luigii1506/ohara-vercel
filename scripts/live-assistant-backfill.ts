/**
 * Arma la memoria del asistente del live con el chat ya guardado:
 * resumen de cada live, lore y perfiles de todos los espectadores.
 *
 *   npm run live-assistant:backfill               # todo
 *   npm run live-assistant:backfill -- --dry      # solo cuenta lo pendiente
 *   npm run live-assistant:backfill -- --only=profiles   (digests | lore | profiles)
 *
 * Idempotente: retoma donde se quedó. Costo aprox. con Haiku 5.5: centavos.
 */
import "dotenv/config";
import prisma from "@/lib/prisma";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { digestBacklog, refreshLiveDigest } from "@/lib/live-assistant/digest";
import { consolidateLiveLore } from "@/lib/live-assistant/lore";
import { countPendingProfiles, refreshViewerProfiles } from "@/lib/live-assistant/profiles";
import { currentLive } from "@/lib/live-assistant/run";
import { ASSISTANT_PLATFORM as P } from "@/lib/live-assistant/types";
import { syncViewerStats } from "@/lib/live-assistant/viewers";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const only = args.find((a) => a.startsWith("--only="))?.split("=")[1] ?? null;
const step = (name: string) => !only || only === name;

const tokens = { input: 0, output: 0 };
const add = (r: { inputTokens?: number; outputTokens?: number }) => {
  tokens.input += r.inputTokens ?? 0;
  tokens.output += r.outputTokens ?? 0;
};

async function main() {
  const viewers = await syncViewerStats(P);
  console.log(`👥 ${viewers} espectadores al día`);

  const lives = await prisma.$queryRaw<{ liveId: string; first: number; n: number }[]>`
    SELECT "liveId", min(id)::int AS first, count(*)::int AS n FROM "LiveStreamEvent"
    WHERE platform = ${P} AND "liveId" IS NOT NULL AND "liveId" <> ${LIVE_SANDBOX_LIVE_ID} AND kind IN ('chat', 'purchase')
    GROUP BY "liveId" ORDER BY min(id)`;
  const live = await currentLive(P);
  const onlineId = live?.online ? live.liveId : null;

  for (const { liveId, n } of lives) {
    const backlog = await digestBacklog(P, liveId);
    const digest = await prisma.liveStreamDigest.findUnique({ where: { platform_liveId: { platform: P, liveId } } });
    console.log(
      `📺 ${liveId}: ${n} eventos, ${backlog} sin resumir${digest?.consolidatedAt ? ", lore listo" : ""}${liveId === onlineId ? " (EN VIVO)" : ""}`
    );
    if (dry) continue;
    if (step("digests") && backlog) {
      const r = await refreshLiveDigest(P, liveId, { maxRounds: 60 });
      add(r);
      console.log(`   resumen: ${r.rounds} rondas, ${r.lines} mensajes${r.error ? ` ⚠️ ${r.error}` : ""}${r.skipped ? ` (${r.skipped})` : ""}`);
    }
    if (step("lore") && liveId !== onlineId && !digest?.consolidatedAt && !(await digestBacklog(P, liveId))) {
      const r = await consolidateLiveLore(P, liveId);
      console.log(`   lore: +${r.added} nuevos, ${r.updated} actualizados`);
    }
  }

  console.log(`🧠 ${await countPendingProfiles(P)} espectadores con mensajes sin leer`);
  if (!dry && step("profiles")) {
    for (let round = 1; round <= 40; round += 1) {
      const r = await refreshViewerProfiles(P, { minNew: 1, maxViewers: 25, concurrency: 4 });
      add(r);
      console.log(`   ronda ${round}: ${r.viewers} perfiles (${r.calls} llamadas)${r.errors.length ? ` ⚠️ ${r.errors.join(" | ")}` : ""}`);
      if (!r.viewers) break;
    }
  }

  // Haiku 5.5: US$0.10 / US$0.50 por millón de tokens (prompt ≤ 100K).
  const cost = (tokens.input * 0.1 + tokens.output * 0.5) / 1e6;
  console.log(`💵 tokens: ${tokens.input} entrada / ${tokens.output} salida ≈ US$${cost.toFixed(3)}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
