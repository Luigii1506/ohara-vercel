import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { CHESTS_SCENE_ID, gameOf, isPlayingNow, readOnAir, type ChestsOnAir } from "@/lib/chests/rules";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * Los juegos de Ohara chan en OBS (dueño 2026-12-25). Es el mismo juego en un iframe del overlay (components/live-overlay/scenes/
 * Chests.tsx) leyendo la partida guardada: en vivo si la persona va jugando, repetida si ya terminó.
 *
 *   · Sola (`auto`): cada partida que empieza se forma por hora de inicio. Si dos juegan a la vez, la segunda sale al
 *     terminar la primera (repetida si ya acabó): todas salen, ninguna se encima.
 *   · A mano: «Poner en OBS» en Studio → Juegos.
 *   · Termina: el overlay de OBS avisa (`chestsDone`) y entra la siguiente o se quita.
 */

/** Una partida formada que no salió en este rato ya no interesa (OBS estaba cerrado). */
const QUEUE_MS = 30 * 60_000;

const token = () => {
  const value = getLiveOverlayToken();
  if (!value) throw new ChestError("Falta configurar el overlay (LIVE_OVERLAY_TOKEN).");
  return value;
};

async function readScene(overlay: string) {
  const row = await prisma.liveOverlayState.findUnique({ where: { token: overlay }, select: { scenes: true } });
  const scenes = Array.isArray(row?.scenes) ? (row!.scenes as unknown as LiveOverlayScene[]) : [];
  const scene = scenes.find((s) => s.id === CHESTS_SCENE_ID);
  return { onAir: readOnAir(scene?.props), visible: scene?.visible === true, shownAt: scene?.triggeredAt ?? null };
}
type Scene = Awaited<ReturnType<typeof readScene>>;

export async function chestsOnAir() {
  const overlay = getLiveOverlayToken();
  if (!overlay) return null;
  const { onAir, visible } = await readScene(overlay);
  return { auto: onAir.auto, sound: onAir.sound, playId: visible ? onAir.playId : null, name: visible ? onAir.name : "" };
}

/** `change` regresa lo nuevo o null si, al volver a leer, ya no aplica (otro cambio se adelantó). */
async function save(overlay: string, change: (now: Scene) => (Partial<ChestsOnAir> & { visible?: boolean; again?: boolean }) | null) {
  await updateLiveOverlayScene(overlay, CHESTS_SCENE_ID, (existing) => {
    const now: Scene = { onAir: readOnAir(existing?.props), visible: existing?.visible === true, shownAt: existing?.triggeredAt ?? null };
    const { visible = now.visible, again = false, ...patch } = change(now) ?? {};
    return {
      id: CHESTS_SCENE_ID,
      type: "chests",
      z: 26,
      visible,
      props: { ...now.onAir, ...patch },
      triggeredAt: visible && (again || !now.visible) ? new Date().toISOString() : now.shownAt,
      ttlMs: null,
    };
  });
  await pushOverlayState(overlay);
}

/** La que sigue: la primera que empezó después de la última que salió (sin las que dejaron a medias). */
async function nextInLine(cursor: string | null) {
  const oldest = new Date(Date.now() - QUEUE_MS);
  const after = cursor && Date.parse(cursor) > oldest.getTime() ? new Date(cursor) : oldest;
  const plays = await prisma.chestPlay.findMany({
    where: { startedAt: { gt: after }, voidedAt: null },
    orderBy: [{ startedAt: "asc" }, { id: "asc" }],
    select: { id: true, game: true, name: true, status: true, startedAt: true, seenAt: true },
    take: 50,
  });
  return plays.find((p) => p.status === "DONE" || isPlayingNow(p)) ?? null;
}

const showing = (play: { id: number; game: string; name: string; startedAt: Date | null }): Partial<ChestsOnAir> & { visible: boolean; again: boolean } => ({
  visible: true,
  again: true,
  queued: true,
  playId: play.id,
  game: gameOf(play.game),
  name: play.name,
  cursor: play.startedAt?.toISOString() ?? null,
});

/** Alguien tocó «Jugar»: si «Sale sola» está prendido y no hay otra en pantalla, entra. Nunca detiene al jugador. */
export async function chestsStarted() {
  const overlay = getLiveOverlayToken();
  if (!overlay) return;
  const { onAir, visible, shownAt } = await readScene(overlay);
  if (!onAir.auto || (visible && !(await stuck(onAir, shownAt)))) return;
  const next = await nextInLine(onAir.cursor);
  if (next) await save(overlay, (now) => (now.onAir.auto && now.shownAt === shownAt ? showing(next) : null));
}

/** Quedó «en pantalla» una que ya terminó hace rato: OBS se cerró y nunca avisó. No debe tapar la fila. */
async function stuck(onAir: ChestsOnAir, shownAt: string | null) {
  if (!onAir.playId) return true;
  if (shownAt && Date.now() - Date.parse(shownAt) < 5 * 60_000) return false;
  const play = await prisma.chestPlay.findUnique({ where: { id: onAir.playId }, select: { status: true, seenAt: true } });
  return !play || (play.status !== "READY" && !isPlayingNow(play));
}

/** El overlay de OBS terminó de enseñar la que apareció en `shownAt`. */
export async function chestsDone(overlay: string, shownAt: string) {
  const { onAir, visible, shownAt: current } = await readScene(overlay);
  if (!visible || current !== shownAt) return;
  const next = onAir.auto ? await nextInLine(onAir.cursor) : null;
  await save(overlay, (now) => (now.visible && now.shownAt === shownAt ? (next ? showing(next) : { visible: false, playId: null, name: "" }) : null));
}

/** Studio: poner una partida (o quitar la que está), y los interruptores. */
export async function setChestsOnAir(input: { playId?: unknown; auto?: unknown; sound?: unknown }) {
  const overlay = token();
  // Prender «Sale sola» o quitar la que está = de aquí en adelante (no salen de golpe las de antes).
  const fresh = { cursor: new Date().toISOString() };
  if (input.playId === null) await save(overlay, () => ({ visible: false, playId: null, name: "", ...fresh }));
  else if (input.playId !== undefined) {
    const play = await prisma.chestPlay.findFirst({ where: { id: Math.floor(Number(input.playId)) || 0, voidedAt: null }, select: { id: true, game: true, name: true } });
    if (!play) throw new ChestError("Esa partida ya no existe.");
    await save(overlay, () => ({ visible: true, again: true, queued: false, playId: play.id, game: gameOf(play.game), name: play.name }));
  }
  if (typeof input.sound === "boolean") await save(overlay, () => ({ sound: input.sound as boolean }));
  if (typeof input.auto === "boolean") await save(overlay, () => ({ auto: input.auto as boolean, ...fresh }));
  return chestsOnAir();
}
