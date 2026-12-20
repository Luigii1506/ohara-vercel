/**
 * Links a la ficha del cliente (/studio/clientes/<ref>). Sin prisma: se usa en el
 * navegador. La ficha acepta el id del cliente o una identidad ("ps:…", "u:…",
 * "g:…"); con una identidad crea al cliente si aún no existía y salta a su id.
 */

/** Misma llave que viewerKeyOf (lib/live-assistant/chat.ts). */
const palmstreetKey = (userId: string | null | undefined, username: string | null | undefined) =>
  userId ? userId : `name:${(username ?? "").trim().replace(/^@+/, "").toLowerCase()}`;

/** Ficha de un comprador / espectador de Palmstreet. */
export const customerHrefForViewer = (row: { userId?: string | null; username?: string | null }) =>
  `/studio/clientes/${encodeURIComponent(`ps:${palmstreetKey(row.userId, row.username)}`)}`;

/** Ficha por llave ya armada: "ps:<viewerKey>", "u:<userId>", "g:<guestKey>" o el id del cliente. */
export const customerHref = (ref: string | number) => `/studio/clientes/${encodeURIComponent(String(ref))}`;

/** Ficha de quien compró en una carpeta (cuenta o invitado). */
export const customerHrefForClaim = (row: { userId?: number | null; guestKey?: string | null; buyerKey?: string | null }) =>
  row.buyerKey
    ? customerHref(row.buyerKey)
    : row.userId
      ? customerHref(`u:${row.userId}`)
      : row.guestKey
        ? customerHref(`g:${row.guestKey}`)
        : null;
