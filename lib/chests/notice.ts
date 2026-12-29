import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { GAME_NOTICE_SCENE_ID, SALA_SCENE_ID, readNotice, readSalaOnAir, type GameNoticeOnAir, type SalaOnAir } from "@/lib/chests/rules";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * El aviso de los juegos en el stream (components/live-overlay/scenes/GameNotice.tsx): «oharatcg.com/jugar», que el dueño deja puesto lo que
 * quiera, y «¿Quién juega?» mientras un juego rápido tenga lugar, que sale y se quita solo. Aparte, la sala (scenes/SalaRoom.tsx): quién está y
 * quién falta; lib/chests/sala.ts la pone al día.
 */

export async function propsOf(overlay: string, id: string) {
  const row = await prisma.liveOverlayState.findUnique({ where: { token: overlay }, select: { scenes: true } });
  const scene = (Array.isArray(row?.scenes) ? (row!.scenes as unknown as LiveOverlayScene[]) : []).find((s) => s.id === id);
  return scene?.props;
}
const read = async (overlay: string) => readNotice(await propsOf(overlay, GAME_NOTICE_SCENE_ID));
/** ¿El dueño lo tiene puesto? null = falta configurar el overlay. */
export async function showNotice() {
  const overlay = getLiveOverlayToken();
  return overlay ? (await read(overlay)).pinned : null;
}

async function save(overlay: string, patch: Partial<GameNoticeOnAir>) {
  await updateLiveOverlayScene(overlay, GAME_NOTICE_SCENE_ID, (existing) => {
    const props = { ...readNotice(existing?.props), ...patch };
    const visible = props.pinned || props.offer !== null;
    return { id: GAME_NOTICE_SCENE_ID, type: "gamecall", z: 27, visible, props, triggeredAt: visible && !existing?.visible ? new Date().toISOString() : (existing?.triggeredAt ?? null), ttlMs: null };
  });
  await pushOverlayState(overlay);
}

export async function syncOffer(offer: GameNoticeOnAir["offer"]) {
  const overlay = getLiveOverlayToken();
  if (overlay && JSON.stringify((await read(overlay)).offer) !== JSON.stringify(offer)) await save(overlay, { offer });
}
export const configured = () => {
  const overlay = getLiveOverlayToken();
  if (!overlay) throw new ChestError("Falta configurar el overlay (LIVE_OVERLAY_TOKEN).");
  return overlay;
};
export const setNotice = (pinned: boolean) => save(configured(), { pinned });

/** ¿La sala está puesta en el stream? null = falta configurar el overlay. */
export async function salaOnAir(): Promise<SalaOnAir | null> {
  const overlay = getLiveOverlayToken();
  return overlay ? readSalaOnAir(await propsOf(overlay, SALA_SCENE_ID)) : null;
}
/** `change` regresa null si, al volver a leer, ya no aplica (el dueño la quitó mientras tanto). */
export async function putSala(change: (now: SalaOnAir) => SalaOnAir | null) {
  const overlay = configured();
  await updateLiveOverlayScene(overlay, SALA_SCENE_ID, (existing) => {
    const now = readSalaOnAir(existing?.props);
    const props = change(now) ?? now;
    return { id: SALA_SCENE_ID, type: "gameroom", z: 25, visible: props.pinned && props.room !== null, props, triggeredAt: null, ttlMs: null };
  });
  await pushOverlayState(overlay);
}
