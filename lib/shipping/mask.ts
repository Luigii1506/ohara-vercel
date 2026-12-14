/**
 * Datos de envío tapados para el link /envio/<token>: lo justo para que el
 * comprador reconozca SU dirección, nada que le sirva a quien encuentre el link
 * (un link se reenvía, sale en capturas y las apps lo abren para la vista previa).
 * Sin Prisma: lo usa el servidor y se puede probar solo.
 */

const DOT = "•••";

/** "Rocío Martínez López" → "Rocío M. L." */
export function maskName(name: string | null | undefined) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return [parts[0], ...parts.slice(1).map((p) => `${p.charAt(0).toUpperCase()}.`)].join(" ");
}

/** "Av. Revolución 1234" → "Av. Rev••• #•••"; deja ver cómo empieza, nunca el número. */
export function maskStreet(street: string | null | undefined) {
  const text = String(street ?? "").trim();
  if (!text) return null;
  const words = text.split(/\s+/);
  const first = words[0];
  const lead = /^(av|avenida|calle|c|blvd|boulevard|calz|calzada|priv|privada|cerrada|andador|prol|prolongación|carretera|camino)\.?$/i.test(first)
    ? `${first} ${(words[1] ?? "").slice(0, 3)}`
    : first.slice(0, 3);
  return `${lead}${DOT}${/\d/.test(text) ? ` #${DOT}` : ""}`;
}

/** "Jardines del Valle" → "Jar•••" */
export const maskWord = (value: string | null | undefined) => {
  const text = String(value ?? "").trim();
  return text ? `${text.slice(0, 3)}${DOT}` : null;
};

/** "44100" → "44•••" */
export const maskPostal = (cp: string | null | undefined) => {
  const digits = String(cp ?? "").replace(/\D/g, "");
  return digits ? `${digits.slice(0, 2)}${DOT}` : null;
};

/** "6641234567" → "••••••••67" */
export const maskPhone = (phone: string | null | undefined) => {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length >= 4 ? `••••••••${digits.slice(-2)}` : null;
};

/** "rocio.m@gmail.com" → "r•••@gmail.com" */
export const maskEmail = (email: string | null | undefined) => {
  const text = String(email ?? "").trim();
  const at = text.indexOf("@");
  return at > 0 ? `${text.charAt(0)}${DOT}${text.slice(at)}` : null;
};

export type MaskedAddress = {
  recipientName: string | null;
  street: string | null;
  interior: boolean;
  colonia: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  references: boolean;
};

export function maskAddress(a: {
  recipientName?: string | null;
  street?: string | null;
  interior?: string | null;
  colonia?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  references?: string | null;
}): MaskedAddress {
  return {
    recipientName: maskName(a.recipientName),
    street: maskStreet(a.street),
    interior: Boolean(a.interior?.trim()),
    colonia: maskWord(a.colonia),
    // Ciudad y estado se ven completos: ayudan a reconocerla y no ubican a nadie.
    city: a.city?.trim() || null,
    state: a.state?.trim() || null,
    postalCode: maskPostal(a.postalCode),
    phone: maskPhone(a.phone),
    email: maskEmail(a.email),
    references: Boolean(a.references?.trim()),
  };
}
