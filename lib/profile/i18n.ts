import type { Lang } from "@/lib/i18n/lang";

/**
 * Textos del perfil, Berries y canje que vienen del servidor en español (errores de `LinkError` / `BerryError` /
 * `AvatarError` y las etiquetas guardadas de cada movimiento de Berries). Puro: las rutas de API y la página los pasan
 * al inglés cuando la página está en inglés. Lo que no se reconoce se queda tal cual.
 */

const ERRORS_EN: Record<string, string> = {
  "Inicia sesión": "Please sign in",
  "Petición inválida": "Invalid request",
  "Operación desconocida": "Unknown operation",
  "Algo falló. Intenta otra vez.": "Something went wrong. Please try again.",
  "No pudimos cargar tu perfil": "We couldn’t load your profile",
  "Muchas búsquedas seguidas: espera un minuto.": "Too many searches in a row: wait a minute.",
  "Espera un minuto antes de pedir otro código.": "Wait a minute before asking for another code.",
  // Vincular
  "Tu cuenta ya está vinculada.": "Your account is already linked.",
  "No encontramos ese usuario. Escríbelo exacto como sale en Palmstreet; si nunca has escrito en el chat de nuestro live, escribe algo primero.":
    "We couldn’t find that username. Type it exactly as it appears on Palmstreet; if you’ve never written in our live chat, say something there first.",
  "Esa cuenta de Palmstreet ya está vinculada a otra cuenta.": "That Palmstreet account is already linked to another account.",
  "No pudimos crear el código. Intenta otra vez.": "We couldn’t create the code. Please try again.",
  "Tu cuenta ya está vinculada con otro usuario de Palmstreet.": "Your account is already linked to another Palmstreet user.",
  "No pudimos vincular": "We couldn’t link your account",
  // Berries
  "Primero vincula tu cuenta de Palmstreet.": "Link your Palmstreet account first.",
  "No tienes Berries de lives por reclamar.": "You have no live Berries to claim.",
  "Ya reclamaste estos Berries.": "You already claimed these Berries.",
  "Ya reclamaste hoy. Vuelve mañana.": "You already claimed today. Come back tomorrow.",
  "Primero completa tu dirección de envío en /envio.": "Complete your shipping address at /envio first.",
  // Canje
  "Vincula tu cuenta de Palmstreet para canjear (así sabemos a quién mandárselo).":
    "Link your Palmstreet account to redeem (so we know who to send it to).",
  "Elige un premio": "Choose a reward",
  "Ese premio ya no existe": "That reward no longer exists",
  "Ese premio ya no está disponible": "That reward is no longer available",
  "Se acabó ese premio": "That reward is sold out",
  // Foto
  "Esa foto no está disponible": "That photo isn’t available",
  "No pudimos guardar la foto": "We couldn’t save the photo",
  "Ya cambiaste tu foto varias veces. Intenta en un rato.": "You’ve changed your photo several times. Try again in a while.",
  "Elige una foto.": "Choose a photo.",
  "La foto pesa mucho (máx. 6 MB).": "The photo is too large (max 6 MB).",
  "La foto es muy chica.": "The photo is too small.",
  "No pudimos leer esa foto. Prueba con una JPG o PNG.": "We couldn’t read that photo. Try a JPG or PNG.",
  "No pudimos subir tu foto.": "We couldn’t upload your photo.",
};

/** Un mensaje de error del perfil / Berries / canje en el idioma de la página. */
export function profileMessage(lang: Lang, text: string): string {
  if (lang !== "en") return text;
  const exact = ERRORS_EN[text];
  if (exact) return exact;
  const short = /^Te faltan ([\d.,\s]+) Berries$/.exec(text);
  if (short) return `You need ${short[1].trim()} more Berries`;
  return text;
}

const MONTHS_EN: Record<string, string> = {
  ene: "Jan",
  feb: "Feb",
  mar: "Mar",
  abr: "Apr",
  may: "May",
  jun: "Jun",
  jul: "Jul",
  ago: "Aug",
  sep: "Sep",
  sept: "Sep",
  oct: "Oct",
  nov: "Nov",
  dic: "Dec",
};

/** «21 dic» → «Dec 21». */
function dayMonthEn(text: string) {
  const m = /^(\d{1,2}) ([a-z]+)\.?$/i.exec(text.trim());
  if (!m) return text;
  const month = MONTHS_EN[m[2].toLowerCase()];
  return month ? `${month} ${m[1]}` : text;
}

/** La etiqueta guardada de un movimiento de Berries (`BerryEntry.label`) en el idioma de la página. */
export function berryMoveLabel(lang: Lang, label: string): string {
  if (lang !== "en") return label;
  const rules: [RegExp, (m: RegExpExecArray) => string][] = [
    [/^Compra · (.+)$/, (m) => `Purchase · ${m[1]}`],
    [/^Cancelada · (.+)$/, (m) => `Cancelled · ${m[1]}`],
    [/^Viniste al live del (.+)$/, (m) => `You came to the live on ${dayMonthEn(m[1])}`],
    [/^Racha de (\d+) lives seguidos$/, (m) => `${m[1]}-live streak`],
    [/^Racha de (\d+) días seguidos$/, (m) => `${m[1]}-day streak`],
    [/^Entraste hoy$/, () => "Daily check-in"],
    [/^Dejaste tu dirección de envío$/, () => "You added your shipping address"],
    [/^Vinculaste (@.+)$/, (m) => `You linked ${m[1]}`],
    [/^Canjeaste (.+)$/, (m) => `You redeemed ${m[1]}`],
    [/^Te regresamos tu canje de (.+)$/, (m) => `Refunded your redemption of ${m[1]}`],
    [/^Se vencieron \(12 meses sin movimientos\)$/, () => "Expired (12 months without activity)"],
  ];
  for (const [re, to] of rules) {
    const m = re.exec(label);
    if (m) return to(m);
  }
  return label;
}
