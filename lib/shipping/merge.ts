import { LIMITS, streetIncomplete, trimInterior, type AddressInput } from "./address";
import { matchColonia, typoColonia } from "./colonia";
import { placeDiff } from "./samePlace";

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
  chosenAddress(saved ?? null)?.postalCode ??
  (saved?.fixesPalmstreetCp && saved.fixesPalmstreetCp === snapshotCp ? saved.postalCode : snapshotCp);

// ─── Dirección elegida por el dueño ─────────────────────────────────────────
/**
 * Varias direcciones por cliente, UNA para la guía (dueño 2026-12-20, caso Ruisu: se mudó a Acapulco y Palmstreet
 * sigue con la de Tampico en todos sus pedidos). Hasta 3: la de Palmstreet, la que llenó (link/formulario = la fila
 * guardada) y la que escribió el dueño (`ownerAddress`). Sin elegir = automático (Palmstreet manda, como siempre).
 * La elegida va COMPLETA; teléfono, correo y nombre vacíos se toman de las otras.
 */
export type AddressChoice = "saved" | "owner";
export const choiceOf = (saved: AddressInput | null | undefined): AddressChoice | null =>
  saved?.useAddress === "saved" || saved?.useAddress === "owner" ? saved.useAddress : null;

const textOf = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** `ShippingAddress.ownerAddress` (JSON) → dirección, o null si no tiene lo mínimo (calle y C.P.). */
export function ownerAddressOf(json: unknown): AddressInput | null {
  if (!json || typeof json !== "object") return null;
  const raw = json as Record<string, unknown>;
  const address: AddressInput = {
    recipientName: textOf(raw.recipientName, LIMITS.recipientName),
    phone: textOf(raw.phone, 10),
    email: textOf(raw.email, LIMITS.email) || null,
    postalCode: textOf(raw.postalCode, 5),
    state: textOf(raw.state, LIMITS.state),
    city: textOf(raw.city, LIMITS.city),
    colonia: textOf(raw.colonia, LIMITS.colonia),
    street: textOf(raw.street, LIMITS.street),
    interior: textOf(raw.interior, LIMITS.interior) || null,
    references: textOf(raw.references, LIMITS.references) || null,
  };
  return address.street && /^\d{5}$/.test(address.postalCode) ? address : null;
}

/** Las que escribió el dueño antes de la de ahora (`ownerAddress.antes`): corregir otra no las borra. */
const OLDER_MAX = 4;
export const olderOwnerAddresses = (json: unknown): AddressInput[] => {
  const list = json && typeof json === "object" ? (json as { antes?: unknown }).antes : null;
  return (Array.isArray(list) ? list : []).map(ownerAddressOf).filter((a): a is AddressInput => Boolean(a)).slice(0, OLDER_MAX);
};

/** Lo que se guarda en `ownerAddress`: la nueva + las de antes. Si la de ahora iba al mismo lugar, solo se corrige (no se repite). */
export function ownerJson(next: AddressInput, current: unknown, colonias: string[] = []) {
  const now = ownerAddressOf(current);
  const older = [...(now && placeDiff(now, next, colonias).length ? [now] : []), ...olderOwnerAddresses(current)];
  const prints = new Set([addressPrint(next)]);
  const antes = older.filter((a) => !prints.has(addressPrint(a)) && prints.add(addressPrint(a))).slice(0, OLDER_MAX);
  return { ...next, ...(antes.length ? { antes } : {}) };
}

/** La dirección que eligió el dueño, completa; null = automático (o la elegida ya no existe). */
export function chosenAddress(saved: AddressInput | null, snapshot?: AddressInput | null): AddressInput | null {
  const use = choiceOf(saved);
  if (!saved || !use) return null;
  const base = use === "owner" ? ownerAddressOf(saved.ownerAddress) : saved;
  if (!base) return null;
  return {
    recipientName: base.recipientName || saved.recipientName || snapshot?.recipientName || "",
    phone: base.phone || saved.phone || snapshot?.phone || "",
    email: base.email || saved.email || null,
    postalCode: base.postalCode,
    state: base.state,
    city: base.city,
    colonia: base.colonia,
    street: base.street,
    interior: base.interior ?? null,
    references: base.references ?? null,
  };
}

/** Huella de una dirección (calle, interior, colonia, C.P.): para saber si Palmstreet cambió desde que el dueño eligió. */
export const addressPrint = (address: AddressInput | null | undefined) =>
  address ? [address.postalCode, address.colonia, address.street, address.interior].map((t) => plainKey(t)).join("|") : null;

/** Huella de TODO lo que tenemos de él, para guardar «Sí, es esta» sin haber elegido otra. */
export const decisionPrint = (snapshot: AddressInput | null, saved: AddressInput | null, others: AddressInput[] = []) =>
  `auto:${[snapshot, saved, ownerAddressOf(saved?.ownerAddress), ...others].map((a) => addressPrint(a) ?? "").join("~")}`;

export type AddressConflict = {
  /** differ = hay otra dirección a otro lugar y nadie ha dicho cuál es · palmstreet_changed = después de elegir, Palmstreet cambió. */
  kind: "differ" | "palmstreet_changed";
};

/**
 * ¿Hay duda de a DÓNDE se manda? (dueño 2026-12-28: «no quiero mandar ningún paquete por error»). Solo si dos direcciones
 * llevan a lugares distintos (`placeDiff`) y el dueño no ha dicho cuál es: mientras, no está lista ni se puede mandar a J&T.
 */
export function addressConflict(
  used: AddressInput,
  snapshot: AddressInput | null,
  saved: AddressInput | null,
  colonias: string[] = [],
  /** Las de sus OTRAS cuentas de Palmstreet unidas (dos cuentas, dos casas: también hay que preguntar). */
  accounts: AddressInput[] = []
): AddressConflict | null {
  if (saved && choiceOf(saved) && chosenAddress(saved, snapshot)) {
    const changed = Boolean(snapshot && saved.useChosenPs && addressPrint(snapshot) !== saved.useChosenPs);
    return changed && placeDiff(used, snapshot!, colonias).length ? { kind: "palmstreet_changed" } : null;
  }
  if (saved?.useChosenPs && saved.useChosenPs === decisionPrint(snapshot, saved, accounts)) return null;
  const others = [saved, ownerAddressOf(saved?.ownerAddress), ...accounts].filter((a): a is AddressInput => Boolean(a));
  return others.some((other) => placeDiff(used, other, colonias).length) ? { kind: "differ" } : null;
}

export function palmstreetFirst(snapshot: AddressInput, saved: AddressInput | null, catalog: string[] = []): AddressInput {
  // El dueño eligió otra dirección (la que llenó o la que escribió): va completa, Palmstreet solo rellena nombre/teléfono.
  const chosen = chosenAddress(saved, snapshot);
  if (chosen) return { ...chosen, colonia: typoColonia(catalog, chosen.colonia) ?? chosen.colonia };
  // El dueño corrigió el C.P. de Palmstreet: C.P., estado, ciudad y colonia los guardados (el resto, igual).
  if (saved && effectivePostalCode(snapshot.postalCode, saved) !== snapshot.postalCode) {
    const merged = palmstreetFirst({ ...snapshot, postalCode: saved.postalCode, state: saved.state, city: saved.city, colonia: saved.colonia }, { ...saved, fixesPalmstreetCp: null }, catalog);
    return { ...merged, colonia: matchColonia(catalog, saved.colonia) ?? saved.colonia };
  }
  const sameCp = Boolean(saved && saved.postalCode === snapshot.postalCode);
  const kept = sameCp ? saved : null;
  // Error de dedo SEGURO también cuenta («Los Pino» → «Los Pinos»; ver typoColonia: una sola candidata).
  const colonia =
    typoColonia(catalog, snapshot.colonia) ??
    typoColonia(catalog, kept?.colonia) ??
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

/** Mayúsculas, acentos, espacios y signos no cuentan. */
export const addressPlain = (text: string | null | undefined) => plainKey(text);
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

/** Qué hizo Ohara con la línea 2 de Palmstreet (para que el dueño vea lo que se corrigió solo). */
type Line2Reading = { street: string; colonia: string; interior: string | null; references: string | null; note: string | null };

const NUM = String.raw`\d{1,6}\s*[a-z]?`;
const INTERIOR_WORD = String.raw`(?:int\.?|interior|depto\.?|dpto\.?|departamento|depa|casa|house|apto\.?|local|piso|torre|edif\.?|edificio)`;
/** «50 int 89», «#50 depto 3», «50-int 89». */
const EXT_INT_RE = new RegExp(String.raw`^(?:#|no\.?|num\.?)?\s*(${NUM})\s*[,-]?\s*${INTERIOR_WORD}\s*#?\s*([\w-]{1,10})$`, "i");
/** «Lt.22», «Lote 7», «Mz 84 Lt 3», «Manzana 4». */
const LOT_RE = /^(?:(?:mz|mza|manzana)\.?\s*[\w-]{1,6}\s*,?\s*)?(?:(?:lt|lte|lote)\.?\s*[\w-]{1,6})$|^(?:mz|mza|manzana)\.?\s*[\w-]{1,6}$/i;
/** Solo el interior: «D 201», «Depto 4», «edif. i depto. 102», «local 1», «house 22». */
const ONLY_INTERIOR_RE = new RegExp(String.raw`^(?:${INTERIOR_WORD}\b.*\d.*|[a-z]\s*-?\s*\d{1,5})$`, "i");

/**
 * La línea 2 es libre: cada comprador pone ahí lo que quiere. Se lee así:
 *  - la colonia (si coincide con la que se encontró en el catálogo) → colonia;
 *  - «SN» → la calle no tiene número (S/N);
 *  - un número («#507», «42», «145a»): sin número en la calle es el exterior; con número es el interior,
 *    salvo que la calle ya lo traiga;
 *  - número + interior («50 int 89»): exterior + interior (dueño 2026-12-20, caso Emilio.);
 *  - lote/manzana («Lt.22», caso Vazquez): sin número en la calle, se pega a la calle (es su «número»);
 *  - solo interior («D 201», «local 1»): interior, NUNCA colonia;
 *  - cualquier otra cosa → referencias (y colonia escrita si no hubo una oficial: el panel la revisa).
 */
export function readLine2(rawStreet: string, rawLine2: string | null, coloniaGuess: string): Line2Reading {
  const street = squish(rawStreet);
  const line2 = squish(rawLine2) || null;
  const out: Line2Reading = { street, colonia: coloniaGuess, interior: null, references: null, note: null };
  if (!line2) return out;
  const noNumber = !/\d/.test(street) || /\bx\s*\d+\s*[a-z]?\s*y\s*\d+/i.test(street);
  if (coloniaGuess && matchColonia([coloniaGuess], line2)) return out;
  if (/^(s\s*\/?\s*n|sin\s+n[uú]mero)\.?$/i.test(line2)) {
    if (!/\bs\s*\/?\s*n\b/i.test(street)) out.street = `${street} S/N`;
    out.note = `Línea 2 «${line2}»: la casa no tiene número (S/N)`;
    return out;
  }
  if (new RegExp(String.raw`^(#|no\.?|num\.?|n[uú]mero)?\s*${NUM}$`, "i").test(line2)) {
    const number = line2.replace(/^(#|no\.?|num\.?|n[uú]mero)\s*/i, "");
    if (noNumber) {
      out.street = `${street} #${number}`;
      out.note = `Línea 2 «${line2}»: es el número exterior`;
    } else if (!new RegExp(`(^|\\D)${digitsOf(number)}(\\D|$)`).test(street)) {
      out.interior = number;
      out.note = `Línea 2 «${line2}»: es el número interior`;
    }
    return out;
  }
  const extInt = line2.match(EXT_INT_RE);
  if (extInt) {
    const [, ext, int] = extInt;
    if (noNumber) {
      out.street = `${street} #${ext.replace(/\s+/g, "")}`;
      out.interior = int;
      out.note = `Línea 2 «${line2}»: número exterior ${ext.replace(/\s+/g, "")} e interior ${int}`;
    } else {
      out.interior = int;
      out.note = `Línea 2 «${line2}»: interior ${int}`;
    }
    return out;
  }
  if (LOT_RE.test(line2)) {
    if (noNumber) {
      out.street = `${street} ${line2}`;
      out.note = `Línea 2 «${line2}»: lote/manzana, se pegó a la calle`;
    } else out.references = line2;
    return out;
  }
  if (ONLY_INTERIOR_RE.test(line2)) {
    // «house 22» con la calle «Calle cimapan 22»: repite el exterior, no es un interior (caso yomero).
    const exterior = street.match(/(\d+)\D*$/)?.[1];
    if (exterior && digitsOf(line2) === exterior) {
      out.references = line2;
      return out;
    }
    out.interior = line2;
    out.note = `Línea 2 «${line2}»: es el interior (no la colonia)`;
    return out;
  }
  out.references = line2;
  if (!coloniaGuess) out.colonia = line2;
  return out;
}

/** La dirección de Palmstreet en forma de guía (con el teléfono del export de órdenes, si ya llegó). Ver `readLine2`. */
export function palmstreetAddress(snap: PlatformSnapshot): AddressInput {
  const read = readLine2(snap.street, snap.line2, squish(snap.coloniaGuess));
  return {
    recipientName: squish(snap.recipientName).slice(0, LIMITS.recipientName),
    phone: snap.phone && /^\d{10}$/.test(snap.phone) ? snap.phone : "",
    email: null,
    postalCode: snap.postalCode,
    state: snap.state,
    city: snap.city,
    colonia: read.colonia.slice(0, LIMITS.colonia),
    street: read.street.slice(0, LIMITS.street),
    interior: read.interior?.slice(0, LIMITS.interior) ?? null,
    references: read.references?.slice(0, LIMITS.references) ?? null,
  };
}

/** Lo que Ohara corrigió solo de su dirección de Palmstreet (vacío = nada). */
export const palmstreetNotes = (snap: PlatformSnapshot): string[] => {
  const note = readLine2(snap.street, snap.line2, squish(snap.coloniaGuess)).note;
  return note ? [note] : [];
};
