/**
 * Dirección de envío: validación y forma, con los límites del formulario de
 * J&T (vip.jtjms-mx.com/singleOrder) para que la guía se llene sin recortes.
 * Sin Prisma: lo usan también el formulario público y el panel.
 */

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
};

export type AddressFieldErrors = Partial<Record<keyof AddressInput, string>>;

const squish = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** "+52 664 123 4567" → "6641234567". Acepta lada 52 o 521 al inicio. */
export function normalizePhone(value: unknown) {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("521")) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("52")) digits = digits.slice(2);
  return digits;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Valida y limpia. Devuelve la dirección lista o los errores por campo. */
export function validateAddress(
  raw: Partial<Record<keyof AddressInput, unknown>>,
  /** Formularios del comprador (/envio): el correo es obligatorio. El dueño y la guía de J&T no lo piden. */
  opts: { requireEmail?: boolean } = {}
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
  const errors: AddressFieldErrors = {};
  if (address.recipientName.length < 3) errors.recipientName = "Escribe el nombre completo de quien recibe.";
  if (address.phone.length !== 10) errors.phone = "El teléfono debe tener 10 dígitos.";
  if (address.email && !EMAIL_RE.test(address.email)) errors.email = "Revisa el correo.";
  else if (!address.email && opts.requireEmail) errors.email = "Escribe tu correo.";
  if (address.postalCode.length !== 5) errors.postalCode = "El código postal tiene 5 dígitos.";
  if (!address.state) errors.state = "Falta el estado.";
  if (!address.city) errors.city = "Falta la ciudad o municipio.";
  if (!address.colonia) errors.colonia = "Falta la colonia.";
  if (address.street.length < 4) errors.street = "Escribe la calle y el número.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, address };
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
} & GuideDefaults;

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
      receiverDetailedAddress: [a.street, a.interior ? `Int. ${a.interior}` : ""].filter(Boolean).join(", ").slice(0, 256),
      receiverAlternateAddress: (a.references ?? "").slice(0, 256),
      state: a.state,
      city: a.city,
    },
    goods: {
      goods: p.itemType,
      goodsName: p.content.slice(0, 20),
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
