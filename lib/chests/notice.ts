import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { GAME_NOTICE_SCENE_ID, readNotice, type GameNoticeOnAir } from "@/lib/chests/rules";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * El aviso de los juegos en el stream (components/live-overlay/scenes/GameNotice.tsx): «oharatcg.com/jugar», que el dueño deja puesto lo que
 * quiera, y «¿Quién juega?» mientras un juego rápido tenga lugar, que sale y se quita solo.
 */

async function read(overlay: string) {
  const row = await prisma.liveOverlayState.findUnique({ where: { token: overlay }, select: { scenes: true } });
  const scene = (Array.isArray(row?.scenes) ? (row!.scenes as unknown as LiveOverlayScene[]) : []).find((s) => s.id === GAME_NOTICE_SCENE_ID);
  return readNotice(scene?.props);
}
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
export async function setNotice(pinned: boolean) {
  const overlay = getLiveOverlayToken();
  if (!overlay) throw new ChestError("Falta configurar el overlay (LIVE_OVERLAY_TOKEN).");
  await save(overlay, { pinned });
}
