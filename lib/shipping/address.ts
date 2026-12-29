/**
 * Dirección de envío: validación y forma, con los límites del formulario de
 * J&T (vip.jtjms-mx.com/singleOrder) para que la guía se llene sin recortes.
 * Sin Prisma: lo usan también el formulario público y el panel.
 */

import { tx, type Lang } from "@/lib/i18n/lang";

export const LIMITS = {
  recipientName: 60,
  phone: 10,
  /** J&T solo acepta 30; uno más largo se guarda pero no se pasa a la guía. */
  emailForGuide: 30,
  email: 120,
  postalCode: 5,
  state: 60,
  city: 80,
  colonia: 120,
  street: 160,
  interior: 40,
  references: 200,
} as const;

export type AddressInput = {
  recipientName: string;
  phone: string;
  email?: string | null;
  postalCode: string;
  state: string;
  city: string;
  colonia: string;
  street: string;
  interior?: string | null;
  references?: string | null;
  /** Solo de una guardada: el C.P. de Palmstreet que el dueño corrigió (ver ShippingAddress.fixesPalmstreetCp). */
  fixesPalmstreetCp?: string | null;
  /** Solo de una guardada: cuál dirección eligió el dueño (ShippingAddress.useAddress; ver lib/shipping/merge.ts `chosenAddress`). */
  useAddress?: string | null;
  /** Solo de una guardada: la que escribió el dueño aparte (ShippingAddress.ownerAddress). */
  ownerAddress?: unknown;
  /** Solo de una guardada: con qué direcciones a la vista decidió el dueño (ShippingAddress.useChosenPs; ver `addressConflict`). */
  useChosenPs?: string | null;
};

export type AddressFieldErrors = Partial<Record<keyof AddressInput, string>>;

const squish = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * Formato único de teléfono: los 10 dígitos de México, como TEXTO ("6641234567"). Es lo que va a J&T
 * («*Teléfono receptor» del Excel y «Llenar en J&T»), al formulario y a la base.
 * Quita lo que se le pega: +52, 52 1, 0052, 044/045 (celular viejo), 01 (larga distancia vieja), espacios,
 * guiones, paréntesis y el «=» de una fórmula de Excel. Un número de celda de Excel (529614490654) se lee
 * entero; si llega ya escrito como «5.29614E+11», Excel le quitó dígitos: no se adivina, sale vacío.
 * Un número que no queda en 10 dígitos se regresa tal cual (el formulario lo marca).
 */
export function normalizePhone(value: unknown) {
  if (typeof value === "number") value = Number.isFinite(value) ? Math.round(value).toString() : "";
  const text = String(value ?? "").trim().replace(/\.0+$/, "");
  if (/\d[.,]?\d*\s*e\s*\+?\s*\d+/i.test(text)) return "";
  let digits = text.replace(/\D/g, "");
  if (digits.length === 15 && digits.startsWith("00521")) digits = digits.slice(5);
  else if (digits.length === 14 && digits.startsWith("0052")) digits = digits.slice(4);
  else if (digits.length === 13 && digits.startsWith("521")) digits = digits.slice(3);
  else if (digits.length === 13 && /^04[45]/.test(digits)) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("52")) digits = digits.slice(2);
  else if (digits.length === 12 && digits.startsWith("01")) digits = digits.slice(2);
  return digits;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * Correo de los formularios del comprador (dueño 2026-12-21: «no validamos que sea un correo válido»): letras,
 * números y . _ % + - antes de la @, un dominio con punto y terminación de 2+ letras. El de arriba (suelto) sigue para
 * lo que ya está guardado y lo que escribe el dueño.
 */
export const EMAIL_STRICT_RE = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9_%+-])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i;

const EMAIL_DOMAINS = ["gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "yahoo.com.mx", "icloud.com", "live.com", "live.com.mx", "hotmail.es", "outlook.es", "prodigy.net.mx", "me.com"];
const editDistance = (a: string, b: string) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const next = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = next;
    }
  }
  return row[b.length];
};
/** «luis@gmial.com» → «luis@gmail.com» (error de dedo en un dominio conocido); null = se ve bien o no sabemos. */
export function emailTypoFix(email: string): string | null {
  const text = email.trim().toLowerCase();
  const at = text.lastIndexOf("@");
  if (at < 1) return null;
  const domain = text.slice(at + 1);
  if (!domain || EMAIL_DOMAINS.includes(domain)) return null;
  let best: string | null = null;
  let bestDistance = 3;
  for (const known of EMAIL_DOMAINS) {
    const distance = editDistance(domain, known);
    if (distance < bestDistance) {
      best = known;
      bestDistance = distance;
    }
  }
  return best ? `${text.slice(0, at)}@${best}` : null;
}
/** Revisión del correo del comprador: null = bien. */
export function emailProblem(email: string | null | undefined, required = true, lang: Lang = "es"): string | null {
  const text = (email ?? "").trim();
  if (!text) return required ? tx(lang, "Escribe tu correo.", "Enter your email.") : null;
  if (!text.includes("@")) return tx(lang, "Al correo le falta la @.", "Your email is missing the @.");
  if (!EMAIL_STRICT_RE.test(text))
    return tx(lang, "Revisa el correo: algo así como nombre@gmail.com.", "Check your email: something like name@gmail.com.");
  return null;
}

/** «6641234567» → «664 123 4567»; CDMX, Guadalajara y Monterrey (55, 33, 81) → «55 1234 5678». */
export function formatPhone(digits: string) {
  const d = digits.replace(/\D/g, "").slice(0, 10);
  const two = /^(55|56|33|81)/.test(d);
  const parts = two ? [d.slice(0, 2), d.slice(2, 6), d.slice(6)] : [d.slice(0, 3), d.slice(3, 6), d.slice(6)];
  return parts.filter(Boolean).join(" ");
}
/** Revisión del teléfono del comprador: null = bien. */
export function phoneProblem(phone: string | null | undefined, lang: Lang = "es"): string | null {
  const d = normalizePhone(phone);
  if (!d) return tx(lang, "Escribe tu teléfono.", "Enter your phone number.");
  if (d.length < 10)
    return tx(
      lang,
      `Faltan ${10 - d.length} dígito${10 - d.length === 1 ? "" : "s"}: son 10.`,
      `${10 - d.length} more digit${10 - d.length === 1 ? "" : "s"} needed: it's 10.`,
    );
  if (d.length > 10) return tx(lang, "Son solo 10 dígitos (sin +52).", "It's only 10 digits (no +52).");
  if (/^(\d)\1{9}$/.test(d) || d === "1234567890") return tx(lang, "Ese teléfono no parece real.", "That phone number doesn't look real.");
  return null;
}

const squashAddr = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(calle|av|avenida|interior|int|depto|dpto|departamento|num|numero|no)\b\.?/g, " ")
    .replace(/[^a-z0-9]/g, "");

/**
 * El comprador volvió a escribir su calle en «Número interior» (Ozen: calle «Villista 245 interior 21»,
 * interior «Villista #245 interior #21» → la guía decía la dirección dos veces). Interiores cortos
 * («4», «2B») nunca cuentan como repetidos.
 */
export function interiorRepeatsStreet(street: string, interior: string | null | undefined) {
  const s = squashAddr(street);
  const i = squashAddr(interior ?? "");
  if (!s || !i) return false;
  const meaningful = i.length >= 4 || (i.length >= 3 && /[a-z]/.test(i) && /\d/.test(i));
  if (meaningful && (s.includes(i) || i.includes(s))) return true;
  // La calle ya trae su interior («Villista 245 interior 21» + interior «21»).
  const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const escaped = i.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(\\bint\\b|\\binterior\\b|\\bdepto\\b|\\bdpto\\b|\\bdepartamento\\b|#)\\.?\\s*${escaped}\\b`).test(plain(street));
}

/** «Héroes del Bajío 116» + interior «116 A» → «A» (el número exterior no se repite en el interior). */
export function trimInterior(street: string, interior: string | null | undefined): string | null {
  const text = (interior ?? "").replace(/\s+/g, " ").trim();
  if (!text || interiorRepeatsStreet(street, text)) return null;
  const m = text.match(/^#?\s*(\d+)\s*[-\s]\s*(.+)$/);
  // Solo si es el número exterior (el último número de la calle), no el nombre («Calle 5 #20» + «5 B» se queda).
  const exterior = street.match(/(\d+)\D*$/)?.[1];
  if (m && exterior === m[1]) return m[2].trim() || null;
  return text;
}

/** Valida y limpia. Devuelve la dirección lista o los errores por campo. */
/**
 * La calle alcanza para la guía: con letras y con número exterior (o «S/N» si la casa no tiene).
 * «72777», «19» o «Calle secundaria Luis» (sin número) no: J&T no encuentra la casa.
 */
export function streetIncomplete(street: string | null | undefined) {
  const text = (street ?? "").trim();
  if (text.length < 4 || !/[a-záéíóúñü]/i.test(text)) return true;
  return !/\d/.test(text) && !/(^|[^a-z])s\s*\/?\s*n([^a-z]|$)|sin\s+n[uú]m/i.test(text);
}

export function validateAddress(
  raw: Partial<Record<keyof AddressInput, unknown>>,
  /**
   * requireEmail: formularios del comprador (/envio); el dueño y la guía de J&T no lo piden.
   * baseStreet: la calle viene de lo que ya teníamos (Palmstreet) y no se le pidió: se guarda aunque
   * le falte el número (el panel la marca) para no perder su teléfono.
   */
  opts: { requireEmail?: boolean; baseStreet?: boolean; lang?: Lang } = {}
):
  | { ok: true; address: AddressInput }
  | { ok: false; errors: AddressFieldErrors } {
  const address: AddressInput = {
    recipientName: squish(raw.recipientName, LIMITS.recipientName),
    phone: normalizePhone(raw.phone),
    email: squish(raw.email, LIMITS.email).toLowerCase() || null,
    postalCode: String(raw.postalCode ?? "").replace(/\D/g, "").slice(0, 5),
    state: squish(raw.state, LIMITS.state),
    city: squish(raw.city, LIMITS.city),
    colonia: squish(raw.colonia, LIMITS.colonia),
    street: squish(raw.street, LIMITS.street),
    interior: squish(raw.interior, LIMITS.interior) || null,
    references: squish(raw.references, LIMITS.references) || null,
  };
  address.interior = trimInterior(address.street, address.interior);
  const errors: AddressFieldErrors = {};
  const lang = opts.lang ?? "es";
  if (address.recipientName.length < 3)
    errors.recipientName = tx(lang, "Escribe el nombre completo de quien recibe.", "Enter the full name of the person receiving it.");
  if (address.phone.length !== 10) errors.phone = tx(lang, "El teléfono debe tener 10 dígitos.", "The phone number must have 10 digits.");
  // Formularios del comprador: la revisión estricta (lo guardado y lo del dueño siguen con la suelta).
  const emailError = opts.requireEmail
    ? emailProblem(address.email, true, lang)
    : address.email && !EMAIL_RE.test(address.email)
      ? tx(lang, "Revisa el correo.", "Check your email.")
      : null;
  if (emailError) errors.email = emailError;
  if (opts.requireEmail && !errors.phone) {
    const phoneError = phoneProblem(address.phone, lang);
    if (phoneError) errors.phone = phoneError;
  }
  if (address.postalCode.length !== 5) errors.postalCode = tx(lang, "El código postal tiene 5 dígitos.", "The ZIP code has 5 digits.");
  if (!address.state) errors.state = tx(lang, "Falta el estado.", "State is missing.");
  if (!address.city) errors.city = tx(lang, "Falta la ciudad o municipio.", "City is missing.");
  if (!address.colonia) errors.colonia = tx(lang, "Falta la colonia.", "Neighborhood (colonia) is missing.");
  if (opts.baseStreet ? address.street.length < 4 : streetIncomplete(address.street)) {
    errors.street = tx(
      lang,
      "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).",
      "Enter the street and street number (or “S/N” if your home has none).",
    );
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, address };
}

// ─── Mensajes al comprador en inglés ───────────────────────────────────────

/**
 * Los mensajes que el servidor le regresa al comprador (lib/shipping/links.ts, myAddresses.ts, places.ts) salen en
 * español; las rutas públicas de /api/envio los pasan por aquí para la página en inglés. Lo que no está en la lista
 * se queda como viene.
 */
const BUYER_MESSAGES_EN: Record<string, string> = {
  "Escribe tu correo.": "Enter your email.",
  "Al correo le falta la @.": "Your email is missing the @.",
  "Revisa el correo: algo así como nombre@gmail.com.": "Check your email: something like name@gmail.com.",
  "Revisa el correo.": "Check your email.",
  "Escribe tu teléfono.": "Enter your phone number.",
  "Son solo 10 dígitos (sin +52).": "It's only 10 digits (no +52).",
  "Ese teléfono no parece real.": "That phone number doesn't look real.",
  "El teléfono debe tener 10 dígitos.": "The phone number must have 10 digits.",
  "Escribe el nombre completo de quien recibe.": "Enter the full name of the person receiving it.",
  "El código postal tiene 5 dígitos.": "The ZIP code has 5 digits.",
  "Falta el estado.": "State is missing.",
  "Falta la ciudad o municipio.": "City is missing.",
  "Falta la colonia.": "Neighborhood (colonia) is missing.",
  "Elige tu colonia.": "Pick your neighborhood (colonia).",
  "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).":
    "Enter the street and street number (or “S/N” if your home has none).",
  "Escribe solo el número de tu casa (ej. 25 o 88A), o toca «Mi casa no tiene número».":
    "Enter just your street number (e.g. 25 or 88A), or tap “My home has no number”.",
  "Elige tu colonia de la lista. Si no aparece, revisa tu código postal.":
    "Pick your neighborhood (colonia) from the list. If it's not there, check your ZIP code.",
  "Elige tu estado de la lista.": "Pick your state from the list.",
  "Revisa los campos marcados.": "Check the highlighted fields.",
  "Escribe tu usuario de Palmstreet.": "Enter your Palmstreet username.",
  "Este link ya venció. Pide uno nuevo.": "This link has expired. Ask for a new one.",
  "Este link ya venció o no existe.": "This link has expired or doesn't exist.",
  "Tu dirección sale de tu pedido en Palmstreet: si te cambiaste, cámbiala allá y aquí se actualiza sola.":
    "Your address comes from your Palmstreet order: if you moved, change it there and it updates here on its own.",
  "No tenemos datos tuyos todavía: llénalos completos.": "We don't have your details yet: please fill them all in.",
  "Vincula tu cuenta de Palmstreet en tu perfil.": "Link your Palmstreet account in your profile.",
  "Aún no tenemos tu dirección: agrégala completa.": "We don't have your address yet: add it in full.",
  "¿Cuál dirección?": "Which address?",
  "Esa dirección ya no está.": "That address is no longer there.",
};

/** Un mensaje del servidor para el comprador, en su idioma. */
export function buyerMessage(lang: Lang, text: string): string {
  if (lang !== "en") return text;
  const known = BUYER_MESSAGES_EN[text];
  if (known) return known;
  const digits = text.match(/^Faltan (\d+) dígitos?: son 10\.$/);
  if (digits) return `${digits[1]} more digit${digits[1] === "1" ? "" : "s"} needed: it's 10.`;
  const city = text.match(/^Elige tu ciudad o municipio de (.+)\.$/);
  if (city) return `Pick your city in ${city[1]}.`;
  return text;
}

/** Lo mismo para los errores por campo. */
export function buyerErrors(lang: Lang, errors: AddressFieldErrors | null | undefined): AddressFieldErrors {
  const out: AddressFieldErrors = {};
  for (const [key, value] of Object.entries(errors ?? {})) {
    if (value) out[key as keyof AddressFieldErrors] = buyerMessage(lang, value);
  }
  return out;
}

// ─── Paquete y guía ────────────────────────────────────────────────────────

/**
 * Paquete guardado (Pedidos → Paquetes, como «Mis paquetes» de Skydropx): alias,
 * empaque, medidas y peso CON el empaque, contenido para J&T y uno principal.
 */
export type ParcelPreset = {
  key: string;
  label: string;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  /** "Caja de cartón" | "Bolsa" | "Sobre"… (solo para reconocerlo). */
  packaging?: string;
  /** Contenido que va en J&T (máx. 20); vacío = el de Ajustes. */
  content?: string;
  /** El que se elige solo al preparar un envío. */
  isDefault?: boolean;
};

export const PACKAGING_TYPES = ["Caja de cartón", "Bolsa", "Sobre", "Otro"] as const;

export type GuideDefaults = {
  /** Tipo de artículo de J&T (lista: Otros, Accesorios, Objetos frágiles…). */
  itemType: string;
  /** Contenido (J&T: máx. 20 caracteres). */
  content: string;
  /** Tipo de cobro: PP_PM o PP_CASH. */
  payment: string;
  /** Tipo de servicio: EZ. */
  service: string;
  insured: "No" | "Sí";
  remarks: string;
};

export const DEFAULT_GUIDE: GuideDefaults = {
  itemType: "Otros",
  content: "Cartas TCG",
  payment: "PP_PM",
  service: "EZ",
  insured: "No",
  remarks: "",
};

/** Los paquetes que el dueño usaba en Skydropx (2026-12-15); se editan en Pedidos → Paquetes. */
export const DEFAULT_PRESETS: ParcelPreset[] = [
  { key: "bolsa-tcg", label: "Bolsa TCG", packaging: "Bolsa", weightKg: 1, lengthCm: 23, widthCm: 30, heightCm: 2 },
  { key: "caja-chica-tcg", label: "Caja Chica TCG", packaging: "Caja de cartón", weightKg: 1, lengthCm: 18, widthCm: 13, heightCm: 3 },
  { key: "caja-mediana-tcg", label: "Caja Mediana TCG", packaging: "Caja de cartón", weightKg: 1, lengthCm: 20, widthCm: 13, heightCm: 5 },
  { key: "caja-grande-tcg", label: "Caja Grande TCG", packaging: "Caja de cartón", weightKg: 2, lengthCm: 21, widthCm: 16, heightCm: 11, isDefault: true },
  { key: "caja-xl-tcg", label: "Caja XL TCG", packaging: "Caja de cartón", weightKg: 5, lengthCm: 20, widthCm: 20, heightCm: 20 },
  { key: "caja-revistera", label: "Caja Revistera", packaging: "Caja de cartón", weightKg: 1, lengthCm: 30, widthCm: 23, heightCm: 5 },
];

/** El principal (o el primero). */
export const defaultPreset = (presets: ParcelPreset[]) => presets.find((p) => p.isDefault) ?? presets[0] ?? DEFAULT_PRESETS[0];

export const J_T_ITEM_TYPES = [
  "Otros",
  "Accesorios",
  "Objetos frágiles",
  "Electrónicos",
  "Libros/Revistas",
  "Hogar",
  "Documentos/papelería/oficina",
] as const;

export type Parcel = {
  presetKey: string | null;
  weightKg: number;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  pieces: number;
  /** Qué lleva y con qué valor (aduana: se manda desde Tijuana). Lo pone el dueño de «Mis productos»; vacío = sin declarar. */
  declared?: DeclaredLine[];
  /** Paquetitos dentro de la caja (no son «Piezas» de J&T: esas son los bultos con etiqueta). */
  innerPackets?: number | null;
  /** Lo que se escribió en «Contenido» de J&T al mandarla (para Aduanas). */
  sentContent?: string;
} & GuideDefaults;

// ─── Contenido declarado (va en «Observaciones» de la guía) ──────────────

export type DeclaredLine = { name: string; qty: number; unitMxn: number };

/** J&T: Contenido = 20 letras. */
export const CONTENT_MAX = 20;
/** J&T: Observaciones = 256 letras. */
export const REMARKS_MAX = 256;
/**
 * Lo que de verdad sale IMPRESO en la etiqueta de J&T: «11 x (50 Cartas) $150 c/u. Valor total» (38) salió y
 * « $1,650 MXN» ya no (dueño 2026-12-16). J&T acepta 256, pero lo de después no se ve.
 */
export const LABEL_REMARKS_MAX = 38;
const DECLARED_MAX_LINES = 12;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function cleanDeclared(raw: unknown): DeclaredLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, DECLARED_MAX_LINES)
    .map((line) => {
      const l = (line ?? {}) as Record<string, unknown>;
      const qty = Math.round(Number(l.qty));
      const unit = Number(l.unitMxn);
      return {
        name: String(l.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40),
        qty: Number.isFinite(qty) ? Math.min(Math.max(qty, 1), 9999) : 1,
        unitMxn: Number.isFinite(unit) ? round2(Math.min(Math.max(unit, 0), 1_000_000)) : 0,
      };
    })
    .filter((line) => line.name);
}

/**
 * «Mis productos» para el contenido (Pedidos → Paquetes): nombre + precio por unidad que pone
 * el DUEÑO (no sale de lo que se vendió). En cada envío se eligen, con cantidad y precio editables.
 */
export type ContentProduct = { key: string; name: string; unitMxn: number };

/**
 * El PRIMERO de «Mis productos» es el fijo: toda guía nueva lo trae (1 sobre) con su valor
 * (decisión del dueño 2026-12-16: sobre de 50 cartas = $150). Cantidad = cuántos sobres.
 */
export const DEFAULT_CONTENT_PRODUCTS: ContentProduct[] = [{ key: "cartas-sueltas-tcg", name: "50 Cartas", unitMxn: 150 }];

export function cleanContentProducts(raw: unknown): ContentProduct[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<string>();
  return raw
    .slice(0, 40)
    .map((item, i) => {
      const p = (item ?? {}) as Record<string, unknown>;
      const name = String(p.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      let key =
        String(p.key || name)
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 30) || `producto-${i + 1}`;
      while (used.has(key)) key = `${key}-${i + 1}`.slice(0, 30);
      used.add(key);
      const unit = Number(p.unitMxn);
      return { key, name, unitMxn: Number.isFinite(unit) ? round2(Math.min(Math.max(unit, 0), 1_000_000)) : 0 };
    })
    .filter((p) => p.name);
}

export const declaredTotal = (lines: DeclaredLine[]) => round2(lines.reduce((sum, l) => sum + l.qty * l.unitMxn, 0));

const money = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/**
 * Observaciones de la guía: SOLO el contenido y su valor (aduana). Sin @usuario (dueño 2026-12-15),
 * sin paquetitos ni nota extra (dueño 2026-12-16: ya lo dice «Qué lleva»). Se lee
 * «11 x (50 Cartas) $150 c/u Tot. $1,650» (sin «Contenido:», dueño 2026-12-16). Tiene que caber en lo que la
 * etiqueta imprime (`LABEL_REMARKS_MAX`): si no, se va acortando; `truncated` = ni lo más corto cabe.
 */
export function guideRemarks(input: { declared: DeclaredLine[] }) {
  const lines = input.declared;
  const total = declaredTotal(lines);
  if (!lines.length) return { text: "", truncated: false, total };
  const tot = money(total);
  const spaced = lines.map((l) => `${l.qty} x (${l.name}) ${money(l.unitMxn)} c/u`).join(", ");
  const tight = lines.map((l) => `${l.qty}x(${l.name}) ${money(l.unitMxn)}c/u`).join(",");
  const bare = lines.map((l) => `${l.qty}x(${l.name})`).join(",");
  // Del más claro al más corto: se queda el primero que cabe en lo que imprime la etiqueta.
  const options = [`${spaced} Tot. ${tot} MXN`, `${spaced} Tot. ${tot}`, `${tight} Tot.${tot}`, `${bare} Tot.${tot}`];
  const fit = options.find((o) => o.length <= LABEL_REMARKS_MAX);
  const text = fit ?? options[options.length - 1];
  return { text: text.slice(0, REMARKS_MAX), truncated: !fit, total };
}

/**
 * «Contenido» de J&T: lo mismo que «Qué lleva», sin el valor porque solo caben 20 letras (dueño 2026-12-28):
 * «11 x (50 Cartas)». El valor va en Observaciones. Si no cabe o no hay nada declarado, el texto general
 * («Cartas TCG»): nunca una lista cortada a la mitad.
 */
export function guideContent(input: { declared?: DeclaredLine[]; content: string }) {
  const lines = input.declared ?? [];
  const general = input.content.slice(0, CONTENT_MAX);
  if (!lines.length) return { text: general, general: true };
  const options = [lines.map((l) => `${l.qty} x (${l.name})`).join(", "), lines.map((l) => `${l.qty}x(${l.name})`).join(",")];
  const fit = options.find((o) => o.length <= CONTENT_MAX);
  return { text: fit ?? general, general: !fit };
}

/** Lo que la extensión escribe en J&T (nombres = `for` de cada campo del formulario). */
export type JtGuidePayload = {
  shipmentId: number;
  username: string;
  summary: string;
  /** Avisos para el dueño en J&T (p. ej. "dirección de Palmstreet sin confirmar"). Extensión 0.8.1+. */
  notes?: string[];
  receiver: {
    receiverName: string;
    receiverMobilePhone: string;
    receiverEmail: string;
    receiverPostalCode: string;
    receiverAreaName: string;
    receiverDetailedAddress: string;
    receiverAlternateAddress: string;
    /** Para comparar con lo que J&T llena solo con el C.P. */
    state: string;
    city: string;
  };
  goods: {
    goods: string;
    goodsName: string;
    packageNumber: string;
    netWeight: string;
    packageTotalWeight: string;
    packageLength: string;
    packageWide: string;
    packageHigh: string;
    payment: string;
    expressType: string;
    customerOrderId: string;
    insured: string;
    remarks: string;
  };
};

const num = (value: number | null | undefined) => (value === null || value === undefined || !Number.isFinite(value) ? "" : String(value));

export function jtPayload(input: {
  shipmentId: number;
  username: string;
  summary: string;
  address: AddressInput;
  parcel: Parcel;
  orderRef: string;
  notes?: string[];
}): JtGuidePayload {
  const { address: a, parcel: p } = input;
  return {
    shipmentId: input.shipmentId,
    username: input.username,
    summary: input.summary,
    ...(input.notes?.length ? { notes: input.notes } : {}),
    receiver: {
      receiverName: a.recipientName.slice(0, LIMITS.recipientName),
      receiverMobilePhone: a.phone,
      receiverEmail: a.email && a.email.length <= LIMITS.emailForGuide ? a.email : "",
      receiverPostalCode: a.postalCode,
      receiverAreaName: a.colonia,
      receiverDetailedAddress: [a.street, a.interior && !interiorRepeatsStreet(a.street, a.interior) ? `Int. ${a.interior}` : ""]
        .filter(Boolean)
        .join(", ")
        .slice(0, 256),
      receiverAlternateAddress: (a.references ?? "").slice(0, 256),
      state: a.state,
      city: a.city,
    },
    goods: {
      goods: p.itemType,
      goodsName: guideContent(p).text,
      packageNumber: String(Math.min(Math.max(Math.round(p.pieces) || 1, 1), 999)),
      netWeight: num(p.weightKg),
      packageTotalWeight: num(p.weightKg),
      packageLength: num(p.lengthCm),
      packageWide: num(p.widthCm),
      packageHigh: num(p.heightCm),
      payment: p.payment,
      expressType: p.service,
      customerOrderId: input.orderRef.slice(0, 50),
      insured: p.insured,
      remarks: p.remarks.slice(0, 256),
    },
  };
}

/** Texto para el "Relleno inteligente de direcciones" de J&T (plan B sin extensión). */
export function addressText(a: AddressInput) {
  return [
    a.recipientName,
    a.phone,
    [a.street, a.interior ? `Int. ${a.interior}` : ""].filter(Boolean).join(", "),
    `Col. ${a.colonia}`,
    `${a.city}, ${a.state}`,
    `C.P. ${a.postalCode}`,
    a.references ? `Referencias: ${a.references}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
