import { isDeepStrictEqual } from "util";
import { configured, propsOf } from "@/lib/chests/notice";
import { BRACKET_SCENE_ID, readBracket, type TorneoView } from "@/lib/chests/torneo/vista";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/** La llave en el stream (components/live-overlay/scenes/Bracket.tsx). La pone y la quita el dueño; `tickTorneos` la tiene al día. */

async function shownView() {
  const overlay = getLiveOverlayToken();
  return overlay ? readBracket(await propsOf(overlay, BRACKET_SCENE_ID)).view : null;
}
export const bracketShown = async () => (await shownView())?.id ?? null;

/** Solo escribe si cambió. `ask` = lo pidió el dueño: si falta el overlay, se lo dice. */
export async function putBracket(full: TorneoView | null, ask = false) {
  if (!ask && !getLiveOverlayToken()) return;
  const overlay = configured();
  // Lo que se jugó antes de cambiar la llave no sale en el stream.
  const { before: _before, ...now } = full ?? ({} as TorneoView);
  const view = full && (now as TorneoView);
  if (isDeepStrictEqual(await shownView(), view)) return;
  // Al ponerla al día: si el dueño la quitó mientras tanto, no regresa.
  let skip = false;
  await updateLiveOverlayScene(overlay, BRACKET_SCENE_ID, (existing) => {
    const there = readBracket(existing?.props).view;
    skip = !ask && view !== null && there?.id !== view.id;
    const next = skip ? there : view;
    return { id: BRACKET_SCENE_ID, type: "gamebracket", z: 25, visible: next !== null, props: { view: next }, triggeredAt: null, ttlMs: null };
  });
  if (!skip) await pushOverlayState(overlay);
}
