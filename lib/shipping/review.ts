import type { AddressInput } from "./address";
import { addressPlain, chosenAddress } from "./merge";
import { placeDiff } from "./samePlace";

/**
 * El cliente cambió algo desde su link, el formulario o «Mis direcciones»: ¿hay que revisarlo y QUÉ cambió? (dueño
 * 2026-12-28: «no me queda claro cuando estoy revisando qué se cambió ni nada»). Puro.
 */

/** La línea 2 de Palmstreet que no se reconoció queda como colonia Y referencia («olmo 303»): no es una colonia de verdad. */
const plainOf = (a: AddressInput, f: ChangeField) => (f === "colonia" && addressPlain(a.colonia) === addressPlain(a.references) ? "" : addressPlain(a[f]));

/**
 * ¿De verdad hay algo que revisar? La fila dice `pendingReview`, pero si la casa y el teléfono son los de su pedido en
 * Palmstreet (solo agregó colonia, correo o referencias) no hay nada que decidir: nadie desvió el paquete.
 */
export function needsReview(row: { pendingReview: boolean }, saved: AddressInput, snapshot: AddressInput | null): boolean {
  if (!row.pendingReview) return false;
  if (!snapshot) return true;
  const chosen = chosenAddress(saved, snapshot);
  if ([saved, ...(chosen ? [chosen] : [])].some((a) => placeDiff(a, snapshot).length)) return true;
  if (addressPlain((chosen ?? saved).phone) !== addressPlain(snapshot.phone)) return true;
  // Con una elegida va completa: también el nombre y la colonia salen de ahí (en automático los pone Palmstreet).
  return Boolean(chosen) && (["recipientName", "colonia"] as const).some((f) => plainOf(chosen!, f) && plainOf(snapshot, f) && plainOf(chosen!, f) !== plainOf(snapshot, f));
}

export type ChangeField = "recipientName" | "phone" | "street" | "interior" | "colonia" | "postalCode";
export type AddressChange = { field: ChangeField; label: string; before: string; after: string };
export type ReviewInfo = {
  /** place = pide otro lugar · data = misma casa, otro teléfono o nombre · new = no hay otra con qué comparar. */
  kind: "place" | "data" | "new";
  changes: AddressChange[];
  /** Lo que antes no había y agregó. */
  added: string[];
  /** Cuándo lo escribió. */
  at: string | null;
};

const FIELDS: [ChangeField, string][] = [
  ["recipientName", "Quién recibe"],
  ["phone", "Teléfono"],
  ["street", "Calle y número"],
  ["interior", "Interior"],
  ["colonia", "Colonia"],
  ["postalCode", "C.P."],
];
const textOf = (a: AddressInput, f: ChangeField) => (f === "postalCode" ? [a.postalCode, a.city].filter(Boolean).join(" · ") : String(a[f] ?? "").trim());

/** Lo distinto entre dos direcciones, dato por dato. Escribir la misma calle de otra forma no cuenta. */
export function compareAddresses(before: AddressInput, after: AddressInput): { changes: AddressChange[]; added: string[] } {
  const place = placeDiff(before, after);
  const changes: AddressChange[] = [];
  const added: string[] = [];
  for (const [field, label] of FIELDS) {
    const [a, b] = [plainOf(before, field), plainOf(after, field)];
    if (a === b || !b) continue;
    if (!a) {
      added.push(label.toLowerCase());
      continue;
    }
    if ((field === "street" || field === "interior") && !place.includes(field)) continue;
    changes.push({ field, label, before: textOf(before, field), after: textOf(after, field) });
  }
  return { changes, added };
}

/** Qué cambió, contra lo que tenía antes (o, si no se guardó, contra su pedido de Palmstreet). */
export function reviewInfo(input: { used: AddressInput; saved: AddressInput; previous: AddressInput | null; snapshot: AddressInput | null; at: string | null }): ReviewInfo {
  const { used, saved, previous, snapshot, at } = input;
  // En automático la guía sigue saliendo con la de Palmstreet: lo que pidió es lo que escribió.
  const asked = placeDiff(used, saved).length && !chosenAddress(saved, snapshot) ? saved : used;
  const bases = [previous, snapshot].filter((a): a is AddressInput => Boolean(a));
  const found = bases.map((base) => ({ base, ...compareAddresses(base, asked) }));
  const best = found.find((f) => placeDiff(f.base, asked).length) ?? found.find((f) => f.changes.length) ?? found[0];
  if (!best) return { kind: "new", changes: [], added: [], at };
  return { kind: placeDiff(best.base, asked).length ? "place" : best.changes.length || best.added.length ? "data" : "new", changes: best.changes, added: best.added, at };
}

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} y ${words[words.length - 1]}`);

/** En una frase, para el letrero y la tabla: «Cambió su teléfono». */
export function reviewTitle(info: ReviewInfo | null | undefined): string {
  if (!info || info.kind === "place") return "Pidió otra dirección";
  if (info.kind === "new") return "Dirección nueva";
  return info.changes.length ? `Cambió: ${list(info.changes.map((c) => c.label.toLowerCase()))}` : `Agregó: ${list(info.added)}`;
}
