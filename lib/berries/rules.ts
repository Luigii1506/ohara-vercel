import { SHOP_TZ } from "@/lib/time/shopZone";

/**
 * Berries (฿) = los puntos de Ohara (dueño 2026-12-21: «como BBVA»). Puro: lo usan el servidor y la página.
 *
 *  - 1 Berry = $0.10 MXN (así una compra de $500 de un VIP da 250 Berries).
 *  - Compras (live, Mystery y carpetas): VIP 5 %, los demás 2.5 % del total en pesos. Quedan «en camino»
 *    PURCHASE_HOLD_DAYS días (si Palmstreet la cancela o reembolsa, se quitan solas) y luego se pueden usar.
 *    Cuentan SOLO las compras desde PURCHASES_SINCE, el día que arrancaron (dueño 2026-12-21: «no se deben tomar las
 *    compras pasadas, se contarán a partir de hoy»; antes contaba desde el 21 nov y se quitaron con
 *    `scripts/berries-drop-old-purchases.ts`).
 *  - Una vez: vincular Palmstreet (LINK_BONUS) y tener la dirección de envío (ADDRESS_BONUS).
 *  - Diario: «Reclamar» una vez al día (hora de México) + bono al llegar a 3, 7, 14 y 30 días seguidos.
 *  - Lives: escribir en el chat de un live da LIVE_BERRIES + bono por lives seguidos.
 *  - TODO lo que no es compra se RECLAMA tocando en /perfil (dueño 2026-12-21: «tiene que darle clic para que les den
 *    los Berries… así los obligo a siempre meterse a su perfil»): vincular, dirección, diario (+ su racha) y cada live
 *    (+ su racha). El diario que no se reclama ese día se pierde; un live, LIVE_CLAIM_HOURS después de que termina.
 *  - Diario y lives SOLO con Palmstreet vinculado (sin eso se juntarían puntos con cuentas de Google de mentira).
 */

export const BERRY_MXN = 0.1;
export const PURCHASE_RATE = { vip: 0.05, normal: 0.025 } as const;
export const PURCHASE_HOLD_DAYS = 7;
/**
 * 21 dic 2026, 06:00 en México: el día que arrancaron los Berries. Lo de antes no cuenta. A las 6 y no a medianoche: el
 * live de la noche del 20 siguió hasta las 3:50 am del 21 y esas compras son de anoche (dueño: «las compras son en la noche»).
 */
export const PURCHASES_SINCE = new Date("2026-12-21T12:00:00Z");
/** Lives que cuentan para la racha: desde que arrancan los Berries (21 dic 2026, 00:00 en México). */
export const LIVES_SINCE = new Date("2026-12-21T06:00:00Z");

export const LINK_BONUS = 200;
export const ADDRESS_BONUS = 150;
/*
 * Lo gratis (diario + lives) NO debe rendir más que comprar (dueño 2026-12-21: «que no se inflen los Berries como loco»).
 * Antes: diario 10 + bonos 20/70/150/300 y live 15 + bonos 30/60/150 = hasta ~1,380 ฿ ($138) al mes sin comprar, lo
 * que gana alguien normal gastando $5,500. Ahora: máximo ~640 ฿ el primer mes y ~350 ฿ los siguientes (≈ lo que da
 * comprar $1,000–1,400). Además: cada bono de racha se paga UNA vez cada STREAK_BONUS_COOLDOWN_DAYS (romper la racha a
 * propósito para volver a cobrar los de 3/7/14 días ya no sirve) y un live cuenta con MIN_MY_LIVE_MESSAGES mensajes.
 */
export const DAILY_BERRIES = 5;
export const DAILY_STREAK_BONUS: Record<number, number> = { 3: 10, 7: 25, 14: 50, 30: 100 };
export const LIVE_BERRIES = 10;
export const LIVE_STREAK_BONUS: Record<number, number> = { 3: 15, 5: 30, 10: 75 };
/** Un bono de racha (p. ej. «7 días seguidos») se vuelve a pagar hasta pasados estos días. */
export const STREAK_BONUS_COOLDOWN_DAYS = 30;
/** Mensajes SUYOS en el chat para que un live cuente (un «hola» y salirse no cuenta). */
export const MIN_MY_LIVE_MESSAGES = 3;
/** Horas para reclamar los Berries de un live después de que termina (el diario se pierde al día siguiente). */
export const LIVE_CLAIM_HOURS = 48;

/** Pesos → Berries de una compra (hacia abajo: nunca damos de más). */
export const purchaseBerries = (mxn: number, vip: boolean) =>
  mxn > 0 ? Math.floor((mxn * (vip ? PURCHASE_RATE.vip : PURCHASE_RATE.normal)) / BERRY_MXN) : 0;

/** Lo que valen en pesos (para «≈ $125 MXN»). */
export const berriesToMxn = (berries: number) => Math.round(berries * BERRY_MXN * 100) / 100;

const TZ = SHOP_TZ;
/** «2026-12-21» en hora de México. */
export const mxDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** Día anterior de un «YYYY-MM-DD». */
export const prevDay = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Días seguidos que terminan en `last` (o el día anterior, si hoy aún no reclama). */
export function dailyStreak(days: Set<string>, today: string) {
  let cursor = days.has(today) ? today : prevDay(today);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = prevDay(cursor);
  }
  return streak;
}

/** Siguiente bono de racha (días que faltan y cuánto da). */
export function nextStreakBonus(streak: number, table: Record<number, number>) {
  const steps = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  const next = steps.find((n) => n > streak);
  return next ? { at: next, berries: table[next] } : null;
}

export const formatBerries = (n: number) => n.toLocaleString("es-MX");
