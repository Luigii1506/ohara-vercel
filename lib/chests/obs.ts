import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { SEES_ALL, roomToken } from "@/lib/chests/room";
import { CHESTS_SCENE_ID, DEFAULT_GAME_BOX, GAMES, GUEST_MODE, OBS_GUESTS, STREAM_TABLES, camIn, fitGameBox, hasCameras, obsHref, gameOf, isPlayingNow, isTableGame, readOnAir, readOwn, type ChestsOnAir, type GameKey, type ObsCam, type StagePreview } from "@/lib/chests/rules";
import { camerasAt } from "@/lib/chests/tables";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayPreviewToken, getLiveOverlayToken } from "@/lib/live-overlay/token";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * Los juegos de Ohara chan en OBS (dueño 2026-12-25). Es el mismo juego en un iframe del overlay (components/live-overlay/scenes/
 * Chests.tsx): en vivo, o repetido si esa partida ya terminó.
 *
 *   · Solo (`follow`, `syncObs`): sale la mesa que se está jugando, desde que empieza hasta el podio. Mientras espera ya se va cargando sin
 *     verse (`hold`): si no, los juegos cortos empezarían sin público.
 *   · La sala privada (lib/chests/invita.ts) sale igual, solo si su dueño lo prendió (`own.obs`); vale aunque `follow` esté apagado.
 *   · A mano: «Poner en OBS» en una partida.   · Tamaño y lugar: `box`.
 *   · A quién sigue la cámara, en los juegos en 3D: `cam` (`setObsCam`); se puede cambiar a media partida.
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
/** Lo más que dura un podio; si OBS no avisó en este tiempo, entra la que sigue. */
const PODIUM_MS = 40_000;
/** Sin noticias del overlay en este tiempo = OBS cerrado. */
const OBS_OPEN_MS = 90_000;
type Scene = Awaited<ReturnType<typeof readScene>>;

export async function chestsOnAir() {
  const overlay = getLiveOverlayToken();
  if (!overlay) return null;
  const { onAir, visible } = await readScene(overlay);
  const on = visible && !onAir.hold;
  return { follow: onAir.follow, sound: onAir.sound, box: onAir.box, playId: on ? onAir.playId : null, tableId: on ? onAir.tableId : null, name: on ? onAir.name : "", cam: onAir.cam, cams: onAir.cams, camTable: onAir.camTable };
}

/**
 * «Ver en OBS» de /juegos (solo ADMIN): dónde y de qué tamaño salen hoy, y los juegos de una persona, que no se juegan solos: su última partida, repetida tal
 * como sale en OBS (con el token de la vista previa, nunca el de OBS). Si algo falla se ve con la medida de siempre.
 */
export async function previewOnAir(): Promise<StagePreview> {
  const preview = getLiveOverlayPreviewToken();
  const last = async (game: GameKey) => {
    const play = preview && (await prisma.chestPlay.findFirst({ where: { game, status: "DONE", voidedAt: null, keys: { gt: 0 } }, orderBy: { id: "desc" }, select: { id: true } }));
    return play ? obsHref(preview, { game, playId: play.id, tableId: null, watch: null, sound: true }) : null;
  };
  try {
    const [onAir, tren, cofres] = await Promise.all([chestsOnAir(), last("tren"), last("cofres")]);
    return { box: onAir?.box ?? DEFAULT_GAME_BOX, replays: { tren, cofres } };
  } catch {
    return { box: DEFAULT_GAME_BOX, replays: {} };
  }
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
  // En el póker el stream ve las cartas de todos (dueño 2027-01-01). Esa llave solo va en la escena de OBS: con ella se ven todas.
  if (isTableGame(game)) return { playId: null, tableId: table.id, watch: roomToken(table.key, "", game === "poker" || game === "ocho" ? { eye: SEES_ALL } : {}), game, name: "" };
  const [seat] = (Array.isArray(table.seats) ? table.seats : []) as { playId: number | null; name: string }[];
  return seat?.playId ? { playId: seat.playId, tableId: null, watch: null, game, name: seat.name } : null;
}

const sameShow = (a: Pick<Show, "playId" | "tableId"> | null, b: Show | null) => Boolean(a && b && a.playId === b.playId && a.tableId === b.tableId);

/** Pone en OBS lo que toca según la sala. */
export async function syncObs() {
  const overlay = getLiveOverlayToken();
  if (!overlay) return;
  const { onAir, visible, shownAt } = await readScene(overlay);
  const open = await prisma.gameTable.findMany({ where: { OR: [...(onAir.follow ? [STREAM_TABLES] : []), OBS_GUESTS], status: { in: ["WAITING", "PLAYING"] } }, orderBy: { id: "asc" } });
  if (!onAir.follow && !open.length) return onAir.hold && visible ? save(overlay, () => NOTHING) : undefined;
  const is = (show: Show) => visible && sameShow(onAir, show);
  // Una del live y una privada pueden jugarse a la vez: la que ya está en pantalla se queda hasta su podio, y luego entra la otra.
  const all = open.filter((t) => t.status === "PLAYING");
  const playing = all.find((t) => visible && sameShow(onAir, showOf(t))) ?? all[0];
  const show = playing ? showOf(playing) : null;
  const cams = playing && (!is(show!) || onAir.hold) ? await camerasAt(playing) : onAir.cams;
  if (playing && show && !is(show) && visible && !onAir.hold && (await onPodium(onAir, playing.startedAt))) return;
  if (show) {
    if (!is(show)) await save(overlay, () => ({ visible: true, again: true, hold: false, cams, ...show }));
    else if (onAir.hold) await save(overlay, () => ({ hold: false, cams }));
    return;
  }
  // Nadie juega: lo que está en pantalla (el podio) se quita solo cuando acabe.
  if (visible && !onAir.hold && !(await stuck(onAir, shownAt))) return;
  const next = open.filter((t) => Array.isArray(t.seats) && t.seats.length).sort((a, b) => Number(a.mode === "fila") - Number(b.mode === "fila"))[0];
  const soon = next ? showOf(next) : null;
  if (soon && !is(soon)) await save(overlay, () => ({ visible: true, again: true, hold: true, ...soon }));
  else if (!soon && visible) await save(overlay, () => NOTHING);
}

/** De qué mesa es lo que está en pantalla. */
const airTable = async (onAir: ChestsOnAir) => onAir.tableId ?? (onAir.playId ? ((await prisma.chestPlay.findUnique({ where: { id: onAir.playId }, select: { tableId: true } }))?.tableId ?? null) : null);

/** La que está en pantalla terminó cuando la otra ya se jugaba: se deja acabar su podio. */
async function onPodium(onAir: ChestsOnAir, since: Date | null) {
  const tableId = await airTable(onAir);
  const table = tableId ? await prisma.gameTable.findUnique({ where: { id: tableId }, select: { status: true, endedAt: true } }) : null;
  return table?.status === "DONE" && Boolean(since && table.endedAt && since < table.endedAt && Date.now() - table.endedAt.getTime() < PODIUM_MS);
}

/** Quedó «en pantalla» una que ya terminó hace rato (OBS se cerró y nunca avisó) o de una persona que se canceló sin empezar (nunca va a avisar). */
async function stuck(onAir: ChestsOnAir, shownAt: string | null) {
  if (!onAir.playId && !onAir.tableId) return true;
  const play = onAir.playId ? await prisma.chestPlay.findUnique({ where: { id: onAir.playId }, select: { status: true, seenAt: true, voidedAt: true, tableId: true } }) : null;
  if (play && (play.voidedAt || (play.status === "READY" && !play.tableId))) return true;
  if (shownAt && Date.now() - Date.parse(shownAt) < 5 * 60_000) return false;
  if (onAir.tableId) return !(await prisma.gameTable.count({ where: { id: onAir.tableId, status: { in: ["WAITING", "PLAYING"] } } }));
  return !play || (play.status !== "READY" && !isPlayingNow(play));
}

async function markGuest(where: Prisma.GameTableWhereInput, on: boolean) {
  const table = await prisma.gameTable.findFirst({ where: { ...where, status: { in: ["WAITING", "PLAYING"] } } });
  if (!table) return null;
  const { obs: _, ...own } = readOwn(gameOf(table.game), table.own);
  return prisma.gameTable.update({ where: { id: table.id }, data: { own: on ? { ...own, obs: true } : own } });
}
/** La sala privada: que su partida salga en OBS (desde que empieza hasta el podio) o ya no. Si ya se está jugando, al momento. */
export async function guestOnObs(where: Prisma.GameTableWhereInput, on: boolean) {
  const overlay = token();
  const table = await markGuest(where, on);
  if (!table) throw new ChestError("Esa partida ya terminó.");
  const show = showOf(table);
  const cams = await camerasAt(table);
  if (on && show && table.status === "PLAYING") await save(overlay, () => ({ visible: true, again: true, hold: false, cams, ...show }));
  else if (!on) await save(overlay, (now) => (sameShow(now.onAir, show) ? NOTHING : null));
  await syncObs();
}
/** A quién sigue la cámara en esa mesa; null = en ese juego no se escoge, o no se está viendo en el stream. */
export function camOf(table: { id: number; game: string; status: string }, onAir: Awaited<ReturnType<typeof chestsOnAir>>): ObsCam | null {
  const camera = GAMES[gameOf(table.game)].table?.camera;
  if (!camera || !onAir || onAir.tableId !== table.id || table.status !== "PLAYING") return null;
  const cam = camIn(onAir, table.id);
  if (camera.una && (cam === "auto" || (cam === "arriba" && !camera.top))) return onAir.cams === 1 ? "una" : "dos";
  return cam === "arriba" && !camera.top ? "auto" : cam;
}
/** ¿La mesa se está viendo, y hay un OBS abierto? null = no hay overlay configurado. */
export async function obsOf(table: Parameters<typeof showOf>[0] & { status: string }) {
  const overlay = getLiveOverlayToken();
  if (!overlay) return null;
  const [air, row] = await Promise.all([chestsOnAir(), prisma.liveOverlayState.findUnique({ where: { token: overlay }, select: { mainSeenAt: true } })]);
  return { showing: sameShow(air, showOf(table)), open: Boolean(row?.mainSeenAt && Date.now() - row.mainSeenAt.getTime() < OBS_OPEN_MS), cam: camOf(table, air) };
}

/** A quién sigue la cámara en esa mesa: "auto", "arriba" o el color de alguien. «Una» o «dos» cámaras valen solo para esta partida: lo de siempre va en Reglas. */
export async function setObsCam(where: Prisma.GameTableWhereInput, raw: unknown) {
  const overlay = token();
  const table = await prisma.gameTable.findFirst({ where: { ...where, status: "PLAYING" } });
  if (!table) throw new ChestError("Esa partida ya terminó.");
  const camera = GAMES[gameOf(table.game)].table?.camera;
  if (!camera) throw new ChestError("En este juego la cámara no se escoge.");
  const colors = (Array.isArray(table.seats) ? (table.seats as { color?: unknown }[]) : []).map((s) => s.color);
  const cam: ObsCam = raw === "arriba" && camera.top ? "arriba" : typeof raw === "number" ? raw : "auto";
  const cams = hasCameras(gameOf(table.game)) && (raw === "una" || raw === "dos") ? { cams: raw === "una" ? (1 as const) : (2 as const) } : {};
  if (typeof cam === "number" && !colors.includes(cam)) throw new ChestError("Esa persona ya no está en la mesa.");
  await save(overlay, () => ({ cam, ...cams, camTable: typeof cam === "number" ? table.id : null, camKey: camera.secret && typeof cam === "number" ? roomToken(table.key, "", { eye: cam }) : null }));
}

/** El overlay de OBS terminó de enseñar la que apareció en `shownAt`. */
export async function chestsDone(overlay: string, shownAt: string) {
  await save(overlay, (now) => (now.visible && now.shownAt === shownAt ? NOTHING : null));
  if (overlay === getLiveOverlayToken()) await syncObs();
}

/** Studio: poner una partida (o quitar la que está), los interruptores y dónde se ve (moverla no la vuelve a empezar). */
export async function setChestsOnAir(input: { playId?: unknown; tableId?: unknown; follow?: unknown; sound?: unknown; box?: unknown }) {
  const overlay = token();
  if (input.playId === null) {
    // Una privada que se quita ya no regresa sola.
    const { onAir } = await readScene(overlay);
    const tableId = await airTable(onAir);
    if (tableId) await markGuest({ id: tableId, mode: GUEST_MODE }, false);
    await save(overlay, () => NOTHING);
  } else if (input.playId !== undefined) {
    const play = await prisma.chestPlay.findFirst({ where: { id: Math.floor(Number(input.playId)) || 0, voidedAt: null }, select: { id: true, game: true, name: true } });
    if (!play) throw new ChestError("Esa partida ya no existe.");
    await save(overlay, () => ({ visible: true, again: true, hold: false, playId: play.id, tableId: null, watch: null, game: gameOf(play.game), name: play.name }));
  } else if (input.tableId !== undefined) {
    const table = await prisma.gameTable.findFirst({ where: { id: Math.floor(Number(input.tableId)) || 0, status: { in: ["WAITING", "PLAYING"] } } });
    const show = table && showOf(table);
    if (!show) throw new ChestError("Esa mesa ya terminó.");
    const cams = await camerasAt(table);
    await save(overlay, () => ({ visible: true, again: true, hold: false, cams, ...show }));
  }
  if (input.box && typeof input.box === "object") await save(overlay, () => ({ box: fitGameBox(input.box) }));
  if (typeof input.sound === "boolean") await save(overlay, () => ({ sound: input.sound as boolean }));
  if (typeof input.follow === "boolean") {
    await save(overlay, (now) => ({ follow: input.follow as boolean, ...(!input.follow && now.onAir.hold ? NOTHING : {}) }));
    if (input.follow) await syncObs();
  }
  return chestsOnAir();
}
