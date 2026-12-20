/**
 * Momentos del ranking en el stream (dueño 2026-12-19): cuando el Rey de los Piratas o un Yonko de la semana COMPRA o
 * ENTRA al live, el overlay lo celebra (animación propia o un video del dueño, como los de Ohara chan).
 *
 * Puro (sin servidor): lo usan Studio → Ranking, el servidor (lib/ranking/momentsServer.ts) y el overlay.
 * Se configura por LUGAR (Rey, Yonko 1–4: la persona cambia cada lunes, el lugar no) y por MOMENTO (compra / entra).
 */

export type RankSeatKey = "king" | "yonko1" | "yonko2" | "yonko3" | "yonko4";
export type RankTrigger = "purchase" | "join";

export const RANK_SEAT_KEYS: RankSeatKey[] = ["king", "yonko1", "yonko2", "yonko3", "yonko4"];
export const RANK_TRIGGERS: RankTrigger[] = ["purchase", "join"];

/** Lugar 0 = Rey; 1–4 = Yonko. */
export const seatKeyOfIndex = (index: number): RankSeatKey | null => RANK_SEAT_KEYS[index] ?? null;

export const SEAT_LABEL: Record<RankSeatKey, string> = {
  king: "Rey de los Piratas",
  yonko1: "Yonko #1",
  yonko2: "Yonko #2",
  yonko3: "Yonko #3",
  yonko4: "Yonko #4",
};

export const TRIGGER_LABEL: Record<RankTrigger, string> = { purchase: "Compra", join: "Entra al live" };

/** Animación propia (sin video): «ohara» = tarjeta (corona dorada / tarjeta Yonko); «wanted» = cartel de SE BUSCA
 * (el del dueño, docs/animacion.html). */
export type RankLook = "ohara" | "wanted";

export const LOOK_LABEL: Record<RankLook, string> = { ohara: "Tarjeta", wanted: "Cartel WANTED" };

/** Recompensa del cartel: de mentiritas, por lugar (NUNCA lo que gastó: el ranking no enseña montos). */
export const WANTED_BOUNTY: Record<RankSeatKey, string> = {
  king: "5,564,800,000",
  yonko1: "4,000,000,000",
  yonko2: "3,500,000,000",
  yonko3: "3,000,000,000",
  yonko4: "2,500,000,000",
};

/** Cada cuánto puede volver a salir para la misma persona. */
export type RankRepeat = "always" | "live" | "minutes";

export type RankVideo = {
  url: string;
  /** Duración medida en el navegador al subirlo / pegarlo (null = no se pudo: se usa 8 s). */
  durationMs: number | null;
  /** Nombre del archivo, solo para el panel. */
  name?: string | null;
  muted?: boolean;
  /** Video hecho para UNA persona (trae su nombre): solo sale si el lugar es de ese usuario (minúsculas, sin @).
   * Si el lugar es de otro, sale la animación propia. */
  onlyFor?: string | null;
};

/** Centro de su foto y nombre encima del video, en % del lienzo del overlay (710×1265). Lo arrastra el dueño. */
export type RankCardAt = { x: number; y: number };

export const CARD_PRESETS: { label: string; at: RankCardAt }[] = [
  { label: "Arriba", at: { x: 50, y: 22 } },
  { label: "En medio", at: { x: 50, y: 50 } },
  { label: "Abajo", at: { x: 50, y: 78 } },
  { label: "Hasta abajo", at: { x: 50, y: 92 } },
];

const DEFAULT_CARD_AT: RankCardAt = { x: 50, y: 48 };
/** Lo de antes (Arriba / En medio / Abajo de la zona segura). */
const LEGACY_CARD_AT: Record<string, RankCardAt> = { top: { x: 50, y: 23 }, middle: { x: 50, y: 35 }, bottom: { x: 50, y: 48 } };

export const clampCardAt = (at: RankCardAt): RankCardAt => ({
  x: Math.round(Math.min(95, Math.max(5, at.x)) * 10) / 10,
  y: Math.round(Math.min(97, Math.max(3, at.y)) * 10) / 10,
});

export type RankMomentRule = {
  enabled: boolean;
  /** Animación propia cuando no hay video. */
  look: RankLook;
  /** Video propio (R2). Se queda guardado aunque se elija otra animación. */
  video: RankVideo | null;
  /** true = sale el video (si hay y le toca); false = la animación propia (`look`). */
  useVideo: boolean;
  /** Con video: también su foto, su @ y su título encima. */
  showCard: boolean;
  /** Con video y `showCard`: dónde va (arrastrable en el panel). */
  cardAt: RankCardAt;
  repeat: RankRepeat;
  /** Con repeat = "minutes". */
  minutes: number;
};

export type RankSeatRules = Record<RankTrigger, RankMomentRule>;

export type RankMomentConfig = {
  /** Interruptor general: apagado no sale nada (las pruebas sí). */
  enabled: boolean;
  seats: Record<RankSeatKey, RankSeatRules>;
  /** El mensaje de la tarjeta (se puede cambiar). {usuario} y {producto} se reemplazan. */
  texts: Record<RankTrigger, string>;
};

const rule = (enabled: boolean, repeat: RankRepeat, minutes = 10, look: RankLook = "ohara"): RankMomentRule => ({
  enabled,
  look,
  video: null,
  useVideo: false,
  showCard: true,
  cardAt: { ...DEFAULT_CARD_AT },
  repeat,
  minutes,
});

/** Lo de fábrica: el Rey siempre (cada compra, y al entrar 1 vez por live) con la corona dorada; los Yonko con el cartel
 * WANTED al entrar y cada 10 min al comprar. */
export const defaultRankMomentConfig = (): RankMomentConfig => ({
  enabled: true,
  seats: {
    king: { purchase: rule(true, "always"), join: rule(true, "live") },
    yonko1: { purchase: rule(true, "minutes", 10, "wanted"), join: rule(true, "live", 10, "wanted") },
    yonko2: { purchase: rule(true, "minutes", 10, "wanted"), join: rule(true, "live", 10, "wanted") },
    yonko3: { purchase: rule(true, "minutes", 10, "wanted"), join: rule(true, "live", 10, "wanted") },
    yonko4: { purchase: rule(true, "minutes", 10, "wanted"), join: rule(true, "live", 10, "wanted") },
  },
  texts: { purchase: "¡Compró {producto}!", join: "¡Llegó al live!" },
});

/** Usuario para comparar: minúsculas, sin @ ni espacios. */
export const handleKey = (username: string) => username.trim().replace(/^@+/, "").toLowerCase();

/** El video que le toca a quien ocupa el lugar (null = animación propia: no hay video o es de otra persona). */
export function videoFor(rule: RankMomentRule, username: string): RankVideo | null {
  if (!rule.useVideo || !rule.video) return null;
  if (rule.video.onlyFor && rule.video.onlyFor !== handleKey(username)) return null;
  return rule.video;
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

const normalizeVideo = (raw: unknown): RankVideo | null => {
  if (!isObj(raw) || typeof raw.url !== "string" || !/^https?:\/\//i.test(raw.url.trim())) return null;
  const ms = Number(raw.durationMs);
  return {
    url: raw.url.trim().slice(0, 1000),
    durationMs: Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null,
    name: typeof raw.name === "string" ? raw.name.slice(0, 120) : null,
    muted: raw.muted === true,
    onlyFor: typeof raw.onlyFor === "string" && raw.onlyFor.trim() ? handleKey(raw.onlyFor) : null,
  };
};

const normalizeCardAt = (raw: unknown): RankCardAt | null => {
  if (!isObj(raw)) return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  return Number.isFinite(x) && Number.isFinite(y) ? clampCardAt({ x, y }) : null;
};

const normalizeRule = (raw: unknown, fallback: RankMomentRule): RankMomentRule => {
  if (!isObj(raw)) return { ...fallback };
  const minutes = Number(raw.minutes);
  const video = raw.video === undefined ? fallback.video : normalizeVideo(raw.video);
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : fallback.enabled,
    look: raw.look === "ohara" || raw.look === "wanted" ? raw.look : fallback.look,
    video,
    // Reglas de antes (sin `useVideo`): tener video = usarlo.
    useVideo: typeof raw.useVideo === "boolean" ? raw.useVideo : Boolean(video),
    showCard: typeof raw.showCard === "boolean" ? raw.showCard : fallback.showCard,
    cardAt: normalizeCardAt(raw.cardAt) ?? (typeof raw.cardPosition === "string" ? LEGACY_CARD_AT[raw.cardPosition] : undefined) ?? fallback.cardAt,
    repeat: raw.repeat === "always" || raw.repeat === "live" || raw.repeat === "minutes" ? raw.repeat : fallback.repeat,
    minutes: Number.isFinite(minutes) ? Math.min(240, Math.max(1, Math.round(minutes))) : fallback.minutes,
  };
};

export function normalizeRankMomentConfig(raw: unknown): RankMomentConfig {
  const base = defaultRankMomentConfig();
  if (!isObj(raw)) return base;
  const seatsRaw = isObj(raw.seats) ? raw.seats : {};
  const textsRaw = isObj(raw.texts) ? raw.texts : {};
  const seats = {} as RankMomentConfig["seats"];
  for (const seat of RANK_SEAT_KEYS) {
    const s = isObj(seatsRaw[seat]) ? (seatsRaw[seat] as Record<string, unknown>) : {};
    seats[seat] = {
      purchase: normalizeRule(s.purchase, base.seats[seat].purchase),
      join: normalizeRule(s.join, base.seats[seat].join),
    };
  }
  const text = (key: RankTrigger) =>
    typeof textsRaw[key] === "string" && (textsRaw[key] as string).trim() ? (textsRaw[key] as string).trim().slice(0, 80) : base.texts[key];
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : base.enabled,
    seats,
    texts: { purchase: text("purchase"), join: text("join") },
  };
}

/** Cuánto dura un momento en pantalla. */
export const RANK_CARD_MS = { king: 7000, yonko: 5500, wanted: 4800 } as const;
export const RANK_VIDEO_DEFAULT_MS = 8000;
export const RANK_VIDEO_MAX_MS = 30_000;

export function momentDurationMs(seat: RankSeatKey, video: RankVideo | null, look: RankLook = "ohara"): number {
  if (video) return Math.min(RANK_VIDEO_MAX_MS, Math.max(2000, video.durationMs ?? RANK_VIDEO_DEFAULT_MS));
  if (look === "wanted") return RANK_CARD_MS.wanted;
  return seat === "king" ? RANK_CARD_MS.king : RANK_CARD_MS.yonko;
}

/** El texto de la tarjeta con {usuario} y {producto}. */
export function momentText(template: string, vars: { username: string; product?: string | null }): string {
  return template
    .replace(/\{usuario\}/gi, `@${vars.username}`)
    .replace(/\{producto\}/gi, vars.product?.trim() || "algo")
    .trim();
}

/**
 * ¿Ya puede volver a salir? `last` = la última vez que salió para esa persona con ese momento.
 * Compra + «Cada compra» = SIEMPRE (una por orden: 3 compras seguidas = 3 animaciones, en fila; dueño 2026-12-19).
 * Entrar + «Siempre» = máx. 1 por minuto (Palmstreet repite la entrada si se le corta la señal).
 */
export function canFireAgain(
  trigger: RankTrigger,
  rule: RankMomentRule,
  last: { at: string; liveId: string | null } | null | undefined,
  now: number,
  liveId: string | null
): boolean {
  if (!last) return true;
  if (rule.repeat === "always") return trigger === "purchase" || now - Date.parse(last.at) > 60_000;
  if (rule.repeat === "live") return Boolean(liveId) && last.liveId !== liveId;
  return now - Date.parse(last.at) >= rule.minutes * 60_000;
}
