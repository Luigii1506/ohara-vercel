import type { Lang } from "@/lib/i18n/lang";

/**
 * Mensajes de error que ve el COMPRADOR de una carpeta (carrito, total, pago), en el idioma de la página.
 * Los textos en español salen de lib/lists/claims.ts y lib/lists/checkout.ts (ClaimError); aquí se les pone el inglés
 * sin tocar esos archivos. Un mensaje que no está aquí se regresa tal cual.
 */

const EXACT_EN: Record<string, string> = {
  "ID de carpeta inválido": "Invalid folder ID",
  "Carpeta no encontrada": "Folder not found",
  "Es tu carpeta: no puedes comprarte a ti mismo": "It's your folder: you can't buy from yourself",
  "La venta solo está disponible en carpetas de Ohara": "Sales are only available in Ohara folders",
  "Esta carpeta no está vendiendo ahorita": "This folder isn't selling right now",
  "Falta la llave del navegador: recarga la página": "Missing browser key: reload the page",
  "Tu carrito está vacío": "Your cart is empty",
  "Escribe tu nombre o usuario del stream": "Enter your name or stream username",
  "El pago en línea no está disponible en esta carpeta: escríbele al vendedor":
    "Online payment isn't available in this folder: message the seller",
  "Ese link de pago no existe": "That payment link doesn't exist",
  "Este pedido ya está pagado": "This order is already paid",
  "Este vendedor no acepta Mercado Pago": "This seller doesn't accept Mercado Pago",
  "No pude obtener el tipo de cambio del día. Intenta en un momento.":
    "Couldn't get today's exchange rate. Try again in a moment.",
  "Error del servidor": "Server error",
  "Estado inválido": "Invalid state",
};

/** Por qué una carta del carrito ya no se puede comprar (CART_BLOCKED en lib/lists/claims.ts). */
const BLOCKED_EN: Record<string, string> = {
  "alguien más la está pagando": "someone else is paying for it",
  "ya se vendió": "already sold",
  "está reservada": "is reserved",
  "no está disponible": "isn't available",
  "ya no está en la carpeta": "is no longer in the folder",
};

const blockedDetailEn = (detail: string) =>
  detail
    .split(" · ")
    .map((part) => {
      let text = part.replace(/^Una carta /, "A card ");
      for (const [es, en] of Object.entries(BLOCKED_EN)) {
        if (text.endsWith(` ${es}`)) {
          text = `${text.slice(0, -es.length)}${en}`;
          break;
        }
      }
      return text;
    })
    .join(" · ");

/** El mensaje en el idioma de la página. */
export function buyerMessage(lang: Lang, message: string): string {
  if (lang !== "en") return message;
  const exact = EXACT_EN[message];
  if (exact) return exact;

  const cart = message.match(/^No se pudo: (.*)\. Quítala del carrito e inténtalo otra vez\.$/);
  if (cart) return `Couldn't complete: ${blockedDetailEn(cart[1])}. Remove it from your cart and try again.`;

  return message;
}
