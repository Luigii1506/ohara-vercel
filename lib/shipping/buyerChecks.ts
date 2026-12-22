import { emailProblem, phoneProblem } from "./address";
import { houseNumber } from "./addressDoctor";
import { tx, type Lang } from "@/lib/i18n/lang";

/**
 * Revisiones de los formularios del comprador (puro: navegador y pruebas). Calle y número exterior van en dos campos
 * (components/shipping/BuyerInputs.tsx) y se guardan juntos como siempre («Av. Juárez #25»).
 */

export const SIN_NUMERO = "S/N";
/** «Av. Juárez #25», «Av. Juárez 25 B», «Calle 5 S/N» → calle + número. Lo que no se entiende queda todo en la calle. */
export function splitStreet(street: string): { name: string; number: string } {
  const text = street.replace(/\s+/g, " ").trim();
  const sn = text.match(/^(.*?)[\s,]*(?:s\s*\/\s*n|sin\s+n[uú]mero)\.?$/i);
  if (sn && sn[1].length >= 2) return { name: sn[1], number: SIN_NUMERO };
  const m = text.match(/^(.*?[a-záéíóúñü.)].*?)[\s,]+(?:#|no\.?|n[uú]m(?:ero)?\.?)?\s*(\d{1,6}(?:\s*-?\s*[a-z]{1,2})?)$/i);
  if (m && m[1].trim().length >= 2) return { name: m[1].trim(), number: m[2].replace(/\s+/g, "").toUpperCase() };
  return { name: text, number: "" };
}
/** Calle + número → como se guarda («Av. Juárez #25», «Av. Juárez S/N»). Sin número = solo la calle (el formulario lo marca). */
export function joinStreet(name: string, number: string) {
  const calle = name.replace(/\s+/g, " ").trim();
  const n = number.trim();
  if (!n) return calle;
  const clean = n === SIN_NUMERO ? SIN_NUMERO : houseNumber(n) ?? n;
  return `${calle} ${clean}`.trim();
}
/** Revisión de los dos campos: qué falta (en sus palabras). */
export function streetProblem(street: string, lang: Lang = "es"): { name?: string; number?: string } | null {
  const { name, number } = splitStreet(street);
  if (name.trim().length < 3 || !/[a-záéíóúñü]/i.test(name))
    return { name: tx(lang, "Escribe el nombre de tu calle.", "Enter your street name.") };
  if (!number)
    return { number: tx(lang, "Escribe el número de tu casa o toca «Sin número».", "Enter your street number or tap “No number”.") };
  if (number !== SIN_NUMERO && !houseNumber(number))
    return { number: tx(lang, "Solo el número (ej. 25 o 88A).", "Just the number (e.g. 25 or 88A).") };
  return null;
}


/** Revisión de una dirección completa del comprador, igual en /envio, el link personal y «Mis direcciones». */
export function checkBuyerAddress(a: {
  recipientName: string;
  phone: string;
  email: string;
  postalCode: string;
  state: string;
  city: string;
  colonia: string;
  street: string;
}, lang: Lang = "es") {
  const errors: Partial<Record<"recipientName" | "phone" | "email" | "postalCode" | "state" | "city" | "colonia" | "street", string>> = {};
  if (a.recipientName.trim().length < 3)
    errors.recipientName = tx(lang, "Escribe el nombre completo de quien recibe.", "Enter the full name of the person receiving it.");
  const phone = phoneProblem(a.phone, lang);
  if (phone) errors.phone = phone;
  const email = emailProblem(a.email, true, lang);
  if (email) errors.email = email;
  if (a.postalCode.replace(/\D/g, "").length !== 5)
    errors.postalCode = tx(lang, "El código postal tiene 5 dígitos.", "The ZIP code has 5 digits.");
  if (!a.state.trim()) errors.state = tx(lang, "Falta el estado.", "State is missing.");
  if (!a.city.trim()) errors.city = tx(lang, "Falta la ciudad o municipio.", "City is missing.");
  if (!a.colonia.trim()) errors.colonia = tx(lang, "Elige tu colonia.", "Pick your neighborhood (colonia).");
  const street = streetProblem(a.street, lang);
  if (street) errors.street = street.name ?? street.number;
  return errors;
}
