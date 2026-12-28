import type { AddressInput } from "./address";

/**
 * Por qué una dirección no alcanza para la guía de J&T, en palabras del dueño (Studio → Generar guía →
 * «Corregir», dueño 2026-12-20: «me dice que falta calle y según yo tengo todo»). Puro: lo usan el servidor
 * (lib/shipping/board.ts) y el panel. La regla de cada campo es la MISMA de `missingOf` (board.ts) y
 * `streetIncomplete` (address.ts): aquí solo se explica.
 */

export type DoctorField = "recipientName" | "phone" | "postalCode" | "colonia" | "street";

/** Qué le pasa a la calle: vacía/muy corta, solo números («72777») o sin número exterior («Calle Antonio Yañez»). */
export function streetProblem(street: string | null | undefined): "empty" | "no_letters" | "no_number" | null {
  const text = (street ?? "").trim();
  if (text.length < 4) return "empty";
  if (!/[a-záéíóúñü]/i.test(text)) return "no_letters";
  if (!/\d/.test(text) && !/(^|[^a-z])s\s*\/?\s*n([^a-z]|$)|sin\s+n[uú]m/i.test(text)) return "no_number";
  return null;
}

/** Etiqueta corta de lo que falta («Falta número exterior», no «Falta calle» cuando la calle sí está). */
export function missingLabel(field: DoctorField, address: Pick<AddressInput, "street"> | null): string {
  if (field === "street") return address && streetProblem(address.street) === "no_number" ? "número exterior" : "calle y número";
  return { recipientName: "nombre", phone: "teléfono", postalCode: "C.P.", colonia: "colonia" }[field];
}

export const missingSummary = (missing: DoctorField[], address: Pick<AddressInput, "street"> | null) =>
  missing.map((m) => missingLabel(m, address)).join(", ");

const CHANGE_FIELDS = [
  ["recipientName", "Quién recibe"],
  ["phone", "Teléfono"],
  ["street", "Calle y número"],
  ["interior", "Interior"],
  ["colonia", "Colonia"],
  ["postalCode", "C.P."],
  ["references", "Referencias"],
] as const;
const plain = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Qué cambió el cliente contra la de antes (mayúsculas, acentos y espacios no cuentan). */
export const addressChanges = (before: Partial<AddressInput>, after: AddressInput) =>
  CHANGE_FIELDS.filter(([key]) => plain(before[key]) !== plain(after[key])).map(([key, label]) => ({
    label,
    before: String(before[key] ?? "").trim(),
    after: String(after[key] ?? "").trim(),
  }));

export type AddressIssue = { field: DoctorField; title: string; why: string; fix: string };

/** Cada cosa que falta, con el porqué y cómo se arregla. */
export function explainMissing(
  address: AddressInput | null,
  missing: DoctorField[],
  ctx: { fromPalmstreet?: boolean } = {}
): AddressIssue[] {
  if (!address) {
    return [
      {
        field: "street",
        title: "No tenemos su dirección",
        why: "No hay dirección de Palmstreet ni una guardada en Ohara.",
        fix: "Escríbela abajo o mándale su link con «Pedir datos».",
      },
    ];
  }
  const origin = ctx.fromPalmstreet ? " Así viene en su pedido de Palmstreet." : "";
  return missing.map((field): AddressIssue => {
    switch (field) {
      case "street": {
        const problem = streetProblem(address.street);
        if (problem === "no_number") {
          return {
            field,
            title: "Falta el número exterior",
            why: `La calle dice «${address.street}» pero no trae número.${origin} J&T necesita el número de la casa para encontrarla.`,
            fix: "Agrega el número a la calle (ej. «" + address.street + " 25») o, si la casa no tiene número, «S/N».",
          };
        }
        if (problem === "no_letters") {
          return {
            field,
            title: "La calle es solo un número",
            why: `Dice «${address.street}»: le falta el nombre de la calle.${origin}`,
            fix: "Escribe el nombre de la calle y el número (ej. «Av. Juárez 120»).",
          };
        }
        return { field, title: "Falta la calle", why: `No tenemos calle.${origin}`, fix: "Escribe la calle y el número exterior." };
      }
      case "phone":
        return address.phone
          ? { field, title: "El teléfono está incompleto", why: `«${address.phone}» no tiene 10 dígitos.`, fix: "Escribe los 10 dígitos (sin +52)." }
          : {
              field,
              title: "Falta el teléfono",
              why: "Palmstreet no siempre lo da: llega del export de órdenes, de su link o lo escribes tú.",
              fix: "Escríbelo abajo, o deja la guía sin teléfono y escríbelo en J&T.",
            };
      case "colonia":
        return address.colonia
          ? {
              field,
              title: "La colonia no es de su C.P.",
              why: `«${address.colonia}» no está en la lista de Correos del C.P. ${address.postalCode}. J&T solo acepta una de esa lista.`,
              fix: "Elige la colonia de la lista. Si ninguna es, revisa el C.P.",
            }
          : { field, title: "Falta la colonia", why: "No tenemos colonia.", fix: "Elige la colonia de la lista de su C.P." };
      case "postalCode":
        return { field, title: "El C.P. no sirve", why: `«${address.postalCode || "vacío"}» no tiene 5 dígitos.`, fix: "Escribe el C.P. de 5 dígitos." };
      case "recipientName":
        return { field, title: "Falta quién recibe", why: "No hay un nombre completo para la guía.", fix: "Escribe el nombre de quien recibe." };
    }
  });
}

/** La calle tiene nombre pero no número («Calle Antonio Yañez»): solo hay que pedir el número. */
export const onlyNumberMissing = (street: string | null | undefined) =>
  streetProblem(street) === "no_number" && /[a-záéíóúñü]{3}/i.test(street ?? "") && !/\d/.test(street ?? "");

/** «25», «#88A», «88 A», «12-B» → «#25»…; «S/N», «sin número», «no tiene» → «S/N»; otra cosa → null. */
export function houseNumber(raw: unknown): string | null {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (/^(s\s*\/?\s*n|sin\s+n[uú]mero|no\s+tiene(\s+n[uú]mero)?)\.?$/i.test(text)) return "S/N";
  const m = text.match(/^(?:#|no\.?|n[uú]m(?:ero)?\.?)?\s*(\d{1,6})\s*-?\s*([a-z]{0,2})$/i);
  return m ? `#${m[1]}${m[2].toUpperCase()}` : null;
}
