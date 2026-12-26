import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { roomToken } from "@/lib/chests/room";
import { CHESTS_SCENE_ID, fitGameBox, gameOf, isPlayingNow, readOnAir, type ChestsOnAir } from "@/lib/chests/rules";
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
 *     Una mesa sale desde que se llama (se ve a quién se espera) y hasta el podio.
 *   · A mano: «Poner en OBS» en Studio → Juegos.
 *   · Tamaño y lugar (`box`): Studio → Juegos → En el stream.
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
  return { auto: onAir.auto, sound: onAir.sound, box: onAir.box, playId: visible ? onAir.playId : null, tableId: visible ? onAir.tableId : null, name: visible ? onAir.name : "" };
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

type Next = Pick<ChestsOnAir, "playId" | "tableId" | "watch" | "game" | "name"> & { at: Date | null };
const playNext = (play: { id: number; game: string; name: string; startedAt: Date | null }): Next => ({ playId: play.id, tableId: null, watch: null, game: gameOf(play.game), name: play.name, at: play.startedAt });
const tableNext = (table: { id: number; key: string; game: string; createdAt: Date }): Next => ({ playId: null, tableId: table.id, watch: roomToken(table.key), game: gameOf(table.game), name: "", at: table.createdAt });

/** La que sigue: la primera que empezó después de la última que salió (sin las que dejaron a medias). */
async function nextInLine(cursor: string | null): Promise<Next | null> {
  const oldest = new Date(Date.now() - QUEUE_MS);
  const after = cursor && Date.parse(cursor) > oldest.getTime() ? new Date(cursor) : oldest;
  const table = await prisma.gameTable.findFirst({ where: { createdAt: { gt: after }, status: { in: ["WAITING", "PLAYING"] }, test: false }, orderBy: { id: "asc" } });
  if (table) return tableNext(table);
  const plays = await prisma.chestPlay.findMany({
    where: { startedAt: { gt: after }, voidedAt: null, tableId: null },
    orderBy: [{ startedAt: "asc" }, { id: "asc" }],
    select: { id: true, game: true, name: true, status: true, startedAt: true, seenAt: true },
    take: 50,
  });
  const play = plays.find((p) => p.status === "DONE" || isPlayingNow(p));
  return play ? playNext(play) : null;
}

const showing = ({ at, ...next }: Next) => ({ visible: true, again: true, queued: true, ...next, cursor: at?.toISOString() ?? null });
const NOTHING = { visible: false, playId: null, tableId: null, watch: null, name: "" };

/** Alguien tocó «Jugar» o se llamó una mesa: si «Sale sola» está prendido y no hay otra en pantalla, entra. Nunca detiene al jugador. */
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
  if (!onAir.playId && !onAir.tableId) return true;
  if (shownAt && Date.now() - Date.parse(shownAt) < 5 * 60_000) return false;
  if (onAir.tableId) return !(await prisma.gameTable.count({ where: { id: onAir.tableId, status: { in: ["WAITING", "PLAYING"] } } }));
  const play = await prisma.chestPlay.findUnique({ where: { id: onAir.playId! }, select: { status: true, seenAt: true } });
  return !play || (play.status !== "READY" && !isPlayingNow(play));
}

/** El overlay de OBS terminó de enseñar la que apareció en `shownAt`. */
export async function chestsDone(overlay: string, shownAt: string) {
  const { onAir, visible, shownAt: current } = await readScene(overlay);
  if (!visible || current !== shownAt) return;
  const next = onAir.auto ? await nextInLine(onAir.cursor) : null;
  await save(overlay, (now) => (now.visible && now.shownAt === shownAt ? (next ? showing(next) : NOTHING) : null));
}

/** Studio: poner una partida (o quitar la que está), los interruptores y dónde se ve (moverla no la vuelve a empezar). */
export async function setChestsOnAir(input: { playId?: unknown; tableId?: unknown; auto?: unknown; sound?: unknown; box?: unknown }) {
  const overlay = token();
  // Prender «Sale sola» o quitar la que está = de aquí en adelante (no salen de golpe las de antes).
  const fresh = { cursor: new Date().toISOString() };
  if (input.playId === null) await save(overlay, () => ({ ...NOTHING, ...fresh }));
  else if (input.playId !== undefined) {
    const play = await prisma.chestPlay.findFirst({ where: { id: Math.floor(Number(input.playId)) || 0, voidedAt: null }, select: { id: true, game: true, name: true } });
    if (!play) throw new ChestError("Esa partida ya no existe.");
    const { at: _at, ...now } = playNext({ ...play, startedAt: null });
    await save(overlay, () => ({ visible: true, again: true, queued: false, ...now }));
  } else if (input.tableId !== undefined) {
    const table = await prisma.gameTable.findFirst({ where: { id: Math.floor(Number(input.tableId)) || 0, status: { in: ["WAITING", "PLAYING"] } } });
    if (!table) throw new ChestError("Esa mesa ya terminó.");
    const { at: _at, ...now } = tableNext(table);
    await save(overlay, () => ({ visible: true, again: true, queued: false, ...now }));
  }
  if (input.box && typeof input.box === "object") await save(overlay, () => ({ box: fitGameBox(input.box) }));
  if (typeof input.sound === "boolean") await save(overlay, () => ({ sound: input.sound as boolean }));
  if (typeof input.auto === "boolean") await save(overlay, () => ({ auto: input.auto as boolean, ...fresh }));
  return chestsOnAir();
}
