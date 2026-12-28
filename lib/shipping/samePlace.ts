import { oneOff, squash, streetWords } from "@/lib/customers/matching";
import type { AddressInput } from "./address";

/**
 * ¿Dos direcciones llevan a la MISMA puerta? (dueño 2026-12-28: «no quiero mandar ningún paquete por error»). Puro: lo usan
 * el servidor (¿hay que preguntar cuál es?) y la guía (qué se pinta distinto). Escribirla de otra manera no cuenta
 * («Av. Insurgentes Sur 1602» = «insurgentes sur #1602»), ni que a una le falte un dato que la otra sí trae.
 */
export type PlaceField = "postalCode" | "street" | "interior" | "colonia";
type Place = Pick<AddressInput, "street" | "postalCode"> & { interior?: string | null; colonia?: string | null };

const numbers = (text: string): string[] => text.match(/\d+/g) ?? [];
const within = (a: string[], b: string[]) => a.every((n) => b.includes(n)) || b.every((n) => a.includes(n));

function sameStreet(a: Place, b: Place) {
  if (squash(a.street) === squash(b.street)) return true;
  const inside = (p: Place) => [...numbers(p.street), ...numbers(p.interior ?? "")];
  if (!within(numbers(a.street), inside(b)) && !within(numbers(b.street), inside(a))) return false;
  const [wa, wb] = [streetWords(a.street), streetWords(b.street)];
  if (!wa.length || !wb.length) return wa.length === wb.length;
  return wa.some((w) => wb.some((x) => w === x || (w.length >= 5 && oneOff(w, x))));
}

const aptKey = (p: Place) => numbers(p.interior ?? "").join("-") || squash(p.interior ?? "");

/** Qué cambia de lugar entre las dos (vacío = es la misma puerta). `colonias` = oficiales del C.P.: solo esas se comparan. */
export function placeDiff(a: Place, b: Place, colonias: string[] = []): PlaceField[] {
  const out: PlaceField[] = [];
  if (a.postalCode && b.postalCode && a.postalCode !== b.postalCode) out.push("postalCode");
  if (a.street.trim() && b.street.trim() && !sameStreet(a, b)) out.push("street");
  const [ia, ib] = [aptKey(a), aptKey(b)];
  // «int. 25» que solo repite el número de la calle no es otro departamento.
  if (ia && ib && ia !== ib && !numbers(b.street).includes(ia) && !numbers(a.street).includes(ib)) out.push("interior");
  const official = (name?: string | null) => colonias.find((c) => squash(c) === squash(name ?? ""));
  const [ca, cb] = [official(a.colonia), official(b.colonia)];
  if (!out.includes("postalCode") && ca && cb && ca !== cb) out.push("colonia");
  return out;
}
