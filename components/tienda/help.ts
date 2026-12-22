/**
 * Textos de los círculos «?» de /tienda y de las preguntas rápidas.
 * Sencillos, para que nadie tenga que preguntar. Si cambia cómo funciona algo
 * (pago, envío, Mystery), cambiar aquí también.
 */

import type { HelpContent } from "@/components/shop/kit";
import { tx, type Lang } from "@/lib/i18n/lang";

export type HelpKey = "live" | "carpetas" | "mystery" | "compras" | "envio" | "intercambios" | "ranking";

/** `lang` opcional: sin él, español (como siempre). */
type HelpCtx = { priceMxn: number | null; lang?: Lang };

export const HELP: Record<HelpKey, (ctx: HelpCtx) => HelpContent> = {
  live: ({ lang = "es" }) => ({
    title: tx(lang, "Comprar en el live", "Buying on the live"),
    intro: tx(lang, "Abrimos sobres en vivo en Palmstreet.", "We open packs live on Palmstreet."),
    steps: [
      tx(
        lang,
        "Entra al live de Ohara TCG en Palmstreet (app o página). Ahí anunciamos qué estamos abriendo: sobres, Mystery Packs, breaks y juegos.",
        "Join the Ohara TCG live on Palmstreet (app or website). That's where we announce what we're opening: packs, Mystery Packs, breaks and games."
      ),
      tx(
        lang,
        "Compra el producto en Palmstreet. El pago se hace ahí mismo, con su sistema.",
        "Buy the product on Palmstreet. You pay right there, through their system."
      ),
      tx(
        lang,
        "Entras a la fila de compras y abrimos tu compra en vivo, en el orden en que compraste. Los suscriptores VIP van primero.",
        "You join the purchase queue and we open your purchase live, in the order you bought. VIP subscribers go first."
      ),
      tx(
        lang,
        "Te enviamos lo que te salió a la dirección de tu pedido de Palmstreet. Si nos falta algún dato (teléfono, colonia o número), te lo pedimos.",
        "We ship what you pulled to the address on your Palmstreet order. If we're missing anything (phone, neighborhood or street number), we'll ask you."
      ),
    ],
    terms: [
      {
        label: "VIP",
        text: tx(
          lang,
          "Suscriptores de Ohara en Palmstreet: su compra pasa al frente de la fila.",
          "Ohara subscribers on Palmstreet: their purchase jumps to the front of the queue."
        ),
        tone: "warn",
      },
      {
        label: tx(lang, "Fila", "Queue"),
        text: tx(
          lang,
          "El orden en que abrimos las compras. Sale en pantalla durante el live.",
          "The order we open purchases in. It's shown on screen during the live."
        ),
        tone: "gold",
      },
    ],
    notes: [
      tx(
        lang,
        "¿No estamos en vivo ahorita? Sigue a Ohara TCG en Palmstreet y te avisa cuando empecemos.",
        "Not live right now? Follow Ohara TCG on Palmstreet and you'll get notified when we start."
      ),
      tx(lang, "Lo que compras en el live lo ves en tu app de Palmstreet.", "What you buy on the live shows up in your Palmstreet app."),
    ],
  }),

  carpetas: ({ lang = "es" }) => ({
    title: tx(lang, "Comprar de una carpeta", "Buying from a folder"),
    intro: tx(
      lang,
      "Nuestras carpetas reales, página por página, con el precio de cada carta.",
      "Our real binders, page by page, with the price of every card."
    ),
    steps: [
      tx(lang, "Abre una carpeta y busca tus cartas. Cada carta tiene su precio.", "Open a folder and find your cards. Every card has its price."),
      tx(
        lang,
        "Toca una carta y presiona «Agregar al carrito». Puedes juntar varias. No necesitas cuenta.",
        "Tap a card and press “Add to cart”. You can add several. No account needed."
      ),
      tx(
        lang,
        "Presiona «Pagar ahora». Antes de pagar ves el total final en pesos.",
        "Press “Pay now”. You'll see the final total in pesos before paying."
      ),
      tx(
        lang,
        "Pagas con Mercado Pago: tarjeta de débito, de crédito o saldo de Mercado Pago.",
        "Pay with Mercado Pago: debit card, credit card or Mercado Pago balance."
      ),
      tx(
        lang,
        "Mientras pagas, tus cartas quedan guardadas para ti. Si te sales sin pagar, regresan a tu carrito.",
        "While you pay, your cards are held for you. If you leave without paying, they go back to your cart."
      ),
      tx(
        lang,
        "Cuando se aprueba el pago, la carta dice «Pagada · ¡es tuya!» y la empacamos para enviártela.",
        "Once the payment is approved, the card says “Paid · It's yours!” and we pack it to ship to you."
      ),
    ],
    terms: [
      {
        label: tx(lang, "En tu carrito", "In your cart"),
        text: tx(
          lang,
          "La elegiste tú. Todavía no está apartada: se aparta al pagar.",
          "You picked it. It isn't reserved yet: it gets reserved when you pay."
        ),
        tone: "gold",
      },
      {
        label: tx(lang, "Vendiéndose", "Selling"),
        text: tx(
          lang,
          "Alguien la está pagando en este momento. Si no termina, vuelve a estar libre.",
          "Someone is paying for it right now. If they don't finish, it becomes available again."
        ),
        tone: "warn",
      },
      {
        label: tx(lang, "Reservada", "Reserved"),
        text: tx(lang, "Está apartada para otra cosa y no está a la venta.", "It's set aside for something else and isn't for sale."),
        tone: "neutral",
      },
      { label: tx(lang, "Vendida", "Sold"), text: tx(lang, "Ya tiene dueño.", "It already has an owner."), tone: "live" },
    ],
    notes: [
      tx(
        lang,
        "No aceptamos efectivo (OXXO): el pago tiene que ser al momento para no dejar cartas apartadas por días.",
        "We don't accept cash (OXXO): payment has to be instant so cards aren't held for days."
      ),
      tx(
        lang,
        "Después de pagar, déjanos tu dirección en «Mi dirección» (aquí abajo) si todavía no la tenemos.",
        "After paying, leave your address in “My address” (below) if we don't have it yet."
      ),
      tx(lang, "Tus compras quedan en «Mis compras».", "Your purchases are saved in “My purchases”."),
    ],
  }),

  mystery: ({ priceMxn, lang = "es" }) => ({
    title: tx(lang, "¿Qué es un Mystery Pack?", "What's a Mystery Pack?"),
    intro: tx(lang, "Un sobre sorpresa con 1 carta real de nuestra colección.", "A surprise pack with 1 real card from our collection."),
    steps: [
      tx(
        lang,
        `Compras el producto «Mystery Pack» en el live de Palmstreet${priceMxn ? ` ($${priceMxn} MXN cada sobre)` : ""}. Si compras 3, son 3 cartas.`,
        `Buy the “Mystery Pack” product on the Palmstreet live${priceMxn ? ` ($${priceMxn} MXN per pack)` : ""}. Buy 3, get 3 cards.`
      ),
      tx(
        lang,
        "En cuanto compras, el sistema elige tu carta al azar entre las que quedan. Cada carta física sale una sola vez.",
        "As soon as you buy, the system picks your card at random from the ones left. Each physical card comes out only once."
      ),
      tx(
        lang,
        "Tu carta se revela en el stream con tu nombre y su valor. ¡Toma captura!",
        "Your card is revealed on stream with your name and its value. Take a screenshot!"
      ),
      tx(lang, "Te la enviamos junto con tus demás compras.", "We ship it together with your other purchases."),
      tx(
        lang,
        "En «¿Qué le tocó a cada quien?» ves todas las cartas que han salido. Busca tu usuario para ver las tuyas.",
        "In “Who pulled what?” you can see every card that has come out. Search your username to see yours."
      ),
    ],
    terms: [
      {
        label: "Hit",
        text: tx(lang, "Carta que vale 3 veces o más lo que cuesta el sobre.", "A card worth 3 times the pack price or more."),
        tone: "gold",
      },
      {
        label: tx(lang, "Quedan N", "N left"),
        text: tx(
          lang,
          "Cartas que siguen dentro. Las que ya salieron no vuelven a salir.",
          "Cards still inside. Cards that already came out won't come out again."
        ),
        tone: "neutral",
      },
    ],
    notes: [
      tx(
        lang,
        "El valor es aproximado: el precio de mercado de TCGplayer pasado a pesos.",
        "The value is approximate: the TCGplayer market price converted to pesos."
      ),
      tx(
        lang,
        "Si se acaban las cartas y alguien alcanza a comprar, se le reembolsa.",
        "If the cards run out and someone still manages to buy, they get a refund."
      ),
    ],
  }),

  compras: ({ lang = "es" }) => ({
    title: tx(lang, "Mis compras", "My purchases"),
    intro: tx(lang, "Las cartas que compraste en nuestras carpetas.", "The cards you bought from our folders."),
    steps: [
      tx(
        lang,
        "Si compraste con tu cuenta de Ohara, inicia sesión y aparecen todas.",
        "If you bought with your Ohara account, sign in and they all show up."
      ),
      tx(
        lang,
        "Si compraste sin cuenta, ábrela en el mismo celular o navegador donde pagaste.",
        "If you bought without an account, open it on the same phone or browser where you paid."
      ),
      tx(
        lang,
        "¿Desde otro celular? Escribe tu usuario y te enseñamos tus cartas.",
        "On another phone? Type your username and we'll show you your cards."
      ),
    ],
    notes: [
      tx(lang, "Lo que compras en el live lo ves en tu app de Palmstreet.", "What you buy on the live shows up in your Palmstreet app."),
      tx(
        lang,
        "Con cuenta ves también el precio y tu número de guía cuando ya salió tu paquete.",
        "With an account you also see the price and your tracking number once your package ships."
      ),
    ],
  }),

  intercambios: ({ lang = "es" }) => ({
    title: tx(lang, "Intercambios", "Trades"),
    intro: tx(
      lang,
      "Dale cartas a otra persona del live (regalo o venta entre ustedes).",
      "Give cards to someone else from the live (a gift or a sale between you two)."
    ),
    steps: [
      tx(
        lang,
        "Inicia sesión en Ohara con Google o Discord. Así sabemos quién da las cartas.",
        "Sign in to Ohara with Google or Discord. That's how we know who is giving the cards."
      ),
      tx(
        lang,
        "Elige las cartas que vas a dar. Está todo el catálogo, con los mismos filtros que la lista de cartas.",
        "Pick the cards you're giving. The whole catalog is there, with the same filters as the card list."
      ),
      tx(
        lang,
        "Escribe el usuario del live de quien las recibe y elígelo de la lista.",
        "Type the live username of the person receiving them and pick them from the list."
      ),
      tx(
        lang,
        "Presiona «Dar». La otra persona no tiene que confirmar: nos llega a nosotros y sale en el live.",
        "Press “Give”. The other person doesn't need to confirm: it comes to us and shows up on the live."
      ),
      tx(
        lang,
        "En «Mis intercambios» ves los que diste, los que te dieron y en qué van.",
        "In “My trades” you see the ones you gave, the ones you got and their status."
      ),
    ],
    terms: [
      {
        label: tx(lang, "Pendiente", "Pending"),
        text: tx(
          lang,
          "Ya nos llegó y todavía no lo revisamos. Mientras, lo puedes cancelar.",
          "We got it and haven't reviewed it yet. Until then, you can cancel it."
        ),
        tone: "warn",
      },
      {
        label: tx(lang, "Aceptado", "Accepted"),
        text: tx(
          lang,
          "Lo revisamos y va a salir con las compras de quien recibe.",
          "We reviewed it and it will ship with the receiver's purchases."
        ),
        tone: "neutral",
      },
      {
        label: tx(lang, "Empacado", "Packed"),
        text: tx(lang, "Ya está en el paquete de quien recibe.", "It's already in the receiver's package."),
        tone: "ok",
      },
      {
        label: tx(lang, "Rechazado", "Rejected"),
        text: tx(lang, "No se pudo hacer. Escríbenos si tienes dudas.", "It couldn't be done. Message us if you have questions."),
        tone: "live",
      },
    ],
    notes: [
      tx(
        lang,
        "En el live también puedes escribir en el chat: !cambio OP12-004 @usuario",
        "On the live you can also type in the chat: !cambio OP12-004 @username"
      ),
      tx(
        lang,
        "Solo puedes darle cartas a quien ya está registrado en Ohara (ha comprado o platicado en el live).",
        "You can only give cards to people already registered with Ohara (they've bought or chatted on the live)."
      ),
    ],
  }),

  ranking: ({ lang = "es" }) => ({
    title: tx(lang, "Ranking de la semana", "Weekly ranking"),
    intro: tx(
      lang,
      "Los que más compraron la semana pasada en Ohara se ganan un título de One Piece.",
      "Last week's top buyers at Ohara earn a One Piece title."
    ),
    steps: [
      tx(
        lang,
        "Cuenta todo lo que compras con nosotros de lunes a domingo: en el live de Palmstreet, Mystery Packs y carpetas.",
        "Everything you buy from us Monday to Sunday counts: on the Palmstreet live, Mystery Packs and folders."
      ),
      tx(
        lang,
        "Quien más compró es el Rey de los Piratas. Los cuatro siguientes son los Yonko.",
        "The top buyer is the Pirate King. The next four are the Yonko."
      ),
      tx(
        lang,
        "Cada lunes sale el ranking de la semana que acaba de terminar. Lo que compras esta semana cuenta para el del próximo lunes.",
        "Every Monday we post the ranking for the week that just ended. What you buy this week counts toward next Monday's."
      ),
    ],
    terms: [
      {
        label: tx(lang, "Rey de los Piratas", "Pirate King"),
        text: tx(lang, "El que más compró en la semana. Solo hay uno.", "The top buyer of the week. There's only one."),
        tone: "gold",
      },
      {
        label: "Yonko",
        text: tx(lang, "Los Cuatro Emperadores: del 2.º al 5.º lugar.", "The Four Emperors: 2nd through 5th place."),
        tone: "neutral",
      },
    ],
    notes: [
      tx(
        lang,
        "Aparece tu usuario de Palmstreet y tu foto. Nunca mostramos cuánto compraste.",
        "We show your Palmstreet username and photo. We never show how much you spent."
      ),
      tx(
        lang,
        "¿No quieres salir? Escribe !olvidame en el chat del live.",
        "Don't want to appear? Type !olvidame in the live chat."
      ),
    ],
  }),

  envio: ({ lang = "es" }) => ({
    title: tx(lang, "Mi dirección de envío", "My shipping address"),
    intro: tx(lang, "Te enviamos por J&T Express.", "We ship with J&T Express."),
    steps: [
      tx(
        lang,
        "Escribe tu usuario de Palmstreet para saber a quién pertenece la dirección.",
        "Type your Palmstreet username so we know whose address it is."
      ),
      tx(
        lang,
        "Si ya compraste en Palmstreet, usamos la dirección de tu pedido. Solo te pedimos lo que falta: teléfono, correo, colonia, calle y número.",
        "If you've already bought on Palmstreet, we use the address on your order. We only ask for what's missing: phone, email, neighborhood, street and number."
      ),
      tx(
        lang,
        "Elige tu colonia de la lista con tu código postal. Toma un minuto.",
        "Pick your neighborhood from the list using your ZIP code. It takes a minute."
      ),
      tx(
        lang,
        "¿Te mandamos un link personal por mensaje? Úsalo: ahí ves tus datos tapados por seguridad y solo confirmas.",
        "Did we send you a personal link by message? Use it: your details are partly hidden for security and you just confirm."
      ),
    ],
    notes: [
      tx(
        lang,
        "Tus datos son privados: solo los usamos para hacer la guía de tu paquete.",
        "Your details are private: we only use them to create your package's shipping label."
      ),
    ],
  }),
};

/** Preguntas rápidas de /tienda en el idioma de la página. */
export const faq = (lang: Lang = "es"): { q: string; a: string }[] => [
  {
    q: tx(lang, "¿Necesito cuenta para comprar?", "Do I need an account to buy?"),
    a: tx(
      lang,
      "No. En las carpetas puedes comprar sin cuenta. Con cuenta es más fácil ver tus compras desde cualquier celular. En el live compras con tu cuenta de Palmstreet.",
      "No. You can buy from the folders without an account. With an account it's easier to see your purchases from any phone. On the live you buy with your Palmstreet account."
    ),
  },
  {
    q: tx(lang, "¿Cómo pago?", "How do I pay?"),
    a: tx(
      lang,
      "En el live, con Palmstreet. En las carpetas, con Mercado Pago (tarjeta de débito, crédito o saldo). No aceptamos efectivo.",
      "On the live, through Palmstreet. In the folders, with Mercado Pago (debit card, credit card or balance). We don't accept cash."
    ),
  },
  {
    q: tx(lang, "¿Por dónde me envían?", "How do you ship?"),
    a: tx(
      lang,
      "Por J&T Express. Para hacer tu guía necesitamos tu dirección completa con teléfono: déjala en «Mi dirección».",
      "With J&T Express. To create your shipping label we need your full address with a phone number: leave it in “My address”."
    ),
  },
  {
    q: tx(lang, "¿Pagué en una carpeta y no veo mi carta pagada?", "I paid in a folder but my card doesn't show as paid?"),
    a: tx(
      lang,
      "A veces Mercado Pago tarda unos minutos en confirmar. Revisa «Mis compras». Si después de un rato no aparece, escríbenos con tu comprobante.",
      "Sometimes Mercado Pago takes a few minutes to confirm. Check “My purchases”. If it still doesn't show up after a while, message us with your receipt."
    ),
  },
  {
    q: tx(lang, "¿Le puedo dar una carta a otra persona del live?", "Can I give a card to someone else from the live?"),
    a: tx(
      lang,
      "Sí, en «Intercambios» (necesitas iniciar sesión) o escribiendo en el chat del live: !cambio OP12-004 @usuario. La otra persona no tiene que confirmar.",
      "Yes, in “Trades” (you need to sign in) or by typing in the live chat: !cambio OP12-004 @username. The other person doesn't need to confirm."
    ),
  },
  {
    q: tx(lang, "¿El Mystery Pack es al azar de verdad?", "Is the Mystery Pack really random?"),
    a: tx(
      lang,
      "Sí. La carta se elige al azar en el momento de tu compra, entre las que quedan, y cada carta física sale una sola vez. Todo lo que ha salido está público en «¿Qué le tocó a cada quien?».",
      "Yes. The card is picked at random the moment you buy, from the ones left, and each physical card comes out only once. Everything that has come out is public in “Who pulled what?”."
    ),
  },
];

export const FAQ: { q: string; a: string }[] = faq("es");
