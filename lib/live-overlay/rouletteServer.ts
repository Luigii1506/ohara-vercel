import { randomInt, randomUUID } from "node:crypto";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import {
  ROULETTE_COLORS,
  ROULETTE_HISTORY_MAX,
  ROULETTE_MAX,
  ROULETTE_MIN_TO_SPIN,
  ROULETTE_SCENE_ID,
  ROULETTE_SPEEDS,
  cleanLabel,
  isSpinning,
  mod360,
  normalizeRoulette,
  parseOptionList,
  rouletteColor,
  targetRotation,
  type RouletteColorId,
  type RouletteOption,
  type RouletteSpeed,
  type RouletteState,
} from "@/lib/live-overlay/roulette";

/**
 * Ruleta (servidor). Reglas y geometría en lib/live-overlay/roulette.ts. El estado vive en la escena "roulette" del
 * overlay: `props` = RouletteState, `visible` = en pantalla, `triggeredAt` = cuándo se mostró (para su entrada).
 */

export class RouletteError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "RouletteError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const newId = () => randomUUID().slice(0, 10);

/** Lee la escena, aplica `mutate` y la guarda. `visible` undefined = no cambia. */
function updateRoulette(token: string, mutate: (game: RouletteState, scene: { visible: boolean }) => void) {
  return updateLiveOverlayScene(token, ROULETTE_SCENE_ID, (existing) => {
    const game = normalizeRoulette(existing?.props);
    const wasVisible = existing?.visible === true;
    const view = { visible: wasVisible };
    mutate(game, view);
    const scene: LiveOverlayScene = {
      id: ROULETTE_SCENE_ID,
      type: "roulette",
      z: 30,
      visible: view.visible,
      props: game as unknown as Record<string, unknown>,
      // Hora en que apareció: la entrada se anima una vez por cada vez que se muestra.
      triggeredAt: view.visible && !wasVisible ? new Date().toISOString() : (existing?.triggeredAt ?? null),
      ttlMs: null,
    };
    return scene;
  });
}

const COLOR_IDS = new Set<string>(ROULETTE_COLORS.map((c) => c.id));

/** Siguiente color que no repite al de al lado. */
const nextColor = (options: RouletteOption[]): RouletteColorId => ROULETTE_COLORS[options.length % ROULETTE_COLORS.length].id;

export function setRouletteVisible(token: string, visible: boolean | "toggle") {
  return updateRoulette(token, (_game, view) => {
    view.visible = visible === "toggle" ? !view.visible : visible;
  });
}

export function setRouletteSettings(token: string, patch: Record<string, unknown>) {
  return updateRoulette(token, (game) => {
    if (typeof patch.title === "string") game.title = patch.title.trim().slice(0, 40);
    if (typeof patch.speed === "string" && patch.speed in ROULETTE_SPEEDS) game.speed = patch.speed as RouletteSpeed;
    if (typeof patch.removeWinner === "boolean") game.removeWinner = patch.removeWinner;
    if (typeof patch.autoHide === "boolean") game.autoHide = patch.autoHide;
  });
}

/** Reemplaza la lista (el panel manda la lista completa al editar; se guarda sola). */
export function setRouletteOptions(token: string, raw: unknown) {
  if (!Array.isArray(raw)) throw new RouletteError("Lista de opciones inválida");
  if (raw.length > ROULETTE_MAX) throw new RouletteError(`Máximo ${ROULETTE_MAX} opciones`);
  return updateRoulette(token, (game) => {
    const used = new Set<string>();
    const options: RouletteOption[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const label = cleanLabel(r.label);
      if (!label) continue;
      let id = typeof r.id === "string" && r.id ? r.id.slice(0, 24) : newId();
      if (used.has(id)) id = newId();
      used.add(id);
      const color = typeof r.color === "string" && COLOR_IDS.has(r.color) ? (r.color as RouletteColorId) : nextColor(options);
      options.push({ id, label, color });
    }
    game.options = options;
  });
}

/** Pegar varias (una por renglón): `replace` cambia toda la lista; si no, se suman al final. */
export function pasteRouletteOptions(token: string, text: string, replace: boolean) {
  const labels = parseOptionList(text);
  if (!labels.length) throw new RouletteError("Escribe al menos una opción (una por renglón)");
  return updateRoulette(token, (game) => {
    const options = replace ? [] : [...game.options];
    for (const label of labels) {
      if (options.length >= ROULETTE_MAX) break;
      options.push({ id: newId(), label, color: nextColor(options) });
    }
    game.options = options;
  });
}

export function shuffleRouletteOptions(token: string) {
  return updateRoulette(token, (game) => {
    const list = [...game.options];
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    game.options = list;
  });
}

/** Gira: el ganador se decide aquí (crypto) y la ruleta sale en pantalla si estaba oculta. */
export function spinRoulette(token: string) {
  return updateRoulette(token, (game, view) => {
    const now = Date.now();
    if (isSpinning(game, now)) throw new RouletteError("La ruleta todavía está girando");
    const options = game.options;
    if (options.length < ROULETTE_MIN_TO_SPIN) throw new RouletteError(`Agrega al menos ${ROULETTE_MIN_TO_SPIN} opciones para girar`);
    const speed = ROULETTE_SPEEDS[game.speed] ?? ROULETTE_SPEEDS.normal;
    const winnerIndex = randomInt(options.length);
    const winner = options[winnerIndex];
    // Arranca de donde se quedó (en 0–360 para que los números no crezcan sin fin).
    const fromDeg = mod360(game.spin ? game.spin.toDeg : game.restDeg);
    const turns = speed.turns + randomInt(2);
    const toDeg = targetRotation(fromDeg, winnerIndex, options.length, turns, randomInt(1000) / 1000);
    const startedAt = new Date(now).toISOString();
    game.spin = {
      id: newId(),
      startedAt,
      durationMs: speed.ms,
      fromDeg,
      toDeg,
      winnerId: winner.id,
      winnerLabel: winner.label,
      winnerColor: rouletteColor(winner.color).id,
      options: options.map((o) => ({ ...o })),
    };
    game.restDeg = toDeg;
    game.history = [{ id: game.spin.id, label: winner.label, color: winner.color, at: new Date(now + speed.ms).toISOString() }, ...game.history].slice(
      0,
      ROULETTE_HISTORY_MAX
    );
    if (game.removeWinner) {
      game.options = options.filter((o) => o.id !== winner.id);
      game.removed = [...game.removed, winner].slice(-ROULETTE_MAX * 4);
    }
    view.visible = true;
  });
}

/** Regresa las que salieron y se quitaron («Quitar la que salga»). */
export function restoreRouletteOptions(token: string) {
  return updateRoulette(token, (game) => {
    const ids = new Set(game.options.map((o) => o.id));
    const back = game.removed.filter((o) => !ids.has(o.id));
    game.options = [...game.options, ...back].slice(0, ROULETTE_MAX);
    game.removed = [];
  });
}

export function clearRouletteHistory(token: string) {
  return updateRoulette(token, (game) => {
    game.history = [];
  });
}

/**
 * «Reiniciar» (dueño 2026-12-22): regresa la ruleta a neutral (sin resultado, sin la ganadora brillando ni «Salió: X»,
 * derecha). NO toca las opciones, las que ya se quitaron ni el historial.
 */
export function resetRoulette(token: string) {
  return updateRoulette(token, (game) => {
    if (isSpinning(game, Date.now())) throw new RouletteError("Espera a que termine de girar");
    game.spin = null;
    game.restDeg = 0;
  });
}
