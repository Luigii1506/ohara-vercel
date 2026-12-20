/**
 * Textos de los círculos «?» de /tienda y de las preguntas rápidas.
 * Sencillos, para que nadie tenga que preguntar. Si cambia cómo funciona algo
 * (pago, envío, Mystery), cambiar aquí también.
 */

import type { HelpContent } from "@/components/shop/kit";

export type HelpKey = "live" | "carpetas" | "mystery" | "compras" | "envio" | "intercambios" | "ranking";

const LIME = "#E0FF1A";
const YELLOW = "#FFE600";
const RED = "#FF3B3B";
const PURPLE = "#A855F7";
const SKY = "#38BDF8";
const MINT = "#34D399";

export const HELP: Record<HelpKey, (ctx: { priceMxn: number | null }) => HelpContent> = {
  live: () => ({
    title: "Comprar en el live",
    intro: "Abrimos sobres en vivo en Palmstreet.",
    steps: [
      "Entra al live de Ohara TCG en Palmstreet (app o página). Ahí anunciamos qué estamos abriendo: sobres, Mystery Packs, breaks y juegos.",
      "Compra el producto en Palmstreet. El pago se hace ahí mismo, con su sistema.",
      "Entras a la fila de compras y abrimos tu compra en vivo, en el orden en que compraste. Los suscriptores VIP van primero.",
      "Te enviamos lo que te salió a la dirección de tu pedido de Palmstreet. Si nos falta algún dato (teléfono, colonia o número), te lo pedimos.",
    ],
    terms: [
      { label: "VIP", text: "Suscriptores de Ohara en Palmstreet: su compra pasa al frente de la fila.", color: YELLOW, dark: true },
      { label: "Fila", text: "El orden en que abrimos las compras. Sale en pantalla durante el live.", color: LIME, dark: true },
    ],
    notes: [
      "¿No estamos en vivo ahorita? Sigue a Ohara TCG en Palmstreet y te avisa cuando empecemos.",
      "Lo que compras en el live lo ves en tu app de Palmstreet.",
    ],
  }),

  carpetas: () => ({
    title: "Comprar de una carpeta",
    intro: "Nuestras carpetas reales, página por página, con el precio de cada carta.",
    steps: [
      "Abre una carpeta y busca tus cartas. Cada carta tiene su precio.",
      "Toca una carta y presiona «Agregar al carrito». Puedes juntar varias. No necesitas cuenta.",
      "Presiona «Pagar ahora». Antes de pagar ves el total final en pesos.",
      "Pagas con Mercado Pago: tarjeta de débito, de crédito o saldo de Mercado Pago.",
      "Mientras pagas, tus cartas quedan guardadas para ti. Si te sales sin pagar, regresan a tu carrito.",
      "Cuando se aprueba el pago, la carta dice «Pagada · ¡es tuya!» y la empacamos para enviártela.",
    ],
    terms: [
      { label: "En tu carrito", text: "La elegiste tú. Todavía no está apartada: se aparta al pagar.", color: LIME, dark: true },
      { label: "Vendiéndose", text: "Alguien la está pagando en este momento. Si no termina, vuelve a estar libre.", color: YELLOW, dark: true },
      { label: "Reservada", text: "Está apartada para otra cosa y no está a la venta.", color: PURPLE },
      { label: "Vendida", text: "Ya tiene dueño.", color: RED },
    ],
    notes: [
      "No aceptamos efectivo (OXXO): el pago tiene que ser al momento para no dejar cartas apartadas por días.",
      "Después de pagar, déjanos tu dirección en «Mi dirección» (aquí abajo) si todavía no la tenemos.",
      "Tus compras quedan en «Mis compras».",
    ],
  }),

  mystery: ({ priceMxn }) => ({
    title: "¿Qué es un Mystery Pack?",
    intro: "Un sobre sorpresa con 1 carta real de nuestra colección.",
    steps: [
      `Compras el producto «Mystery Pack» en el live de Palmstreet${priceMxn ? ` ($${priceMxn} MXN cada sobre)` : ""}. Si compras 3, son 3 cartas.`,
      "En cuanto compras, el sistema elige tu carta al azar entre las que quedan. Cada carta física sale una sola vez.",
      "Tu carta se revela en el stream con tu nombre y su valor. ¡Toma captura!",
      "Te la enviamos junto con tus demás compras.",
      "En «¿Qué le tocó a cada quien?» ves todas las cartas que han salido. Busca tu usuario para ver las tuyas.",
    ],
    terms: [
      { label: "🔥 Hit", text: "Carta que vale 3 veces o más lo que cuesta el sobre.", color: RED },
      { label: "Quedan N", text: "Cartas que siguen dentro. Las que ya salieron no vuelven a salir.", color: PURPLE },
    ],
    notes: [
      "El valor es aproximado: el precio de mercado de TCGplayer pasado a pesos.",
      "Si se acaban las cartas y alguien alcanza a comprar, se le reembolsa.",
    ],
  }),

  compras: () => ({
    title: "Mis compras",
    intro: "Las cartas que compraste en nuestras carpetas.",
    steps: [
      "Si compraste con tu cuenta de Ohara, inicia sesión y aparecen todas.",
      "Si compraste sin cuenta, ábrela en el mismo celular o navegador donde pagaste.",
      "¿Desde otro celular? Escribe tu usuario y te enseñamos tus cartas.",
    ],
    notes: [
      "Lo que compras en el live lo ves en tu app de Palmstreet.",
      "Con cuenta ves también el precio y tu número de guía cuando ya salió tu paquete.",
    ],
  }),

  intercambios: () => ({
    title: "Intercambios",
    intro: "Dale cartas a otra persona del live (regalo o venta entre ustedes).",
    steps: [
      "Inicia sesión en Ohara con Google o Discord. Así sabemos quién da las cartas.",
      "Elige las cartas que vas a dar. Está todo el catálogo, con los mismos filtros que la lista de cartas.",
      "Escribe el usuario del live de quien las recibe y elígelo de la lista.",
      "Presiona «Dar». La otra persona no tiene que confirmar: nos llega a nosotros y sale en el live.",
      "En «Mis intercambios» ves los que diste, los que te dieron y en qué van.",
    ],
    terms: [
      { label: "Pendiente", text: "Ya nos llegó y todavía no lo revisamos. Mientras, lo puedes cancelar.", color: YELLOW, dark: true },
      { label: "Aceptado", text: "Lo revisamos y va a salir con las compras de quien recibe.", color: SKY, dark: true },
      { label: "Empacado", text: "Ya está en el paquete de quien recibe.", color: MINT, dark: true },
      { label: "Rechazado", text: "No se pudo hacer. Escríbenos si tienes dudas.", color: RED },
    ],
    notes: [
      "En el live también puedes escribir en el chat: !cambio OP12-004 @usuario",
      "Solo puedes darle cartas a quien ya está registrado en Ohara (ha comprado o platicado en el live).",
    ],
  }),

  ranking: () => ({
    title: "Ranking de la semana",
    intro: "Los que más compraron la semana pasada en Ohara se ganan un título de One Piece.",
    steps: [
      "Cuenta todo lo que compras con nosotros de lunes a domingo: en el live de Palmstreet, Mystery Packs y carpetas.",
      "Quien más compró es el Rey de los Piratas. Los cuatro siguientes son los Yonko.",
      "Cada lunes sale el ranking de la semana que acaba de terminar. Lo que compras esta semana cuenta para el del próximo lunes.",
    ],
    terms: [
      { label: "Rey de los Piratas", text: "El que más compró en la semana. Solo hay uno.", color: YELLOW, dark: true },
      { label: "Yonko", text: "Los Cuatro Emperadores: del 2.º al 5.º lugar.", color: RED },
    ],
    notes: [
      "Aparece tu usuario de Palmstreet y tu foto. Nunca mostramos cuánto compraste.",
      "¿No quieres salir? Escribe !olvidame en el chat del live.",
    ],
  }),

  envio: () => ({
    title: "Mi dirección de envío",
    intro: "Te enviamos por J&T Express.",
    steps: [
      "Escribe tu usuario de Palmstreet para saber a quién pertenece la dirección.",
      "Si ya compraste en Palmstreet, usamos la dirección de tu pedido. Solo te pedimos lo que falta: teléfono, correo, colonia, calle y número.",
      "Elige tu colonia de la lista con tu código postal. Toma un minuto.",
      "¿Te mandamos un link personal por mensaje? Úsalo: ahí ves tus datos tapados por seguridad y solo confirmas.",
    ],
    notes: ["Tus datos son privados: solo los usamos para hacer la guía de tu paquete."],
  }),
};

export const FAQ: { q: string; a: string }[] = [
  {
    q: "¿Necesito cuenta para comprar?",
    a: "No. En las carpetas puedes comprar sin cuenta. Con cuenta es más fácil ver tus compras desde cualquier celular. En el live compras con tu cuenta de Palmstreet.",
  },
  {
    q: "¿Cómo pago?",
    a: "En el live, con Palmstreet. En las carpetas, con Mercado Pago (tarjeta de débito, crédito o saldo). No aceptamos efectivo.",
  },
  {
    q: "¿Por dónde me envían?",
    a: "Por J&T Express. Para hacer tu guía necesitamos tu dirección completa con teléfono: déjala en «Mi dirección».",
  },
  {
    q: "¿Pagué en una carpeta y no veo mi carta pagada?",
    a: "A veces Mercado Pago tarda unos minutos en confirmar. Revisa «Mis compras». Si después de un rato no aparece, escríbenos con tu comprobante.",
  },
  {
    q: "¿Le puedo dar una carta a otra persona del live?",
    a: "Sí, en «Intercambios» (necesitas iniciar sesión) o escribiendo en el chat del live: !cambio OP12-004 @usuario. La otra persona no tiene que confirmar.",
  },
  {
    q: "¿El Mystery Pack es al azar de verdad?",
    a: "Sí. La carta se elige al azar en el momento de tu compra, entre las que quedan, y cada carta física sale una sola vez. Todo lo que ha salido está público en «¿Qué le tocó a cada quien?».",
  },
];
