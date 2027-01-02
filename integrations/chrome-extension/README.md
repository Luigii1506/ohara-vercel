# Ohara Live — extensión de Chrome (Palmstreet)

Lee el chat del broadcast de Palmstreet (`seller.palmstreet.com/seller/broadcast…`)
y lo manda a Ohara. Allí se arma la **cola de compras**, las **encuestas por
emoji/palabra** y el feed de chat: `/studio/en-vivo/stream`.

```
Pestaña del broadcast (con tu sesión de Palmstreet)
  inject.js      (mundo de la página) lee el WebSocket wss.palmstreet.com, el
                 resumen de ventas que la página ya pide y, cada ~2 min, la
                 lista de órdenes del live (solo lectura)
  content.js     filtra lo que no sea del cuarto del live y lo pasa al momento
  background.js  dedupe entre pestañas · cola persistente · lotes · reintentos
                 · latido cada 30 s → POST {baseUrl}/api/live/stream/ingest
                    ▼
Ohara: lib/live-stream/palmstreet.ts (parser) → LiveStreamEvent
       → órdenes (solo aviso oficial live_checkout_order_created, por order_id)
       → lista de órdenes (lib/live-stream/platformOrders.ts): crea las que
         falten ("recuperada") y sigue el estado (cancelada/reembolsada)
       → votos de encuesta · LiveStreamLive (salud + conciliación)
```

La extensión **solo lee**: nunca cambia nada en Palmstreet. Para la lista de
órdenes hace la misma consulta que la pestaña *Sold* del broadcast
(`GET api.plantstory.app/live/{live_id}/orders/merchant`) con la sesión que la
página ya tiene; el token se queda en la página y a Ohara solo llega la orden
saneada (comprador, artículos, montos, número y estado — sin dirección,
tarjeta, correo ni ids de pago). El parser vive en el servidor, así que si Palmstreet cambia el
formato se corrige en Ohara **sin reinstalar** la extensión (los eventos que
no se entienden aparecen en la pestaña *Depurar* del panel).

## ¿Qué live lee?

El de la pestaña: saca el `live_id` de la URL del broadcast
(`…/seller/broadcast/obs?live_id=XXXX`). No hay nada que configurar por live.
Cada mensaje del socket trae su cuarto (`roomId` / `channel_name`); lo que no
sea de ese live (tu inbox de vendedor, mensajes privados) se descarta antes de
salir del navegador.

## Instalar (modo desarrollador, sin Chrome Web Store)

1. Abre `chrome://extensions` y prende **Modo de desarrollador** (arriba a la derecha).
2. **Cargar descomprimida** → elige esta carpeta `integrations/chrome-extension`.
3. Fija el ícono (🧩 → 📌) y ábrelo:
   - **URL de Ohara**: `https://www.oharatcg.com` (con `www`: sin él hay una redirección que pierde la llave) o `http://localhost:3000` (dev).
   - **Llave**: el valor de `LIVE_STREAM_INGEST_KEY` (o `LIVE_DEVICE_KEY`) de ese entorno.
   - **Guardar** → **Probar conexión** debe decir "Conexión OK".
4. El badge del ícono dice **ON** cuando está enviando, **ERR** si algo falla y
   nada si no hay pestaña del broadcast abierta.

**Actualizar**: `chrome://extensions` → ↻ en la tarjeta de Ohara Live. La
extensión se reengancha sola a las pestañas abiertas; si la pestaña muestra un
aviso rojo "Ohara Live se actualizó", recárgala.

## Qué ya está cubierto

| Situación | Qué pasa |
|---|---|
| El mismo live abierto en 2+ pestañas | Se manda una sola vez (dedupe en la extensión + servidor idempotente). El panel lo indica. |
| Dos lives distintos abiertos | Cada uno se guarda por separado; el panel avisa y deja elegir. |
| Pestaña en segundo plano | Los frames se reenvían al momento y el latido sale de `chrome.alarms` (no de timers de la pestaña, que Chrome congela). |
| Ahorro de memoria de Chrome | La extensión marca la pestaña del broadcast como no descartable; si aun así se duerme, el panel lo avisa. |
| Se cae internet / se reinicia el service worker | La cola se guarda en `chrome.storage.session` y se reintenta (1 s → 30 s). |
| Llave mal puesta | Badge ERR, error en el popup; reintenta cada 60 s sin perder la cola. |
| Se cerró la pestaña / PC dormida | El panel muestra "Sin señal" en rojo. Al volver, la **lista de órdenes** del live se lee sola (al abrir la pestaña y cada ~2 min) y las compras que faltan aparecen en la cola con la etiqueta **recuperada**. |
| Palmstreet cancela o reembolsa una orden | En la siguiente lectura la orden se marca **cancelada en Palmstreet**, deja de contar en "Vendido" y, si no se había abierto, pasa a Rechazada. |
| Compra con varios artículos | La orden muestra cada artículo en el detalle. |
| Alguien escribe "X purchased …" | No es orden: solo cuenta el aviso oficial del servidor de Palmstreet. |

## Guías de J&T (v0.4.0)

En `/studio/en-vivo/stream` → pestaña **Envíos**, «Generar guía» manda los datos del
comprador a la extensión y esta abre `vip.jtjms-mx.com/singleOrder` y llena el
formulario sola (destinatario, CP → colonia, mercancía, medidas, cobro, servicio,
número de pedido). Un recuadro arriba a la derecha dice qué quedó lleno y marca en
ámbar lo que hay que revisar a mano.

- **Nunca** aprieta «Realizar pedido»: tú revisas y lo das.
- Hay que tener sesión abierta en J&T en ese Chrome.
- Los datos viajan página de Ohara → extensión (`ohara-page.js` → `background.js`,
  guardados 15 min en `chrome.storage.session`) → pestaña de J&T (`jt-fill.js`).
  Nada personal va en la URL.
- Si la extensión no está o es vieja, el panel copia la dirección en texto para el
  «Relleno inteligente» de J&T y abre la página.
- Tras actualizar la extensión: ↻ en `chrome://extensions` y **recarga** la página
  del panel (el aviso verde «Extensión lista (v0.4.0)» confirma que la ve).

## Repeticiones de los lives (v0.5.0)

Palmstreet guarda el video de cada live ~71 días (HLS público en `media.palmstreet.com`). La
extensión trae el link SOLA: en cualquier página del Seller Hub, una vez cada 6 h, lee la lista de
lives pasados (`/live/seller-hub/liveshows?group=past`) y pide el resumen
(`/live/liveshows/{id}/summary/v2`) de los que aún no mandó; de ahí saca SOLO `playback_url` + nombre
y horas del live (nada de ventas ni compradores). También lo toma al abrir «Show performance».
Van aparte de la cola del chat (`recPending` en storage, se reintenta en cada latido) a
`/api/live/stream/ingest` como `{ recordings: [...] }`.

En Ohara: Live Assistant → Lives → **Repetición** (video, cada orden salta al clip de cuando la despachaste,
comandos para bajar) y en el detalle de cada orden **Ver el clip del despacho**.
Descargar: botones en el panel (clip de cada orden y el live en partes de 20 min, mp4). Opcional en la Mac:
`npm run live:video -- --live=<liveId> --clips`.

## Stock de los productos (v0.6.0)

En cualquier página del Seller Hub, cada ~3 min, la extensión pide la misma lista que la página de
**Listings** (`POST /shop/product_groups/seller_index`, públicos y privados) con la sesión de la página
y manda SOLO id, nombre, cantidad, disponibilidad y precio de cada producto a
`/api/live/stream/ingest` como `{ stock: { complete, products } }` (solo la lectura más reciente,
`stockPending` en storage, se reintenta en cada latido). No cambia nada en Palmstreet.

En Ohara: `/studio/mystery` → salud compara la cantidad del producto del pool con las cartas que quedan
(rojo si Palmstreet puede vender sobres sin carta).

## Ohara Studio (v0.8.0)

Desde la 0.8.0 el puente con la página (`ohara-page.js`: «Generar guía» llena J&T y «Mandar link» deja el mensaje
escrito en Palmstreet) también corre en `/studio/*` (Ohara Studio → Pedidos), no solo en `/admin/*`. Con la 0.7.0 en
Studio esos botones caen al plan B (copiar).

## Direcciones de envío y mensaje del link (v0.7.0)

- **Leer direcciones**: en cualquier página del Seller Hub, cada ~10 min (se reenvía a la hora si no cambió),
  pide la lista «Ready to ship» (`POST /oms/order/bundle/users/summary`, la misma que la página, páginas de
  30) y manda SOLO usuario, nombre, calle, línea 2, ciudad, estado, CP, país, número de órdenes y fecha a
  `/api/live/stream/ingest` como `{ shippingAddresses: { complete, buyers } }`. Solo lee.
- **Mandar link** (panel de Ohara → Envíos → «Por confirmar»): `ohara-page.js` recibe `ps_message`, el
  background guarda el mensaje 3 min y abre `seller.palmstreet.com/seller/message/index?user_id=…`.
  `ps-message.js` espera la caja, revisa que el chat sea del @usuario correcto y que la caja esté vacía, y
  deja el texto ESCRITO. **Nunca lo envía**: ni Enter ni clic. El dueño lo revisa y presiona Enter.

## Teléfonos e historial: export de órdenes (v0.10.0)

Cada ~6 h, en cualquier página del Seller Hub, la extensión aprieta por ti el mismo «Export» de Orders
(`POST /oms/order/bundle/exportOrders`; la primera vez todo el historial, después los últimos 45 días). Palmstreet
regresa un link firmado al .xlsx y a Ohara solo va ese link: el servidor lo baja y guarda el teléfono de cada
comprador y el historial de órdenes (`lib/palmstreet/orderExport.ts`). Solo lectura: no cambia nada en Palmstreet.
En el popup: «Export de órdenes (teléfonos)» con la última vez. Para forzarlo ya: en la consola del Seller Hub
`localStorage.removeItem("oharaOrderExport")` y espera ~30 s.

## Números de cada live y saldo (v0.11.0)

- **Números de cada live**: al repasar los lives pasados (el mismo `/live/liveshows/{id}/summary/v2` de las
  repeticiones, el de «View summary») la extensión manda SOLO números: vistas, pico de espectadores, seguidores
  nuevos, comentarios y cuántos comentaron, likes, compartidos, compradores (y primerizos), cancelaciones, sin
  vender, suscriptores, notificaciones, ventas, comisiones, IVA, neto y propinas. La primera vez de todos los lives;
  después los de los últimos 3 días se vuelven a leer en cada repaso (cada 6 h). También cuando abres un «View
  summary». → `{ showStats: [...] }` → `PlatformLiveStats`.
- **Saldo** (Earnings → Payout): cada ~6 h `POST /folia/sfs/balance/list/completed` (la primera vez todo, luego
  60 días). Por movimiento solo id, monto, tipo, descripción, fecha y número de orden (nada de bancos ni
  compradores). → `{ balance: { rows } }` → `PlatformBalanceEntry`.
- En el popup: «Números de los lives» y «Saldo (Payout)». Forzar ya: en la consola del Seller Hub
  `localStorage.removeItem("oharaLiveScanAt"); localStorage.removeItem("oharaBalance")` y espera ~30 s.

## TikTok: detectar tu live y «modo aprender» (v0.12.0)

Los comentarios de TikTok LIVE NO pasan por la extensión: los lee el worker de Cloudflare (Eulerstream). La extensión
hace dos cosas:

- **Detecta tu live (automático, gratis)**: con el latido (cada minuto) le pregunta a TikTok si tu cuenta está en vivo
  (`www.tiktok.com/api-live/user/room/?uniqueId=<tu @>`, la misma consulta que hace la página del perfil, desde tu
  navegador: no gasta Eulerstream). Tu @ y si «Conectar sola» está prendido los da Ohara (`GET` de la ingesta, cada
  15 min). En cuanto empiezas manda `{ tiktokLive: { username, roomId } }` (y lo repite cada 2 min mientras sigues en
  vivo) → el worker se conecta en menos de un minuto y guarda el chat. No necesitas ninguna pestaña de TikTok abierta.
  Si TikTok no contesta, el popup lo dice y queda de respaldo la revisión del worker (cada 20 min, y al momento cuando
  empieza tu live de Palmstreet).
- **Modo aprender** (`tiktok-hook.js`, mundo MAIN, solo Seller Center y LIVE Manager): copia las respuestas JSON de
  órdenes y del live que la página YA pidió (no hace pedidos ni usa la sesión), las LIMPIA antes de salir (sin
  dirección, teléfono, correo, pagos, tokens; solo la ruta, sin `?query`; nunca rutas de login, pagos o finanzas) y
  las manda como `{ tiktokCapture: [...] }` → `LiveStreamEvent` `platform: "tiktok"`, `kind: "capture"` (30 días).
  Sirven para construir el lector de compras de TikTok después del primer live real. Studio → Ajustes → TikTok
  dice cuántas hay.
- En el popup: «TikTok @x: EN VIVO / no estás en vivo» (última revisión) y «TikTok Shop (aprender): N respuestas».

## TikTok → chat de Palmstreet (v0.13.0, al instante desde 0.14.0)

`ps-relay.js` (en la página del broadcast del Seller Hub): si en Studio → Live Desk → Efectos → Chat en pantalla está
prendido «Pasar los de TikTok a Palmstreet», pregunta a Ohara cada ~1.5 s (`POST /api/live/stream/relay`, misma llave)
qué comentario de TikTok toca y lo **escribe y envía** en el chat del live desde la cuenta de la tienda:
«🎵 @usuario: texto» (si llegaron varios, juntos en un mensaje; uno cada 2, 4 u 8 s como máximo, según el panel; nunca votos ni comandos).

- Si estás escribiendo tú en el cuadro del chat, espera. Si no logra enviarlo, borra lo que escribió y avisa arriba a la
  derecha de la página.
- Encuentra el cuadro solo (placeholder tipo «chat / comentario / say something»); si no, **envía tú un mensaje con
  Enter una vez** en esa página y aprende cuál es (se guarda en la extensión).
- Dos pestañas o compus abiertas no repiten: el servidor aparta cada comentario una vez (`lib/tiktok/relay.ts`).
- **0.14.0 = al instante**: la respuesta de Ohara trae `relayUrl` (link firmado del worker `/relay/<token>`, 24 h) y el
  proceso de fondo abre ese WebSocket mientras hay una pestaña del broadcast abierta. El worker le avisa en cuanto llega
  el comentario (~1 s) y la pestaña lo escribe aunque esté en segundo plano. Con el aviso conectado la pestaña ya no le
  pregunta a Ohara; si se cae, vuelve sola a preguntar cada ~1.5 s y reconecta (espera hasta 30 s entre intentos).

## Chat junto en la página del live (v0.15.0)

`ps-chat.js` pone en la página del live (`/seller/broadcast…?live_id=…`) los comentarios de Palmstreet y de TikTok en una sola lista,
con el ícono de dónde viene cada uno. Arriba: **Todos · Palmstreet · TikTok**, el tamaño de la letra (**A− / A+**, 12 a 40), **Flotar** y **Original**.

- **Comentario fijado** (v0.17.2): sale hasta arriba de este chat, con tu tamaño de letra; tócalo para leerlo completo. «Quitar» lo deja de fijar para todos.
- **Eventos** (v0.17.0): compras, giveaways ganados (los de Palmstreet y el de fichas de Ohara), propinas, suscriptores nuevos y regalos de TikTok, cada uno con su hora. Si llega uno mientras ves el
  chat, la pestaña lo cuenta en rojo.
- **En su lugar** (así empieza): tapa la lista del chat de Palmstreet; su cuadro para escribir sigue abajo.
- **Flotar**: ventana que se mueve (de la barra) y se estira (de la esquina). **Fijar** la regresa.
- **Original**: el chat de ellos, para silenciar o borrar; el botón dorado «Chat Ohara» regresa al tuyo.
- Recuerda todo. Si Palmstreet cambia su página y ya no está ese lugar (`.host-console-chat-viewport`), sale flotando.
- Solo lee. Los comentarios los da Ohara (`GET /api/live/stream/chat`, con la misma llave): cada 1.5 s y al momento en que guarda algo de
  Palmstreet (`chat_ready`). Lo que la tienda pasó de TikTok a Palmstreet no sale dos veces.

## Plegar el cuadro de OBS (v0.16.0)

`ps-obs.js` le pone **Ocultar** al cuadro de OBS que va arriba del chat (`.live-obs-controls`). Plegado queda un renglón con el título y el
estado de OBS, y el chat ocupa ese espacio. Un toque en el renglón lo regresa; se recuerda.

Desde la v0.17.0 también esconde el renglón de arriba («palmstreet» y **Share LIVE**): son 52 px más de chat. **Share LIVE** queda dentro del
cuadro, junto a **Ocultar**, y copia el link igual que antes. Ningún botón de Palmstreet se aprieta sin que lo toques.

## Servidor

| Pieza | Archivo |
|---|---|
| Ingesta (Bearer key) | `app/api/live/stream/ingest/route.ts` |
| Parser de Palmstreet | `lib/live-stream/palmstreet.ts` |
| Guardado + procesadores | `lib/live-stream/ingest.ts` |
| Lista de órdenes (backfill + estados) | `lib/live-stream/platformOrders.ts` |
| API del panel (ADMIN) | `app/api/admin/live-stream/route.ts` (+ `orders/[id]`) |
| Panel | `app/studio/en-vivo/stream` → `components/live-stream/LiveStreamClient.tsx` |

Variable de entorno: `LIVE_STREAM_INGEST_KEY` (si no existe se acepta `LIVE_DEVICE_KEY`).
Al publicar una versión nueva de la extensión, sube también
`LIVE_STREAM_EXT_LATEST` en `lib/live-stream/types.ts` para que el panel avise.
