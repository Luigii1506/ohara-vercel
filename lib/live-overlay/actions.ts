import { NextResponse } from "next/server";
import {
  adjustLiveOverlayGoal,
  applyLiveOverlayBattleTestPower,
  applyLiveOverlayCombo,
  clearLiveOverlayBracket,
  clearLiveOverlayCard,
  clearLiveOverlayScenes,
  endLiveOverlayBattleRound,
  hideLiveOverlayScene,
  createLiveOverlayCounter,
  deleteLiveOverlayCounter,
  incrementLiveOverlayCounter,
  LiveOverlayCounterError,
  reorderLiveOverlayCounters,
  setLiveOverlayCounterValue,
  updateLiveOverlayCounter,
  joinLiveOverlayBattleTeam,
  removeLiveOverlayScene,
  resetLiveOverlayCounters,
  setLiveOverlayCountersEnabled,
  addLiveOverlayVideoClip,
  removeLiveOverlayVideoClip,
  setLiveOverlayBattleConfig,
  setLiveOverlayBracket,
  setLiveOverlayBracketActive,
  setLiveOverlayCard,
  setLiveOverlayScene,
  startLiveOverlayBattleRound,
  triggerLiveOverlayScene,
  triggerLiveOverlayStamp,
} from "@/lib/live-overlay/store";
import { findLiveOverlayCombo } from "@/lib/live-overlay/combos";
import { getLiveOverlayState } from "@/lib/live-overlay/store";
import { resolveColorBreakColor } from "@/lib/live-overlay/colorBreak";
import {
  ColorBreakError,
  addColorBreakPack,
  removeColorBreakPack,
  resetColorBreak,
  setColorBreakActive,
  setColorBreakSeat,
  undoColorBreakPack,
} from "@/lib/live-stream/colorBreak";
import {
  DuelError,
  addDuelPoints,
  cancelDuel,
  finishDuel,
  nextDuel,
  nextDuelPack,
  rematchDuel,
  reloadDuelSeats,
  resetDuel,
  resolveDuelSide,
  setDuelActive,
  setDuelSeat,
  setDuelTarget,
  startDuel,
  swapDuelSides,
  undoDuel,
} from "@/lib/live-stream/duel";
import {
  WordGameError,
  applyWordGuesses,
  awardWordPoints,
  finishWordGame,
  giveWordHint,
  nextWordNow,
  playWord,
  resetWordGame,
  resumeWordGame,
  setWordGameActive,
  setWordGameSettings,
  setWordList,
  shuffleWordList,
  skipWord,
  startWordGame,
  undoWordGame,
} from "@/lib/live-stream/wordGame";
import {
  RouletteError,
  clearRouletteHistory,
  pasteRouletteOptions,
  resetRoulette,
  restoreRouletteOptions,
  setRouletteOptions,
  setRouletteSettings,
  setRouletteVisible,
  shuffleRouletteOptions,
  spinRoulette,
} from "@/lib/live-overlay/rouletteServer";
import { setNotice } from "@/lib/chests/notice";
import { showResults } from "@/lib/chests/results";
import { showBracket } from "@/lib/chests/torneo";
import { showGiveaway } from "@/lib/giveaway";
import { showSala } from "@/lib/chests/sala";
import { setChestsOnAir } from "@/lib/chests/obs";
import { GalleryError, setGalleryItems, setGallerySettings, setGalleryVisible, showGalleryItem } from "@/lib/live-overlay/galleryServer";
import { setChatSettings, setChatVisible } from "@/lib/live-overlay/unifiedChatServer";
import { createEmptyBracket, inferClipKind } from "@/lib/live-overlay/types";
import { broadcastLiveOverlayState } from "@/lib/live-overlay/broadcast";
import {
  LIVE_OVERLAY_SCENE_TYPES,
  type LiveOverlayBattleConfig,
  type LiveOverlayBattlePower,
  type LiveOverlayCard,
  type LiveOverlaySceneType,
} from "@/lib/live-overlay/types";


/**
 * Acciones del Live Desk sobre el overlay (carta, contadores, escenas,
 * torneo, batalla…). Las comparten:
 *  - /api/admin/live-overlay  → el desk (sesión de admin)
 *  - /api/live/device         → dispositivos externos (llave LIVE_DEVICE_KEY),
 *                               p. ej. el Logitech MX Creative Keypad
 * La autenticación vive en cada ruta; aquí solo se ejecuta la acción, se
 * guarda y se avisa al overlay por el socket.
 */

export type OverlayAction =
  | {
      action: "show_card";
      token: string;
      card: LiveOverlayCard;
    }
  | {
      action: "clear_card";
      token: string;
    }
  | {
      action: "create_counter";
      token: string;
      label?: string;
      icon?: string;
      visible?: boolean;
    }
  | {
      action: "update_counter";
      token: string;
      counterId: string;
      label?: string;
      icon?: string;
      visible?: boolean;
    }
  | {
      action: "delete_counter";
      token: string;
      counterId: string;
    }
  | {
      action: "reorder_counters";
      token: string;
      counterIds: string[];
    }
  | {
      action: "set_counter";
      token: string;
      counterId: string;
      value: number;
    }
  | {
      action: "increment_counter" | "decrement_counter";
      token: string;
      counterId: string;
      amount?: number;
    }
  | {
      action: "reset_counters";
      token: string;
    }
  | {
      action: "set_counters_enabled";
      token: string;
      enabled: unknown;
    }
  | {
      action: "trigger_scene";
      token: string;
      type: LiveOverlaySceneType;
      props?: Record<string, unknown>;
    }
  | {
      action: "set_banner";
      token: string;
      text: string;
      subtitle?: string;
      accent?: string;
      visible?: boolean;
    }
  | {
      action: "hide_scene" | "remove_scene";
      token: string;
      id: string;
    }
  | {
      action: "clear_scenes";
      token: string;
    }
  | {
      action: "set_mode";
      token: string;
      label: string;
      emoji?: string;
      accent?: string;
      visible?: boolean;
    }
  | {
      action: "set_goal";
      token: string;
      label: string;
      target: number;
      current?: number;
      unit?: string;
      accent?: string;
      visible?: boolean;
    }
  | {
      action: "adjust_goal";
      token: string;
      amount: number;
    }
  | {
      action: "trigger_combo";
      token: string;
      combo: string;
    }
  | {
      action: "trigger_stamp";
      token: string;
      text: string;
      subtitle?: string;
    }
  | {
      action: "set_bracket";
      token: string;
      bracket: {
        title?: string;
        subtitle?: string;
        round1?: string[];
        round2?: string[];
        champion?: string;
      };
    }
  | {
      action: "set_bracket_active";
      token: string;
      active: boolean;
    }
  | {
      action: "clear_bracket";
      token: string;
    }
  | {
      action: "add_video_clip";
      token: string;
      clip: {
        id?: string;
        label?: string;
        emoji?: string;
        url: string;
        kind?: "audio" | "video";
        startSec?: number;
        endSec?: number;
        loop?: boolean;
        muted?: boolean;
        fit?: "cover" | "contain";
      };
    }
  | {
      action: "remove_video_clip";
      token: string;
      id: string;
    }
  | {
      action: "set_battle_config";
      token: string;
      config: {
        teamAName?: string;
        teamBName?: string;
        teamAKeyword?: string;
        teamBKeyword?: string;
        maxHp?: number;
        winMode?: string;
        killTarget?: number;
        durationMs?: number;
        backgroundUrl?: string | null;
        giftPowerMap?: Record<string, unknown>;
        autoFireEnabled?: boolean;
        autoFireCooldownMs?: number;
        autoFireAmount?: number;
      };
    }
  | {
      action: "start_battle_round";
      token: string;
    }
  | {
      action: "end_battle_round";
      token: string;
    }
  | {
      action: "test_join_battle";
      token: string;
      user: string;
      team: string;
      avatar?: string;
    }
  | {
      action: "test_battle_power";
      token: string;
      user: string;
      power: unknown;
    }
  // Break de colores (lib/live-stream/colorBreak.ts)
  | { action: "color_break_active"; token: string; active: boolean | "toggle" }
  | { action: "color_break_pack"; token: string; color: string }
  | { action: "color_break_unpack"; token: string; color: string }
  | { action: "color_break_undo"; token: string }
  | { action: "color_break_seat"; token: string; color: string; username?: string | null; avatarUrl?: string | null }
  | { action: "color_break_reset"; token: string }
  // Duelo 1vs1 (lib/live-stream/duel.ts). side: "a" (Rojo) / "b" (Azul).
  | { action: "duel_active"; token: string; active: boolean | "toggle" }
  | { action: "duel_next"; token: string; force?: boolean }
  | { action: "duel_reload"; token: string }
  | { action: "duel_seat"; token: string; side: string; orderId: number | null }
  | { action: "duel_target"; token: string; side: string; target: number | null }
  | { action: "duel_swap"; token: string }
  | { action: "duel_start"; token: string }
  | { action: "duel_points"; token: string; points: number; side?: string | null }
  | { action: "duel_pack"; token: string }
  | { action: "duel_undo"; token: string }
  | { action: "duel_finish"; token: string }
  | { action: "duel_cancel"; token: string }
  | { action: "duel_rematch"; token: string }
  | { action: "duel_reset"; token: string }
  // Ruleta (lib/live-overlay/rouletteServer.ts).
  | { action: "roulette_visible"; token: string; visible: boolean | "toggle" }
  | { action: "roulette_settings"; token: string; settings: Record<string, unknown> }
  | { action: "roulette_options"; token: string; options: unknown }
  | { action: "roulette_paste"; token: string; text: string; replace?: boolean }
  | { action: "roulette_shuffle"; token: string }
  | { action: "roulette_spin"; token: string }
  | { action: "roulette_restore"; token: string }
  | { action: "roulette_clear_history"; token: string }
  | { action: "roulette_reset"; token: string }
  // Carrusel de fotos (lib/live-overlay/galleryServer.ts).
  | { action: "gallery_visible"; token: string; visible: boolean | "toggle" }
  | { action: "gallery_settings"; token: string; settings: Record<string, unknown> }
  | { action: "gallery_items"; token: string; items: unknown }
  | { action: "gallery_show"; token: string; itemId: string }
  // Juegos de Ohara chan en OBS (lib/chests/obs.ts): prende «Sale sola»; apagarlo también quita la que está.
  | { action: "chests_auto"; token: string; auto: boolean }
  // El aviso «¡Les toca!» (lib/chests/notice.ts).
  | { action: "game_notice"; token: string; show: boolean }
  // La sala: quién está y quién falta (lib/chests/sala.ts).
  | { action: "game_room"; token: string; show: boolean }
  // Los resultados de las mesas de ese día (lib/chests/results.ts).
  | { action: "game_results"; token: string; show: boolean }
  // La llave del torneo (lib/chests/torneo).
  | { action: "game_bracket"; token: string; show: boolean }
  // El anuncio del giveaway de fichas (lib/giveaway).
  | { action: "giveaway_show"; token: string; show: boolean }
  // Chat de Palmstreet + TikTok en pantalla (lib/live-overlay/unifiedChatServer.ts).
  | { action: "chat_visible"; token: string; visible: boolean | "toggle" }
  | { action: "chat_settings"; token: string; settings: Record<string, unknown> }
  // «Adivina la palabra» (lib/live-stream/wordGame.ts).
  | { action: "word_active"; token: string; active: boolean | "toggle" }
  | { action: "word_settings"; token: string; settings: Record<string, unknown> }
  | { action: "word_list"; token: string; text: string }
  | { action: "word_shuffle"; token: string }
  | { action: "word_start"; token: string }
  | { action: "word_play"; token: string; wordId?: string | null }
  | { action: "word_skip"; token: string }
  | { action: "word_next"; token: string }
  | { action: "word_hint"; token: string }
  | { action: "word_award"; token: string; key?: string; username?: string; points?: number; solve?: boolean }
  | { action: "word_undo"; token: string }
  | { action: "word_finish"; token: string }
  | { action: "word_resume"; token: string }
  | { action: "word_reset"; token: string }
  | { action: "word_test_guess"; token: string; username: string; text: string };

const sanitizeSceneType = (value: unknown): LiveOverlaySceneType | null => {
  const normalized = String(value ?? "").trim() as LiveOverlaySceneType;
  // La ruleta tiene sus acciones (roulette_*): trigger_scene le borraría las opciones.
  if (["roulette", "gallery", "chat", "chests", "gamecall", "gameroom", "gameresults", "gamebracket"].includes(normalized)) return null;
  return LIVE_OVERLAY_SCENE_TYPES.includes(normalized) ? normalized : null;
};

const sanitizeNumber = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.trunc(parsed);
};

const toPrice = (value: unknown) =>
  value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value);

const sanitizeCard = (card: LiveOverlayCard): LiveOverlayCard => ({
  id: String(card.id ?? ""),
  name: String(card.name ?? "").trim(),
  code: String(card.code ?? "").trim(),
  imageUrl: card.imageUrl ? String(card.imageUrl) : null,
  rarity: card.rarity ? String(card.rarity) : null,
  setTitle: card.setTitle ? String(card.setTitle) : null,
  alternateArt: card.alternateArt ? String(card.alternateArt) : null,
  price: toPrice(card.price),
  ...(card.marketPrice !== undefined ? { marketPrice: toPrice(card.marketPrice) } : {}),
  ...(card.medianPrice !== undefined ? { medianPrice: toPrice(card.medianPrice) } : {}),
  priceCurrency: card.priceCurrency ? String(card.priceCurrency) : null,
  region: card.region ? String(card.region) : null,
  // «Unos segundos» (pedal del escáner): `hideAfterMs` 1–60 s, con la hora del SERVIDOR (el overlay usa ese reloj).
  hideAt: (() => {
    const ms = Number((card as { hideAfterMs?: unknown }).hideAfterMs);
    return Number.isFinite(ms) && ms >= 1_000 && ms <= 60_000 ? new Date(Date.now() + ms).toISOString() : null;
  })(),
});

const sanitizeCounterId = (raw: unknown) => String(raw ?? "").trim();

const sanitizeBattlePower = (raw: unknown): LiveOverlayBattlePower | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  switch (r.kind) {
    case "hit":
      return { kind: "hit", amount: Math.max(1, num(r.amount, 50)) };
    case "nuke":
      return { kind: "nuke", amount: Math.max(1, num(r.amount, 100)) };
    case "heal":
      return { kind: "heal", amount: Math.max(1, num(r.amount, 50)) };
    case "healAll":
      return { kind: "healAll", amount: Math.max(1, num(r.amount, 30)) };
    case "shield":
      return {
        kind: "shield",
        amount: Math.max(1, num(r.amount, 100)),
        durationMs: Math.max(1000, num(r.durationMs, 8000)),
      };
    case "freeze":
      return { kind: "freeze", durationMs: Math.max(1000, num(r.durationMs, 5000)) };
    case "chain":
      return {
        kind: "chain",
        amount: Math.max(1, num(r.amount, 40)),
        hops: Math.max(1, Math.trunc(num(r.hops, 3))),
      };
    case "burn":
      return {
        kind: "burn",
        dmgPerTick: Math.max(1, num(r.dmgPerTick, 10)),
        durationMs: Math.max(1000, num(r.durationMs, 10000)),
      };
    case "knockback":
      return { kind: "knockback" };
    case "growMaxHp":
      return { kind: "growMaxHp", amount: Math.max(1, num(r.amount, 50)) };
    case "rapidFire":
      return { kind: "rapidFire", durationMs: Math.max(1000, num(r.durationMs, 8000)) };
    case "damageBoost":
      return {
        kind: "damageBoost",
        multiplier: Math.max(1, num(r.multiplier, 2)),
        durationMs: Math.max(1000, num(r.durationMs, 8000)),
      };
    default:
      return null;
  }
};

const sanitizeGiftPowerMap = (raw: unknown): Record<string, LiveOverlayBattlePower> => {
  if (!raw || typeof raw !== "object") return {};
  const map: Record<string, LiveOverlayBattlePower> = {};
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    const power = sanitizeBattlePower(value);
    const key = String(name ?? "").trim().toLowerCase();
    if (power && key) map[key] = power;
  }
  return map;
};

/** Ejecuta una acción ya autenticada y responde como la API del desk. */
export async function executeLiveOverlayAction(
  overlayToken: string,
  body: OverlayAction
): Promise<NextResponse> {
  try {
    return await runAction(overlayToken, body);
  } catch (error) {
    // Validación de contadores (nombre vacío, máximo, id inexistente…).
    if (error instanceof LiveOverlayCounterError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof ColorBreakError || error instanceof DuelError || error instanceof WordGameError || error instanceof RouletteError || error instanceof GalleryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

async function runAction(overlayToken: string, body: OverlayAction): Promise<NextResponse> {
  let nextState;

  switch (body.action) {
    case "show_card": {
      const sanitizedCard = sanitizeCard(body.card);
      if (!sanitizedCard.id || !sanitizedCard.name || !sanitizedCard.code) {
        return NextResponse.json({ error: "Invalid card payload" }, { status: 400 });
      }
      nextState = await setLiveOverlayCard(overlayToken, sanitizedCard);
      break;
    }
    case "clear_card": {
      nextState = await clearLiveOverlayCard(overlayToken);
      break;
    }
    case "create_counter": {
      nextState = await createLiveOverlayCounter(overlayToken, {
        label: body.label,
        icon: body.icon,
        visible: body.visible,
      });
      break;
    }
    case "update_counter": {
      nextState = await updateLiveOverlayCounter(
        overlayToken,
        sanitizeCounterId(body.counterId),
        { label: body.label, icon: body.icon, visible: body.visible }
      );
      break;
    }
    case "delete_counter": {
      nextState = await deleteLiveOverlayCounter(
        overlayToken,
        sanitizeCounterId(body.counterId)
      );
      break;
    }
    case "reorder_counters": {
      const ids = Array.isArray(body.counterIds)
        ? body.counterIds.map(sanitizeCounterId).filter(Boolean)
        : [];
      nextState = await reorderLiveOverlayCounters(overlayToken, ids);
      break;
    }
    case "set_counter": {
      nextState = await setLiveOverlayCounterValue(
        overlayToken,
        sanitizeCounterId(body.counterId),
        sanitizeNumber(body.value, 0)
      );
      break;
    }
    case "increment_counter":
    case "decrement_counter": {
      const amount = Math.abs(sanitizeNumber(body.amount, 1));
      nextState = await incrementLiveOverlayCounter(
        overlayToken,
        sanitizeCounterId(body.counterId),
        body.action === "increment_counter" ? amount : -amount
      );
      break;
    }
    case "reset_counters": {
      nextState = await resetLiveOverlayCounters(overlayToken);
      break;
    }
    case "set_counters_enabled": {
      if (typeof body.enabled !== "boolean") {
        return NextResponse.json({ error: "enabled debe ser true/false" }, { status: 400 });
      }
      nextState = await setLiveOverlayCountersEnabled(overlayToken, body.enabled);
      break;
    }
    case "trigger_scene": {
      const type = sanitizeSceneType(body.type);
      if (!type) {
        return NextResponse.json({ error: "Invalid scene type" }, { status: 400 });
      }
      const props =
        body.props && typeof body.props === "object" ? body.props : {};
      // Confeti dura ~4.5s; el resto sin ttl por ahora.
      const ttlMs = type === "confetti" ? 4500 : null;
      nextState = await triggerLiveOverlayScene(overlayToken, type, props, {
        ttlMs,
      });
      break;
    }
    case "set_banner": {
      const text = String(body.text ?? "").trim();
      const visible = body.visible !== false;
      if (visible && !text) {
        return NextResponse.json(
          { error: "Banner text is required" },
          { status: 400 }
        );
      }
      nextState = await setLiveOverlayScene(overlayToken, {
        id: "banner",
        type: "banner",
        z: 20,
        visible,
        props: {
          text,
          subtitle: body.subtitle ? String(body.subtitle).trim() : "",
          accent: body.accent ? String(body.accent) : "",
        },
      });
      break;
    }
    case "hide_scene": {
      const id = String(body.id ?? "").trim();
      if (!id) {
        return NextResponse.json({ error: "Scene id required" }, { status: 400 });
      }
      nextState = await hideLiveOverlayScene(overlayToken, id);
      break;
    }
    case "remove_scene": {
      const id = String(body.id ?? "").trim();
      if (!id) {
        return NextResponse.json({ error: "Scene id required" }, { status: 400 });
      }
      nextState = await removeLiveOverlayScene(overlayToken, id);
      break;
    }
    case "clear_scenes": {
      nextState = await clearLiveOverlayScenes(overlayToken);
      break;
    }
    case "set_mode": {
      const label = String(body.label ?? "").trim();
      const visible = body.visible !== false;
      if (visible && !label) {
        return NextResponse.json(
          { error: "Mode label is required" },
          { status: 400 }
        );
      }
      nextState = await setLiveOverlayScene(overlayToken, {
        id: "mode",
        type: "mode",
        z: 15,
        visible,
        props: {
          label,
          emoji: body.emoji ? String(body.emoji) : "",
          accent: body.accent ? String(body.accent) : "",
        },
      });
      break;
    }
    case "set_goal": {
      const label = String(body.label ?? "").trim();
      const target = Math.max(1, sanitizeNumber(body.target, 100));
      const current = Math.max(0, sanitizeNumber(body.current, 0));
      const visible = body.visible !== false;
      nextState = await setLiveOverlayScene(overlayToken, {
        id: "goal",
        type: "goal",
        z: 18,
        visible,
        props: {
          label,
          target,
          current,
          unit: body.unit ? String(body.unit) : "",
          accent: body.accent ? String(body.accent) : "",
        },
      });
      break;
    }
    case "adjust_goal": {
      nextState = await adjustLiveOverlayGoal(
        overlayToken,
        sanitizeNumber(body.amount, 0)
      );
      break;
    }
    case "trigger_combo": {
      const comboId = String(body.combo ?? "").trim();
      if (!findLiveOverlayCombo(comboId)) {
        return NextResponse.json({ error: "Invalid combo" }, { status: 400 });
      }
      nextState = await applyLiveOverlayCombo(overlayToken, comboId);
      break;
    }
    case "trigger_stamp": {
      const text = String(body.text ?? "").trim();
      if (!text) {
        return NextResponse.json(
          { error: "Stamp text is required" },
          { status: 400 }
        );
      }
      nextState = await triggerLiveOverlayStamp(
        overlayToken,
        text,
        body.subtitle ? String(body.subtitle).trim() : ""
      );
      break;
    }
    case "set_bracket": {
      const b = body.bracket ?? {};
      const base = createEmptyBracket();
      const slots = (arr: unknown, n: number) =>
        Array.from({ length: n }, (_, i) =>
          Array.isArray(arr) ? String(arr[i] ?? "").trim() : ""
        );
      nextState = await setLiveOverlayBracket(overlayToken, {
        title: (b.title ? String(b.title) : base.title).trim() || base.title,
        subtitle:
          b.subtitle !== undefined ? String(b.subtitle).trim() : base.subtitle,
        round1: slots(b.round1, 4) as [string, string, string, string],
        round2: slots(b.round2, 2) as [string, string],
        champion: b.champion ? String(b.champion).trim() : "",
      });
      break;
    }
    case "set_bracket_active": {
      nextState = await setLiveOverlayBracketActive(
        overlayToken,
        body.active === true
      );
      break;
    }
    case "clear_bracket": {
      nextState = await clearLiveOverlayBracket(overlayToken);
      break;
    }
    case "add_video_clip": {
      const c = body.clip;
      const url = String(c?.url ?? "").trim();
      if (!url) {
        return NextResponse.json(
          { error: "La URL del video es requerida" },
          { status: 400 }
        );
      }
      const id =
        c.id && String(c.id).trim()
          ? String(c.id).trim()
          : `clip_${Date.now()}`;
      const startSec = Number(c.startSec);
      const endSec = Number(c.endSec);
      const kind =
        c.kind === "audio" || c.kind === "video"
          ? c.kind
          : inferClipKind(url);
      nextState = await addLiveOverlayVideoClip(overlayToken, {
        id,
        label: c.label ? String(c.label).trim() : "Clip",
        emoji: c.emoji ? String(c.emoji) : kind === "audio" ? "🔊" : "🎬",
        url,
        kind,
        startSec: Number.isFinite(startSec) ? Math.max(0, startSec) : undefined,
        endSec: Number.isFinite(endSec) ? Math.max(0, endSec) : undefined,
        loop: c.loop === true,
        muted: c.muted === true,
        fit: c.fit === "contain" ? "contain" : "cover",
      });
      break;
    }
    case "remove_video_clip": {
      const id = String(body.id ?? "").trim();
      if (!id) {
        return NextResponse.json({ error: "id requerido" }, { status: 400 });
      }
      nextState = await removeLiveOverlayVideoClip(overlayToken, id);
      break;
    }
    case "set_battle_config": {
      const c = body.config ?? {};
      const winMode =
        c.winMode === "elimination" ||
        c.winMode === "firstToKills" ||
        c.winMode === "timed" ||
        c.winMode === "sandbox"
          ? c.winMode
          : undefined;
      const patch: Partial<LiveOverlayBattleConfig> = {};
      if (c.teamAName !== undefined) patch.teamAName = String(c.teamAName).trim() || "Equipo A";
      if (c.teamBName !== undefined) patch.teamBName = String(c.teamBName).trim() || "Equipo B";
      if (c.teamAKeyword !== undefined) patch.teamAKeyword = String(c.teamAKeyword).trim() || "1";
      if (c.teamBKeyword !== undefined) patch.teamBKeyword = String(c.teamBKeyword).trim() || "2";
      if (c.maxHp !== undefined) patch.maxHp = Math.max(1, sanitizeNumber(c.maxHp, 1000));
      if (winMode) patch.winMode = winMode;
      if (c.killTarget !== undefined) patch.killTarget = Math.max(1, sanitizeNumber(c.killTarget, 10));
      if (c.durationMs !== undefined)
        patch.durationMs = Math.max(1000, sanitizeNumber(c.durationMs, 180000));
      if (c.backgroundUrl !== undefined) {
        patch.backgroundUrl = c.backgroundUrl ? String(c.backgroundUrl) : null;
      }
      if (c.giftPowerMap !== undefined) patch.giftPowerMap = sanitizeGiftPowerMap(c.giftPowerMap);
      if (c.autoFireEnabled !== undefined) patch.autoFireEnabled = c.autoFireEnabled === true;
      if (c.autoFireCooldownMs !== undefined) {
        patch.autoFireCooldownMs = Math.max(100, sanitizeNumber(c.autoFireCooldownMs, 300));
      }
      if (c.autoFireAmount !== undefined) {
        patch.autoFireAmount = Math.max(1, sanitizeNumber(c.autoFireAmount, 3));
      }
      nextState = await setLiveOverlayBattleConfig(overlayToken, patch);
      break;
    }
    case "start_battle_round": {
      nextState = await startLiveOverlayBattleRound(overlayToken);
      break;
    }
    case "end_battle_round": {
      nextState = await endLiveOverlayBattleRound(overlayToken);
      break;
    }
    case "test_join_battle": {
      const user = String(body.user ?? "").trim();
      const team = body.team === "B" ? "B" : body.team === "A" ? "A" : null;
      if (!user || !team) {
        return NextResponse.json({ error: "user y team (A/B) requeridos" }, { status: 400 });
      }
      const avatar =
        body.avatar && String(body.avatar).trim()
          ? String(body.avatar).trim()
          : `https://i.pravatar.cc/150?u=${encodeURIComponent(user)}`;
      nextState = await joinLiveOverlayBattleTeam(overlayToken, user, avatar, team);
      break;
    }
    case "test_battle_power": {
      const user = String(body.user ?? "").trim();
      const power = sanitizeBattlePower(body.power);
      if (!user || !power) {
        return NextResponse.json({ error: "user y power válidos requeridos" }, { status: 400 });
      }
      nextState = await applyLiveOverlayBattleTestPower(overlayToken, { user, power });
      break;
    }
    case "color_break_active": {
      const active = body.active === "toggle" ? "toggle" : body.active === true;
      await setColorBreakActive(overlayToken, active);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    }
    case "color_break_pack":
    case "color_break_unpack":
    case "color_break_seat": {
      const color = resolveColorBreakColor(body.color);
      if (!color) {
        return NextResponse.json(
          { error: "Color inválido (rojo, verde, azul, morado, negro, amarillo)" },
          { status: 400 }
        );
      }
      if (body.action === "color_break_pack") await addColorBreakPack(overlayToken, color);
      else if (body.action === "color_break_unpack") await removeColorBreakPack(overlayToken, color);
      else {
        await setColorBreakSeat(
          overlayToken,
          color,
          body.username ? { username: body.username, avatarUrl: body.avatarUrl } : null
        );
      }
      nextState = await getLiveOverlayState(overlayToken);
      break;
    }
    case "color_break_undo": {
      await undoColorBreakPack(overlayToken);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    }
    case "color_break_reset": {
      await resetColorBreak(overlayToken);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    }
    case "duel_active":
    case "duel_next":
    case "duel_reload":
    case "duel_seat":
    case "duel_target":
    case "duel_swap":
    case "duel_start":
    case "duel_points":
    case "duel_pack":
    case "duel_undo":
    case "duel_finish":
    case "duel_cancel":
    case "duel_rematch":
    case "duel_reset": {
      await runDuelAction(overlayToken, body);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    }
    case "roulette_visible":
      nextState = await setRouletteVisible(overlayToken, body.visible === "toggle" ? "toggle" : body.visible === true);
      break;
    case "roulette_settings":
      nextState = await setRouletteSettings(overlayToken, body.settings ?? {});
      break;
    case "roulette_options":
      nextState = await setRouletteOptions(overlayToken, body.options);
      break;
    case "roulette_paste":
      nextState = await pasteRouletteOptions(overlayToken, String(body.text ?? ""), body.replace === true);
      break;
    case "roulette_shuffle":
      nextState = await shuffleRouletteOptions(overlayToken);
      break;
    case "roulette_spin":
      nextState = await spinRoulette(overlayToken);
      break;
    case "roulette_restore":
      nextState = await restoreRouletteOptions(overlayToken);
      break;
    case "roulette_clear_history":
      nextState = await clearRouletteHistory(overlayToken);
      break;
    case "roulette_reset":
      nextState = await resetRoulette(overlayToken);
      break;
    case "gallery_visible":
      nextState = await setGalleryVisible(overlayToken, body.visible === "toggle" ? "toggle" : body.visible === true);
      break;
    case "gallery_settings":
      nextState = await setGallerySettings(overlayToken, body.settings ?? {});
      break;
    case "gallery_items":
      nextState = await setGalleryItems(overlayToken, body.items);
      break;
    case "gallery_show":
      nextState = await showGalleryItem(overlayToken, body.itemId);
      break;
    case "chests_auto":
      await setChestsOnAir(body.auto === true ? { follow: true } : { follow: false, playId: null });
      nextState = await getLiveOverlayState(overlayToken);
      break;
    case "game_notice":
      await setNotice(body.show === true);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    case "game_room":
      await showSala(body.show === true);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    case "game_results":
      await showResults(body.show === true ? "all" : null);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    case "game_bracket":
      await showBracket(null, body.show === true);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    case "giveaway_show":
      await showGiveaway(body.show === true);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    case "chat_visible":
      nextState = await setChatVisible(overlayToken, body.visible === "toggle" ? "toggle" : body.visible === true);
      break;
    case "chat_settings":
      nextState = await setChatSettings(overlayToken, body.settings ?? {});
      break;
    case "word_active":
    case "word_settings":
    case "word_list":
    case "word_shuffle":
    case "word_start":
    case "word_play":
    case "word_skip":
    case "word_next":
    case "word_hint":
    case "word_award":
    case "word_undo":
    case "word_finish":
    case "word_resume":
    case "word_reset":
    case "word_test_guess": {
      await runWordAction(overlayToken, body);
      nextState = await getLiveOverlayState(overlayToken);
      break;
    }
    default:
      return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  }

  // Empuja el estado nuevo por WebSocket (si el worker está configurado).
  // Fire-and-forget: no bloquea ni falla el comando si el broadcast falla.
  await broadcastLiveOverlayState(overlayToken, nextState);

  return NextResponse.json({ ok: true, state: nextState }, { status: 200 });
}

type DuelAction = Extract<OverlayAction, { action: `duel_${string}` }>;

const duelSideOf = (value: unknown) => {
  const side = resolveDuelSide(value);
  if (!side) throw new DuelError("Lado inválido (a = Rojo, b = Azul)");
  return side;
};

const optionalInt = (value: unknown, label: string): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n)) throw new DuelError(`${label} inválido`);
  return n;
};

async function runDuelAction(token: string, body: DuelAction) {
  switch (body.action) {
    case "duel_active":
      return setDuelActive(token, body.active === "toggle" ? "toggle" : body.active === true);
    case "duel_next":
      return nextDuel(token, body.force === true);
    case "duel_reload":
      return reloadDuelSeats(token);
    case "duel_seat":
      return setDuelSeat(token, duelSideOf(body.side), optionalInt(body.orderId, "orderId"));
    case "duel_target":
      return setDuelTarget(token, duelSideOf(body.side), optionalInt(body.target, "Número"));
    case "duel_swap":
      return swapDuelSides(token);
    case "duel_start":
      return startDuel(token);
    case "duel_points": {
      const points = optionalInt(body.points, "Puntos");
      if (points === null) throw new DuelError("Faltan los puntos");
      const side = body.side === null || body.side === undefined || body.side === "" ? null : duelSideOf(body.side);
      return addDuelPoints(token, points, side);
    }
    case "duel_pack":
      return nextDuelPack(token);
    case "duel_undo":
      return undoDuel(token);
    case "duel_finish":
      return finishDuel(token);
    case "duel_cancel":
      return cancelDuel(token);
    case "duel_rematch":
      return rematchDuel(token);
    case "duel_reset":
      return resetDuel(token);
  }
}

type WordAction = Extract<OverlayAction, { action: `word_${string}` }>;

async function runWordAction(token: string, body: WordAction) {
  switch (body.action) {
    case "word_active":
      return setWordGameActive(token, body.active === "toggle" ? "toggle" : body.active === true);
    case "word_settings":
      return setWordGameSettings(token, body.settings ?? {});
    case "word_list":
      return setWordList(token, String(body.text ?? ""));
    case "word_shuffle":
      return shuffleWordList(token);
    case "word_start":
      return startWordGame(token);
    case "word_play":
      return playWord(token, body.wordId ? String(body.wordId) : null);
    case "word_skip":
      return skipWord(token);
    case "word_next":
      return nextWordNow(token);
    case "word_hint":
      return giveWordHint(token);
    case "word_award":
      return awardWordPoints(token, body);
    case "word_undo":
      return undoWordGame(token);
    case "word_finish":
      return finishWordGame(token);
    case "word_resume":
      return resumeWordGame(token);
    case "word_reset":
      return resetWordGame(token);
    case "word_test_guess": {
      // Prueba desde el panel: un mensaje falso como si fuera del chat (no se guarda en el chat).
      const username = String(body.username ?? "").replace(/^@+/, "").trim().slice(0, 40);
      const text = String(body.text ?? "").trim().slice(0, 200);
      if (!username || !text) throw new WordGameError("Escribe un usuario y un mensaje");
      return applyWordGuesses(token, [{ userId: null, username, avatarUrl: null, text }]);
    }
  }
}
