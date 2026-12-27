import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getLiveOverlayState } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { syncTanda } from "@/lib/chests/tables";
import {
  executeLiveOverlayAction,
  type OverlayAction,
} from "@/lib/live-overlay/actions";
import { LIVE_OVERLAY_COMBOS } from "@/lib/live-overlay/combos";
import { broadcastLiveOverlayState } from "@/lib/live-overlay/broadcast";
import {
  OrderQueueError,
  announceQueue,
  dispatchCurrentOrder,
  setQueueBoard,
  setQueuePosition,
  setQueueView,
  undoLastPack,
} from "@/lib/live-stream/orderQueue";
import { COLOR_BREAK_META, colorBreakStatus } from "@/lib/live-overlay/colorBreak";
import { DUEL_SIDE_META, duelStatus } from "@/lib/live-overlay/duel";
import {
  counterDisplayName,
  inferClipKind,
  LIVE_OVERLAY_QUEUE_POSITIONS,
  type LiveOverlayCounter,
  type LiveOverlayState,
  type LiveOverlayVideoClip,
} from "@/lib/live-overlay/types";

/**
 * Control del live desde dispositivos externos (Logitech MX Creative Keypad,
 * AutoHotkey, Stream Deck…) SIN sesión de navegador.
 *
 * Auth: header `Authorization: Bearer <LIVE_DEVICE_KEY>` (variable de entorno).
 * Nunca en la URL. Sin la variable configurada, la ruta responde 503.
 *
 *   GET  /api/live/device  → estado compacto (contadores, carta, escenas) +
 *                            combos disponibles. Para pintar los botones.
 *   POST /api/live/device  → { action, ...params } (ver DEVICE_ACTIONS).
 *
 * Contadores: en vez del id interno se puede mandar `counter` con el nombre
 * ("AA"), el ícono ("💩") o la posición (1, 2, 3…).
 *
 * Clips (sonidos/videos de la biblioteca del desk): `play_clip` con `clip` =
 * nombre ("zelda"), id o posición; opcional `confetti: N` para lanzar N ráfagas
 * a la vez. La respuesta trae `clip.triggeredAt` y `clip.durationMs`; al
 * terminar, el dispositivo manda `end_clip` con ese triggeredAt para quitar la
 * escena (igual que el auto-stop del desk; si ya sonó otro clip, no hace nada).
 *
 * Las acciones son las mismas del Live Desk (lib/live-overlay/actions.ts), así
 * que el desk y el overlay se actualizan solos por el socket.
 *
 * Fila de órdenes (página "Ohara · Fila" del teclado; ver lib/live-stream/orderQueue.ts):
 *   queue_dispatch     { orderId, opened }  despacha la orden actual (completa) y pasa al siguiente
 *                      (queue_open_pack / queue_finish_order: nombres viejos, hacen lo mismo)
 *   queue_undo                              la última orden despachada vuelve a la fila
 *   queue_announce     { kind: "turn" | "next" | "hit" }   aviso grande
 *   queue_view         { view: "off" | "mini" | "list" | "avatars" | "carousel" | "toggle" | "cycle" }
 *   queue_position     { position: "left" | "right" | "top" | "bottom" | "flip" }
 *   queue_board        { show: true | false | "toggle" }  tablero con TODA la fila (páginas, se oculta solo)
 *                      lado de la columna / franja mini arriba o abajo ("flip" voltea lo visible)
 * `orderId`/`opened` son lo que la tecla mostraba: si la fila ya cambió (doble
 * clic, otra persona abrió), responde 409 y no hace nada.
 *
 * Break de colores (página "Ohara · Break"; ver lib/live-stream/colorBreak.ts):
 *   break_add     { color: "rojo" | "verde" | "azul" | "morado" | "negro" | "amarillo" | 1..6 }  +1 sobre
 *   break_undo                              deshace el último sobre
 *   break_toggle                            juego en pantalla on/off
 *
 * Duelo 1vs1 (página "Ohara · Duelo"; ver lib/live-stream/duel.ts):
 *   duel_add      { points: 1..20, side?: "a" | "b" }  suma poder (en miles) a quien tiene el turno
 *   duel_undo                               deshace lo último (puntos o cambio de turno)
 *   duel_pack                               terminó su sobre: el turno pasa al otro
 *   duel_toggle                             duelo en pantalla on/off (al prender carga a los 2 primeros)
 *   duel_start                              ¡a pelear! (necesita los dos números)
 *   duel_finish                             ganador + despacha las órdenes de los dos
 *   duel_next                               carga a los dos siguientes de la fila
 *   duel_cancel                             cancela la batalla (sin despachar), vuelve al lobby
 *   duel_rematch                            revancha: mismos peleadores, otra batalla (vuelve al lobby)
 *
 * Escáner (pedal; ver components/live-scan/LiveScanClient.tsx):
 *   scan_hit                                el escáner abierto lee la carta de la cámara y la
 *                                           pone en grande con su precio (escena `hit`)
 */

export const dynamic = "force-dynamic";

/** Acciones permitidas desde un dispositivo (nada de borrar/crear/torneo). */
const DEVICE_ACTIONS = new Set([
  "increment_counter",
  "decrement_counter",
  "set_counter",
  "reset_counters",
  "set_counters_enabled",
  "toggle_counters",
  "trigger_scene",
  "confetti",
  "trigger_combo",
  "trigger_stamp",
  "set_banner",
  "hide_scene",
  "clear_scenes",
  "clear_card",
  "adjust_goal",
  "play_clip",
  "end_clip",
  "queue_dispatch",
  "queue_open_pack",
  "queue_finish_order",
  "queue_undo",
  "queue_announce",
  "queue_view",
  "queue_position",
  "queue_board",
  "break_add",
  "break_undo",
  "break_toggle",
  "duel_add",
  "duel_undo",
  "duel_pack",
  "duel_toggle",
  "duel_start",
  "duel_finish",
  "duel_next",
  "duel_cancel",
  "duel_rematch",
  "scan_hit",
]);

const MAX_CONFETTI_BURSTS = 20;

const COUNTER_ACTIONS = new Set(["increment_counter", "decrement_counter", "set_counter"]);

const sha256 = (value: string) => createHash("sha256").update(value).digest();

/** null = autorizado; si no, la respuesta de error. */
function authorize(request: NextRequest): NextResponse | null {
  const configured = process.env.LIVE_DEVICE_KEY?.trim();
  if (!configured) {
    return NextResponse.json(
      { error: "LIVE_DEVICE_KEY no está configurada en el servidor" },
      { status: 503 }
    );
  }
  const header = request.headers.get("authorization") ?? "";
  const provided = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  // Comparación en tiempo constante (hash para igualar longitudes).
  if (!provided || !timingSafeEqual(sha256(provided), sha256(configured))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

/** Busca un contador por id, posición (1-based), nombre o ícono. */
function resolveCounter(
  counters: LiveOverlayCounter[],
  ref: unknown
): LiveOverlayCounter | null {
  if (ref === null || ref === undefined) return null;
  const raw = String(ref).trim();
  if (!raw) return null;
  const byId = counters.find((c) => c.id === raw);
  if (byId) return byId;
  if (/^\d+$/.test(raw)) {
    const byPosition = counters[Number(raw) - 1];
    if (byPosition) return byPosition;
  }
  const wanted = normalize(raw);
  return (
    counters.find((c) => c.label && normalize(c.label) === wanted) ??
    counters.find((c) => c.icon && c.icon === raw) ??
    null
  );
}

/** Busca un clip por id, posición (1-based) o nombre (sin emojis/acentos). */
function resolveClip(clips: LiveOverlayVideoClip[], ref: unknown): LiveOverlayVideoClip | null {
  if (ref === null || ref === undefined) return null;
  const raw = String(ref).trim();
  if (!raw) return null;
  const byId = clips.find((c) => c.id === raw);
  if (byId) return byId;
  if (/^\d+$/.test(raw)) {
    const byPosition = clips[Number(raw) - 1];
    if (byPosition) return byPosition;
  }
  const key = (v: string) => normalize(v).replace(/[^a-z0-9]+/g, "");
  const wanted = key(raw);
  if (!wanted) return null;
  return (
    clips.find((c) => key(c.label) === wanted) ??
    clips.find((c) => key(c.label).includes(wanted)) ??
    null
  );
}

const clipDurationMs = (clip: LiveOverlayVideoClip): number | null => {
  if (clip.loop || clip.endSec == null) return null;
  const ms = Math.round((clip.endSec - (clip.startSec ?? 0)) * 1000);
  return ms > 0 ? ms : null;
};

/** Mismas props que manda el Live Desk al disparar un clip. */
const clipSceneProps = (clip: LiveOverlayVideoClip) => ({
  clipId: clip.id,
  url: clip.url,
  kind: clip.kind ?? inferClipKind(clip.url),
  loop: clip.loop === true,
  muted: clip.muted === true,
  fit: clip.fit ?? "cover",
  ...(clip.startSec != null ? { startSec: clip.startSec } : {}),
  ...(clip.endSec != null ? { endSec: clip.endSec } : {}),
});

const confettiBursts = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_CONFETTI_BURSTS) : 0;
};

/** Ejecuta una acción del desk; devuelve el estado o una respuesta de error. */
async function run(
  overlayToken: string,
  payload: Record<string, unknown>
): Promise<{ state: LiveOverlayState } | { error: NextResponse }> {
  const response = await executeLiveOverlayAction(
    overlayToken,
    { ...payload, token: overlayToken } as unknown as OverlayAction
  );
  const data = (await response.json()) as { ok?: boolean; state?: LiveOverlayState; error?: string };
  if (!response.ok || !data.ok || !data.state) {
    return {
      error: NextResponse.json(
        { error: data.error ?? "No se pudo ejecutar la acción" },
        { status: response.status >= 400 ? response.status : 500 }
      ),
    };
  }
  return { state: data.state };
}

/** Estado reducido para el dispositivo (sin feed, batalla, bracket…). */
function compactState(state: LiveOverlayState) {
  return {
    countersEnabled: state.countersEnabled,
    counters: state.counters.map((c, index) => ({
      id: c.id,
      position: index + 1,
      label: c.label,
      icon: c.icon,
      name: counterDisplayName(c),
      value: c.value,
      visible: c.visible,
    })),
    liveCard: state.currentCard
      ? {
          code: state.currentCard.code,
          name: state.currentCard.name,
          price: state.currentCard.price ?? null,
        }
      : null,
    scenes: state.scenes
      .filter((s) => s.visible)
      .map((s) => ({ id: s.id, type: s.type })),
    clips: state.videoClips.map((c, index) => ({
      id: c.id,
      position: index + 1,
      label: c.label,
      kind: c.kind ?? inferClipKind(c.url),
      durationMs: clipDurationMs(c),
    })),
    queue: compactQueue(state),
    colorBreak: compactColorBreak(state),
    duel: compactDuel(state),
    updatedAt: state.updatedAt,
  };
}

/** Fila de órdenes para las teclas (quién va, cuántos sobres, quién sigue). */
function compactQueue(state: LiveOverlayState) {
  const queue = state.orderQueue;
  if (!queue) return null;
  const item = (i: NonNullable<typeof queue.current>) => ({
    orderId: i.orderId,
    username: i.username,
    productName: i.productName,
    quantity: i.quantity,
    opened: i.opened,
    vip: i.vip,
  });
  return {
    view: queue.view,
    side: queue.side,
    strip: queue.strip,
    board: Boolean(queue.board),
    current: queue.current ? item(queue.current) : null,
    next: queue.next[0] ? item(queue.next[0]) : null,
    total: queue.total,
    vipCount: queue.vipCount,
  };
}

/** Break de colores para las teclas: de quién es cada color y cuántos lleva. */
function compactColorBreak(state: LiveOverlayState) {
  const cb = state.colorBreak;
  if (!cb) return null;
  const { leaders, streak, opened } = colorBreakStatus(cb);
  return {
    active: cb.active,
    opened,
    boxSize: cb.boxSize,
    seats: cb.seats.map((seat) => ({
      color: seat.color,
      label: COLOR_BREAK_META[seat.color].label,
      username: seat.username,
      count: seat.count,
      leader: leaders.includes(seat.color),
      streak: streak?.color === seat.color ? streak.length : 0,
    })),
  };
}

/** Duelo para las teclas: fase, peleadores, marcador y turno. */
function compactDuel(state: LiveOverlayState) {
  const duel = state.duel;
  if (!duel) return null;
  const st = duelStatus(duel);
  const fighter = (side: "a" | "b") => {
    const f = duel[side];
    return f
      ? {
          side,
          color: DUEL_SIDE_META[side].label,
          username: f.username,
          target: f.target,
          score: st.score[side],
          distance: st.dist[side],
          packs: f.packs,
          opened: st.opened[side],
        }
      : null;
  };
  return {
    active: duel.active,
    phase: duel.phase,
    number: duel.number,
    ready: st.ready,
    turn: st.turn,
    leader: st.leader,
    a: fighter("a"),
    b: fighter("b"),
    winner: duel.result ? duel.result.winner : null,
  };
}

const optionalInt = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
};

const parseBoardShow = (value: unknown): boolean | "toggle" | null =>
  value === undefined || value === null || value === "toggle"
    ? "toggle"
    : value === true || value === "true" || value === "show"
      ? true
      : value === false || value === "false" || value === "hide"
        ? false
        : null;

async function handleQueue(overlayToken: string, action: string, body: Record<string, unknown>) {
  const expect = { orderId: optionalInt(body.orderId), opened: optionalInt(body.opened) };
  let result: unknown;
  try {
    switch (action) {
      case "queue_dispatch":
      case "queue_open_pack":
      case "queue_finish_order":
        result = await dispatchCurrentOrder(overlayToken, expect, "Teclado");
        break;
      case "queue_undo":
        result = await undoLastPack(overlayToken, "Teclado");
        break;
      case "queue_announce": {
        const kind = String(body.kind ?? "turn");
        if (kind !== "turn" && kind !== "next" && kind !== "hit") {
          return NextResponse.json({ error: "kind: turn | next | hit" }, { status: 400 });
        }
        result = await announceQueue(overlayToken, kind);
        break;
      }
      case "queue_view": {
        const view = String(body.view ?? "toggle");
        if (!["off", "mini", "list", "avatars", "carousel", "toggle", "cycle"].includes(view)) {
          return NextResponse.json({ error: "view: off | mini | list | avatars | toggle | cycle" }, { status: 400 });
        }
        result = { view: await setQueueView(overlayToken, view as "off") };
        break;
      }
      case "queue_position": {
        const position = String(body.position ?? "flip");
        if (!(LIVE_OVERLAY_QUEUE_POSITIONS as readonly string[]).includes(position)) {
          return NextResponse.json({ error: "position: left | right | top | bottom | flip" }, { status: 400 });
        }
        result = await setQueuePosition(overlayToken, position as "flip");
        break;
      }
      case "queue_board": {
        const show = parseBoardShow(body.show);
        if (show === null) return NextResponse.json({ error: "show: true | false | toggle" }, { status: 400 });
        result = await setQueueBoard(overlayToken, show);
        break;
      }
    }
  } catch (error) {
    if (!(error instanceof OrderQueueError)) throw error;
    // 409/404 traen el estado al día para que la tecla se redibuje bien.
    const state = await getLiveOverlayState(overlayToken);
    return NextResponse.json({ error: error.message, state: compactState(state) }, { status: error.status });
  }
  const state = await getLiveOverlayState(overlayToken);
  await broadcastLiveOverlayState(overlayToken, state);
  // La fila se movió: la tanda de los juegos se pone al día sola.
  if (action === "queue_dispatch" || action === "queue_open_pack" || action === "queue_finish_order" || action === "queue_undo") await syncTanda();
  return NextResponse.json({ ok: true, result, state: compactState(state) });
}

const combos = LIVE_OVERLAY_COMBOS.map((c) => ({ id: c.id, label: c.label }));

export async function GET(request: NextRequest) {
  const denied = authorize(request);
  if (denied) return denied;

  const overlayToken = getLiveOverlayToken();
  if (!overlayToken) {
    return NextResponse.json({ error: "LIVE_OVERLAY_TOKEN no configurado" }, { status: 503 });
  }

  const state = await getLiveOverlayState(overlayToken);
  return NextResponse.json(
    {
      ok: true,
      state: compactState(state),
      combos,
      actions: Array.from(DEVICE_ACTIONS),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const denied = authorize(request);
  if (denied) return denied;

  const overlayToken = getLiveOverlayToken();
  if (!overlayToken) {
    return NextResponse.json({ error: "LIVE_OVERLAY_TOKEN no configurado" }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const action = String(body?.action ?? "");
  if (!DEVICE_ACTIONS.has(action)) {
    return NextResponse.json(
      { error: `Acción no permitida: ${action || "(vacía)"}`, actions: Array.from(DEVICE_ACTIONS) },
      { status: 400 }
    );
  }

  let payload: Record<string, unknown> = { ...body, token: overlayToken };

  // Atajos de dispositivo → acciones del desk.
  if (action === "confetti") {
    const bursts = confettiBursts(body.bursts);
    payload = {
      action: "trigger_scene",
      type: "confetti",
      props: bursts > 1 ? { bursts } : {},
    };
  }

  // Solo avisa: la pestaña del escáner (que tiene la cámara) escucha la escena
  // `scan`, lee la carta y manda la escena `hit`.
  if (action === "scan_hit") payload = { action: "trigger_scene", type: "scan", props: {} };

  if (action === "play_clip" || action === "end_clip") {
    return handleClip(overlayToken, action, body);
  }

  if (action.startsWith("queue_")) {
    return handleQueue(overlayToken, action, body);
  }

  if (action === "break_add") payload = { action: "color_break_pack", color: body.color };
  if (action === "break_undo") payload = { action: "color_break_undo" };
  if (action === "break_toggle") payload = { action: "color_break_active", active: "toggle" };

  if (action === "duel_add") payload = { action: "duel_points", points: body.points ?? 1, side: body.side ?? null };
  if (action === "duel_undo") payload = { action: "duel_undo" };
  if (action === "duel_pack") payload = { action: "duel_pack" };
  if (action === "duel_toggle") payload = { action: "duel_active", active: "toggle" };
  if (action === "duel_start") payload = { action: "duel_start" };
  if (action === "duel_finish") payload = { action: "duel_finish" };
  if (action === "duel_next") payload = { action: "duel_next" };
  if (action === "duel_cancel") payload = { action: "duel_cancel" };
  if (action === "duel_rematch") payload = { action: "duel_rematch" };

  if (action === "toggle_counters" || COUNTER_ACTIONS.has(action)) {
    const current = await getLiveOverlayState(overlayToken);

    if (action === "toggle_counters") {
      payload = {
        action: "set_counters_enabled",
        enabled: !current.countersEnabled,
      };
    } else {
      const counter = resolveCounter(current.counters, body.counter ?? body.counterId);
      if (!counter) {
        return NextResponse.json(
          {
            error: "Contador no encontrado",
            counters: current.counters.map((c, i) => ({
              position: i + 1,
              name: counterDisplayName(c),
            })),
          },
          { status: 404 }
        );
      }
      payload = { ...payload, counterId: counter.id };
    }
  }

  const result = await run(overlayToken, payload);
  if ("error" in result) return result.error;
  return NextResponse.json({ ok: true, state: compactState(result.state) });
}

async function handleClip(
  overlayToken: string,
  action: "play_clip" | "end_clip",
  body: Record<string, unknown>
) {
  const current = await getLiveOverlayState(overlayToken);

  if (action === "end_clip") {
    // Solo quita la escena si sigue siendo ESE disparo (no corta un clip nuevo).
    const video = current.scenes.find((s) => s.id === "video");
    const wanted = String(body.triggeredAt ?? "");
    if (!video || !wanted || video.triggeredAt !== wanted) {
      return NextResponse.json({ ok: true, state: compactState(current), ended: false });
    }
    const result = await run(overlayToken, { action: "remove_scene", id: "video" });
    if ("error" in result) return result.error;
    return NextResponse.json({ ok: true, state: compactState(result.state), ended: true });
  }

  const clip = resolveClip(current.videoClips, body.clip ?? body.clipId);
  if (!clip) {
    return NextResponse.json(
      {
        error: "Clip no encontrado",
        clips: current.videoClips.map((c, i) => ({ position: i + 1, label: c.label })),
      },
      { status: 404 }
    );
  }

  const played = await run(overlayToken, {
    action: "trigger_scene",
    type: "video",
    props: clipSceneProps(clip),
  });
  if ("error" in played) return played.error;
  const triggeredAt =
    played.state.scenes.find((s) => s.id === "video")?.triggeredAt ?? null;

  let state = played.state;
  const bursts = confettiBursts(body.confetti);
  if (bursts > 0) {
    const withConfetti = await run(overlayToken, {
      action: "trigger_scene",
      type: "confetti",
      props: bursts > 1 ? { bursts } : {},
    });
    if ("error" in withConfetti) return withConfetti.error;
    state = withConfetti.state;
  }

  return NextResponse.json({
    ok: true,
    state: compactState(state),
    clip: { id: clip.id, label: clip.label, triggeredAt, durationMs: clipDurationMs(clip) },
  });
}
