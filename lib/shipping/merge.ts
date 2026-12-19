import { LIMITS, streetIncomplete, trimInterior, type AddressInput } from "./address";
import { matchColonia } from "./colonia";

/**
 * Palmstreet manda (decisión del dueño 2026-12-15): a todos se les ha enviado con la dirección de su
 * pedido en Palmstreet; lo que escriben en /envio se confunde o se repite (Ozen escribió su calle otra
 * vez en «interior»). Calle, C.P., ciudad, estado y nombre salen SIEMPRE de Palmstreet. De lo guardado
 * solo se toma lo que Palmstreet no da (teléfono, correo) y, si es del mismo C.P., la colonia, el
 * interior y las referencias como respaldo.
 *
 * Colonia: la de Palmstreet si es una oficial de su C.P. (catálogo de Correos); si no, la guardada si
 * lo es; si ninguna, se queda la mejor que hay y el panel la marca «falta colonia».
 * Calle: la de Palmstreet, salvo que allá no traiga número («Calle secundaria Luis») y la guardada (mismo
 * C.P.) sí: esa se la pidió su link o el formulario justo por eso. Igual el nombre si allá viene vacío.
 */
/**
 * C.P. que manda: el de Palmstreet, salvo que el dueño lo haya corregido para ESE C.P. de Palmstreet
 * (`fixesPalmstreetCp`). Los que buscan colonias del catálogo deben usar este, no el del snapshot.
 */
export const effectivePostalCode = (snapshotCp: string, saved: AddressInput | null | undefined) =>
  saved?.fixesPalmstreetCp && saved.fixesPalmstreetCp === snapshotCp ? saved.postalCode : snapshotCp;

export function palmstreetFirst(snapshot: AddressInput, saved: AddressInput | null, catalog: string[] = []): AddressInput {
  // El dueño corrigió el C.P. de Palmstreet: C.P., estado, ciudad y colonia los guardados (el resto, igual).
  if (saved && effectivePostalCode(snapshot.postalCode, saved) !== snapshot.postalCode) {
    const merged = palmstreetFirst({ ...snapshot, postalCode: saved.postalCode, state: saved.state, city: saved.city, colonia: saved.colonia }, { ...saved, fixesPalmstreetCp: null }, catalog);
    return { ...merged, colonia: matchColonia(catalog, saved.colonia) ?? saved.colonia };
  }
  const sameCp = Boolean(saved && saved.postalCode === snapshot.postalCode);
  const kept = sameCp ? saved : null;
  const colonia =
    matchColonia(catalog, snapshot.colonia) ??
    matchColonia(catalog, kept?.colonia) ??
    (catalog.length ? kept?.colonia || snapshot.colonia : snapshot.colonia || kept?.colonia) ??
    "";
  const street = streetIncomplete(snapshot.street) && kept && !streetIncomplete(kept.street) ? kept.street : snapshot.street;
  const interior =
    snapshot.interior ?? trimInterior(street, kept?.interior);
  return {
    recipientName: (snapshot.recipientName ?? "").trim().length >= 3 ? snapshot.recipientName : saved?.recipientName || snapshot.recipientName || "",
    // El guardado manda (lo confirmó el comprador o el dueño); si no, el de su pedido en Palmstreet (export).
    phone: saved?.phone || snapshot.phone || "",
    email: saved?.email ?? null,
    postalCode: snapshot.postalCode,
    state: snapshot.state,
    city: snapshot.city,
    colonia: colonia || "",
    street,
    interior,
    references: cleanReferences(kept?.references || snapshot.references || null, {
      // Solo se quita si repite una colonia OFICIAL: si la colonia es lo de la línea 2 sin revisar,
      // se conserva para cuando se elija la buena («Torre D departamento#8» no se pierde).
      colonia: matchColonia(catalog, colonia) ? colonia : null,
      street,
      interior,
    }),
  };
}

const plainKey = (text: string | null | undefined) =>
  (text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** Referencias que solo repiten la colonia (oficial), el interior o el número de la calle no se mandan. */
function cleanReferences(references: string | null, ctx: { colonia: string | null; street: string; interior: string | null }) {
  const key = plainKey(references);
  if (!references || !key) return null;
  if (ctx.colonia && key === plainKey(ctx.colonia)) return null;
  if (ctx.interior && key === plainKey(ctx.interior)) return null;
  if (/^\d+[a-z]?$/.test(key) && new RegExp(`(^|\\D)${key}(\\D|$)`, "i").test(ctx.street.toLowerCase())) return null;
  return references;
}

type PlatformSnapshot = {
  recipientName: string;
  street: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  coloniaGuess: string | null;
  /** Del export de órdenes (lib/palmstreet/orderExport.ts); la lectura de «Ready to ship» no lo trae. */
  phone?: string | null;
};

const squish = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
const digitsOf = (text: string) => text.replace(/\D/g, "");

/**
 * La dirección de Palmstreet en forma de guía (con el teléfono del export de órdenes, si ya llegó). La línea 2 es libre:
 *  - la colonia (si coincide con la que se encontró en el catálogo) → colonia;
 *  - un número («#507», «42», «145a»): sin número en la calle es el exterior («Av Lazaro Cardenas #507»);
 *    con número es el interior, salvo que la calle ya lo traiga;
 *  - cualquier otra cosa → referencias (y colonia escrita si no hubo una oficial: el panel la revisa).
 */
export function palmstreetAddress(snap: PlatformSnapshot): AddressInput {
  let street = squish(snap.street);
  const line2 = squish(snap.line2) || null;
  let colonia = squish(snap.coloniaGuess);
  let interior: string | null = null;
  let references: string | null = null;
  if (line2) {
    const isColonia = Boolean(colonia && matchColonia([colonia], line2));
    const isNumber = /^(#|no\.?|num\.?|n[uú]mero)?\s*\d{1,6}\s*[a-z]?$/i.test(line2);
    const isNoNumber = /^(s\s*\/?\s*n|sin\s+n[uú]mero)\.?$/i.test(line2);
    if (isColonia) {
      // ya está
    } else if (isNoNumber) {
      // «SN»: la casa no tiene número (es parte de la calle, no la colonia).
      if (!/\bs\s*\/?\s*n\b/i.test(street)) street = `${street} S/N`;
    } else if (isNumber) {
      const number = line2.replace(/^(#|no\.?|num\.?|n[uú]mero)\s*/i, "");
      // Sin número en la calle, o calle de Yucatán «18B x 11 y 13» (los números son las calles que cruzan): es el exterior.
      if (!/\d/.test(street) || /\bx\s*\d+\s*[a-z]?\s*y\s*\d+/i.test(street)) street = `${street} #${number}`;
      else if (!new RegExp(`(^|\\D)${digitsOf(number)}(\\D|$)`).test(street)) interior = number;
    } else {
      references = line2;
      if (!colonia) colonia = line2;
    }
  }
  return {
    recipientName: squish(snap.recipientName).slice(0, LIMITS.recipientName),
    phone: snap.phone && /^\d{10}$/.test(snap.phone) ? snap.phone : "",
    email: null,
    postalCode: snap.postalCode,
    state: snap.state,
    city: snap.city,
    colonia: colonia.slice(0, LIMITS.colonia),
    street: street.slice(0, LIMITS.street),
    interior: interior?.slice(0, LIMITS.interior) ?? null,
    references: references?.slice(0, LIMITS.references) ?? null,
  };
}
