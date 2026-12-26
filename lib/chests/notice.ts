import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { GAME_NOTICE_SCENE_ID, gameOf, readNotice, type GameNoticeOnAir } from "@/lib/chests/rules";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * El aviso en grande en el stream (dueño 2026-12-25: «que se pueda mostrar y quitar, como anuncio»; components/live-overlay/scenes/
 * GameNotice.tsx). Con una tanda esperando dice «¡Les toca! @a @b…»; sin tanda invita a jugar y explica «!jugar». Lo pone y lo quita el
 * dueño en Studio → Juegos → Jugar, o sale solo al darles acceso (`auto`). Los nombres se ponen al día si cambia un lugar, y se quita solo
 * cuando la tanda empieza o se cancela.
 */

type Called = Pick<GameNoticeOnAir, "game" | "people">;

async function read(overlay: string) {
  const row = await prisma.liveOverlayState.findUnique({ where: { token: overlay }, select: { scenes: true } });
  const scene = (Array.isArray(row?.scenes) ? (row!.scenes as unknown as LiveOverlayScene[]) : []).find((s) => s.id === GAME_NOTICE_SCENE_ID);
  return { ...readNotice(scene?.props), visible: scene?.visible === true };
}
export async function noticeOnAir() {
  const overlay = getLiveOverlayToken();
  return overlay ? read(overlay) : null;
}
export type NoticeOnAir = NonNullable<Awaited<ReturnType<typeof noticeOnAir>>>;

async function save(overlay: string, patch: Partial<GameNoticeOnAir> & { visible?: boolean }) {
  await updateLiveOverlayScene(overlay, GAME_NOTICE_SCENE_ID, (existing) => {
    const { visible = existing?.visible === true, ...props } = patch;
    return { id: GAME_NOTICE_SCENE_ID, type: "gamecall", z: 27, visible, props: { ...readNotice(existing?.props), ...props }, triggeredAt: visible && !existing?.visible ? new Date().toISOString() : (existing?.triggeredAt ?? null), ttlMs: null };
  });
  await pushOverlayState(overlay);
}

/** La tanda que espera cambió (`called` = le acaban de dar acceso) o ya no hay (null). */
export async function syncNotice(table: Called | null, called = false) {
  const overlay = getLiveOverlayToken();
  if (!overlay) return;
  const now = await read(overlay);
  if (!table) return now.visible ? save(overlay, { visible: false, people: [] }) : undefined;
  if (now.visible || (called && now.auto)) await save(overlay, { ...table, visible: true });
}

/** Studio: mostrarlo o quitarlo, y si sale solo. */
export async function setNotice(input: { show?: unknown; auto?: unknown }) {
  const overlay = getLiveOverlayToken();
  if (!overlay) throw new ChestError("Falta configurar el overlay (LIVE_OVERLAY_TOKEN).");
  const patch: Parameters<typeof save>[1] = {};
  if (typeof input.auto === "boolean") patch.auto = input.auto;
  if (input.show === true) {
    const [table, settings] = await Promise.all([
      prisma.gameTable.findFirst({ where: { status: "WAITING", test: false }, orderBy: { id: "desc" }, select: { game: true, seats: true } }),
      prisma.chestGameSettings.findUnique({ where: { id: 1 }, select: { game: true } }),
    ]);
    const seats = Array.isArray(table?.seats) ? (table!.seats as unknown as { name: string; avatarUrl: string | null }[]) : [];
    Object.assign(patch, { visible: true, game: gameOf(table?.game ?? settings?.game), people: seats.map((s) => ({ name: s.name, avatar: s.avatarUrl })) });
  } else if (input.show === false) patch.visible = false;
  await save(overlay, patch);
  return read(overlay);
}
