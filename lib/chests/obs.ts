import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { roomToken } from "@/lib/chests/room";
import { CHESTS_SCENE_ID, STREAM_TABLES, fitGameBox, gameOf, isPlayingNow, isTableGame, readOnAir, type ChestsOnAir } from "@/lib/chests/rules";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * Los juegos de Ohara chan en OBS (dueño 2026-12-25). Es el mismo juego en un iframe del overlay (components/live-overlay/scenes/
 * Chests.tsx): en vivo, o repetido si esa partida ya terminó.
 *
 *   · Solo (`follow`, `syncObs`): sale la mesa que se está jugando, desde que empieza hasta el podio. Mientras espera ya se va cargando sin
 *     verse (`hold`): si no, los juegos cortos empezarían sin público.
 *   · A mano: «Poner en OBS» en una partida.   · Tamaño y lugar: `box`.
 *   · Termina: el overlay de OBS avisa (`chestsDone`).
 */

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
  const on = visible && !onAir.hold;
  return { follow: onAir.follow, sound: onAir.sound, box: onAir.box, playId: on ? onAir.playId : null, tableId: on ? onAir.tableId : null, name: on ? onAir.name : "" };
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

type Show = Pick<ChestsOnAir, "playId" | "tableId" | "watch" | "game" | "name">;
const NOTHING = { visible: false, hold: false, playId: null, tableId: null, watch: null, name: "" };
/** Un juego de una persona se ve por su partida; los de mesa, por su sala. */
function showOf(table: { id: number; key: string; game: string; seats: unknown }): Show | null {
  const game = gameOf(table.game);
  if (isTableGame(game)) return { playId: null, tableId: table.id, watch: roomToken(table.key), game, name: "" };
  const [seat] = (Array.isArray(table.seats) ? table.seats : []) as { playId: number | null; name: string }[];
  return seat?.playId ? { playId: seat.playId, tableId: null, watch: null, game, name: seat.name } : null;
}

/** Pone en OBS lo que toca según la sala. */
export async function syncObs() {
  const overlay = getLiveOverlayToken();
  if (!overlay) return;
  const { onAir, visible, shownAt } = await readScene(overlay);
  if (!onAir.follow) return;
  const open = await prisma.gameTable.findMany({ where: { ...STREAM_TABLES, status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "asc" } });
  const is = (show: Show) => visible && onAir.playId === show.playId && onAir.tableId === show.tableId;
  const playing = open.find((t) => t.status === "PLAYING");
  const show = playing ? showOf(playing) : null;
  if (show) {
    if (!is(show)) await save(overlay, () => ({ visible: true, again: true, hold: false, ...show }));
    else if (onAir.hold) await save(overlay, () => ({ hold: false }));
    return;
  }
  // Nadie juega: lo que está en pantalla (el podio) se quita solo cuando acabe.
  if (visible && !onAir.hold && !(await stuck(onAir, shownAt))) return;
  const next = open.filter((t) => Array.isArray(t.seats) && t.seats.length).sort((a, b) => Number(a.mode === "fila") - Number(b.mode === "fila"))[0];
  const soon = next ? showOf(next) : null;
  if (soon && !is(soon)) await save(overlay, () => ({ visible: true, again: true, hold: true, ...soon }));
  else if (!soon && visible) await save(overlay, () => NOTHING);
}

/** Quedó «en pantalla» una que ya terminó hace rato: OBS se cerró y nunca avisó. */
async function stuck(onAir: ChestsOnAir, shownAt: string | null) {
  if (!onAir.playId && !onAir.tableId) return true;
  if (shownAt && Date.now() - Date.parse(shownAt) < 5 * 60_000) return false;
  if (onAir.tableId) return !(await prisma.gameTable.count({ where: { id: onAir.tableId, status: { in: ["WAITING", "PLAYING"] } } }));
  const play = await prisma.chestPlay.findUnique({ where: { id: onAir.playId! }, select: { status: true, seenAt: true } });
  return !play || (play.status !== "READY" && !isPlayingNow(play));
}

/** El overlay de OBS terminó de enseñar la que apareció en `shownAt`. */
export async function chestsDone(overlay: string, shownAt: string) {
  await save(overlay, (now) => (now.visible && now.shownAt === shownAt ? NOTHING : null));
  if (overlay === getLiveOverlayToken()) await syncObs();
}

/** Studio: poner una partida (o quitar la que está), los interruptores y dónde se ve (moverla no la vuelve a empezar). */
export async function setChestsOnAir(input: { playId?: unknown; tableId?: unknown; follow?: unknown; sound?: unknown; box?: unknown }) {
  const overlay = token();
  if (input.playId === null) await save(overlay, () => NOTHING);
  else if (input.playId !== undefined) {
    const play = await prisma.chestPlay.findFirst({ where: { id: Math.floor(Number(input.playId)) || 0, voidedAt: null }, select: { id: true, game: true, name: true } });
    if (!play) throw new ChestError("Esa partida ya no existe.");
    await save(overlay, () => ({ visible: true, again: true, hold: false, playId: play.id, tableId: null, watch: null, game: gameOf(play.game), name: play.name }));
  } else if (input.tableId !== undefined) {
    const table = await prisma.gameTable.findFirst({ where: { id: Math.floor(Number(input.tableId)) || 0, status: { in: ["WAITING", "PLAYING"] } } });
    const show = table && showOf(table);
    if (!show) throw new ChestError("Esa mesa ya terminó.");
    await save(overlay, () => ({ visible: true, again: true, hold: false, ...show }));
  }
  if (input.box && typeof input.box === "object") await save(overlay, () => ({ box: fitGameBox(input.box) }));
  if (typeof input.sound === "boolean") await save(overlay, () => ({ sound: input.sound as boolean }));
  if (typeof input.follow === "boolean") {
    await save(overlay, (now) => ({ follow: input.follow as boolean, ...(!input.follow && now.onAir.hold ? NOTHING : {}) }));
    if (input.follow) await syncObs();
  }
  return chestsOnAir();
}
