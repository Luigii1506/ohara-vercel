import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getLiveOverlayState } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import {
  executeLiveOverlayAction,
  type OverlayAction,
} from "@/lib/live-overlay/actions";
import { LIVE_OVERLAY_COMBOS } from "@/lib/live-overlay/combos";
import {
  counterDisplayName,
  type LiveOverlayCounter,
  type LiveOverlayState,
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
 * Las acciones son las mismas del Live Desk (lib/live-overlay/actions.ts), así
 * que el desk y el overlay se actualizan solos por el socket.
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
]);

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
    updatedAt: state.updatedAt,
  };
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
    payload = { token: overlayToken, action: "trigger_scene", type: "confetti" };
  }

  if (action === "toggle_counters" || COUNTER_ACTIONS.has(action)) {
    const current = await getLiveOverlayState(overlayToken);

    if (action === "toggle_counters") {
      payload = {
        token: overlayToken,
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

  const response = await executeLiveOverlayAction(
    overlayToken,
    payload as unknown as OverlayAction
  );
  const data = (await response.json()) as { ok?: boolean; state?: LiveOverlayState; error?: string };

  if (!response.ok || !data.ok || !data.state) {
    return NextResponse.json(
      { error: data.error ?? "No se pudo ejecutar la acción" },
      { status: response.status >= 400 ? response.status : 500 }
    );
  }

  return NextResponse.json({ ok: true, state: compactState(data.state) });
}
