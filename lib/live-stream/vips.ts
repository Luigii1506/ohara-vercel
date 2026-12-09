/**
 * Clientes VIP del stream: sus órdenes se saltan la fila (ver orderQueue.ts).
 * Entre VIPs, va primero el que compró primero.
 *
 * Son los suscriptores de Palmstreet (Seller Subscription → My subscribers).
 * Identifica a cada VIP por su `userId` de Palmstreet (no cambia aunque el
 * cliente se cambie el nombre). Lo ves en /admin/live-stream → toca una orden
 * del cliente → «User ID (Palmstreet)». El `username` es para que sepas quién
 * es; si una entrada no trae `userId`, se compara por nombre (sin mayúsculas ni @).
 *
 * `until`: suscripción cancelada que sigue con acceso hasta esa fecha
 * ("Access until …"); después de ese día deja de ser VIP sola.
 *
 * Al agregar o quitar a alguien, sus órdenes en la fila se reacomodan solas.
 */

export type LiveStreamVip = {
  userId?: string;
  username: string;
  /** Fecha (YYYY-MM-DD) hasta la que sigue siendo VIP — incluida. */
  until?: string;
};

// Lista del 2026-12-08 (17 suscriptores: 15 activos + 2 cancelados con acceso).
export const LIVE_STREAM_VIPS: LiveStreamVip[] = [
  { userId: "U2NidtITS9VaQgydxgrk0QxKQQs2", username: "ARCTcg" },
  { userId: "lbUs7R76Akh63SbRGt795R9rVxF2", username: "Doctoracai", until: "2027-01-07" }, // cancelada
  { userId: "H1WQbBVBSiejUbye3SP0qtd8ZwD2", username: "sr.oscuro" },
  { userId: "A1zNFKb03GUyUuBwTUUvzsMKopF2", username: "toledo100x" },
  { userId: "dY3YKOOir5chEKnRwcPjt4R1Hg32", username: "ElMomo4200" },
  { userId: "ky4uRRmW0ITp0C18gJFW6nlVR2B3", username: "TurkyUwU" },
  { userId: "UbXMvto9jCcEslYahJa4mQIDFdA2", username: "kingSur" },
  { userId: "Vq4YSEy1UkYWaz15ALfm40U3Lhf1", username: "Pakolaz" },
  { userId: "50PzE3rnGHZ3JrerFTFyNzVM16r1", username: "ROCIOBIGMOMDEOHARA" },
  { userId: "hYnLgard6ET6qRM9hNewBMHeDMy2", username: "Gimnasiodelaruta" },
  { userId: "Fw7GIXEPyfY5n52ZHPB8R6nq5312", username: "RoyVerduras" },
  // Sin userId todavía (no ha comprado ni escrito en un live): se compara por nombre.
  { username: "Inoseke" },
  { userId: "6P0QXFfLCSUjJ4S1ug460gjTig53", username: "luisbalsi" },
  { userId: "u9eTLS5TwJb3nYKHpesAscrCDNF2", username: "Anita.la.huerfanita", until: "2026-12-28" }, // cancelada
  { userId: "91X836ZRHvPVedfs4ijCyIN6CH02", username: "Z3uzdark" },
  { userId: "DKcC6FMEycQvQ9BFp5jGu2PS5ii2", username: "Omar1132" },
  { userId: "fLF3vmuNz2ZLh9LYxLYdQH2JJxr1", username: "JOSESITO" },
  // 2026-12-08 · nuevo (ojo: "muito.juginho", sin "e", es OTRA cuenta).
  { userId: "MpTuFO628oZ9Mh22eG7eDarAUCu1", username: "muito.jueginho" },
];

const normalizeName = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

/** Vigente: sin `until`, o hasta el final de ese día (hora de México). */
const isActive = (vip: LiveStreamVip, now: number) =>
  !vip.until || now <= Date.parse(`${vip.until}T23:59:59-06:00`);

export function isLiveStreamVip(buyer: { userId?: string | null; username?: string | null }): boolean {
  const now = Date.now();
  const name = buyer.username ? normalizeName(buyer.username) : null;
  return LIVE_STREAM_VIPS.some(
    (vip) =>
      isActive(vip, now) &&
      // Por userId cuando ambos lo traen; si no, por nombre.
      (vip.userId && buyer.userId
        ? vip.userId === buyer.userId
        : name !== null && normalizeName(vip.username) === name)
  );
}
