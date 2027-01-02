# AGENTS.md - Ohara TCG

> Este archivo contiene información esencial para agentes de IA que trabajen en este proyecto. Está escrito en español e inglés para máxima claridad.

---

## 📋 Project Overview / Resumen del Proyecto

**Ohara TCG** es una aplicación web completa para el juego de cartas "One Piece Card Game". Proporciona funcionalidades de:

- **Card Database**: Búsqueda, filtrado y visualización de cartas
- **Deck Builder**: Construcción y gestión de mazos con URL únicas compartibles
- **Collection Manager**: Gestión de colección personal de cartas
- **Tournament Tracker**: Seguimiento de torneos y metagame
- **Admin Panel**: Gestión completa de cartas, sets, eventos y productos
- **PWA**: Progressive Web App con soporte offline

### Technology Stack / Stack Tecnológico

| Capa | Tecnología |
|------|------------|
| **Framework** | Next.js 14 (App Router) |
| **Language** | TypeScript 5.7 |
| **Styling** | Tailwind CSS 3.4 + Radix UI |
| **Database** | PostgreSQL (Neon) + Prisma ORM |
| **Auth** | NextAuth.js v4 |
| **State** | Zustand (UI) + TanStack Query (Server) |
| **Cache** | IndexedDB (idb-keyval) + Service Worker |
| **PWA** | next-pwa + Workbox |
| **Images** | Cloudflare R2 + Cloudflare Worker |
| **Deploy** | Vercel (frontend) + Cloudflare Workers (images) |

---

## 🏗️ Architecture / Arquitectura

### Directory Structure / Estructura de Directorios

```
/Users/luisencinas/Documents/GitHub/ohara-vercel/
├── app/                      # Next.js App Router
│   ├── (routes)/            # Rutas de la aplicación
│   │   ├── card-list/       # Lista de cartas principal
│   │   ├── deckbuilder/     # Constructor de mazos
│   │   ├── collection/      # Gestión de colección
│   │   ├── events/          # Eventos y torneos
│   │   ├── tournaments/     # Tracker de torneos
│   │   ├── admin/           # Panel de administración
│   │   └── api/             # API Routes
│   ├── layout.tsx           # Root layout con providers
│   ├── page.tsx             # Home (redirect a /card-list)
│   └── globals.css          # Estilos globales
├── components/              # Componentes React
│   ├── ui/                  # Shadcn/Radix UI components
│   ├── deckbuilder/         # Componentes específicos
│   ├── collection/          # Componentes de colección
│   └── ...
├── lib/                     # Utilidades y configuración
│   ├── prisma.ts            # Cliente Prisma
│   ├── react-query/         # Configuración TanStack Query
│   ├── services/            # Servicios (scraping, APIs)
│   └── cards/               # Lógica de cartas
├── store/                   # Zustand stores
│   ├── cardStore.ts         # UI state de cartas
│   └── ...
├── hooks/                   # Custom React hooks
│   ├── queries/             # TanStack Query hooks
│   └── ...
├── prisma/
│   └── schema.prisma        # Esquema de base de datos
├── scripts/                 # Scripts de migración/utilidad
└── cloudflare/              # Cloudflare Worker (imágenes)
```

### Key Architectural Decisions / Decisiones Clave

1. **Hybrid State Management**: 
   - **Zustand**: Solo UI state (modales, filtros, preferencias)
   - **TanStack Query**: Server state (cartas, sets, torneos) con persistencia en IndexedDB

2. **Image Architecture**:
   - Cloudflare R2 como storage de imágenes
   - Cloudflare Worker para optimización on-the-fly (WebP, resizing)
   - CDN: `images.oharatcg.com`

3. **PWA Strategy**:
   - Service Worker solo cachea assets estáticos (NO páginas)
   - TanStack Query maneja datos offline con IndexedDB
   - Sin fallbacks offline para páginas

---

## 🛠️ Development Commands / Comandos de Desarrollo

### Essential Commands / Comandos Esenciales

```bash
# Development / Desarrollo
npm run dev              # Dev server en 0.0.0.0:3000
npm run dev:local        # Dev server local

# Build / Construcción
npm run build            # Build de producción (incluye PWA)
npm run build:analyze    # Build con análisis de bundle

# Database / Base de datos
npm run prisma:generate  # Generar cliente Prisma
npm run prisma:migrate   # Ejecutar migraciones
npm run prisma:studio    # Abrir Prisma Studio
npm run prisma:push      # Push schema a DB

# Scripts de migración
npm run migrate:r2              # Migrar imágenes a R2
npm run migrate:r2:dry          # Dry run
npm run migrate:update-db       # Actualizar URLs en DB
npm run migrate:check-urls      # Verificar URLs de imágenes

# Sync / Sincronización
npm run sync:tcg-catalog -- --dryRun=0  # Catálogo TCGplayer (tcgcsv.com) → TcgCatalogProduct
npm run sync:tcgplayer-prices           # Precios TCGplayer (tcgcsv.com) de cartas y sellados
npm run sync:sequences          # Sincronizar secuencias de cartas
npm run sync:card-legality      # Bloque de cada carta (Limitless) → qué se juega en Standard

# Torneos
npm run tournaments:sync:limitless    # Scrape torneos de Limitless
npm run tournaments:test:onepiecegg   # Test scraper de onepiece.gg
```

---

## 🔄 State Management / Gestión de Estado

### TanStack Query Configuration / Configuración

Ubicación: `components/QueryProvider.tsx`

```typescript
// Cache settings
staleTime: 1 hour      // Datos "fresh" por 1 hora
gcTime: 24 hours       // Garbage collection después de 24h
refetchOnWindowFocus: false
refetchOnMount: false
networkMode: 'offlineFirst'
```

**Persistencia**: IndexedDB (50MB-1GB) vs localStorage (5-10MB)

### Query Keys / Claves de Query

Ubicación: `lib/react-query/queryKeys.ts`

```typescript
export const queryKeys = {
  cards: { all: ["cards", "all"], byId: (id) => ["cards", "byId", id] },
  sets: { all: ["sets", "all"] },
  tournaments: { all: ["tournaments", "all"] },
};
```

### Zustand Stores

| Store | Propósito | Persistencia |
|-------|-----------|--------------|
| `cardStore` | UI state de cartas (filtros colapsados) | ❌ No |
| `cartStore` | Carrito de compras | ✅ localStorage |
| `inventoryStore` | Inventario de usuario | ✅ localStorage |

---

## 🗄️ Database / Base de Datos

### Schema Overview / Resumen del Esquema

**Modelos principales:**
- `Card` - Cartas del juego
- `Set` - Sets/expansiones
- `Deck`/`DeckCard` - Mazos y sus cartas
- `Collection`/`CollectionCard` - Colecciones de usuarios
- `Tournament`/`TournamentDeck` - Torneos y mazos ganadores
- `Event`/`EventCard`/`EventProduct` - Eventos del juego
- `User`/`Account`/`Session` - Autenticación (NextAuth)

### Important Indexes / Índices Importantes

```prisma
// Para búsquedas rápidas por código
@@index([code, isFirstEdition])
@@index([code, region, isFirstEdition])

// Para ordenamiento de colección
@@index([collectionOrder])
```

### Environment Variables / Variables de Entorno

```bash
DATABASE_URL="postgresql://..."           # Connection pooled
DATABASE_URL_UNPOOLED="postgresql://..."  # Para migraciones
```

---

## 💲 TCGplayer: precios y catálogo (tcgcsv.com)

Ya **no** tenemos la API oficial de TCGplayer. Todo sale de
[tcgcsv.com](https://tcgcsv.com), un espejo público diario (~20:00 UTC) de
TCGplayer con el mismo formato que su API. Categoría One Piece = `68`.

- `lib/services/tcgcsv.ts` — cliente (grupos, productos, precios). Usar un
  User-Agent honesto: tcgcsv responde 401 a los que fingen ser navegador.
- `lib/services/tcgCatalogSync.ts` — mirror local `TcgCatalogProduct`
  (cron `tcg-catalog`, 20:30 UTC).
- `lib/services/tcgplayerPriceSync.ts` — precios de cartas y sellados
  (cron `tcgplayer-price-sync`, 21:00 UTC). `marketPrice` es solo el Market
  Price real (nunca el Listed Median); el historial es idempotente por snapshot.
- `lib/services/tcgCatalogSearch.ts` — búsquedas del TCG Linker sobre el mirror.
- Solo las cartas de región US/EN tienen producto en TCGplayer.
- `lib/services/tcgplayerClient.ts` está **deprecado** (solo scripts de debug).

---

## 🃏 Legales, rareza y bloque en `/card-list`

Dueño 2026-12-21: primero pidió esconder lo que no se juega y luego cambió a **verlas todas con un interruptor**:
«Solo legales» como interruptor en la fila en escritorio (`ToggleChip`) y, en celular, dentro de «Mostrar» (`ShowOptions` en
`CardQuickFilters`; `?standardLegal=true`).
Junto a él va «Solo cartas base» (esconde las alternas; prop `baseOnly` de `CardQuickFilters`, también en Proxies e
Intercambios; ya no está en el panel de Filtros ni cuenta en su número). Apagado (por defecto),
la carta que no se juega sale con el arte en gris (vuelve a color al pasar el mouse) y una banda en la esquina «Rotada»
(rojo) o «Baneada» (negro con filo rojo) (`OutRibbon` en `components/card-list/CardTile.tsx`, `standardStatus`). Junto
al nombre, DEBAJO del arte (nada encima de la carta, dueño 2026-12-21), va la sigla de la rareza en su color (C, UC, R, SR,
SEC, L, P, SP, TR; `components/card-list/rarity.ts`) y el bloque como la fruta del diablo de la carta (`BlockFruit`, dibujo
propio; negra, roja si no se juega). En /card-list ya no hay botón «+» de colección en la carta. Proxies, Intercambios,
carpetas y colección no filtran por legalidad.

- Reglas en `lib/cards/legality.ts` (puro, de en.onepiece-cardgame.com `/rules/blockicon-card/` y `/rules/restriction/`):
  bloque de la carta ≥ el mínimo de la fecha (`standardMinBlock`: cada 1 de abril rota uno; abr 2026–mar 2027 = ②–⑤,
  desde abr 2027 ③–⑥), «Block X» (Súper Paralelas y las de su número, `BLOCK_X` = 99) nunca rota, 15 cartas de ① se tratan
  como ④ hasta mar 2029, y fuera las 6 baneadas. Las PAREJAS prohibidas no esconden nada. Bloque desconocido (null: DON!!,
  promos raras) = se muestra.
- `Card.regulationMark` = el bloque MÁS ALTO entre todas las impresiones de ese código (una reimpresión con bloque nuevo hace
  legales las viejas). Lo llena `npm run sync:card-legality [-- --dry-run]` (`scripts/scrape-limitless-legality.ts`: descubre
  TODOS los sets de Limitless, también mazos de inicio y promos; lo que no está ahí toma el bloque por su código). Correrlo
  con cada set nuevo y cuando Bandai cambie la lista (actualizar también las listas de `legality.ts`). `standardLegal` es solo
  lo que dice Limitless, para comparar (el dry-run avisa si difiere de nuestra regla).
- La consulta (`standardLegalWhere` en `lib/cards/query.ts`) va en la lista, el contador y el valor total.

## 👋 «Juega con Ohara» (banner de `/card-list`)

Dueño 2026-12-31: el título «Cartas» no servía; ahí va un banner que le dice a la gente nueva qué hacer para jugar.
`components/start/` (`StartBanner` · `LinkGuide` · `DownloadQr` · `useStart`), `lib/start/`.

- **4 pasos con su botón**: crea tu cuenta (Google, la ventanita del login) → baja Palmstreet → vincula → juega (`/juegos`). Lo hecho sale con palomita dorada
  y lo suyo (nombre, @usuario); el que toca, en dorado. Desde 1280 px los 4 a la vez; en celular y tablet, los 4 sellos y abierto el que toca.
- **Descargar** (`lib/start/palmstreet.ts`): el link de invitación de Ohara. iPhone → su página en Palmstreet (`PALMSTREET_SHOP_URL`, con su código; la App Store no guarda el
  referido, dueño 2026-12-31) · Android → Play Store con el referido · computadora → un QR con ese mismo link. Además el código `URVaXQSs` se ve y se copia. No podemos saber si la instaló: el paso queda completo al pedir su código o vincular.
- **Vincular** = ventana con los 3 pasos, que se hacen ahí mismo (las mismas operaciones de /perfil); al escribir «!cuenta» en el live se marca sola y da a reclamar las Berries.
- **Se va con el scroll** (nativo, desvaneciéndose: `oh-start-leave`). Al buscar, filtrar, ordenar o cambiar de vista, `hideStart` desliza la lista hasta pasarlo: se va igual y queda
  arriba. Nunca animar su alto. Por eso la lista mide al menos lo que la pantalla (`minHeight` en `measure`). Con un link ya filtrado no sale.
- El estado llega desde el servidor (`startInitialOf` en `page.tsx`, `linkStatusOf`) para que no brinque; luego `GET /api/perfil/vincular`.

## 🖨️ Proxies (`/proxies`, público)

Dueño 2026-12-22 (idea de proxxied.com que pidió un cliente con una Epson ET-8500 por la bandeja trasera: «necesito
espacio abajo»). Tres piezas; la hoja se guarda en el navegador (`ohara-proxies-sheet`).

- **Pegar lista** (`ProxyImportDialog`, `lib/proxies/decklist.ts` puro): `4xOP01-016`, `4 OP01-016`, `OP01-016 x4`,
  `Nami (OP01-016) ×2`, `1 Monkey.D.Luffy ST01-001`… (sin cantidad = 1, repetidos se suman, máx. 50 por carta). Entran con
  el arte normal; «Sumar a mi hoja» o «Reemplazar». Los códigos que no existen en la región se enseñan.
- **Elige el arte** (`ProxyArtPicker`): tocar una carta de «Tu hoja» abre TODAS sus versiones (orden fijo: normal y luego
  por id, `versionsOf`); tocar una la cambia en su lugar con sus copias; una que YA está en la hoja dice «En tu hoja ×N» y tocarla te lleva a esa carta (nunca se juntan: tocar varios artes seguidos las fundía en una, dueño 2026-12-22). ← → pasan de carta. Las
  versiones salen de `GET /api/cards?exact=OP01-016,…` (filtro `exactCodes` de `lib/cards/query.ts`; al abrir se piden
  las de toda la hoja en UNA consulta, `lib/proxies/cards.ts`). En celular va DENTRO de la hoja de «Tus proxies».
- **Imprimir** (`components/proxies/print/`): diálogo ÚNICO de la web (`ProxyPrintDialogHost` en `ClientLayout`;
  `generateProxySheetPdf(cards, { language })` lo abre desde /proxies y la cola de impresión). Vista previa = SVG en mm
  (lo que se ve es lo que sale; arrastrar o flechas mueven la cuadrícula, nunca fuera de la hoja). Ajustes en
  `useProxyPrintStore` (localStorage `ohara-proxy-print-settings`, sin «Guardar»): papel Carta/A4, 9 o 6 por hoja, tamaño
  real 63×88 o compacta 62×87 (la de antes), mover arriba/abajo/izq./der. en 0.5 mm («Espacio abajo» = 4 mm arriba y el
  resto abajo), espacio entre cartas, escala 90–110 % y líneas de corte (fuera del arte). Avisa si una carta queda a < 3 mm
  de la orilla. Geometría pura en `lib/print/proxyLayout.ts`; PDF REAL con jsPDF (`lib/print/proxyPdf.ts`, se carga al
  generar; `PrintScaling: None`) en vez de imprimir la página web; «Imprimir» directo solo en Chrome/Edge/Firefox de
  escritorio. **Hoja de prueba** con reglas rojas desde cada orilla (lo que la impresora no imprime) y regla de 50 mm.
  Las imágenes se preparan una vez por carta distinta (`preparePrintImages`, JPEG 744×1044 con la traducción si es
  español) y se reutilizan al volver a generar.
- **Tu imagen** (dueño 2026-12-22, pedido de un cliente que mejora las imágenes con upscale; nuestras imágenes son de
  600×838 ≈ 240 ppp a tamaño real): en «Elige el arte», «Descargar» baja la imagen original de la versión elegida y
  «Usar mi imagen» pone una imagen propia a esa carta (`lib/proxies/customArt.ts`). NUNCA se sube a Ohara: vive en el
  navegador (IndexedDB `ohara-proxy-art`, por cardId), recortada a 63×88 y en máx. 1488 px de ancho (600 ppp). Es
  temporal: se borra a los 30 días, con «Quitar», al tocar otro arte o al quitar la carta de la hoja
  (`usePruneCustomArts`). Se imprime tal cual (sin la traducción al español; `PrintableCard.art`, llave propia en
  `printImageKey`). Sin descarga de todo el catálogo en .zip (decisión: regalaría las imágenes a quien las copie).

## 🔎 Buscador de cartas: sets como TCGplayer

Dueño 2026-12-22: al escribir «op18» salían OP10/OP11/OP12 Release Event (la búsqueda aceptaba una letra de diferencia)
y montones de promos sueltas sin código. Ahora las sugerencias (`/api/cards/search-suggestions`, en /card-list, agregar
cartas a una carpeta y la buylist) son SOLO los sets de TCGplayer (su botón «Set»): boosters, Extra/Premium, mazos de
inicio, «Release Event Cards» (pre-release) y UNA bolsa de promos (OP-PR), cada una con su código en una etiqueta
(OP18, ST-01, EB05, OP14-EB04) y su tipo.

- `lib/cards/tcgSetGroups.ts`: cada uno de nuestros ~430 `Set` cae en el set de TCGplayer al que pertenece la MAYORÍA de
  sus cartas US ligadas (`TcgCatalogProduct.metadata.groupId`). Sin listas a mano: un set nuevo aparece cuando el catálogo
  se sincroniza y sus cartas se ligan. Caché 1 h.
- Búsqueda (`rankTcgSetSuggestions`): el código manda («op18» = OP18 y luego su pre-release; números EXACTOS, nunca
  OP10 por error de dedo); «op1» = OP10–OP18; palabras buscan en el nombre de TCGplayer («romance», «luffy», «promo»).
- Elegir uno manda el id del set principal como `searchSetId` y el servidor lo expande a TODOS los sets del grupo
  (`searchSetGroup` en `enrichFiltersWithResolvedSearchSet`, `lib/cards/query.ts`).
- **Set + lo que sea** (dueño 2027-01-01: «eb05 sp debería mostrarme solo las SP de EB05»; `splitSetQuery` en `lib/cards/setQuery.ts`, puro): el
  código (o el set elegido de la lista) escoge el SET y lo demás se busca DENTRO de él: «eb05 sp», «op05 luffy», «eb05 roja lider», «op10 pre
  release». Antes se ignoraba todo lo que iba después del set.
  - Del set = lo que salió en ese set, aunque traiga código de otro (la SP OP01-016 Nami salió en EB05). Si ahí no hay nada («op01 sp»), salen las
    que tienen ese código. «op05 119» = la carta OP05-119. «eb05» solo sigue siendo por código.
  - La página NO vuelve a filtrar esas búsquedas (`clientSearchOf`): escondería las de otro código. Una lista nueva que filtre en el navegador usa eso.

### Orden de las cartas: «Más nuevas» primero

Dueño 2027-01-01: «del más nuevo al más viejo, las promos y todo lo demás hasta el final». Es el orden por defecto en /card-list, /proxies,
/intercambios y Studio → En vivo → Cartas; «Colección» (el de antes: OP → EB → ST → promos) quedó como opción en «Ordenar». Lo demás (carpetas,
deckbuilder, colección, buylist, Empaque) sigue con `collectionOrder`.

- `lib/cards/releaseOrder.ts` (puro): fecha en que salió cada set en inglés, de la página de sets de Limitless (`SET_RELEASES`, de respaldo). **No usar
  `Set.release_date`**: trae fechas falsas. Cuenta el set del CÓDIGO de la carta. Los mazos de inicio van mezclados por su fecha; el mismo día: OP → EB → PRB → ST.
  Un set nuevo sin fecha (OP19) va hasta arriba; promos (P-), DON!! y lo demás = 0, al final.
- `Card.releaseRank` guarda el resultado (con índice) y `sortBy=newest` lo usa (`NEWEST_ORDER` en `lib/cards/query.ts`). Lo llena
  `syncReleaseOrder` (`lib/cards/releaseOrderSync.ts`): cron `/api/cron/release-order` cada hora, o `npm run sync:release-order [-- --dry-run]`. Una carta
  recién agregada sale al final hasta la siguiente corrida.
- **El buscador de En vivo es el de /card-list**: el mismo `DropdownSearch` (`look="studio"`), `useSearchSet` (el set elegido), `usePaginatedCards`
  (misma consulta) y `cardMatchesActiveFilters`. No volver a hacerle una búsqueda propia.

## 🎭 Cameos (`/master-sets`, público)

Cada personaje con todas las cartas donde aparece (cameo en el arte, sus cartas, menciones). Público (sin login):
con sesión se ve «Tienes X de Y» de su colección (`lib/master-sets/viewer.ts`). En el menú: More → Cameos.

- Fuente: Google Sheet `GOOGLE_CAMEO_SPREADSHEET_ID` (una pestaña por personaje) → `npm run sync:cameos:google-sheet`
  (`lib/master-sets/cameo-sync.ts`, ~20 min, reemplaza los links `GOOGLE_SHEET` de cada pestaña; los manuales se quedan).
- UI: `app/master-sets/CameoUi.tsx` (pastillas, idioma, Market/Median, números) compartida por lista y detalle.
  Market y Median NO se mezclan (un Listed Median inflado no puede pasar por Market).

---

### Foto del perfil

«Tu foto» en /perfil: la de Google, la de Palmstreet (si Palmstreet la manda: quien no tiene foto puesta allá llega con
`avatar: ""`) o **«Subir mi foto»** (dueño 2026-12-21): el navegador la achica (1024 px), `POST /api/perfil/foto` la revisa
con sharp, la recorta cuadrada a 400 px WebP y la guarda en R2 `avatars/u<id>-<aleatorio>.webp` (`lib/profile/avatar.ts`;
freno 10/h). Queda en `Customer.avatarUrl`, la misma foto que se ve en el resto de la web (ranking, intercambios, Studio).
Se ven en Studio → Archivos → «Fotos de perfil».

## 🗂️ Carpetas: pestañas y compartidas (`/lists`)

Dueño 2026-12-20. `/lists` tiene pestañas (`?tab=`): **Mis carpetas** (todas las normales, mías y compartidas) · **Venta**
(`purpose INVENTORY` o venta prendida: mías y compartidas) · **Master Set** (solo ADMIN). `GET /api/lists` manda cada carpeta
con `section` y `access` (mi permiso + el dueño) y las invitaciones sin contestar (`invites`).

- **Permisos** (`lib/lists/roles.ts` puro + `lib/lists/access.ts` servidor): `OWNER` todo · `ADMIN` cartas + ajustes + ventas ·
  `EDIT` cartas, precios, páginas · `SALES` ver y manejar ventas (solo carpetas de venta) · `VIEW` ver todo (aunque sea privada).
  SOLO el dueño borra, comparte y maneja Mercado Pago/cobro (`payments`). **Toda ruta de `/api/lists/[id]` pregunta con
  `getListAccess` / `listCan` / `requireListCan`**: nunca comparar `list.userId` a mano. Lo del dueño (consignatarios, `parsePricingSettings`
  por el rol del DUEÑO) usa `listOwnerId`/`ownerRole`. Ventas (`claims`): «dueño» de la venta = `can.viewSales`.
- **Compartir** (`lib/lists/sharing.ts`, `UserListMember` listId+userId único, `PENDING`→`ACCEPTED`): el dueño escribe el CORREO
  EXACTO (decisión del dueño: nadie ve la lista de usuarios), ve nombre y foto, elige permiso e invita (`ShareDrawer`, botón
  «Compartir» en la carpeta y «Dar acceso» en el menú de la tarjeta). La persona acepta/rechaza arriba de `/lists`
  (`/api/lists/invites`) y la carpeta le sale con «de <dueño> · <permiso>». Pendiente = nada de acceso. Quitar/rechazar/salir
  borra la fila (`DELETE /api/lists/[id]/members?userId=N|self`). Máx. 30 por carpeta. La colección no se comparte.
- **★ Favoritas** (dueño 2026-12-22): cada persona marca con la estrella las suyas o las compartidas y salen primero en su
  pestaña (Mis carpetas, Venta, Master Set) con títulos «Favoritas · N» / «Las demás · N» (solo si hay de los dos).
  `UserListFavorite` (userId+listId único; es de la persona, no de la carpeta), `isFavorite` en `GET /api/lists`,
  `PUT /api/lists/[id]/favorite { favorite }` (solo carpetas de MI /lists). Cambia al instante y, si falla, regresa.
  Animación: la estrella brinca y suelta chispas (`FavoriteStar`, solo al tocarla) y la tarjeta se desliza a su lugar
  (`animateLayout` de `components/oh/layoutTransition.ts` = View Transitions; títulos y tarjetas en la MISMA cuadrícula
  para no volver a montarse).
- **Master Set** (`UserList.masterSetCode`, `isDeletable: false`): siempre existen; un set nuevo se crea solo al abrir
  `/lists` un ADMIN (`ensureMissingMasterSets`, para el dueño de las que ya hay). Cualquier ADMIN las ve (Lector si no son suyas).

## 🛒 Venta en carpetas (`/lists/[id]`)

La gente del stream compra cartas de una carpeta pública. **Solo se vende** (decisión del dueño 2026-12-18): ya NO hay
«Apartar 72 h», lista de espera, «+72 h», «Mis apartados» ni links de pago del dueño por comprador. Lo que quedaba
apartado (`kind: "claim"` que no es reserva) o esperando (`WAITING`) lo suelta `expireClaims` (`RELEASED`, cancela su
link pendiente; nunca si hay un pago en proceso). El modelo sigue llamándose `UserListClaim` (= bloqueo/venta de una
carta) y las filas viejas se quedan como historial.

- **Carrito (con o sin cuenta)**: las cartas viven en el navegador (`ohara-cart-<carpeta>`) y nada se
  bloquea hasta «Pagar ahora»: `checkoutCart` (`lib/lists/checkout.ts`) → `holdCart` (`lib/lists/claims.ts`)
  bloquea TODAS o ninguna (409 dice cuáles ya no) como `kind: "cart"` y crea el link
  (`UserListCheckout.kind = "cart"`, tope `CART_HOLD_MS` 30 min, sin OXXO: `instantOnly` excluye ticket/atm).
  Pedir otro carrito suelta el anterior sin pagar. Bloquear toma la fila de la carta (`FOR UPDATE`).
  **Solo bloquea mientras sigue pagando** (decisión del dueño 2026-12-15): `/pago` avisa a
  `POST /api/pago/<token>/presence` (`touchCartPresence`): `here` cada minuto = 5 min (`CART_PRESENCE_MS`), `mp` al
  abrir Mercado Pago = 15 min, `left` al salirse (sendBeacon en `pagehide`) = 45 s. Al volver a la carpeta,
  `useListClaims` manda `cancel` (`abandonCart`: primero pregunta a Mercado Pago; si no pagó, cancela el link y suelta
  lo del carrito) y le regresa sus cartas al carrito (`ohara-cart-pay-<carpeta>` guarda `{token, ids}`) y lo abre.
- **Precio de venta de la carpeta** (dueño 2026-12-18, solo ADMIN; `lib/lists/pricing.ts`, puro, lo usan la página, el
  carrito y el cobro: lo que se ve es lo que se cobra): precio propio de la carta → si no, `UserList.priceSource`
  (`median` Listed Median · `market` Market Price · `blend` Avg + Low Blend = `UserListCard.blendPrice`; si falta se cae a
  Median) → `UserList.minPrice` (en la moneda de la carpeta: en pesos sale en MXN exactos; NO aplica a precio propio ni a
  cartas sin precio). Nunca toca Market/Median/Blend guardados. **Carpetas de quien NO es ADMIN = SIEMPRE Market Price,
  sin mínimo** (dueño 2026-12-20): el servidor lo aplica con `ownerPricing` en `GET /api/lists` y `/api/lists/[id]` (la columna
  nace en «median»); el total de la tarjeta en `/lists` sale de `listTotalUsd`, la misma regla que por dentro. «Calcular Blend» (panel «Precio de venta» de la carpeta →
  `POST /api/lists/[id]/blend-prices`, tandas de 12 productos, misma fórmula del reporte en `lib/tcgplayer/salesBlend.ts`;
  sin ventas recientes = null). Moneda: `exchangeRateAuto` (MXN) guarda el del día en `exchangeRate` (`refreshAutoRate` al
  abrir la carpeta y al cobrar). Una carpeta en pesos COBRA con su tipo de cambio (`saleFxFor`); en dólares, con el del día.
- **Sin traductor del navegador**: `<html translate="no">` + `meta google notranslate` en `app/layout.tsx`. El
  traductor de Chrome le cambiaba el DOM a React y la carpeta tronaba («Application error») al abrir el carrito.
  API: `POST /api/lists/[id]/cart` (paga) y `/cart/quote` (total en MXN, qué se puede comprar; no bloquea).
- Vencer: `expireClaims()` al abrir la carpeta, al cotizar/pagar + cron `/api/cron/list-claims` (cada 2 min) →
  `EXPIRED`, cancela su link pendiente. Nunca vence algo con pago en proceso (`mpStatus` pending/in_process/authorized).
  Pago que llega tarde: `reviveExpiredForPayment` lo regresa a `ACTIVE` si la carta sigue libre; si no, el cobro queda
  con nota para el dueño.
- **Varias cuentas de Mercado Pago** (dueño 2026-12-19; `mpAccounts` en `lib/payments/mercadopago.ts`): tokens SOLO en Vercel
  (principal = `MERCADOPAGO_ACCESS_TOKEN`; extras `MERCADOPAGO_ACCOUNT_N_*`). La carpeta elige (`UserList.mpAccount`, null =
  principal; «Editar carpeta», solo ADMIN). Cada cobro guarda la suya (`UserListCheckout.mpAccount`) y TODO lo de ese cobro
  (link, cerrar link, revisar pago, cron) usa ESA cuenta aunque la carpeta cambie. El aviso llega con `?cuenta=N`: firma con
  la clave de esa cuenta y el pago se pide con su token; un pago de otra cuenta no se aplica a un cobro ajeno. Registro de
  pagos guarda la cuenta (`PaymentEvent.account`).
- **Pagos cuyo aviso no llegó** (Jesus17686, 2026-12-17: pagó $327.30, no llegó el webhook ni regresó a `/pago`, se
  soltaron sus 14 cartas y 3 salieron en Mystery): un carrito que ya abrió Mercado Pago (`mpPreferenceId`) SOLO lo
  suelta el cron, y antes le pregunta a Mercado Pago (`syncDueCartCheckouts` → `expireClaims(…, { mpChecked: true })`).
  Después `recheckCancelledCheckouts` revisa los cancelados que abrieron Mercado Pago (cada corrida las primeras 2 h,
  luego cada hora hasta 48 h) y aplica el pago tardío. A mano: `GET /api/pago/<token>?sync=1`.
- **Mensajes claros al comprador** (dueño 2026-12-18, caso Che_ques: 2 tarjetas rechazadas + la 3.ª «en revisión»; veía
  «Vendiéndose» sin saber por qué): `ClaimCardState.review` (lo pone `withCheckouts`: cobros `PENDING` con `mpStatus`
  pending/in_process/authorized) → el comprador ve «Tu pago está en revisión · No pagues otra vez» (visor, «Mis compras»
  aunque ya pasó su tiempo, etiqueta «En revisión») y `/pago` ya no ofrece pagar otra vez en un carrito en revisión; los
  demás ven «Alguien ya la pagó y Mercado Pago está revisando». Al volver a la carpeta (`paymentNotice`): no se completó →
  aviso en el carrito («no se te cobró»); en revisión o pagado → abre «Mis compras». Tarjeta rechazada con tiempo → «Volver al
  pago». El dueño ve «Pago en revisión de Mercado Pago» y soltar esa carta pide confirmación.
- **Avisos con www** (2026-12-18): el `notification_url` de cada link de Mercado Pago sale de `siteUrl()`, que fuerza
  `https://www.oharatcg.com`. Sin www, Vercel responde 307 y Mercado Pago no sigue redirecciones (en su panel sale «502»):
  hasta ese día NINGÚN aviso de pago llegó (solo los de `merchant_order`, que usan la URL del panel).
- **Registro de pagos** (dueño 2026-12-18: «si es de dinero, quiero registro»; `PaymentEvent`, `lib/payments/events.ts`):
  cada aviso del webhook (aceptado, ignorado por no ser «Pagos», rechazado por firma, error) y cada pago que Ohara confirma
  o anota por otro camino (`return` al abrir /pago, `leave` al volver a la carpeta, `cron`, `recheck`). Solo ids, estados,
  montos y la razón (nunca firmas ni datos del comprador); 180 días (lo limpia el cron). «Ventas» → Ajustes
  (`PaymentLogCard`, `GET /api/admin/payments/events`): si llegan los avisos (ok · rechazados · de otro tipo · no llegan),
  cuántos pagos se confirmaron por aviso / al regresar / automático y los últimos 40 movimientos.
- **Blindaje contra vender dos veces** (dueño 2026-12-18: «mucha gente a la vez + cartas de carpeta en Mystery»):
  - Con Mercado Pago abierto, las cartas se guardan hasta `expiresAt` del cobro (= cuando el link de Mercado Pago deja de
    aceptar pagos), aunque cierre `/pago` (`holdCartWhile`). Al cancelar un cobro se cierra el link en Mercado Pago
    (`expirePreference`): `abandonCart` lo cierra ANTES de preguntar si pagó (si Mercado Pago no responde, no suelta nada)
    y el cron cierra los recién cancelados.
  - Reservas del Mystery: `applyOwnerOp` las rechaza (409) y el panel «Ventas» no les pone botones: soltarlas ahí las dejaba
    a la venta mientras seguían en el pool. Se manejan en Studio → Mystery.
  - Sorteo de Mystery: además salta copias cuya fila tiene un comprador de la carpeta (`ACTIVE`/`PAID` que no es reserva).
  - Marcar vendida/faltante a mano (`PATCH /api/lists/[id]/cards/[cardId]`) da 409 si alguien la está pagando.
  - «Pagos por revisar» (`ClaimsView.alerts`, 14 días): pagó y alguna carta ya no estaba, pagó de menos u otra moneda →
    caja roja en «Ventas» y ⚠ en el botón.
  - `getClaimsView` limpia vencidos una vez cada 4 s por carpeta (cada visitante pregunta cada 5 s).
- **Por empacar en la carpeta** (dueño 2026-12-19): panel «Ventas» → pestaña «Por empacar» = vendidas de ESA carpeta sin
  empacar (carpeta y Mystery), en orden página → fila → columna para sacarlas; tocar una abre la carta. `ClaimsView.toPack`
  (lo arma `soldBuyersOf`, misma regla que Pedidos: carpeta = `SaleFulfillment folder:<claim>`, Mystery = `MysteryDraw.packedAt`
  y la orden enviada = `SaleFulfillment mystery:<orden>`). Solo se VE: empacar sigue en Pedidos → Empaque. El visor de una
  vendida dice «Por empacar / Empacada / Enviada» (`SoldBuyer.packing`) y en la carpeta misma (vista carpeta, cuadrícula y
  lista) cada vendida sin empacar lleva borde amarillo + franja «Por empacar» (`ListCard.toPack`, solo el dueño).
- **Venta a mano** (dueño 2026-12-20: «me la compró de otra manera que no es Mercado Pago»): en el visor de la carta
  (`ClaimPanel` → `SellToForm`), el dueño toca «Vendida a…» → busca al cliente (`/api/admin/customers?mode=search`: nombre o
  @usuario de cualquiera de sus cuentas; si no está, «Usar @x (nuevo)» crea `ps:name:x`) y precio opcional en la moneda de la
  carpeta (vacío = su precio de venta). `PATCH /api/lists/[id]/claims` `op: "sell"` → `sellManually`: `UserListClaim`
  `kind: "manual"`, `PAID`, `buyerKey` = la cuenta del cliente (Palmstreet primero), `guestKey` interno `manual:…` (nunca null).
  Manda `buyerKey` en Ventas/Pedidos (`folderBuyerKey`), «Mis compras», la ficha y «¿Quién la compró?»; entra a Empaque como
  cualquier venta de carpeta. Una vendida «sin comprador registrado» acepta comprador («¿A quién se la vendiste?»).
  «Quitar venta» = `op: unpaid` (vuelve a la venta). Rechaza (409) si alguien la está pagando, si es del Mystery o si ya tiene
  comprador.
- **¿Quién la compró?** (dueño 2026-12-18): el dueño toca una vendida en `/lists/[id]` y el visor (`ClaimPanel` →
  `SoldBox`) dice a quién: Mystery (@usuario, pool, valor), pagó en la carpeta, o «sin comprador registrado» (a mano),
  con link a su ficha de Studio. Datos: `ClaimsView.sold` (`soldBuyersOf`, solo para el dueño). 2+ compradores = aviso.
- Invitados: el navegador guarda una llave aleatoria (`x-claim-key`, solo se guarda su sha256) para su
  carrito y sus compras; link personal `?apartados=<llave>` (nombre viejo) para otro dispositivo.
- API: `app/api/lists/[id]/claims` (GET vista, PATCH dueño: ajustes u `op: paid|unpaid|release`). `unpaid` regresa
  la carta a la venta (una reserva vuelve a quedar reservada). La vista pública no trae contacto.
- **Comprar en celular** (dueño 2026-12-22: «súper limpia, la más importante para mis usuarios»): «Agregar al carrito»
  dorado y FIJO abajo del visor (`CardViewer stickyActions` + `ClaimPanel bare`; el dueño sigue con su recuadro); barra
  de abajo = páginas + «Toca una carta para comprarla» (pista, no botón) o «Carrito · N» dorado que brinca (`oh-bump`);
  el carrito pide el total en cuanto cambia (aunque esté cerrado: al abrir ya está) y pinta el precio de la carpeta al
  instante; «Pagar ahora» nunca queda gris sin decir por qué (sin nombre → lleva al campo; sin Mercado Pago → aviso).
- UI: `components/lists/claims/` (visor de la carta: «Agregar al carrito» / «Te la guardamos mientras pagas» /
  «Pagada · ¡es tuya!»; franja «Vendiéndose» / «Reservada» / «En tu carrito» en carpeta/cuadrícula/tabla; `CartDrawer`;
  «Mis compras» (`MyClaimsDrawer`: pagando ahora + pagadas + link personal); panel del dueño «Ventas»
  (`OwnerClaimsDrawer`: En proceso · Vendidas · Ajustes). Se prende por carpeta (`UserList.claimsEnabled`). Pensado
  para celular.
- **Reservas del dueño** (cartas del pool de Mystery Pack): `ACTIVE` con `guestKey` que empieza con
  `reserved:` (`RESERVED_KEY_PREFIX`; no es sha256, nadie lo reclama ni lo paga). Nadie más la compra; la vista dice
  «Reservada». El dueño la libera o la marca pagada. `expireClaims` NUNCA las toca (ojo con `guestKey` null en Prisma).
- **Solo carpetas de un ADMIN** (`claimsAllowedFor`): en las de otros usuarios el servidor rechaza todo
  (403) y la página no muestra nada (`claimsAvailable` en `GET /api/lists/[id]`; el rol no sale en la respuesta).
- **Importar carpeta** (`app/api/lists/import`) copia SOLO cartas, cantidades y su lugar + la forma de la
  carpeta: nada de precios, vendidas, notas, descripción, tipo Venta ni ventas (queda General, privada).
- **Cobro con Mercado Pago** (`lib/lists/checkout.ts`, modelo `UserListCheckout`): el link del carrito congela las
  cartas (precio USD), el tipo de cambio del día (`lib/fx/usdMxn.ts`: open.er-api.com gratis y diario; FIX de Banxico
  si hay `BANXICO_TOKEN`) y el total en MXN. El comprador paga en `/pago/<token>` (Checkout Pro,
  `lib/payments/mercadopago.ts`, REST sin SDK). Webhook `/api/payments/mercadopago/webhook` → se vuelve a pedir el pago
  a la API (nunca se confía en el aviso) → aprobado por el total → cobro `PAID` y cartas pagadas (`applyOwnerOp paid`).
  Al regresar de Mercado Pago, `/api/pago/<token>?sync=1` confirma sin esperar al aviso. Los cobros viejos
  `kind: "claims"` se siguen leyendo. La comisión (3.49 % + $4 + IVA) la paga el comprador por defecto
  (`UserList.checkoutPassFee`, se puede apagar por carpeta). Solo Mercado Pago y solo en carpetas de un ADMIN (el dinero
  llega a la cuenta del token).

---

## 🧾 Mis compras (`/compras`, público)

Cada cliente ve las cartas que compró en las carpetas (dueño 2026-12-19). `lib/purchases/folderPurchases.ts` +
`GET /api/compras` + `components/purchases/PurchasesClient.tsx`; en el menú More → «Mis compras» y en «Mis compras» de cada
carpeta.

- **Con cuenta** (sesión) o desde el navegador donde compró (`x-claim-key`): TODAS sus cuentas unidas en Clientes
  (`siblingKeys`: `u:`, `g:`, `ps:`), por carpeta, con lo que pagó. SIN estados de empaque/envío ni guía (dueño
  2026-12-19: «que todo sea en uno solo»).
- **Sin cuenta**: escribe su usuario EXACTO (sin mayúsculas ni @) → `?usuario=`. Solo cartas, carpeta y fecha (sin
  montos), freno 20/min por IP. **Solo encuentra a quien NO tiene cuenta** (dueño 2026-12-19: «así protejo a mis
  usuarios»): si alguna de sus cuentas unidas es `u:`, responde igual que «no existe» y le pide iniciar sesión.
- Crea al vuelo el cliente de compradores de carpeta que aún no tenían (`ensureFolderBuyers`, lo mismo que hace Ventas).

---

## 🪙 Perfil y Berries (`/perfil`, con sesión)

Dueño 2026-12-21: perfil de cada cliente (foto, título Rey/Yonko/VIP, números, mejores cartas, compras) + **Berries (฿)**,
los puntos de Ohara «como BBVA». Estilo de /tienda (portada marina, tarjeta «Recompensa» tipo cartel). Menú: More → Mi perfil.

- **Vincular Palmstreet** (`lib/profile/link.ts`, `AccountLinkRequest`): usuario EXACTO (sin lista de usuarios) → «¿eres tú?»
  → código de 6 dígitos, un solo uso, **7 días** (dueño 2026-12-21: el live puede ser hasta la noche; sin cuenta regresiva) → lo escribe en el chat del live: **`!cuenta 123456`** (procesador en `ingest.ts`;
  nunca llega a Muse). Solo vale si lo escribe ESA cuenta de Palmstreet (`viewerKeyOf` del autor = el del pedido): verlo en
  el chat no le sirve a nadie más. Vincular = `mergeCustomers` (cuenta web → cliente de Palmstreet) + `unifyPalmstreetNames`.
  Una cuenta de Palmstreet con UNA cuenta web. **Primero gana** (dueño 2026-12-21): varias cuentas web pueden pedir código
  para la MISMA cuenta de Palmstreet («es mía»); la primera que se vincula se la queda y a las demás se les quita
  (`TAKEN`; su perfil dice «@x ya la vinculó otra cuenta de Ohara», `taken` de `getMyProfile`). La página revisa cada 4 s mientras espera. Sin SMS (decisión: cuesta y el
  teléfono del export puede venir mal).
- **Berries** (`lib/berries/rules.ts` puro + `lib/berries/index.ts`; `BerryEntry` = estado de cuenta, saldo = suma, `sourceKey`
  único = nunca dos veces lo mismo; `mergeCustomers` las mueve). 1 Berry = $0.10 MXN (solo interno: **al público NUNCA se le dice cuánto valen en pesos**, dueño
  2026-12-21; ni en el perfil, ni en la ayuda, ni en /canje). Compras (live, Mystery, carpetas) VIP 5 % /
  demás 2.5 %, «en camino» 7 días (`availableAt`), SOLO compras desde el 21 dic 2026 a las 6 am de México (`PURCHASES_SINCE`; el live de anoche pasó la medianoche, dueño: «no se deben
  tomar las compras pasadas»; los de antes se quitaron con `scripts/berries-drop-old-purchases.ts`); venta que desaparece (cancelada/reembolsada) =
  `void:` que las quita. Vincular +200 (también a quien el dueño ya había unido a mano), dirección +150 (botón «Reclamar»),
  diario +5 con bono a los 3/7/14/30 días (+10/25/50/100), live +10 con 3+ mensajes suyos en el chat y bono a 3/5/10 lives
  seguidos (+15/30/75) (desde el 21 dic; lives con < 10 mensajes no cuentan). **Sin inflar** (dueño 2026-12-21): lo gratis
  rinde máx. ~640 ฿ el primer mes y ~350 ฿ después (antes ~1,380 ฿ = gastar $5,500); cada bono de racha se paga una vez
  cada 30 días (`STREAK_BONUS_COOLDOWN_DAYS`: romper la racha a propósito no vuelve a pagar los chicos). Diario y lives SOLO con Palmstreet vinculado. **Todo se RECLAMA** (dueño 2026-12-21: «así los obligo a siempre meterse a su perfil»): solo las compras llegan solas (cron `/api/cron/berries` cada 5 min, `syncRecentPurchaseBerries` en `lib/berries/autoSync.ts`: quien compró en 3 días, tiene cuenta web y alguna compra sin su Berry → lo mismo que /perfil; dueño 2026-12-22, caso belze_deuz; las canceladas se quitan al abrir /perfil); vincular (`op: link_bonus`, `claimLinkBonus`; ya no lo da `linkAccounts` ni el perfil al abrir), dirección, diario (+ racha; el de un día que no se reclama se pierde) y lives (`op: lives`, `claimLiveBerries`: cada live con su bono de racha, se pierde `LIVE_CLAIM_HOURS` = 48 h después de terminar; la racha cuenta la asistencia aunque no reclame). La tarjeta «Recompensa» avisa «Tienes +N ฿ más por reclamar». **Aviso en el menú** (dueño 2026-12-22: «que sepan que tienen algo pendiente y entren a su perfil»; `lib/berries/pending.ts` `pendingRewardsFor` = versión ligera, no da ni sincroniza nada → `GET /api/perfil/pendientes` → `components/oh/shell/PendingRewards.tsx`, una consulta TanStack `["perfil-pendientes"]`, se refresca al enfocar y cada 5 min; /perfil la invalida al cargar o reclamar): punto dorado en la foto (arriba) y en «Más» (celular) que late 3 veces y se queda; tarjeta arriba del menú/hoja «+N ฿ por reclamar · Hoy +5 · 2 lives +20 …» + «Los lives se pierden en X h» → `/perfil#ganar`; «+N ฿» junto a «Mi perfil». Sin Palmstreet vinculado: sin punto, tarjeta «Vincula tu Palmstreet» → `/perfil#vincular`. En /perfil lo reclamable lleva halo dorado (`oh-claim-glow`). Se sincroniza al abrir el perfil
  (`getMyProfile`, `GET /api/perfil`; `POST` ops `find | link | link_cancel | daily | address | avatar | redeem`).
- **Sin dinero en el perfil** (dueño 2026-12-21: «elimina cuánto ha gastado» y «no quiero mostrar precios ni nada»): ni
  total gastado, ni monto de cada compra, ni valor de las cartas («Tus mejores cartas» solo se ORDENA por valor). Nada de
  eso sale en `GET /api/perfil`.
- **Tus compras** (`lib/profile/purchases.ts` + `components/profile/PurchaseLog.tsx`, dueño 2026-12-21: «ver mis compras
  de la Palmera… hermoso, elegante, sin mostrar dinero»): diario por día (hora de México) de TODO: Palmstreet (órdenes del
  live + el export de órdenes = también lo de antes del 5 dic; sin canceladas; el mismo producto el mismo día se junta
  «×N · N compras», con Subasta/Regalo), Mystery (un renglón por día con las cartas que salieron, hits con filo dorado) y
  carpetas (un renglón por carpeta por día con sus cartas). Filtro Todo · Palmstreet · Mystery · Carpetas, buscador (producto,
  carta o código) y «Ver más días» (8 por vez). «Compras» de «Tus números» cuenta también las del export.
- Lo que el perfil NO enseña: notas del dueño ni el perfil de Muse («carrilla», «no tocar»). Foto: la de Google o la de
  Palmstreet (`Customer.avatarUrl`).
- **Canje** (`/canje`, público; `lib/berries/rewards.ts`, `BerryReward` + `BerryRedemption`; menú More → Canje de Berries y
  botón dorado en la tarjeta «Recompensa»): cualquiera ve los premios; canjear pide sesión + Palmstreet vinculado. Canjear
  (`op: redeem`) va en transacción con candado por persona (`pg_advisory_xact_lock`) y `FOR UPDATE` del premio: valida activo,
  existencia y saldo DISPONIBLE (lo «en camino» no cuenta), crea el canje + `redeem:<id>` (−costo) y baja la existencia.
  El canje entra a **Pedidos → Empaque** como venta `reward:<id>` (canal «Canje», sin monto en pesos, `buyerKey` = su cuenta
  de Palmstreet); empacar/enviar igual que Mystery y Carpeta. NO cuenta como compra (ni Berries, ni números del perfil).
  «Tus canjes» en /canje: Preparando · Empacado · Enviado (+ guía) · Cancelado.
- **Studio → Berries** (`/studio/berries`, `components/berries/BerriesStudioClient.tsx`, `/api/admin/berries`): **Canjes**
  (chips por etapa; «Cancelar» con razón = `refund:<id>` +costo y regresa la existencia; no si ya se envió) · **Premios**
  (crear, editar se guarda solo, prender/apagar, borrar solo si nadie lo canjeó) · **Saldos** (totales, «Berries de la semana» = lunes a hoy vs semana pasada por tipo, personas y canjeados (`berryWeek`), tabla por persona: Hoy · En camino (desde cuándo) · Al cerrar el domingo · Total = hoy + en camino (`berryBalances`; también sale quien solo tiene en camino),
  «Dar o quitar» con razón = `adjust:<uuid>`, la razón la ve el cliente). Una devolución no cuenta como «dado». **Vincular**
  (`/studio/berries/vincular`, dueño 2026-12-21: «aceptarles como admin sin que tengan que esperar al live»): pedidos de
  /perfil (cuenta de Ohara con nombre y correo → @ de Palmstreet, «otras N cuentas también la piden»); «Aceptar» =
  `op: link_approve` → `approveLinkRequest` (mismo `completeLink` que el `!cuenta`: une, bono +200, quita a los demás; un
  código vencido también se acepta) · «Rechazar» = `link_reject` (CANCELLED). Pestaña «Vinculadas» = TODAS las personas con cuenta web + Palmstreet (también las unidas a mano en Clientes) con todas sus cuentas (`ownerLinkedAccounts`, `GET ?view=linked`), cómo se vinculó, sus **Recompensas** (vincular · dirección reclamada / completa por reclamar / qué le falta · diario · lives y lo que tiene por reclamar; `rewardStatusOf`, solo lectura) y su saldo. «Historial» (ahí y en Saldos) abre el estado de cuenta (`ownerBerryHistory`, `GET ?view=history&customerId=`): disponibles, en camino, ganados, canjeados, de dónde salen y cada movimiento con el total después. Sin franja en el overlay.
- **Ficha del cliente** (Studio → Clientes): tarjeta «Berries» de solo lectura (saldo, en camino, últimos movimientos).
- **Overlay**: al vincular con `!cuenta` sale una franja chica «🔗 ¡Cuenta vinculada! @x +200 ฿» (`announceShoutout`
  `kind: "link"` → `LinkBanner` en `scenes/OrderQueue.tsx`, en cola con los agradecimientos).
- **Caducidad**: 12 meses sin NINGÚN movimiento = se vence el saldo (`expireIfInactive`, al abrir el perfil; `expire:`).

---

## 👑 Ranking de la semana (`/tienda#ranking`)

Los que más compraron de lunes a domingo (hora de México) con títulos de One Piece (dueño 2026-12-19): 1.º **Rey de los
Piratas** (Kaizoku-Ō), 2.º–5.º **Yonko**. Muestra la ÚLTIMA semana completa (dueño: la que va a la mitad no cuenta):
cada lunes sale la que acaba de terminar y **se congela** (dueño 2026-12-23: «cada lunes se guarda y ya no cambia en
toda la semana»): el lunes a las 3 am (hora de la tienda; antes se sigue calculando para que entren las órdenes del domingo
que llegan tarde) se guarda en `RankingWeek` (una fila por semana = historial) y eso ven /tienda, la fila del live, los
momentos del stream y el perfil hasta el lunes siguiente, aunque luego se cancele algo, se unan cuentas o cambie la hora.
La semana 14–20 dic se guarda con la hora del centro de México (`ANNOUNCED_RANGES`): así se anunció (Rey = RoyVerduras) y el
cambio a hora de Tijuana la había recalculado a media semana. `lib/tienda/ranking.ts` (`getTiendaRanking`,
`unstable_cache` 5 min con la semana en la llave) suma por cliente con `loadSales` (live, Mystery y carpetas; cuentas unidas
juntas). **Público: solo orden, @ de Palmstreet y foto; NUNCA montos.** Fuera: la cuenta de la tienda, `!olvidame` y quien
no tiene cuenta de Palmstreet (su nombre web puede ser real). UI: `Ranking` en `components/tienda/TiendaClient.tsx` + «?» en
`components/tienda/help.ts`.

---

## 📚 Carpetas Master Set (`/tienda` → Carpetas, solo ADMIN)

Una carpeta por set OP / EB (dueño 2026-12-19), 4×4, con el playset de cada carta: 4 copias de la versión normal US (base,
sin alternas ni DON!!) en orden de código; cada fila = una carta (página 1 fila 1 = 4× OP01-001). Carpetas normales del
dueño (privadas, General), reconocidas por el nombre «Master Set OPxx · Título» (`MASTER_SET_PREFIX`); color por set en
`MASTER_SET_COLORS` (se cambia en «Editar carpeta»). `lib/tienda/masterSets.ts`; crear/rehacer:
`npm run folders:master-sets -- --owner=<userId> [--sets=OP01,EB02] [--rebuild] [--dry]`. En /tienda un ADMIN ve el
interruptor «A la venta | Master sets» (`Folders` en `TiendaClient`, `GET /api/admin/tienda/master-sets`). PRB pendiente:
son reimpresiones de otros sets en varias versiones.

---

## 🔁 Intercambios (`/intercambios` + «!cambio» en el chat)

La gente del live se regala o se vende cartas entre sí (dueño 2026-12-19). **Solo es DAR cartas** (no hay ida y vuelta)
y el que recibe **no confirma**. `lib/transfers/` (`index.ts` servidor, `command.ts` puro, `types.ts` compartido); modelos
`CardTransfer` + `CardTransferItem` (clientes por id, sin relación: los unidos se resuelven con `liveCustomerId`).

- **Página** (`components/transfers/TransfersClient.tsx` + `TransferCatalog.tsx`): SOLO con sesión. Todo el catálogo de
  /card-list con todos sus filtros (mismo patrón que Proxies: `FiltersSidebar` + `usePaginatedCards`, base + alternas),
  tocar = agregar, ± cantidad; «¿A quién se la das?» sugiere mientras escribes (`searchRecipients`: SOLO clientes con
  cuenta de Palmstreet `ps:`, muestra su @ y foto; quien no está registrado no aparece y no se le puede dar). «Mis
  intercambios»: los que di (cancelar mientras está Pendiente) y los que me dieron. API `GET/POST /api/intercambios`.
- **Chat**: `!cambio OP12-004 @ozen` (varias cartas y cantidades: `2x OP12-004 ST03-013x3`; sin @ toma la palabra que no es
  código). Procesador en `ingest.ts` → `createChatTransfer`: lo da quien lo escribe; el @ debe ser un cliente o alguien que
  ya escribió en el chat (`recipientByHandle`); si no, se ignora. Código → la versión normal (sin alterna), de preferencia US.
  Un mensaje repetido no duplica (`externalId = evt:<LiveStreamEvent.id>`).
- **Overlay**: cada intercambio nuevo (web o chat) sale ~5 s como franja chica arriba de la zona segura (`announceShoutout`
  `kind: "trade"` → `TradeBanner` en `scenes/OrderQueue.tsx`, sonido «ding», en cola con los agradecimientos).
- **Registro del dueño**: Studio → Pedidos → **Intercambios** (`/studio/pedidos/intercambios`,
  `components/transfers/TransfersOwnerClient.tsx`, `GET/POST /api/admin/transfers`): Pendiente → Aceptado → Empacado, o
  Rechazado; siempre se puede regresar + «Deshacer» 10 s; nota privada que se guarda sola; links a la ficha del cliente.

---

## 💸 Deudas («!debo» en el chat)

Lo que alguien escribe después de «!debo» en el chat queda guardado como deuda de SU ficha (dueño 2026-12-30). Texto o
dinero, y el dueño le pone precio a cada una. `lib/debts/` (`command.ts` y `money.ts` puros, `index.ts` servidor, `types.ts`
compartido); modelo `CustomerDebt` (una fila por mensaje, precio en centavos de peso, `null` = sin precio).

- **Chat**: `!debo una caja`, `!debo "una caja"`, `!debo 200`. Palmstreet (`ingest.ts`) y TikTok (`lib/tiktok/chatGames.ts`,
  con su id `tt:`). Si es SOLO dinero («200», «$1,500», «200 pesos») ya queda con ese precio; si trae más texto no se adivina.
  La cuenta de la tienda y el sandbox no cuentan. Un mensaje repetido no duplica (`externalId = evt:<LiveStreamEvent.id>`).
- **No sale** en el overlay como aviso ni lo lee Muse (`ACCOUNT_CODE_LINE_RE`).
- **Studio → Pedidos → Deudas** (`components/debts/DebtsClient.tsx`, `GET/POST /api/admin/debts`): junto por persona con su
  total; el precio se guarda solo; «Pagada» y «Descartar» con «Deshacer» 10 s. Nada se borra (`OPEN` / `PAID` / `DISCARDED`).
- **Ficha del cliente**: tarjeta «Debe», solo informa y enlaza con `?q=`.
- Unir clientes se lleva sus deudas; separar una cuenta se lleva las que escribió esa cuenta (`identityKey`).
- **Antes de subir a producción** hay que crear la tabla (`npm run prisma:push`): sin ella fallan la ficha y «unir clientes».

---

## 🎁 Giveaway de fichas («!ficha» en el chat, Studio → Giveaway)

Quien escribe «!ficha» entra a un sorteo de fichas de juego (dueño 2026-12-30). El dueño elige cuántas personas ganan (una ficha cada una), cuánto dura y si
el anuncio sale en el stream. `lib/giveaway/` (`rules.ts` puro, `index.ts` servidor); modelos `FichaGiveaway` + `FichaGiveawayEntry`; uno abierto a la vez.

- **Solo entra quien tiene su cuenta vinculada** (su cliente tiene cuenta web `u:` y de Palmstreet `ps:`). Se guarda a TODO el que escribe y se decide al leer: quien
  se vincula mientras sigue abierto entra solo, y dos cuentas de la misma persona cuentan una vez. Los demás salen en la pestaña «Sin cuenta vinculada». Palmstreet
  (`ingest.ts`) y TikTok (`lib/tiktok/chatGames.ts`); la cuenta de la tienda no participa y un «!ficha» de antes de empezar no cuenta.
- **Al acabarse el tiempo se sortea solo**: la primera lectura (overlay o Studio) después de `endsAt` + 4 s, para los mensajes que venían en camino; de respaldo, el cron
  de Mystery cada minuto. Se elige con `crypto.randomInt` y solo una lectura puede sortear.
- **Las fichas** son `ChestPlay` `source: "extra"` con llave única `sorteo:<giveaway>:<entrada>`: duran 30 días y entran a la fila de juegos como cualquier otra.
- **Studio** (`/studio/giveaway`, `components/giveaway/GiveawayClient.tsx`, `GET/POST /api/admin/giveaway`): mientras está abierto se puede cambiar cuántos ganan,
  «+1 min», «Sortear ya», «Cancelar» y prender o apagar el anuncio (también en «En OBS»).
- **En OBS** (`components/live-overlay/scenes/Giveaway.tsx`): franja con qué escribir, el reloj, cuántos participan y cuántos ganan. Al cerrar giran los nombres y salen los
  ganadores (también con el anuncio apagado). Con una partida o el break en pantalla, los ganadores salen en la franja, para no taparlos.
- `!ficha` no le llega a Muse.
- **Antes de subir a producción** hay que crear las tablas (`npm run prisma:push`): el overlay las lee.

---

## 👑 Ranking en el stream (Studio → Ranking, `/studio/ranking`)

Rey de los Piratas (1.º) + 4 Yonko (2.º–5.º) = los que más compraron la ÚLTIMA semana completa (lunes a domingo, hora de
la tienda; live, Mystery y carpetas, cuentas unidas juntas): `lib/tienda/ranking.ts` (`getRankingSeats`, congelado el lunes
en `RankingWeek`, ver Ranking de la semana; las cuentas de cada lugar NUNCA salen al público). Cuando uno de ellos **compra** o **entra al live**,
el overlay lo celebra (dueño 2026-12-19). (Mostrarlo en /tienda va aparte, en el PR de la tienda.)

- Reglas por LUGAR (Rey, Yonko 1–4: la persona cambia cada lunes, el lugar no) y por momento: prendido, animación (`look`:
  «Tarjeta» = corona dorada / tarjeta roja · «Cartel WANTED» = el del dueño, `docs/animacion.html` portado a
  `WantedPoster`) o **video propio** (R2, como los de Ohara chan; `onlyFor` = video hecho para UNA persona porque trae su
  nombre: si el lugar es de otro, sale la animación) y cada cuánto (`repeat`): compra «Cada compra» = UNA POR ORDEN (3
  compras seguidas = 3 videos en fila, sin cortarse) · «1 vez por live» · «Cada N min».
- Puro en `lib/ranking/moments.ts`; servidor `lib/ranking/momentsServer.ts` (`fireRankMoments` desde `ingest.ts` con las
  órdenes oficiales nuevas y los `join`; reconoce por los viewerKeys de TODAS sus cuentas unidas). Config + historial en
  `RankingMomentSettings` (id=1).
- Overlay: `rankMoments` en el control de la fila (`announceRankMoment`, como los agradecimientos) → `RankMomentScene`
  (`scenes/RankMoment.tsx`): en cola, espera al Mystery, a los avisos de turno y a los agradecimientos; oculta el HUD.
  Videos a pantalla completa con fondo magenta = chroma de OBS (H.264 8 bits 1080×1920; HEVC no: convertir con ffmpeg).
- Panel: el trono (y si está en el live ahora), reglas (se guardan solas), textos (`{producto}`, `{usuario}`), vista
  previa + «Probar» / «Probar en OBS» (OBS solo fuera del aire), carrera de la semana en curso (con montos: solo el dueño)
  e historial. API `/api/admin/ranking-moments`. La recompensa del cartel es de mentiritas por lugar (`WANTED_BOUNTY`):
  nunca lo que gastó.

---

## 🗂️ Archivos de R2 (`/studio/archivos`)

Lo que hay en R2 para copiar su link sin buscarlo y ver lo que se subió dos veces (dueño 2026-12-19). Solo lectura: no borra.
`lib/r2/folders.ts` (carpetas permitidas, tipos; las privadas `card-scans/`, `live-archive/`, `live-downloads/` NO salen) +
`lib/r2/browser.ts` (`listR2Files`: junta los tamaños `-large/-medium/-small/-thumb/-xs/-tiny` de una imagen en un archivo) +
`GET /api/admin/r2-files` + `components/studio/files/R2FilesClient.tsx`. Carpetas chicas (videos, overlay-images, audio,
products…) se traen completas y se filtran en la página; `cards/` (~230 mil llaves, 71 s completa) se busca por cómo EMPIEZA
el nombre (`?q=OP12-041`, también en mayúsculas) con «Cargar más». **Repetido** = mismo etag (mismo contenido aunque tenga
otro nombre); «Repetido ×N» muestra las copias.

---

## 🎮 Juegos de Ohara chan (`/juegos` + `/studio/juegos`)

Juegos 3D para el live (dueño 2026-12-25): `dice` | `domino` | `lluvia` | `haki` | `cuerda` | `carta` | `bombas` | `mantra` | `kaido` | `caceria` | `saqueo` | `foto` | `hancock` | `nieve` | `mueca` | `colores` | `castillo` | `marineford` (mesas de 2 a 4), `plaga` (de 4 a 8), `puente` | `crocodile` | `libro` | `estampida` | `banquete` | `pajaros` | `bandera` | `buggy` | `jaula` | `sumo` | `pica` | `bigmom` | `hielo` | `impel` | `katakuri` | `puertas` | `wavers` | `poker` | `ocho` | `nervioso` | `memorama` | `dressrosa` | `ruta` (de 2 a 8), `imu` (uno contra todos, de 3 a 9), `kizaru` | `banaro` (uno contra todos, de 2 a 9), `coliseo` | `espadas` | `devuelvela` | `manotas` | `boxeo` | `patadas` | `sogeking` (1 contra 1), `corte` (2 contra 2), `futbol` | `jala` (equipos, de 1 contra 1 a 4 contra 4) y `tren` | `cofres` (una persona). Cada
sobre comprado da **1 ficha universal**, la gente entra UNA vez a **la Sala** con su nombre y las mesas se llenan solas (abajo). Un juego nuevo = su
nombre y textos en `GAMES` (`lib/chests/rules.ts`), sus reglas en el servidor y su carpeta en `public/juegos/`.
**One Piece, con Ohara chan disfrazada** (dueño 2026-12-26; antes eran juegos sin nada de One Piece): es interno del live, no se vende. Los
malos y personajes son Ohara chan con la ropa y rasgos de un personaje REAL (Buggy, Zoro, Garp…), nunca el personaje copiado; barcos, trenes
y monstruos sí son los de la serie. Modelos con Meshy (`ohara-juego-prototipo/meshy/meshy.mjs`, ver su encabezado) + Blender; se cargan con
`public/juegos/motor/pieza.js` (`loadPiece` = toon + contorno negro como Ohara chan, `wear` = pegar a un hueso; las piezas del avatar van en
`public/juegos/piezas/`). `/cofres` y `/studio/cofres` redirigen.

### ⚙️ Lo mismo en todos los juegos (dueño 2026-12-26: «que todos tengan una estructura similar… fácil»)

- **Todo personaje lleva el nombre de quien lo juega** (en `bombas`, en una lista con su color; dueño 2026-12-27: «debemos de poder saber quién está jugando»), siempre a la vista, completo
  y sin taparse, también en OBS (caja de ~537×648) y en el podio. Pieza única `public/juegos/motor/nombre.js`: `nombre(s.name)` (parte en dos los
  largos), `cuida(tag)` (achica la letra si no cabe) y `enPodio`. En la caída del Dominó el nombre flota sobre cada quien; en la cuerda las etiquetas
  se separan solas (las del mar, arriba de su cabeza); el tren trae su placa (`#quien`) y los cofres su @ cuando se ven en OBS. En tu teléfono el
  tuyo dice «TÚ». Un juego nuevo lo usa igual; probar con nombres de 18+ letras.
- **Todos abren con una entrada** (dueño 2026-12-27: «una animación perra… para dar un preview del juego» y «que todos tengan a un personaje relacionado al
  tema como host»): el lugar con el nombre en grande → quien recibe → una jugada de muestra hecha con el juego de verdad → 3, 2, 1. Pieza única
  `public/juegos/motor/entrada.js` (`crearEntrada`: `va` = en qué ms va, `pinta` = barras de cine, título y ficha, `pasa` = una sola vez). Quien recibe:
  dice = Ohara chan capitana · Dominó = Garp (ya en todas las dificultades) · Lluvia = **Nami** con su Clima-Tact · Haki = Buggy · Cuerda = Ace y Sabo · tren = Buggy en su
  globo · cofres = Ohara chan. Bombas, Coliseo, espadas y la carta traen la suya de antes · puente = Bartolomeo · kaido = Kaido · caceria = Moria y Perona · saqueo = Foxy · foto = Attachan · nieve = la doctora Kureha · colores = Miss Goldenweek · nervioso = Basil Hawkins · plaga = Queen · crocodile = Crocodile · libro = Mont-d'Or · estampida = Luffy · castillo = Conis · wavers = Gan Fall sobre Pierre · poker = Gild Tesoro · ocho = Trafalgar Law · memorama = Pudding · banquete = Sanji · pajaros = Cricket · bandera = Barbablanca · buggy = Buggy · jaula = Doflamingo · sumo = Urashima · bigmom = Big Mom · pica = Pica · hielo = Aokiji · impel = Magellan · katakuri = Katakuri · puertas = Blueno · ruta = Gol D. Roger · dressrosa = Sugar · imu = Imu · kizaru = Kizaru · banaro = Akainu (y Ace) · devuelvela = Usopp · hancock = Boa Hancock · mueca = Mr. 2 · manotas = Robin (y Spandam, que se gana la primera manota) · boxeo = Usopp · patadas = Vivi · sogeking = nadie (se presentan solos) · futbol = Helmeppo y Koby · corte = Sanji · jala = Spandam.
  - En las mesas dura `INTRO` de cada `*-reglas.js` (~10 s; la usan la sala y los teléfonos: cambiarla = volver a desplegar `ohara-juegos`); quien llega
    tarde cae en el mismo punto, y no se repite en desempates ni al quitar la pausa. Tren y cofres (una persona) la corren en el teléfono, una vez, antes de la
    primera partida: el servidor no se entera, trae botón «Saltar» y en OBS sale igual, sin botón.
  - La muestra del tren es un viaje ya grabado (`VIAJE` en `tren.js`: semilla + movimientos): si cambian las reglas v4 o v5, buscar otro.
- **Nada se prende** (dueño 2026-12-27): qué se juega lo dicen las mesas de la Sala. `ChestGameSettings.enabled / enabledAt / productMatch / game` ya no se usan.
- **Cuándo se juega**: cuando su mesa empieza (`canStart` por la mesa); los links, a cualquier hora (`playsAnytime` en `lib/chests/rules.ts`).
- **Dificultad** (`GAME_LEVELS`, `ChestGameSettings.options.levels`): 1 Fácil · 2 Normal · 3 Difícil · 4 Extremo en todos, y «Los dos
  cofres» además 0 = Clásico (2 cofres, 50/50, el de siempre). Studio → Juegos → Reglas tiene la MISMA forma para todos: Dificultad →
  Cómo se juega (lo propio) → Berries. Cada partida guarda la suya al empezar (`setup`).
  - Tren: dos formas de jugar, cada una con SU dificultad (`options.tren = { mode, libre }`; la del Clásico = `levels.tren`; `levelOf`/`withLevel`).
  - «Ohara chan dice»: `normal` (patrón que crece, más rápido) y `extremo` (nuevo cada ronda, más largo y rápido) en `dice-reglas.js`;
    `options.dice.mode` sale del nivel. **Hay que desplegar `cloudflare-juegos`** para que la sala los conozca (sin eso, juega Difícil).
  - Cofres 1–4: 3 cofres (Fácil/Normal) o 4 (Difícil/Extremo). La llave entra en uno y se revuelven: `op: deal` de `/api/cofres` da
    `chestShuffle(nivel, ronda, semilla secreta de la partida, versión)` (mismo resultado si se pide dos veces), `pickChest` toma la llave
    de `chestKeyAt` y guarda los cambios en el registro (la repetición los vuelve a mostrar). **Versión 2** (dueño 2026-12-26: «en extremo se
    me hizo muy fácil»; `setup.v`, sin `v` = la 1): cada llave = un nivel («¡Nivel N! Más rápido»), cada cambio un % más corto (Extremo
    330 ms → 110 ms) y movimientos dobles (`[a,b,c,d]` = dos parejas a la vez, `[a,b,c]` = tres que rotan; `chestMoves`). **Versión 3** (dueño 2026-12-26): solo Difícil, un escalón
    más (entre el de antes y Extremo; quien llega al nivel 5 gana premio). La copia de la prueba está en `juego.js` (`SHUFFLE`, `extremo`, `movesOf`):
    cambiar las dos. **Versión 4** (dueño 2026-12-27: Extremo «parecía mucho a Difícil»; se queda con 4 cofres): solo Extremo (`extremeShuffle`): 2 · 3 · 3 · 4
    cambios (nunca más de 4: 12 le pareció «de más»), de 240 ms y 8 % más rápido por llave, todos dobles, siempre mueven la llave y ninguno deshace el anterior.
    **En OBS se ve completo** (dueño 2026-12-27: «parece que se mochan unos cambios»): `readLog` acepta movimientos de 2, 3 y 4 lugares; `fullLog` vuelve
    a sacar los cambios de la semilla (partidas viejas también) y el stream nunca se salta rondas aunque vaya atrasado (en Studio sí alcanza a quien juega).
    El revuelto sale en OBS DESPUÉS de que la persona elige: antes, el chat o la repetición le dirían dónde quedó la llave.
- **Berries: siempre con tope** (dueño 2026-12-26: «que en ningún juego puedas ganar infinitas berries… 50 el primer lugar»; Studio → Reglas →
  Berries, `readBerries` / `berriesFor`): mesas = por LUGAR, nunca por puntos, 50 / 25 / 15 / 10 (única excepción: el póker con entrada, donde Ohara no da nada y cada quien juega lo suyo; en Lluvia tampoco cuentan los tesoros; en juegos de equipos, 40 a CADA UNO de los que ganan y 10 a cada uno de los otros) ·
  tren `[50]` = lo que juntó, máximo 50 por partida (alguien normal junta 24–50; sin tope, uno muy bueno más de 200) · cofres `[10, 50]` = 10 por
  cofre, máximo 50. Lo guardado sin `v: 2` son los valores de antes y no cuenta. **Al instante al terminar, sin reclamar** (`payPlays`, una vez
  por partida). Las fichas que da el dueño pagan igual que las compradas; juegos rápidos sin ficha, desempates, links y mesas de prueba no (`givesBerries`).
- **Links sin usuario** (Studio → Juegos → Juegos → el juego → **Links**, `createGameLinks` / `gameLinks`): solo juegos de una persona (cofres, tren). Cada link
  = una partida `source: "link"` a nombre de un cliente SIN cuentas (nombre escrito o «Invitado»; no sale en Clientes: `identities: { some: {} }`)
  y lleva directo al juego (`playHref`). Sirve una vez, cuenta en la tabla del live, **no da Berries ni juega por carta física** (cualquiera
  puede tener el link). Cancelar = `op: link_cancel`.

### 🚀 Que los juegos siempre abran, y rápido (dueño 2027-01-01)

- **Se edita `public/juegos/`; en producción sale `public/juegos-listos/`** (no va en git), que arma `scripts/juegos-build.mjs` dentro de `npm run build`: código junto y compacto, modelos redondeados a lo que se alcanza a ver
  (pesan ~35 % menos comprimidos, se ven igual) y cada archivo con su huella en el nombre. Así el teléfono lo guarda y no lo vuelve a pedir; si cambia, es otro archivo. Un `rewrite` de `next.config.mjs` manda
  `/juegos/<juego>/index.html` ahí: los links son los mismos. En `next dev`, o si no se armó, se sirve `public/juegos/` tal cual.
- **La página del juego SIEMPRE se pide primero a la web**: dice qué versión toca, y el teléfono y la sala deben traer las mismas reglas. La guardada solo sale sin internet (`juegos-paginas` en el service worker).
- **Nada de otros sitios**: three.js (`motor/three/`) y las letras (`motor/fuentes/`) son de Ohara. Antes, si jsDelivr fallaba no abría ningún juego.
- **Si algo no baja, se intenta otra vez solo**: `motor/carga.js` (`insiste` = cada modelo hasta 5 veces; `noCargo` = el `catch` del arranque) y `motor/arranque.js` (corre aunque lo demás falle: abre la página de nuevo hasta 3
  veces, espera a que regrese el internet, avisa «Tu internet va lento…» a los 20 s sin avanzar y deja «Volver a intentar»; también si el teléfono le quita el 3D al juego a media partida).
- En /juegos se va bajando por detrás el juego de su mesa o el que le sigue (`envivo/calienta.ts`), menos a quien pidió ahorrar datos.
- **Un juego nuevo**: copiar el `<head>` de otro (`fuentes.css`, `arranque.js` y el `importmap` local), `noCargo` en su `catch`, `archivo("x.glb")` + `insiste` para sus modelos e imágenes, y `node scripts/juegos-portadas.mjs`, que hace
  `portada-chica.webp` (la que va en `GAMES`; donde se ve grande, `coverSet`).

### 🛋️ La Sala: fichas, fila y mesas (dueño 2026-12-27, «todo muy fácil de usar, porque estaré en stream»)

- **Fichas** (`lib/chests/fichas.ts`; por dentro un `ChestPlay` `READY`): 1 por sobre, sola, con cada compra («(3 Sobres)» = 3, `playsPerUnit`). Sirven para
  cualquier juego, **despachar la orden NO las gasta** (solo empezar a jugar), se guardan para otros lives y **vencen a los 30 días** (`FICHA_DAYS`). Compra
  cancelada = se van (`voidCancelledPlays`). Solo compras desde `FICHAS_SINCE`.
- **Cuántas fichas da cada producto = una lista fija** (dueño 2026-12-31; `lib/chests/fichas-productos.json`, la lee `fichaProducts.ts`, puro): «Ficha de Juego» da 1, 5 o 10 según la opción. Palmstreet no
  manda el nombre de la opción, pero cada una tiene su propio `productId`: con ese se sabe (si es nuevo, por el precio). Lo que no está en la lista sigue la regla de antes: los que dicen «sobre» o «ficha»
  (nunca Mystery Pack). Lo que el dueño prende o apaga en Personas → «Qué da ficha» manda. **Al cambiar la lista, mover `desde`** a la fecha del cambio: si no, a lo ya comprado se le
  completan las fichas nuevas.
- **Quien gana su mesa conserva su ficha** (dueño 2026-12-31; `keepFichas`, al terminar en `finishTable`): su partida queda como siempre y se le hace otra ficha igual (`gano:<partida>`: misma compra y mismo
  vencimiento; si la compra se cancela, también se va). En los de equipos, todos los que ganaron. No aplica al dueño, a los regalos, a los de una persona ni a quien jugó solo.
- **Una ficha = una partida, siempre** (dueño 2026-12-28: «si la ficha se gastó, que no aparezca en la siguiente mesa… si mando a alguien sin ficha debería de obtenerla»), también
  para quien pone a mano: si no tiene, al ponerlo se le da UNA ficha de verdad (`giveByHand`, da Berries); al jugarla sale de las mesas y, si le queda otra, vuelve en
  su orden, sin quedar fijo. Quitarlo antes (✕ o «Deshacer») se la lleva (`takeByHand`). Con una sola ficha no puede estar en dos mesas: ponerlo en otra lo pasa.
- **Dar fichas** (dueño 2026-12-29: «poder agregar fichas a cualquier usuario y la conserve»; botón en Sala → «Fila de juegos», `GiveDrawer`): a una o varias personas, 1 · 2 · 3 · 5 · 10 a
  cada quien, aunque nunca hayan comprado ni estén adentro. Son suyas 30 días y sacarlas de una mesa o cerrar la sala NO se las quita (la que se da al ponerlo en una mesa sí se va: `mano:`).
  «Deshacer» = `ficha_take { ids }` (`takeBackFichas`: también si la sala ya los sentó; la que ya se está jugando no).
- **Dos filas**: Despacho (la de siempre) y la de juegos (`salaLine` en `lib/chests/sala.ts`): quien tiene fichas, en el mismo orden (Rey → Yonko → VIP →
  quien compró primero, o donde lo acomodaste); quien ya jugó hoy va detrás, y con varias fichas = una vez y otra después de los demás. Lo que mueva la fila
  de compras debe llamar a `queueChanged`.
- **Entrar** (`lib/chests/door.ts`, `POST /api/juegos/yo`, `NameEntry`): `oharatcg.com/jugar` → su usuario de Palmstreet → «¿Eres tú?» con su foto → adentro;
  el teléfono lo recuerda para siempre (`GameDoor`). Con su cuenta vinculada, ni eso. **Sin códigos y sin mandarle mensajes a nadie.** Si alguien entró con
  tu nombre, la página da un número y escribes «!jugar 4821» en Palmstreet: entras tú y el otro se sale. Los Berries siempre son de la cuenta que compró.
  **El nombre no tiene que ser exacto** (dueño 2026-12-27, caso «neto_97» = neto97; 1 de cada 4 usuarios trae signos): da igual @, mayúsculas, `_`, puntos o
  espacios (`foldName`), y desde 3 letras salen hasta 5 opciones con su foto (`suggestPlayers`, también con una letra mal). Sirve un nombre que tuvo antes
  («Antes @x»; también los de quien nunca ha escrito, `heardNames`) y, escribiéndolo completo, quien apenas entró al live (`accountOfName`; su ficha se crea
  al decir «Sí, soy yo»). Si es de varios: quien se llama así HOY, luego igual letra por letra, luego quien tiene ficha.
- **Las mesas se llenan con quien YA está adentro** (`repartir` en `lib/chests/reparto.ts`, puro): quien no ha llegado no detiene a nadie y conserva su lugar;
  si llega antes de «Empezar» recupera su asiento y el último pasa a la siguiente mesa. Nadie está amarrado a una mesa: si alguien se adelanta, todos se
  recorren. A quien pusiste a mano nadie lo mueve (`fixed`); a quien quitaste, pasa a la que sigue (`out`). Quién está adentro lo sabe el worker (`Lobby`):
  25 s sin señal = «se salió», 3 min más se le guarda su lugar.
- **Nadie entra solo al juego al llegar a /juegos** (dueño 2027-01-01: «quiero un botón muy llamativo al inicio indicando que estás en una mesa y puedas entrar y salir mientras no empiece… no me gusta que no pueda entrar a la sección y ver cosas»): sale
  `TableCard` hasta arriba (también en Ranking) con «Entrar a la mesa», y adentro del juego «Salir» mientras espera (`GameFrame waiting`). Viendo la página **su lugar ya cuenta como adentro** (`useSeat` en `useSala.ts`: abre la misma conexión que abriría el juego), así que el
  dueño puede empezar sin que nadie toque nada, y **al empezar se les abre solo** (una vez: si se sale jugando o llega ya empezada, le queda «Seguir jugando»). Mientras espera, el juego se va bajando por detrás (`envivo/calienta.ts`).
- **Muchas mesas listas desde antes** (`lib/chests/plan.ts`, `ChestGameSettings.sala`): juego + cuántas personas + dificultad. Solo la primera es una
  `GameTable` `WAITING`; las demás se calculan. La lista se repite y se queda para otro live. **Se juega UNA a la vez** (para el stream); ↑ = esa sigue.
- **Manejar las mesas** (dueño 2026-12-27: «mover personas de lobby en lobby, eliminar gente… una forma sencilla»; `SalaPanel`, `MesaDrawer`,
  `PersonDrawer`; todas las mesas con la misma forma y lo que se hace con la gente = `components/juegos/studio/spots.ts`). Igual en la que se llena, las que
  siguen y los juegos rápidos; ya empezada, no. Cada cosa avisa con «Deshacer» (el aviso FLOTA: si empuja la página, el siguiente toque cae en otro botón).
  - **Quitar una mesa** (dueño 2026-12-29: «creo que no tengo botón para eliminar una mesa»): «Quitar mesa» en la de ahorita y «Quitar» en cada una de «Siguen», a la vista y con «Deshacer» (`moves(sala).drop`, lo mismo
    que en «Cambiar»). Sale de la lista: ya no se repite y nadie pierde su ficha. «Saltar mesa» solo la manda al final. En una columna angosta los botones de cada mesa van debajo del nombre.
  - **Gente**: ✕ = sale de ESA mesa · «Agregar» = sentar a cualquiera; si no tiene fichas, se le da 1 · **arrastrar** = pasarla a otra mesa; encima de
    alguien = cambian de lugar; a la fila = quitarla. Tocándola: elegir mesa (llena → «¿Con quién cambia de lugar?») o «Dejar en espera».
  - **La fila es de quien compró en ESTE live; lo de otros lives está «En espera» solo** (dueño 2027-01-01: «las fichas compradas en otros lives se mantienen en espera para saber cuáles se compraron este live»;
    `lib/chests/night.ts`, puro). Es por ficha, no por persona: con 2 de ayer y 1 de hoy, en la fila (y en el stream) sale ×1 y abajo, en «En espera», «2 fichas · de otro live». Se gastan primero las de hoy. Si se cae el
    live y vuelve en menos de 1 h, es el mismo. Las que da el dueño o se ganan en un sorteo cuentan como de hoy desde que acabó el live anterior. Nadie pierde nada: valen sus 30 días.
  - **El ojo de cada renglón** (`Sala.rest` = los cerró él, `Sala.awake` = abrió las de otros lives, `op: rest { on, old }`): en «En espera», abrirlo = usar también esas; en la fila, cerrarlo = todas
    sus fichas en espera, también las de hoy. En espera no salen en el stream ni las toma una mesa, salvo que él ponga a esa persona a mano. Vale para ese live (`Sala.night`): en el que sigue todo vuelve a empezar solo.
  - **El dueño se mete a CUALQUIER mesa** (dueño 2026-12-30: «quiero yo también poder jugar… no me cuenta, pero sí me cuenta para récords y partidas… a cualquier juego»): un botón en la mesa de ahorita, en cada una de
    «Siguen» (junto a «Agregar») y en «Cambiar»: «Yo también juego» · «Lo juego yo» (tren y cofres) · «Yo soy Imu» / «Jugar contra Imu» (`waysIn` de `spots.ts` → `op: quick_me` → `hostIn` de `sala.ts`). Sin ficha, sin Berries y sin
    premio, las veces que quiera; su partida SÍ cuenta en Ganadores, Récords y Partidas. La fila llena los demás lugares; si todos los puso él a mano, se hace un lugar más o avisa que quite a alguien.
    - Se guarda en la mesa (`own.yo` = su cliente) y vale para ESA vuelta, como quien se pone a mano; en los de uno contra todos se queda para siempre (`nextLap` de `plan.ts`). Cambiar de juego no lo saca.
    - **«Yo también juego» en toda la Sala** (dueño 2026-12-31; interruptor debajo de la mesa de ahorita, `op: sala_me` → `hostAlways`, `Sala.yo`): toma un lugar en la que se llena, en las que siguen y en las
      que se agreguen, vuelta tras vuelta, hasta que lo apague (`withMe`). La ✕ lo saca solo de esa. En los de uno contra todos entra de jefe. En los de una persona no entra: nadie más podría jugarlos.
    - Los de una persona no tienen sala: «Empezar y jugar» empieza la mesa y luego abre su partida (`useHostGame`).
  - **«Cambiar»** = quién juega, juego, para cuántos, «Los llena la fila | Solo entra quien yo ponga», premio y todas las reglas del juego. Un premio puesto en una que todavía no se llena queda apartado (`HELD` sin `tableId`).
  - **Las reglas que cambia cualquier admin quedan guardadas para siempre y para todos** (dueño 2026-12-31: «cualquier admin que modifique las opciones en juego se quedan guardadas como se quedaron»): da igual si las cambia en Reglas, en «Cambiar» una mesa o
    en Juego rápido, aunque al final no se juegue. Son UNA sola por juego (dificultad, rondas…, Kamikaze, Maldad, acostado, «Empieza sola», Berries): dos mesas del mismo juego ya no pueden tener reglas distintas.
    - `useRules` (`components/juegos/studio/useRules.ts`, al instante y en orden) → `op: rules_set` → `saveRules` / `changeSettings` (`lib/chests/index.ts`, con candado: dos admins a la vez no se pisan; cada pantalla manda solo lo que cambió). Al guardar se limpian las reglas propias que esas mesas traían de antes y se
      actualiza la que está esperando; una ya empezada no cambia.
    - «Empieza sola» también es por juego (`options.autos`; si falta, el general de antes). NO se guardan: quién juega, para cuántos, premio y «Gasta su ficha».
    - **/juegos va aparte** (Invitar a jugar y contra la computadora): empieza con lo guardado y lo que se cambie ahí es solo de esa partida.
- **Juego rápido** (`quickGame`, `QuickDrawer`): fuera de la lista y sin mover a nadie más. Primero el juego (portadas, por cuántas personas) y luego, a un lado «¿Quién juega?» y al otro «Cómo se
  juega». «Tú eliges» (a quien no tenga ficha se le da 1; si se cancela, se va: `dropGiven`) o «Los primeros que toquen» («¿Quién juega?» sale en el stream y en los teléfonos de quien está en la sala sin mesa;
  solo entra quien tenga ficha). Gasta ficha y da Berries; apagando «Gasta su ficha» es regalo: conserva su ficha y su lugar, sin Berries, y sirve para quien no tiene fichas.
  - **Todas las opciones de cada juego** (dueño 2026-12-29: «falta poner todas las opciones»): dificultad, rondas, Kamikaze, Maldad, «Empieza sola», Berries y premio. Quedan guardadas para siempre (arriba), menos el premio. Son las mismas de «Cambiar»
    una mesa: una sola pieza, `components/juegos/studio/MesaRules.tsx`. Una opción nueva se agrega ahí.
  - **«Yo también juego»** (dueño 2026-12-29: «quiero jugar, inclusive los 1 vs 1»; en el tren y los cofres dice «Lo juego yo»; igual en las mesas de la lista, arriba): al armarlo o después, en «Cambiar mesa» (`quick_me`; si está lleno y el juego acepta a uno más, se le hace lugar). Su
    lugar lleva `host`: sin ficha, sin Berries y sin premio (si gana, el premio regresa a Premios; en parejas es de su compañero). «Empezar y jugar» abre su juego ahí mismo en Studio y la partida arranca cuando ya
    cargó (`useHostGame`); si lo cierra, «Volver a mi juego». También puede jugar desde su teléfono en /juegos, con su cuenta. El podio no le pone nada (`sinHost` en `public/juegos/motor/sala.js`; en los de equipos, `corte.js` y `futbol.js`).
  - «Empieza sola» en un juego rápido espera a que se llene; en las demás mesas, desde el mínimo (`whenFull`).
- **Sala privada: «Invitar a jugar»** (dueño 2026-12-27: «invitar a uno de mis seguidores… aunque no exista el live… que no tenga que ver con las monedas»; en /juegos,
  solo ADMIN: `components/juegos/invita/`, `lib/chests/invita.ts`, `POST /api/admin/juegos/invita` `op: set | start | pause | close`). Busca a cualquiera (`useFindPeople`),
  elige juego y dificultad, y juega él también o solo mira. **Sin live, sin fichas, sin Berries**, ni en las tablas.
  - **Un solo link para todos** (dueño 2026-12-31: «que sea un solo link… y ahí mismo escriba su nombre», para jugar con quien no está en Palmstreet; `lib/chests/link.ts`, `LinkShare`, `LinkRoomCard`): la sala se
    hace sin escoger a nadie y trae «Copiar link» y su QR (`/juegos?sala=<link>`, guardado en `own.link`). Cada quien lo abre, escribe su nombre y queda sentado; su juego se abre solo.
    - Es el mismo en «Otra vez», «Otro juego» y después de «Terminar». Deja de servir con «Cancelar sala» o al cerrarla (`mesaId` null). Si ya empezaron o está llena, espera en esa página y entra solo en la que sigue (o puede
      «Ver la partida»). Si los lugares los tienen computadoras, toma el de una.
    - Quien entra así es un `Customer` SIN cuentas (`who.guest`): no sale en Clientes, buscadores ni en el ranking público. Si ese teléfono ya es alguien (su cuenta o su usuario), entra como esa persona. Con el nombre de
      alguien que tiene lugar y no está adentro, es esa persona; si sí está, queda «Beto 2».
    - A quien el admin quita (✕) no vuelve a entrar con el link (`skipped`, pasa de una partida a otra) hasta que lo invite o haga otra sala. Varios entran a la vez sin perderse: `setGuestRoom` reintenta, y `seen` =
      a quiénes veía el admin al tocar (quien llegó mientras tanto se queda).
    - **«Copiar link» y «QR» siempre a la vista** mientras haya sala (dueño 2027-01-01: «siempre quiero el botón… en todo momento», celular y computadora; `LinkShare.tsx`): en la tarjeta (también ya terminada) · al bajar o en
      Ranking, flotando (`LinkDock`, solo si los de la tarjeta no se ven) · dentro del juego, en su barra de arriba o en la del live (`GameFrame link`), nunca encima del juego. El QR sale en grande (`QrDialog`). Solo lo ve quien
      hizo la sala.
    - «Empieza sola» espera a que se llene en cuanto alguien entra con el link.
  - **También de 1 persona** (dueño 2026-12-29: «poder crear de 1 persona aunque yo no juegue»): «Para 1 persona» = el tren y los cofres, juega solo el invitado; van primero en la
    lista y «Yo también juego» se quita. Estar en /juegos ya es «Listo» y al tocar «Empezar» se le abre solo. No tienen sala en Cloudflare: la partida es su `ChestPlay`
    (`watchHref` para verla), no se pausa y el tren no da carta física. Los de mesa siguen pidiendo 2 (La plaga, 4), contando computadoras.
  - **Todas las reglas de cada juego** (dueño 2026-12-29: «falta poner todas las opciones de los juegos»; `GameRules` en `components/juegos/GameRules.tsx`, también en las tarjetas
    «Jugar contra la computadora»): dificultad, rondas / cartas / corazones (`countsOf` de `rules.ts`, la MISMA cuenta que usa Studio), cómo se maneja el tren, Kamikaze y su segundo,
    Maldad y «Empieza sola» (si él no juega). Empiezan como están en Juegos → Reglas y NO las cambian (son juegos privados): van en `own` de esa sala y se quedan en «Otra vez». Una regla nueva de un juego se agrega en
    `COUNTS` / `MesaOwn` y sale sola en los tres lugares; para que Studio la guarde, también en `saveChestSettings` (`lib/chests/index.ts`), que va juego por juego.
  - **Computadoras** (dueño 2026-12-29: «poder poner computadoras o cuántas puedan entrar»): de ninguna a todos los lugares libres, en los juegos de mesa. Basta UNA persona: también él solo
    contra ellas. Se eligen al hacer la sala o en la tarjeta («Poner una computadora», ✕). Son un lugar de la mesa con `bot: true`, sin cliente ni partida (nada de fichas, récords ni
    Clientes; se llaman «Compu 1», «Compu 2»…). Juegan DENTRO de la sala de Cloudflare (`cloudflare-juegos/src/computadoras.ts`, cada 16 ms) con las mismas jugadas que un teléfono; siguen
    después de una pausa o de que la sala se reinicie. Sin ninguna persona adentro no empieza. Las mesas del live no llevan computadoras.
    En los juegos de uno contra todos, **la computadora puede ser el jefe** («¿Quién es Kizaru?» → «La computadora», `boss: "compu"`): él y sus invitados corren contra ella, y «Otra vez» se acuerda.
  - **Una sola forma de jugar solas**: cada `<juego>-bot.js` exporta `crearBots(lugares)` (`motor/computadora.js`) y la usan la sala y la prueba (`#prueba=1`). Todas juntas:
    `node cloudflare-juegos/prueba-computadoras.mjs [juego] [partidas]`.
  - Quien solo mira la ve con su barra «Viendo la partida · Salir» (`GameFrame watching`), nunca encima del juego.
  - Es una `GameTable` con `mode: "invita"` (`GUEST_MODE`) y `mesaId: "u:<userId>"` (de qué admin es; una por admin). **Toda consulta de mesas del live usa `STREAM_TABLES`**, que la
    deja fuera: no ocupa «una a la vez», la Sala no la ve y cerrar la Sala no la toca.
  - Al invitado le sale en /juegos como cualquier mesa (`TableCard`) y al empezar se le abre solo («Ohara te invitó a jugar» + push si tiene): con su cuenta, aunque NO haya vinculado Palmstreet, o escribiendo su usuario
    (`guestOfName`: también TikTok o el nombre con el que lo ve el admin). Sin live nadie pide «!jugar» (no hay chat). Quien no tiene usuario sale con nombre corto («Ana P.»).
  - **«Mostrar en OBS»** (dueño 2026-12-27; en la tarjeta de la sala, apagado al hacerla): la partida sale en el stream igual que una mesa normal, desde la entrada hasta el podio
    (`own.obs`, `OBS_GUESTS`, `guestOnObs` en `lib/chests/obs.ts`); se prende también a media partida, se queda prendido en «Otra vez» y vale aunque «Sale sola» esté apagado. Si ya hay
    otro juego en pantalla, espera a que termine; «Quitar» en Studio lo apaga.
  - Empieza con quien ya esté adentro. Se olvida sola a las 12 h (`GUEST_MS`); si Cloudflare la olvidó antes, se vuelve a armar (`keepRoom`, `tidy`).
- **«Sala en el stream»** (dueño 2026-12-28: «quiénes están conectados, quiénes faltan… para que el stream sepa»): botón junto a «Juego rápido» en la Sala y
  renglón «Sala de juegos» de «En OBS». Escena `gameroom` (`scenes/SalaRoom.tsx`, en la zona segura; lo demás del HUD se esconde): la mesa que sigue con quién
  está Adentro / Falta / Se salió, quién espera adentro y quién tiene ficha y no ha entrado (primero los de este live; si no caben, van pasando). Se
  esconde sola con una partida en pantalla y regresa al terminar; se quita al cerrar la sala. Nunca salen las salas privadas ni quien está en espera.
  `syncRoom` la pone al día y solo escribe si cambió. Lo del overlay va UNO POR UNO (`onStream`): dos cambios a la vez se borran.
- **Resultados en el stream** (dueño 2026-12-29: «una forma de poner rápido los resultados de la mesa de ese día»; `lib/chests/results.ts`, escena `gameresults` = `scenes/GameResults.tsx`): botón «Resultados de hoy» de la
  Sala → cada mesa que ya terminó en ese live, con «Mostrar» (una sola: todos sus lugares) o «Poner todos en el stream» (quién ganó cada una, de 5 en 5). La que acaba de terminar trae «Poner en el stream» en su tarjeta
  dorada, y en «En OBS» está «Resultados de los juegos». Se quita solo al empezar otra mesa y al terminar el live; con una partida en pantalla espera a que acabe; va por encima de «Sala en el stream», que regresa al
  quitarlo. Sin salas privadas, de prueba, Berries ni dinero.
- **`syncSala` pone todo al día** (compras, worker, cada cosa que hace el dueño y su pantalla): mesa, gente, teléfonos (`pingLobby`) y OBS (`syncObs`: sale
  al empezar y se quita al terminar). Al terminar el live se cierra sola; quien esperaba conserva su ficha.
- **En Studio**: En vivo → columna **Sala**, junto a Despacho (`SalaPanel`, `SalaStrip`; en celular, otra pestaña) y Studio → **Juegos** con 6 pestañas: **Sala** (lo
  mismo en grande) · **Juegos** (`/studio/juegos/todos?juego=&ver=`: cada juego con Reglas, Resultados, Premios, En el stream, Probar con teléfonos o Links) ·
  **Torneos** (abajo) ·
  **Personas** (fichas, vencimiento, qué pasó con cada una, − / +) · **Ranking** (abajo) · **Sacrificios** (el récord). Tocar a alguien = `PersonDrawer`: juego rápido, cambiarlo o quitarlo de su mesa.
- API: `GET/POST /api/admin/juegos` (la lista de `op` está en su encabezado). Público: `/api/juegos/yo` (yo y mi mesa), `/api/juegos/abierto` (CDN 15 s).
- **«Juegos» siempre a la vista** (dueño 2026-12-27: mucha gente entra por los juegos; `components/oh/shell/GameButton.tsx`): botón dorado en la barra de
  escritorio y pestaña dorada al CENTRO en celular (Cartas · Carpetas · Juegos · Proxies · Más; la Tienda, en celular, es lo primero de «Más»). Ahí
  mismo salen la sala abierta (punto verde; sin cuenta, cuántas fichas tiene) y «¡Te toca!» (brilla y lleva a /juegos; ya jugándose dice «Seguir» y va directo a su juego). En celular está además SIEMPRE arriba, con o sin cuenta (`GamesTopButton`; el dueño lo pidió).
- **En la barra de arriba, siempre** (dueño 2026-12-31; `components/oh/shell/Wallet.tsx`): con sesión, sus **Berries** (disponibles, el mismo saldo de /perfil; sin
  decir cuánto valen en pesos) y sus **fichas** (`balance` y `fichas` de `/api/perfil/pendientes`; con la sala abierta, las de la sala), también en cero. En
  computadora, dos botones (→ /perfil · → /juegos); en celular y tablet, uno sobre otro en un botón → /perfil. Y con o sin cuenta, junto a «Juegos», el botón verde de
  **WhatsApp** = soporte, abre el grupo de Ohara (`WHATSAPP_GROUP` en `nav.ts`). Para que quepan, el botón del tema ya no sale arriba en celular (está en «Más»).
  Algo nuevo en la barra: revisarla a 320, 360, 390, 768 (con Admin) y 1280 px, también con «¡Te toca!».

### 🏆 Ranking de los juegos (`/juegos?ver=ranking` + Studio → Juegos → Ranking)

Dueño 2026-12-29: «una sección de rankings con el historial de las partidas, de cada sala de cada juego, ranking global de cada juego, récords». No es
el ranking de compras (Rey / Yonko): aquí se cuenta lo que se JUEGA.

- **Es una pestaña de /juegos, nunca otra página**: tener /juegos abierta es estar en la Sala. Viendo el ranking, su mesa se abre igual.
  `?ver=ranking&juego=domino&parte=records` se puede compartir; `/juegos/ranking` redirige ahí.
- **Ganadores · Récords · Sacrificios · Partidas**, de un juego o de todos, desde siempre / esta semana (lunes, hora de la tienda) / último live. Tocar a
  alguien = su ficha (juego por juego, a quien más le gana, quien más le gana, a quién se llevó, quién se lo llevó, sus partidas).
- **Cómo se ve** (dueño 2026-12-29: «mucho más hermoso, profesional»): se elige el juego por su portada; lo principal va en una tarjeta azul marino con la imagen a un lado
  (`Stage`): el podio con sus escalones (oro, plata, bronce; empatados = la misma altura) y debajo la tabla. A quien ya entró se le dice cuánto le falta para el
  que sigue. Los nombres largos se parten en «_» o «.», nunca a media palabra (`At`). Piezas en `components/juegos/ranking/parts.tsx`.
- **Sacrificios** (dueño 2026-12-29: «quién más ha sacrificado, a quién han sacrificado y quién a quién»): el más kamikaze, a quien más se llevan, las dos listas y
  cada pareja con sus veces (`boomsOf`). Se guardan desde el 28 dic 2026 a las 11:35 pm (hora de la tienda); los de salas privadas no cuentan. Los juegos sin Kamikaze no traen
  esa pestaña (`hasKamikaze`). La imagen es una escena real del juego (`public/juegos/motor/sacrificio.webp`).
- **Cómo se ordena** (`lib/chests/ranking.ts`, puro): los de mesa por partidas GANADAS (luego, quien necesitó menos); una mesa con una sola persona no
  cuenta; en los de parejas ganan los dos. Tren y cofres, por su mejor marca. «Mejor marca» solo donde el marcador dice qué tan bien jugaste
  (`hasMark`): los que son a tantas rondas siempre acaban en 2 o 3 y ahí el récord es la racha. **Un juego nuevo con puntos se agrega a `MARKS`.**
- **Qué no cuenta**: mesas de prueba, links, desempates, compras canceladas, marcas del tren de antes (`setup.v` < 4) y lo que quitó el dueño. Las salas
  privadas («Invitar a jugar») solo se ven en Studio.
- **Público: solo el @ de Palmstreet y su foto** (nunca la de Google), sin Berries, dinero ni ids. Con `!olvidame` o sin cuenta de Palmstreet no sale en las tablas
  y en el historial dice «Alguien». El dueño compite como cualquiera, también con la cuenta de la tienda (dueño 2026-12-30: «sí me cuenta para récords»).
- **Studio** enseña a todos, live por live. «Quitar del ranking» (✕ en cada partida, con Deshacer; `rank_out` → `ChestPlay.unrankedAt`) solo deja de contar: no
  quita Berries ni premios. En Dominó, una marca rara dice «Revisa cómo tocó».
- La dificultad se anota al empezar (`beginTable` → `GameTable.level`); las partidas de antes del 29 dic pueden no traerla.
- `lib/chests/rankingServer.ts`: UNA lectura de todas las partidas guardada 20 s (3 s en Studio), y el CDN contesta `GET /api/juegos/ranking`.

### 🏆 Torneos (Studio → Juegos → Torneos + `/juegos?ver=bracket`)

Dueño 2027-01-01: «crear torneos de N jugadores… elegir un stream pasado o actual y crear un bracket con las fichas que se compraron en ese stream… agregar
gente extra… 1 vs 1, todos contra todos de 4 u 8… un juego, al azar o los que yo elija… súper customizable… justo para un torneo real y competitivo».

- **Armarlo** (`components/juegos/studio/torneo/`): se escoge el live (sale quién compró fichas ahí; un live que se cayó y volvió cuenta como uno) o ninguno, «Agregar» a cualquiera y «Yo también
  juego». Todo se guarda solo y la llave se vuelve a armar al momento; tocar a dos personas las cambia de lugar, tocar una partida escoge su juego.
- **Todos empiezan igual** (dueño 2027-01-01, con 40 personas en 1 contra 1, 24 pasaban directo a la segunda ronda: «todos debería de empezar igual» y «tú siempre busca la manera más justa… tomando en cuenta el número de
  integrantes»): **«Más justa»** (`config.fair`, prendida; `fairRounds`) prueba todas las formas de llegar a una final con esa gente y ese juego y se queda con la más pareja: nadie pasa sin jugar y los grupos son iguales;
  luego, que pase como la mitad y que no sean demasiadas partidas. «Cómo es» lo dice ronda por ronda (`Plan`, `fairText`).
  - En 1 contra 1 con número impar alguien tiene que pasar directo: uno por ronda como mucho, **nunca la misma persona dos veces** (`assemble`, `gather`) y, en la primera, nunca alguien sin partidas si hay quien sí tiene. NO volver a la
    llave clásica que los adelanta a todos al principio.
- **Sacar a quien no llegó** (`Roster.tsx`, solo antes de empezar): punto verde = tiene abierto /juegos; «No han entrado» → «Sacar a los N que faltan»; «Sacar» en cada quien. La llave se rehace al instante en la pantalla y en el servidor con la
  MISMA función (`remake`); «Deshacer» 10 s (regresa a todos los que se sacaron seguidos) y «Sacaste a N» con «Regresar» (`config.out`). El aviso flota: si empuja la lista, el siguiente toque saca a otra persona.
- **Pasar lista: «!torneo»** (dueño 2027-01-01: «se pondrá verde para indicar que sí está la persona… ya con los verdes hacer el verdadero bracket»; `TorneoConfig.roll`, `checkIn` / `callRoll` / `keepHere`): «Pasar lista» pone en el
  stream «Escribe !torneo» con quién ya está y quién falta. Quien lo escribe (Palmstreet o TikTok) o tiene abierto /juegos queda en verde; «Armar con los N que están» saca a los demás y rehace la llave. Cuenta hasta que empieza el
  torneo, aunque se quite del stream. Quien escribe sin estar en la lista sale en «Quieren entrar». Una lista a la vez; los mensajes de antes no cuentan.
  - **Torneo abierto** (mismo día: «crear un torneo de 0… la gente que escriba !torneo y tenga ficha entrará»; `walkIn`, botón «Torneo abierto»): empieza vacío y, mientras se pasa lista, quien escriba y tenga una ficha libre entra
    solo. Sin ficha queda aparte y entra al comprarla (al leer Studio o si vuelve a escribir). A quien el dueño sacó no regresa solo. También se prende en uno armado con un live.
- **A quién le toca, en el stream** (mismo día: «que salga en pantalla las personas que pelearán y tienen que entrar a la sala»): sale solo al empezar y entre partidas, con «Ya entró» / «Falta»; se quita al empezar la partida
  (interruptor `stream`). En Studio, «¿No llega alguien? Elige quién gana» decide a dos toques, con cuánto llevan esperando (`since`).
  - La lista y esto NO son escenas guardadas: `torneoOnStream` (`lib/chests/torneo/envivo.ts`) los arma al leer el overlay (`state.torneo`, `scenes/Torneo.tsx`), para que dos cambios a la vez no se borren. Con la llave también puesta, se turnan.
- **Opciones** (`TorneoConfig` en `lib/chests/torneo/bracket.ts`): Más justa, 1 contra 1, o grupos de 3 a 8 y cuántos pasan · a cuántas partidas es cada llave y la final (en grupos los puntos se suman) · tercer lugar · un juego, al azar
  (de todos o de los que escoja; el mismo para la ronda o no) o a mano por partida · cómo se acomodan (Por nivel · Al azar · A mano) · «Sin Kamikaze ni Maldad» · gasta ficha · «Llamar sola a la que sigue» · Berries del
  1.º al 4.º y premios.
- **Justo** (`bracket.ts`, puro): los mejores van en lados opuestos y solo se topan al final; los grupos salen parejos (serpentina) y quienes venían juntos se reparten. «Por nivel»
  = `nivel.ts` (tipo Elo, con las partidas ya jugadas). El sorteo no usa Big Mom ni el ocho loco (mucha suerte) ni el póker (muy largo) salvo que el dueño los marque (`NOT_DRAWN`). Empate en una serie = otra partida, o decide el dueño.
- **En equipos: 2 contra 2, 3 contra 3 o 4 contra 4** (dueño 2027-01-02, con 30 personas en La cuerda: «ponmelo de 4vs4 directo»; «Cómo es» → «Equipos», `TorneoConfig.team`, 0 = sin equipos): solo con los juegos de equipos donde quepan
  (`fits(game, 2, team)`). Los equipos son FIJOS: el que gana pasa completo. 30 personas = 8 equipos (6 de 4 y 2 de 3) y 8 partidas con el tercer lugar; se llevan una persona como mucho y «Por nivel» reparte a los mejores en equipos distintos.
  - En la llave cada equipo es UNA entrada con número negativo (−3 = Equipo 3) y quién va en cuál lo dice `team` de cada persona: siempre `unitOf` / `membersOf`, nunca buscar a alguien por el `id` del lugar. Tocar a dos personas las cambia de equipo.
  - `teamPlaces` dice qué equipo ganó por cómo quedó la mayoría de los suyos: si llegan muy pocos de un lado, el juego pasa a alguien al otro. En una serie cambian de lado cada partida (`teamSeat`).
  - Se puede cambiar a alguien aunque su equipo ya haya jugado. Las Berries del lugar son para CADA persona del equipo; una carta es de una sola (la segunda de ese lugar, de otra persona).
- **Cada partida es una mesa normal de la Sala** (`GameTable` con `mesaId: "torneo:<id>:<partida>"`, `own.torneo`): «¡Te toca!», sus teléfonos, OBS, ranking y «Empezar» funcionan igual, sin tocar Cloudflare. Al terminar,
  `tickTorneos` (`index.ts`; lo llaman el aviso de la sala y el panel) apunta cómo quedó, pasa a quien ganó y llama a la que sigue. La fila no sienta en su mesa a quien ya llamaron aquí (`places` en `sala.ts`).
- **Una ficha por persona para TODO el torneo** (a quien tenga; primero las de ese live): queda usada con `setup.torneo`; cancelar el torneo la regresa. Berries y premios se dan una sola vez, al terminar
  (`torneo:<id>:<cliente>`); el dueño no gana nada.
- **Cambiar la llave a medio torneo** (dueño 2027-01-02: «agregar más jugadores para rehacer el bracket… cambiar si lo quiero de 1vs1, 2vs2, 4vs4 en todo momento… y que se actualice en la página»; botón «Cambiar la llave», `Reshape.tsx` →
  `op: reshape`): 1 contra 1, equipos o todos contra todos, juego, a cuántas partidas, sacar, agregar y «Que regrese» quien ya perdió. Se ve antes de usarla y se puede ir armando mientras se juega una partida.
  - El torneo NO se para (sigue `ACTIVE`): en /juegos y en el stream sale la nueva al momento y llama sola a la primera. Lo ya jugado queda en `config.before` y se ve abajo, en «Lo que ya se jugó» (`Before`).
  - Lo que se vio es lo que queda: Studio manda el orden de la gente y los juegos, y `reshaped` (puro) arma lo mismo en el servidor. `markOf` = si acabó una partida mientras tanto, no la pisa.
  - Solo los nuevos pagan ficha; quien sale sin haber jugado la recupera; cancelar se la regresa a todos, también a quienes perdieron antes del cambio (`everyoneOf`). Una cuenta nueva de «toda la gente del torneo» usa eso, no `players`.
- **Saltar a quien no llega, en círculo** (mismo día: «brincar a los siguientes y así consecutivamente en círculo… porque al final tengo que volver a hacer el enfrentamiento»; «Saltarla por ahora», `op: skip`, `skipped`): le toca a la que sigue de la MISMA ronda
  y al final se regresa a las saltadas, primero la que lleva más esperando (`turnsOf`). La otra ronda nunca empieza con una pendiente, tampoco llamándola a mano. En la última que queda ya no se puede saltar: esperar o decidir quién pasa.
  - «Faltan de Octavos · 5» (`Waiting` en `Running.tsx`): las demás de la ronda con quién falta o «Ya están todos», y «Llamar» para irse directo a cualquiera. En la web y el stream dice «Pendiente», y a esa persona «Tu partida quedó pendiente. No cierres esta página».
- **Si algo sale mal**: tocar la partida: que entre alguien en lugar de otra persona (también con la mesa ya llamada), cambiar el juego, «Decidir quién pasa sin jugarla» y «Repetir la última partida» (mientras la que sigue no se haya jugado). Una partida terminada a la mitad no cuenta.
- **Público** (`/juegos` → Bracket, `components/juegos/torneo/`, `GET /api/juegos/torneos`): el que se está jugando y los pasados con quién ganó. Solo el @ y su foto (mismas reglas que el ranking: `publico.ts`).
  `Bracket.tsx` es UNA pieza para Studio y la web; en celular, ronda por ronda.
- **En el stream**: escena `gamebracket` (`scenes/Bracket.tsx`), la ronda de ahorita; botón en el torneo o «En OBS» → «Bracket del torneo». Se pone al día sola, se esconde con una partida en pantalla y regresa.
- Tabla `GameTournament` (JSON); se lee y se guarda con candado (`data.ts`). Pruebas: `npx tsx scripts/prueba-torneo.ts`. **Antes de subir a producción** hay que crear la tabla (`npm run prisma:push`).

### 📻 El live dentro de los juegos (voz + comentarios)

Dueño 2026-12-26: quien se sale de Palmstreet para jugar «se queda incomunicado»; quiere que **oigan su voz y lean los comentarios** mientras
esperan y mientras juegan. SOLO oír y leer: nadie escribe desde Ohara (decisión suya, «por ahora»). Es su micrófono, no el video ni el audio del live.

- **Qué ve la gente**: en /juegos la tarjeta «Sigue en el live» (`LivePanel`: «Escuchar a Ohara» + comentarios de Palmstreet y TikTok). Durante el live el
  juego abre DENTRO de /juegos (`GameFrame`, iframe a pantalla completa) para que la voz no se corte; el live va en su propia franja arriba (celular,
  tocar = más comentarios) o columna a la derecha (computadora): NUNCA encima del juego. Sin live cada juego sigue siendo su propia página. La voz pide
  un toque (regla de los celulares) y se recuerda (`ohara-vivo-voz`). Código en `components/juegos/envivo/` (`vivo.ts` = conexión única).
- **De dónde sale**: el botón «Voz» de Studio (`useAire`, `components/live-voice/`); con la voz prendida y live al aire sale sola. Ajustes → Voz → «Tu voz
  en los juegos»: «Que me oigan mientras juegan», cuántos la oyen y «Probar sin live» (se oye en `/juegos#vivo`). Manda la pestaña de Studio más nueva.
- **Por dónde viaja**: `cloudflare-juegos/src/vivo.ts` (Durable Object `EnVivo`, `/vivo/ws`): últimos 40 comentarios (45 min) y la señal; el audio va por
  **Cloudflare Realtime (Serverless SFU)**, secretos del worker `REALTIME_APP_ID` y `REALTIME_APP_SECRET` (los pone el dueño; 1,000 GB al mes gratis). Sin
  ellos hay comentarios pero no voz, y Studio dice «Falta conectarla». `ingest.ts` y `tiktok-event` le mandan cada comentario (`pushLiveChat`; nunca comandos
  privados) y al terminar el live se corta todo (`endLiveRoom`).
- **Botón de sonido, igual en todos los juegos** (dueño 2026-12-26: «silenciar la música y silenciar el stream, pero siempre poder ver el chat»;
  `motor/botonera.js`, `botonera({ T, abrir, efectos })`): abre Música · Efectos · Voz de Ohara (esta solo durante el live), cada uno aparte; lo elegido
  vale para todos los juegos (`ohara-juegos-musica`, `ohara-juegos-efectos`). La voz también se calla con los audífonos de la barra del live. **Siempre con música** (dueño 2026-12-27): el sonido se
  prende en la SALA con cualquier toque (`components/juegos/envivo/sonido.ts`) y el juego que se abre adentro usa ese mismo (`contexto()` de `motor/sonido.js`), también
  en iPhone y aunque se abra solo; quien espera sin haber tocado nada ve «Activar el sonido del juego» (`SoundAsk`). El juego nunca pausa ese sonido prestado: al
  cerrarse dejaría mudo al que sigue. Con un link directo suena al primer toque («Toca para oír» junto al botón). Un juego nuevo usa `crearSonido` o `contexto()`, nunca su propio `AudioContext`. Los
  comentarios de la barra NO se pueden quitar (en Marineford sí, dueño 2027-01-02: ver «Cada quien acomoda su pantalla»).
- **En cada juego**: la música pasa por `bajaMusica` (`motor/habla.js`): baja a 22 % mientras él habla, los efectos no. La orilla de arriba es
  `var(--sat, env(safe-area-inset-top))`: la barra del live ya la cuida.

### 🥁 Mesas de 4 en vivo · «Ohara chan dice» (`dice`)

4 personas reales a la vez, cada quien en su teléfono: Ohara chan baila y todos repiten; gana la última en pie. Sin bots ni ropa por ahora
(dueño 2026-12-25: «lo dejamos para después», pero el diseño los contempla): todas son Ohara chan con su color (`SEAT_COLORS`).

- **Dificultad** (dueño 2026-12-25; `DICE_MODES` en `lib/chests/rules.ts`, `ChestGameSettings.options.dice` = `{ mode, lives, auto }`):
  **Fácil** = el MISMO baile, cada ronda le suma un paso · **Difícil** = cada ronda es otro baile, y también crece. Sin límite de rondas.
  Corazones 1–3. Cambiar las reglas con una mesa esperando le aplica; ya empezada, no.
- **El pizarrón** (dueño 2026-12-26: «lo único que falta es el pizarrón, donde se ven los patrones»; `public/juegos/dice/pizarra.js`): cada
  paso que baila se escribe con gis en su color y SE QUEDA; con el patrón completo hay un rato para verlo (`estudio`, barra amarilla), se
  borra y cada quien repite (sus aciertos se van escribiendo); al final sale la respuesta con un círculo rojo en tu error. Largos (`largo`):
  Normal 4, 6, 8… como el original; tope 30 (6 por renglón). Lo demás de los gráficos le encanta: no tocar.
- **Empate** = los últimos caen en la misma ronda → SOLO ellos juegan otra vez desde el principio, con sus corazones, las veces que haga
  falta (`heat`). Siempre hay UN ganador; si en un desempate nadie acierta nada, se decide por pasos y tiempo para que no se quede colgado.
- **Tamaño y lugar en el stream** (`StageView`, `GameBox` `{x,y,width,height}` en el lienzo de 710×1265): arrastrar el recuadro o jalar una
  esquina, o un tamaño hecho (`GAME_BOXES`); se guarda solo en la escena `chests` del overlay y OBS lo mueve al instante, también en plena
  partida (sin recargar el juego). Los contadores y la fila se esconden solo si el juego les cae encima.
- **Qué se gana**: Berries por lugar (Reglas; llegan solos, sin reclamar) y premios que el dueño le pone al 1.º (cartas o productos de
  Premios), antes o después de jugar. «Resultados» (`ResultsView`) suma las mesas de verdad: ganadas, jugadas y Berries. El premio va a Pedidos → Empaque. Compra cancelada = todo regresa.
- **Aviso en el stream** (`lib/chests/notice.ts`, escena `gamecall`, `scenes/GameNotice.tsx`): «oharatcg.com/jugar» lo deja puesto el dueño (Sala o «En OBS»);
  «¿Quién juega?» sale y se quita solo con el juego rápido.
- **La partida corre en Cloudflare** (`cloudflare-juegos/`, worker `ohara-juegos`, `JUEGOS_URL` + `JUEGOS_SECRET`; se despliega A
  MANO, ver su README; con el live al aire, mejor entre mesas). La sala avisa a `POST /api/juegos/sala` cuando empieza y termina, e insiste hasta que
  contestemos. Las reglas (`public/juegos/dice/dice-reglas.js`) son las mismas en teléfono, sala y pruebas.
- **Motor** (`public/juegos/motor/`): `sala.js` (conexión, reloj, reconexión), `avatar.js` (Ohara chan con colores, gestos), `escena.js`,
  `sonido.js`. Un juego de mesa nuevo = sus reglas + su pantalla + `GAMES` (pasos en `cloudflare-juegos/README.md`).
- **Sacrificio** (dueño 2026-12-26; en TODOS los juegos de mesa menos La batalla de Marineford, el Coliseo, las espadas, ¡Devuélvela!, Las manotas de Robin, Boxeo pirata, Duelo de patadas y Sogeking contra Van Augur, que son de dos, El corte de Sanji, Futbol pirata y La cuerda de Enies Lobby, que son por equipos, La luz de Imu, Kizaru dispara y Akainu en Marineford, que son uno contra todos, La mirada de Hancock y Guerra de nieve, donde ya regresas cada turno, La cara de Mr. 2, donde cada quien está en su espejo, Escondidos en Dressrosa, La ruta del Grand Line, Carrera de wavers, Póker en el Gran Tesoro, El ocho loco de Law, Los recuerdos de Pudding y El Nervioso de Hawkins, donde toda la pantalla es el botón, `public/juegos/motor/sacrificio-reglas.js` + `sacrificio.js`): mientras queden
  MÁS de 2 en pie sale el botón «Sacrificio» (arriba a la derecha; se MANTIENE 0.65 s para que nadie lo haga sin querer; **en la cuerda es de UN
  TOQUE**, `toque`: manteniendo te alcanzaba el fuego; sale apagado con su cuenta regresiva hasta que se prende). **Kamikaze** en Studio →
  Juegos → Reglas, juego por juego (`ChestGameSettings.options.kamikaze[juego] = { on, sec }`, dueño 2026-12-26): si existe y a los cuántos
  segundos se prende (por defecto sí, a los 10; Dominó a los 5, máx. 9; el puente y La fuga de Impel Down también a los 5). Viaja a la sala como `options.sac` y a la prueba como
  `&k=` (0 = sin kamikaze). Tu Ohara chan se enciende, el destino escoge a un rival AL AZAR, lo abraza, salen volando (una de 3 formas: cohete, remolino o
  pateando el aire) y explotan: los dos quedan fuera y solo regresan sus sombreros. El rival y la animación los escoge la sala.
  - El juego se queda quieto lo que dura (`DURA` 5.6 s) y sigue con 3, 2, 1. Con 3 en pie gana al instante quien queda. Lugares: los que se
    quedaron → a quien se llevaron → quien se sacrificó → los que ya estaban fuera. Con 4 solo puede pasar una vez por partida.
  - **Juegos por rondas** (La carta enterrada, Kaido dormido, Cacería en Thriller Bark, Davy Back, La foto de SE BUSCA, La trampa de colores, La plaga de Queen, Las arenas de Crocodile, El libro de Mont-d'Or, La estampida de los dugongos, Castillos en Playa Ángel, La mesa de Luffy, La bandera de Barbablanca, Las manos de Buggy, La jaula de Doflamingo, El sumo de Wano, El berrinche de Big Mom, Los muros de Pica, El hielo de Aokiji, La fuga de Impel Down, La subida de Katakuri y Las puertas de Enies Lobby): sus reglas exportan `REGRESAN = true` (los que vuelan traen `vuelve`; el juego los regresa en la ronda
    siguiente y pone `sac` y `libre` en null) y `queda(s, i, …)` = qué pasa si solo queda uno. En la pantalla, `regreso` cambia los textos y `tramo` dice de qué quedaron fuera
    («de esta carta», «de este robo»).
  - **Se avisa completo** (dueño 2026-12-30: «la animación sigue sin funcionar» en La carta): la sala manda solo un pedacito cuando alguien camina (`ligero`) y en La
    carta y Bombazo el sacrificio salía así: nadie veía la animación, los dos desaparecían de golpe. Lo cuida `conSacrificio`. **La prueba sola (`&sacri=`) NO lo
    detecta**: revisar en una sala de verdad, `prueba-sacrificio.mjs --avisa` (todos los juegos).
  - Es una capa sobre las reglas de cada juego: `conSacrificio(reglas)` en la sala (`cloudflare-juegos/src/index.ts`) y en el teléfono; un
    juego nuevo la trae con `crearSacrificio` (ver `cloudflare-juegos/README.md`). Probar: `#prueba=1&sacri=1` = ese lugar se sacrifica
    solo en cuanto se puede. Pruebas: `prueba-sacrificio-reglas.mjs` (sin sala) y `prueba-sacrificio.mjs`.
- **Récord de sacrificios** (dueño 2026-12-28: «guardar quién se ha sacrificado, a quién mató»; Studio → Juegos → **Sacrificios**, `lib/chests/sacrifices.ts`,
  `GET /api/admin/juegos?sacrifices=1&live=<id|all|guest>`): por persona (cuántas veces, a quién mató, a manos de quién murió) o uno por uno, de todos los lives o de
  uno; también en la ficha de cada quien (`PersonDrawer`). La capa del sacrificio apunta cada uno (`muertes`, nunca sale en `view`), la sala lo manda al terminar
  (`sacrificios`) y queda en `GameSacrifice` (único mesa + número; si no se pudo guardar, la sala insiste). Un juego nuevo no hace nada: ya viene hecho. La mesa de prueba
  no se guarda, las salas privadas van aparte (`guest`) y una partida terminada a la mitad no cuenta. Al unir clientes se junta. Antes de esto no se guardaba.
- **Maldad** (dueño 2026-12-28: «que en mis juegos exista pecado… puedes decidir hacer maldad aunque pierdas» y «recuerda que sea configurable y por default no está activado»): una forma de fregar a
  los demás en los juegos que no la traían: `puente` (tú primero), `mueca` (métete a la cara de otro), `kaido` (la piedra), `libro` (empujón) y `nervioso` (amagar). **APAGADA en los cinco** (PRENDIDA en `katakuri`, agarrar, en `pica`, tomatazos, y en `puertas`, agarrar y lanzar: así los pidió; `MALDAD_ON`): se prende por juego en Studio →
  Juegos → Reglas → «Maldad», o desde «Cambiar» una mesa (`MALDADES`, `hasMaldad`, `ChestGameSettings.options.maldad[juego]`, `MesaOwn.maldad`; a la sala viaja como `options.maldad: true`).
  - **Apagada = el juego de siempre, sin un solo dato de más**: las reglas solo agregan campos y movidas si `options.maldad === true` (`s.maldad`), y la pantalla no crea nada. Se comprobó paso por paso contra las reglas
    de antes; al tocar algo de la maldad, cuidar que siga así.
  - Ser malo **no da puntos**: cada quien lleva su cuenta (`mal`) y en el podio sale «😈 El más malo» (`renglonMalo`). Mientras esperan, avisa que se vale (`avisoMalo`; la sala manda `maldad` desde la espera).
  - Pieza única `public/juegos/motor/maldad.js`: el botón (`botonMalo`), el aviso, el renglón del final y `&mal=1` en la prueba. Darle maldad a otro juego = su renglón en `MALDADES` + `options.maldad` en sus reglas + esa
    pieza + su apartado «maldad» en `prueba-<juego>.mjs`. Nieve, Corte, Hancock y Mantra NO están aprobados.
- **Palanca: SIEMPRE en el mismo lugar, en todos los juegos** (dueño 2027-01-01: «necesito que siempre en todos los juegos el joystick sea estático y no se mueva de lugar»; antes nacía donde ponías el dedo y lo
  perseguía: no volver a eso). Pieza única `public/juegos/motor/palanca.js` (un juego nuevo donde se camina usa esa) y `motor/mira.js` en Dressrosa y Sogeking. El rumbo es del centro de la palanca al dedo; se toma
  desde 3 veces su tamaño (no hay que atinarle) y más lejos no hace nada, solo brinca tantito para decir dónde está.
  - Para que no se trabe (dueño 2026-12-28, en un live: «a veces no les sirve el joystick»): un dedo que se fue sin avisar no la deja ocupada, tocar su orilla ya camina y, si se suelta a medias, se vuelve a tomar al
    mover el dedo. Perder el foco solo suelta las teclas, nunca los dedos.
- **Acostado en el teléfono** (dueño 2026-12-31: «todos los juegos por default parados y todos con la opción de jugarse acostados»): TODOS los juegos, también el tren y los cofres, se juegan parados si nadie cambia nada (Dressrosa, Los pájaros, La subida de
  Katakuri y Sogeking ya no van acostados a fuerza) y todos traen «Acostado en el teléfono» en Studio → Juegos → Reglas → «¿Cómo se ve?», «Cambiar», Juego rápido, Invitar a jugar y contra la computadora. OBS y la computadora no cambian (solo La estampida, que se ve de lado en todas). Única excepción: **La batalla de Marineford viene acostada** si nadie la cambia (`ladoOf`), porque así probó y aprobó su manejo.
  - Un solo lugar: `options.lados[juego]` (`ladoOf`, `ladoText`; el `lado` que antes guardaba cada juego ya no cuenta). La sala lo manda en cada estado (`lado`) y `motor/sala.js` llama a `acuesta` (`motor/acostado.js`); el tren y los cofres lo reciben de su API. En la prueba, `&lado=1`.
  - **Un juego nuevo no hace nada para tener la opción, solo verse bien de las dos formas**: 390×844 y 360×640 parado, 844×390 y 667×325 acostado (espera, entrada, juego y final). Los de dos pulgares (`motor/mira.js`) traen su acomodo parado en `@media(max-aspect-ratio:9/10)`.
- **Cada quien acomoda su pantalla** (dueño 2027-01-02, por ahora SOLO en La batalla de Marineford; `motor/pantalla.js`): dos botones siempre a la vista, también a media pelea.
  - **Girar** (solo teléfono): de parado a acostado y al revés, sin volver a cargar el juego. Lo recuerda ese teléfono, aparte por juego, y le gana a la regla de Studio. Mientras no escoja, «Acostado» vale solo en la **app instalada**;
    en el navegador empieza como traiga el teléfono (sus barras se comen la pantalla acostada). Solo se sabe si se ABRIÓ como app, no si la tiene instalada y entró por el navegador.
  - **Chat** (solo durante el live): quita o regresa la barra con los comentarios y la voz. En el teléfono acostado empieza oculta; parado y en computadora, a la vista. Se recuerda aparte para cada posición. La voz se sigue oyendo.
  - Otro juego: su nombre en `LIBRES` de `motor/acostado.js`, en `motor/arranque.js` y en `CHAT_OPTIONAL` de `GameFrame`, y dónde van sus botones (`#pantalla`). En La estampida «Siempre de lado» también mueve la cámara (`deLado`): ahí hay que
    respetar a quien lo pida parado.
- **En computadora** (dueño 2027-01-01: «comprobar los demás juegos puedan jugarse bien en computadora»): cada botón dice su tecla (`ponTeclas` de `motor/teclas.js`; solo sin pantalla táctil) y, donde la cámara te sigue, se abre hasta ver el
  lugar completo si cabe con buen tamaño (`abre` / `completa` de `motor/abre.js`: La bandera, Davy Back, La carta). En el teléfono nada de eso cambia. Un juego nuevo con botones usa `ponTeclas`.
- **Cámara atrás de ti, como en Fall Guys** (dueño 2027-01-01): pieza única `public/juegos/motor/atras.js` (`crearAtras`) en El hielo de Aokiji, Kizaru dispara (los que corren), Akainu en Marineford (los que suben), La plaga de Queen y La
  carta enterrada. Computadora: el primer clic atrapa el ratón, moverlo la gira y el clic también aprieta el botón (Esc lo suelta). Teléfono: se gira deslizando del lado derecho. En las carreras (`base`) regresa sola a ver la meta; en los demás
  sigue a donde corres. Lo que quede entre la cámara y tú se aplasta (refugios, muros) o se quita (quien viene atrás, `estorban`). Es puro dibujo: a la sala le llega el rumbo de siempre (`mundo`). OBS, quien solo mira y la pantalla de
  Kizaru / Akainu NO cambian. El puente se quedó con su cámara de siempre (dueño 2027-01-02: bajarla «me gustaba más antes», también en el stream: sigue a quien va adelante). Davy Back y Los muros de Pica se quedaron desde arriba: hay que ver a todos.
- **Marcador y nombres bajitos en el teléfono** (`motor/marca-cel.css`, después del `<style>` del juego): con 6 u 8 personas tapaban a la gente y al anfitrión. Nombres siempre completos, en dos renglones pegados.
- **Golpes sin teletransportarse** (dueño 2026-12-28): pieza única `public/juegos/motor/golpe.js` (Davy Back, La carta enterrada, La foto de SE BUSCA, La trampa de colores, La plaga, Las arenas de Crocodile, El libro de Mont-d'Or, La estampida de los dugongos, Castillos en Playa Ángel, Kizaru dispara, La bandera de Barbablanca, Las manos de Buggy, El hielo de Aokiji y Los muros de Pica; un juego nuevo donde se camina usa esa). El golpe se
  sabe un poco tarde por el internet: `volar` = el vuelo sale de donde SE VE y completo; `acercar` = una corrección se camina rápido, no se brinca. En Bombazo quien cae también sale de donde se ve.
- **Que nada se trabe a media partida** (dueño 2026-12-28: «la mejor experiencia en los juegos para todos»): antes de quitar la pantalla de carga, `stage.calienta(crew, gente,
  mundo.dibujos)` (`motor/escena.js`) sube todo a la tarjeta de video, también lo escondido. Un juego nuevo la llama y su `mundo` regresa `dibujos` (Cacería, Davy Back, La trampa de colores, ¡Devuélvela! y espadas traen la suya).
- **Internet que se atora** (`motor/sala.js`): una conexión muerta se nota en ~5 s (antes ~10), lo que tocaste sin conexión sale al regresar (máx. 1.5 s) y el reloj se corrige si el celular movió su hora.
  Nadie pierde por su internet: en la Cuerda, a quien le daría la cuerda se le espera hasta 0.7 s por si su salto viene en camino (`cuenta`); en el Coliseo cada teléfono confirma su última mano (`f: 1`) y la
  sala la espera hasta 0.9 s (`ESPERA`). En partidas reales el peor retraso de un toque fue ~0.3 s (Dominó, `lag`).
- **La partida vive en la memoria de la sala** (dueño 2026-12-29: «lo mejor para tener una mejor experiencia»; `cloudflare-juegos/README.md`): su reloj también, y solo se guarda una foto cada 10 s.
  Guardar detiene un momento los avisos a los teléfonos y se cobra: nunca un `put` ni un `setAlarm` por jugada. Si Cloudflare reinicia la sala, sale «Pausa» un momento y sigue desde la última
  foto. Esperando, en pausa o al terminar, la sala duerme con todos conectados (`duerme` en `motor/sala.js`). Pruebas: `prueba-mesas.mjs` (con `REINICIA=40`, el corte de golpe).
- **Las mesas nacen del lado oeste** (`locationHint: "wnam"` en `cloudflare-juegos/src/index.ts`), cerca de quienes juegan: sin eso nacen junto a Vercel (costa este). El estado completo de un juego
  donde se camina sale a hora fija, nunca contado desde el último movimiento.
- **Un link, un teléfono a la vez, y volver SIEMPRE deja entrar** (dueño 2026-12-26: «que nomás 1 persona pueda estar dentro con un mismo
  link» y «si se salen… quiero tener eso súper blindado»; con o sin cuenta). La sala recuerda qué teléfono tiene cada lugar (`locks`; el
  teléfono manda `d` = `localStorage["ohara-juego-telefono"]`). Solo está ocupado (4003) si en el otro sigue abierto (`AWAY_MS` 20 s sin dar
  señales = ya no está; ya jugando, `BLIP_MS` 8 s tras cortarse). Con su CUENTA se pasa de una vez (`o` en la llave).
  - **Si empiezas mientras alguien se salió un momento**, sigue en la partida y entra al regresar (`came`); Studio dice «Se salió · su lugar lo
    espera» y avisa junto a «Empezar». Quien nunca entró se queda con su ficha. Quien había entrado y no estuvo ni un momento de la partida
    (`played` → `out` en `places`) no ocupa lugar y recupera su ficha (`finishTable`). «Empezar sola» espera a que estén todos adentro.
  - El teléfono (`sala.js`): avisa al salirse (`pagehide`), si la conexión quedó muerta al desbloquear el celular abre otra (`viva`), quien ve
    «ocupado» entra solo en cuanto se libera (`espera`), y si cambió su lugar o se canceló la mesa va a `/juegos#entra`, que lo mete solo al
    que tenga ahora (`regresa`; si se repite enseguida, queda el botón: nunca da vueltas).
  - Un cambio de lugares que no llegó a la sala se vuelve a mandar (`arm` insiste; `tidy` compara `keys`). Escribir su `!jugar` le da llave
    nueva mientras la mesa espera; `table_free` libera un lugar. Pruebas: `cloudflare-juegos/prueba.mjs`.
- **Mesa de prueba** (`TestMesa`, «Probar con teléfonos»): 4 QR, sin live, sin fichas ni premios. «Elegir quién» en cada lugar (`test_name` → `nameSeat`, dueño 2026-12-26) le
  pone el nombre y la foto de un cliente, o un nombre escrito: solo es lo que se ve; el link no cambia. «Link nuevo»
  (`test_link` → `newSeatLink`) le cambia la llave a UN lugar: sale quien lo tenía, el link viejo dice «ya no sirve» y los demás siguen adentro.

### 🁫 Dominó de recompensas (`domino`)

Mesa de 4 en vivo (dueño 2026-12-26, medido de un video suyo; juego PROPIO: solo la mecánica). 10 segundos, cada toque (toda la
pantalla cuenta, dos pulgares) planta un cartel de SE BUSCA con SU Ohara chan, nombre y color; al acabar los patean, las filas caen
como dominó a la vez, la cámara sigue la ola contando y gana la más larga. El número NO se enseña mientras tocan. Este
es el nivel de gráficos que se busca: todo en código, con sombras reales.

- **Reglas** `public/juegos/domino/domino-reglas.js` (mismo contrato; sala + teléfono + `cloudflare-juegos/prueba-domino.mjs`). El
  teléfono manda los toques NUMERADOS por tandas (`{ i, t, d: [ms] }`): lo perdido se vuelve a mandar y nunca cuenta doble. `toca()` la
  usan los dos (la pantalla adivina con la misma cuenta). Tope 16 por segundo + 3 de colchón contra botones turbo.
- **Niveles**: 1 Fácil (por defecto) = puro tocar. 2–4 = Ohara chan de Garp, en el arco, voltea («¡ALTO!») 1 / 2 / 4 veces: tocar mientras
  mira tira 3 / 5 / 8 carteles; el reloj se detiene. Los altos que vienen (`queue`) nunca salen en `view`.
- **Empate en primer lugar** = 5 s más solo ellos (máx. 3). Récord personal en el teléfono (`ohara-domino-record`).
- **¿Trampa con autoclicker?** (dueño 2026-12-27: «analicemos cómo hacen click»; Studio → Juegos → Dominó → **Trampas**, `TapsView`, `GET ?taps=1`):
  la sala apunta la hora de cada toque y el teléfono manda aparte dónde, cuánto apretó y con qué (`{ h, r, k, w, a, d }` en `domino-reglas.js`; no
  cambia el juego y nunca sale en `view`). Al terminar, `registro` → `saveTaps` → `ChestPlay.log` (en la mesa de prueba, `seats[].taps`).
  `lib/chests/taps.ts` (puro) lo lee AL VERLO: mismo punto · mismo ritmo · misma duración o < 18 ms · > 19 por segundo · no soltó en ningún alto ·
  toques inventados por la página (`isTrusted`). Una señal = «Revisar»; dos = «Casi seguro programa». Mover un límite (`LIMIT`) vale también para
  las partidas ya guardadas. **Solo avisa**: no quita lugar ni Berries (la Sala dice «Revisa cómo tocó @x»). No se puede ver qué programas tiene el
  teléfono: uno que imita a una persona puede salir «Normal». Los límites salieron de toques simulados: ajustarlos con partidas reales.
- `mundo.js` = muelle, islas, barcos, arco, carteles (InstancedMesh, hasta 200 por fila); `domino.js` = toques, cámara, gente, caída. La
  foto del cartel se toma de la misma Ohara chan al cargar (`foto`). Probar: `/juegos/domino/index.html#prueba=1&d=1` (`&ver=1` = los 4 solos).

### 🌧️ Lluvia de tesoros (`lluvia`)

Mesa de 4 en vivo (dueño 2026-12-26; juego PROPIO: solo la mecánica, medida de un video suyo). Rehecho completo ese día: «lo odié como
quedó… visualmente, la jugabilidad, las animaciones, el lugar… necesito que sea premium». En una **gruta del tesoro** (luz turquesa,
barco pirata hundido, montones de oro) cada Ohara chan, en su bloque de piedra, **abraza un cofre abierto** que se va llenando; del techo
caen monedas, gemas y coronas (**todas valen 1**) y bombas (−`CASTIGO` 5 y `MAREO` 900 ms). El fondo es frío a propósito: lo dorado y lo
rojo se leen de un vistazo.

- **Mantener** media pantalla (o ←/→): se avienta a ese lado; al soltar regresa al centro (`held`/`steer`). Se puede cruzar el dedo sin
  levantarlo. Los pies no salen de su bloque: se inclina, gira y estira la pierna (`POSE`, resorte de ~60 ms). Nunca aplastar la cabeza.
- **Teléfono parado** (`solo`): TU carril llena la pantalla y las rivales salen en vivo en una franja de arriba (segunda cámara `strip`,
  están en `LEJOS`). Acostado, computadora u OBS: los cuatro en fila.
  **Más lejos** (dueño 2026-12-27: «mi personaje está muy cerca… ver de lejos lo que viene»): se ven 7 unidades de alto (antes 4.6) y lo de TU carril se ve venir
  `VE` 1.6 veces antes, sin cambiar a qué hora cae. Tus tres lugares van más separados (`AMPLIO`): lo que cae al lado pasa por fuera del cofre.
- **La bomba pega si la TOCAS** (dueño 2026-12-27: «está raro el hitbox… es fácil esquivarlas»): basta haber estado ahí en cualquier momento desde 35 ms antes
  hasta 40 después (`ROCE`). Antes pedía estar los tres momentos y un brinquito la libraba, aun ya tocándola. Comprobado en 40 partidas por nivel: siempre se puede
  hacer perfecto con 140 ms o más entre cambios.
- **Reglas** `public/juegos/lluvia/lluvia-reglas.js` (mismo contrato; sala + teléfono + `cloudflare-juegos/prueba-lluvia.mjs`): a todas les
  cae LO MISMO a la misma hora; nunca dos tesoros a la vez ni bomba donde hay que estar (siempre se puede hacer perfecto). Cae por
  FIGURAS (`figura`: escalera, zigzag, túnel entre bombas, trampa, muro…) con respiros; calienta de una en una y termina pegado.
  `NIVEL` = [al empezar, al final] de paso, pausa y caída. Se acaba con el último de `TOTAL` (70 / 90 / 120 / 150, ~45 s).
  **Más difícil en los 4 niveles** (dueño 2026-12-26: «en Extremo lo pasé casi perfecto»): cada nivel es más o menos el de arriba de antes y
  Extremo es nuevo (hasta 7 por segundo, >100 bombas); en 3–4 además `columpio` (bombas en medio: hay que cambiar de lado directo), bomba en
  los respiros y figuras que caen a distinta velocidad (`varia`). Comprobado: siempre se puede hacer perfecto con ≥ 110 ms entre cambios.
- **El tesoro entra por ARRIBA del cofre** (dueño 2026-12-26: «no que entre de lado o por los pies»): cuenta si estás ahí mientras sigue por
  encima de la boca (`TARDE` 15 ms después / irse `ANTES` 30; la bomba, abajo). Más tarde = pega en la orilla y rebota
  afuera. `toco()` la usan la sala y el teléfono, así el punto sube al instante (`pts` = sala + lo que aquí ya pasó). A las rivales (y en OBS)
  se les ve `DEMORA` 140 ms atrás, cuerpo y tesoros juntos (`rastro`), para que nunca atrapen algo que ya iba abajo. El teléfono manda
  `{ s: lugar, t: hora }` (hasta 360 ms atrás); la sala decide 320 ms después (`hist`, nunca sale en `view`).
- Racha: el sonido sube de tono con cada seguido y cada 10 sale «¡10 seguidos!». La música se apura conforme se acaban (`apura`).
- **Empate en primer lugar** = 25 tesoros más solo ellas (máx. 3; si nadie juega ya no se repite); luego lo atrapado y menos bombas.
  **Pausa**: todo sigue donde iba con 3, 2, 1 (`wait`). «Empezar sola» se guarda en `options.dice.auto`.
- `mundo.js` = gruta, barco, agua, oro, bloques, cofres, lo que cae, golpes y monedas (todo en código); `lluvia.js` = control, cámara y
  gente. Probar: `/juegos/lluvia/index.html#prueba=1&d=4` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo).
- Cambiar las reglas = volver a desplegar `ohara-juegos` (sin una partida en curso), ver `cloudflare-juegos/README.md`.

### 🛡️ Haki de armadura (`haki`)

Mesa de 4 en vivo (dueño 2026-12-26: la mecánica de «endurecerse» de los minijuegos de N64; juego PROPIO). Rehecho completo ese día:
«las rocas se ven horribles, el haki se ve horrible… que sean bolas de un cañón pirata y el fondo más relacionado a piratas sin saturarlo».
Las cuatro en un **muelle**; atrás, el barco de **Ohara chan de Buggy** les dispara con sus 4 cañones: la bala sube dejando humo, sale de cuadro
y CAE sobre la cabeza con su sombra creciendo. A todas les disparan LO MISMO a la misma hora. Todo en código (`mundo.js`: muelle, barco, mar,
balas, humo, explosiones, rayos, metal); lo único cargado es el avatar por piezas.

- **Un botón** (TODA la pantalla; también Espacio/↑/H): el metal negro cubre a Ohara chan (`templar`, sombreador sobre el avatar: brillo, filo
  morado, sombrero incluido) con pose firme y rayos. Un toque basta: dura `MINIMO` 360 ms o hasta que llega la bala (`pulsa`); mantener también
  sirve, pero gasta (`GASTO` 7/s). **UNA sola barra (la vida), amarilla sobre azul, que nunca se recupera** (dueño: «en el original no
  existen dos barras… no regeneras la vida»).
- **Zonas** (dueño 2026-12-26: «fallo, good y perfect… súper calibrados respecto al timing»; `veredicto`, `CUESTA`), según cuánto antes de la bala
  te pusiste dura: **¡Perfecto!** 120 ms antes a 60 ms después (`PERFECTO`/`TARDE`) = −0 y la bala le pega al barco · **¡Bien!** hasta 320 ms
  (`BIEN`) = −3 · **¡Muy pronto!** (ya la traías) = −7 · **Fallo** = −13 y aturde `ATURDE` 150 ms. Picarle muchas veces cuenta desde el
  primer toque: no sirve.
- **El blanco** (`crearBlanco` en `haki.js`): en el piso, a los pies de TU Ohara chan, con líneas delgadas y colores tenues (dueño: «abajo de la
  persona y no tan llamativo, sutil»; de frente alrededor del cuerpo NO le gustó), dibujado con los números de las reglas (verde = perfecto,
  amarillo = bien); el aro cierra siempre a la misma velocidad en milisegundos, vuele como vuele la bala, y al tocar queda marcado dónde
  ibas. La cuenta perdona `MARGEN` 20 ms más de lo dibujado: si lo viste verde, es verde. Nunca calcularlo como fracción del vuelo (así estaba antes y se veía dorado cuando todavía no era). El toque usa la hora real del
  evento (`cuando`). La vista manda `ya` y `fin` (desde y hasta cuándo dura el haki) para ver igual a las demás y en OBS.
- **Ritmo** (`NIVEL`, [al empezar, a los `RAMPA` 30 s], luego sigue apretando porque los perfectos no quitan vida): Normal (2) = el original medido (una tanda cada 2 s →
  1.4 s, vuelo 1.2 s → 0.8 s; ~40–60 s de juego). Cada tanda vuela distinto (×0.86–1.20) para que haya que VER la bala, y vienen hasta 3
  seguidas. A los `TOPE` 90 s gana quien tenga más vida.
- **Reglas** `public/juegos/haki/haki-reglas.js` (mismo contrato que dice/lluvia; sala + teléfono + `cloudflare-juegos/prueba-haki.mjs`).
  El teléfono manda `{ h: 1|0, t: hora de la sala }` (hasta 360 ms atrás, nunca antes de lo ya contado); la sala cuenta todo en orden
  (`settle`: gasto y cada bala con el haki que tenía A ESA HORA, `hist`). Lo que viene espera en `queue` (nunca sale en `view`) y solo se
  ve `MECHA` 300 ms antes de dispararse. Premio = Berries por lugar, nada físico.
- **Empate** (caen a la vez / misma vida al tope) = desempate de 30 s solo ellos (máx. 3). Lugar: desempates → quién duró más → vida →
  perfectos → balas paradas. «Puntos» de la tabla = balas paradas.
- Probar: `/juegos/haki/index.html#prueba=1&d=2` (tú contra 3 bots; `&ver=1` = los 4 solos). Para subirlo: volver a desplegar
  `ohara-juegos` (sin partida en curso).

### 🔥 Cuerda de fuego (`cuerda`)

Mesa de 4 en vivo (dueño 2026-12-26; solo la mecánica, medida de un video suyo; juego PROPIO). De noche en una playa, **Ohara chan de
Ace y de Sabo** le dan vueltas a una cuerda de fuego y las cuatro la saltan. **Un toque y quedas fuera**: sales volando chamuscada al mar
y miras desde ahí. Se queda la última en pie. El fuego dice la velocidad: naranja → dorado → morado → azul.

- **Un botón** (TODA la pantalla; también Espacio/↑): tocar = brinquito (`CORTO` 400 ms), MANTENER = más alto (`LARGO` 680 ms). Con la
  cuerda lenta conviene alto; con la rápida, bajito (si no, la siguiente te agarra bajando).
- **Ritmo** (`NIVEL`): Normal (2) = el del video (5 vueltas de 2 s, luego 1.8 s y cada una distinta) y sigue apretando. En Normal, Difícil y
  Extremo hace trucos (`TRUCOS`: se frena arriba y cae de golpe, o al revés). Una partida dura ~75 / 60 / 40 / 25 s. Tope 150 s.
- **Reglas** `public/juegos/cuerda/cuerda-reglas.js` (mismo contrato; sala + teléfono + `cloudflare-juegos/prueba-cuerda.mjs`): la misma cuerda
  a la misma hora para todas; cada vuelta se enseña `VISTA` 550 ms antes de empezar (nunca antes: `rng` no sale en `view`). El teléfono
  manda `{ j, a }` al saltar y `{ j, h }` al soltar; la sala decide `GRACIA` 320 ms después. En tu pantalla lo tuyo se ve al instante.
- **Empate** (las últimas caen en la misma vuelta) = desempate solo de ellas (máx. 3), que empieza ya rápido.
- **Lo que se ve es lo que quema** (dueño 2026-12-26): fuego delgado y la cuerda pasa pareja por el suelo de orilla a orilla (exponente 8 de
  `radio`/`FORMA`: van juntos). El salto es sencillo, con los pies derechos: nada de poses de piernas.
- `mundo.js` = playa, mar, luna, barco ballena, cuerda (tubo + 3 capas de fuego), luces, humo y chapuzón, todo en código; `cuerda.js` = control,
  cámara (se acomoda sola: diagonal en el teléfono) y gente. Probar: `/juegos/cuerda/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos).

### 🏟️ Duelo en el Coliseo (`coliseo`)

1 contra 1 en vivo (dueño 2026-12-27: «piedra, papel o tijera en el coliseo de One Piece… que sea de mucho show… tenso, emocionante»). Primero la
entrada (~17 s, como el evento principal): el coliseo desde el aire, **Ohara chan de Doflamingo** en su palco, se abre la reja y entra cada quien con
capa, casco de gladiador y su nombre en grande, y se miden cara a cara con un choque de haki.

- **Cada ronda** (`coliseo-reglas.js`, mismo contrato; sala + teléfono + `cloudflare-juegos/prueba-coliseo.mjs`): `abre` 5 s = las manos grandes se ven
  cambiar en vivo (se vale engañar) → `tapa` 3 s = puños cubiertos de haki con «?», TODAVÍA se puede cambiar en secreto → `choca` = se destapan a la
  vez, con la animación de lo que ganó. Empate = se repite sin contar. Quien no elige juega al azar (`suerte`).
- **La mano nunca es más grande que su cabeza** (`MANO`; dueño 2026-12-27: «se ve un poco raro la mano súper gigante»; lo demás le encantó: no tocar).
- **El brazo SIEMPRE sale del hombro y nunca cruza la cara ni el sombrero** (dueño 2026-12-27: «la mano sale de la frente de la persona»): al elegir, la mano va
  ENTRE las dos (`MANO`), junto a la cabeza y nunca encima, y el brazo da la vuelta en L por un codo (`codo`/`dobla` de `mano.js`); en el choque todo va a la
  altura del pecho (`YR`), como un puñetazo, y lo que sacó cada quien se lee arriba de su cabeza. Igual en teléfono, computadora y OBS.
- **En la entrada saludan con los brazos hacia afuera** (`saluda()`; dueño 2026-12-27: «las manos… atraviesan la cabeza»): la animación «cheer» sumada al
  gesto «arriba» les metía las manos en la cabeza. No juntar las dos.
- **Al ganar, la mano desaparece con el golpe** (dueño 2026-12-27; `SUELTA`, ~0.3 s) y ahí mismo empieza el baile de victoria, sin cortes hasta el podio; en cada ronda igual.
- **Lo tapado NUNCA sale en `view`**, ni si alguien cambió: ni el rival, ni el chat, ni OBS lo saben. Tu teléfono se acuerda de lo tuyo aunque recargue
  (`apunte`, sessionStorage) y lo vuelve a mandar cada segundo.
- Reglas en Studio: Dificultad = los tiempos (`NIVEL`: 7+4 / 5+3 / 4+2.4 / 2.5+1.8 s) y **a cuántas rondas** (`options.coliseo.gana` 1–3, por defecto 2).
  Berries 50 / 25. **Sin Kamikaze** (`hasKamikaze`): entre dos no tiene sentido.
- `coliseo.js` = el director (tomas de cámara, rondas, podio) · `mano.js` = mano y brazo que se estira · `mundo.js` = coliseo, público, palco, reja, agua ·
  `capa.js` · `coliseo-audio.js`. Todo en código. Los nombres nunca bajan detrás de los botones (`piso`).
- Probar: `/juegos/coliseo/index.html#prueba=1&d=2&g=2` (`&ver=1` = los dos solos, `&a=@uno&b=@dos` = nombres).

### ⚔️ Duelo de espadas (`espadas`)

1 contra 1 de puros reflejos (dueño 2026-12-27: «que esté hermoso, exista tensión porque es un duelo 1 vs 1 así como coliseo»). De noche, en un lago de
Wano que refleja todo (luna, torii, cerezos, Onigashima), **Ohara chan de Zoro** (lugar 1) contra **Ohara chan de Mihawk** (lugar 2), con **Ohara chan de
Shanks** de testigo. Entrada de ~17 s: el lago, llega cada quien con su nombre y se miden cara a cara con un choque de haki.

- **Se quedan quietas, en silencio; de pronto TODO se pone rojo y ellas en negro** (`entintado`, un solo uniforme en `mundo.js`): quien toca primero
  corta. **Tocar antes = pierdes la ronda.** Hay engaños según la dificultad: cuervos, un farol, un rayo, el brindis de Shanks y, en Extremo, la señal en azul.
- **Gana quien reacciona, no quien tiene mejor internet**: cada teléfono mide desde que ÉL pintó la señal (`vio`) hasta el toque y manda `{ r, t }`; la sala
  espera a la otra `GRACIA` 900 ms. Menos de `MINIMO` 100 ms = adivinó (cuenta como adelantarse). La señal se enseña `VISTA` 450 ms antes para que salga a
  la vez en las dos pantallas y en OBS; cuándo viene (`plan`, `rng`) y si la otra ya tocó NUNCA salen en `view`.
- Casi al mismo tiempo (`CASI` 12 ms) = chocan las espadas y se repite; a la tercera decide el milisegundo. Nadie tocó 3 veces = lo decide la suerte.
- Reglas en Studio: Dificultad (`NIVEL`: cuánto puede tardar la señal y cuántos engaños) y **a cuántas rondas** (`options.espadas.gana` 1–3, por defecto 3).
  Berries 50 / 25. Sin Kamikaze. Récord personal en el teléfono (`ohara-espadas-record`).
- **Trampas** (Studio → Duelo de espadas → Trampas; `lib/chests/reactions.ts`, puro; `GET ?taps=1&game=espadas`): promedio menor a 175 ms, o siempre lo mismo
  = «Revisar»; las dos, o menos de 150 = «Casi seguro programa». Solo avisa. Límites por ajustar con partidas reales.
  Tocar a cualquiera, también a un «Normal», abre TODOS sus números (dueño 2026-12-29; `ReactionDrawer` en `TapsView.tsx`): este duelo | sus demás duelos del live | los demás, y ronda por ronda contra su
  rival (`duelRounds` repite las cuentas de `resuelve`: si cambia una, cambia la otra). «No tocó» no cuenta cuando el otro se adelantó.
- `espadas-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-espadas.mjs`) · `espadas.js` = el director (cámara, rondas, podio) · `espada.js` = espada, estela y listones ·
  `mundo.js` · `espadas-audio.js`. Todo en código. Lo que se gira a mano en huesos que la animación no toca se regresa en cada cuadro (`SOLOS`).
- **Siempre en español** (dueño 2026-12-27), aunque el teléfono esté en inglés; solo sale en inglés a quien ESCOGIÓ inglés en el menú (cookie `ohara-lang`).
- **Zoro lleva su bandana** (dueño 2026-12-27: ningún pelo de picos le gustó; `zoro_bandana`, la misma tela `panoleta` del explorador) y **Shanks va sin
  patillas** (las mejillas libres; solo Mihawk las trae). La bandana y sus tres espadas van en código (`motor/ropa-codigo.js`, `espada.js`): los de Meshy se veían mal y se borraron. Al presumirla, Enma se
  gira para verse de plano (`d.pose === "arribaZ"`).
- Probar: `/juegos/espadas/index.html#prueba=1&d=2&g=3` (`&ver=1` = las dos solas, `&ya=1` = sin entrada, `&a=@uno&b=@dos` = nombres).

### 👊 ¡Devuélvela! (`devuelvela`)

1 contra 1 (dueño 2026-12-28: «devuélvela de Garp contra Luffy… animaciones hermosas premium con intro y dificultad… que sea adictivo»). Frente a Water 7,
**Ohara chan de Luffy** (lugar 1, sobre el león de su barco) y **Ohara chan de Garp** (lugar 2, sobre el perro del suyo) se regresan una bala de cañón a
puñetazos; **Ohara chan de Usopp** dispara y presenta desde un barquito. Entrada de ~20 s: el mar, Usopp, llega cada quien, cara a cara y una jugada de muestra.

- **Dos botones**: **Golpe** (también → / Espacio) y **Globo** (←). Se le pega cuando el aro llega a lo verde: ¡Perfecto! = sale en llamas · Bien = recta · Apenas = floja
  y lenta. Pegarle al aire (antes de tiempo) o no tocar = le truena en la cara y es punto del otro.
- **Cada golpe va más rápido** (`vuelo`) y desde el 9 lo verde se cierra (`justo`): ni pegándole siempre perfecto dura para siempre. **Globo** = va lento, para que
  el otro se adelante; cachado perfecto = **remate**. **3 perfectos seguidos** (`HAKI`) = golpe con haki. Saca Usopp, siempre hacia quien perdió el punto.
- **Sencillo: solo GOLPE y GLOBO** (dueño 2026-12-28: «que sea simple»; probó cargar la bala, amagues, rondas cada vez más rápidas y números al final y NO le gustó:
  no volver a ponerlos). Lo que sí importa es que se sienta calibrado:
  - El golpe truena en el instante en que tocas (`ALCANZA`; `contacto()` = el puño le pega a la bala donde va), con su sonido; antes el que tocaba temprano esperaba a que llegara.
  - La bala y el aro se dibujan donde van a estar cuando se VE el cuadro (`adelanto`) y cada teléfono se afina solo con tus toques (`afina`, máx. 40 ms, `ohara-devuelvela-afina`).
  - Todo se sube a la tarjeta de video mientras carga (`calienta` → `mundo.prepara` y `crew.listo`, que ahora también sube las caras pintadas): nada se traba a media partida.
- **Es parejo**: cada teléfono manda la hora de su toque y la sala espera `GRACIA` a que llegue; `devuelve()` es la MISMA cuenta en la sala y en el teléfono,
  así tu golpe se ve al instante. El azar (`rng`) nunca sale en `view`.
- Reglas en Studio: Dificultad (`NIVEL`: vuelo, qué tanto acelera y las ventanas de perfecto / bien / apenas) y **a cuántos puntos** (`options.devuelvela.gana` 1–3, por
  defecto 3). ~2 min en Normal, ~1:15 en Extremo (simulado). Berries 50 / 25. Sin Kamikaze.
- `devuelvela-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-devuelvela.mjs`) · `devuelvela.js` = el director (tomas, puños, rondas, podio) · `mundo.js` = mar, Water 7,
  barcos, bala, fuego, aro, explosiones, todo en código · `devuelvela-audio.js`. El puño y el brazo son los de `coliseo/mano.js` (cambiarlo cambia los dos juegos).
- Tu pantalla es sobre el hombro (la bala viene hacia ti); de lado en OBS (`lado`, `anchas` = desde qué forma de ventana caben los dos completos).
- Probar: `/juegos/devuelvela/index.html#prueba=1&d=2&g=3` (`&yo=2` = tú eres Garp, `&ver=1` = los dos solos, `&ya=1` = sin entrada, `&lag=120`, `&a=@uno&b=@dos` = nombres).

### 🖐️ Las manotas de Robin (`manotas`)

1 contra 1 (dueño 2026-12-28: «le mandas una mano gigante; si la brinca, te pega a ti… investiga todo cómo funciona para que podamos simular el mismo juego»: es *Slappy-Go-Round* de Mario Party
Jamboree, medido cuadro por cuadro). En Enies Lobby, **Ohara chan de Franky** (lugar 1) y **Ohara chan de Rob Lucci** (lugar 2, con Hattori en el sombrero), cada quien en su botón, y en medio, sobre su pilar
de flores, **Ohara chan de Robin**. Entrada de 21 s: la Torre de la Justicia, a Spandam se lo lleva la primera manota, llega cada quien y una jugada de muestra.

- **Dos botones: Brincar** (← o Espacio) y **Manotazo** (→). El manotazo solo sale del aire: voltereta, caes de sentón en tu botón y sale la mano; desde el piso, Manotazo brinca solo. Si el otro está
  brincando (`LIBRA`), la mano pasa por abajo, da la vuelta y **te pega a ti**, que sigues sentado. El brinco es el engaño: no se sabe si vas a pegar ya, al ratito o nada.
- 5 manotazos (las flores de arriba) y pierdes la ronda; a los 60 s la pierde quien lleve más; empatados, el siguiente golpe decide (atardece).
- Dos cosas nuestras: es a rondas, y **si nadie se avienta en 6 s Robin se aburre** y les pega a los dos (avisa antes). Sin eso, quien solo espera casi no perdía y una ronda podía no acabarse.
- Reglas en Studio: Dificultad (`NIVEL`: cuánto tarda la mano) y **a cuántas rondas** (`options.manotas.gana` 1–3, por defecto 2; ~14 s de pelea por ronda, simulado). Berries 50 / 25. Sin Kamikaze.
- El teléfono manda `{ r, n, a, t }` (ronda, número, brincar o manotazo, hora) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`base` + `q`); la sala cierra `GRACIA` 320 ms atrás. Lo tuyo se ve al
  instante; el golpe al rival se enseña 80 ms después (`DUDA`), por si su brinco viene en camino. No hay azar ni nada escondido.
- `manotas-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-manotas.mjs [--sim]`) · `manotas.js` = director, cámara, gente, podio · `mundo.js` = Enies Lobby, pilar, botones, la mano gigante, todo en código ·
  `manotas-bot.js` · `manotas-audio.js`. Trajes `franky`, `lucci` y `spandam` en `motor/ropa.js`. En pantallas anchas el final enseña a quien ganó con Robin (`ancha`); en el teléfono parado, solo a quien ganó.
- Probar: `/juegos/manotas/index.html#prueba=1&d=2&g=2` (`&yo=2` = tú eres Lucci, `&ver=1` = los dos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno&b=@dos` = nombres).

### 🥊 Boxeo pirata (`boxeo`)

1 contra 1 (dueño 2026-12-30: pidió juegos «competitivos, que el ser bueno se recompense ganando… como el de Zoro» y de la lista escogió «la del boxeo»; la base es *Untitled Boxing Game* de Roblox y *Punch-Out!!*).
El asalto final del Davy Back: en el barco de Foxy al atardecer, con su público enmascarado y el Going Merry junto, **Ohara chan de Luffy con afro** (lugar 1) contra **Ohara chan de Foxy** (lugar 2); **Ohara chan de
Usopp** presenta. Entrada de 21.7 s: el barco, Usopp, cada quien cae al ring, frente a frente y una jugada de muestra (esquiva y contesta; tocar a lo loco cansa).

- **Dos botones: Esquivar** (azul; ← o Espacio) y **Golpe** (rojo; →); también tocar media pantalla. El golpe tarda en llegar y se ve venir (el guante se levanta y brilla). Seguidos salen distintos: corto, largo y
  **gancho** (lento y fuerte).
- **Esquivar justo a tiempo** deja al otro vendido y tu siguiente golpe es **¡CONTRA!**: el botón se pone dorado, sale rapidísimo y pega más. Esa es la jugada que gana. Esquivar también detiene tu propio golpe si te
  arrepientes al principio.
- **Aire** (5): cada golpe y cada esquive cuesta 1 (esquivar bien lo regresa). Sin aire te quedas cansado `CANSA` 1.3 s y duele más: picarle a lo loco no sirve. Golpes a la vez = chocan los guantes.
- **Quien no tira golpes** en `ABURRE` 7 s se lleva un tomatazo del público (avisa antes): sin eso, esperar siempre convenía.
- Sin vida pierdes la ronda; a los 60 s gana quien tenga más vida; empatados, el siguiente golpe decide. Nada al azar.
- Reglas en Studio: Dificultad (`NIVEL`: cuánto avisan los golpes, qué tan justo hay que esquivar) y **a cuántas rondas** (`options.boxeo.gana` 1–3, por defecto 2; como minuto y medio). Berries 50 / 25. Sin Kamikaze.
- El teléfono manda `{ r, n, a, t }` (ronda, número, `"g"` | `"e"`, hora) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`base` + `q`); la sala cierra `GRACIA` 320 ms atrás. Lo tuyo se ve al instante; el golpe
  que le das al otro se enseña 80 ms después (`DUDA`), por si su esquive viene en camino.
- En tu teléfono la cámara va sobre el hombro del tuyo (el barco gira para que el zorro quede atrás, `gira`) y se quitan el poste y las cuerdas que taparían (`despeja`); de lado en OBS. Nocaut final: vuela, le pega en la
  nariz al mascarón («¡HONK!») y se pierde en el cielo. El cinturón (`box_campeon`) solo se ve en quien ganó.
- `boxeo-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-boxeo.mjs [--sim]`) · `boxeo.js` = director, poses, cámara, podio · `mundo.js` = barco, ring, público, guantes, golpes, todo en código · `boxeo-bot.js` ·
  `boxeo-audio.js`. Trajes `luffy_box` y `foxy_box` en `motor/ropa.js` (el pelo de Foxy va en azul noche: en el stream no se usa morado). El brazo es el de `coliseo/mano.js`. Se practica solo mientras llega el rival, aunque
  haya una sola persona en la mesa.
- Probar: `/juegos/boxeo/index.html#prueba=1&d=2&g=2` (`&yo=2` = tú eres Foxy, `&ver=1` = los dos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno&b=@dos` = nombres).

### 🦵 Duelo de patadas (`patadas`)

1 contra 1 (dueño 2026-12-31, de `docs/juegos-ideas-6.md`: juegos «competitivos, que el ser bueno se recompense ganando»; es la mecánica de *Divekick*). En la plaza de Alubarna, con la torre del reloj y todo el
reino gritando, **Ohara chan de Sanji** (lugar 1) contra **Ohara chan de Mr. 2** (lugar 2); **Ohara chan de Vivi** presenta desde su balcón, con Karoo. Entrada de ~22 s: la ciudad, Vivi, cada quien llega de una patada,
frente a frente y dos jugadas de muestra.

- **Tres botones, uno para cada cosa** (dueño 2026-12-31: con dos, como en *Divekick*, patada y atrás eran el mismo y quien quería huir rápido acababa pateando hacia el rival; no volver a juntarlos): **ATRÁS** (mantener = un brinquito tras otro
  para alejarte), **BRINCA** (tocar) y **PATADA** (solo en el aire; en picada hacia el otro, mientras más alto más lejos; en el piso no hace nada). ATRÁS y BRINCA van en el mismo pulgar, a la izquierda, y se puede pasar de uno a otro sin levantarlo;
  PATADA a la derecha. Desde el brinquito para atrás también se puede patear. Teclado: arriba o Espacio brinca, la flecha hacia el rival patea y la contraria aleja.
- **Se entiende sin explicar** («que quede muy claro»): cada botón trae su dibujo y una palabra (mantén · toca · en el aire), se prende solo cuando sirve y la flecha de ATRÁS siempre apunta a donde te vas a mover. Tocar PATADA en el piso hace brillar
  BRINCA. En la entrada se ven TUS botones apretándose mientras tu personaje hace la jugada (`DEDO`, `lec`), y en la espera la práctica va de uno en uno (`PASOS`).
- **Un solo golpe es un punto.** Quien falla cae agachado un momento (`NIVEL.cae`) y ahí está vendido. Si los pies chocan (`CHOCAN`), rebotan los dos; si se pegan a la vez, gana el punto quien iba más arriba.
- **15 segundos por ronda** (`LIMITE`); si se acaban, el punto es de quien esté más cerca de **la raya** de en medio (se dice en metros). Los últimos 5 s la raya se prende del color de quien va ganando. Iguales = se repite más juntos; si
  tampoco, o nadie tocó nada, lo decide la moneda de Vivi, una vez cada quien. Así esperar no sirve (simulado: quien solo espera gana 0 %, a lo loco máx. 8 %).
- **Sencillo, a propósito**: sin poderes, sin cargar la patada y sin nada al azar.
- Reglas en Studio: Dificultad (`NIVEL`: qué tan rápido va todo), **con cuántos puntos se gana** (`options.patadas.meta` 3 · 5 · 7, por defecto 5; `MesaOwn.meta`, el mismo campo que La bandera).
  Berries 50 / 25. Sin Kamikaze. A 5, sin la entrada: como minuto y medio.
- El teléfono manda `{ r, n, a: "b" | "p" | "r", t }` (con ATRÁS apretado, otro `r` cada que caes: `sigue`) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono, en pasitos de 10 ms; la sala cierra `GRACIA` 320 ms atrás. Lo tuyo se ve al instante; la patada que le das al otro se enseña 120 ms
  después (`DUDA`), por si se quitó y viene en camino.
- La última patada: quien pierde vuela hasta la casa de enfrente y deja su hoyo en la pared; por fin llueve en Alabasta y sale el arcoíris.
- `patadas-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-patadas.mjs [--sim]`) · `patadas.js` = director, poses, cámara, podio · `mundo.js` = plaza, público, la pata que se estira, golpes, lluvia, todo en código · `patadas-bot.js` ·
  `patadas-audio.js`. Trajes `sanji`, `mr2_coral` (el de Mr. 2 sin rosa: OBS lo borraba) y `vivi` en `motor/ropa.js`. Se practica solo mientras llega el rival, aunque haya una sola persona en la mesa.
- Probar: `/juegos/patadas/index.html#prueba=1&d=2&meta=5` (`&yo=2` = tú eres Mr. 2, `&ver=1` = los dos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lado=1` = acostado, `&lag=160`,
  `&a=@uno&b=@dos` = nombres).

### 🥊 La batalla de Marineford (`marineford`)

Pelea tipo Smash, mesa de 2 a 4 en vivo (dueño 2027-01-01: «pelea estilo Smash»; «Flash Party… quisiera copiarles todo, ellos ya resolvieron todo»; aprobó los controles: «todo funcionó súper bien de los controles»). En la plaza rota de Marineford, con el
patíbulo, la ola congelada y el Moby Dick, **Ohara chan de Sengoku** (Buda gigante) da la señal. Entrada de 16 s con tres jugadas de muestra. Medidas de Flash Party y plan: `docs/batalla-de-marineford/`.

- **El manejo ya lo aprobó: no cambiarlo sin que lo pida.** Palanca a la izquierda y a la derecha **Ataque, Especial, Brinco y Defensa**. Tocar Ataque = golpe (con la palanca cambia); **deslizarlo = golpe fuerte hacia ese lado (también arriba y abajo) y mantenerlo lo carga**. Defensa = escudo;
  deslizarla = agarrar y, en el aire, esquivar. En computadora también con teclado (las teclas salen en los botones y en el menú de golpes, que se puede abrir mientras se espera).
- **Cada golpe sube tu %** y mientras más %, más lejos vuelas. Quien sale del escenario pierde una vida y regresa con las llamas de Marco. Sin objetos, sin ayudas y nada al azar.
- **Cada quien escoge en su teléfono** (15 s; si no escoge, le toca uno) uno de **8 peleadores** (`PERSONAJES`; quiere muchos más, de 4 en 4); se vale repetir. Cada uno pega distinto y todos tienen con qué volver (doble brinco, Especial para arriba y agarrarse de la orilla): es regla del
  dueño, también para los que se agreguen.
- **Cada quien pelea distinto de verdad** (dueño 2027-01-02: «muchos personajes tienen ataques muy similares… el b para al lado es muy parecido en todos»): una regla propia, una debilidad y **nadie repite el golpe de otro en el mismo botón** (lo revisa la prueba; un peleador nuevo también). Plan: `habilidades-unicas.md`.
  - **Luffy** lo que pega se corta con otro golpe o un brinco (cada uno una vez, nunca sin fin); su brazo se engancha y se jala, también de la orilla · **Ace** deja ardiendo (no se junta), prende el piso y sus luciérnagas truenan con su fuego · **Mihawk** pega ×1.3 con la punta y menos de cerca; tres tajos
    picándole tres veces · **Crocodile** seca (corres y brincas menos), pone arena pesada y agarra de lejos; a quien ya está seco, el garfio se le resbala · **Kizaru** rayo al instante, espejo que lo parte en tres (se lo pueden romper) y aparece en otro lado; el más ligero.
  - **Hancock** su corazón te voltea y el Mero Mero solo agarra a quien la está VIENDO; a la piedra los golpes chicos casi no le hacen; Salome se queda de piso · **Buggy** deja su mano lejos y al llamarla pega por atrás (sin ella llega a la mitad), carrito que se maneja, bomba que cualquiera patea ·
    **Barbablanca** sus grietas truenan un rato después y jala el aire para meterte en ellas (no tira a nadie del piso).
- **Nadie se queda sin jugar**: hecho piedra dura ~1.4 s, picarle a los botones lo acorta, el escudo lo para y no te vuelve a pasar en `INMUNE` 5 s.
- **Repetir un solo especial no gana** (también lo revisa la prueba): si uno gana de más así, se le sube lo que tarda en acabar, no se le baja el `dano`.
- **Balance medido** (no mover un número sin volver a simular): cada peleador gana entre 45 y 55 %; se sale volando a ~122 %; cayéndose sin doble brinco regresan 98–100 de cada 100 veces.
- Gana el último con vidas. Si se acaba el tiempo, quien tenga más; iguales en primer lugar = **muerte súbita** solo entre ellos (una vida, 150 %). Nunca hay empate. `score` = a cuántos sacó. Si nadie toca nada en ~50 s, se acaba.
- **Lo difícil: que se sienta al instante con internet.** El motor va en cuadros de 1/60 s y saca SIEMPRE lo mismo. El teléfono manda lo que tocó y en qué cuadro (`{ q, n, x, y, h, k, d, c }`); la sala lo reparte en chiquito (`ligero`) y manda la pelea completa cada `LATIDO` 500 ms. Cada teléfono dibuja lo
  suyo de una vez y, cuando llega lo de otro, regresa a una foto y vuelve a contar (`crearEspejo`). Nada de `Math.sin` ni azar del navegador en lo que se cuenta.
- Reglas en Studio (`MARINEFORD_OPTIONS`, los mismos valores que `ESCOGIBLE`; salen por `countsOf` en la mesa, Juego rápido e Invitar a jugar): Dificultad (`NIVEL`: qué tanto avientan los golpes y qué tan buenas son las computadoras), **vidas** 1 · 2 · **3** · 5 y **cuánto dura** 2 · 3 · **4** · 6 minutos.
  Viene **acostado** en la app instalada y como traiga el teléfono en el navegador; cada quien lo cambia ahí mismo y también oculta el chat del live («Cada quien acomoda su pantalla»). Berries 50 / 25 / 15 / 10. **Sin Kamikaze ni Maldad.** Con 3 vidas en Normal, ~3 minutos más la entrada.
- **Música = `musica.mp3`**, la canción que escogió el dueño (2027-01-02): empieza desde el principio en «¡Pelea!», suena completa y luego repite del segundo 42 al 95 sin que se note (ese corte ya va hecho en el archivo); va un poco más rápida cuando a alguien le queda una vida. Si no baja, suena la tonada
  hecha con código. Otra canción en otro juego = `crearCancion` (`motor/sonido.js`) y su mp3 junto al `index.html`: se calla sola al cerrar el juego.
- **Cómo se mueven** (dueño 2027-01-02: «que se vean más profesionales… no solo estirar mucho la pierna haciéndola grande, no quiero que afectes el hitbox»; `marineford-anima.js`): en cada golpe trabaja TODO el cuerpo (se prepara, pega y regresa), distinto en cada peleador. Solo Luffy se
  estira (y el garfio de Crocodile en sus golpes largos); los demás llegan con el cuerpo y lo que falta lo cubre la estela, del tamaño de lo que pega. Es puro dibujo: a qué le pega y cuándo lo dicen `marineford-pelea.js` y `marineford-peleadores.js`, y los tiempos de las poses salen de ahí (`marcas`).
- `marineford-reglas.js` (contrato de la sala; `cloudflare-juegos/prueba-marineford.mjs [peleas]`) · `marineford-pelea.js` = el motor · `marineford-peleadores.js` = los números y golpes de cada quien · `marineford-gente.js` = cómo se dibuja cada golpe · `marineford-anima.js` = poses, tiempos y estelas · `mundo.js` = Marineford, todo en código · `marineford.js` = control,
  cámara, escoger, entrada, podio · `marineford-bot.js` · `marineford-audio.js`. **Un peleador nuevo** = sus números en `peleadores`, su dibujo en `gente`, sus poses en `anima` (una por golpe; la que falte usa una genérica), su renglón en `LEJOS` y su jugada en `MAÑA` de `marineford-bot.js` (si la computadora no sabe usar su regla, la simulación miente) y volver a correr la prueba. Todo lo que el motor ya sabe hacer
  con solo ponerlo en un golpe o en un tiro está explicado hasta arriba de `marineford-peleadores.js`. Quien tiene traje propio pelea con él puesto.
- Probar: `/juegos/marineford/index.html#prueba=1&d=2&vidas=3&dura=240` (`&w=ace` = tu peleador, `&a=@uno,@dos,…` = de 2 a 4 nombres, `&yo=2`, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = esperando a alguien, `&lag=160`, `&lado=1` = acostado).

### 🎯 Sogeking contra Van Augur (`sogeking`)

1 contra 1 de francotiradores, en primera persona (dueño 2026-12-31: Kizaru y espadas «fueron un éxito», pidió más así y escogió este primero: «hermoso, profesional, pensado para mobile, con todas las opciones razonables
configurables»). En la Isla de los Francotiradores, **Ohara chan de Sogeking** (lugar 1, resortera) contra **Ohara chan de Van Augur** (lugar 2, rifle), cada quien en su azotea. Sin anfitrión: se presentan solos (quitó a Chopper: «no entiendo qué hace»).
Entrada de 21.9 s (dueño 2026-12-31: «es un 1 vs 1, quisiera que el intro fuera muchísimo mejor… premium»): la cámara llega a ras del mar · Van Augur le da a tres blancos en tres islas · Sogeking cae del cielo y le quema la vela a
Barbanegra (el hoyo se queda toda la partida, `agujerea`) · cara a cara con la pantalla partida y VS, y los dos tiros chocan en medio · dos jugadas de muestra. Van parados ARRIBA del murito y sin escondites (`mundo.limpia`): detrás se
veían «dentro de una pared gris».

- **Un pulgar camina y el otro apunta** (`motor/mira.js`, el de Dressrosa); en el teléfono, parado o acostado. Un solo botón: **MANTENER = se abre la mira, SOLTAR = sale el tiro**. Si enfrente está tu propio escondite, soltar solo
  baja el arma. En computadora: ratón, WASD y clic. Al soltar en el teléfono vale a donde apuntabas un instante antes (`TEMBLOR` 75 ms), para que levantar el dedo no mueva el tiro.
- **En computadora** (dueño 2027-01-01: «se va chueco los disparos»): dos formas: mantener el clic izquierdo y soltarlo, o apuntar con el derecho y disparar con el izquierdo (`dos`; `clics` de `motor/mira.js`). El ratón gira igual de lado que
  para arriba, sin el freno sobre el rival (`iman` es solo para el pulgar), y queda atrapado entre rondas.
- **El tiro va a donde apuntabas justo al soltar** (`jala` / `fijo`): lo que se mueva después ya no cuenta. Al disparar la vista NO se levanta (solo se abre tantito) y la bala se ve irse por el centro de la mira: antes salía de abajo y parecía
  chueca, hasta 265 px. No regresar el culatazo a la cámara.
- **Pura puntería, nada al azar**: el tiro va derecho a donde está la mira. Desde Normal no perdona nada (`mas` 0). Después de cada tiro se recarga (`recarga`): ahí es cuando conviene taparse. Nada de poderes ni botones de más.
- **Como en Valorant o CS** (dueño 2026-12-31: «salgo de la caja para engañarlo y aun así alcanza a matarme aunque sé que no me debió haber dado»): le das a lo que ves en tu mira, la bala llega en 0.14 s (`VUELO`) y, **si a esa hora el
  otro ya estaba tapado EN SU PANTALLA, no le da** (`tapado`): así, asomarse y meterse gasta el tiro del otro («¡Lo hiciste fallar!», `esq`, y en el podio cuántas esquivó). Al descubierto, correr no salva. Antes contaba dónde lo
  veía quien disparaba hasta 0.75 s atrás. Probó en idea una bala lenta y NO: la quiere casi instantánea.
- **Primero el golpe, luego la película**: 0.95 s (`VIVO`) tal como pasó, desde donde estaba cada quien, y después la bala con el letrero «Repetición» (`golpeVivo`, `caida`).
- **Solo cuenta la cabeza** (dueño 2026-12-31: «solo mueres si te disparan en la cabeza»; antes también el cuerpo): al cuerpo sale «¡Al cuerpo no cuenta!» (`h.cuerpo`). Sombreros, picos y alas nunca cuentan, así que un traje propio no da
  desventaja: medidos desde el centro, las alas de la Cabra demonio llegan a 1.37 m, el sombrero de Van Augur a 1.33 y los picos de Sogeking a 1.34.
- **Un tiro gana la ronda.** Los escondites aguantan `aguante` tiros y se rompen; al acabarse el tiempo se caen todos y quedan 15 s (`REMATE`). Si se dan casi a la vez (`CASI` 70 ms), nadie suma y se repite.
- **Las dos azoteas son iguales** y cambian en cada ronda (`PLANOS`, 6 acomodos). La aspillera tiene ventana: por ahí tiras y por ahí te dan. `escondites.js` lo usan las reglas y el dibujo: lo que se ve es lo que tapa.
  - **Un tiro pasa por donde se ve libre** (dueño 2026-12-31: «puedo apuntar pero me sale la línea»): lo que tapa (`FORMA`) sigue el dibujo (`ARMA` en `mundo.js`), entero y ya golpeado (`golpeado`); cambiar uno = cambiar el otro. Antes era un bloque completo y había
    pared invisible. Para caminar sí es el bloque (`TIPOS`). Al tuyo se le perdona la orilla (`ORILLA`). Si de verdad te tapa, al apuntar sale «Tu escondite tapa · asómate ▶» con el lado más cercano (`asomate`); ya no hay rayita.
- **Todo se escoge** (`options.sogeking` = `SOGEKING_OPTIONS`, los mismos valores que `ESCOGE` en las reglas; con `countsOf`, igual que Kizaru): rondas para ganar 3 · **5** · 7, tiros para ganar la ronda **1** · 2 · 3, tiros que aguanta un
  escondite 1 · **2** · 4 · no se rompen (0), segundos por ronda 30 · **45** · 60 · 90 y distancia cerca · **normal** · lejos (17 / 25 / 36 m), además de la dificultad (`NIVEL`: recarga, cuánto perdona, cuánto ayuda la mira, cuánto
  se mueve sola y si se ve el destello de quien te apunta).
- **Lo que viste es lo que cuenta**: como en Dressrosa, cada teléfono manda dónde está (`{ q, t, c, p, g, a, m }`) y la sala revisa que se pueda; el tiro manda además `f: 1` y `e` = dónde VEÍA al rival, y la sala revisa que
  sí haya estado ahí hace un momento (`ATRAS`). Al llegarle una bala, el teléfono avisa luego luego dónde está y con eso se decide (`decide`); si no contesta, espera `GRACIA` 320 ms. Gana quien disparó primero, no quien tiene mejor internet.
- **En el stream** se ve a los dos a la vez, cada quien en su mitad (arriba y abajo; en pantallas anchas, lado a lado), con lo que ven por la mira. Al caer alguien se ve en su mitad y luego la repetición con la bala; sale volando de 3 formas. En tu
  teléfono no hay letrero sobre el rival (diría dónde se esconde): los nombres van arriba. Quien vea el stream sí ve al otro, pero con el retraso de la transmisión.
- Berries 50 / 25. Sin Kamikaze. A 5 rondas en Normal, ~2:15 más la entrada (simulado).
- `sogeking-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-sogeking.mjs`) · `escondites.js` = azoteas, qué tapa y a qué le pega un tiro · `sogeking.js` = control, cámaras, entrada, bala, podio · `mundo.js` = isla, torres, escondites, la
  balsa de Barbanegra · `armas.js` = resortera y rifle, todo en código · `sogeking-bot.js` · `sogeking-audio.js`. Trajes `sogeking` y `augur` en `motor/ropa.js`. Mientras llega el rival se practica con dianas.
- Probar: `/juegos/sogeking/index.html#prueba=1&d=2` (`&rondas=5&vidas=1&aguante=2&dura=45&lejos=2` = las opciones, `&yo=2` = tú eres Van Augur, `&ver=1` = los dos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada,
  `&espera=1` = la espera, `&lag=160`, `&lado=1` = acostado, `&a=@uno,@dos` = nombres).

### 🔪 El corte de Sanji (`corte`)

**2 contra 2**, el primer juego de equipos (dueño 2026-12-28: «entre dos parten la carne justo a la mitad… que todo se vea hermoso y profesional»; es *Prime Cut* de Super Mario Party Jamboree). En la cubierta del
Baratie, los cuatro van de cocineros y **Ohara chan de Sanji** es el anfitrión. Entrada de 19.7 s: el Baratie, Sanji, su patada al rey marino que se quería comer la carne, las dos parejas y un corte de muestra chueco y uno perfecto.

- **Un solo control: mover TU punta del cuchillo** (arrastrar en cualquier parte, ← → o A/D). Uno lleva la de cerca y su pareja la de lejos: entre los dos ponen la línea. A los 10 s se corta donde quedó.
- 3 cortes, cada uno con otra carne (la misma para las dos parejas). **Cada corte se califica ahí mismo** (dueño 2027-01-01: «así para el tercer corte habrá más tensión»; antes los 3 platos salían juntos al final): después de la sierra
  salen los dos platos con sus números («49.6 | 50.4»), quién ganó y cómo van. Gana el corte quien quedó más cerca de 50 y 50, con lo mismo que se ve en pantalla (décimas). El marcador también va en el reloj mientras cortan.
- **El último corte vale doble** (`vale`): con 2 a 0 el otro equipo todavía puede empatar, así que el tercero siempre importa. Atardece, el letrero dice qué se juega (`enJuego`) y los números tardan más en pararse (`PLATOS.lento`). Empatados después de
  los 3 = una carne más (máx. 3). Los que pierden lavan los platos. `score` = puntos (`cuenta`), no cortes. ~1:35 en total con la entrada.
- **Parejas = el color del lugar**: 0 y 1 rojo, 2 y 3 azul (`lugares` de `create`, los manda la sala). `teamsOf` / `turnTeams` (`lib/chests/teams.ts`); en Studio y en «Invitar a jugar», **«Cambiar parejas»** pasa por todas las
  combinaciones (`op: mesa_teams` / `teams`). Con 2 o 3 personas, a quien le falta pareja le ayuda un cocinero (Patty o Carne) que llega cerca, nunca exacto, y es igual para los dos equipos; con 2 van uno contra uno. También ayuda a quien no
  toca nada en 6 s (`AUSENTE`).
- **Premios y Berries**: cada uno de los dos que ganan se lleva lo suyo (40 / 10 por persona, se cambia en Reglas). Un premio puesto en la mesa es para UNA persona: para los dos hay que poner dos (`givePrizes`).
- Reglas en Studio: solo Dificultad (`MENU`: carnes parejas → formas raras; en Extremo es más chica y el plato gira). Sin Kamikaze (`hasKamikaze`).
- **Nadie espera a nadie**: el teléfono manda `{ r, n, x, t }` mientras se mueve (tu punta va al instante) y al acabarse el tiempo repite `f: 1` = «aquí quedó»; la sala corta en cuanto tiene la de todos o a los `GRACIA` 600 ms, mientras ya se
  ve la sierra. Qué carne sigue y cuánto salió ese corte NUNCA salen en `view` antes de sus platos.
- Quien va del lado de lejos ve su tabla volteada, para tener siempre su punta de su lado (`giro`, `DIR`). Cómo se ve: teléfono parado = tu tabla en grande y la de los otros en una franja · acostado y computadora = las dos juntas ·
  OBS = una arriba y otra abajo.
- `corte-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-corte.mjs`) · `corte.js` = control, director, cámaras, podio · `carne.js` = la carne como figura que de verdad se parte por la línea · `mundo.js` = Baratie, tablas, cuchillo, rey marino,
  platos, todo en código · `corte-bot.js` · `corte-audio.js`. Trajes `sanji` y `cocinero` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- **Otro juego de equipos**: `table.teams: true` en `GAMES` y su forma de repartir en `teamsOf`; con eso Studio, la Sala, OBS, los premios y las Berries ya lo tratan por equipos (`isTeamGame`, `placeText`, `berryLabels`).
- Probar: `/juegos/corte/index.html#prueba=1&d=2` (`&yo=2` = del lado de lejos, `&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos,@tres,@cuatro` = nombres).

### ⚽ Futbol pirata (`futbol`)

**De 1 contra 1 a 4 contra 4**, mesa de 2 a 8 en vivo (dueño 2026-12-31, de `docs/juegos-ideas-6.md`: juegos «competitivos, que el ser bueno se recompense ganando»; la base es *HaxBall* y el corto de One Piece *Dream Soccer King*). La final de la Copa
Grand Line, en una playa: los **Piratas de Luffy** (rojo) contra los **Piratas de Buggy** (azul). **Ohara chan de Koby** cuida las dos porterías y **Ohara chan de Helmeppo** pita desde su torre. Entrada de 15.8 s con una jugada de muestra (uno se
barre y lo burlan, pase al compañero y gol de primera).

- **Palanca y tres botones, todo de UN toque, que cambian según tengas el balón** (como EA FC Mobile, Mini Football y Mario Strikers). Dueño 2026-12-31, al probar la primera versión (un solo botón: tocar = pase, mantener = tirazo): «no me sentí jugando con la
  movilidad… se me queda cargando… no sé cómo hacer pases… no hay forma de burlar». **Nunca volver a un tiro que se carga.** También WASD + J K L, o flechas + Z X C; Espacio y Enter = el rojo.
  - **Con el balón**: **Pase** = se va solo con el compañero marcado (aro azul y puntitos; la palanca escoge a cuál, `receptor`; el pase lo va siguiendo un poco, `SIGUE_A`) · **Tiro** = sale al instante y siempre va al marco; la palanca escoge el lado (`blanco`, la dianita
    amarilla) · **Burlar** = giro y jalón de `BURLA` 270 ms: nadie te lo quita, pasas a través, y si alguien se barrió se va de largo (`BURLADO`) y tú corres más (`LIBRE`). Uno cada `DESCANSA` 1.7 s: quien se espera a que lo gastes, te lo quita.
  - **Sin el balón**: **Pídela** (la computadora de tu equipo te la pasa; a una persona le sale «¡Aquí!») · **Quitar** = barrida que se acomoda sola hacia el balón; si fallas te quedas tirado `FALLA` 420 ms · **Pique** = el mismo jalón. En 1 contra 1 no sale el azul.
  - **De primera**: si aprietas Tiro o Pase mientras el pase viene en camino, sale en cuanto te llega (el tiro va más fuerte). Y apretar Quitar justo cuando ya lo ganaste no lo tira sin querer.
  - Se arranca y se frena en ~0.1 s (`JALA`): se siente el peso. Sin poderes, a propósito.
- **El público avienta cosas** (dueño 2026-12-31: «sería divertido que en ciertas dificultades tengamos espectadores que tiren cosas»; `s.pub`, `avienta`, `basura`): en **Difícil**, cáscaras de plátano (si la pisas corriendo te resbalas y se te sale el balón; duran
  `CASCARA` 8 s o hasta que alguien la pisa); en **Extremo**, también **tomatazos** a donde están parados uno de cada equipo (tumba a quien siga en el círculo). En Fácil y Normal, nada.
  - Todo se ve venir `VISTA` 1.1 s antes (círculo amarillo = cáscara, rojo = tomate) y cae parejo: cada cáscara trae su espejo del otro lado. Nunca junto a las porterías (`LEJOS_P`) ni en el saque, máximo `TOPE` 4 a la vez, y cada gol limpia la cancha. **Al balón no le
    hace nada, y burlar o el pique te salvan.** Los que juegan solos le sacan la vuelta (`esquiva`), no siempre.
  - Interruptor **«El público avienta cosas»** (`options.futbol.publico`, `MesaOwn.publico`, `publicoOn` / `publicoTo`): null = según la dificultad; prendido en Fácil o Normal, solo cáscaras. Apagado, el juego no trae ni un dato de más. Qué cae y dónde lo escoge la sala (`rng`, `prox`: NUNCA salen en `view`).
- **El balón nunca sale**: rebota en las paredes. Un tiro que le pega a alguien rebota (`DURO`); lo demás es de quien lo toque.
- **Koby no es de nadie: es pura cuenta**, igual en las dos porterías. Ataja casi todo lo de lejos; de cerca se va hacia donde ve quien trae el balón: ver para un lado y tirar al otro lo engaña. En un gol de oro muy largo (`CANSA` 25 s) se cansa y se va.
- Gana quien tenga más goles al acabarse el tiempo; empatados, **gol de oro**: el siguiente gana. **El marcador ES el resultado.** En el podio sale ⚽ el goleador y quién burló más o quitó más balones (no dan nada).
- **Equipos** (`reparte`; `teamsOf` en `lib/chests/teams.ts`): los lugares se van turnando, rojo y azul, para que siempre queden parejos; si alguien no llegó, se pasa el último. **«Cambiar equipos»** (`mixText`) los arma de otra forma. Con número impar completa una
  «Computadora» (va al final de `players`, `compu`; no sale en `places`), que también juega por quien no toca nada en `AUSENTE` 8 s. **La cancha crece parejo con la gente** (`CANCHA`; dueño 2027-01-01: «que la pista crezca
  proporcional… cuando somos muchos hay mucho desmadre»): ~57 m² por persona, en 1 contra 1 y 2 contra 2, y ~76 en 3 contra 3 (27 × 17 m) y 4 contra 4 (31 × 20 m), que pidió todavía más grandes (antes, 35 en 4 contra 4). La portería se abre un poco y las computadoras se abren más.
- **Tu equipo siempre ataca hacia la derecha** (pantalla ancha) o hacia arriba (parada): la cámara y la palanca se voltean juntas (`giroDe`).
- **Cámara** (`toma`; dueño 2027-01-01: «no veremos toda la gente, nomás a la gente que trae la pelota»): OBS y quien mira van de cerca con la pelota y quien la trae, NUNCA toda la cancha (la excepción a «si el lugar cabe, se ve completo»). Quien juega
  se ve a sí; si la pelota queda fuera de su pantalla, un globo en la orilla dice de qué lado está, con el color del equipo que la trae (`globito`, `#pelota`).
- **Lo difícil: el balón es de todos.** Nadie manda su posición ni si lo tocó: el teléfono manda `{ q, t, d, g, j }` (número, hora, rumbo, 1 = tiro o quitar / 2 = pase o pídela / 3 = burlar o pique, a quién se la pasa) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono
  (pasitos de `PASO` 25 ms, `GRACIA` 160 ms). Lo tuyo se ve al instante; un robo, una burla o una atajada se anuncian cuando la sala lo confirmó o ya pasó `SEGURO` 260 ms, y un gol, 400. Medido con internet lento: el balón va a ~15 cm del de la sala y casi nada de lo anunciado se deshace (< 1 %). El azar (`rng`) NUNCA sale en `view`.
- Reglas en Studio: Dificultad (`NIVEL`: qué tan rápido corren, qué tan bueno es Koby y el ancho de la portería), **cuánto dura** (`options.futbol.dura` 60 · 120 · 180 s, por defecto 120; `MesaOwn.dura`) y si el público avienta cosas.
  Berries 40 a cada quien del equipo ganador y 10 a cada quien del otro. **Sin Kamikaze** (es de equipos). ~3 minutos en total a 2 minutos; en Normal, de 6 a 10 goles con computadoras (medido: no mover a Koby, las porterías ni la cancha sin volver a simular).
- `futbol-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-futbol.mjs [partidas] [--sim]`) · `futbol.js` = control, balón, gente, Koby, cámaras, podio · `mundo.js` = playa, gradas, cancha, porterías con red, balón, todo en código · `futbol-bot.js` (piensa con `piensa` de las reglas) ·
  `futbol-audio.js`. Trajes `koby`, `helmeppo`, `crack` y `crack_payaso` en `motor/ropa.js`. Se practica solo mientras llegan los demás, aunque haya una sola persona en la mesa.
- Probar: `/juegos/futbol/index.html#prueba=1&d=2&dura=120` (`&publico=1` o `0` = que el público aviente o no, `&a=@uno,@dos,…` = de 1 a 8 nombres, `&yo=2` = vas con Buggy, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lado=1` = acostado, `&lag=160`).

### 🪢 La cuerda de Enies Lobby (`jala`)

**De 1 contra 1 a 4 contra 4**, mesa de 2 a 8 en vivo (dueño 2026-12-31: «todo tematizado, hermoso, profesional, con un intro muy bonito… pensando en que se jugará más en teléfono… con todas las reglas configurables»; es jalar la cuerda, como en
El juego del calamar). En los puentes de Enies Lobby, con el vacío en medio, la **banda de Luffy** (Luffy, Zoro, Nami y Franky) contra el **CP9** (Lucci, Kaku, Jabra y Kalifa). **Ohara chan de Spandam** pita desde su pilar, cuando se acuerda. Entrada de 20.5 s:
la Torre, Spandam se enreda solo, cada equipo con sus nombres, VS y una jugada de muestra.

- **UNA sola regla: pícale rápido al que brilla** (rehecho 2027-01-01; dueño: «no se entiende eso de mantener… yo lo pensaba más de dar taps rápidos y que va variando»; nunca volver al silbato, a mantener ni a «un toque por botón»). Cuatro botones (carne,
  ancla, sombrero, calavera; también D F J K): brilla uno y cada toque es un jalón; cada 2 o 3 s brilla otro, a veces dos (uno por pulgar) y a media ronda y al final los cuatro se vuelven **uno gigante** (`TODOS`: cuenta toda la pantalla). Lo que brilla es lo MISMO para todos (`serie`).
- **El primer toque al cambiarse es un tirón** (`TIRON`: hasta 7 toques si fue rápido): por eso gana quien se fija y no solo quien pica más. Darle a uno apagado = te resbalas; recién que cambia se perdona el de antes (`perdona`); en Fácil nadie se resbala. Nadie suma más de `TOPE` 15 por
  segundo (botones turbo), y picarle a los cuatro a la vez sale peor.
- Quien mira y OBS ven qué botón brilla, en chiquito abajo (`VE`).
- Cae el equipo al que le llevan el nudo hasta la orilla; si se acaba el tiempo, el que tenga la cuerda más lejos. Los últimos 7 s, el gigante y vale doble. Quien cae rebota en una lona del Going Merry. **Cuenta el PROMEDIO del equipo** (`reparte`: pares contra nones): dos
  contra uno es parejo. Nada al azar que ayude a alguien y sin poderes, a propósito. Por quien no toca nada en `AUSENTE` 3.5 s juega la computadora.
- **Al final, cuánto aportó cada quien** (dueño: «quiero mostrar… cómo la gente aportó a la victoria o derrota»), en los DOS equipos: su % de la fuerza del equipo (suma 100, `aporte`), sus **Doriki** (`doriki` = lo que de verdad movió la cuerda por segundo; es su marca en el
  ranking), toques, toques por segundo y resbalones; más quién fue el más fuerte, los mejores reflejos, la mejor racha, y la gráfica de cómo se movió la cuerda.
- Reglas en Studio (`JALA_OPTIONS`, los mismos valores que `ESCOGE`): Dificultad (`NIVEL`: cada cuánto cambia, cuántas veces brillan dos, cuánto se perdona y cuánto cuesta resbalarse), rondas para ganar 1 · **2** · 3, segundos por ronda 20 · **30** · 45 y acostado en el teléfono
  (apagado). Salen también en «Cambiar», Juego rápido e Invitar a jugar. Berries 40 a cada quien del equipo ganador y 10 a cada quien del otro. **Sin Kamikaze.** ~2 minutos con la entrada.
- **Trampas** (Studio → La cuerda → Trampas; `lib/chests/pulls.ts` puro, `PullsView`, `GET ?taps=1&game=jala`): se cambia de botón en menos de 230 ms en promedio, más de 17 toques por segundo, siempre al mismo ritmo, los mismos 4 puntos, la misma duración o toques inventados por la
  página. Una señal = «Revisar»; dos = «Casi seguro programa». **Solo avisa.** Límites (`PULL_LIMIT`) por ajustar con partidas reales; las partidas de antes del cambio (`v: 1`) ya no se leen.
- **Nadie manda cuánto jaló**: el teléfono manda sus toques de a montoncitos (`{ l: [[número, hora, botón], …] }`, cada ~55 ms) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono, toque por toque (`GRACIA` 300 ms). Lo que va a brillar (`prox`) se sabe `VISTA` 900 ms antes, para que
  cambie a la vez en todos; eso, el azar y cómo toca cada quien (`toques`) NUNCA salen en `view`.
- **Balance medido** (no mover sin volver a simular): iguales, cada equipo gana ~50 % y la cuerda se voltea ~3 veces por ronda; 7 toques por segundo le gana casi siempre a 6.5.
- `jala-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-jala.mjs [partidas] [--sim]`) · `jala.js` = botones, director, gente, cámara, resultados · `mundo.js` = puentes, vacío, cuerda, público, Going Merry, todo en código (usa piezas de `manotas/mundo.js`: cambiarlas cambia los dos) ·
  `jala-bot.js` · `jala-audio.js`. Trajes `kaku`, `jabra` y `kalifa` en `motor/ropa.js`. Se practica solo mientras llegan los demás, aunque haya una sola persona.
- Probar: `/juegos/jala/index.html#prueba=1&d=2&g=2&dura=30` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&yo=2` = vas con el CP9, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lado=1` = acostado, `&lag=160`).

### 🃏 La carta enterrada (`carta`)

Mesa de 4 en vivo (dueño 2026-12-27: «4 jugadores en un área para buscar la carta enterrada; podrán escarbar para ver si están en el lugar correcto o
molestar a su enemigo… profesional, hermosa, premium»). En una isla con las ruinas de Shandora y su campana de oro, **Ohara chan de Robin** en su
Poneglyph avisa que hay una carta enterrada; los cuatro van de exploradores (pañuelo con calavera de su color) y con pala.

- **Se camina** (palanca; también WASD/flechas) y hay botones: **Escarbar** (Espacio), **Golpear** (J) y, si traes una, **Bomba** (K). Cada hoyo es
  **UNA palada** (dueño 2026-12-27: probó con dos y regresó a una) y deja una bandera que ven TODOS: Frío · Tibio · Caliente · ¡Ardiendo! El palazo manda volando al rival (cerca de la
  orilla, al agua: tarda más en volver).
- **Quien le atina destapa el cofre y empieza la batalla campal**: cada quien llena SU barra a paladas (12–20; `co` 0–100) y quien la llena se la lleva.
  **La barra nunca baja sola ni con un palazo** (solo te tumba); **solo una bomba** te quita un pedazo (`quita` 20–26). A los demás les da un impulso
  para llegar. En la batalla ya nadie hace hoyos.
- **Sin límite de tiempo**, ni buscando ni en la pelea (dueño 2026-12-27; `until` = `NUNCA`). Solo si NADIE toca nada en `QUIETOS` (90 s: todos se
  fueron) se cierra esa carta, para que la mesa no se quede colgada. Los hoyos van más juntos (`SEPARA`) que `atina`: ninguno puede tapar la carta.
- **Lo que se ve es lo que cuenta** (dueño: «afinar los hitbox»): el cofre es sólido (`SOLIDO` .9; `rodea()` en `donde()`: te resbalas por su orilla, y al
  salir hace a un lado a quien esté encima), el aro dorado en el piso es desde donde le alcanzas (`ALCANCE_COFRE`), el palazo llega enfrente lo que mide la
  pala (`ALCANCE` 1.65) y atrás o a los lados solo si está pegado (`ATRAS_PEGA` 1.1), y el círculo rojo de la bomba perdona en la pura orilla (`ORILLA`).
- **Al ganar nadie toca el cofre**: queda en medio y de frente, quien ganó a un lado y los demás en fila; llegan dándole la vuelta (`foto`, `acomoda`).
- **Bombas de Buggy = arma, ya no trampa**: asoman en la arena (las ven todos), escarbas junto a una y la traes en la cabeza (una a la vez). Al aventarla
  cae en el cofre si alcanza (`TIRO` 7), si no en el rival más cercano; avisa con un círculo rojo y a los `MECHA` 1.05 s marea `ATURDE` 2.1 s a TODOS
  los del círculo, también a quien la aventó. En la batalla sale otra cada ~4 s, a unos pasos del cofre. También hay carne enterrada (corres más).
- Si tardan, Robin enseña un círculo, luego otro más chico y al final casi el lugar exacto.
- **Sacrificio por carta** (dueño 2026-12-27: «cuando inicie la otra ronda deberían poder volver a jugar» y «no se entiende qué pasó»): los dos que vuelan
  quedan fuera SOLO de esa carta y regresan en la siguiente, y en cada carta se puede uno sacrificar otra vez. Si jugaban tres, quien queda
  se lleva esa carta. **Se ve en una escena aparte** (`reune()` en `carta.js`, `mundo.escena`): destello blanco, todos juntos de frente en el centro (quien se enciende
  adelante, los demás en fila), y otro destello para seguir donde iban; igual en los teléfonos y en OBS. Antes la cámara los perseguía por toda la isla. El estado no cambia.
  Un juego nuevo donde NO se ve a todos a la vez necesita lo mismo.
- Reglas en Studio: Dificultad (`NIVEL`: tamaño de la isla, qué tan cerca hay que atinar, cuánto tarda la palada, la barra; en Difícil y Extremo las banderas se borran) y
  **con cuántas cartas se gana** (`options.carta.cartas` 1–3, por defecto 2): gana el PRIMERO que las junte (dueño 2026-12-28: «no importa si van 1 y 1, los otros
  tienen chance»): aunque vayan 1-1-1-1 siguen jugando TODOS, sin desempates. Antes eran N cartas fijas y solo jugaban el desempate los empatados.
  A 2 salen de 2 a 5 cartas: ~1:30 en Fácil, 2:10 en Normal, 2:50 en Difícil y 3:40 en Extremo; a 3, casi el doble (4 min en Normal). De noche = con esa carta alguien
  ya puede ganar. Si todos se fueron (`QUIETOS` y nadie la sacó) se acaba la partida. La carta es del juego: el premio son Berries por lugar, nada físico.
- **Dónde está la carta NUNCA sale en `view`** (`m`, `oc`, `rng`): ni el teléfono lo sabe hasta que alguien le atina.
- **Nadie manda su posición**: el teléfono manda rumbo (0–31) y hora, y `donde()` saca la MISMA cuenta en la sala y en los teléfonos; lo tuyo se mueve
  al instante (`yo` + `pend` en `carta.js`). `ligero` (opcional en el contrato) = caminar manda un pedacito a los demás, no todo el estado (~5 KB/s).
- `carta.js` = control, cámara y gente · `mundo.js` = isla, ruinas, mar, cofre, hoyos, luces, todo en código · `carta-bot.js` · `carta-audio.js`. Los
  nombres nunca se meten detrás de los letreros de arriba (`techo`). Pruebas: `cloudflare-juegos/prueba-carta.mjs [--sim]`.
- Probar: `/juegos/carta/index.html#prueba=1&d=2&c=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&lag=120` = como con internet).

### 💣 Bombazo en Alabasta (`bombas`)

Mesa de 4 en vivo (dueño 2026-12-27, `docs/boomberman.md`: el juego clásico de bombas). En un patio del palacio de Alabasta, con la torre del reloj y
**Ohara chan de Mr. 5** burlándose desde su balcón; los cuatro van vestidos de Alabasta con su color. **Solo lo clásico** (dueño: «no quiero agregar
funcionalidades extras… las mejores y más clásicas»): un toque de fuego y quedas fuera, sin vidas.

- **Se juega** con palanca (también cruceta del teclado) y un botón **Bomba** (Espacio); sale **Aventar** (J) solo si traes el puño. Truenan en cruz, el
  fuego se para en pilares y en el primer barril, y una bomba prende a otra. La esquina perdona: te acomoda solo en el carril.
- **Poderes** en los barriles: bomba (+1) · Mera Mera (más fuego) · carne (más rápido) · bota (patea) · puño de goma (avienta) · fantasma de Perona (algo
  malo 10 s y se pega al tocar; en Fácil no sale). Quien pierde suelta los poderes que traía (salen volando y caen
  regados, `suelta`: como en el clásico, el que va ganando tiene de dónde y el que va perdiendo también), se sube a un pato y avienta bombas desde la barda.
- **Balance medido de Super Bomberman 2** (video del dueño, 2026-12-27; se quejó de que «las bombas tenían mucha área y llenan casi toda la pantalla»): allá el
  patio empieza ~88 % lleno de cajas y cada tronido tapa 3 % al inicio y ~10–15 % ya avanzado; mecha 2.5 s, 3.75 casillas/s, rondas de ~1 min, ~12
  poderes. El nuestro tiene 9 casillas de ancho (allá 13), así que en Normal: `lleno` 0.88, `sale` 0.24, 1 casilla de alcance (2 en Difícil y Extremo),
  tope de 5 de fuego y 5 bombas (`TOPE_FUEGO`, `TOPE_BOMBAS`) y menos fruta (`PESO`). El pato avienta con el alcance del inicio.
- **Las piedras** (revisado contra los clásicos): cierran dos anillos en espiral y **PARAN** (`PARA`), queda un centro para pelear; solo si en `centro`
  segundos nadie gana, siguen hasta llenar todo. Así siempre hay ganador.
- **Los nombres van en una lista** (arriba en el teléfono, al lado acostado y en la computadora) con el color de cada quien, porque encima tapaban el patio
  (dueño); sobre el personaje solo «TÚ», y los de todos al empezar, al ganar y en el podio. Quien cae sale tachado.
- Reglas en Studio: Dificultad (`NIVEL`: velocidad, mecha, barriles, fantasmas, piedras) y **a cuántas rondas** (`options.bombas.gana` 1–3, por
  defecto 2). Si los últimos caen juntos, una ronda corta solo ellos. Con 2 rondas dura ~2.5 a 4 min en Normal.
- **Lo que hay en los barriles NUNCA sale en `view`** (`oc`, `rng`). Nadie manda su posición: rumbo y hora, y `donde()` saca la misma cuenta en la sala y
  en los teléfonos; `eco()` hace tronar a su hora lo que ya se sabe. `ligero` = caminar no manda todo el estado (~7 KB/s); la sala usa `schedule(true)`
  para no reescribir su despertador con cada paso.
- `bombas.js` = control, cámara y gente · `mundo.js` = patio, palacio, bombas, fuego, patos, todo en código · `bombas-bot.js` · `bombas-audio.js`. Se
  practica solo mientras llegan los demás. Pruebas: `cloudflare-juegos/prueba-bombas.mjs`.
- Probar: `/juegos/bombas/index.html#prueba=1&d=2&g=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&lag=160` = como con internet).

### ⚡ El Mantra de Enel (`mantra`)

Mesa de 2 a 4 en vivo (dueño 2026-12-27: «¿Qué carta es?… profesional, súper adictivo, competitivo, bien relacionado con One Piece»). Sobre el Arca Maxim,
en plena tormenta, **Ohara chan de Enel** (gorro, orejas largas, aro de tambores, bastón; sin patillas) enseña una carta tapada que se va aclarando; los
cuatro, con alitas de Skypiea, tocan quién es entre 4 nombres. Entrada de ~15 s: el Arca, Enel («Mi Mantra lo ve todo. ¿Y el tuyo?») y llega cada quien.

- **Un solo toque por carta**: mientras antes, más puntos (1,000 → 200), +100 al primero y racha (+50…+200). Si fallas, te cae el rayo y esa carta ya no. La
  última es dorada (vale doble). Empate en primer lugar = una carta más solo ellos (máx. 3); la decide el milisegundo.
- Cuatro formas de aclararse (`MODOS`): la nube se despeja · de cerca a lejos · pedazo por pedazo · relámpagos. En 6 etapas (`ETAPAS`), iguales y a la misma hora para todos.
- Reglas en Studio: Dificultad (`TIEMPO` 12 / 10 / 8.5 / 7 s por carta; también qué tan conocidos son los personajes y qué tanto se parecen los nombres) y
  **cuántas cartas** (`options.mantra.cartas` 5 / 6 / 8). Con 6 dura ~1:45. Kamikaze como en las demás mesas.
- **Las cartas salen solas del catálogo** (`lib/chests/mantra.ts`, región US): un personaje no se repite en la partida y sus otros nombres (`ALIAS`: Sogeking =
  Usopp) nunca salen como opción mala. `FUERA` = grupos y animales. El dibujo se recorta donde no se ve nombre, código ni «SAMPLE»; al final sale la carta completa.
- **Nadie sabe la respuesta antes de tiempo**: `mantraDeck` le manda a la sala las cartas con sus llaves y respuestas (`options.lote`, desde `rulesOf` de
  `lib/chests/tables.ts`; NUNCA sale en `view`). El teléfono baja antes los dibujos CIFRADOS (`GET /api/juegos/mantra/<token>`, una llave por etapa) y la sala
  suelta cada llave `VISTA` 400 ms antes. Así le sale a todos a la vez. Solo la prueba contra la computadora (`GET /api/juegos/mantra`) recibe todo.
- `mantra-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-mantra.mjs`) · `mantra.js` = director, cámara, gente, podio · `arte.js` = descifrar y las 4
  formas · `mundo.js` = Arca, nubes, marco, rayos, todo en código · `mantra-audio.js`. Trajes `enel` y `cielo` en `motor/ropa.js`.
- Probar: `/juegos/mantra/index.html#prueba=1&d=2&n=6` (`&ver=1` = todos solos, `&ya=1` = sin entrada, `&a=@uno,@dos,@tres` = nombres). Las cartas las
  da Ohara: necesita el servidor prendido.

### 🌉 El puente Bari Bari (`puente`)

Mesa de **2 a 8** en vivo (dueño 2026-12-31: «que se pueda hasta 8 personas»; antes 4) (dueño 2026-12-27: «El puente de cristal… puede que el mejor sea Bartolomeo por el cristal»). Al atardecer en Dressrosa (molinos,
girasoles, palacio), **Ohara chan de Bartolomeo** hace un puente con sus barreras: en cada fila hay dos y solo UNA aguanta. Entrada de ~12 s: el valle,
Bartolomeo llorando de emoción, el puente que se forma y una jugada de muestra (se cae, vuelve a empezar y se acuerda).

- **El camino es SECRETO: nunca se enseña**, ni al empezar, ni al final, ni sale en `view` (`camino`, `cierra`, `rng`) (dueño 2026-12-27: «que sea secreto y
  cuando se rompen los vidrios vuelves a aparecer; si muestras pueden hacer trampa y tomarle foto»; antes se enseñaba unos segundos). Solo se sabe pisando.
- **Todos a la vez** (no por turnos). Dos botones: Izquierda y Derecha (también tocar ese lado, ← → o A/D). La mala se rompe, caes y reapareces en la salida a
  los `VUELVE` 1.5 s, **mareado** viendo estrellas: 1.5 / 2 / 2.5 / 3 s sin poder brincar (`mareo`, dueño 2026-12-27: caerse no es quedar fuera, pero
  adivinar a lo loco cuesta). Nadie queda fuera (solo por kamikaze). El cristal también vuelve (`cura`), igual a los demás, sin marca: hay que acordarse, y
  fijarse en los otros ayuda.
- Un cristal bueno ocupado dura `aguanta` (3 / 2.2 / 1.7 / 1.3 s; tiembla antes) desde que lo pisa el PRIMERO y **no se reinicia** aunque llegue otro ni si el
  primero se va (`usa`; dueño 2026-12-28): los que estén se caen juntos. Vacío queda como nuevo: si se le notara el uso, enseñaría el camino.
- Gana el puente el primero que cruza; si se acaba el tiempo (`limite`), quien esté PARADO más adelante en ese momento (dueño 2026-12-28; antes contaba lo más
  lejos que llegaste aunque ya te hubieras caído, y ganaba alguien en la salida); si no queda nadie en el puente, nadie gana y se hace otro (tres seguidos = se acaba). Cada puente trae otro camino.
- Reglas en Studio: Dificultad (`NIVEL`: 8 / 10 / 12 / 14 filas, cuánto aguanta un cristal, cuánto tarda en volver y el tiempo límite) y **a cuántos puentes**
  (`options.puente.gana` 1–3, por defecto 2). Con 2 puentes dura ~1:15 en Fácil, ~1:35 en Normal y ~2:30 en Extremo (simulado), igual con 2 que con 8: cada puente
  se cruza más rápido, pero se juegan más. Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º.
- **Con más de 4** (`muchos()`; las reglas son las mismas y de 2 a 4 se ve como siempre): esperan en dos filas (`laneX`, `laneZ`), van un poco más chicos (`talla`), caben todos en un cristal (`JUNTOS`), los nombres de los
  de atrás van arriba de su sombrero (`sube`) y en el podio del 4.º en adelante suben a un cristal atrás.
- El teléfono manda `{ r, f, s, t }` (qué puente, a qué fila, lado, hora); tu brinco se ve al instante. Kamikaze a los 5 s de cruzar (se puede subir hasta 60).
- **Maldad: «tú primero»** (opcional, apagada; ver Maldad): si hay alguien en TU mismo cristal, el botón **Empujar** (Espacio) lo manda al de enfrente para que él lo pruebe; si aguanta, le regalaste el avance. Se ve venir
  `AMAGO` 450 ms (quien brinca por su cuenta antes, se salva) y va una cada `ENFRIA` 1.5 s. En la salida no se puede. ~8 empujones por partida de 4 (~30 con 8) y la mitad cae (simulado).
- `puente-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-puente.mjs`, que revisa que el camino no se escape) · `puente.js` = control, cámara, gente,
  podio · `mundo.js` = valle, palacio, barreras, vidrios, burbuja, todo en código · `puente-audio.js`. Traje `bartolomeo` en `motor/ropa.js` (rayas = `rayas`).
- Probar: `/juegos/puente/index.html#prueba=1&d=2&g=2` (6 personas; `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=200`,
  `&a=@uno,@dos,…` = de 2 a 8 nombres, `&espera=1` = la sala de espera).

### 😴 Kaido dormido (`kaido`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «avanzas de puntitas para robarle el tesoro. Si abre un ojo y te estabas moviendo, regresas al inicio. Gana el primero que
lo saque… hermoso, profesional, adictivo»). De noche en Onigashima, **Ohara chan de Kaido** ronca sobre su cojín con su burbuja en la nariz; los cuatro van de ladrones
(pañoleta de lunares y chaleco de su color). Entrada de 13 s: la isla, Kaido roncando y una jugada de muestra (una se detiene a tiempo; la otra sale volando).

- **Un botón** (toda la pantalla; también Espacio/↑): MANTENER = caminar, cada vez más rápido (`V0` → `VMAX`); soltar = se detiene casi en seco (`FRENO`): 0.18 s a toda
  velocidad (dueño 2026-12-28: «no es tan fino el soltar»; antes 0.4 s) y la cámara va pegada a ti para que no parezca que te resbalas. La barrita del botón y el aro de tus pies van de verde a rojo. Vas por TU bulto, lo agarras (`AGARRA`) y lo sacas por la entrada.
- **Kaido**: se le truena la burbuja y sale «?» (`aviso`) → abre un ojo (`mira`; todo rojo, latidos) o solo se queja (`finta`). Quien se mueva con el ojo abierto vuela de un soplido a la
  entrada, pierde lo que traía y vuelve a intentar (`VUELVE` 1.9 s; hay que soltar y volver a mantener). Nadie queda fuera. `PERDONA` 130 ms al abrir.
- Gana el robo el primero que sale con su bulto; Kaido despierta y saca volando a los demás. Si se acaba el tiempo (`limite`), gana quien TRAE su
  bulto en ese momento y está más cerca de la salida (dueño 2026-12-28; antes contaba lo más lejos que habías llegado, aunque te hubieran cazado); si nadie lo trae, nadie gana y se juega
  otro robo (tres seguidos así = se acaba la partida).
- **Sacrificio por robo** (dueño 2026-12-28): los dos que vuelan regresan en el siguiente robo y en cada uno se puede otra vez. Si jugaban tres, quien queda se lleva ese robo.
- Reglas en Studio: Dificultad (`NIVEL`: largo del camino, cuánto duerme, cuánto avisa, falsas alarmas, doble ojo) y **a cuántos robos** (`options.kaido.gana` 1–3, por defecto 2). Con 2
  dura ~1:05 en Fácil, ~1:15 en Normal, ~1:35 en Difícil y ~1:50 en Extremo (simulado, con entrada y casi sin que los cacen; con gente, más).
- **Cuándo va a abrir el ojo NUNCA sale en `view`** (`rng`, `cierra`): solo se ve `VISTA` 350 ms antes. El teléfono manda `{ n, h, t }` (numerado, apretó o soltó, a qué hora) y `corre()` saca la
  MISMA cuenta en la sala y en el teléfono: lo tuyo se ve al instante (`yo` + `pend`).
- **Maldad: la piedra** (opcional, apagada; ver Maldad): el botón **Piedra** se la avienta a Kaido (`VUELA` 420 ms, le pega y a los `TOC` abre el ojo): quien vaya caminando sale volando, TAMBIÉN quien la aventó. Una cada `CADA`
  8 s por persona, y a Kaido se le deja en paz `CALMA` 2 s. El letrero dice quién fue.
- `kaido-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-kaido.mjs`) · `kaido.js` = control, Kaido, gente, cámara, podio · `mundo.js` = terraza, calavera, tesoro, mirada, fuego, todo en
  código · `kaido-audio.js`. Trajes `kaido` y `ladron` en `motor/ropa.js`. En pantalla acostada el letrero va a la izquierda y el botón a la derecha, para no tapar el ojo ni a la gente.
- Probar: `/juegos/kaido/index.html#prueba=1&d=2&g=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).

### 🦇 Cacería en Thriller Bark (`caceria`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «un juego tipo puntería… murciélagos dorados que valen más, con relámpago que le dan relámpagos a tus enemigos, murciélagos
bomba» y «que gane siempre el que tenga que ganar»). Reemplaza a «El tesoro de Thriller Bark» (lo quitó: «horrible»). La sombra de **Ohara chan de Gecko Moria** se vuelve
murciélagos y los cuatro los cazan con resortera (pañoleta con goggles de su color); **Ohara chan de Perona** dice quién va ganando. Entrada de 15.8 s con jugada de muestra.

- **Un solo control: tocar el murciélago = dispararle.** A todos les salen los mismos, a la misma hora; es de quien le dé PRIMERO (la hora del toque, no la del internet).
- Normal +1 · **dorado +5** (más chico y rápido) · **rayo** +1 y salen botones con los rivales: a quien toques se queda 2 s sin disparar (con teclado 1, 2, 3; si no lo avientas en
  `SUELTA` 3 s, cae solo en quien va ganando) · **bomba** −3 y 1 s sin disparar (nunca se baja de 0) · **fantasma de Perona** (desde Difícil) 2 s triste. Después de un rayo hay
  un ratito en que no te pueden dar otro (`INMUNE`). Fallar tarda más en recargar (`FALLA`): picarle a lo loco no sirve.
- Tres oleadas, cada una más rápida, y al final el **dorado gigante**: cada golpe +1 y el último +10. ~1:50 en todos los niveles.
- **El marcador de la pantalla ES el resultado**: gana quien tenga más puntos, sin excepciones (ni kamikaze ni quién estaba tirado). Empate en primer lugar = un dorado solo para ellos; si
  nadie le da en 4 intentos, quien juntó sus puntos primero (el resultado lo dice). Comprobado en 1,500 partidas simuladas y con 3 teléfonos + OBS.
- **Lo tuyo se ve al instante**: `eco` (`caceria.js`) = lo de la sala + tus tiros que todavía no cuenta, con la MISMA cuenta (`resuelve`). Si alguien fue antes, sale «¡@x fue antes!» y se corrige. El
  último golpe del gigante espera a la sala. El teléfono manda `{ n, p: [x, y], t }` (la llave `x` suelta es del sacrificio: no usarla); lo que viene (`mazo`, `rng`) NUNCA sale en `view`.
- **Kamikaze**: los dos que vuelan regresan a los 3.5 s con sus puntos; uno por oleada. Un tiro manda solo un pedacito (`ligero`).
- Reglas en Studio: solo Dificultad (`NIVEL`: qué tan rápido vuelan, cuántos salen, bombas, fantasmas, zigzag y si el dorado trae una bomba pegada).
- `caceria-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-caceria.mjs`) · `caceria.js` = control, gente, cámara, podio · `mundo.js` = mansión, murciélagos, rayos, resortera, todo en código ·
  `caceria-audio.js`. Traje `cazador` en `motor/ropa.js`. Mientras se caza, el fondo se oscurece (`apaga`) para que se lean los murciélagos.
- Probar: `/juegos/caceria/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&ola=4` = directo al gigante, `&lag=160`, `&a=@uno,@dos` = nombres).

### 🏴‍☠️ Davy Back: ¡al saqueo! (`saqueo`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «juegos donde tienes una misión pero te puedes chingar al enemigo»; «sigue el mismo patrón»). En Long Ring Long Land (pasto larguísimo, animales
estirados), **Ohara chan de Foxy** organiza un Davy Back desde su tarima. Los cuatro van con parche y pañoleta de su color. Entrada de 14.2 s con una jugada de muestra (agarra, golpea, roba).

- **Palanca y un solo botón: Golpear** (guante de resorte; también WASD/flechas y Espacio). Agarrar, dejar y robar es solo: pasas encima de un tesoro, llegas a tu barco, o te paras en el
  barco de otro y te llevas una cosa cada `roba` ms mientras sigas ahí.
- **Se carga TODO lo que uno quiera** (dueño 2026-12-28: «no 1 por 1… al final si recoges más cosas te haces más lento»; `trae` = lista, lo pesado abajo): va en una torre sobre la cabeza con
  el total. Lo más pesado frena completo y lo demás la mitad (`paso`, `EXTRA_PESO`, nunca menos de `MINIMA`). Un golpe hace soltar TODO, regado (`tira`). Moneda 1 · corona 3 · cofre 6 · gigante 8.
- **Pararse en un barco con tesoro SIEMPRE roba**: sin barcos protegidos ni «manos libres» (antes sí, y parecía que el juego fallaba). Si está vacío, lo dice.
- **Nada cambia en tus manos**: si hay un rival cerca de lo que agarras (`dudosa`), se ve hasta que es seguro (`SEGURO` 240 ms); si no, al instante.
- **Sin trabones**: cada tesoro, animal y rayo se hace una vez y se reusa (`hazTesoro`, `guardadas`, `llena`); hacerlos al caer trababa el teléfono. Lo que cae se avisa `PREVIO` 750 ms antes, para que no
  aparezca a media caída.
- **Linterna de Foxy** = cámara lenta para el rival más cercano. En Difícil y Extremo Foxy dispara su rayo a donde estás parado (avisa con un círculo); en Extremo cruzan animales que tumban.
- Los últimos 20 s (tarde dorada) lo que dejes vale DOBLE y cae el cofre gigante. ~1:30 en todos los niveles.
- **El marcador de la pantalla ES el resultado**: gana quien tenga más tesoro en su barco; lo que traigas cargando no cuenta. Empate en primer lugar = cae una corona solo para ellos y el
  primero que la lleve gana (máx. 40 s; si nadie, quien lo juntó primero).
- **Nadie manda su posición ni qué agarró**: el teléfono manda `{ q, t, d, g }` (número, hora, rumbo, golpe) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`base` = lo de la
  sala, `eco` = eso + lo mío que falta). Lo que va a caer (`rng`, `prox…`) NUNCA sale en `view`. `ligero` = un movimiento manda un pedacito.
  La sala manda el estado completo a hora fija (`foto`, cada `LATIDO`), nunca contado desde el último movimiento: con todos corriendo se posponía y luego todos brincaban de lugar (dueño 2026-12-28).
  Los primeros pasos de quien regresa de un sacrificio sí valen (`llega` en `move`: la sala cuenta `GRACIA` atrás).
- **Los barcos** salen de `angulo(n, i)` (reglas), también en el dibujo: repartidos parejo y nunca donde está la tarima. Con 3, uno queda enfrente.
- **Kamikaze**: los dos que vuelan regresan a su barco a los 3.5 s con su tesoro; uno por partida. Mientras no están nadie les roba. Se ve en una escena aparte (`reune`), como en La carta.
- Reglas en Studio: solo Dificultad (`NIVEL`: tamaño de la isla, cuánto tarda robar, rayos y animales).
- `saqueo-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-saqueo.mjs`) · `saqueo.js` = control, gente, cámara, podio · `mundo.js` = isla, barcos, tesoro, tarima, guante, todo en código ·
  `saqueo-bot.js` · `saqueo-audio.js`. Trajes `foxy` y `saqueador` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/saqueo/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).

### 📸 La foto de SE BUSCA (`foto`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «comienza realizando el primer juego, que la jugabilidad sea buena y todo tenga sentido… medir correctamente un ganador»; es la mecánica de *Slaparazzi* de Super
Mario Party). En la plaza de Loguetown, frente al patíbulo de Roger, **Ohara chan de Attachan** (fotógrafo de la Marina) le apunta a un blanco pintado en el piso y dispara. Los cuatro van de piratas novatos
con tricornio de su color. Entrada de 13.8 s: la plaza, Attachan que olvida quitarle la tapa al lente y una foto de muestra.

- **Palanca y un solo botón: Empujar** (también WASD/flechas y Espacio), **las veces que quieras** (dueño 2026-12-28: en el original casi no hay espera y «se siente que fallas estando cerca»; antes era uno
  cada 2 s): `ENFRIA` 350 ms, y un toque antes de tiempo se guarda y sale solo. Quien está tirado cuando dispara no cuenta.
- **Golpes que se sienten justos**: enfrente es casi medio círculo (`ALCANCE` 1.95) y pegaditos le das veas a donde veas (`ATRAS_PEGA` 1.5); el abanico de color en el piso es hasta donde llega. Sigue vivo `ACTIVO`
  170 ms por si alguien se cruza. El teléfono manda a quién le dio en su pantalla (`v`, `apunta`) y la sala lo acepta hasta `TOLERA` 0.7 más lejos. Dos al mismo casi a la vez = les cuenta a los dos; si se pegan
  entre sí en menos de `CHOQUE` 160 ms, vuelan los dos. Así, un golpe que viste casi nunca se deshace (0.8 % de las veces; antes 7.5 %). Quien vuela se para luego luego (`MAREO` 500 ms) y parpadea
  `INMUNE` 550 ms: ahí nadie le puede dar.
- **Cuenta dónde estás parado, y es lo que se ve pintado** (`ORO` / `PLATA` / `BRONCE`, `vale`): 5 · 2 · 1. En el centro solo cabe UNO (el más cerca); los demás que lo pisen llevan 2. Letrero en vivo «Aquí ganas 2».
- Grita «¡Fuego!» y dispara entre 0.4 y 1.8 s después (según dificultad): **cuándo NUNCA sale en `view`** (`plan`, `rng`), solo `VISTA` 350 ms antes. En Extremo a veces se cambia de lugar a media foto (`brinca`); siempre
  alcanza el tiempo para llegar.
- **7 fotos, la última vale doble.** Después de cada una sale el cartel con la foto DE VERDAD de ese momento (`mundo.foto`, desde la cámara de Attachan) y quien quedó más al centro en un círculo; se cuelga en el
  tendedero. ~1:15 a 1:30.
- **El marcador ES el resultado.** Empate en primer lugar = otra foto solo entre ellos, gana el más cerca (máx. `EXTRAS` 3; luego, quien salió más veces en el centro).
- **Balance medido** (no mover sin volver a simular): lo que evita que gane la suerte ya no es la espera, sino que se paren rápido y parpadeen. Quien juega bien gana ~63 % contra tres novatos (al azar sería 25 %),
  picarle a lo loco solo ~30 %, y ningún lugar tiene ventaja.
- **Kamikaze**: los dos que vuelan se pierden esa foto y regresan en la siguiente con sus puntos; uno por foto, en escena aparte (`reune`).
- Reglas en Studio: solo Dificultad (`NIVEL`: tamaño de la plaza, cuánto tarda, cuánto avisa y si se cambia de lugar).
- Como en Davy Back, **nadie manda su posición**: el teléfono manda `{ q, t, d, g, v }` y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono. Al disparar todos se congelan donde quedaron y de ahí empieza la siguiente foto.
- `foto-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-foto.mjs`) · `foto.js` = control, gente, Attachan, cámara, cartel, podio · `mundo.js` = plaza, patíbulo, casas, blanco, foto, tendedero, todo en código ·
  `foto-bot.js` · `foto-audio.js`. Trajes `attachan` y `novato` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/foto/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).

### 💘 La mirada de Hancock (`hancock`)

**Uno contra los demás**, mesa de 2 a 4 en vivo (dueño 2026-12-28: pidió juegos de 3 contra 1 partiendo de los que ya funcionan, «no te inventes»; es la mecánica de *Look Away* de Mario
Party). En Amazon Lily, al atardecer, cada quien es **Hancock** un turno, parada sobre Salome; los otros van de guerreras Kuja con su color en
sus pedestales. **Quien voltea al mismo lado que Hancock se hace de piedra** y regresa en el turno siguiente. Entrada de 12.5 s: la isla, la verdadera Boa Hancock y una mirada de muestra.

- **Cuatro flechas** (también deslizando o ↑ → ↓ ←). Cada mirada: `abre` = todos ven hacia dónde voltea cada quien, se vale engañar · `tapa` = corazones los cubren y TODAVÍA se puede cambiar ·
  `gira` = se destapan a la vez. Hancock tiene `TIROS` 5 miradas (los corazones de arriba). Con dos personas cada quien es Hancock dos veces.
- **Lo tapado NUNCA sale en `view`** (ni si alguien cambió); tu teléfono se acuerda de lo tuyo aunque recargue (`apunte`) y manda `{ p, f: 1 }` al acabarse el tiempo; la sala espera hasta `ESPERA` 900 ms.
  Quien no tocó nada se queda viendo de frente = piedra; si era Hancock, no le atina a nadie.
- Gana quien hizo más estatuas; si empatan, quien usó menos miradas; si siguen igual en primer lugar, **desempate**: manda la verdadera Hancock (voltea al azar) y gana el último de pie.
- Reglas en Studio: solo Dificultad (`NIVEL`: cuánto se ve y cuánto va tapado). ~2:45 en Fácil, ~2:20 en Normal, ~2:00 en Difícil y ~1:50 en Extremo con 4 personas (simulado). **Sin Kamikaze**
  (`hasKamikaze`).
- `hancock-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-hancock.mjs [--sim]`) · `hancock.js` = control, gente, cámara, podio · `mundo.js` = isla, corazón de serpientes, Salome, público, velos y la piedra
  (`petrea` = la sube de los pies a la cabeza en los materiales de esa persona), todo en código · `hancock-audio.js`. Trajes `hancock` y `kuja` en `motor/ropa.js`. Cada lugar trae sus DOS muñecas ya cargadas
  (Kuja y Hancock): nada se viste a media partida. En el podio, los demás son estatuas.
- Probar: `/juegos/hancock/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).


### 🎭 La cara de Mr. 2 (`mueca`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «acercándonos lo más posible al juego real… casi siempre se jugará en mobile»; es la mecánica de *Face Lift* de Mario Party). En el teatro de su
barco cisne, **Ohara chan de Mr. 2** se toca la cara, copia a alguien (Luffy, Usopp, Nami, Zoro, Buggy, Franky, Foxy o Enel) y hace una mueca; todos traen esa misma cara, **de hule**, y la jalan
para que quede igual. Entrada de 14.2 s: el barco, Mr. 2 cambiando de cara y una muestra que se jala y se califica.

- **Un solo control: jalar con el dedo** (o el mouse; sirven varios dedos a la vez). Nueve puntos: frente, ojos, nariz, orillas de la boca, cachetes y barbilla. Lo jalado se queda donde lo sueltas y
  **Borrar** (también B, R o Esc) regresa todo (antes decía «Soltar» y se leía como «ya terminé»). Todos a la vez, contra el reloj; cada quien ve chiquitas las de los demás, con la mano de quien jala.
- Cada cara: `copia` 4.2 s (nadie jala todavía) → `jala` → `nota` = los números suben juntos del 0 al 100. **Nadie sabe cuánto lleva mientras jala**; no hacer nada = 0.
- **Calificación** (`parecido`; dueño 2026-12-28: «a mí todas las veces me puso 0»): lo que le atinaste ÷ (lo que le atinaste + lo que te falló). Jalar de más = quedarse corto (el doble o la mitad =
  50) y un error nunca borra lo bueno. Antes los errores se restaban y exagerar las partes correctas daba 0.
- **El dibujo y la calificación usan la MISMA cuenta** (`peso` en las reglas y `HULE` en `hule.js`; cambiar una = cambiar las dos): lo que se ve igual ES 100. `ESTIRA` = mientras más jalas, más
  arrastra; sin eso la cara se dobla sobre sí misma.
- Gana quien junte más puntos en todas las caras. Empate en primer lugar = una cara más de 15 s solo entre ellos, calificada con décimas.
- Reglas en Studio: Dificultad (`NIVEL`: 30 / 30 / 25 / 20 s y cuántas partes trae jaladas; en Fácil se marca cuáles) y **cuántas caras** (`options.mueca.caras` 1–3, por defecto 3; ~0:55, ~1:40 y
  ~2:20 en Normal). **Sin Kamikaze** (`hasKamikaze`).
- El teléfono manda `{ d }` = cómo va su cara completa (18 números) y al acabarse el tiempo `{ d, f: 1 }`; la sala espera hasta `ESPERA` 900 ms. Lo tuyo se ve al instante; recargar conserva lo jalado.
- **Maldad: métete a la cara de otro** (opcional, apagada; ver Maldad): tocas el espejo de un rival (botoncito morado), su cara se te pone en grande y le jalas UNA parte; al soltar te sales. Las veces que quieras; mientras, la tuya
  se queda como la dejaste. Cabe un metiche por cara, `VISITA` 4 s como mucho, y después de un jalón nadie entra ahí en `CUIDA` 5 s. La víctima ve la mano de tu color: si la toca es un **manazo**, te saca y lo que traías
  agarrado regresa a su lugar (vale hasta `TARDE` 250 ms después de que soltaste).
  - Con maldad **manda la cara que tiene la sala**: el teléfono no manda su cara completa, sino lo que CAMBIÓ, numerado (`{ j, c: [punto, x, y…], n }`; `s: 1` = la solté · `{ e }` = me meto o me salgo · `{ z: 1 }` = manazo), para que
    nadie le borre al otro lo que acaba de hacer. En la pantalla: `pend`, `puse`, `cuadra` (lo mío contra lo de la sala), `visita` y `tiron`. Jugar bien sigue ganando (~75 % de las veces contra tres más flojos, simulado).
- `mueca-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-mueca.mjs [--sim]`) · `mueca.js` = dedos, espejos (`plano` = dónde va cada uno según la pantalla), cámara, podio · `hule.js` = la cabeza de hule:
  las mismas piezas del avatar con un sombreador que las estira, sombrero y pelo incluidos · `mundo.js` = barco, teatro, espejos, plumas, todo en código · `mueca-bot.js` · `mueca-audio.js`. Trajes `mr2` y
  `bailarina` en `motor/ropa.js`. En la sala de espera se practica copiando a Mr. 2.
- Probar: `/juegos/mueca/index.html#prueba=1&d=2&n=3` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).


### ❄️ Guerra de nieve en Drum (`nieve`)

**Uno contra los demás**, mesa de 2 a 4 en vivo (dueño 2026-12-28: «Wapol y sus soldados contra tres… hermoso, profesional»; es la mecánica de *Snow Brawl* de Mario Party 6 y Jamboree). En la isla Drum, con
el castillo en lo alto de la montaña, cada quien es **Wapol** un turno, con sus soldados; los otros van con sombrero de reno y abrigo de su color. Entrada de 17.7 s: la isla, Wapol llega sobre Robson con sus soldados,
**Ohara chan de la doctora Kureha** da el aviso y una jugada de muestra.

- **Palanca y un solo botón** (también WASD/flechas y Espacio): MANTENER = hacer la bola (caminas más lento), SOLTAR = aventarla hacia donde vas. Si sueltas antes de tiempo no sale nada. Cada bando en su mitad; en medio pasa
  el arroyo.
- Una bola te **congela** el resto del turno y tu hielo tapa las demás. Dos bolas que chocan se deshacen. A los de tu lado no les haces nada. Wapol tiene que congelar a todos; a los demás les basta darle a él: ahí se acaba el turno.
- **Soldados** (`soldados`: 4 con cuatro personas, 2 con tres, 1 con dos): caminan y avientan solos y avisan antes (`AVISO`). **También se congelan** (dueño 2027-01-01; en el original se congelan al primero): al primer golpe se caen un momento y les queda nieve en la
  cabeza, al segundo se quedan de hielo todo el turno y su hielo tapa bolas. Se escoge (`options.nieve.vidas` 1 · **2** · 3 · 0 = nunca; `MesaOwn.vidas`; `SOLDIER_LIVES`). Con 1, Wapol se queda solo y la mitad de los turnos se acaba por tiempo. Lo que congelan cuenta para su Wapol. Lo que hacen sale de `sal` (cambia en
  cada partida) y del turno: sin eso repetían los mismos movimientos siempre y el tercer turno salía perjudicado.
- **El compañero congelado es un escudo** (dueño 2027-01-01): los que van contra Wapol lo cargan (botón **Cargar**, K; sale solo si hay a quién) y va adelante tapando las bolas. Se camina más lento (`PESA`) y no se avienta; el botón de la bola lo
  baja y empieza una. A los `AGUANTA` 3 bolazos se resbala y tardas `RESBALA` 1.5 s en poder cargarlo otra vez: sin eso, el último se escondía todo el turno. Wapol no carga a nadie. El teléfono manda `c: 1` (cargar) o `c: 2` (bajar); dónde va lo dice `sitio()`, nunca `donde()`.
- **Gana quien congeló a más cuando fue Wapol**; si empatan, quien lo hizo más rápido (`ms`); sin congelados, quien aguantó más y luego quien le dio más veces a Wapol. Darle a Wapol NO da puntos (medido: con puntos ahí pesaba más la suerte). El marcador ES el resultado.
- Turnos de 30 s. Con 4 personas cada quien es Wapol una vez; con 2 o 3, dos veces. **Sin Kamikaze** (`hasKamikaze`).
- Reglas en Studio: cuántos golpes aguanta un soldado y Dificultad (`NIVEL`: qué tan rápido va la bola, qué tanto avientan los soldados, cuánto se acomoda sola la puntería; en Extremo hay ventisca, con flecha que dice hacia dónde sopla).
- **Balance medido** (no mover sin volver a simular): en Normal con 4 le dan a Wapol en ~la mitad de los turnos; quien juega mejor gana ~50 % (al azar sería 25 %) y ningún lugar ni turno tiene ventaja. ~2 min con 4 y ~2:40 con 3 en Normal,
  ~1:20 en Extremo.
- **Si te toca ser Wapol, tu pantalla se voltea** (`volteado`): tu lado siempre es el de abajo. OBS y quien solo mira ven desde el lado de los demás.
- Como en Davy Back, **nadie manda su posición ni a quién le dio**: el teléfono manda `{ q, t, d, h }` y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono. El tiro vale a la hora en que soltaste. ~5 KB/s por teléfono.
- `nieve-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-nieve.mjs [partidas]`, tarda unos 3 min) · `nieve.js` = control, gente, cámara, podio · `mundo.js` = isla, castillo, cerezos, fortines, Robson, conejos Lapahn, bolas, hielo,
  ventisca, todo en código · `nieve-bot.js` · `nieve-audio.js`. Trajes `wapol`, `kureha`, `drum` (soldado) y `nieve` en `motor/ropa.js`. Cada lugar trae sus DOS muñecas ya cargadas. En el podio florecen los cerezos de Hiriluk y el
  último queda congelado. Se practica solo mientras llegan los demás (un soldado y un Wapol distraído).
- Probar: `/juegos/nieve/index.html#prueba=1&d=2` (`&primero=1` = tú empiezas de Wapol, `&vidas=2` = golpes que aguanta un soldado, `&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).


### 🎨 La trampa de colores (`colores`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «haz el de la trampa de colores… elige un host correcto y todo relacionado con One Piece»). En Little Garden (volcanes, los gigantes chocando
sus armas, un cuello largo comiendo), **Ohara chan de Miss Goldenweek** está de picnic frente a una isla sin color y quiere verla bonita. Los cuatro van de pintores, con rodillo. Entrada de 14.2 s con
una jugada de muestra (da una vuelta y se llena; un rodillazo y donde cae queda la mancha).

- **Palanca y un solo botón: Rodillazo** (también WASD/flechas y Espacio). Pintar es solo: por donde pasas queda de tu color, aunque fuera de otro. Sobre lo tuyo corres más; sobre lo ajeno, menos.
- **Encerrar = llenar**: si das la vuelta completa a un pedazo con tu color, se llena todo. La orilla de la isla NO cierra: la vuelta la tienes que dar tú.
- **Para fregar**: el rodillazo manda a volar y deja una mancha grande de TU color donde cae el otro. **Botes de Miss Goldenweek** (sus Trampas de Colores): arcoíris = explosión de tu color ·
  amarillo = ataque de risa a los de cerca (no se mueven) · azul = tristeza (lloran y van lentísimo).
- Los últimos 15 s truena el volcán: todos corren más y los porcentajes se vuelven «?». Al terminar se cuenta con columnas que suben.
- **Lo que se ve ES el resultado**: gana quien tenga más piso de su color. `score` = cuadritos; en `places` van décimas de porcentaje (312 = 31.2 %). Empate = quien tenga más piso junto al mantel.
- **Kamikaze**: los dos que vuelan regresan a los 3.5 s; su pintura se queda. Uno por partida, en escena aparte (`reune`).
- Reglas en Studio: solo Dificultad (`NIVEL`): Fácil = isla chica y solo arcoíris · Normal = los tres botes · Difícil = cruzan dinosaurios que tumban y se llevan la pintura (avisan con su raya) ·
  Extremo = dinosaurios en pareja y rocas del volcán (avisan con un círculo). ~1:40 en total.
- Como en Davy Back, **nadie manda su posición ni qué pintó**: el teléfono manda `{ q, t, d, g }` y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono. El piso viaja apretado (`aprieta` / `abre`).
  Lo que va a salir (`rng`, `prox…`) NUNCA sale en `view`.
- El piso es UNA textura (un punto por cuadrito) y un sombreador que redondea las orillas y le pone un dibujo a cada color (soles, olas, hojas, estrellas), para que no dependa solo del color. Debajo se ve el
  dibujo sin colorear. Cada quien lleva un disco blanco con su color en los pies: sin él se perdían sobre su propia pintura.
- `colores-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-colores.mjs`) · `colores.js` = control, gente, cámara, podio · `mundo.js` = Little Garden, piso, botes, dinosaurios, rocas, todo en código ·
  `colores-bot.js` · `colores-audio.js`. Trajes `goldenweek` y `pintor` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/colores/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).


### 🧊 La plaga de Queen (`plaga`)

Mesa de **4 a 8** en vivo. Rehecho el 2027-01-01 como **escape**: el de antes (un círculo donde solo corrías) al dueño «no le veía tanto sentido»; investigó juegos de infectados y aprobó este («me gusta más la idea de este juego, impleméntalo…
que se pueda jugar bien en mobile y desktop incluyendo las cámaras, que sea hermoso y profesional»). En el concierto de **Ohara chan de Queen** en Onigashima, ahora entre **pasillos, cuartos y esquinas**. Los sanos llevan sombrero de paja de su
color; los infectados, cuernos de hielo, todos azules. Entrada de ~16 s con una jugada de muestra (se llena un caldero, uno empuja al otro para salvarse y se abre la puerta).

- **Misión de los sanos**: preparar la cura de Chopper. Te paras junto a un caldero (`CERCA`) y **se llena solo**, mientras estés quieto: de espaldas y sin ver quién viene. Entre dos, más rápido; lo llenado no se pierde. Hay 4 y bastan 3 (`HACEN`;
  en Extremo, los 3 justos). Al tercero se abre **una puerta, distinta cada ronda** (`ABRE` 1.5 s después) y quedan `CIERRA` 18 s para salir.
- **Palanca y un solo botón**: sano = **Empujar** (manda a otro hacia los infectados: esa es la maldad), infectado = **Lanzarte** (si falla, se resbala). Contagiar es solo tocar. Sin poderes, a propósito.
- **Puntos**: escapar 3 · 2 · 1 (`PREMIO`) · terminar un caldero +1 (a quien más le puso) · contagiar +2. El marcador ES el resultado. Nadie queda fuera: a quien contagian persigue el resto de la ronda.
- **Siempre 4 rondas** (~3 min) y a TODOS les toca empezar infectados una vez (`reparte`: 4 → 1,1,1,1 · 6 → 2,2,1,1 · 8 → 2,2,2,2).
- **Empate en primer lugar**: una más con la puerta por abrirse, los empatados en medio y los demás de infectados; gana el primero que sale o el último que quede. Si empatan todos, es pura carrera. Nunca queda empatado.
- **El mapa** (`plaga-mapa.js`): paredes, calderos, puertas y por dónde se pasa. Lo usan las reglas, los que juegan solos y el dibujo: lo que se ve es lo que choca. Es igual de los dos lados y crece con la gente. A través de una pared no se contagia ni se empuja.
- **La cámara va atrás de ti** (`motor/atras.js`): se gira deslizando del lado derecho o con el ratón. La pared que te tape se hunde (`mundo.despeja`). Los letreros de los calderos y la puerta se ven a través de las paredes, con flecha si quedan fuera de tu
  pantalla (`senala`). El mapita gira contigo y **solo enseña a los de tu lado**. OBS, quien mira y el inicio de cada ronda: desde arriba, con las paredes a media altura. El final de cada ronda se ve desde AFUERA de la puerta, con quienes salieron de frente.
- **El miedo, solo en tu pantalla**: se te congela la orilla del lado de donde viene (abajo = a tu espalda), baja la música y late el corazón (`asusta`); cuando te agarran, **un segundo en primera persona** con quien te contagió
  encima (`susto`, `encima`; nunca en OBS ni con «reducir movimiento»).
- Un contagio se enseña cuando la sala lo confirmó o ya pasó `SEGURO` 260 ms: nadie se congela y luego «se descongela».
- **Nadie manda su posición** (`{ q, t, d, g }`), `cuenta()` da lo mismo en la sala y en cada teléfono; a quién le toca y qué puerta se abre (`rng`, `orden`, `antes`) NUNCA salen en `view`.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus puntos; se ve en una escena aparte con todos en dos filas (`reune`).
- Reglas en Studio: solo Dificultad (`NIVEL`: quién corre más, cuánto tarda un caldero, cuánto dura la ronda y si hay uno de sobra). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º (`BY_PLACE_8`).
- **Para juegos de más de 4**: `COLORES` (`motor/avatar.js`) y `SEAT_COLORS` (`rules.ts`) tienen 8, los mismos y en el mismo orden (rojo, azul, verde, naranja, turquesa, café, negro, lima; NUNCA morado ni rosa: el overlay va sobre magenta y OBS los borra, dueño 2026-12-29); «Sala en el stream» pone de 5 a 8 en dos columnas; el podio lleva 3 en
  sus tambores y los demás en la grada de atrás, nadie justo detrás de quien ganó.
- `plaga-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-plaga.mjs`) · `plaga.js` = control, gente, miedo, cámara, podio · `mundo.js` = concierto, paredes, puertas, calderos, todo en código ·
  `plaga-bot.js` (busca su camino por los pasillos) · `plaga-audio.js`. Trajes `queen`, `samurai` y `plaga` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/plaga/index.html#prueba=1&d=2` (6 personas; `&a=@uno,@dos,…` = de 4 a 8 nombres, `&ver=1` = todos solos, `&solo=1`, `&ya=1` = sin entrada, `&lag=160`).

### 🏜️ Las arenas de Crocodile (`crocodile`)

Mesa de **2 a 8** en vivo (dueño 2026-12-28: «corre al color que sale o te traga la arena… divertidísimo, tematizado en One Piece, profesional y súper jugable»; es la mecánica de *Hexagon Heat* de Mario
Party). Frente al casino Rain Dinners, en Alabasta, **Ohara chan de Crocodile** saca una carta y las piedras que no son de ese color se hunden en arena movediza. Los demás van vestidos de Alabasta con su color.
Entrada de 13.8 s con una jugada de muestra (uno le cae de sentón a otro, que se queda plano y no llega; luego brinca sobre el que sí llegó).

- **Palanca y un solo botón: Brincar** (también WASD/flechas y Espacio). **No hay empujón** (dueño 2026-12-28: «en realidad es brincar aplastando a tus enemigos y haciendo doble salto para aplastarlos más fuerte»;
  tiempos medidos de su video). Caerle en la cabeza a alguien lo deja plano `PLANO` 0.7 s y tú rebotas más alto (se puede ir de cabeza en cabeza, `×2`, `×3`). **Otra vez en el aire = sentón**: te detienes ahí, giras y bajas de
  golpe; alcanza más (`PISOTON`) y deja plano 1.3 s (`MUY_PLANO`); si no le das a nadie te quedas sentado `SUELO` 0.26 s. No hay que esperar para volver a brincar, y un toque un poco antes de caer se guarda. Quien se levanta parpadea
  `INMUNE` 0.6 s.
- 7 piedras de seis lados: la del centro no es de nadie y siempre se hunde; las otras, una por cada color de las cartas.
- **Sale una carta de verdad** con su color, su nombre y su dibujo (fuego, hoja, gota, luna, calavera, rayo), y la orilla de la pantalla se pinta: nunca depende solo del color. Cada vez hay menos tiempo.
- **Caminando o brincando nunca te caes por la orilla.** Solo te traga si no llegaste (mientras se hunde todavía se corre, más lento). **En el aire no te traga: cuenta dónde CAES**, así que un brinco de último momento salva. Quien se
  hunde poco después de que lo aplastaron ve quién fue (`por`, `CULPA`).
- **Lo que viste es lo que cuenta**: tu teléfono avisa a quién le caíste (`v`, `bajo()`) y la sala solo revisa que sea posible (`TOLERA`); dos que le caen casi a la vez cuentan los dos. Con internet lento se deshace ~1 de cada 100.
- Más adelante la arena se come la orilla de la piedra buena: caben menos. Difícil y Extremo: las que se hunden salen con otro color. Extremo: a veces la arena tapa los colores y hay que acordarse.
- **Siempre 3 arenas** y todos regresan en cada una. +1 a cada quien que siga de pie cada vez que alguien cae; en la última, doble. **El marcador ES el resultado**. Empate en primer lugar = una arena más solo ellos; si los
  últimos caen juntos, se queda quien estaba más cerca de llegar (`cerca`). Quien cae solo mira hasta la siguiente arena (decisión del plan que aprobó el dueño).
- **Nadie manda su posición** (`{ q, t, d, g, v }`), `cuenta()` da lo mismo en la sala y en cada teléfono; el color que sigue (`rng`, `sigue`) NUNCA sale en `view`: se sabe `PREVIO` 450 ms antes para que salga a la vez en todos.
  A quien se traga la arena se le ve caer cuando la sala lo confirmó o ya pasó `SEGURO` 260 ms. ~8 KB/s por teléfono con 8.
- **Las cartas** (`lib/chests/crocodile.ts`, `GET /api/juegos/crocodile`): 4 por color, US, de un solo color, de los personajes con más cartas; cambian cada día. Solo son el dibujo, no deciden nada. Si no cargan, sale el símbolo.
- **Kamikaze**: los dos que vuelan regresan en la arena siguiente; uno por arena, en escena aparte (`reune`).
- Reglas en Studio: solo Dificultad (`NIVEL`: tiempo para llegar, cuánto baja, cuánto se come la arena, cambio de colores, tapado). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. Con 4 a 8 personas dura ~3 min en Fácil, ~2:15 en Normal, ~2:05 en Difícil y ~2 en Extremo (simulado, con la entrada).
- En OBS la lista de puntos va ABAJO (`baja`): arriba le tapaba la cara a Crocodile. En el podio, los de atrás llevan su nombre arriba de la cabeza.
- `crocodile-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-crocodile.mjs`) · `crocodile.js` = control, gente, carta, cámara, podio · `mundo.js` = desierto, casino, piedras, arena movediza, bananawanis, todo en
  código · `crocodile-bot.js` · `crocodile-audio.js`. Traje `crocodile` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/crocodile/index.html#prueba=1&d=2` (6 personas; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 📖 El libro de Mont-d'Or (`libro`)

Mesa de **2 a 8** en vivo (dueño 2026-12-28: «profesionales, hermosos, con una gran jugabilidad… lo más fiel posible»; es la mecánica de *Booksquirm* de Mario Party 4 y Superstars, con sus tiempos medidos). En su biblioteca de Totto
Land, **Ohara chan de Mont-d'Or** lee desde su libro volador y los demás (vestidos de pastelito con su color) están parados sobre un libro gigante abierto. Entrada de 13.5 s con una jugada de muestra.

- **Un solo control: caminar** (palanca, también WASD/flechas). Sin botones (el original tampoco tiene).
- Atrás hay una página parada. Cae hacia la cámara y atrapa a todos menos a quien esté donde trae un **hoyo** (sol, luna o estrella). Los dibujos con carita son la misma figura pero macizos: no salvan.
- **Lo de ARRIBA de la página cae ADELANTE** y lo de abajo atrás: ese es el chiste. Se lee por la luz que pasa por los hoyos y por la sombra en el piso, que ya enseña dónde van a quedar.
- Empieza con 3 hoyos, luego 2 y al final uno, y cada página tarda menos (`TIEMPOS`, `NIVEL`; Normal = el original: 4.9 s la primera, 2.9 s la octava). Se inclina despacio y al final se viene de golpe (`cayendo`).
- **Los cuerpos son macizos**: caminando contra alguien lo empujas a media velocidad; si los dos empujan, nadie avanza. En la orilla de un hoyo se perdona medio cuerpo (`PERDONA`).
- **Siempre 3 libros** y todos regresan en cada uno. +1 a cada quien que siga de pie cada vez que alguien queda atrapado; en el último, doble. A quienes atrapa la misma página les cuenta igual. **El marcador ES el resultado**. Empate en
  primer lugar = un libro más solo ellos; si ahí caen juntos, gana quien estaba más cerca de un hoyo (`cerca`).
- **Nadie manda su posición** (`{ q, t, d }`), `cuenta()` da lo mismo en la sala y en cada teléfono (`GRACIA` 160 ms). Las páginas que ya se ven, también las que se asoman por los hoyos, van en `pags`; el azar (`rng`) NUNCA sale en `view`. Que alguien
  quedó atrapado se enseña cuando la sala lo confirmó o ya pasó `SEGURO`: mientras, está debajo de la página y no se ve. ~9 KB/s por teléfono con 6 personas.
- **Las figuras se dibujan y se cuentan con los MISMOS polígonos** (`FIGURAS`): cambiar una cambia las dos cosas.
- **Kamikaze**: los dos que vuelan regresan en el libro siguiente; uno por libro, en escena aparte (`reune`).
- Reglas en Studio: solo Dificultad (`NIVEL`: qué tan rápido caen y desde qué página hay 2 y 1 hoyos). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. Dura ~3:45 en Fácil, ~2:50 en Normal, ~2:20 en Difícil y ~1:55 en Extremo (simulado, con la entrada).
- En OBS la lista de puntos va ABAJO (`baja`), como en Crocodile.
- **Maldad: empujón** (opcional, apagada; ver Maldad): sale el botón **Empujar** (Espacio) para sacar a alguien del hoyo justo cuando cae la página. Es el mismo empujón de La estampida, con otros números (`ALCANCE` 1.7, `EMPUJE`
  1.7, `ENFRIA` 1.3 s); con esto el teléfono manda también `g` y `v`. ~9 sacados del hoyo por partida de 6 (simulado).
- `libro-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-libro.mjs [partidas] [--sim]`) · `libro.js` = control, gente, cámara, podio · `mundo.js` = biblioteca, mesa de té, libro, páginas con hoyos de verdad, sombra, reja, todo en código ·
  `libro-bot.js` · `libro-audio.js`. Trajes `montdor` e `invitado` en `motor/ropa.js`. Las páginas son 9 y se reusan. Se practica solo mientras llegan los demás.
- Probar: `/juegos/libro/index.html#prueba=1&d=2` (6 personas; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🦭 La estampida de los dugongos (`estampida`)

Mesa de **2 a 8** en vivo (dueño 2026-12-28: «profesionales, hermosos, con una gran jugabilidad… lo más fiel posible»; es la mecánica de *Pushy Penguins* de Mario Party 5, medida cuadro por cuadro de su video: `estampida.mp4`). En un muelle de
Alabasta, **Ohara chan de Luffy** (el maestro de los dugongos Kung-Fu) avienta carne al río y toda la manada cruza corriendo contigo en medio. Los demás van de discípulos: haori y gorra de caparazón de su color. Entrada de 13.9 s con una jugada de
muestra (uno pasa por el hueco; el azul empuja al rojo a la fila y se lo llevan).

- **Palanca y un solo botón: Empujar** (también WASD/flechas y Espacio). Los dugongos son macizos: de frente te llevan; si te haces a un lado, te sueltan. Corren más que tú (`VEL` 5.2 contra `CHICO` 6.5 y `GRANDE` 7.8): no se les gana, hay que buscar los
  huecos. Los maestros grandes barren hasta a los chicos.
- Quien cae al río (por el final o por los lados) queda flotando en una dona y mira hasta la siguiente ronda. **Último de pie = gana la ronda**; gana la partida el primero que junte las rondas de Reglas.
- **30 s con las oleadas del original** (`OLEADAS`, `MAESTROS`, `FORMAS`: montón al empezar, columnas, filas, cuñas, diagonales). Lo nuestro: el empujón, las rondas y la **estampida final**: si a los 30 s quedan dos o más, vienen filas cada vez más cerradas
  hasta que queda uno (en el original ganaban todos los de pie). Si los últimos caen juntos, gana quien estaba más lejos de la orilla. Pidió algo fiel y sencillo: no agregar más.
- **Empujar**: enfrente llega `ALCANCE` 1.7, pegaditos hasta de lado; manda 1.9 más allá, cada `ENFRIA` 0.9 s, y a quien empujaron no se le puede empujar otra vez en `INMUNE` 0.7 s. **Si se empujan entre sí casi a la vez, cuentan los dos** (`CHOQUE` 160 ms):
  con internet lento se deshacían 5 de cada 100, ahora 1.
- **Nadie manda su posición** (`{ q, t, d, g, v }`), `cuenta()` da lo mismo en la sala y en cada teléfono (`GRACIA` 160 ms). Un dugongo es cuándo cruza la puerta y en qué lugar: dónde va es pura cuenta (`manada`). Los que siguen (`rng`, `prox`, `deuda`) NUNCA
  salen en `view`: se avisan `VISTA` 900 ms antes, todavía adentro de la puerta. Que alguien cayó se enseña cuando la sala lo confirmó.
- **Balance medido** (no mover sin volver a simular; 200 partidas): con 4 iguales, cada lugar gana entre 23 y 28 %. Con la entrada dura ~1:45 en Fácil, ~1:35 en Normal, ~1:30 en Difícil y ~1:10 en Extremo a 2 rondas; con 8 personas, ~2:20.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: qué tan rápido corren, cuántos salen, cuántos maestros y qué tan grande es el hueco) y **a cuántas rondas** (`options.estampida.gana` 1–3, por defecto 2). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º.
- **Siempre de lado** (opcional, apagado; dueño 2026-12-29; es su «Acostado en el teléfono», `options.lados.estampida`, `DE_LADO`): apagado = como siempre (de arriba hacia abajo en un
  teléfono parado y en OBS; de lado en pantallas anchas). Prendido = la manada va de derecha a izquierda en TODAS las pantallas; en OBS, dentro de su misma ventana. Es pura cámara y palanca (`deLado()`; la sala lo manda en cada estado, `lado`):
  las reglas no lo usan.
  - **En el teléfono se juega acostado, a fuerza** («que siempre se inicie así y no se mueva para obligarlos a jugar así»): se dibuja acostado aunque lo traigan parado, con el aviso «Gira tu teléfono para jugar». Sirve también con la rotación
    bloqueada y en la app instalada. Pieza única `public/juegos/motor/acostado.js` (`acuesta`, la misma de todos los juegos): quien gira es la página de afuera (`GameFrame`, con todo y la barra del live; con link directo,
    `motor/acostado.html`), así el juego recibe una pantalla acostada de verdad y sus toques no cambian.
  - El anuncio «Gira tu dispositivo a modo vertical» de la web (`OrientationLock`) no sale en `/juegos`.
- La lista de nombres deja un hueco en medio para que a Luffy siempre se le vea la cara; con el celular acostado va a un lado, sobre el río (el muelle se ve de lado: la manada corre de derecha a izquierda).
- `estampida-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-estampida.mjs [partidas]`, 40 tardan unos 4 min) · `estampida.js` = control, gente, cámara, podio · `mundo.js` = muelle, río, puerta, palacio, dugongos (InstancedMesh, más de 100 a la vez), carne,
  polvo, todo en código · `estampida-bot.js` · `estampida-audio.js`. Traje `discipulo` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/estampida/index.html#prueba=1&d=2&g=2` (6 personas; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lado=1` = siempre de lado, `&lag=160`).

### 🏰 Castillos en Playa Ángel (`castillo`)

Mesa de 2 a 4 en vivo (dueño 2026-12-28: «necesito que en mis juegos exista pecado, porque estaré comentando… tengas una misión pero no necesariamente la tienes que hacer, porque puedes decidir hacer maldad
aunque pierdas»; juego PROPIO). En la playa de nubes de Skypiea, con el tallo gigante y las casas de Angel Island, **Ohara chan de Conis** toca su arpa junto a Su. Los cuatro van de Skypiea (alitas) con su color, y cada
quien tiene su castillo de nube. Entrada de 14.6 s con una jugada de muestra.

- **Palanca y dos botones: Construir y Patada** (también WASD/flechas, Espacio y J). **Construir** (el bueno; se puede mantener): junto al tuyo, cada toque lo sube; cada piso de 10 m pide más toques, y lo que ya habías
  levantado sube más rápido (`ESCOMBRO`). **Patada** (el malo): si hay alguien enfrente sale volando (de la playa cae al mar de nubes); si no, le tumba 10 m al castillo ajeno que tengas enfrente.
- **Tirar NO da nada, ni un metro: es pura maldad** (ese es el chiste, no cambiarlo). Se paga caro: hay que tomar vuelo (`carga`: se ve venir y un golpe lo detiene) y luego te da **risa** (`RISA` 1.25 s): te quedas ahí parado y, si
  te pegan, sales mucho más lejos. A quien avientan contra un castillo también le tumba 10 m con el cuerpo.
- **El Dial** cae en medio cada ~12 s: en el tuyo sube 10 m de un jalón; pateando con él tumba 20. En Difícil y Extremo, **rayos de Enel** caen donde estás parado (avisan con un círculo).
- 80 s; en los últimos 15 atardece, viene la **marea** y se construye al doble. Al final sube, se miden los castillos y se dice cuánto tiró cada quien (😈 **El villano**, `villano`). ~1:45 en total.
- **Lo que se ve ES el resultado**: gana el castillo más alto, en metros completos (`score`). Empate = quien tiró menos; luego, quien llegó primero a esa altura. Sin desempates.
- **Balance medido** (no mover sin volver a simular; 120 partidas): el primero mide ~60 m y entre todos tiran ~210. Quien SOLO tira casi nunca gana (0 %) pero tumba ~215 m; ningún lugar tiene ventaja clara.
- **Nadie manda su posición ni qué tiró**: el teléfono manda `{ q, t, d, g, v }` (número, hora, rumbo, 1 = patada / 2 = construir, a quién le dio en su pantalla) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono: lo
  tuyo se ve al instante. Lo que va a caer (`rng`, `prox…`) NUNCA sale en `view`.
- **Kamikaze**: los dos que vuelan regresan a los 3.5 s; mientras, una nube cuida su castillo (nadie se lo tira). Uno por partida, en escena aparte (`reune`).
- Reglas en Studio: solo Dificultad (`NIVEL`: tamaño de la playa, cuánto avisa la patada, qué tanto rinde construir, cada cuánto cae el Dial y los rayos).
- Los letreros con los metros van sobre cada castillo y nunca detrás de los botones. Un castillo se hace transparente si tapa a alguien (`tapan`).
- `castillo-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-castillo.mjs [partidas] [--sim]`) · `castillo.js` = control, gente, cámara, medida, podio · `mundo.js` = playa, castillos que crecen por pisos, Dial, rayos, marea, todo en
  código · `castillo-bot.js` (uno siempre es más malo) · `castillo-audio.js`. Trajes `conis` y `cielo` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/castillo/index.html#prueba=1&d=2` (`&ver=1` = los 4 solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`, `&a=@uno,@dos` = nombres).

### 🍖 La mesa de Luffy (`banquete`)

Mesa de **2 a 8** en vivo (dueño 2026-12-29: «ese no es un juego de Mario Party ni nada, tú lo inventarás… que sea divertido y que se sienta premium y profesional»; juego PROPIO). En el comedor del Sunny todos van
de Luffy, con brazos de goma, y **Ohara chan de Sanji** sirve. **Gana quien coma más en 60 s.** Entrada de 15.4 s con una jugada de muestra (come, roba, le clavan el tenedor, chile). ~1:20 en total.

- **Todo es tocar**: TU plato = un bocado (+1; cabe uno cada `MASTICA` 300 ms) · A OTRO = tu brazo cruza la mesa y le roba hasta `PUNO` 3 piezas, o la carne completa · LA MANO que viene a tu plato = **tenedor**: suelta lo que
  traía y le duele `DUELE` 2.4 s · EL CHILE y luego a alguien = echa lumbre `LUMBRE` 2.8 s. Con una mano comes y con la otra robas; distraerte comiendo es lo que te cuesta. En computadora, además, Espacio = comer.
- **El chile no te da NADA: es pura maldad** (ese es el chiste, no cambiarlo). Solo hay una botella.
- La **carne con hueso** cae en el plato de alguien a la vista de todos y vale `CARNE` 5: quien la robe se la lleva entera. Los últimos 12 s sale la **carne del Rey Marino**, de todos (cada jalón +2), y los números se vuelven «?».
  Al final cada quien suelta su eructo y sale su número: la panza crece con lo que comiste y el podio son torres de platos.
- **El marcador ES el resultado** (`score` = bocados). Empate = quien robó menos; luego, quien llegó primero a ese número. Sin desempates. En el podio sale 😈 quién robó más.
- **Balance medido** (no mover sin volver a simular): con 4 iguales cada lugar gana entre 22 y 28 %; contra tres distraídos, quien cuida su plato gana ~80 %, y quien nunca lo cuida, nunca roba o solo echa chile casi nunca gana.
- **Nadie sale nunca.** Kamikaze: los dos que vuelan regresan a los 3.5 s con lo comido; mientras, una campana cuida su plato. Uno por partida, en escena aparte (`reune`).
- **No hay posiciones, solo quién le hizo qué a quién y a qué hora**: por eso cada pantalla acomoda la mesa a su forma (`sitios`): tú abajo y de espaldas; en OBS nadie queda de espaldas. El teléfono manda `{ q, t, g, j, v, r }` (número, hora, qué hizo, a
  quién, a qué mano, hora real del toque si llegó tarde) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono. Lo que va a caer (`rng`, `prox…`) NUNCA sale en `view`.
- Reglas en Studio: solo Dificultad (`NIVEL`: qué tan rápido va el brazo, cada cuánto se sirve y, en Difícil y Extremo, **Sanji voltea**: avisa y la mano que ande robando se lleva una patada; en Extremo a veces solo amaga). Berries 50 / 25 / 15 / 10 y
  5 del 5.º al 8.º.
- `banquete-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-banquete.mjs [partidas] [--sim]`) · `banquete.js` = toques, brazos, panzas, cámara, podio · `mundo.js` = comedor, mesa, comida, tenedor, chile, lumbre, todo en código ·
  `banquete-bot.js` (uno siempre es más malo) · `banquete-audio.js`. Traje `comelon` en `motor/ropa.js`: el sombrero va colgado en la espalda porque puesto te tapaba tu propio plato. Se practica solo mientras llegan los demás.
- Probar: `/juegos/banquete/index.html#prueba=1&d=2` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🐔 Los pájaros del sur (`pajaros`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: «uno donde capturas gallinas, las tienes que llevar a tu corral y puedes como volar con las gallinas… que sea hermoso, relacionado con One Piece, un mapa de tamaño decente»; es la mecánica de juntar
las gallinas de Zelda). En la isla de **Jaya**, con su montaña de tres pisos, Mock Town, la media casa de **Ohara chan de Cricket** (el anfitrión) y la Knock Up Stream al fondo. Los demás van con gorro de nido y chaleco de su color. Entrada de
15.3 s con una jugada de muestra. ~2 min en total.

- **Palanca y un solo botón** (también WASD/flechas y Espacio; el dedo derecho voltea la cámara). Manos vacías = **Agarrar**: el pájaro suelto, el que otro trae en la cabeza (hasta volando) o uno de un corral ajeno. Con pájaro = **Aventar**.
- **Cargando corres menos, pero si te pasas de una orilla con un pájaro VUELAS** (`PLANEA`, más rápido que nadie): desde la cima se llega a cualquier corral. Entrar o caer en tu corral con él lo deja ahí; también aventándolo de cerca.
- Cada pájaro vale 1. El **dorado** baja a la cima tres veces (`BAJAN`) y vale 3. Dura `DURA` 100 s. **El marcador ES el resultado**: lo que traigas en la cabeza no cuenta. Empate en primer lugar = un dorado solo para ellos con los corrales
  cerrados (`EXTRA` 45 s; si nadie lo lleva, quien juntó sus puntos primero). En el podio sale 😈 quién robó más.
- **Nadie sale nunca.** Kamikaze: los dos que vuelan regresan a los 3.5 s; mientras, nadie roba de su corral. Uno por partida, en escena aparte (el islote).
- **Nadie manda su posición ni qué agarró**: el teléfono manda `{ q, t, d, g, v }` y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`GRACIA` 160 ms). Lo que viene (`rng`) NUNCA sale en `view`. ~12 KB/s por teléfono con 6.
- **Lo que se ve es lo que se pisa**: `pajaros-mapa.js` (pisos, subidas, techos, árboles) lo usan las reglas y el dibujo. Solo suma, resta, multiplica, divide y saca raíz: nada de `sin` ni `hypot` en lo que se cuenta.
- **En el teléfono, parado o acostado** (parado por defecto desde 2026-12-31; el 30 había pedido siempre acostado). Con poca altura (< 480 px) la cámara va más cerca (`tel` en `detras`).
- Tu cámara va detrás de ti y se acomoda sola; lo que te tape se desvanece (`mundo.despeja`). OBS y quien solo mira ven dos cámaras y el mapa (o a quien escojas, o toda la isla: ver «A quién sigue la cámara en OBS»).
- Reglas en Studio: solo Dificultad (`NIVEL`: qué tan rápido y desde qué tan lejos huyen los pájaros, y cuántos hay). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º.
- `pajaros-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-pajaros.mjs [partidas]`) · `pajaros.js` = control, cámara, gente, podio · `mundo.js` = isla, pájaros, corrales, todo en código · `pajaros-bot.js` · `pajaros-audio.js`. Trajes
  `cricket` y `pajarero` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/pajaros/index.html#prueba=1&d=2` (`&lado=1` = acostado, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🏴 La bandera de Barbablanca (`bandera`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: «quiero un juego de agarra la bandera»; escogió la de UNA sola bandera, todos contra todos; es la mecánica de *Shine Thief* de Mario Kart y *Oddball* de Halo). En la plaza de Marineford, con la
bahía congelada, **Ohara chan de Barbablanca** avienta su bandera desde la proa del Moby Dick. Los demás van de comandantes de su flota, con su color. Entrada de 14.2 s con una jugada de muestra (la agarra, se los quita a banderazos y se la tumban).

- **Cada segundo que TÚ traes la bandera es 1 punto**; gana el primero que junte los de Reglas. **El marcador ES el resultado** y nunca hay empate: si se acaba el tiempo (`maximo`, 9 veces la meta) con dos iguales, se sigue hasta que uno se adelante.
- **Palanca y un solo botón** (también WASD/flechas y Espacio). Sin bandera = **Golpear**: sale volando y, si la traía, la suelta (del borde se cae al agua: `AGUA` 1.9 s). Con la bandera = **Banderazo**: barre a TODOS los de enfrente, pero
  te planta `PLANTA` 0.28 s y va uno cada `OTRA` 2.2 s. El banderazo se queda viendo a donde empezó (`w.f`): antes, girando, barría la vuelta completa.
- Quien la trae corre un poco menos (`carga`). La bandera suelta brinca cerca y es de quien la agarre; a quien se la tiraron no la puede agarrar en `NO_TOMA` 1.5 s. Quien la acaba de agarrar brilla `cuida()` 0.8 s (más con más de 4
  personas) y ahí nadie le pega: sin eso cambiaba de manos cada medio segundo.
- **Nadie sale nunca.** Caminando no te caes; de un golpe sí. En Difícil y Extremo **Barbablanca hace temblar todo** y se hunden placas de la orilla (se ponen rojas `AVISA` 1.7 s antes); el centro es de piedra y siempre aguanta.
  Si se traga la bandera, la vuelve a aventar al centro.
- **Nadie manda su posición ni si la agarró**: el teléfono manda `{ q, t, d, g, v }` (como en La foto) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono. Cuándo y dónde va a temblar (`rng`, `prox`) NUNCA sale en `view`.
- **Kamikaze**: los dos que vuelan regresan a los 3.5 s con sus segundos; si uno traía la bandera, ahí se queda tirada. Uno por partida, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: tamaño de la plaza, cuánto pesa la bandera, cada cuánto tiembla) y **con cuántos segundos se gana** (`options.bandera.meta` 15 · 20 · 30, por defecto 20; `MesaOwn.meta`). Berries 50 / 25 / 15 / 10 y 5 del
  5.º al 8.º. En Normal, sin la entrada, con computadoras: ~0:35 con 2 personas y ~2:15 con 8 a 20 segundos; con 30, hasta ~3:40.
- Una flecha dorada en la orilla de tu pantalla dice hacia dónde está la bandera, solo si no se ve. Si nadie toca nada en `QUIETOS` 60 s, se acaba.
- `bandera-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-bandera.mjs [partidas] [--sim]`) · `bandera.js` = control, gente, cámara, podio · `mundo.js` = Marineford, bahía, Moby Dick, columnas, bandera, placas, todo en código ·
  `bandera-bot.js` · `bandera-audio.js`. Trajes `barbablanca` y `comandante` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/bandera/index.html#prueba=1&d=2&meta=20` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🤡 Las manos de Buggy (`buggy`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: «hazlo»; es la mecánica de *Boomerang Fu*: avientas tu arma y regresa). En su carpa, **Ohara chan de Buggy** presenta desde su tambor. Los demás van de payasos de su tripulación (gorro de tres
picos, nariz roja), con su color y una manota con cuchillos. Entrada de 14.4 s con una jugada de muestra (corta a uno, desvía la mano de otro y va por quien se quedó sin mano).

- **Palanca y dos botones** (también WASD/flechas, Espacio y K). **Aventar**: la mano sale hacia donde ves y regresa sola a donde ESTÉS; corta de ida y de regreso. **Cuchillazo**: de cerca corta, y si le das a una mano que viene
  la **desvía**: cae lejos y su dueño tiene que ir por ella (o esperar: a los `DUERME` ms regresa caminando con los dedos). **Sin tu mano no puedes hacer nada**: ese es el chiste, no agregar otra defensa.
- Pedido «sencillo»: sin poderes, sin cargar el tiro y sin botón de esquivar (decisión del plan que aprobó).
- A quien cortan **se desarma** como Buggy (la cabeza sale botando, los zapatos se quedan parados; nada de sangre) y mira desde la orilla hasta la siguiente ronda. Si su mano ya iba volando, todavía corta.
- **Cada corte es 1 punto**; gana el primero que junte los de Reglas. Quedar en pie no da nada, así que esconderse no sirve. **El marcador ES el resultado**: en cuanto alguien llega a la meta ya nadie suma, nunca hay empate.
- Los barriles tapan una mano y se rompen con un corte. Si la ronda se alarga (`apaga`) **se apagan las luces**: el reflector se encoge en `ENCOGE` 13 s y quien esté `OSCURO` 3 s afuera queda fuera.
- **Nadie manda su posición ni a quién cortó**: el teléfono manda `{ q, t, d, g, v, a }` (número, hora, rumbo, 1 = cuchillazo / 2 = aventar, a quién le dio en su pantalla, hacia dónde) y `cuenta()` saca la MISMA cuenta en la sala y en
  cada teléfono (`GRACIA` 160 ms). `punteria` endereza un poco lo chueco del dedo. Cuando una mano toca a alguien se ve un destello de una vez; que se desarme, cuando la sala lo confirmó o ya pasó `SEGURO` 260 ms.
- En el teléfono la cámara te sigue y siempre se ve más lejos (`VENTANA`) de lo que alcanza una mano (`largo`): nadie te corta desde donde no lo ves.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus cortes; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: cuánto avisa la mano, qué tan rápido vuela y qué tan lejos, tamaño de la pista, cuándo se apagan las luces) y **con cuántos cortes se gana** (`options.buggy.meta` 5 · 7 · 10, por defecto 7;
  `MesaOwn.meta`, el mismo campo que La bandera). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. A 7, en Normal y con la entrada: ~1:30 a 2:10 (simulado).
- `buggy-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-buggy.mjs [partidas] [--sim]`) · `buggy.js` = control, manos, gente que se desarma (`parte`: cada hueso se mueve suelto y regresa con `entero`), cámara, podio · `mundo.js` =
  carpa, público, pista, reflector (la oscuridad va en la niebla de three.js, por distancia al centro), manos, todo en código · `buggy-bot.js` · `buggy-audio.js`. Trajes `buggy` y `payaso` en `motor/ropa.js`. Se practica solo mientras
  llegan los demás.
- Probar: `/juegos/buggy/index.html#prueba=1&d=2&meta=7` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🕸️ La jaula de Doflamingo (`jaula`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: pidió juegos «competitivos, que el ser bueno se recompense ganando» y escogió este; es la mecánica de *Achtung, die Kurve!* / Curve Fever). En la plaza de Dressrosa, **Ohara chan de
Doflamingo** (de color coral: con su rosa, el recorte de OBS lo borraba) cierra su jaula de hilos. Los demás van de soldaditos de juguete con su color. Entrada de 14.6 s con una jugada de muestra (uno cierra el paso, otro pasa por el
hueco y el que no alcanza queda colgado).

- **Un solo control, como slither.io** (dueño 2026-12-30: con dos botones de izquierda y derecha «están raros los controles»; no volver a ellos): apuntas y tu personaje da la vuelta hacia allá lo más rápido que puede (`giro`, `NIVEL.w`). Palanca
  (`motor/palanca.js`), ratón (hacia donde está, sin apretar) o flechas / WASD; al soltar sigues para allá. **Nadie puede dejar de caminar** y cada quien va dejando un hilo de su color. Quien toque un hilo (también el suyo) o la jaula
  queda fuera de esa ronda: los hilos lo levantan y mira colgado como marioneta. Si dos chocan de frente, caen los dos.
- **Cada hilo trae un hueco a cada rato** (`PERIODO`), siempre igual y entre dos agujas doradas: por ahí sí se pasa.
- **Nada al azar y sin poderes, a propósito**: gana quien maneja mejor y sabe cerrarles el paso a los demás. No agregar poderes.
- La jaula empieza a cerrarse a los `cierra` pasitos y en 22 s más llega a su tamaño más chico: ninguna ronda dura para siempre.
- **Puntos por aguantar**: 3 al último de pie, 2 al segundo y 1 al tercero; el último lugar no gana nada y los que caen a la vez comparten el lugar de abajo. Gana el primero que junte los de Reglas al acabar una ronda. **El marcador ES el
  resultado**; empate en primer lugar = una ronda más solo entre ellos (máx. 3; luego, quien aguantó más tiempo): nunca hay empate.
- **Todo se cuenta con ENTEROS y en pasitos de 25 ms**: la sala y cada teléfono sacan exactamente los mismos hilos. El teléfono manda `{ q, t, d }` (número, hora, a dónde apunta: 0–719 medios grados, de 5° en 5° y máximo cada 45 ms) y `cuenta()` hace lo mismo en los dos
  lados (`GRACIA` 200 ms). Un hilo viaja como sus vueltas (`tr`), no como puntos: el estado completo pesa ~3 KB con 8 personas. Lo tuyo gira al instante; que alguien cayó se enseña cuando la sala lo confirmó o ya no se puede deshacer
  (`seguro`).
- **Plaza grande** (`tamano`: 6.4 con 2 personas, 9.3 con 6, 10.6 con 8; antes 4.9 a 7.5, «se siente muy pequeño»). **Jugando, la cámara va contigo** y el **mapita** (`mapa`) enseña la jaula completa, los hilos y a todos; si la jaula cabe con buen
  tamaño (`cerca`: iPad, pocas personas en computadora) se ve completa. También se ve completa al empezar cada ronda, cuando quedas fuera y en OBS (`encuadra`); en OBS se acerca despacito cuando quedan pocos. En el teléfono los nombres se quitan a los 2.5 s de empezar para no tapar el camino; en OBS se quedan.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus puntos; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: qué tan rápido caminan, qué tan grande es el hueco y cuándo se cierra la jaula) y **con cuántos puntos se gana** (`options.jaula.meta` 6 · 9 · 12, por defecto 9; `MesaOwn.meta`, el mismo campo que La
  bandera y Buggy). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. A 9, en Normal y con la entrada: ~1:45 con 2 a 4 personas, ~2:25 con 6 y ~3:00 con 8 (simulado).
- `jaula-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-jaula.mjs [partidas]`) · `jaula.js` = control, hilos, marionetas, Doflamingo, cámara, podio · `mundo.js` = plaza, palacio, jaula, piso que se come, hilos (cintas), agujas, todo
  en código · `jaula-bot.js` · `jaula-audio.js`. Trajes `doflamingo_coral` y `juguete` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/jaula/index.html#prueba=1&d=2&meta=9` (6 personas; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🥋 El sumo de Wano (`sumo`)

Mesa de **2 a 8** en vivo (dueño 2026-12-31: pidió juegos «competitivos, que el ser bueno se recompense ganando» y escogió este; es la mecánica de *Knockout!* de Roblox). En el pueblo de Bakura, **Ohara chan de Urashima**
(el yokozuna que se enfrenta a Luffy en Wano) presenta desde su tarima. Los demás van de luchadores de sumo con el mawashi y la cinta de su color. Entrada de 15.3 s con una jugada de muestra (el rojo saca al azul de un empujón y el
verde se cae con la orilla).

- **Todos apuntan en secreto y salen a la vez.** Un solo control: jalas la palanca (`motor/palanca.js`) y la flecha sale de tu personaje; mientras más lejos, más fuerte. Con ratón, clic en el piso donde quieres llegar; con teclas, flechas o
  WASD. **La punta de la flecha es exactamente donde te detendrías** si no chocas con nadie; en rojo = ahí te caes. Se puede cambiar hasta el final; sin apuntar te quedas parado.
- Al acabarse el tiempo se ven todas las flechas `ENSEÑA` 1 s y salen. **El golpe se pasa completo** (`REBOTE`): quien va más fuerte manda a volar al otro y él se frena ahí. Quien sale del ring queda fuera de esa ronda. Después se cae la
  **orilla roja** (`encoge`), con quien esté parado ahí: ninguna ronda dura para siempre.
- **Lo que alguien escogió NUNCA sale en `view` mientras apuntan** (`a`, `f`, `rng`): ni a los demás, ni a OBS, ni si ya escogió. Mover la flecha no manda nada a nadie (`ligero` + `toca` = false).
- **Puntos por aguantar**: 3 al último en el ring, 2 al que sigue y 1 al otro; el último lugar no gana nada (con 2 personas, solo el primero). Gana el primero que junte los de Reglas al acabar una ronda. **El marcador ES el resultado**; empate en primer
  lugar = una ronda más solo entre ellos: nunca hay empate. En el podio sale 💪 quién sacó a más gente (no da puntos).
- **Nada al azar y sin poderes, a propósito**: gana quien adivina a los demás. No agregar poderes.
- **El choque no viaja**: la sala y cada pantalla lo sacan con la misma cuenta (`jugada` / `lanza`, pasitos de 10 ms) de dónde estaba cada quien y a dónde apuntó. El teléfono manda `{ n, a: [x, z] }` cuando cambia y cada segundo, y al acabarse
  el tiempo `f: 1` = «aquí quedó»; la sala espera hasta `ESPERA` 900 ms a que lleguen todas. Tu flecha se recuerda aunque recargues (`ohara-sumo-mia`).
- **Balance medido** (no mover sin volver a simular): quien piensa gana ~94 % contra tres que solo se avientan al más cercano y ningún lugar tiene ventaja.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus puntos; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: segundos para apuntar, 8.5 / 6.5 / 5 / 3.6, y cuánto se cae cada vez) y **con cuántos puntos se gana** (`options.sumo.meta` 5 · 7 · 10, por defecto 7; `MesaOwn.meta`, el mismo campo que La bandera, Buggy y
  La jaula). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. A 7, en Normal y con la entrada: de ~1:45 a 3:00 (simulado).
- El ring se ve completo siempre y la cámara se acerca conforme se hace chico (`todo`). Quien sale mira desde atrás, junto a Urashima. Al ganar la partida el público avienta sus cojines (así se hace en el sumo cuando cae un yokozuna).
- `sumo-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-sumo.mjs [partidas]`) · `sumo.js` = control, choques, gente, cámara, podio · `mundo.js` = Bakura, ring que se cae a pedazos, público, darumas, cojines, todo en código · `sumo-bot.js` ·
  `sumo-audio.js`. Trajes `urashima` y `sumo` en `motor/ropa.js`. Se practica solo mientras llegan los demás; si faltan, los darumas hacen de rivales.
- Probar: `/juegos/sumo/index.html#prueba=1&d=2&meta=7` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lag=160`).

### 🧱 Los muros de Pica (`pica`)

Mesa de **2 a 8** en vivo (dueño 2026-12-31: pidió juegos «competitivos, que el ser bueno se recompense ganando» y escogió este; es la mecánica de *Block Party* de Fall Guys y *Block Dash* de Stumble Guys). En una plaza de Dressrosa, entre
girasoles, **Ohara chan de Pica** se enoja porque se ríen de su voz, se vuelve una roca gigante y avienta muros. Los demás van de enanitos Tontatta con su color. Entrada de 15.8 s con una jugada de muestra (el hueco, el brinco y un empujón).

- **Palanca y dos botones: Brincar** (Espacio) y **Empujar** (J o K). Los muros barren la plaza completa y vienen de TRES lados (atrás, izquierda, derecha). Cada uno se asoma con su forma antes de salir: alfombra **verde** = hueco, **naranja** = bajo, se brinca;
  sin alfombra = alto, no se pasa.
- **Cuándo se brinca lo amarillo se escoge** (dueño 2026-12-31; `options.pica.siempre`, `hasSiempre` / `SIEMPRE`, prendido; en Reglas, «Cambiar», Juego rápido e Invitar a jugar): prendido = lo de abajo · apagado = solo cuenta si brincas
  ANTES de que te agarre (`JUSTO` 120 ms de perdón); ya empujándote das un brinquito que no libra nada y sale «¡Muy tarde!» (`s.justo`; el botón nunca se ve muerto).
- **Brincar sirve SIEMPRE, también cuando un muro ya te viene empujando** (dueño 2026-12-31: con lo bajo «yo pensaría que sí pudieras brincar»; antes el botón se apagaba y parecía que el juego se había atorado). Lo bajo lo libras; con lo alto brincas igual, pero te sigue llevando: hay que correrse a un hueco. Sin letreros que digan qué hacer (dueño: «creo que se entiende»).
- **Hay que brincar A TIEMPO** (dueño 2026-12-31: «si no brincaste bien te tropieza»): si le caes encima a lo bajo —brincaste muy pronto, o huyendo de él— te tropiezas: `TIRADO` 750 ms en el piso, sin correr, brincar ni empujar, mientras te arrastra. Luego te paras y puedes volver a brincar. Lo alto nunca tropieza, solo empuja. Empujar a alguien enfrente de un muro es la maldad del juego. No se siente como El libro de Mont-d'Or: aquí no hay página que esperar, siempre viene algo y se
  puede pelear hasta la orilla.
- **Cada vez salen más rápido, más seguido y con menos por dónde pasar** (`NIVEL`). A los `FINAL` 36 s Pica se enoja; a los `CIERRA` 64 s ya no dejan hueco: ninguna ronda es eterna. Nunca vienen dos encontrados.
- **Puntos por aguantar**: 3 a quien quede al último, 2 al que sigue y 1 al otro; el último lugar no gana nada. Si el mismo muro tira a varios, va primero a quien agarró después. Gana el primero que junte los de Reglas al acabar una ronda.
  **El marcador ES el resultado**; empate en primer lugar = una ronda más solo entre ellos: nunca hay empate. En el podio sale 💪 quién tiró a más gente (no da puntos).
- **Maldad: tomatazos** (dueño 2026-12-31: «que los que están muertos puedan tirar tomates… para molestar»; PRENDIDA, `maldad.pica !== false`): quien está fuera toca la plaza (o el botón «¡Tomate!» / Espacio, que le apunta a alguien) y cae ahí a los
  `TOMA` 950 ms; el círculo se ve venir y se esquiva corriendo o brincando. Tumba `TOMATAZO` 480 ms y embarra la pantalla de esa persona; después no le pueden dar otra vez en `LIMPIO` 2.4 s. Uno cada `OTRO` 2.6 s por persona. También los que volaron en el
  sacrificio y quienes miran el desempate. No da puntos (`mal`, «😈 El más malo»). El teléfono manda `{ q, t, d: -1, o: [x, z] }`; los tomates van en `s.tom`. Apagada, ni un dato de más.
- **Sin poderes, a propósito.** El azar solo escoge qué muro sigue, y es el mismo para todos.
- **Nadie manda su posición**: el teléfono manda `{ q, t, d, b, g, v }` (número, hora, rumbo, 1 = brinca, 1 = empuja, a quién le dio en su pantalla) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`GRACIA` 160 ms). Un muro es cuándo sale, de qué lado, a qué velocidad y su
  forma: dónde va es pura cuenta (`muros`). Los que siguen (`rng`, `prox`…) NUNCA salen en `view`: se avisan `VISTA` 850 ms antes de asomarse.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus puntos; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: qué tan rápido van, cada cuánto salen y cuánto se asoman) y **con cuántos puntos se gana** (`options.pica.meta` 5 · 7 · 10, por defecto 7; `MesaOwn.meta`, el mismo campo que La bandera, Buggy, La jaula y El sumo). Berries 50 / 25 / 15 / 10 y 5
  del 5.º al 8.º. En Normal y con la entrada: a 7 puntos, de ~2 min con 2 personas a ~3:30 con 8; a 5, de ~1:20 a ~2:40 (con computadoras).
- La plaza se ve completa siempre, sin mover la cámara. En OBS el marcador va abajo y durante la ronda arriba solo dice cuántos quedan, para no taparle la cara a Pica. Pica va en gris azulado (en la serie es lila y OBS lo borraría).
- `pica-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-pica.mjs [partidas] [--sim]`) · `pica.js` = control, gente, Pica, cámara, podio · `mundo.js` = plaza, girasoles, pueblo, palacio, muros (InstancedMesh), alfombras, todo en código · `pica-bot.js` (piensa unos pasos adelante con los muros
  que ya se asomaron) · `pica-audio.js`. Trajes `pica` y `tontatta` en `motor/ropa.js`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/pica/index.html#prueba=1&d=2&meta=7` (6 personas; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lag=160`).

### 🍰 El berrinche de Big Mom (`bigmom`)

Mesa de **2 a 8** en vivo (dueño 2026-12-31, de `docs/juegos-ideas-8.md`; es la mecánica de *Bowser's Big Blast* de Mario Party). Frente a su castillo de pastel, **Ohara chan de Big Mom**, gigante, tiene antojo de postre. Los demás van de golosos, con gorro de
cupcake de su color. Entrada de 15 s: el castillo, Big Mom golpeando la mesa y dos postres de muestra (uno le gusta, el otro no).

- **Por turnos, cada quien toca un postre y se lo avienta a la boca.** Si le gusta, se salvó. Si era el malo: 3, 2, 1… y su grito lo manda a volar de una de 4 formas (`modo`: cohete, embarrado en la pantalla, pinball, rayo de Zeus). Cae en un pastelito gigante y desde
  ahí mira. Gana la fiesta quien quede al último. Big Mom mastica IGUAL el bueno y el malo: nunca da pistas.
- **Un solo control**: al apoyar el dedo el postre se levanta (lo ven todos), se puede pasar a otro sin soltar, y al soltar se avienta. Con teclado, flechas y Enter. Quien no escoge a tiempo avienta uno al azar.
- Siempre hay un postre más que personas (mínimo 3). Si se acaban los buenos, todos se salvan y sirven otra mesa. Con mucha gente hay dos malos, o tres en Extremo (`cuantos`).
- **Lo nuestro: quien acaba de salir esconde el postre malo de la mesa que sigue** y luego puede señalar uno: dice la verdad o miente. Interruptor **«Quien sale esconde el postre malo»** (`options.bigmom.esconde`, `MesaOwn.esconde`, `hasEsconde` / `ESCONDE`; prendido). Apagado, siempre al
  azar. En el podio sale 😈 quién tumbó a más gente así (no da nada).
- **Cuál es el malo NUNCA sale en `view`** (`para`, por lugar): solo le llega a quien lo escondió; ni a los demás, ni a OBS, ni a quien mira, tampoco mientras se lo está comiendo.
- **El marcador ES el resultado**: fiestas ganadas; luego, a cuántas personas les ganó cada quien. Nunca hay empate.
- Reglas en Studio: Dificultad (`NIVEL`: 9 / 7 / 5 / 3.5 s para escoger y desde cuántos postres hay más de un malo) y **con cuántas fiestas se gana** (`options.bigmom.fiestas` 0 · 1 · 2 · 3, `MesaOwn.fiestas`; 0 = automático: una, o 3 si solo son dos personas). Berries
  50 / 25 / 15 / 10 y 5 del 5.º al 8.º. En Normal, sin la entrada: ~1:55 con 2 personas, ~1:25 con 4 y ~3:10 con 8 (simulado).
- **Kamikaze**: los dos que vuelan regresan en la fiesta siguiente; en escena aparte (`reune`).
- El teléfono manda `{ n, d }` (aviento), `{ n, h }` (lo estoy viendo), `{ m, e: […] }` (escondo) y `{ m, s }` (señalo). Lo que aviento se ve al instante (`mia` / `conMio`).
- **Colores** (dueño 2026-12-31): su pelo va ROSA, como en la serie. El único color prohibido es el magenta #FF00FF. Si en OBS se le transparenta el pelo, bajar la «similitud» del filtro.
- `bigmom-reglas.js` (mismo contrato + `para`; `cloudflare-juegos/prueba-bigmom.mjs [partidas] [--sim]`) · `bigmom.js` = control, Big Mom, gente, cámara, podio · `cara.js` = sus 11 caras · `mundo.js` = castillo, mesa, los 9 postres, Zeus y Prometeo, todo en código · `bigmom-bot.js` ·
  `bigmom-audio.js`. Trajes `bigmom` y `goloso` en `motor/ropa.js`. Se practica solo mientras llegan los demás, aunque haya una sola persona.
- Probar: `/juegos/bigmom/index.html#prueba=1&d=2&f=0` (`f` = fiestas, `&esconde=0`, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&yo=2`, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&mal=0` = sin tomates, `&siempre=0` = lo amarillo solo a tiempo, `&lag=160`).

### 🐧 El hielo de Aokiji (`hielo`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: «ok, haz el de Aokiji»; es la mecánica de *Hex-A-Gone* de Fall Guys). Aokiji congela el mar al pasar en su bici, y al Rey Marino que se le echa encima; en medio quedan **3, 4 o 5 pisos de hielo**, uno
encima del otro. **Ohara chan de Aokiji** se duerme parada junto a su bicicleta y al pingüino Camel; los demás llevan gorro de Camel y abrigo de su color. Entrada de 14.8 s con una jugada de muestra.

- **Palanca y un solo botón: Brincar** (también WASD/flechas y Espacio). **Otra vez en el aire = lanzarte**: llegas más lejos, pero caes de panza y tardas en pararte. El botón cambia a «¡Lánzate!» y late cuando ese hielo ya se va.
- El hielo que pisas se rompe a los `aguanta` ms (0.9 / 0.65 / 0.55 / 0.5 s), camines o no, y **no regresa en toda la ronda**. La primera pisada manda. Si te quedas sin piso caes al de abajo; del último, al mar: miras hasta la siguiente ronda.
- **Correr gasta casi 4 veces más hielo que brincar de uno en uno**: ahí está la habilidad. Un brinco libra dos hoyos justos; lanzándote en el momento bueno, tres; cuatro, nunca. Se friega rompiéndole el piso a otro o empujándolo con el cuerpo.
  Sin poderes, sin golpes y sin escudos (decisión del plan que aprobó): no agregar.
- A los `sol` segundos sale el sol y el hielo se derrite de la orilla al centro, en todos los pisos: ninguna ronda es eterna (con 3 pisos, máx. ~70 s). Con 4 y 5 pisos sale más tarde (`solDe`: × pisos / 3): si no, los de abajo se
  derretían antes de jugarse.
- **3, 2 y 1 puntos a las últimas en caer** (con 3 personas, dos lugares; con 2, uno). El marcador ES el resultado. Empate en primer lugar = una ronda más solo esas personas; si caen en el mismo milisegundo, gana quien rompió menos hielo.
- El hielo se rompe a una hora exacta que ya sabe todo el mundo; caer y romper usan esa hora, no la del paso. Un toque un poco antes de caer se guarda (`GUARDA`) y recién salido de la orilla todavía se puede brincar (`COYOTE`).
- **Nadie manda su posición**: el teléfono manda `{ q, t, d, g }` (número, hora, rumbo, 1 = brincar / 2 = lanzarse) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`GRACIA` 160 ms). `aguanta` nunca menos de 450 ms: con
  internet lento se rompería un hielo que todavía se ve entero.
- **Tu cámara va como en Fall Guys** (dueño 2027-01-01; `detras`, `camara`): atrás y arriba de ti, unos 30°, con el horizonte a la vista; correr es hacia donde ve la cámara (`rumbea`). Computadora: el primer clic atrapa el ratón, moverlo la gira y
  el clic también brinca (Esc lo suelta); solo con teclas se acomoda sola. Teléfono: se gira deslizando del lado derecho. Los pisos de arriba no se dibujan, y Aokiji se quita si queda entre la cámara y tú (`tapa`). Es puro dibujo: a la sala le llega el rumbo
  de siempre. Al quedar fuera, en OBS y en `&solo=1` se ve todo de lejos, como antes.
- **La altura entre pisos no existe en las reglas**, solo en el dibujo: en tu teléfono van juntos y ves lo de abajo por los hoyos (el aro dice si ahí hay hielo); en OBS y para quien mira,
  separados (`separados`; con 4 y 5 se ve menos desde arriba, `LADEA`, para que quepan sin que la gente se haga chiquita), con la gente más grande (`talla`) y la cámara en los pisos donde queda alguien (`todo`). El mar sale completo o no sale.
- **Kamikaze**: los dos que vuelan salen de esa ronda sin puntos y regresan en la que sigue; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: cuánto aguanta, cuándo sale el sol, hoyos desde el principio en Difícil y Extremo) y **cuántas rondas** (`options.hielo.rondas` 1 · 2 · 3 · 5, por defecto 3; `MesaOwn.rondas`) y
  **cuántos pisos** (`options.hielo.pisos` 3 · 4 · 5, por defecto 3; `MesaOwn.pisos`; dueño 2026-12-30: «quiero elegir de 3 a 5»); los dos salen también en «Cambiar», Juego rápido e Invitar a jugar. Berries 50 / 25 / 15 / 10 y
  5 del 5.º al 8.º. A 3 rondas y con la entrada, en Normal: ~2 min con 3 pisos, ~2:30 con 4 y ~3 con 5 (rondas de ~30, 40 y 47 s; simulado). El dibujo hace los 5 pisos al cargar
  (`TONOS`: blanco, celeste, azul, menta y azul fuerte) y prende los de la partida (`mundo.niveles`); una partida que no dice cuántos = 3 (`pisosDe`).
- `hielo-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-hielo.mjs [partidas] [--sim]`) · `hielo.js` = control, cámara, gente, podio (quien gana se va en la bici; los demás, en su cubo de hielo) · `mundo.js` = mar, Rey Marino, pisos
  (InstancedMesh), pedazos, bicicleta, Camel, todo en código · `hielo-bot.js` · `hielo-audio.js`. Trajes `aokiji` y `camel` en `motor/ropa.js`. Se practica solo mientras llegan los demás (el hielo se vuelve a congelar).
- Probar: `/juegos/hielo/index.html#prueba=1&d=2&n=3&p=5` (`n` = rondas, `p` = pisos; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`).

### 🗼 La fuga de Impel Down (`impel`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: «quedó pendiente… hay que hacerlo»; es la mecánica de *Ultimate Chicken Horse*, parada como *Leap Day* para el teléfono). En la torre
de Impel Down, con sus pisos y sus presos asomados, **Ohara chan de Magellan** cuida la salida. Los demás van de presos a rayas con su color. Entrada de 14.8 s con una jugada de muestra (uno llega, al otro lo tumba su trampa).

- **Balance pensado para 4** (dueño 2026-12-30: preguntó si era justo que las piezas que no son trampa fueran «las peores», y luego «haz todos los cambios necesarios pensando que serán 4 personas»). 5 rondas × 4 = hasta 20 piezas; con 5 o 6
  personas se juegan 4 rondas y con 7 u 8, 3 (`rondasDe`): nunca más de 24.
- **Escoge → Pon → Corre → Puntos** (~35 s por ronda). A cada quien le salen SUS 3 (`p.op`, `ofrece`): una trampa, una que ayuda y una sorpresa; **no hay carrera por escoger** (antes era de quien la tocara primero) · todos ponen la suya a la
  vez (`PON` 18 s; se arrastra, «Girar» y «Poner aquí») · todos corren a la puerta de arriba con **una sola vida**, antes de que los alcance el veneno rojo (`NIVEL.veneno`) · las piezas se quedan: cada ronda es más difícil.
- **Lo que sale depende de cómo les fue** (`s.caso`): llegaron todos → dos trampas para cada quien · no llegó nadie → una bomba para cada quien · si no, la sorpresa es bomba, la bolsa, otra trampa u otra que ayuda.
- **Puntos** (`PUNTOS`): llegar 3 · llegar primero +1 (si nadie más llegó, +2 en vez de eso; con 2 personas no aplica) · llegar después de dos rondas sin lograrlo +2 (`p.sin`) · llegar con la **bolsa de Berries** +2 · tu trampa tumbó a
  alguien +1 por cada uno. **Si llegan TODOS, o no llega nadie, nadie suma nada**: es lo que obliga a ponerlo difícil pero no imposible (su secuela lo quitó y se murió); no cambiarlo.
- **La bolsa**: solo una en la torre; alguien la pone donde sea peligroso y a cada quien le sirve la suya (que otro la agarre no te la quita). Se queda hasta que alguien salga con ella.
- **Los bloques defienden**: lo macizo para la bala (`alcance`), corta la lumbre (`llama`) y frena el mazo (`barre`: si choca con algo se mece en el hueco más grande; sin hueco se queda quieto). Una trampa tapada sale con un escudo azul (`tapada`).
  El cañón dispara dos veces por vuelta y la lumbre quema para arriba y para abajo.
- **4 torres de 9 × 12** (`TORRES`, cada una también al revés; sale una al azar), cada una un piso de la cárcel (`TEMAS`, `PISO`): Dos caminos = Infierno Carmesí · Islas = Helado · Tres carriles = del Hambre · El tubo = Ardiente. Se escogieron
  midiendo por dónde se puede subir: en las de antes 73–100 % de las rutas pasaban por el mismo cuadro (una trampa cerraba todo); en estas, 52–63 %. De abajo hacia arriba, porque en un teléfono parado la gente se ve más grande.
- **Piezas** (`PIEZAS`): cera de Mr. 3, goma de Luffy (te avienta para arriba) y hielo (resbala) se pisan · navajas, mazo, cañón y lumbre tumban · la bala de Buggy quita UNA pieza de rondas anteriores. Todas van al mismo ritmo (`T`) y solo
  dependen de la hora: hacen lo mismo para todos. Nadie choca con nadie, así que cada quien corre su propia carrera y el internet de otro no te afecta.
- **Tres botones: ◀ ▶ y BRINCA** (también flechas / A D y Espacio). Mantener = más alto; pegado a una pared te resbalas y brincas de ella. El brinco perdona (`COYOTE`, `GUARDA`). Sin palanca, a propósito.
- **Siempre se puede salir**: una pieza solo se acepta con una RUTA que de verdad llegue. La busca el teléfono de quien la pone (`impel-busca.js`, en un Worker; si no se puede, de a poquito en la página) y la sala solo la camina (`sirve`). Si no
  hay, «Así nadie puede salir. Muévela». Cambiar la física o una torre = volver a sacar `SALIDAS` con `prueba-impel.mjs --rutas`.
- **El marcador ES el resultado.** Empate en primer lugar = corren solo ellos en la misma torre y gana quien llegue antes (si nadie llega, quien subió más). Nunca queda empatado.
- **Nadie manda su posición**: el teléfono manda `{ q, n, b }` (número, en qué paso de 60 por segundo, qué trae apretado) y `corre()` saca la MISMA cuenta en la sala y en cada teléfono; lo tuyo se ve al instante y a los demás `DEMORA` 180 ms atrás.
  Con 320 ms de retraso: cero correcciones. Lo que va a salir (`rng`) NUNCA sale en `view`.
- **Kamikaze** (a los 5 s de correr): los dos que vuelan regresan en la ronda siguiente con sus puntos; uno por ronda, en escena aparte (`reune`). Si queda uno solo, todavía tiene que llegar.
- Reglas en Studio: Dificultad (`NIVEL`: qué tan seguido la sorpresa es otra trampa, qué tan rápido van y cuánto tarda el veneno) y **cuántas rondas** (`options.impel.rondas` 3 · 4 · 5, por defecto 5). `MesaOwn.rondas` es el
  mismo campo que en Kizaru. Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. A 5 rondas dura ~2:35 con computadoras; con gente, como 3 minutos.
- La torre se ve completa, sin mover la cámara: los puntos van arriba en el teléfono y a un lado en OBS y la computadora (`forma`, `hueco`). Al correr, en tu teléfono solo sale tu nombre; en OBS y si ya nada más miras, todos.
- `impel-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-impel.mjs [partidas]`) · `impel.js` = tarjetas (en OBS, un renglón por persona con sus 3), poner, control, gente, cámara, podio · `mundo.js` = torre, celdas, piezas, veneno, mar del final, todo en código · `impel-bot.js` (busca su
  ruta como cualquiera) · `impel-audio.js`. Trajes `magellan` y `preso` en `motor/ropa.js`. Se practica solo en una torre de muestra mientras llegan los demás.
- Probar: `/juegos/impel/index.html#prueba=1&d=2&r=5` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = esperando a alguien, `&lag=160`).

### 🌊 Carrera de wavers en Skypiea (`wavers`)

Mesa de **2 a 8** en vivo (dueño 2026-12-31: «mario kart ya tiene uno mobile, analiza cómo funciona… unas 3 pistas nada más, pero lo más cerca de mario kart, con items»; es *Mario Kart Tour*, medido cuadro por cuadro de sus videos). Cada quien va parado
en su waver con alas de Skypiea y su color. **Ohara chan de Gan Fall**, sobre Pierre, recibe y cuida. Entrada de 15.6 s con una jugada de muestra. Plan y medidas: `docs/juego-wavers.md`. Solo se copia la mecánica: nada de nombres, música ni pistas de Nintendo.

- **El manejo ya lo aprobó: no cambiarlo sin que lo pida** (`manejo.js`, 120 pasitos por segundo; lo usan el teléfono, las computadoras y la muestra). El waver acelera solo. Un pulgar donde sea: a los lados da vuelta; quedarse de un lado **derrapa** y al
  soltar sale el turbo (azul, naranja y, en Manual, morado azulado). Rebufo atrás de alguien, planear y acuaplaneo.
- **Brincar = tocar en la rampa** (dueño 2027-01-01: «no entiendo cómo brincar»): al acercarse a una rampa o a una ola sale el botón grande «¡Toca!» (`puedeTruco`: desde 0.7 s antes hasta 0.55 s en el aire); tocar donde sea, jalar el dedo para arriba o Espacio (`pica`) = pirueta y turbo
  al caer (planeando, también al despegar). Sin tocar NO hay turbo. Ese toque nunca gasta el objeto.
- **Salida: luces + reloj con 3, 2, 1** (mismo día: «que tenga el reloj… para saber cuándo arrancar con el turbo dando tap»; `salida`, `toca`, `M.SALIDA`): el primer toque desde que sale el 1 es el que cuenta; en lo dorado = salida perfecta, en lo verde = buena, antes = «Muy pronto» (sin castigo). Picarle mucho no sirve.
- **Un salto va por un camino fijo** (`vuelo` en `pista.js`): la altura depende de por dónde va, no de la velocidad, así que siempre se llega por ENCIMA de la otra orilla y nadie se cae por ir encogido o golpeado. Aros y monedas del vuelo usan ese mismo camino (`q.vuelo`). Si se cambia una rampa, correr
  `prueba-wavers.mjs` (revisa todos los saltos). Los atajos van a la altura de la pista mientras están pegados a ella.
- **Cada quien escoge en su teléfono** (botón del volante; `dedo.js`, `ohara-wavers-manejo`): **Automático** (derrapa sola, por defecto) o **Manual** (toca = brinca y derrapas tú), volante inteligente y qué tan sensible.
- **Tres pistas** (`pistas.js`; un archivo de escenario por cada una): **Playa Ángel** (`playa`, fácil, con laguna y pueblo), **Upper Yard** (`bosque`, la selva y adentro de la serpiente Nola) y **la tormenta de Enel** (`tormenta`, de noche, el tallo gigante, aros para planear y
  sin barda en partes). Todas traen atajo. `pista.js` las arma; lo que se ve es lo que se pisa.
- **Objetos** (`objetos.js`): monedas, Dial de turbo (y triple), nube tirada, bola que rebota, tiburón del cielo que persigue al de adelante, trueno al primero (un nubarrón avisa), **Raigo** (encoge a los de adelante), Mantra (nada te pega), Dial de impacto y **silbato** (Pierre
  te lleva). Al de atrás le tocan los mejores. **Una caja = UN objeto** (dueño 2027-01-01: «me da 3 aunque solo agarre una»; una fila de cajas también, `OTRA_CAJA`) y se guardan hasta 3; cada uno trae su propia ruleta (`r`), así lo que ya traías nunca se esconde. La sala manda solo el objeto nuevo y se agrega al final:
  nunca mandar la lista completa (pisaba lo que ese teléfono ya había usado y «reaparecía»). Tocar = usar; deslizar abajo = para atrás. Traer una nube protege la espalda. Juntar tres iguales = **frenesí**. Cada moneda sube un poco la velocidad (tope 10); un golpe te quita.
- **Gana quien llega primero.** En la copa, 10 · 8 · 6 · 5 · 4 · 3 · 2 · 1 puntos por carrera (`PUNTOS`). **Las computadoras llenan hasta 8 pero no ganan**: corren y estorban; los lugares, el podio y las Berries son solo de personas. Con el primero en la meta quedan 30 s
  (`CIERRA`).
- **Es la otra excepción a «nadie manda su posición»** (con Dressrosa): a esta velocidad, corregirla se siente como jalones. Cada teléfono maneja su waver y manda `{ q, t, c, p, a, v, i, o, m }` 20 veces por segundo (dueño: «optimización, pero sin perder la buena calidad»); la
  sala revisa que se pueda (velocidad, por dónde va, vueltas completas). Los demás se dibujan adelantados a donde van (`siguelo`). **Lo que te pega lo decide TU teléfono**; qué objeto te toca lo escoge la sala. `c` = número de colocación: cambia cuando alguien más lo mueve.
- **`relleno` y `previo`** (nuevos en el contrato de la sala, los dos opcionales): `relleno(state)` = lugares que maneja la sala además de las computadoras de la mesa; con él siempre hay quien cuide la carrera, y a quien deja de mandar `AUSENTE` 5 s lo maneja la computadora
  hasta que vuelve. `previo(options, seed)` = qué pista tocó, para armarla y practicar desde que esperan.
- Reglas en Studio (`WAVERS_OPTIONS`, los mismos valores que `ESCOGE`; salen solas en la mesa, Juego rápido e Invitar a jugar por `countsOf`): Dificultad (`NIVEL` = velocidad), **pista** (al azar · cada una · copa de las 3), vueltas 1 · **2** · 3, objetos normales / a lo loco /
  sin, cuántos traes 1–**3**, frenesí, llenar con computadoras, volante inteligente, espejo y acostado (apagado). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. **Sin Kamikaze.** 2 vueltas = ~2 minutos más la entrada; la copa, como 6.
- **Ranking**: récord de **mejor vuelta en cada pista** (`lib/chests/laps.ts`; sale de `registro` → `ChestPlay.log`); no cuenta si la acabó la computadora.
- OBS y quien mira ven dos cámaras (quien va ganando y la mejor pelea) con el mapa en medio, una sola que va y viene, o a quien escojas (`table.camera`), con la tabla de los 8 abajo.
- **Los objetos se ven en el stream** (dueño 2027-01-01: «no me muestras los items que tiene cada uno ni qué le salió»): arriba del letrero de cada cámara, lo que trae esa persona en grande, con su ruleta girando y, con letras, «Le salió: …» y «¡Usó …!» (`llevan`); en la tabla, TODO lo que
  trae cada quien, y se prende en dorado cuando le sale algo. Es el mismo dibujo que ve quien juega (`pintaHuecos`). Un objeto nuevo solo necesita su `DIBUJO` y su nombre en `NOMBRES`.
- `wavers-reglas.js` (`cloudflare-juegos/prueba-wavers.mjs [carreras] [--sim]`) · `wavers.js` = director, cámaras, lo que se lee · `corredores.js` = waver y persona · `cosas.js` = objetos en la pista · `modelos.js`, `kit.js`, `mundo.js`, `pisos.js` = dibujo, todo en código ·
  `bot.js` (cómo maneja) y `wavers-bot.js` (qué hace) · `muestra.js` · `podio.js` · `audio.js` (una tonada por pista). Traje `ganfall` en `motor/ropa.js`. Si el teléfono va lento baja solo la nitidez y luego qué tan lejos dibuja.
- Probar: `/juegos/wavers/index.html#prueba=1&d=2&pista=1` (`pista` 0 = al azar, 4 = copa; `&vueltas=2&objetos=1&traes=3&espejo=1&llena=0`, `&a=@uno,@dos,…`, `&ver=1` = todos solos, `&auto=1` = tu waver se maneja solo, `&ya=1` = sin entrada, `&espera=1` = esperando a
  alguien, `&lag=160`, `&lado=1`, `&modo=manual`, `&fps=1`).

### 🗺️ La ruta del Grand Line (`ruta`)

Tablero de **2 a 8** en vivo (dueño 2027-01-02: pidió juegos «más pesados, como el Smash y el Mario Kart» y «trabajes todo de corrido, tú decide cómo implementar el juego»; es la mecánica de los juegos de tablero con minijuegos). Un
mapa con 9 islas de la serie; recibe **Ohara chan de Gol D. Roger** y los demás van de capitanes con su color. Entrada de 20 s con tres jugadas de muestra. **Cada ronda**: TODOS tiran y navegan al mismo tiempo y luego juegan uno de los juegos de
Ohara, cortito.

- **Todos a la vez, nunca por turnos** (dueño 2027-01-02, «cambia todo lo que veas necesario», después de medirlo: con turnos, de 8 personas cada una se pasaba 12 de 20 minutos sin hacer nada; ahora, 4 y medio de 14). Cada quien va en su propio momento (`s.t[i]`: tira,
  camina, escoge, cae… `listo`) mientras `s.phase` es `mar`; `deQuien(s, i)` = la partida vista por esa persona, y así la usan la pantalla y las computadoras.
- **Navegar**: «¡Tira!» (dado del 1 al 10; antes se puede usar UN objeto) y lo que haya en la casilla: oro · marinos (pierdes) · cofre (objeto) · duelo · cada isla hace lo suyo (`evento`): Dorry y Brogy le cobran a quien va ganando, Chopper, la tormenta de Alabasta, la corriente
  a Skypiea, la campana, Aqua Laguna (solo a quien esté parado), la sombra de Moria, la burbuja, la guerra de Marineford (se parte el oro a la mitad con quien más trae) y Laboon (tiras otra vez). De paso: la tienda de **Nami** y **Perona**, que roba oro o un Poneglyph.
- **Con 15 de oro lees el Poneglyph** al pasar. Se queda en su lugar hasta que todos acaban (`leidos` → `muda`): lo lee cualquiera que pase en esa ronda, no gana quien toca primero ni quien tiene mejor internet. Desde 3 personas hay dos (`DOS`). Si te quedas parado junto a uno sin
  oro y lo ganas en el juego, lo lees al empezar la siguiente ronda. Gana quien tenga más Poneglyphs y, si empatan, más oro: nunca hay empate. El último tercio (máx. 3 rondas) es el **Nuevo Mundo**: todo el oro vale doble. Dentro del juego se dice **oro**, nunca Berries.
- **Lo que le haces a otro vale aunque vaya caminando**: Room lo detiene donde va y sigue desde allá con los pasos que le quedaban (`detiene`, `lleva`, `p.mov`). El Coup de Burst no se puede usar sin el oro para leer (`sirve`).
- **Duelos** (uno por ronda): se juegan cuando todos acaban, con una entrada corta (cara a cara y la jugada de muestra), y los demás dicen a quién le van: +3 / −3 (`votos`, `VA`).
- **Para que no decida la suerte**: ganar el juego de la ronda es lo que más oro da (10), el último lugar escoge a qué se juega (de tres) y al final quien ganó más juegos se lleva un Poneglyph extra.
- **En pantalla** (`foco`): tu cámara va contigo mientras no acabas; luego, y en OBS, con quien le esté pasando lo más interesante (`INTERES`). De los demás se ve lo que les pasa, pero no suena ni sacude la pantalla, salvo que te lo hagan a ti. Una flecha en la orilla dice hacia dónde
  queda el Poneglyph y a cuántos pasos (`rumbo`).
- **El juego de la ronda corre DENTRO de la partida del tablero** (`conJuegos(GAMES)`: `s.juego.s` es el estado completo del otro juego). Nadie cambia de sala. El teléfono abre la página de ese juego en un iframe (`caja`) con el token
  `tablero`: `motor/sala.js` (`desdeElTablero`) habla con la página de afuera (`window.oharaTablero`) en lugar de conectarse. Mientras, el tablero suelta la tarjeta de video (`suelta3d`) para que el teléfono nunca cargue dos mundos a la vez.
  Con `anuncia` se espera a que a todos les cargue (máx. 15 s).
- **Qué juegos salen**: `ruta-juegos.js`, un renglón por juego (cuántas personas, sus opciones para que dure poco, `largo`, `e` = equipos / jefe / duelo). 33 con 3 o 4 personas, ~15 con 5 o más, 7 solo de duelo. Fuera los muy largos, Kizaru y
  Akainu (ahí nunca gana el jefe) y los que necesitan cartas de la web (Mantra, memorama). No se repite uno hasta que ya salieron los demás. **Un juego nuevo = su renglón ahí** y `node prueba-ruta.mjs --juegos`.
- A quien no contesta se le tira solo (`aus`: cada vez espera menos); si en toda una ronda nadie toca nada, se acaba.
- El teléfono manda `{ k, d: 1 }` (tira) · `{ k, u, a, n }` (objeto) · `{ k, o }` (escoge), con la `k` de SU momento · `{ l: 1, g }` (ya me cargó) · `{ g, v }` (a quién le va en el duelo) · `{ g, j }` (una jugada del juego de la ronda). El azar (`rng`, `bolsa`) y lo secreto de cada juego NUNCA salen en `view` (`para`
  pasa por el del juego de adentro).
- Reglas en Studio (`RUTA_OPTIONS`, los mismos valores que `ESCOGE`; salen por `countsOf` en la mesa, Juego rápido e Invitar a jugar): Dificultad (segundos para decidir, y la de los juegos), rondas 4 · **6** · 8 · 10 · 12 · 15, solo los juegos
  cortos, explicar cada juego la primera vez, el último escoge, Poneglyph extra y duelos. Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. **Sin Kamikaze ni Maldad.** A 6 rondas, con computadoras: ~11 min con 2 personas, 12 con 4 y 14 con 8 (más si los juegos salen largos).
  No sale en el sorteo de los torneos (`NOT_DRAWN`).
- **Balance medido** (no mover sin volver a simular; con cada juego de un minuto): acaba sin ningún Poneglyph 1 de cada 6 (antes 1 de cada 3) y, con 4, quien es un poco mejor en los juegos gana ~67 %.
- `ruta-mapa.js` (casillas y a dónde llevan: lo que se ve es lo que se camina) · `ruta-reglas.js` · `ruta-juegos.js` · `ruta.js` = botones, cámara, el juego encima, podio · `mundo.js` = mar, islas, dados, Poneglyphs, todo en código ·
  `ruta-bot.js` (`conBots`: en el juego de la ronda juega la computadora de ESE juego) · `ruta-audio.js`. Pruebas: `cloudflare-juegos/prueba-ruta.mjs [partidas] [--largo] [--juegos]`. Trajes `roger` y `capitan`.
- **Cambiar las reglas de CUALQUIER juego cambia también este**: se despliega `ohara-juegos` como siempre. Con una partida en curso, mejor no: puede durar más que los 30 min que Cloudflare espera.
- Probar: `/juegos/ruta/index.html#prueba=1&d=2&r=6` (`&c=1` = solo cortos, `&e=0` = sin explicar, `&ultimo=0&premio=0&duelos=0`, `&juego=dice` = siempre ese juego, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&yo=2`, `&ver=1` = todos solos, `&solo=1` = tu
  lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lag=160`, `&ritmo=3` = más rápido, `&lado=1` = acostado).

### 🖐️ El Nervioso de Hawkins (`nervioso`)

Mesa de **2 a 8** en vivo (dueño 2027-01-01: pidió un juego basado en Manotazo / El Nervioso / As-dos-tres y, al aprobar el plan, «respeta la original cuando es 1 vs 1»). En la guarida de noche de **Ohara chan de Basil Hawkins**, con velas,
muñecos de paja y su espantapájaros gigante atrás. Cada quien tiene su manota. Entrada de ~20 s con una jugada de muestra hecha con las reglas de verdad.

- **Las cartas caen solas mientras se cuenta; toda la pantalla (o Espacio) es PEGAR.** Se pega cuando la carta es el número de la cuenta. El **último en pegar se lleva la pila** y quien pega cuando no era, también. Un solo control.
- **Con 2 personas = las reglas ORIGINALES**: se cuenta del As al Rey (A, 2… 10, J, Q, K) y SOLO se pega si la carta es el número. **Con 3 o más** se cuenta del 1 al 10 y también se pega con **dos iguales seguidas** (`s.corta`, `coincide`): con las originales
  había un manotazo cada ~12 s y así cada ~9. No poner lo de las iguales con 2.
- Gana la ronda quien se quede sin cartas y **se salve del siguiente manotazo**. Si nadie tiene cartas, Hawkins sigue tirando y gana el primero que pegue (`sub`); a los `TOPE` 2 min, último manotazo y gana quien tenga menos. 3, 2 y 1 puntos por ronda; el
  último lugar no gana nada. **El marcador ES el resultado**; empate en primer lugar = otra ronda solo entre ellos.
- **Gana quien reacciona, no quien tiene mejor internet**: como en el Duelo de espadas, cada teléfono mide desde que ÉL pintó la carta (`vio`) hasta el toque y manda `{ k, r, t }`; la sala espera `GRACIA` 700 ms. La carta se avisa `VISTA` 320 ms antes (sale
  tapada y se voltea a su hora). Menos de `MINIMO` 100 ms = adivinó (falta). Un toque justo cuando cambia la carta cuenta para la anterior. Probado con 250 ms de retraso: gana igual quien pega antes.
- **Nadie sabe qué cartas vienen**: `view` solo dice CUÁNTAS tiene cada quien; cuáles y el azar (`rng`) NUNCA salen.
- **Maldad: amagar** (opcional, apagada; ver Maldad): botón para aventar la mano y detenerla. Quien pega en falso justo después (`CAYO` 1.1 s) «cayó en tu amago». Uno cada `AMAGO` 4 s.
- Reglas en Studio: Dificultad (`NIVEL`: cada cuánto cae una carta, `dos` = con 2 personas; en Extremo a ratos se esconde la cuenta) y **cuántas rondas** (`options.nervioso.rondas` 1 · 2 · 3, por defecto 2; `MesaOwn.rondas`). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. **Sin
  Kamikaze.** Una ronda en Normal: ~40 s con 2 personas y ~70 a 90 con 3 a 8 (simulado).
- **La carta nueva SIEMPRE tapa a las de abajo** (`plano` en `nervioso.js`): la pila va recargada hacia la cámara, así que lo chueco de cada carta, lo que se separan y las manos se acomodan sobre ESE plano, nunca sobre la mesa. Antes, en 6 de cada
  10 cartas una vieja quedaba delante y no se sabía cuándo pegar (dueño 2027-01-01).
- La cuenta va pegada a la carta (arriba en el teléfono y OBS, a la izquierda acostado) para compararlas de un vistazo, y se oye: cada número es una nota más alta. En OBS, la mesa completa con cuántas cartas le quedan a cada quien y cuánto tardó.
- `nervioso-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-nervioso.mjs [partidas] [--sim]`) · `nervioso.js` = control, manos, cartas, entrada, podio · `mundo.js` = guarida, espantapájaros, mesa, cartas, todo en código (la manota es la de `coliseo/mano.js`) ·
  `nervioso-bot.js` · `nervioso-audio.js`. Traje `hawkins` en `motor/ropa.js`; los demás van de `samurai` sin sombrero. Se practica solo mientras llegan los demás, aunque haya una sola persona.
- Probar: `/juegos/nervioso/index.html#prueba=1&d=2&rondas=2` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&mal=1` = con amagos, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = esperando a alguien, `&lag=160`).

### 🃏 Póker en el Gran Tesoro (`poker`)

Mesa de **2 a 8** en vivo (dueño 2027-01-01: «un juego de poker texas holdem donde pueda apostar mis berries… bien tematizado, investiga cómo es el juego para hacer ese mismo juego»). Es el **Texas Hold'em sin límite de siempre**, con las reglas de torneo de la TDA y
sin inventarle nada. En el casino Gran Tesoro, **Ohara chan de Gild Tesoro** reparte; los demás van de gala blanca con sombrero de su color y a quien pierde todo lo vuelve estatua de oro. Entrada de 18 s con una mano de muestra.

- **Se juega** con botones: Retirarse · Pasar / Pagar · Subir (barra, y atajos de medio bote, bote y todo). Siempre dice qué tienes («Par de ochos») y «Qué le gana a qué» está a la mano. Cada palo trae su color (♠ negro ♥ rojo ♦ azul ♣ verde). Si te acabas el tiempo,
  pasa o se retira solo; a quien ya no contesta no se le espera (`AUSENTE`) hasta que toque «Ya regresé».
- **De quién es el turno se ve de lejos** (dueño 2027-01-01: «no se entiende bien de quién es el turno»): a quien le toca le cae un reflector (`toca`/`haz` en `mundo.js`) y trae «Le toca · 18» con su reloj; arriba sale su nombre con su color y cuántas personas van antes que tú
  (`antesDeMi`). En TU turno se prende toda la orilla en dorado (`body.metoca`) y dice «¡Te toca!» sobre tus botones; si no, «Todavía no te toca» (`#aviso`): los botones para dejarlo escogido parecían los de tu turno.
- **Acostado y en computadora tus cartas van al centro, en tu lugar**: en la orilla tapaban a quien se sienta a tu izquierda. No regresarlas ahí.
- **Lo que tienes enfrente es lo tuyo**: todos entran con lo mismo y salen con lo que les quede. Se acaba cuando alguien se queda con todo o, pasado el tiempo, al terminar esa mano. Botes aparte si alguien va con todo, fichas que sobran y empates: como en un casino.
- **Dos formas** (`options.poker.entrada`): **0 = sin apostar** (por defecto: 100 monedas de juego y Berries por lugar, como los demás) · **50 · 100 · 200 · 500 Berries de verdad**. Ohara no pone ni se queda con nada: lo que gana uno es lo que pusieron los otros.
- **La entrada con Berries** (`lib/chests/apuestas.ts`; `entradaOf` / `entradaDe`, `Seat.bet`, `acceptBet`):
  - Nadie apuesta sin querer: en /juegos le sale «Entrar con ฿50» con su saldo (`BetCard`) y hasta que acepta no entra a la mesa. Solo con SU cuenta (Palmstreet vinculado; con puro nombre, no), con saldo DISPONIBLE y diciendo que es mayor de edad. Si cambia la cantidad, se
    vuelve a preguntar. Studio dice «Falta que acepte». El dueño, si juega, pone y se lleva lo suyo como cualquiera.
  - **Se cobra al empezar**, en una sola transacción con candado por persona (`poker:in:<mesa>:<partida>`, `kind: "bet"`): o pagan todos o no empieza. **Se paga al terminar** (`poker:fin:…`, `bet_win`) lo que cada quien tenía enfrente. Cada llave es única: nunca cobra ni paga dos veces.
  - Cancelada, terminada antes, sala que se perdió o cuentas que no cuadran = **cada quien recupera su entrada**. Apostar no cuenta como ganar ni gastar Berries (`NOT_EARNED`).
  - Salas privadas, mesas de prueba y contra la computadora: nunca con Berries (`sinApuesta`).
  - **Viene apagada**: en México un juego con apuesta puede pedir permiso de Segob (Ley Federal de Juegos y Sorteos) y los Berries se ganan comprando y se canjean. Studio lo avisa al prenderla. No cambiar el valor por defecto.
- **El stream ve la mano de todos** (dueño 2027-01-01: «en el obs debería de poder ver la mano de todos»): en OBS las cartas van de frente, con qué tiene cada quien y su porcentaje de ganar (`tele`, `porcentajes`); las de quien se retiró, en gris. Quien juegue con el live abierto también las puede ver:
  por eso se apaga con «Cartas de todos en el stream» (`POKER_OPTIONS.vistas`, prendido por defecto), y conviene apagarlo si se apuestan Berries.
- **SECRETO**: el mazo nunca sale en `view`; `para` le manda a cada quien solo sus cartas. Quien mira y los demás no reciben nada hasta que se enseñan. Las de todos (`todas`) solo le llegan a OBS, con una llave que firma Ohara para la escena del overlay (`SEES_ALL` en `lib/chests/room.ts` = `TODAS` −2 en el
  worker y en las reglas): un teléfono no la puede pedir (`prueba-poker-sala.mjs`). Se baraja con `crypto`, NO con la semilla de la mesa (con ella alguien podría adivinar las demás).
- Reglas en Studio (`POKER_OPTIONS`; salen por `countsOf`): Dificultad (`NIVEL` = segundos para decidir, 30 / 20 / 14 / 9, y cada cuánto suben las ciegas), **con cuántos Berries entran** y **cuánto dura** 10 · **15** · 20 · 30 minutos o hasta que quede uno (0). Berries sin apostar 50 / 25 / 15 / 10 y 5 del 5.º
  al 8.º. **Sin Kamikaze.** Si en 3 manos seguidas nadie toca nada, se acaba.
- El teléfono manda `{ k: turno, j: "f" | "c" | "r", n }`, `{ e }` (un gesto), `{ v: 1 }` (aquí estoy) o `{ m: 1 }` (enseño mis cartas).
- `poker-reglas.js` (mismo contrato + `para`; `cloudflare-juegos/prueba-poker.mjs [partidas]` revisa que la suma siempre sea la misma y que nada se escape) · `poker-manos.js` = qué mano es y quién gana · `poker.js` = control, cámara, gente, podio · `mundo.js` = casino, mesa, cartas, monedas,
  hacerse de oro, todo en código · `poker-bot.js` (juega solo con lo que ve una persona) · `poker-audio.js`. Trajes `tesoro` y `gala` en `motor/ropa-codigo.js` / `motor/ropa.js`. No pide cambios en la base.
- Probar: `/juegos/poker/index.html#prueba=1&d=2&dura=10` (`&obs=muestra&ver=1` = como sale en el stream, `&vistas=0` = ahí con las cartas tapadas, `&e=50` = como se ve con Berries, sin cobrar nada; `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = esperando a alguien, `&lag=160`, `&lado=1`).

### 🎱 El ocho loco de Law (`ocho`)

Mesa de **2 a 8** en vivo (dueño 2027-01-02: «Ocho loco (tipo UNO)… Color o número, +2, +4, reversa y «te salto». Es el mejor para fregar a los demás»). En la cubierta del Polar Tang, el submarino amarillo, con Bepo mirando, reparte **Ohara chan de Trafalgar
Law**. Los demás van de su tripulación, con gorro y pañuelo de su color. Entrada de ~18 s con una mano de muestra jugada con las reglas de verdad. Cartas propias: nada de nombres ni dibujos de UNO.

- **Por turnos**: echas una del mismo color o del mismo número (o signo) que la de arriba. Si no tienes, tomas UNA; si esa sí queda, la puedes echar. Las que sirven se levantan y las demás se oscurecen: no hay que saberse las reglas. Siempre se puede tomar aunque traigas con qué.
- **100 cartas**: por color, un 0, dos de cada número (1–7 y 9), dos +2, dos reversas y dos «¡Te salto!»; cuatro **8 locos** (escoges color) y cuatro **8 loco +4**. El 8 ES el comodín: no hay ochos de color. Con dos personas la reversa te deja tirar otra vez.
- **¡Última!**: con una carta hay que gritarlo (botón rojo, antes o después de echar la penúltima). Si se te pasa, a los demás les sale «¡Cachar a @x!» unos segundos y tomas 2.
- Gana quien se quede sin cartas; los demás quedan según cuántas les quedaron. Con varias rondas, 3, 2 y 1 puntos. Empate en primer lugar = otra de 3 cartas solo entre ellos: nunca queda empatado. A los 4 minutos (`TOPE`) sale la última vuelta: cada quien juega una vez más, el +2 o +4 que venga encima sí se come, y gana quien tenga menos.
- **Dejar una carta lista** (`pre`; solo en el teléfono, la sala no se entera): mientras esperas tocas una (✓) y sale sola en tu turno si todavía queda; con el 8 loco o el 7 se abre la pregunta. Es lo que más acorta la espera: con 8 personas se esperan ~35 s entre turno y turno, y ~27 si la mitad de las veces la dejan lista.
- Se acaba tu tiempo = toma carta y pasa. Al SEGUNDO turno seguido perdido (`tarde` → `aus`) se le juega rápido (`AUSENTE`) hasta que toque lo que sea. Solo si nadie toca nada en dos vueltas y además pasan `QUIETOS` 60 s se acaba la partida: con una vuelta, un turno perdido por persona la terminaba.
- **SECRETO**: `view` solo dice CUÁNTAS tiene cada quien y `para` le manda a cada quien las suyas; el mazo nunca sale y se baraja con `crypto`. OBS ve las de todos con la misma llave firmada del póker (`SEES_ALL`), si `vistas` está prendido. `prueba-poker-sala.mjs ocho` lo revisa en la sala.
- Reglas en Studio (`OCHO_OPTIONS`, los mismos valores que en las reglas; salen por `countsOf`): Dificultad (`NIVEL`: 20 / 13 / 9 / 6 s por turno), **rondas** **1** · 2 · 3, **con cuántas cartas empiezan** (0 = automático: 7 si son dos, 5 de 3 a 5 personas, 4 desde 6) · 5 · 7 · 10, **los +2 y +4 se
  juntan** (sí), **el 7 cambia manos** (no; «¡Shambles!») y **cartas de todos en el stream** (sí). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. **Sin Kamikaze ni Maldad**: ya trae con qué fregar. Una ronda, de 2:30 a 4 minutos con gente que piensa de 2 a 8 s (simulado; entre computadoras, como 2). En los torneos no sale en el sorteo solo (mucha suerte).
- El teléfono manda `{ k: turno, j: "c" | "t" | "p", c, o, q }` (echar, tomar, pasar; color escogido, con quién cambio), `{ u: 1 }` (¡Última!), `{ z: lugar }` (cachar), `{ e }` (un gesto) o `{ v: 1 }` (ya regresé). Lo tuyo vuela al instante (`mia`); cada carta que se mueve sale de `hechos` (qué pasó y a
  qué hora), nunca de comparar estados.
- **La mano de muestra de la entrada usa los mismos números de `hechos` que la partida**: al empezar la ronda `visto` se pone al día; sin eso, las primeras ~15 jugadas salían dobles y sin sonido.
- `ocho-reglas.js` (mismo contrato + `para`; `cloudflare-juegos/prueba-ocho.mjs [partidas] [--sim]`) · `ocho.js` = control, cartas, gente, cámara, podio · `mundo.js` = submarino, Bepo, mesa con la ruleta del color, cartas, ROOM, todo en código (los lugares son los de `poker/mundo.js`, `acomoda`:
  cambiarlos cambia los dos) · `ocho-bot.js` (solo ve lo que ve una persona; a veces se le olvida gritar) · `ocho-audio.js`. Trajes `law` y `corazon`.
- Probar: `/juegos/ocho/index.html#prueba=1&d=2` (`&rondas=1&cartas=7&acumula=0&siete=1&vistas=0` = las opciones, `&obs=muestra&ver=1` = como sale en el stream, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` =
  esperando a alguien, `&lag=160`).

### 🍩 La subida de Katakuri (`katakuri`)

Mesa de **2 a 8** en vivo (dueño 2026-12-31: «empecemos con el juego de Katakuri, revisa slime.mp4»; es *Slime Climb* de Fall Guys). Katakuri volvió mochi su torre de dulces: la masa sube desde abajo y todos corren a la mesa de la merienda, donde está
**Ohara chan de Katakuri** con sus donas (se enoja porque lo vieron comer). Los demás van de conejos de Whole Cake con su color. Entrada de 17.6 s con tres jugadas de muestra (los puños, agarrar y la bola que cuelga).

- **En computadora** (dueño 2027-01-01: «no es la mejor experiencia»): la cámara va más lejos y más alta, y las rejas y postes que quedan entre ella y tú se deshacen en puntitos (`CERCA`, `despeja` en `mundo.js`). El primer clic atrapa el ratón
  (`raton`): mueve la cámara, izquierdo = brincar, derecho = agarrar; si corres sin moverlo, la cámara regresa sola al camino. Solo con teclado se juega igual que antes. En el teléfono y en OBS no cambió nada.
- **La pista es una réplica, tramo por tramo, de la original** (dueño 2026-12-31, de la primera versión: «no tenemos el piso que se mueve, los puños no llegan al final… no es una réplica exacta, que eso es lo que quiero»; `CARRILES`, medida cuadro por cuadro de su video): corral,
  embudo y curva → 1 triángulos que rebotan → 2 tres puños de lado a lado → 3 rampa con cañón y bolas → 4 escalones altos con puños → 5 piso que se mueve hacia la orilla, con torres → 6 troncos EN ALTO sobre ese mismo piso (si te caes, te regresa al 5) → 7 martillos sobre
  caramelo resbaloso → 8 pasillo angosto con cuatro puños → 9 el final en L, sin orillas: torres y luego tres bolas que cuelgan. No cambiarle tramos sin que lo pida; más difícil, sí («después podemos hacerlo aún más difícil»).
- **Palanca y dos botones: Brincar y Agarrar** (también WASD/flechas, Espacio y K; la mitad derecha de la pantalla brinca). Brincar otra vez en el aire = **clavado** (`CLAVA`): llega más lejos, pero caes de panza (`PANZA`). En el teléfono, parado o acostado.
- **Agarrar** (dueño: «que puedas agarrar al oponente para atraparlo o molestarlo… y que entre ellos se puedan joder más»): a quien tienes enfrente (`ALCANCE` 1.6) lo detienes hasta `AGARRA` 1.1 s, lo arrastras y al soltarlo lo jalas para atrás. Agarrado, picarle a Brincar te zafa antes
  (`ZAFA`). Uno cada `OTRA` 1.5 s, y a quien soltaron nadie lo agarra en `SUELTO` 1.7 s. No da puntos; en el podio sale 😈 quién agarró más. Es la «Maldad» de este juego (`options.maldad.katakuri`, el mismo interruptor) y es el ÚNICO donde viene **prendida**.
- **Los cuerpos son macizos** (`cuerpos`): se empujan, se estorban, y quien viene rodando se lleva a otros («¡Te llevó rodando!»).
- **Lo que te pega te avienta** (`TUMBA` 0.9 s rodando; luego parpadeas `INMUNE`), no te saca: los puños salen siempre de la pared de adentro y llegan hasta la otra orilla, así que te tiran al tramo de abajo y sigues desde ahí. **Solo la masa (o el vacío) te quita una vida.**
- **Vidas por ronda y bandera a la mitad** (dueño 2026-12-31: «tener la opción de tener vidas y si mueres regresas… definitivamente un checkpoint a mitad del stage»; `options.katakuri.vidas` 1 · 2 · **3** · 5 · 0 = sin límite; `MesaOwn.vidas`, el mismo campo que Kizaru). Si te queda una, a los `REGRESA` 2.6 s
  regresas a la bandera (`MITAD`, la vuelta que entra al tramo 5: corazón en el piso y dos banderas verdes) si ya habías pasado por ahí (`p.cp`), o a la salida. Para que alcances a correr, **la masa baja** hasta debajo de ese lugar y vuelve a subir a su paso (`seca`, `baja`, `atras`): siempre usar
  `masa(s, t)`, nunca sacar la cuenta del reloj. Cuando pasa el tiempo en que la masa llenaría la torre (`ultima`, «¡Última subida!») ya no baja ni regresa nadie: ninguna ronda es eterna. Quien no se movió en toda esa vida no regresa (`mv`), para que alguien ausente no tenga la masa siempre abajo. En el
  desempate hay una sola vida; con 1 vida es el juego de antes, sin bandera.
- **Solo cuentan los primeros en llegar: 3, 2 y 1 puntos** (`PREMIO`, `cupo`: siempre alguien se queda sin nada). Si no llegan tantos, los lugares que faltan son de quienes subieron más. **El marcador ES el resultado.** Empate en primer lugar = corren solo los empatados, desde el tramo 5:
  nunca hay empate. Si nadie tocó nada en toda la ronda, ahí se acaba.
- **Habilidad, no suerte**: las trampas solo dependen de la hora y son iguales para todos. Sin poderes: no agregar. Cada ronda va 6 % más rápida (`lleno`, `trampas`).
- **Nadie manda su posición ni a quién agarró**: el teléfono manda `{ q, t, d, g, a, v }` (número, hora, rumbo, 1 = brincar o clavado, 1 = agarrar o soltar, a quién alcanzaba en su pantalla) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`GRACIA` 380 ms). Nada de `sin` ni `hypot`: tablas redondeadas.
- **Lo que se ve es lo que se pisa**: `katakuri-mapa.js` (pisos, vueltas, rejas y dónde está cada trampa a cada hora) lo usan las reglas y el dibujo. `suelo(x, z, y)` lleva la altura: por debajo de los troncos se pasa.
- **OBS y quien solo mira ven dos cámaras**: a quien va adelante y a alguien más (o a quien escojas, o toda la torre: ver «A quién sigue la cámara en OBS»). En medio, la barra del camino dice por dónde va cada quien y hasta dónde llegó la masa. En tu teléfono, la orilla se pone café cuando la tienes cerca y quien corre pegado a tu
  cámara no se dibuja.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus puntos; uno por ronda, en escena aparte (`reune`). Si queda uno solo, todavía tiene que llegar.
- Reglas en Studio: Dificultad (`NIVEL`: en cuánto llega la masa hasta arriba, 158 / 128 / 110 / 96 s, qué tan seguido va todo y cuántas trampas hay), **cuántas rondas** (`options.katakuri.rondas` 1 · 2 · 3 · 5, por defecto 2; `MesaOwn.rondas`, el mismo campo que El hielo) y «Maldad: agarrar». Berries
  50 / 25 / 15 / 10 y 5 del 5.º al 8.º. Una ronda dura como 2 minutos; a 2, con la entrada, 4 o 5 minutos (con computadoras).
- `katakuri-reglas.js` (mismo contrato + `ensaya`: lo usan las computadoras; `cloudflare-juegos/prueba-katakuri.mjs [partidas]`) · `katakuri.js` = control, cámara, gente, Katakuri, podio · `mundo.js` = torre, masa con manos, trampas, mesa, todo en código · `katakuri-muestra.js` = las jugadas de la entrada,
  hechas con las reglas de verdad: **si cambian las reglas, el mapa o las computadoras, volver a buscar `SEMILLAS`** con `prueba-katakuri.mjs --muestra` · `katakuri-bot.js` · `katakuri-audio.js`. Trajes `katakuri` y `conejo` en `motor/ropa.js`. Nada en morado ni rosa: la masa es color crema y las donas, de
  chocolate y caramelo. Se practica solo mientras llegan los demás (la masa no sube).
- Probar: `/juegos/katakuri/index.html#prueba=1&d=2&rondas=2&vidas=3` (`&mal=0` = sin agarrar, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera, `&lag=160`, `&lado=1` = acostado,
  `&sigue=arriba` = toda la torre).

### 🚪 Las puertas de Enies Lobby (`puertas`)

Mesa de **2 a 8** en vivo (dueño 2027-01-01: «unas se rompen y otras son pared. Si te adelantas, les enseñas el camino a los demás… que exista maldad… agarrarlos y lanzarlos»; es *Door Dash* de Fall Guys). Por la calzada de
Enies Lobby hasta la Torre de la Justicia. **Ohara chan de Blueno** recibe; los demás van de la Familia Franky, con casco de ariete de su color. Entrada de 18 s con tres jugadas de muestra (una se estampa y la otra pasa, agarrar y lanzar, y la
puerta de Blueno).

- **Siete filas de puertas iguales: 7, 7, 7, 6, 5, 4 y 3** (las de la original). Solo se sabe corriendo contra una: se hace astillas, o cae la madera, atrás había acero y se queda la silueta de quien se estampó. El primero que le pega paga;
  los demás ya saben. Al final, un escalón alto y la meta. **Nadie queda fuera**: lo que pega, tumba.
- **Atrás de alguna está Blueno** (nunca en la primera fila): le suelta un puñetazo a quien la abre y se queda abierta. Entre la 3.ª y la 4.ª fila, los gigantes **Oimo y Kashii** pegan con su garrote: la sombra avisa 1 s antes y siempre
  queda un lado libre.
- **Palanca y dos botones** (como Katakuri): **Brincar** (Espacio; otra vez en el aire = clavado) y **Agarrar** (K): lo cargas en la cabeza y otra vez lo **lanzas** hacia donde corres. Contra una puerta la prueba por ti (si era pared queda
  estampado; si se rompe, le regalaste el paso), contra la gente la tumba, y para atrás lo regresas. Un clavado contra alguien también lo tumba. Cargado, picarle a Brincar te zafa y quien te traía se va de sentón. No da puntos: en el podio
  sale 😈. Es la «Maldad» de este juego y viene **prendida**.
- **3, 2 y 1 puntos a los primeros en llegar** (`cupo`: siempre alguien se queda fuera) y cada ronda trae otras puertas. **El marcador ES el resultado.** Empate en primer lugar = corren solo ellos desde la mitad: nunca hay empate. Si se acaba el
  tiempo (`LIMITE` 100 s), cuentan quienes iban más adelante.
- **Qué hay atrás de cada puerta NUNCA sale en `view`** (`sec`, `rng`). Para que se rompa al instante en todas las pantallas, la sala suelta cada puerta justo antes de que alguien llegue (`asoma` → `sabe`, con la hora desde la que vale;
  `AVISO` 190 ms). Ni el dibujo ni las computadoras pueden usar `sabe` para enseñar o decidir nada: solo `rotas` y `marcas` (`como`).
- **Nadie manda su posición**: el teléfono manda `{ q, t, d, g, a, v }` (como Katakuri) y `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono (`GRACIA` 300 ms). ~5 KB/s. Medido con internet lento: nadie ve romperse una pared y «desromperse».
- **Lo que se ve es lo que se pisa**: `puertas-mapa.js` (filas, anchos, alturas y garrotes) lo usan las reglas y el dibujo.
- **Kamikaze**: los dos que vuelan regresan en la ronda siguiente con sus puntos; uno por ronda, en escena aparte (`reune`).
- Reglas en Studio: Dificultad (`NIVEL`: cuántas se rompen en cada fila, atrás de cuántas está Blueno y cada cuánto pegan los gigantes; en Fácil, ni Blueno ni garrotes), **cuántas rondas** (`options.puertas.rondas` 1 · 2 · 3 · 5, por defecto 3;
  `MesaOwn.rondas`), «Maldad: agarrar y lanzar» y acostado en el teléfono (apagado). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. Con la entrada: ~45 s a 1 ronda y ~2 minutos a 3 (con computadoras).
- Las paredes que quedan entre la cámara y quien juega se deshacen (`U.corte`) y el gigante que ya pasaste se esconde. La sombra del sol solo se vuelve a dibujar cuando cambia una puerta: la gente no debe llevar `castShadow` (`sinSombra`).
- `puertas-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-puertas.mjs [partidas]`) · `puertas.js` = control, cámara, gente, Blueno, podio · `mundo.js` = Enies Lobby, puertas, astillas, garrotes, todo en código (la torre y las Puertas de la
  Justicia son las de `manotas/mundo.js`) · `puertas-muestra.js` = las jugadas de la entrada, con las reglas de verdad · `puertas-bot.js` · `puertas-audio.js`. Se practica solo mientras llegan los demás, aunque haya una sola persona.
- Probar: `/juegos/puertas/index.html#prueba=1&d=2&rondas=3` (`&mal=0` = sin agarrar, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la sala de espera,
  `&lag=160`, `&lado=1` = acostado, `&sigue=2` o `&sigue=arriba` = la cámara de OBS).

### 🍫 Los recuerdos de Pudding (`memorama`)

Mesa de **2 a 8** en vivo (dueño 2027-01-01: «un juego basándonos en memorama pero con temática de One Piece… la mayoría juega en teléfono»; «¿para qué palanca? ¿no funciona con darle clic?»; «te pedí el memorama clásico»;
«pero deja también la opción que tú dijiste»). En Isla Cacao, **Ohara chan de Pudding** asoma detrás de una barra de chocolate con las cartas boca abajo: su fruta corta y cambia los recuerdos, así que de pronto abre el tercer ojo y **cambia
cartas de lugar a la vista de todos**. Los demás llevan gorro de bombón con su color. Entrada de 14.3 s con una jugada de muestra.

- **Un solo control: tocar la carta** (clic; con teclado, flechas y Enter). Sin palanca ni botones.
- **Dos formas** (`options.memorama.juntos`, «¿Cómo se juega?» en todas las reglas): **0 = Por turnos** (por defecto, el clásico): volteas dos; si son par, te las llevas y sigues; si no, se tapan y le toca a quien sigue. Quien no toca nada pierde
  su turno, y después de dos seguidos pasa casi luego luego. · **1 = Todos a la vez**: la pareja es de quien voltea la SEGUNDA, aunque la primera la haya abierto otra persona; si fallas, esperas 2 s (`CASTIGO`).
- **Las cartas nunca se enseñan todas al empezar** (les tomarían foto) y **dónde está cada una NUNCA sale en `view`** (`cara`, `arte`, `vista`, `rng`, `cola`): el teléfono sabe cuáles personajes vienen, no dónde.
- Pudding marca las cartas con una tira de película (`AVISA`) y luego se mueven (`MUEVE`): quien se fija no pierde nada. En Fácil no lo hace; en Extremo mueve tres en círculo. En Difícil y Extremo la pareja es el mismo personaje con OTRO dibujo;
  por eso cada carta trae su nombre.
- **El marcador ES el resultado**: gana quien junte más parejas. Empate en primer lugar = 6 cartas más solo entre ellos y la primera pareja gana. Nadie queda fuera. **Sin Kamikaze ni Maldad.**
- Cuántas cartas salen depende de cuántos juegan (`cartas`): de 16 a 30 por turnos, hasta 42 todos a la vez. Cada pareja que se va deja un bombón del color de quien se la llevó.
- Reglas en Studio: Dificultad (`NIVEL`: segundos para escoger, cuánto se quedan a la vista y qué cambia Pudding), «¿Cómo se juega?» y **cuántos tableros** (`tableros` 0 = automático: uno por turnos, tres todos a la vez · 1 · 2 · 3).
  Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. Con la entrada, ~2:45 en Fácil y ~2 minutos en Extremo (con computadoras).
- **Las cartas salen solas del catálogo** (`lib/chests/memorama.ts`, los personajes US con más cartas; `options.lote` desde `tables.ts`, llega por `previo` para bajarlas mientras esperan). El dibujo se recorta en el servidor
  (`/api/juegos/memorama/<carta>`, en CDN) donde no se ve «SAMPLE»; si falla, se usa la carta completa recortada en el teléfono y, si tampoco, las dos letras de su nombre.
- El teléfono manda `{ c, n }` (carta, qué intento) por turnos y `{ c, b, t }` (carta, tablero, hora) todos a la vez; ahí la sala espera `GRACIA` 130 ms para que gane quien tocó primero, no quien tiene mejor internet. La tuya se empieza a
  voltear al instante y un toque un poco antes de tiempo se guarda.
- `memorama-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-memorama.mjs [partidas] [--sim]`) · `memorama.js` = toques, acomodo según la pantalla (`plano`), Pudding, gente, podio · `mundo.js` = Isla Cacao, barra, cartas, tiras, todo en código ·
  `memorama-bot.js` (se le olvidan cosas, como a cualquiera) · `memorama-audio.js`. Trajes `pudding` y `bombon` en `motor/ropa-codigo.js` / `ropa.js`. Se practica solo mientras llegan los demás, aunque haya una sola persona.
- Probar: `/juegos/memorama/index.html#prueba=1&d=2` (`&juntos=1` = todos a la vez, `&tab=3` = tableros, `&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&espera=1` = la
  sala de espera, `&lag=160`). Las cartas las da Ohara: sin el servidor salen con letras.

### 🧸 Escondidos en Dressrosa (`dressrosa`)

Mesa de **2 a 8** en vivo (dueño 2026-12-30: «prop hunt… hacerlo ya en 3D desde la perspectiva de la persona, mapas más grandes, un juego premium y no tanto un minigame»; primero salió como prueba y ese día pidió
la versión completa). El primero en 3D de verdad: uno es **Ohara chan de Sugar** y busca en primera persona; los demás (gladiadores con su color) se vuelven objetos del pueblo y se esconden. Entrada de 15 s con una
jugada de muestra.

- **Controles de juego de disparos** (`motor/mira.js`, dueño: «como cod mobile»): el teléfono parado o acostado (parado, la cámara de atrás va más lejos y más alta, `atras`, para que tu cabeza no tape la mira), el pulgar izquierdo camina y el derecho mueve la vista en cualquier parte; con sensibilidad. En computadora: ratón, WASD, clic y
  Espacio.
- **A todos les toca buscar** (`reparte`): con 2 a 4 personas, una ronda cada quien (con 2, dos); de 5 a 8 siempre son 4 rondas con uno o dos Sugar. A quien encuentran se vuelve **juguete de Sugar** y le ayuda a buscar: nadie se queda sin jugar.
- **Puntos** (`POR`): encontrar 2 · seguir escondido cuando encuentran a otro 1 · que no te encuentren 3. Tocar lo que no era te deja tieso un momento, pero NO baja el reloj (dueño 2026-12-30). **El marcador ES el resultado**; con los mismos puntos, quien aguantó más escondido.
- **El silbido dice una ZONA, nunca dónde está la persona ni cuál objeto es** (dueño 2026-12-30: el arco amarillo «casi no se entiende» y «los círculos tienen que decir la zona, no exactamente dónde está»): un círculo de 6 m
  (`ZONA`) y «unos 20 m», o una flecha si queda fuera de la pantalla (`onda`, `pintaOndas`). La persona está en cualquier parte de adentro, nunca en medio (`CHUECO`), y si no se mueve la zona sale siempre igual (`s.chueco`,
  nunca sale en `view`), para que no la ubiquen juntando silbidos. Arriba dice en cuánto silban; en los últimos 20 s, cada 5 (`FINAL`, `CADA`).
- **El corazón de quien busca** late en tres niveles si tiene a alguien cerca (`R.cerca`, `NIVEL.late`); de cerquita (4.5 m) ya no sube, para que no señale el objeto. Lo del silbido y el corazón también se ve en OBS cuando va detrás de quien busca.
- Sugar corre más (5.8) que las personas (5) y los objetos (4.2). Ya que buscan se pueden cambiar 2 veces de objeto y hacen ruido.
- **Nadie sabe quién es cada objeto**: los disfrazados viajan anónimos (`cosas`), y mientras se esconden, a quien busca, a OBS y a quien solo mira no les llega nada. **OBS va detrás de los que buscan, dos a la vez** (salvo que el dueño escoja a otra persona, ver «A quién sigue la cámara en OBS») y ve lo mismo que ellos: ver el live no sirve para hacer
  trampa. Los nombres nunca se ven a través de una pared.
- Al final de cada ronda la cámara va con cada quien que no encontraron, enseña el objeto y luego quién era.
- **Cada teléfono manda dónde está** (`{ q, t, p, g, a, m, c }`) y la sala revisa que se pueda (velocidad, paredes); los demás se ven `DEMORA` 150 ms atrás. Es la excepción a «nadie manda su posición»: en primera persona, corregirla marea.
- **El mapa** (`mapa.js`): solo el centro (portones cerrados, `CHICO`) o completo, con el puerto (almacén, cantina, jardín de setos, muelle y barco, `GRANDE`). **Se escoge** (`options.dressrosa.mapa`, `MesaOwn.mapa`, `topeDe`): 0 = automático (el centro hasta con 4 personas, completo desde 5) · 1 = solo el centro · 2 = completo. Los objetos salen de 24 acomodos ya revisados
  (`acomodos.js`): **si cambian el mapa o los objetos, volver a correr `cloudflare-juegos/acomodos-dressrosa.mjs`**, que quita lo que tape el paso.
- Reglas en Studio: Dificultad (`NIVEL`: segundos para esconderse y cada cuánto silban), **segundos para buscar** (`options.dressrosa.dura` 45 · 60 · 90 · 120, por defecto 60; `MesaOwn.dura`), **tamaño del pueblo** y **«Escondidos quietos»** (`quietos`, apagado;
  `hasQuietos` / `QUIETOS`). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 8.º. **Sin Kamikaze** (diría dónde anda cada quien). ~6 minutos a 60 s (simulado).
- `dressrosa-reglas.js` (mismo contrato + `para`, `toca`; `cloudflare-juegos/prueba-dressrosa.mjs [partidas]`) · `dressrosa.js` = control, cámaras, gente, entrada, podio · `mapa.js` = paredes, pisos y por dónde se pasa · `mundo.js` = pueblo y puerto ·
  `objetos.js` = dibujo de cada objeto (`tipos.js` = su tamaño y nombre; no cambiar el orden) · `dressrosa-bot.js` · `sonidos.js`. Trajes `sugar`, `gladiador` y `juguete`. Se practica solo mientras llegan los demás.
- Probar: `/juegos/dressrosa/index.html#prueba=1&d=2&dura=60` (`&a=@uno,@dos,…` = de 2 a 8 nombres, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&quietos=1`, `&mapa=1` = solo el centro (2 = completo), `&espera=1` = la sala de espera, `&lag=160`,
  `&lado=1` = acostado, `&fps=1`).

### 🌑 La luz de Imu (`imu`)

**Uno contra todos**, mesa de 3 a 9 en vivo: el dueño contra 2 a 8 seguidores (dueño 2026-12-29: «un juego donde yo pueda chingarme a mis seguidores… que sea muy chistoso cómo salen volando… que yo pueda seleccionar quién será el
jugador»; juego PROPIO: de esconderse a oscuras y de los fantasmas que regresan). En la Sala del Trono Vacío, **Ohara chan de Imu** escoge a ciegas a cuáles escondites les cae su luz. Los demás van de revolucionarios infiltrados, con capa de su
color. Entrada de 15.9 s con una jugada de muestra (uno saca a otro de un empujón… y la luz le cae a quien empujó).

- **Quién es Imu lo escoge el dueño con la corona** (mesa de ahorita, las que siguen, «Juego rápido» e «Invitar a jugar»; `op: mesa_boss` / `boss`) y lo es TODA la partida. Si el dueño juega,
  escoge su lado: «Yo soy Imu» o «Jugar contra Imu» (lo mismo que en Kizaru dispara, abajo). Se guarda como «quien está en el lugar 1» (`seatBoss` / `bossesOf` en `lib/chests/teams.ts`; en las reglas, el color más chico de `lugares`).
- **Cada ronda**: `oscuro` = se apaga la luz y todos corren a esconderse (en un escondite chico cabe uno; en uno grande, tres) → `vio` = quien se quedó afuera sale volando → `apunta` = Imu pasea su luz, marca con tinta y toca
  **Lanzar** → `cae` = la X en el mapa, el cielo se abre y baja la luz: esos escondites se borran con quien estuviera adentro → `luz` = se ve dónde estaban los demás.
- **Imu no sabe nada: escoge a ciegas.** Sin pistas ni escondites que tiemblen (decisión del dueño); solo oye empujones y gritos. **Dónde está cada quien no sale ni a Imu, ni a OBS, ni a quien mira** (`para`, por lugar; la sala
  SIEMPRE manda la vista por ahí).
- **Dos botones de los demás**: palanca y **Empujar** (saca a quien está escondido y te quedas su lugar). Los últimos 1.5 s ya no se empuja, para que a quien sacaron le dé tiempo.
- **Fantasmas**: quien cae sigue jugando. Una vez por ronda le hace **¡Bu!** a alguien y lo saca; si a ese lo borran en esa ronda, el fantasma **revive** (una vez por persona; 1 por partida, 2 con 6 personas o más).
- **Gana solo el último que quede; si Imu borra a todos, gana Imu** (decisión del dueño). Con uno vivo es la final: tres escondites (dos en Extremo) y una sola luz.
- **Cómo se van** (`MODOS`, `MODOS_VIO`; las escoge la sala para que todos vean lo mismo): cenizas, cohete, papel, chamuscado, globo o hoyo; a quien vieron afuera, la mano gigante, pinball o resorte. Tres de un jalón = ¡CHUZA!
  Si no había nadie, sale un caracol.
- Reglas en Studio: solo Dificultad (`NIVEL`: cuánto tiempo hay para esconderse y cuántas luces caen). Berries 50 / 25 / 15 / 10 y 5 del 5.º al 9.º. **Sin Kamikaze** (`hasKamikaze`).
- **Balance medido** (no mover sin volver a simular): Imu gana ~40 % en Normal con cualquier cantidad de gente, ~42 % en Difícil y ~55 % en Extremo. Dura ~1 min con 3 personas y ~2:50 con 9.
- **Nadie manda su posición**: los demás mandan `{ q, t, d, g }`; Imu, `{ q, a: [x, z] }` (su luz), `{ q, m }` (marcar) y `{ q, f: 1 }` (lanzar). `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono; el azar (`rng`, `bolsa`) NUNCA sale en
  `view`.
- `imu-reglas.js` (mismo contrato + `para` y `toca`; `cloudflare-juegos/prueba-imu.mjs [partidas] [--sim]`) · `imu.js` = control, gente, cámara, cómo se van, podio · `mundo.js` = Sala del Trono Vacío, escondites, mapa, cielo que se abre, luz, todo
  en código · `imu-bot.js` · `imu-audio.js`. Trajes `imu` e `infiltrado` en `motor/ropa.js`. Se practica solo mientras llegan los demás, también con una sola persona.
- **Nada morado ni rosa**: el mundo es azul marino, oro y rojo naranja. El fondo de OBS es magenta y su filtro borra esos tonos (en morado se perdía hasta el 18 % de la pantalla). Ojo con las mezclas: luz roja sobre azul también da rosa
  (por eso el rayo y su luz son dorados). Lo mismo aplica a cualquier juego que salga en el stream.
- **Otro juego de uno contra todos**: `table.boss: "Nombre"` en `GAMES`; con eso Studio, la Sala, «Invitar a jugar» y OBS ya traen la corona (`isBossGame`, `BossMark`).
- Probar: `/juegos/imu/index.html#prueba=1&d=2` (tú eres Imu; `&yo=2` = te escondes, `&a=@uno,@dos,…` = de 3 a 9 nombres, el primero es Imu, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`,
  `&espera=1` = la sala de espera).

### ⚡ Kizaru dispara (`kizaru`)

**Uno contra todos**, mesa de 2 a 9 en vivo: el dueño contra 1 a 8 seguidores (dueño 2026-12-29: «juegos donde yo juego como uno de los malos y el chiste es que ellos me tengan que derrotar… competitivo y entretenido, la dificultad es
importante»; juego PROPIO). En el Archipiélago Sabaody, **Ohara chan de Kizaru** dispara su luz desde una raíz altísima; los demás, visitantes del parque con gorra de burbujas de su color, avanzan de sombra en sombra hasta cruzar la línea.
Entrada de 14.6 s con una jugada de muestra (te da la luz, la sombra salva, recarga y uno pasa).

- **Es una carrera, y gana uno de los que corren, nunca Kizaru** (dueño 2026-12-30: «al final no me interesa que gane el sniper» y «lo de llegar primero sí me gusta»): en cada ronda solo cuentan los primeros que cruzan la línea: **3, 2 y 1 puntos** (`PREMIO`). Los lugares
  son 3, o menos si corren pocos (`cupo`: siempre se queda alguien fuera). Al llenarse, o a los 60 s, se acaba la ronda. Kizaru no tiene vidas, no se le puede golpear y va siempre al final de la tabla. El marcador ES el resultado.
- **Vidas sin límite** (`vidas` 0, por defecto): si te da la luz sales volando y a los `REGRESA` 3 s empiezas otra vez desde la salida. También se pueden escoger 1, 2, 3 o 5 por ronda: sin vidas, quedas fuera de ESA ronda.
- **El agua sube por atrás** (`borde`): desde como un tercio de la ronda y hasta la mitad del camino, para que nadie se quede escondido. A quien alcanza se lo lleva igual que la luz (`moja`). La salida flota en la orilla del agua: ahí se reaparece.
- **Cada ronda es más difícil** (`grado`): 2 refugios menos y la luz cae más rápido. Los refugios cambian de lugar (`siembra`, sale de `mapa`): muchos al principio y muy pocos cerca de Kizaru (`PESO`).
- **Nunca hay empate en primer lugar** (dueño 2026-12-30): después de la última ronda siguen SOLO los empatados (todos, si nadie pasó) y el primero que pasa gana (`duelo`, `empatados`, `sigue`). Dura 40 s como mucho (`CORTO`); si nadie pasa, otro más
  fácil y con el agua más cerca de la línea (y con una vida más, si hay vidas), para que no se haga eterno. Los demás ven desde la línea (`ve`). Del 2.º lugar para abajo, con los mismos puntos va primero quien llegó antes a ese número. Solo si nadie toca nada en toda una ronda se acaba ahí.
- **Todo se escoge** (`options.kizaru` = `KIZARU_OPTIONS` en `lib/chests/rules.ts`, los mismos valores que `ESCOGE` en las reglas): **1** o 2 Kizarus, rondas 1 · 2 · **3** · 5, vidas por ronda **sin límite** · 1 · 2 · 3 · 5, rayos antes de recargar 8 · **15** · 25 y segundos por ronda 40 · **60** · 90,
  además de la dificultad (`NIVEL`). En Studio → Reglas, en «Cambiar» de una mesa, Juego rápido, «Invitar a jugar» y /juegos: `countsOf` da TODO lo que se le puede escoger a un juego (antes `countOf`, solo una cosa; `none` = cómo se dice el 0).
- **¿Cómo dispara?** (dueño 2026-12-31: «Kizaru debe de disparar a la velocidad de la luz… pero quiero poder tener la opción de volver a tener el disparo lento»; `options.kizaru.disparo`, sale en los mismos lugares que las
  demás opciones): **1 = Con aviso** (por defecto; la luz tarda `carga` y se ve dónde cae) · **2 = Al instante**: cae en el momento en que tira. Como nadie puede quitarse, el círculo mide la mitad (`FINO` 0.8 contra `ESTALLA` 1.55;
  usar `alcance(k)`) y hay más tiempo entre tiros (`entre(s, k)`: 700 / 600 / 520 / 450 ms según la dificultad, 25 menos cada ronda). La sombra, la burbuja y la recarga, igual. En los desempates, cada vez que nadie pasa tarda más entre
  tiros (`CALMA`): sin eso, con dos Kizarus no se acababan nunca. El tiro lleva en el mismo mensaje a quién vio (`f` + `v`), en su pantalla se ve en el mismo cuadro y la sala mira 340 ms atrás (`duda`).
- **Los tres rayos** (`disparo` 3; dueño 2026-12-31: «que pueda cambiar entre qué balas usar… daño rápido en área chica, daño más lento en área más grande, o un rayo mucho más grande pero que gasta más rayos»): Kizaru cambia cuando quiera, también
  recargando. **Rápido** (`k` 2: al instante, `FINO`) · **Normal** (1: el de siempre) · **Grande** (3: `AMPLIO` 2.7, avisa 30 % más tiempo, gasta `GASTA` 3 y tarda `PESADO` en poder tirar otro). Todos salen del mismo montón y la sombra salva de los tres.
  - Si ya no alcanzan para el grande sale el normal, y el círculo lo enseña ANTES de tirar (`bala`; `tipo` = el escogido). Cambiar no se brinca la espera del tiro anterior.
  - Tres botones abajo (1, 2, 3 o clic derecho en computadora). Ahí no sale la cajita de los rayos: quitaba camino y costaba más apuntar. A los demás se los dice la luz de su dedo (chispa · normal · bola enorme).
  - Viaja como `k` en el tiro (`f`) y en la mira (`a`); cada rayo, aviso y golpe lleva su `k`: nunca usar `ESTALLA` a secas, sino `alcance(k)`.
- **Dos Kizarus** (dueño 2026-12-31: «quiero tener la opción de tener 2»; `options.kizaru.kizarus` 1 | 2, por defecto 1; sale en los mismos lugares que las demás opciones): uno de cada lado (`SEPARA`), comparten los
  rayos y recargan juntos; cada refugio tiene dos sombras y a salvo de los dos solo se está donde se juntan, pegado a él (cada Kizaru ve solo la suya). Desde 4 personas (`PARA_DOS` / `FOR_TWO`); con menos hay uno. Son los DOS primeros lugares:
  cuántos son lo dice `bossesIn` (`rules.ts`; `chiefsIn` con una mesa) y llega como `count` a `bossesOf` / `seatBoss`. Dar la corona = esa persona entra y sale el segundo; si uno es el dueño, se queda y sale el otro (`instead` = «Deshacer»). En «Invitar a
  jugar» también pueden ser una o dos computadoras. En las reglas todo lo de un Kizaru lleva su lugar (`jefes(s)`, `foco(s, i)`, `sombra(…, j)`, `tiros[].i`, `players[i].mira`); sin él = de todos.
- **Lo que NO quiso** (dueño 2026-12-30): esquivar la luz con la Barrida, y dudó de que Kizaru cambiara de lado: ya no se mueve, porque la recarga es la ventana para cruzar. Tampoco poderes, escudos ni sorpresas al azar.
- **Quién es Kizaru lo escoge el dueño con la corona** (mesa de ahorita, las que siguen, «Juego rápido» e «Invitar a jugar»; `op: mesa_boss` / `boss`) y lo es TODA la partida. Se guarda como «quien está en el lugar 1» (`seatBoss` / `bossesOf` en
  `lib/chests/teams.ts`; en las reglas, el color más chico de `lugares`). Si nadie lo escoge: el primero de la fila (o el primero que toque, en un juego rápido); si el dueño juega ahí, él.
- **«Yo soy Kizaru» | «Jugar contra Kizaru»** (dueño 2026-12-29: «si no es una persona, puedo seleccionar que sea yo» y «ser el jugador y no Imu»; igual en Imu: `waysIn` de `spots.ts`): en Juego rápido y también en las mesas de la lista de la Sala, junto a «Cambiar» o dentro de «Cambiar» (`op: quick_me` → `hostIn`). Queda guardado en esa mesa (`own.yo` = su cliente)
  y se repite cada vez que le toca; la fila llena los demás lugares y quien ya no cupo pasa a la que sigue. Puede darle la corona a otro y él corre. Sin ficha, sin Berries y sin premio; ✕ en su lugar = ya no juega ahí. En los demás
  juegos de la lista también se mete, pero solo por esa vuelta (ver Manejar las mesas). `fill` y `places` de `sala.ts` no cuentan su lugar (`host`) como de la fila.
  - **Contra el jefe nunca le toca serlo**: su lugar lleva `corre` (en la mesa de la lista, `own.corro`) y va en el ÚLTIMO de la mesa (`seatLast`): si el jefe se va, o no llega al empezar, lo releva el primero de los que sí están. Darle la corona a
    alguien lo pone de este lado; la suya (o «Yo soy…») lo regresa a jefe.
- **Kizaru: arrastra para apuntar y suelta para disparar** (ve el camino desde arriba, con su mano). La luz tarda `carga` en caer y se ve dónde. Trae 15 rayos y al acabarse **recarga** ~1.5 s, siempre
  en su lugar: ahí es cuando se cruza.
- **Kizaru se juega PARADO** (dueño 2026-12-31: «ves más de arriba abajo y así es como se camina… es donde quiero que todo esté perfecto»): acostado sigue siendo opción.
  Mientras más larga la pantalla, más desde arriba ve (`toma`), para que lo de lejos no se aplaste y se pueda apuntar fino. Mientras juega, nada mueve su cámara.
- **Lo que Kizaru ve es lo que cuenta** (dueño 2026-12-31: «que no sienta que están fallando sus tiros cuando siente que sí le dio»; medido: antes 1 de cada 4 personas que se veían adentro del aro y en la luz no contaba; ahora 1 o 2 de cada 100 con internet normal).
  - El rayo cae SIEMPRE donde se apuntó y del tamaño del aro; antes, si el centro tocaba una sombra, se iba al refugio y se encogía. Cada quien se salva por SU propia sombra (`dentro` → `da` / `tapa`) y cuenta si el aro le toca el cuerpo (`ROCE`).
  - La gente se dibuja justo donde está (`pegado` de `motor/golpe.js`; `acercar` va ~30 cm atrás y en un juego de puntería se nota).
  - Al caer cada rayo, su teléfono dice a quiénes vio adentro (`{ q, t, w, v }`, desde `ANTES`) y la sala lo acepta solo si esa persona de verdad iba por ahí hace menos de `DUDA` ms (`visto`, `rastro`, que nunca sale en `view`). Los teléfonos no lo dan por hecho.
  - Con ratón **el aro es el puntero** (la flecha se quita mientras apuntas, `.apunta`; dueño 2027-01-01: «no quiero que las balas se vayan chuecas»): se apunta a la altura del cuerpo y la flecha se veía hasta 27 px arriba de donde caía la luz.
  - Un toque cae donde tocaste, aunque sea lento; la mira solo se levanta si arrastras. Cada dedo tira al soltarse. Un tiro que llegó un poco antes de tiempo se guarda (`GUARDA`), no se pierde.
  - Mira roja = le da a alguien (o ahí hay luz) · azul = a quien está ahí lo tapa su refugio. Si no le dio dice por qué sobre esa persona («¡Lo tapó!», «En su burbuja»); quien acaba de regresar trae su burbuja a la vista (`PARPADEA`).
- **Los demás: palanca y un solo botón, Barrida** (Espacio): sales disparado y, si te llevas a alguien, lo sacas de su sombra. Tumbar NO da puntos (al final sale 😈 «El más malo»). Detrás de un refugio la luz no te toca y **los refugios nunca se
  rompen**: son muchos, en 7 filas, para ir avanzando poco a poco de uno en uno (dueño 2026-12-30: «muchas más balas… que no se rompan las barreras… el área más grande, con más lugares para cubrirse»). A quien le da la luz sale volando de una de 6 formas (`MODOS`).
- **Quién gana no se mide con simulaciones** (dueño 2026-12-30: «no pruebes si gana o no… son 8 personas, siempre pasa gente»): los números de antes ya no valen. Si se siente disparejo: `recarga`, `refugios` y las opciones de arriba.
- **Nadie manda su posición ni a quién le dio**: los demás mandan `{ q, t, d, g }`; Kizaru, `{ q, a: [x, z] }` (hacia dónde apunta) `{ q, t, f: [x, z] }` (un rayo) y a quién vio adentro (arriba). `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono; el azar (`rng`) NUNCA sale en
  `view`. Que la luz le dio a alguien se enseña cuando la sala lo confirmó o ya pasó `SEGURO`.
- `kizaru-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-kizaru.mjs [partidas]`) · `kizaru.js` = control, gente, cómo vuelan, cámara, podio · `mundo.js` = Sabaody, manglares, refugios y su sombra, rayos, la mano de Kizaru, burbujas, todo en
  código · `kizaru-bot.js` · `kizaru-audio.js`. Trajes `kizaru` y `visitante` en `motor/ropa.js`. En la pantalla de Kizaru se quitan los árboles a su espalda (`mundo.atras`): su cámara queda en medio. Nada en morado ni rosa (OBS los recorta): por eso su corbata es naranja. Se practica solo mientras llegan los demás.
- **Otro juego de uno contra todos**: `table.boss: "Nombre"` en `GAMES`; con eso Studio, la Sala, «Invitar a jugar» y OBS ya traen la corona (`isBossGame`, `BossMark`).
- Probar: `/juegos/kizaru/index.html#prueba=1&d=2` (tú eres Kizaru; `&yo=2` = tú corres, `&kizarus=2` = dos (los dos primeros nombres), `&rondas=1&vidas=0&balas=15&dura=60&disparo=2` = las opciones (`disparo=3` = los tres rayos), `&a=@uno,@dos,…` = de 2 a 9 nombres, el primero es Kizaru, `&ver=1` = todos solos, `&solo=1` = tu lugar también juega solo, `&ya=1` = sin entrada, `&lag=160`,
  `&espera=1` = la sala de espera).

### 🌋 Akainu en Marineford (`banaro`)

**Uno contra todos**, mesa de 2 a 9 en vivo: el dueño contra 1 a 8 seguidores (dueño 2026-12-31: el de Barbanegra en Banaro «no me convence»; suya la idea del almirante que avienta bolas de fuego; `docs/juegos-ideas-7.md`). Es ese
juego convertido: **por dentro se sigue llamando `banaro`** (carpeta, `GameKey`, opciones), para no perder sus partidas ni su ranking. En Marineford, **Ohara chan de Akainu** cuida el patíbulo de **Ohara chan de Ace** y avienta puños de
magma cuesta abajo; los demás, piratas de Barbablanca con su color, suben a rescatarlo. Entrada de 15.8 s con una jugada de muestra (un muro tapa un puño, uno se brinca, al del cráter el gigante le pasa por encima, se le enfría el brazo y ahí sube).

- **Es una carrera y gana uno de los que corren, nunca Akainu** (mismas reglas que Kizaru dispara): en cada ronda solo cuentan los primeros en llegar, **3, 2 y 1 puntos** (`PREMIO`, `cupo`: siempre alguien se queda fuera). Nunca hay empate en primer lugar:
  siguen solo esas personas (`duelo`), y cada vez es más fácil. El marcador ES el resultado.
- **Akainu: arrastra para apuntar y suelta** (con ratón, clic; clic derecho o 1 y 2 cambian). **Puño** (gasta 1): rápido, angosto, se brinca. **Gigante** (gasta 3): lento, ancho, **no se brinca**: se rodea, te tapa un muro o te metes a un
  cráter y te pasa por encima. Rebotan en las orillas. En el piso se ven flechas de por dónde va a pasar cada puño; hacia dónde APUNTA solo lo ven Akainu y OBS (azul).
- **Se le acaba el magma (15) y se le enfría el brazo** (`enfria`, ~3 s): no puede tirar. Ahí es cuando se sube.
- **El camino tiene tres tramos** (lo que le faltaba al de Barbanegra, que era recto y vacío): la **bahía** congelada (ancha; bloques de hielo que tapan y placas rajadas que se rompen si te quedas encima, `AGUANTA`) → la **plaza** (muros, y la
  **grieta**: por el puente es seguro, brincándola es más corto) → la **rampa** (angosta, `ancho`, con magma a los lados y sin muros).
- **Un muro aguanta UN puño y se rompe** (`tapa`), a propósito: si aguantaran más sería Kizaru.
- **Los demás: palanca y un solo botón, Brincar** (Espacio). El cráter es solo pararse ahí; del puño chico no salva. Si te da uno ruedas un tramo (`TRAMO`); si te caes al agua sales ahí mismo (`SALE`): **nadie queda eliminado**. Desde como un
  tercio de la ronda se hunde el hielo por atrás (`borde`), hasta la grieta: a quien alcanza el mar lo saca en la orilla.
- Cada ronda trae menos cráteres y menos muros, en otros lugares, y todo baja más rápido (`grado`, `siembra`).
- Reglas en Studio (`BANARO_OPTIONS`, los mismos valores que `ESCOGE`): Dificultad (`NIVEL`), rondas 1 · 2 · **3** · 5, magma antes de que se le enfríe 10 · **15** · 20, segundos por ronda 40 · **60** · 90.
  Parado se ve mejor el camino. Berries 50 / 25 / 15 / 10 y 5 del 5.º al 9.º. **Sin Kamikaze.** ~2:20 con computadoras a 3 rondas, con la entrada. Quién gana NO se mide con simulaciones
  (dueño, en Kizaru).
- **Nadie manda su posición ni a quién le dio**: los demás mandan `{ q, t, d, g }`; Akainu, `{ q, a: [x, z], k }` (apunta) y `{ q, t, f: [x, z], k }` (tira). `cuenta()` saca la MISMA cuenta en la sala y en cada teléfono; dónde va cada puño es
  pura cuenta (`va`). El azar (`rng`) NUNCA sale en `view`.
- **Las reglas son planas; la cuesta es solo dibujo** (`SUBE`): todo lo de la partida va adentro de `mundo.cuesta`, y la cámara y los letreros suben con `deAlto(z)`. La foto final y el podio son en lo parejo (`plaza`, `llano`), con Ace ya libre.
- El patíbulo va a la derecha de Akainu (`PATIBULO`) para que siempre se vea a Ace, también en OBS; en la pantalla de Akainu se quita, porque le tapaba el camino. El magma va en naranja y rojo con la orilla oscura: rojo sobre azul da rosa y OBS lo
  borra.
- `banaro-reglas.js` (mismo contrato; `cloudflare-juegos/prueba-banaro.mjs [partidas]`) · `banaro.js` = control, gente, cómo ruedan, cámara, podio · `mundo.js` = Marineford, bahía, rampa, patíbulo, puños, muros, cráteres, mar, todo en código ·
  `banaro-bot.js` · `banaro-audio.js`. Trajes `akainu` y `aliado` en `motor/ropa.js` (`barbanegra` y `vaquero` siguen ahí, sin juego). Nada en morado ni rosa. Se practica solo mientras llegan los demás.
- Probar: `/juegos/banaro/index.html#prueba=1&d=2` (tú eres Akainu; `&yo=2` = tú corres, `&rondas=1&balas=15&dura=60` = las opciones, `&a=@uno,@dos,…` = de 2 a 9 nombres, el primero es Akainu, `&ver=1` = todos solos, `&solo=1` = tu lugar también
  juega solo, `&ya=1` = sin entrada, `&lag=160`, `&espera=1` = la sala de espera).

### 👗 Ohara chan por piezas (`public/juegos/vestidor/`)

Dueño 2026-12-26: UN cuerpo de Ohara chan sin ropa (la X de la cara es del diseño: siempre va) + ropa por ranura que se combina.
Sirve para el malo de los juegos (Ohara chan disfrazada de un personaje de One Piece), los jugadores y después el avatar del
perfil (piezas con Berries). Prueba: `/juegos/vestidor/index.html` (`#traje=buggy`).

- **Modelo**: `public/juegos/motor/ohara-avatar.glb` = cuerpo + TODAS las prendas pegadas al MISMO esqueleto y con las mismas
  animaciones de chan2. Lo hace `ohara-juego-prototipo/blender/avatar.py` (fotos de prueba: `avatar_fotos.py`). Las prendas salen
  de funciones que se reusan (`coat`, `sleeve`, `shell`, `sash`, `pants`, `shoes`, `epaulettes`, `scarf`, `belt`): un traje nuevo
  casi siempre es combinarlas con otros colores. Nombres de malla: `<pieza>` (con contorno) · `<pieza>_det` (líneas y botones,
  sin contorno) · `<pieza>_paja` (textura de paja). El rojo puro (`RED`) se vuelve el color del jugador; los demás rojos no.
- **Catálogo** `public/juegos/motor/ropa.js`: `RANURAS` (sombrero, pelo, cara, nariz, pecho, ropa de arriba, cuello, cintura,
  piernas, pies, orejas, espadas; una pieza por ranura), `PIEZAS` (`malla` = dentro del .glb · `pieza` = modelo de Meshy pegado a
  un hueso, `public/juegos/piezas/*.glb` · `codigo` = hecha en three.js y pegada a un hueso, `motor/ropa-codigo.js` · `dibujo` = se pinta
  sobre la cara: cicatrices, maquillaje; con `tono` una `malla` cambia de color) y `TRAJES` (Luffy, Buggy, Zoro, Garp, Ace, Sabo, gladiador, Doflamingo, explorador, Robin, Alabasta, Mr. 5, Mihawk, Shanks, Basil Hawkins (`hawkins`), Enel, cielo, Nami, Bartolomeo, Kaido, ladrón, Gecko Moria, Perona, Usopp, cazador, Foxy, saqueador, Garp de vicealmirante, Boa Hancock, guerrera Kuja, Miss Goldenweek, pintor, Queen, samurái, infectado, Franky, Rob Lucci, Spandam, Attachan, novato, Wapol, doctora Kureha, soldado de Drum, abrigo de nieve, Sanji, cocinero del Baratie, Mr. 2, bailarina, Crocodile, Mont-d'Or, invitado a la fiesta de té, discípulo de los dugongos, Conis, comelón, Imu, revolucionario infiltrado, Kizaru, visitante de Sabaody, Akainu, pirata de Barbablanca (`aliado`), Barbanegra (`barbanegra`), vaquero de Banaro (`vaquero`), Barbablanca, comandante de su flota, cazador de pájaros, Cricket, payaso de Buggy, Luffy boxeador, Foxy boxeador, Vivi, Mr. 2 coral, Doflamingo coral, soldado de juguete, Aokiji, gorro de Camel, Magellan, preso, Katakuri, conejo de Whole Cake (`conejo`), Sugar, Urashima, luchador de sumo, Pica, Gol D. Roger (`roger`), capitán pirata (`capitan`), enanito Tontatta (`tontatta`), Big Mom (`bigmom`), goloso (`goloso`), Sogeking, Van Augur, Chopper, Koby, Helmeppo, jugador de Luffy (`crack`), jugador de Buggy (`crack_payaso`), Kaku, Jabra, Kalifa, Gild Tesoro (`tesoro`), invitado de gala (`gala`), Trafalgar Law (`law`), pirata de su tripulación (`corazon`), Blueno (`blueno`), la Familia Franky con casco de ariete (`ariete`), los gigantes `oimo` y `kashii`, Pudding (`pudding`), chocolatero con gorro de bombón (`bombon`)). Los ids son los que guardará el perfil.
- **Cargar**: `cargar(degradado, AVATAR)` de `motor/avatar.js` → `crear({ color, ropa })` → `viste({ color?, ropa? })`. Sin
  `AVATAR` sigue cargando `ohara-chan.glb` (Luffy fijo) como siempre: dice y lluvia no cambiaron. Los modelos aparte se pegan
  con ella en pose de descanso (`skeleton.pose()`) y su `at` va en medidas del modelo (frente = +z).
- **Trajes de una sola persona** (dueño 2026-12-30: «cuando ellos jueguen cualquier juego, siempre tendrán esa vestimenta»; `lib/chests/trajes.ts`): RoyVerduras =
  Verdusaurio, belze_deuz = Cabra demonio. Por el id de su cuenta de Palmstreet (vale para todas sus cuentas unidas). Viaja como `traje` en su lugar de la mesa y en
  el tren; `crear({ …, traje })` lo deja puesto aunque el juego la vista de otra cosa y encima solo van las `SEÑALES` de `ropa.js` (infectado, cinturón de campeón…). Un juego
  nuevo pasa `traje: s.traje` al crear a cada quien. No sale en Los dos cofres (usa otro modelo) ni en la cabeza de hule de La cara de Mr. 2.
- Pendiente: guardar el avatar en el perfil y vender piezas en el canje de Berries.

### 🚂 El expreso del tesoro (`tren`)

Rehecho completo (dueño 2026-12-26: «los cambios hicieron que el juego se vea más horrible… vuelve a hacerlo hermoso, súper jugable,
profesional»; antes: trenes y monstruos de Meshy y Buggy flotando solo). Ohara chan maneja el **Rocketman** (el tren tiburón) por tres vías:
**Water 7 → Little Garden → La boca de Laboon** (cada cambio de zona = un nivel), sin final. 3 faroles = 3 vidas. Gana el live quien junte
más **berries** (10 monedas = 1; son los puntos de la partida y, hasta el tope de Reglas, Berries de verdad) y la **vía dorada** lleva a una **carta FÍSICA**.

- **Dos formas de jugar** (dueño 2026-12-26: «deja las dos formas y cada uno con su dificultad»). La elige el dueño en Studio → Juegos →
  Reglas; todos en el live juegan la misma (tabla pareja). La partida la guarda al empezar (`setup.v`, `setup.dif`):
  - **Clásico** (`v = 4`, por defecto; `tren-clasico.js`) = la jugabilidad de siempre: la vía se elige ANTES de cada cruce (cada `TRAMO` 36 m)
    y ahí cambia; NO se salta. Lo elegido se ve: botón dorado y la franja del piso por donde va a pasar (`raya`).
  - **Libre** (`v = 5`; `tren-reglas.js`) = cambia de vía AL INSTANTE (`HOP` 10 cuadros) y **salta** (`SALTO`; `AIRE` 38 cuadros) el Den Den
    Mushi (flechas amarillas en el piso). «¡Por un pelo!» = +2 monedas. **Cola de Franky** = `TURBO` 4.2 s rompiendo todo y jalando monedas.
- **Todo es de One Piece** (nada que no tenga que ver): **Den Den Mushi** dormido en la vía, **Yokozuna** (la rana de Water 7, brinca del
  agua a la vía), el **tren de la Marina** (viene de frente, pita) y las **bombas** que Ohara chan de Buggy tira desde su **globo**. Botones,
  deslizar, tocar un lado o flechas/espacio.
- **Reglas**: las usan el teléfono y el servidor; `tren-reglas.js` reparte (v < 5 → `tren-clasico.js`, que también repite las partidas v1–v3
  de antes: NO tocar). En Libre la vía se arma por filas separadas por TIEMPO y siempre hay un camino; `DIF` 1–4 (un jugador normal dura
  ~3 / 2 / 1.5 / 1 min). Cambiar las reglas de una versión ya jugada cambia sus repeticiones: se hace una nueva.
- **Cartas de premio** (Studio → Juegos → Juegos → Premios, `lib/chests/prizes.ts`, modelo `GamePrize` = una copia en la mano del dueño): el dueño
  las elige del catálogo; `AVAILABLE` → empieza una partida y se aparta una al azar (`HELD`; nadie más juega por esa copia) → la gana
  (`WON`, a su nombre) o regresa. Sin cartas libres la vía dorada no sale (`level` 0). «Cartas ganadas» = el registro (quién, cuándo,
  «Ver cómo la ganó»); el dueño puede anular el premio antes de empacarlo. Avisa si esa carta está a la venta en una carpeta.
- **La ruta de la carta** (`RUTA`; Clásico 7 / 9 / 12 tramos, Libre 22 / 32 / 44 filas): tormenta, bombas y Buggy con la carta; un choque la
  pierde y la vía dorada vuelve más adelante, un poco más larga, mientras queden faroles. Una carta por partida.
- **La ganada va a Pedidos → Empaque** como venta `game:<GamePrize.id>` (canal «Juego», sin monto). NO es compra (`isPurchase` en
  `lib/sales/packing.ts`): no da Berries, no cuenta en números ni en «Tus compras». Orden cancelada = la carta regresa si no se empacó.
- **El servidor decide** (`lib/chests/tren.ts`, `POST /api/juegos/tren`): da la semilla, el teléfono solo manda QUÉ movió y CUÁNDO, y aquí
  se repite la partida entera con el MISMO `tren-reglas.js`: solo sumas, restas, multiplicar, dividir, `floor/abs/min/max/imul` (nada de
  `sin`/`pow`: cambian entre navegadores). No se puede ir más rápido que el reloj; una partida abierta en otro lado pierde su lugar (`seat`);
  recargar cuesta un farol; 15 min sin volver = se cierra. Límite: el teléfono conoce la semilla, así que alguien técnico podría hacer un
  bot; por eso está «Ver cómo la ganó» antes de mandar la carta.
- **Lo que se ve**: `mundo.js` = TODO en código (Rocketman, tren de la Marina, Yokozuna, Den Den Mushi, bomba, globo, monedas, cielo, mar, fondos,
  humo y golpes; `pinta` = pintura de caricatura, `contorno` = tinta negra, `bend` = la vía curva). `tren.js` = control, cámara y partida. Los
  escenarios (`tren-puerto/selva/cueva.glb` + luz horneada `.webp`) son de Blender (`ohara-juego-prototipo/blender/tren.py`). Ohara chan y
  Buggy salen de `motor/avatar.js` (avatar por piezas). El humo se encoge cerca de la cámara: nunca tapa la vía.
- Probar: `/juegos/tren/index.html#prueba=1&modo=clasico&d=2&n=1` (`modo` clasico | libre, `d` dificultad, `n` ruta de la carta, `&seed=` la misma vía).

### 🗝️ Los dos cofres (`cofres`)

Dos cofres, uno trae la llave. **Infinito y a la primera**: cada cofre con
llave cuenta 1 y el primero vacío termina la partida. Sin puntos y sin vidas. **Gana quien abra más cofres en ESE
live**; empate en primer lugar = partida de desempate.

- **Partidas** (`ChestPlay`; `lib/chests/rules.ts` puro, `lib/chests/index.ts` servidor): al empezar su mesa la ficha se vuelve partida (`code` interno: con él
  abre el juego). `extra` = ficha que dio el dueño · `gift` = juego rápido sin gastar ficha · `tiebreak` solo compara a los empatados.
- **Dónde juega el cliente**: /juegos (el juego se abre ahí mismo cuando Ohara lo empieza). /perfil → sus fichas y lo que jugó. Al unir cuentas, `mergeCustomers`
  mueve sus fichas.
- **En el menú**: su propio botón y pestaña (ver La Sala), ya no en «Más» ni en el menú de la foto. Las fichas de quien tiene cuenta salen de `pending.fichas`
  (`/api/perfil/pendientes`; vale aunque no haya vinculado); el punto dorado de la foto es solo de Berries.
- **Vitrina «Todos los juegos»** (dueño 2026-12-26: «que la sección de juegos sea hermosa… mostrar todos nuestros juegos»;
  `components/juegos/GameShowcase.tsx`): los 4 con su portada (el del live primero, borde dorado, «En vivo ahora» / «Juego del live»),
  y cuántos juegan. Lo de cada quien (su mesa, su lugar, sus fichas) va arriba en `SalaCard`.
  **ADMIN juega TODO cuando quiera** (sin ficha ni live, las veces que quiera): GET `/api/juegos` manda `admin` (modelo, ruta del tren
  y opciones) SOLO si `User.role === "ADMIN"`; cada tarjeta trae su dificultad y «Jugar» = las pruebas (`demoHref`; no guardan nada ni
  cuentan en la tabla) y los de mesa «Jugar contra la computadora» (`tableDemoHref`, los demás juegan solos), con «Todas las reglas» (`GameRules`).
  En los de uno contra todos (Kizaru, Imu) escoge ahí mismo de qué lado: «Soy Kizaru | Contra Kizaru» y cuántos corren (`DemoRole`, `roleHash`; dueño 2026-12-29: «jugar contra las computadoras no siendo Kizaru»).
- **«Ver en OBS»** (dueño 2027-01-01: «que me permita ver cómo se vería en el OBS una partida, para ver si necesito hacer cambio de cámaras»; solo ADMIN, en cada tarjeta; `components/juegos/ObsPreview.tsx`): la
  partida como sale en el stream, con las reglas de la tarjeta y jugada por computadoras (`stageHref` en `rules.ts` = la prueba con `&ver=1&bucle=1&obs=muestra`: el modo OBS de verdad), en el mismo marco y la misma medida que el overlay (`gameFrame`). Se prueba ahí:
  cámara (juegos con `table.camera`), cuánta gente, tamaño de la ventana, con o sin la entrada, y «Solo el juego | Toda la pantalla». **No cambia nada del stream** (eso es Studio → Juegos → En el stream). El tren y los cofres no se
  juegan solos: repiten su última partida (`previewOnAir` en `lib/chests/obs.ts`, `admin.stage` de `/api/juegos`). Un juego nuevo sale solo si su prueba entiende `&ver=1&bucle=1`, `&obs=`, `&a=` y `&ya=1`.
- **El servidor decide la llave DESPUÉS de elegir** (`pickChest`, `crypto.randomInt(2)`): el navegador nunca la sabe antes. La misma
  ronda pedida dos veces regresa lo mismo (sin internet se reintenta sin perder la partida); recargar = «Seguir jugando».
- **Ver en vivo / Repetición**: el registro `log: [{ i, side, wait }]` vuelve a armar la partida exacta en el mismo juego
  (`#ver=<id>`, solo ADMIN); en vivo se lee cada segundo. Nada de video. El cliente repite las suyas desde su perfil.
- **Resultados** (`ResultsView`): tabla por live, repetición o en vivo de cada partida, premio al que ganó y «Hacer desempate» (mesas de uno, sin gastar ficha).
- **En OBS** (dueño 2026-12-25; `lib/chests/obs.ts`, `scenes/Chests.tsx`): la partida se ve en el overlay, en una ventana dentro de la zona
  segura (mientras, el HUD se oculta; Mystery, ¡HIT!, Ranking y Ruleta pasan por encima). Es el mismo juego en un iframe
  (`#ver=<id>&obs=<token>`, lee `GET /api/live-overlay/chests`, sin el código). **Sale sola** (prendido por defecto): la mesa que se está jugando, desde
  que empieza hasta el podio. **A mano**: botón de pantalla en cada partida. Al terminar, la página de OBS avisa (`POST`, `chestsDone`) y se quita.
  «Quitar» o prender «Sale sola» = de ahí en adelante. Solo efectos de sonido, sin música (se puede callar). Guardado en la escena `chests` de
  `scenes`; también en el menú «En OBS» de En vivo (apagarlo quita la que está).
- **A quién sigue la cámara en OBS** (dueño 2026-12-30; juegos en 3D: `pajaros`, `katakuri`, `puertas`, `wavers` y `dressrosa`; `table.camera` en `GAMES`): **sola** = una o dos cámaras, como digan las reglas (ver «Que se entienda viéndolo»). **A mano** = «Cámara en OBS» (`ObsCamera`): cualquier persona o, en los pájaros, toda la isla. Sale en la mesa de la Sala (En vivo y Juegos) y en la sala privada, solo mientras esa partida se ve en
  el stream; cambia al instante (`setObsCam` → escena `chests` → `postMessage` → `motor/sigue.js`). Una persona escogida vale solo en esa mesa.
  - Seguir a alguien ESCONDIDO enseña dónde está: solo pasa a mano y Studio lo avisa. La sala no le manda a OBS lo que ve esa persona sin una llave firmada de esa mesa (`camKey`, mensaje `o`, `miraDe` en el worker).
  - Otro juego donde la cámara va atrás de alguien = `table.camera` + `crearSigue` en su pantalla.
- **Que se entienda viéndolo** (dueño 2027-01-01: «hay muchos juegos que no se entiende qué está pasando por la forma en que los observamos»; `public/juegos/motor/director.js`; solo OBS y quien solo mira, la pantalla de quien juega no cambia):
  - **Si el lugar cabe, se ve COMPLETO siempre**, nunca solo a una persona (`aTodos`: se acerca un poco si todos andan juntos, nadie queda fuera del cuadro), con la gente dibujada más grande (`agranda`: solo el dibujo): Davy Back,
    La bandera, La carta, la cuerda de Enies Lobby y La jaula.
  - **Si el mundo es grande, dos cámaras a la vez** (`crearDirector`; wavers, pájaros, Katakuri, Dressrosa): una mitad SIEMPRE con quien va ganando (en Dressrosa, con una Sugar) y la otra con lo más emocionante que hace alguien más
    (`vale`, lo dice cada juego en `queHace`). Cada una con su letrero (lugar, @ y qué está haciendo: «¡Trae el dorado! Vale 3») y, entre las dos, el mapa con todos. Abajo los puntos. Con una persona escogida a mano, o «toda la isla», solo eso.
  - **Una o dos cámaras** (dueño 2027-01-01: «quiero tener la opción de solo poner una cámara… que esté mostrando al primer lugar y después de otro rato cambie a otros lugares donde hay más acción»; `hasCameras` / `camerasOf`, `GameOptions.unaCamara`, por defecto dos): en
    Studio → Juegos → Reglas → «¿Cómo se ve?», en «Cambiar» de una mesa, Juego rápido, Invitar a jugar y «Ver en OBS». A media partida, en «Cámara en OBS» (vale solo para esa partida). Al juego se lo dice el overlay (`camMessage` → `lente.cuantas` de `motor/sigue.js`); a quien solo mira, la sala (`camaras`).
  - **Escoge sola igual con una que con dos** (`escoge`): lo bueno pesa de golpe y baja despacio, y quien lleva rato sin salir pesa un poco más. Con UNA (`sola`, tiempos en `UNA`): su casa es quien va ganando (9 s; 5 si lo otro es mucho mejor; 16 si no pasa nada en ningún lado), visita la acción de 5 a 9 s y
    SIEMPRE regresa con quien va ganando antes de otra visita; si lo rebasan y el nuevo dura 2.5 s adelante, se va con él; ya por llegar a la meta (`final`) no se despega. Mover un tiempo = `node cloudflare-juegos/prueba-director.mjs`.
  - Otro juego con dos cámaras: `table.camera.una` en `GAMES` (qué enseña con una), `lente.cuantas(room.camaras)` en `parte` y `escoge`, y `vale` de 3 para arriba cuando ya es acción.
  - En Dressrosa el mapa enseña a quien busca, la ZONA de donde silbaron y dónde ya encontraron a alguien; NUNCA a alguien escondido.
  - **Un juego nuevo se revisa así antes de subirlo**: `#prueba=1&ver=1&ya=1&obs=1` a 537×648. Sin `obs=1` no es lo que sale en el stream.
- **El juego** (`public/juegos/cofres/`: three.js 0.170 de `motor/three/`): `juego.js` (escena y reglas de pantalla),
  `chan.js` (cuerpo, caras y movimientos), `audio.js`; `chan2.glb` = nueva, `chan.glb` = original, `tienda.glb` + luces horneadas en
  `.webp`. Los modelos se hacen en Blender en la carpeta aparte `ohara-juego-prototipo/blender/*.py`. Cuidar: la tapa abre `OPEN` = 1.5
  y ella se hace atrás `BACK` mientras hay un cofre abierto (si no, la tapa le atraviesa la cara); el giro de cabeza se suma sobre
  `rest`, que se regresa en cada cuadro (si no, se acumula y brinca); cambiar el tamaño del canvas solo justo antes de dibujar.

---

## 🎬 Ohara Studio (`/studio`, panel del stream)

Todas las herramientas del stream viven en un panel aparte de la web de cartas. Tiene la misma sesión y solo
entra un ADMIN (`middleware.ts` protege `/studio` igual que `/admin`). Es una decisión del dueño del 2026-12-14:
las 10 páginas sueltas en /admin eran confusas.

- **Design System de Studio** (`docs/STUDIO_DESIGN_SYSTEM.md`, primitivas en `components/studio/ui/`):
  - **v2 «Marfil y Tinta» + modo oscuro «Noche»** (decisión del dueño 2026-12-20; TODO Studio ya migrado): tokens `st-*`
    como variables CSS en `[data-studio]` (`data-studio-theme="noche"` cambia sus valores; se elige en Ajustes →
    Apariencia o con la luna de arriba, guardado en `localStorage["ohara-studio-theme"]`: marfil | noche | sistema),
    letra Geist + Geist Mono. Tinta = acción principal, oro = dónde estás (y Mystery), rojo/verde/ámbar/azul = estados.
    Nunca `zinc-*`, `dark:`, `text-white` ni hex sueltos (salvo colores del juego y lo que va sobre video `bg-black`).
    Dentro de `bg-st-primary` todo va en `st-on-primary` (en Noche la tinta es clara).
  - **Prohibido en `/studio`**: `rounded-3xl`, inputs/selects `rounded-full`, `max-w-3xl` para tablas/listas, gradientes de fondo, emojis como íconos, o repetir `<h1>` dentro de la página (`StudioShell` es dueño del encabezado).
  - **v2.1 = el layout** (dueño 2026-12-20, tras comparar «Hoy» vs «Propuesta» vista por vista; doc §6.1): encabezado de UNA
    línea (título · pestañas con raya oro · píldoras; la descripción va de tooltip); un solo estilo de pestañas (raya oro);
    filtros en UNA barra = buscador → `StudioChips` con conteo → a la derecha vista (`StudioSegmented`)/orden/refrescar;
    UN solo `primary` por pantalla (en filas `secondary`/`ghost`); seleccionado = borde oro + halo (variante `gold`),
    nunca relleno de tinta; avisos con `StudioAlerts` (uno + «+N avisos»; lo que dice una píldora no se repite); cifras en
    `StudioStatStrip`; números comparables en `StudioTable`. Sin «← Volver» ni pestañas propias en la vista.
  - Usar siempre las primitivas de `@/components/studio/ui` (`StudioPage`, `StudioToolbar`, `StudioCard`, `StudioButton`, `StudioInput`, `StudioSearchInput`, `StudioSelect`, `StudioChips`, `StudioSegmented`, `StudioTabs`, `StudioBadge`, `StudioBanner`, `StudioAlerts`, `StudioStat`, `StudioStatStrip`, `StudioTable`, `StudioDivider`, `StudioEmpty`).
- **Marco** (`components/studio/StudioShell.tsx`, `app/studio/layout.tsx`):
  - Barra lateral en escritorio; abajo en celular, con «Más» para el resto.
  - SIN el NavBar de cartas: `ClientLayout` lo salta en `/studio`.
  - Secciones y pestañas en `lib/studio/nav.ts`. Una sección nueva se agrega ahí.
- **Encabezado**: live al aire, extensión (versión más nueva de los últimos 10 min; avisa si otra pestaña o compu
  manda con una vieja), OBS (`mainSeenAt`) y micrófono. Lo da `GET /api/admin/studio/status` cada 20 s.
- **TikTok**: Ajustes → TikTok = conexión sola a tu live de TikTok (ver la sección TikTok LIVE).
- **Voz en 1 clic**: el botón «Voz» del encabezado (`StudioShell`) prende/apaga `LiveVoiceClient` directo sin ir a Ajustes; el ícono de ajustes junto a él abre `/studio/ajustes/voz`. Una vez prendida sigue transcribiendo aunque cambies de sección.
- **Control único de OBS (`components/studio/ObsLayersPopover.tsx`)**: botón «En OBS» en `/studio/en-vivo` centraliza todas las capas que salen en OBS (carta en pantalla, la fila de compras y la de fichas (cada una `Oculta/Mini/Lista/Avatares/Carrusel` + lado + tablero completo), contadores, encuesta activa y juegos).
  **Precio de la carta: Market | Median** (dueño 2026-12-22; `lib/live-overlay/price.ts`): vale para Live Desk → Cartas, el escáner (pedal, «Mostrar», ¡HIT!) y su etiqueta. Se guarda en el navegador (`localStorage["ohara-overlay-price"]`, Median por defecto; las pestañas se enteran al instante). La carta lleva `marketPrice` y `medianPrice` y `price` = el elegido (si falta, el otro); cambiarlo con una carta en pantalla la vuelve a mandar (las del pedal con `hideAt` no). Productos sellados: solo Market.
- **En vivo en una pantalla** (`components/studio/StudioLiveClient.tsx`):
  - En escritorio la mesa de control (`LiveDeskClient embedded`) va al centro con 6 pestañas limpias: **Cartas** (carga directa ordenada como `/card-list` + selector de set + filtros), **Encuestas** (compositor rápido + chips 1-clic + historial plegable), **Contadores**, **Juegos** (`Duelo 1vs1` y `Break de colores`) **Efectos** (efectos en pantalla, sonidos rápidos y clips propios) y **Chat en pantalla** (todo lo de los comentarios que salen en OBS).
  - Al lado van **Despacho y Sala, las dos a la vez** (dueño 2026-12-29: «las dos columnas visibles… aunque la otra zona se haga más pequeña»), del mismo ancho: Despacho (`LiveQueueRail` en `LiveStreamClient.tsx`: la fila de
    compras, con el chat bajo demanda desde «Chat») y Sala (`SalaPanel`: mesas y juegos, ver La Sala). Cada una se oculta por su cuenta y regresa con su botón en la barra de la mesa de control
    (`localStorage["ohara-studio-live-hidden"]`); si una está oculta, la otra enseña una tira con lo importante de ella.
  - La mesa de control queda angosta (~400 px en una laptop de 1280): sus paneles se acomodan a SU ancho, no al de la pantalla (`auto-fit` / `@container`, nunca `lg:` / `xl:`), y las pestañas que no caben salen solo con
    su ícono. No poner `container-type` en algo que tenga cajones o menús adentro.
  - En celular y tablet, selector simple: **Despacho** · **Sala** · **En pantalla**. Las partes quedan montadas.
  - La sección es «immersive»: encabezado compacto (la barra lateral NO se colapsa sola: abierta o colapsada la decide el dueño y se recuerda en `localStorage["ohara-studio-sidebar-collapsed"]`, dueño 2026-12-20) y en celular hay menú ⋯ en vez de barra de abajo,
    porque la mesa trae la suya.
- **Links viejos**: `/admin/live-desk`, `/admin/live-stream` (→ la pantalla del live), `/admin/mystery`, `/admin/ventas`, `/admin/clientes`,
  `/admin/live-assistant`, `/admin/live-voz` y `/admin/live-scan` redirigen a su lugar en `next.config.mjs`.
  Conservan `?tab=` y `?folder=`.
- **Lo nuevo del stream va en `/studio`, nunca en `/admin`.**
- **Pedidos = ventas + envíos** (fase 3):
  - Cada comprador de Ventas trae `shipping` (`lib/shipping/salesShipping.ts` → `BuyerShipping`, en `components/sales/BuyerShipping.tsx`).
  - Estados: `ready` | `review` (cambió por link) | `extras` (tiene la de Palmstreet, falta teléfono y colonia) | `missing` |
    `web` (solo carpeta, sin link).
  - «Generar guía» = `op: guide` de `/api/admin/sales`. Lleva TODO lo que tiene sin enviar, sin importar el filtro: una
    caja, `Shipment.saleKeys`, `liveId` null.
  - En `extras` también sale la guía (decisión del dueño 2026-12-15): `platformAddressOf` usa la dirección de Palmstreet
    (`PlatformShippingSnapshot`; colonia = `coloniaGuess` o la línea 2) con el teléfono VACÍO. La extensión 0.8.1 lo marca
    en amarillo, deja el cursor ahí y muestra `payload.notes` («no la ha confirmado»). El dueño escribe el teléfono.
  - Pegar el número de guía = `op: tracking`: esas ventas quedan enviadas con esa guía.
  - «Mandar link», «Está bien, usarla» y editar usan `/api/admin/shipping`.
  - La pestaña Direcciones (`/studio/pedidos/envios`) es la **libreta** (`components/shipping/addresses/AddressBookClient.tsx`,
    `lib/shipping/addressBook.ts`, `GET /api/admin/shipping/board?view=addresses`): cada comprador con algo por enviar, con el
    MISMO destino del tablero (Completa · Faltan datos · Sin dirección · Por revisar), estado de su link (abierto N×, confirmó,
    llenó el formulario) y «Copiar link» / «Copiar N links» / abrir su chat. Cuentas web sin Palmstreet: «¿Es @x? Unir»
    (`mergeCustomers`, a mano). Abajo siguen el link para todos, los pendientes, «Llenaron el formulario» y los ajustes de J&T
    (`ShippingTab mode="addresses" hideConfirmQueue`).
  - **Link personal reutilizable** (`personalLinkFor`): el token = HMAC(NEXTAUTH_SECRET, id del link), así «Copiar link» da el
    MISMO link vivo (vuelve a contar 7 días) sin guardar el token (solo su sha256). `op: link` con `fresh: true` (= «Link nuevo»)
    anula el anterior. Los links de antes del cambio (aleatorios) no se pueden volver a copiar: al copiar sale uno nuevo.
  - El flujo por live (`prepareGuide` con `liveId`) sigue en el panel completo del stream.
  - **Extensión 0.8.0**: el puente de la página (`ohara-page.js` + `isOharaAdmin`) corre también en `/studio/*`. Con la
    0.7.0 en Studio, «Generar guía» y «Mandar link» caen a copiar.
- **Clientes = Comunidad de Muse + VIP + unir** (fase 4): ver la sección Clientes. `/studio/muse?tab=community` y
  `/admin/live-assistant?tab=community` redirigen a `/studio/clientes?filter=chat`.
- **Fases 1–5 hechas** (2026-12-14). Reglas de la UI: las páginas NO repiten el título (lo da la barra de Studio:
  `label` + `hint` de `lib/studio/nav.ts`); arriba solo números y botones. Las tarjetas de estado de Muse van solo en Muse.

---

## 🎵 TikTok LIVE (comentarios guardados, conexión sola)

Dueño 2026-12-24: «también hago stream en TikTok… guardar todos los comentarios» y **distinguir en la base y en las vistas
qué es de TikTok y qué de Palmstreet** (ícono en lives, comentarios, órdenes y clientes).

- **Misma base, columna `platform`**: TikTok vive en `LiveStreamLive` (liveId = roomId de TikTok; `stats` = `{ streamer,
  title, viewerPeak, likeTotal }`) y `LiveStreamEvent` (`platform: "tiktok"`, `source: "euler"`, `externalId` = msgId; kinds
  `chat | gift | follow | share | join | shop | raw`; `payload` = nickname, regalo, o el mensaje crudo). Todo lo de
  Palmstreet filtra `platform: "palmstreet"` (al agregar una consulta nueva sobre esas tablas, FILTRA la plataforma).
  Tipo y nombres: `lib/live-stream/platform.ts`; ícono único `PlatformIcon` / `PlatformBadge` / `PalmstreetIcon` / `TikTokIcon`
  (`components/live-stream/PlatformIcon.tsx`).
- **No es la extensión de Chrome**: llega por el worker de Cloudflare (`cloudflare-live`, Durable Object `OverlayRoom`) que
  se conecta a Eulerstream (`EULERSTREAM_API_KEY`) → `POST /api/live-overlay/tiktok-event` → `recordTikTokEvent`
  (`lib/tiktok/liveLog.ts`) guarda ANTES de pintar el overlay (si la base falla, el overlay sigue). «session» = empezó
  (live nuevo → el ranking del overlay arranca en cero) / terminó (se limpia lo de TikTok del overlay).
- **Conexión sola** (Studio → Ajustes → TikTok, `components/studio/tiktok/TikTokConnectionClient.tsx`, `GET/POST
  /api/admin/tiktok` `op: watch`): el worker guarda el @ y revisa si está en vivo con la API de Eulerstream
  (`/webcast/anchors/<usuario>/room_id`, cada 2 min); si el plan no la incluye (401/402/403) intenta el socket cada 20 min
  (el plan gratis —el que tenemos, 1,500 consultas/día— NO incluye esa API: 401 «requires a Business plan»; da 100 «live rooms»/día, por eso 20 min). Se cayó en pleno live = reconecta directo. **Cambiar el worker = desplegarlo a
  mano** (`cd cloudflare-live && npm run deploy`; Vercel no lo compila).
- **Vistas**: Historial de lives junta los dos con su ícono y filtro Todas · Palmstreet · TikTok (`tiktokHistoryRows`,
  `lib/tiktok/liveHistory.ts`); «Revisar live» de TikTok = `/studio/historial/<roomId>?platform=tiktok` (chat + regalos,
  follows, compartidos y avisos de la tienda; sin video, órdenes ni resumen de Muse).
- **Prendida por defecto con @ohara.tcg** (dueño 2026-12-24: «¿no la podemos tener siempre prendida?»;
  `lib/tiktok/defaultAccount.ts`, `TIKTOK_USERNAME` en Vercel la cambia): si «Conectar sola» nunca se configuró, Ohara
  la prende sola (al pedir el plugin su config o al abrir Ajustes → TikTok). Si el dueño la APAGA, el worker guarda
  `tiktokWatchOff` y se respeta. Prendida sin live no cuesta: plugin gratis, ~72 intentos/día de Eulerstream (plan
  gratis = 1,500).
- **Automático con el plugin** (dueño 2026-12-24: «yo nomás quiero hacer live y que todo sea automático con el plugin,
  como Palmstreet»): la extensión 0.12.0 le pregunta a TikTok CADA MINUTO, desde el navegador del dueño, si su @ está
  en vivo (`www.tiktok.com/api-live/user/room`, `liveRoom.status === 2`; gratis, sin Eulerstream; el @ y «Conectar
  sola» los da el GET de la ingesta, `tiktokPluginConfig`). Al empezar manda `{ tiktokLive }` (repite cada 2 min en
  vivo) → `confirmTikTokLive` → worker `POST /tiktok/:token/check {live:true}` = conectarse YA (misma cuenta, máx. un
  intento por minuto). El chat lo sigue leyendo el worker (Eulerstream): el plugin solo DETECTA. Respaldo si Chrome
  está cerrado o TikTok no contesta: revisión del worker cada 20 min + aviso sin body al empezar el live de Palmstreet
  (`hintTikTokLive`, revisa cada 3 min por 15 min, una ventana por hora).
- **Clientes**: identidad `tt:<userId de TikTok>` (`lib/tiktok/people.ts`): tiene ficha quien comentó o regaló (entrar o
  dar like no). nace al momento en que comenta o regala (`registerTikTokPerson`, también le cambia el @) y `listCustomers` crea las que falten y suma mensajes/lives/visto; la ficha junta el chat de las dos plataformas (cada
  mensaje con `platform`, agrupado por live con su ícono) y trae `tiktok` (cuenta principal). Filtro «TikTok» (sale si hay),
  ícono por plataforma en la lista, ficha y «unir» (`PalmstreetIcon` / `TikTokIcon`). Unir con su Palmstreet = a mano
  («¿Misma persona?» ya los sugiere por el @). VIP, Berries, envíos y ranking Rey/Yonko son SOLO de Palmstreet (dueño
  2026-12-24: «el punto 4 es solo para palmstreet»).
- **Encuestas y juegos desde TikTok** (dueño 2026-12-24; `lib/tiktok/chatGames.ts` `applyTikTokChat`, desde
  `/api/live-overlay/tiktok-event` con cada comentario nuevo, nunca con uno repetido): el comentario vota en la encuesta
  activa (la MISMA de Palmstreet; `activePolls`/`recordVote` viven en `lib/live-stream/pollVotes.ts`, votante
  `tt:<usuario>`) y, si no votó, juega «Adivina la palabra» (jugador `tt:<userId>`, con la nota de TikTok en la tabla y el
  podio). La tienda (@ del live) no juega. `!olvidame` / `!recuerdame` en TikTok = `LiveViewer` `platform: "tiktok"`. El
  Duelo 1vs1 y el Break de colores NO: sus jugadores son órdenes de la fila (llegan con las compras de TikTok, fase 2).
- **Muse lee TikTok** (dueño 2026-12-24): durante el live de Palmstreet los comentarios de TikTok (ventana del live ±10 min,
  `liveEventsWhere` en `lib/live-assistant/chat.ts`) entran al resumen, `live_ahora` («Activos en TikTok ahorita»),
  reacciones a la voz, `buscar_chat`, `numeros_live` (quién comentó más y regalos en TikTok, `tiktokNumbers`) y `quien_es`
  (si no está en Palmstreet busca en TikTok: `lib/live-assistant/tiktokPeople.ts`). Cada línea dice «🎵 TikTok @x» y su
  llave es `tt:` (nunca se confunde con el mismo @ de Palmstreet); el eco del relay se quita. Perfiles de Muse, lore y
  dossier siguen siendo de Palmstreet. Las consultas de `LiveViewer` para Palmstreet filtran `platform: "palmstreet"`
  (`!cambio` buscaba el @ en cualquier plataforma).
- **Tienda (TikTok Shop)**: el worker guarda crudo todo mensaje cuyo tipo suena a tienda (`kind: "shop"`) y los 3 primeros
  de cada tipo desconocido (`raw`). Además la extensión 0.12.0 tiene **«modo aprender»** en el Seller Center / LIVE
  Manager (`tiktok-hook.js`, mundo MAIN): copia las respuestas JSON de órdenes y del live que la página ya pidió, LIMPIAS
  (`lib/tiktok/sanitize.ts`, mismas reglas en la extensión: sin dirección, teléfono, correo, pagos ni tokens; solo la ruta
  sin `?query`; nunca rutas de login/pagos/finanzas) → `{ tiktokCapture }` → `LiveStreamEvent` `source: "seller"`,
  `kind: "capture"` (sin repetir, 30 días; `lib/tiktok/sellerCapture.ts`). Ajustes → TikTok enseña cuántas y qué rutas
  (y ya no tiene «Revisar ahora»: el dueño no revisa nada).
  Con eso se arma la fase 2 (compras de TikTok en la fila y Pedidos con su ícono) después del primer live real.

## 📺 Live Stream (chat de Palmstreet)

Palmstreet no tiene API pública. Una extensión de Chrome propia
(`integrations/chrome-extension/`) lee el WebSocket del broadcast
(`wss.palmstreet.com`, socket.io: `RoomChatMessagesBroadcast`,
`LiveRoomMemberJoin`, `LiveRoomMemberCountUpdate`…) y manda los frames crudos a
`/api/live/stream/ingest` (Bearer `LIVE_STREAM_INGEST_KEY`, o `LIVE_DEVICE_KEY` si no existe).

- `lib/live-stream/palmstreet.ts` — parser (vive en el servidor: corregirlo no
  requiere reinstalar la extensión). Eventos no reconocidos → `kind: "raw"`.
- `lib/live-stream/ingest.ts` — guarda `LiveStreamEvent` (dedupe por
  `externalId`) y corre procesadores: cola de compras (`LiveStreamOrder`, a
  partir de "X purchased “…”") y votos de la encuesta activa (`LiveStreamPoll*`).
- Órdenes SOLO del aviso oficial `LiveRoomBroadcastMessage` →
  `live_checkout_order_created` (dedupe por `order_id`). El texto "X purchased"
  del chat lo envía la cuenta del comprador: es falsificable, nunca crea orden.
- `LiveStreamLive` (uno por live): `endedAt` = Palmstreet avisó `live_end` (desde ahí NO está al aire aunque la
  pestaña siga abierta: `isLiveOnline` en `types.ts`); latido de la extensión, pestañas abiertas y
  resumen de ventas de Palmstreet para conciliar. Se descarta todo lo que no sea
  del cuarto del live (el socket también trae el inbox del vendedor).
- Lista de órdenes: `inject.js` lee cada ~2 min `GET api.plantstory.app/live/{id}/orders/merchant`
  (misma consulta que la pestaña *Sold*, con la sesión de la página; el token no sale de ahí)
  y manda la orden saneada como frame `orders`. `lib/live-stream/platformOrders.ts` crea las
  que falten (`origin: "backfill"`) y sigue `platformStatus`/`paymentStatus` (cancelada/
  reembolsada → `isPlatformVoided`). Las órdenes con `externalOrderId` no se borran (volverían).
- Encuestas: `lib/live-stream/polls.ts` (fuente de verdad: `LiveStreamPoll`). Votan con emoji/palabra,
  número/letra (`1`, `B`, `2️⃣`) o `!voto 1`. Temporizador sin cron: `settleExpiredPolls()` las cierra
  al leer (overlay, panel). En el overlay se ven como franja en la zona segura
  (`components/live-overlay/scenes/PollStrip.tsx`): `getLiveOverlayState` pega `state.poll` al leer
  y cada lote de votos hace `pushOverlayState()` (WebSocket del worker). Al cerrar: ganador + confeti,
  se oculta sola a los 12 s (`overlayUntil`). Plantillas en `LiveStreamPollTemplate`.
- Fila de órdenes: `lib/live-stream/orderQueue.ts`. Estados: `PENDING` (en fila) → `OPENED`
  (despachada) / `REJECTED`. Se despacha POR ORDEN COMPLETA (`queue_dispatch`), aunque el
  producto diga "(3 Sobres)". Orden (dueño 2026-12-21): **Rey de los Piratas → Yonko → VIP → los demás**
  (Rey/Yonko = ranking de la semana pasada, `getQueueRankMatcher` con `getRankingSeats`, todas sus cuentas unidas; cada
  nivel con su color en el overlay: Rey rojo ☠️, Yonko cian ⚔️, VIP amarillo 👑; «se adelanta» con su título). **Por persona** (dueño 2026-12-22): TODAS las órdenes de un comprador van juntas, en el orden en que compró (`queueGroups`; misma persona = `queueBuyerKey`: userId o usuario); la persona toma el lugar de su primera orden o el que le diste a mano (la menor de sus `queueKey`), una compra nueva se forma detrás de las suyas y arrastrar una orden mueve a la persona completa (`moveQueueOrder` pone la misma `queueKey` a todas; el panel nunca la deja a la mitad de otra persona). Despachar sigue siendo UNA orden a la vez; al despachar la primera de alguien, sus demás quedan con la `queueKey` de su lugar (`dispatchCurrentOrder`): nadie se mete entre sus órdenes. «Orden automático» (`resetQueueOrder`) tampoco la separa: a quien estás atendiendo (`attendedBuyer` = la última despachada) le deja sus órdenes de antes en el lugar de la despachada, y eso no cuenta como «acomodado a mano». VIP (tabla `LiveStreamVip`, `lib/live-stream/vips.ts`:
  suscriptores de Palmstreet, por `userId` o nombre, `until` para cancelados con acceso; se
  agregan/quitan desde el panel: 👑 VIPs o la corona de una orden; quien se suscribe en el live
  entra solo por el aviso oficial `seller_subscription_created` de `live_show_system_uid` con
  nuestro `seller_id` — NO `live_subscribed` ni `ext.subscriber_badge`, que arma el cliente) →
  el que compró primero; solo
  el live actual (`pickCurrentLive`). Llave de orden: `queueKey ?? createdAt − nivel × 1e13` (Rey 3, Yonko 2, VIP 1);
  despachar SIN `orderId` (pedal / atajos de `~/Ohara-pedal`) se rechaza (409) si hubo otro despacho hace < 2 s
  (`BLIND_DISPATCH_GAP_MS`: doble pisotón); el teclado y el panel mandan `orderId` y no les aplica;
  arrastrar en el panel (`queue_move`, dnd-kit) fija `queueKey` entre los vecinos; ⋯ de la orden → «Mandar al final de la
  fila» (`queue_move_end`, `moveQueueOrderToEnd`; dueño 2026-12-23) pasa a la persona completa detrás de la última; y
  `queue_reset_order` vuelve al automático. En el overlay: franja mini (arriba/abajo), lista con nombres o solo
  avatares (columna izquierda/derecha; los contadores van al otro lado), **carrusel** (dueño 2026-12-22: franja hasta arriba de la zona segura, 3 primeros fijos + TODA la demás fila corriendo de derecha a izquierda con su número; `QueueCarousel`, movimiento por cuadro sin reiniciarse al cambiar la fila; con esa vista `full` trae toda la fila), tablero "fila
  completa" (`queue_board`: toda la fila en páginas de 16, se oculta solo) + avisos
  (`components/live-overlay/scenes/OrderQueue.tsx`); vista, posición, último aviso y deshacer
  viven en `LiveOverlayState.orderQueue`. Teclado: acciones `queue_*` de `/api/live/device`
  (página "Ohara · Fila" del plugin).
- **Fila de fichas en el stream** (dueño 2026-12-29: «así como la de compras… ambas filas sin que se interpongan o una prendida y otra apagada; si tengo
  apagada la de compras, la de fichas estará donde mismo»; «En OBS» → Fila de fichas, `queue_view` / `queue_board` con `of: "fichas"`): las MISMAS vistas
  (Mini, Lista, Avatares, Carrusel) y «Toda», con su propio interruptor. Es la fila de juegos de la Sala (`fichaLine` en `lib/chests/sala.ts`: mismo orden que en
  Studio, un renglón por persona, solo con sus fichas de este live); en naranja y con cuántas fichas tiene cada quien («×N», también ×1) en TODAS las vistas. Con las dos prendidas la de compras dice «Compras».
  - Dónde cae cada una: `lib/live-overlay/queueLanes.ts` (puro; overlay y menú). Sola = el lugar de la de compras · dos columnas = una de cada lado (los contadores,
    por dentro junto a la de fichas) · dos franjas = una debajo de la otra. Si dos columnas no caben (dos listas + contadores, o la tabla de «Adivina la palabra»), la
    de fichas sale como Mini. `side` y `strip` son los mismos para las dos: mover una mueve la otra. Depende de las vistas elegidas, no de si una se vació: nada brinca.
  - Vive en `orderQueue.fichas` del estado; las piezas de `scenes/OrderQueue.tsx` reciben un `look`. Si la Sala falla, la de compras sigue. `tellLine` avisa al overlay en
    cuanto cambia una ficha.
- **Top de sobres en el stream** (dueño 2027-01-01: «una misma fila, pero en orden la gente que tiene más sobres, de mayor a menor… un solo avatar con el número de sobres»; «En OBS» → Top de
  sobres, `of: "sobres"`): la tercera fila, con las mismas vistas, «Toda» e interruptor, en azul. Un renglón por persona (`loadTopPacks` en `orderQueue.ts`; cuentas unidas en Clientes suman juntas) con
  los sobres que compró en ESTE live, también los ya despachados; no cuentan las canceladas, reembolsadas ni rechazadas. Empate = quien llegó antes a ese número.
  - Cuántos sobres trae una compra: `lib/live-stream/topPacks.ts` (puro): «(3 Sobres)» = 3, «Caja con 24 Sobres» = 24; fichas, envío, CrediOhara y Mystery = 0.
  - Dice «Top sobres» y no cuánta gente hay (parecería cuántos sobres son). Lugar: `placeLanes` de `queueLanes.ts` acomoda las tres: caben dos columnas, la tercera sale como Mini.
- **Etiquetas Zebra de la fila** (dueño 2026-12-23: Zebra ZD421, papel 2 × 1 in; `lib/live-stream/orderLabel.ts` puro +
  `orderLabelsServer.ts` + `POST /api/admin/live-stream/labels` + `components/live-stream/labels/`): @usuario grande, nombre
  CORTO «Juan P.» (dueño 2026-12-24: nombre + inicial del apellido, nunca completo; `shortLabelName` salta «de/la/del» y
  arregla MAYÚSCULAS; se recorta en el servidor) de su dirección de Palmstreet y si no la que nos dejó, también de sus cuentas
  unidas (~97 % de los compradores lo tienen) y abajo fecha (izq.) y hora (der., hora de la tienda) de la **Compra** y, ya despachada, también del
  **Despacho** (dueño 2026-12-31). **Sin lo que compró, precio ni Nº de orden**
  (dueño 2026-12-23: «no quiero mostrar el contenido»). Botón «Etiqueta» junto a
  Despachar, 🖨 en cada orden (verde = ya impresa en este navegador, `localStorage["ohara-label-printed"]`) y «Etiquetas ▾»
  (las que faltan / toda la fila / prueba, vista previa = el MISMO documento que se imprime). «Imprimir sola»: No · Al comprar ·
  Al despachar (botón, pedal o teclado; solo con el panel abierto, nunca lo de antes de abrirlo). Dos formas
  (`localStorage["ohara-label-settings"]`): **Ventana** (HTML de 2 × 1 in con `@page` en un iframe → ventana del navegador;
  la primera vez: ZD421, tamaño 2 × 1 in, márgenes Ninguno, escala 100) o **Zebra directo** (ZPL a Zebra Browser Print en
  127.0.0.1:9100/9101, sin ventana; 203/300 dpi; `×`/`·` van como `x`/`-` porque la fuente de la Zebra es Latin-1). En el
  riel angosto la fila va `compact` (hora y precio dentro del renglón, botones con nombre debajo de los filtros).
  **Ticket de fichas** (dueño 2026-12-31): cada compra que da fichas saca solo, en cuanto llega, UN ticket: «FICHA» o «5 FICHAS» en una franja negra, su @usuario y la fecha y hora de la compra
  (`useAutoLabels` en `LiveQueueRail`, también mientras se ve el chat; con el panel abierto). Aparte de «Imprimir sola»; se apaga en «Etiquetas ▾». Por defecto solo en el navegador donde ya se
  imprimen etiquetas (`printsFichas`). No se repite (`f<orden>` en `ohara-label-printed`); otra vez = ⋯ de la orden.
  **Etiqueta de cualquier cliente, sin compra** (dueño 2026-12-25: «a cualquiera de nuestros clientes poder imprimir»; eligió
  Clientes en vez de una pestaña aparte): 🖨 en cada renglón de Studio → Clientes (lista y tabla) y «Etiqueta ▾» (1 · 2 · 3 · 5)
  en la ficha; «Etiquetas ▾» en la barra de Clientes = prueba + los MISMOS ajustes (sin «Imprimir sola»). `POST
  /api/admin/live-stream/labels { customerIds }` → `customerLabelsFor`: su @ de Palmstreet (la cuenta con id antes que la
  `name:`) o el nombre de la ficha, nombre corto igual que la fila y fecha/hora de AHORA. Ya impresa = `c<id>` en
  `ohara-label-printed`.
  **Buscador de etiquetas en el live** (dueño 2026-12-26; `LabelSearch`, hasta arriba del riel de la fila en /studio/en-vivo): escribes a quien sea,
  tocas (o Enter / flechas) y sale su etiqueta, sin compra. Enter solo imprime si la lista ya es de lo que está escrito. La impresora la pone
  `LiveQueueRail` y la comparte con la fila; el aviso va encima para no mover «Despachar».
- **Órdenes a mano** («+ Orden» en la fila, `origin: "manual"`; dueño 2026-12-28, caso «BigMOm» = @ROCIOBIGMOMDEOHARA: «no deberían aparecer»): son
  solo del live (fila y ficha para jugar), NO son compras: `loadSales` las deja fuera (Ventas, Clientes, Berries, ranking, guías). Al agregar se elige a la
  persona de una lista (`useFindPeople`) y la orden queda en SU cuenta; si solo se escribió el nombre exacto, el servidor la encuentra
  (`palmstreetAccountNamed`). Un nombre que no es de nadie sirve para la fila, pero no sale en Clientes, Generar guía ni en los buscadores de Studio
  (`lib/customers/handTyped.ts`) hasta que esa persona compre, escriba o deje su dirección.
- Agradecimientos en el overlay (`announceShoutout` → `LiveOverlayState.orderQueue.shoutouts`,
  `ShoutoutCard` en `scenes/OrderQueue.tsx`): suscripción (con confeti) y propina (`send_tip`,
  monto en `ext.amount`; sin aviso del sistema que la confirme, así que solo se usa para el
  anuncio). Van en cola y esperan al aviso de turno / tablero. Probar: botones en 👑 VIPs.
- Break de colores (`lib/live-overlay/colorBreak.ts` puro + `lib/live-stream/colorBreak.ts` servidor;
  columna JSON `LiveOverlayState.colorBreak`): 6 lugares (rojo, verde, azul, morado, negro, amarillo).
  La primera orden "Break <color>" del live actual toma el lugar (`claimColorBreakSeatsFromOrders`
  tras cada lote en `ingest.ts`; `usedOrderIds` evita que vuelvan tras "Nuevo break"/liberar; el reset también descarta las órdenes "extra" hechas hasta el último lugar tomado, y deja entrar las que llegaron con la mesa llena). El juego va compacto: 3 lugares por lado (88 px), centro libre, centrado en el lienzo (margen 90 px por lado; si algún día no cabe, solo puede salirse de la zona segura hacia abajo); esas
  órdenes NO entran a la fila de sobres (`loadOrderQueue`). Sobres = historial `packs` (contadores,
  racha 2=calor/3+=fuego, líder, deshacer); cada +1 guarda un `event` (cambio de líder, empate,
  racha apagada, caja terminada) que el overlay anima una vez. Prendido (`active`) el juego
  (`components/live-overlay/scenes/ColorBreak.tsx`) oculta SOLO los otros contadores y la fila de compras
  (franja/lista/tablero/avisos de turno); meta, carta, encuesta y banner van en el centro libre
  (`COLOR_BREAK_CENTER`) y efectos, sonidos, videos y agradecimientos siguen igual. Panel: Live Desk → Contadores
  (`ColorBreakPanel`); teclado: `break_add|break_undo|break_toggle` (página "Ohara · Break", plugin v1.5).
- Duelo 1vs1 (`lib/live-overlay/duel.ts` puro + `lib/live-stream/duel.ts` servidor; columna JSON
  `LiveOverlayState.duel`): pelean dos órdenes de la fila (por defecto las 2 primeras de compradores
  distintos; el dueño puede cambiarlas en el lobby). Fases `idle → lobby → fight → result`. Lobby: cada
  peleador escribe en el chat SOLO un número (`parseDuelTarget`, por userId; `applyDuelChatTargets` en
  `ingest.ts`) o el dueño lo pone; sin los dos no inicia. Desde el lobby quedan fijos (un VIP no les
  quita el lugar); lugares vacíos se llenan con compras nuevas (`fillDuelSeats`). Batalla: sobres
  alternados (`duel_pack` pasa el turno), cada carta suma su poder EN MILES (`duel_points`, 1–300: botones +1…+12 por carta o el dueño escribe la suma del sobre y Enter) a
  quien tiene el turno; todo sale de `log` (marcador, turno, deshacer). Gana el más cercano a su número
  (distancia absoluta, pasarse no pierde; igual = empate). `duel_finish` anuncia y despacha las dos
  órdenes (`dispatchOrderById`); `duel_next` carga a los siguientes; `duel_rematch` ("Revancha") repite con los
  mismos dos (al lobby con sus números, puntos en cero; desde el resultado suma un número al duelo). Overlay: barra compacta en la
  columna de la zona segura (NO oculta nada; resta su alto al escenario) + escenas de unos segundos
  (choque VS, ganador/empate con confeti) en `components/live-overlay/scenes/Duel.tsx`. Panel:
  Live Desk → pestaña "Duelo 1vs1" (`DuelPanel`; en celular: Contadores → ⚔️ Duelo); teclado: `duel_add|duel_undo|duel_pack|duel_toggle|duel_start|
  duel_finish|duel_next|duel_cancel|duel_rematch` (página "Ohara · Duelo", plugin v1.6).
- **Adivina la palabra** (`lib/live-overlay/wordGame.ts` puro + `lib/live-stream/wordGame.ts` servidor; columna JSON
  `LiveOverlayState.wordGame`; panel `components/live-overlay/WordGamePanel.tsx` en Live Desk → Juegos; overlay
  `components/live-overlay/scenes/WordGame.tsx`). El dueño pega una lista (`respuesta / otra forma | puntos | pista`, una por
  renglón, `#` = comentario; el primer número es el valor), meta de puntos opcional y «Siguiente sola». Sin «modos» (dueño
  2026-12-17: dibujo/adivinanza/palabra eran lo mismo); la pista de cada palabra es la adivinanza. Panel: Mesa (un botón
  principal por momento + «Así la ve el chat»), Puntos, Palabras (agregar/editar fila por fila, «Pegar varias», Mezclar) y Reglas. El primero que la escribe en el chat gana sus puntos (`applyWordGuesses` en `ingest.ts`; sin importar
  mayúsculas, acentos ni letras estiradas «LUFFYYY»; a 1 letra de distancia = aviso «¡@x casi!», sin puntos; respuestas de
  4+ letras; la cuenta de la tienda no juega). Fases `idle → playing → solved (6.5 s) → siguiente | waiting → finished`; sin cron:
  `settleWordGame` avanza al leer (overlay, panel, ingest). **Las respuestas NUNCA van al overlay ni al WebSocket**: el overlay
  recibe `publicWordGame` (rayitas + letras de pista; la palabra solo ya resuelta); el panel las lee con GET `?wordGame=1`.
  Pistas: «Dar letra» o una letra cada N s (máx. la mitad). Dueño: Pasar, Siguiente, Dársela a @x, ± puntos, Deshacer (regresa
  la palabra), Terminar (gana el 1.º) / Seguir jugando, Mezclar, «Probar como si fuera el chat» (`word_test_guess`). Acciones
  `word_*` de `actions.ts`. Overlay: barra arriba (casillas que voltean, pista, reloj) + tabla de puntos SOLO avatares a la
  IZQUIERDA (corona, racha 🔥, +N; mientras sale, la fila de compras se va a la derecha y los contadores se ocultan) + escenas
  (inicio, «¡@x la adivinó!» con confeti / nuevo líder / racha, «nadie la sacó», podio final); el HUD se oculta durante la escena.
- **Ruleta** (dueño 2026-12-22; `lib/live-overlay/roulette.ts` puro + `lib/live-overlay/rouletteServer.ts`; panel
  `components/live-overlay/RoulettePanel.tsx` en Live Desk → Juegos → Ruleta; overlay `components/live-overlay/scenes/Roulette.tsx`).
  SIN columna nueva: vive como la escena `roulette` de `LiveOverlayState.scenes` (`props` = estado, `visible` = en pantalla,
  `triggeredAt` = cuándo apareció; `clear_scenes` solo la oculta y `trigger_scene` no la acepta). Hasta 30 opciones (color
  por opción, «Pegar varias», Mezclar; se guardan solas). «Girar» = `roulette_spin`: el SERVIDOR elige con `crypto.randomInt`
  y guarda `spin` (`fromDeg`→`toDeg`, hora, duración Rápida 5 s / Normal 8 s / Larga 12 s, copia de las opciones); el overlay
  y la vista previa solo animan con la hora del servidor (recargar OBS retoma en el mismo punto; cae dentro del 18–82 % de la
  rebanada y el «asentarse» del final nunca cruza la raya). Gira → sale sola en OBS. Mientras está en pantalla el HUD de la
  zona segura se oculta; Mystery, ¡HIT! y Ranking pasan por encima. Escena: entra girando, focos del aro corriendo, flecha
  que aletea con «clac» por rebanada (`tick`), cae → la ganadora brilla y las demás se apagan, a 1.1 s cartel «¡Salió!» con
  rayos + confeti + fanfarria (7 s) y luego «Salió: X» abajo. «Quitar la que salga» (la ganadora deja la lista; «Regresar
  todas») y «Ocultar sola al terminar». «Reiniciar» (`roulette_reset`) la deja neutral: sin resultado ni ganadora brillando, derecha; las
  opciones, las quitadas y el historial se quedan. Acciones `roulette_visible|settings|options|paste|shuffle|spin|restore|clear_history|reset`.
- **Carrusel de fotos** (dueño 2026-12-22; `lib/live-overlay/gallery.ts` puro + `lib/live-overlay/galleryServer.ts`; panel
  `components/live-overlay/GalleryPanel.tsx` al final de Live Desk → Efectos; overlay `components/live-overlay/scenes/Gallery.tsx`).
  Fotos con el @ de quien sale en una ESQUINA (arriba/abajo, izq./der.) que NO respeta la zona segura (decisión del dueño):
  separación de lado y de arriba/abajo (0–400 px), tamaño 120–480 px (Chica/Mediana/Grande/Enorme), forma Cuadrada/Vertical/
  Horizontal, cambia cada 4–20 s, @ opcional. Hasta 150; se achican en el navegador (1080 px, WebP) y se suben a R2
  `overlay-images/` con el link firmado del overlay (en localhost no: pegar link); también link https. **Subida masiva**
  (dueño 2026-12-22: «un folder de muchas fotos de un golpe»; `lib/live-overlay/galleryUpload.ts` puro): arrastrar fotos o
  CARPETAS completas (con subcarpetas, `webkitGetAsEntry`) sobre el panel, o «Elegir carpeta» (`webkitdirectory`); orden de la
  carpeta (2 antes que 10), 4 a la vez, van entrando al carrusel conforme terminan (en orden), «Detener», resumen (repetidas,
  no eran fotos, no cupieron, fallaron y por qué; HEIC solo desde Safari). El @ sale de: Nada · Nombre del archivo («roy (2).jpg»
  → @roy; IMG_1234/Screenshot → sin @) · Nombre de la carpeta (se recuerda en el navegador). La misma foto (nombre+tamaño+fecha)
  no se sube dos veces: el navegador recuerda su link (`ohara-gallery-uploaded`). «Mezclar» y «Quitar todas». Sin columna nueva:
  escena `gallery` de `scenes` (como la ruleta; `clear_scenes` solo la oculta). Qué foto toca = hora del servidor (`startedAt`
  + intervalo): pasar de foto no escribe nada; «Mostrar esta» mueve `startedAt`; reordenar/editar deja la que se ve. Tarjeta
  sticker con fundido + zoom lento, barrita de progreso y etiqueta «@usuario». Acciones `gallery_visible|settings|items|show`.
- **Chat en pantalla (Palmstreet + TikTok)** (dueño 2026-12-24: transmite en las dos a la vez y quiere que las dos audiencias se
  lean; eligió esto en vez de cuentas bot; `lib/live-overlay/unifiedChat.ts` puro + `unifiedChatServer.ts`; panel
  `components/live-overlay/ChatOverlayPanel.tsx`; overlay `scenes/UnifiedChat.tsx`). **Tiene su propia pestaña «Chat en pantalla»** en En vivo
  (dueño 2026-12-30: «necesito una sección de esto»; antes iba al final de Efectos): Posición · Letra · Comentarios · De TikTok a Palmstreet, con la
  vista previa siempre a un lado. En «En OBS» su renglón trae «Ajustes», que la abre (`openChatPanel`). Si se sale de la zona segura avisa y «Meter a la
  zona segura» lo acomoda (`chatIntoSafeZone`). Comentarios de las dos plataformas en una columna, cada uno con su foto + ícono (palmera lima /
  nota de TikTok). Ajustes = escena `chat` de `scenes` (como ruleta/carrusel; `clear_scenes` solo la oculta): esquina +
  separación (se ARRASTRA en la vista previa o con las flechas; al soltar queda en la esquina del cuadrante de su centro,
  `placeChatBox`; dueño 2026-12-24), ancho, cuántos (2–8), cuánto duran (15/30/60 s o siempre, con la hora del servidor),
  letra libre `fontPx` 12–36 px con atajos Chica/Mediana/Grande/Enorme (la foto crece con ella, `chatSizing`; el `size`
  s/m/l viejo se sigue leyendo), estilo `look` (dueño 2026-12-24: «transparentes como cualquier chat en vivo»): **Transparente**
  (por defecto: sin fondo, letra blanca con contorno, «@usuario mensaje» en un renglón, @ cian TikTok / lima Palmstreet) ·
  **Sombra** (franja oscura medio transparente) · **Burbuja** (la tarjeta blanca de antes), «Las dos / Solo
  TikTok / Solo Palmstreet», ocultar votos (números sueltos) y comandos («!…»; `!cuenta`, `!envio`, `!olvidame` NUNCA salen).
  Mensajes en `LiveOverlayState.chatFeed` (últimos 20, `platform` en cada uno) con UN `UPDATE` atómico que solo toca esa
  columna (`appendLiveOverlayChatItems`); por eso `updateState` ya NO reescribe `chatFeed` salvo que el cambio lo traiga.
  Entran solo con la escena prendida: Palmstreet desde `ingest.ts` (chat de < 2 min, sin sandbox) y TikTok desde
  `/api/live-overlay/tiktok-event` (si no entró nada, no se avisa al overlay). Al terminar el live de TikTok solo se van los
  de TikTok. El chat del dueño en Studio (botón «Chat» de la fila) trae también los comentarios de TikTok desde que empezó el
  live actual de Palmstreet, con su ícono (`GET /api/admin/live-stream`).
- **TikTok → chat de Palmstreet** (dueño 2026-12-24: «que la tienda escriba los comentarios de TikTok», todos con freno;
  `lib/tiktok/relay.ts` + `POST /api/live/stream/relay` + extensión 0.13.0 `ps-relay.js`): interruptor «Pasar los de TikTok a
  Palmstreet» del mismo panel (`relay` en los ajustes de la escena `chat`, aparte de `visible`). En la página del broadcast del
  Seller Hub la extensión pregunta cada ~1.5 s y ESCRIBE Y ENVÍA en el chat del live «🎵 @usuario: texto» desde la cuenta de la
  tienda (varios = un mensaje con « · », máx. 200 letras, se quedan los más nuevos; uno cada 2/4/8 s = «Rápido/Normal/Tranquilo», `relayGapSec`, 2 por
  defecto, para bajarlo si Palmstreet frena a la tienda; solo comentarios de los
  últimos 45 s; nunca votos ni comandos). Cada comentario se aparta UNA vez con una fila `LiveStreamEvent` `platform: "tiktok"`,
  `kind: "relay"`, `externalId: relay:<id>` (`INSERT … ON CONFLICT DO NOTHING RETURNING`; dos pestañas/compus no repiten; se
  borran a los 3 días). Si estás escribiendo en el cuadro no toca nada; si no logra enviar, borra su texto y avisa en la página;
  encuentra el cuadro por su placeholder o lo APRENDE la primera vez que el dueño envía con Enter. El eco (Palmstreet nos
  regresa el mensaje como chat de la tienda) lo quitan `isRelayEcho` en el chat en pantalla y en el chat de Studio; Muse,
  rankings, juegos y cumpleaños ya ignoran a la tienda (`PALMSTREET_SELLER_ID`).
  **Al instante** (dueño 2026-12-24, extensión 0.14.0): el worker de TikTok (`cloudflare-live`, que ya recibe cada comentario)
  se lo empuja a la extensión por un WebSocket `/relay/<token>?exp&sig` (firma HMAC con `LIVE_BROADCAST_SECRET`, la da
  `relayPushUrl()` de `lib/tiktok/relayPush.ts` en el GET de ingest y en la respuesta de `/relay`). El worker repite el
  filtro, el freno y el formato (`relayChat`/`relayFlush`; ajustes del último estado del overlay) y manda cada mensaje a UNA
  sola extensión. Mientras ese socket está abierto, la pestaña NO pregunta a Ohara; si se cae, vuelve a preguntar (lo de
  arriba) hasta reconectar, mandando `pushedUntil` = hora del último mensaje que le llegó por el worker: Ohara solo toma
  comentarios posteriores (no repite lo empujado, que no deja fila `relay`) y el worker tira lo que tenía esperando turno
  al irse la última extensión (eso lo recoge Ohara). Cambiar el filtro/formato = cambiarlo en los dos (`relay.ts` y el worker).
- **Chat junto dentro de la página de Palmstreet** (dueño 2027-01-02: «insertar en esta parte de la página nuestro chat custom donde puedo ver TikTok y la
  palmerita y cambiar el tamaño de la letra… o un modal flotante»; extensión 0.15.0, `integrations/chrome-extension/ps-chat.js`): en la página del live del
  Seller Hub tapa la lista del chat de Palmstreet con los comentarios de las dos plataformas (Todos · Palmstreet · TikTok, letra 12–40, «Flotar» = ventana que
  se mueve y se estira, «Original» = el chat de ellos). Su cuadro para escribir se queda; solo se lee. Datos: `GET /api/live/stream/chat?liveId&after`
  (`lib/live-stream/pluginChat.ts`, llave del plugin; sin el eco de la tienda), cada 1.5 s + aviso `chat_ready` en cuanto Ohara guarda lo de Palmstreet. Va en un
  shadow DOM y nunca cambia lo de ellos; si no encuentra `.host-console-chat-viewport`, sale flotando.
  - **Pestaña «Eventos»** (dueño 2027-01-01: «donaciones, regalos que nos mandan de TikTok, suscriptores nuevos de la palmera»; 0.17.0): propinas (`send_tip`), el aviso
    OFICIAL de suscripción (`seller_subscription_created`; nunca `live_subscribed`), regalos de TikTok, compras (aviso oficial con su orden) y giveaways ganados: los de Palmstreet
    (`giveaway_order_created`) y el nuestro de fichas (`id` negativo; sale ya que terminó de girar en el stream). Van en `events` de la misma ruta, aparte de `items`. Uno
    nuevo mientras ves el chat = número rojo en la pestaña; los de antes de abrir la página no cuentan.
  - **Comentario fijado** (dueño 2027-01-02: «se chinga el chat»; 0.17.2): Palmstreet lo dibuja ENCIMA de su lista, pegado abajo, y tapaba nuestros últimos comentarios. Lo de ellos queda
    debajo del nuestro (`.pagina` en z 11: sobre su fijado y su «Último mensaje», 10; bajo los menús de su cuadro para escribir, 20) y el fijado sale hasta arriba de nuestro chat, con la letra
    elegida, en 2 renglones (tocar = completo). Se lee de su página (`pinned-comment-layer`), no de Ohara. «Quitar» aprieta su propio «Dejar de fijar mensaje», solo si el dueño lo toca.
  - **Plegar el cuadro de OBS** (dueño 2027-01-01: «como acordeón para tener más espacio en mis comentarios»; 0.16.0, `ps-obs.js`): «Ocultar» en `.live-obs-controls`; plegado = un
    renglón con el título y el estado de OBS (en rojo si se desconecta), y el chat crece. Se recuerda. Solo lo esconde con CSS. Desde 0.17.0 también
    esconde su encabezado (`.live-console-header`, 52 px más de chat) y pone «Share LIVE» dentro del cuadro, junto a «Ocultar».
- **Sandbox local** (`lib/live-stream/sandbox.ts`): con `LIVE_SANDBOX=1` en `.env.local` y SOLO en
  `next dev`, el live actual es `sandbox-local` y el overlay usa el token `<LIVE_OVERLAY_TOKEN>-sandbox`:
  el stream real no se toca. En el Live Desk (pestañas Duelo y Órdenes) aparece "Fila de prueba" para
  crear compras falsas, simular chat (números del duelo) y borrarlas (`/api/admin/live-sandbox`).
- **Repeticiones** (`lib/live-stream/recordings.ts` + `recordingTime.ts` puro; modelo `LiveStreamRecording`):
  Palmstreet guarda el video ~71 días como HLS público (`media.palmstreet.com/live/recordings/v2/<día>/<liveId>/<hash>_<liveId>.m3u8`,
  el hash NO se puede derivar). La extensión 0.5.0 lo lee del Seller Hub (`playback_url` de
  `/live/liveshows/{id}/summary/v2`; repasa lives pasados cada 6 h) → ingest `{ recordings }` (no toca
  `LiveStreamLive`). Los segmentos (~16 s) se llaman con su hora real UTC → `anchors` [[horaReal, seg. del video]]
  por tramo → `videoSecondAt`. El sobre se abre ANTES de despachar la orden: ventana = despacho anterior →
  `lastOpenedAt` + 15 s (desde 1 min antes del despacho, `OPEN_BEFORE_MS`; dueño 2026-12-17; `orderWindow`). El clip es SIEMPRE el del despacho (el dueño no
  quiere el de la compra; sin despachar = sin clip). UI: detalle de la orden («Ver el clip del despacho»,
  `RecordingPlayer` con hls.js) y Live Assistant → Lives → Repetición (`RecordingDrawer`: video, órdenes,
  pegar link a mano). Bajar: `npm run live:video -- --live=<id> [--clips]` (ffmpeg, mp4 sin recomprimir).
  **Respaldo en R2** (`lib/live-stream/recordingArchive.ts`, cron `/api/cron/live-recordings` cada 5 min, ~4 min
  por corrida, retoma con `archivedSegments` + candado `archiveLockUntil`): 30 min después del live copia los `.ts`
  TAL CUAL + `index.m3u8` a `live-archive/<liveId>-<aleatorio>/` del bucket (≈2 GB/live, ~US$0.03/mes). Privado: el
  Worker público no sirve .ts/.m3u8; se reproduce con `/api/live/recording/<liveId>?exp&sig` (HMAC con
  NEXTAUTH_SECRET, 24 h) que arma el playlist con links prefirmados de R2 (el bucket ya tiene CORS GET para
  www/oharatcg.com; en localhost el navegador no lo deja reproducir). Respaldada → `playUrl` siempre del respaldo,
  aunque Palmstreet ya la haya borrado. `live:video` también baja del respaldo.
  **Descargas sin comandos** (`lib/live-stream/recordingDownload.ts`, `POST /api/admin/live-recordings/download`):
  ffmpeg-static en el servidor copia el tramo (sin recomprimir) a un mp4 NORMAL (QuickTime/iPhone/editores; el fMP4
  de mux.js NO lo abre AVFoundation), lo guarda en `live-downloads/<liveId>-<hmac>/<from>-<to>.mp4` (se reutiliza) y
  regresa un link prefirmado con `attachment`. Máx. 25 min por archivo (/tmp ~512 MB): el live completo va en partes
  de 20 min (`PART_SEC`). El binario entra por `outputFileTracingIncludes` en next.config.mjs.
- **Historial de lives** (`/studio/historial`, `LivesTab` + `view=lives` de `/api/admin/live-assistant`): TODOS los lives
  desde el primero (18 nov), juntando los que tienen chat con los que solo tienen repetición (`LiveStreamRecording`; los de
  antes del 5 dic no tienen chat). Por mes, con números arriba (lives, horas de video, respaldados en R2, vendido), filtro
  Todos · Con chat · Solo video, y en cada live: horario oficial de Palmstreet, órdenes y $ (resumen de Palmstreet o, sin él,
  el export de órdenes en la ventana del live: −10 min / +30 min), compradores, propinas, «N sin enviar» y «Revisar».
- **Revisar live** (`/studio/historial/<liveId>`, `components/live-assistant/LiveReviewClient.tsx`, `GET /api/admin/live-review`
  → `lib/live-stream/liveReview.ts`; dueño 2026-12-17: «revisar un paquete si algo falló» + «ver el chat mientras va el
  video»): números (vendido, órdenes, compradores, sin enviar, chat, propinas), video del respaldo + mapa de actividad
  (barras = chat por minuto, puntos = compras; clic = saltar) y 3 pestañas: **Chat en vivo** (chat + tu voz + Ohara chan +
  compras AL RITMO del video: el chat va a la hora en que llegó, la voz a `payload.spokenAt`; buscar en todo el chat),
  **Órdenes** (segundo de la compra, despacho, apertura del sobre + clip, Mystery con sus cartas, empacada/enviada + guía,
  canceladas; lives sin órdenes nuestras = las del export) y **Resumen** (lo de Muse + los que más compraron/hablaron).
- Panel: `/studio/en-vivo/stream` (minimalista: Compras · Chat · Encuestas · Envíos; depurar en el menú ⋯). Compras = tarjeta
  «Ahora» (Despachar grande, Deshacer, vista del overlay) + lista con ⋯ por orden (rechazar, regresar, VIP, nota); VIPs en
  cajón. Los avisos Turno/Prepárate/Hit ya NO tienen botón (el dueño no los usa; siguen en el teclado). Un live sin latido
  por 2 h cuenta como terminado (sin aviso rojo). El mismo `OrdersTab` va en el Live Desk.
- Para una idea nueva (comandos de chat, disparar escenas del overlay…) agrega
  otro procesador en `ingest.ts` sobre los mismos eventos.

---

## 🎁 Mystery packs (live 24/7 de Ohara chan, `/studio/mystery`)

Cada compra del producto del pool saca 1 carta REAL al azar (sin repetir) y el overlay la revela sola.

- Modelos: `MysteryPool` (nombre, `productMatch` = texto que trae el producto de Palmstreet, `priceMxn`,
  `DRAFT|ACTIVE|CLOSED`, solo uno activo; cuenta desde `activatedAt`), `MysteryPoolCard` (una fila por copia
  física, `UNVERIFIED|AVAILABLE|DRAWN`, valor a mano opcional, `listCardId` = su lugar en la carpeta) y `MysteryDraw`
  (el registro: orden + sobre, copia de la carta, valor, `tier`, `revealAt`, `returnedAt`, `packedAt`). Único `(orderId, packIndex)`.
- `lib/live-stream/mystery.ts`: `drawMysteryForOrders` corre después de cada lote en `ingest.ts` (órdenes nuevas o
  recuperadas): bloquea el pool (`FOR UPDATE`), elige con `crypto.randomInt`, `quantity` sobres = `quantity` cartas;
  pool vacío → sorteo "sin carta" (reembolso). Cada sobre recibe su `revealAt` en fila (11 s + 1.2 s; 4 s de margen)
  y la orden pasa a `OPENED` sola con las cartas en la nota. Valor = a mano o Market Price × USD/MXN;
  `tier` hit (≥3× el sobre o SEC/SP/manga sin precio) / good (≥ el sobre o alterna) / normal.
- Overlay: `getOverlayMystery` pega `state.mystery` al leer (`board` si `showBoard`, `reveals` en curso o por venir).
  `components/live-overlay/scenes/MysteryReveal.tsx`: escena (15.8 s sin videos) DENTRO de la zona segura (letrero «@x abre su
  mystery pack» ABAJO, dueño 2026-12-19; carta a la izquierda y la info a la derecha, arriba; sobre que tiembla →
  estalla → la carta gira → sello/rayos/confeti según tier, nombre, CÓDIGO grande, "Vale ≈ $X MXN" SIEMPRE, y «📸 ¡Toma captura!»
  1.4 s después: con videos la carta se queda 4 s, `MYSTERY_MIN_AFTER_MS`, dueño 2026-12-15). Entre sobres hay 1 s de respiro (`MYSTERY_GAP_MS`, dueño 2026-12-15). Un solo
  reloj con retraso negativo fijado al montar: recargar retoma en el mismo punto. Mientras revela, el HUD de la zona
  segura se oculta. Cada sobre sale UNA sola vez (el dueño no quiere repeticiones: parecen otra venta). `MysteryBoardStrip` = "quedan N · 🔥 hits dentro".
- **Compras de prueba (también en producción)**: `/studio/mystery` → pestaña **Overlay** (`MysteryTestLab.tsx`): vista previa
  del overlay en iframe (`getLiveOverlayPreviewToken()` = `<LIVE_OVERLAY_TOKEN>-sandbox`, válido siempre; lienzo 710×1265) +
  «1 sobre» / «3 sobres» / «Ráfaga» (5 compras) eligiendo qué sale (al azar, normal, buena, hit, producto del pool, agotado), o
  **«Elegir carta»** (dueño 2026-12-19): cuadrícula de las cartas del pool (hits → buenas → normales, buscador) y tocar una = 1
  sobre de prueba con ESA carta y la animación de su nivel real (`test_buy` con `card: { code, name, alternateArt }`). `op: test_buy |
  test_clear`, `GET ?tests=1` (`createMysteryTestPurchases`): sorteos con `liveId: sandbox-local`, `platform: "test"`,
  `orderId` NEGATIVO (sin orden) y `poolCardId` null (cartas del pool copiadas, o del catálogo si está vacío): no tocan
  pool, carpeta, Ventas, Resultados, Empaque ni salud; se borran solas a los 10 min. «También en OBS» = `platform:
  "test-obs"`: el overlay de OBS también la pinta (`overlayScope`), detrás de lo real (rechaza si hay sobres reales en
  fila o si hay un live al aire: parecería que esa carta salió de verdad). La vista previa enseña los videos aunque la capa esté apagada en OBS. Cada prueba le avisa a la vista previa por su
  canal (`pushOverlayState(previewToken)`): con el WebSocket conectado el sondeo es cada 15 s y, sin aviso, el video de venta
  arrancaba a la mitad para alcanzar su hora.
- Sandbox local: Live Desk → Fila de prueba → «Mystery» (usa el `productMatch` del pool activo; saca cartas de verdad y
  «Borrar todas» las regresa). Las órdenes `sandbox-local` solo se sortean en local y solo las ve el overlay de prueba.
- Admin (`components/mystery/MysteryAdminClient.tsx`): arriba siempre el pool elegido (selector), el interruptor
  «Vendiendo / Pausado», ⚙️ Ajustes (panel: datos del pool, regresar a la carpeta / cerrar / borrar), barra de progreso, números clave y
  avisos de una línea que se resuelven ahí (p. ej. «Sí las tengo»). Salud = puntos del encabezado (tocar = detalle).
  Pestañas en el orden de trabajo (`?tab=`, al abrir se elige sola; el botón «Empaque» de la barra lleva a Pedidos → Empaque
  `?channel=mystery`, dueño 2026-12-17: un solo lugar para empacar; `?tab=empaque` redirige): Agregar (carpeta | catálogo | **Sobres y productos**:
  premio que no es carta —sobre sellado OP13, EB05…— con nombre, código (OPCIONAL desde 2026-12-19: sin él no se pinta el
  recuadro del código), imagen por link, valor MXN (OPCIONAL desde 2026-12-20: sin valor no sale «Vale ≈ $» en el overlay
  ni en /mystery y cuenta como normal) y cantidad; `op: add_product`
  → `addMysteryProduct`: filas sin `cardId` ni carpeta, `rarity = MYSTERY_PRODUCT_RARITY` ("Sellado"), entran `AVAILABLE`, sin
  avisos de repetidas; overlay, carrusel y /mystery pintan su imagen completa (`object-contain`); `?folder=…#armar`) ·
  Cartas (filtros, «La tengo») · **Overlay** (TODO lo de pantalla, decisión del dueño 2026-12-15: vista previa + compras de
  prueba, interruptores En OBS —videos, «quedan N», carrusel— y los videos de Ohara chan; `?tab=videos|probar` llegan aquí) · Ventas (buscador). Crear pool, buscar cartas (código/nombre, idioma), copias ±1, valor a mano, activar/pausar/cerrar, registro
  con «Devolver al pool» (cancelaciones). Un pool con sorteos no se borra (se cierra). Cada carta dice a quién le salió;
  cada fila del registro se abre con TODO de la compra (comprador e id, orden, pago/estado en Palmstreet, horas, si OBS
  la mostró) y dónde está la carta en la carpeta: reservas `reserved:mystery-<poolId>` (ver Venta en carpetas).
- **Candados contra cartas que no existen** (se vendió dos veces una Mr.2 que la carpeta tenía en 2 filas y en físico era 1):
  - Desde la carpeta entra `AVAILABLE` (la carpeta es el inventario). Solo queda `UNVERIFIED` si la misma carta queda 2+
    veces en el pool (lo de Mr.2) o se agrega desde el catálogo: no sale en sorteos y el pool NO se activa (409) hasta
    confirmarla («La tengo» en la carta o «Sí las tengo» en el aviso = `verify`). Ya no hay pestaña de revisión (decisión
    del dueño 2026-12-14).
  - **Catálogo ≠ carpeta** (2026-12-18: Yamato ST09-012 se vendió dos veces; la carpeta tenía 1, entró otra del catálogo
    y se le dio «La tengo»): `catalogCopyBlocked` rechaza (409) agregar o confirmar desde el catálogo una carta que está
    sin vender en la carpeta con la que se armó el pool; cada copia entra desde su lugar. Pool sin carpeta = no aplica.
  - Avisos: `same_card` (misma carta 2+ veces = REPETIDA), `same_code` (mismo código, otra versión), `same_name` (mismo
    personaje: dos Kaido alternos). Se confirman copia por copia.
  - «Armar desde la carpeta» (`add_from_list`, `listFolderCardsForMystery` = toda la carpeta): cada fila = 1 copia física
    con su lugar; bloquea las filas (`FOR UPDATE`), rechaza vendidas/faltantes/apartadas/ya en un pool/cantidad ≠ 1 y la
    aparta como reserva del pool. Quitar la copia libera la reserva. Avisa «N lugares con esta carta: ¿de verdad tienes N?».
  - Empaque: en Studio → Pedidos (carta por carta con su lugar en la carpeta, `MysteryDraw.packedAt`).
- **La carpeta es el inventario físico** (conectada al pool por `MysteryPoolCard.listCardId` + la reserva):
  - Sale en un sobre → `markFolderSold`: la reserva pasa a `PAID` («Mystery: le salió a @x») y la fila queda `isSold`
    (precio = el de la reserva). Sobre devuelto/cancelado → `unmarkFolderSold` (vuelve reservada). El sandbox no la toca.
  - El sorteo salta copias cuya fila el dueño marcó vendida o faltante a mano.
  - Pool pausado/cerrado → «Regresar a la carpeta» (`release_left`): lo que no salió deja el pool y queda libre.
  - Armador (`components/mystery/MysteryAdminClient.tsx` `FolderAdd`, `lib/mystery/builder.ts` puro): elegir carpeta
    (`GET ?folders=1`), filtros (texto, páginas, valor, nivel, solo libres/elegidas, orden), elegir una por una o «todas las
    libres de la vista», cuenta en vivo (valor vs lo que entra, ganas/pierdes, promedio, hits/buenas/normales, repetidas) y
    «Armar automático» (sobres + valor total + hits + tope del premio mayor → propone; se ajusta a mano).
  - En la carpeta (`/lists/[id]`, dueño ADMIN): botón «Armar Mystery» → `/studio/mystery?folder=<id>#armar`.
- **Resultados públicos** `/mystery` (`lib/live-stream/mysteryResults.ts`, `GET /api/mystery/results?pool=`,
  `components/mystery/public/MysteryResultsClient.tsx`): qué le tocó a cada quien, valor de cada carta, total por comprador
  (+ganancia vs lo pagado), mejores hits, buscador (`?q=` usuario/carta/código, link para compartir) y selector de pools
  (por defecto el último que se activó; los pools se quedan registrados). Un sobre sale ahí solo cuando su carta YA salió
  en el overlay (`revealAt + cardMs`): nunca adelanta un revelado. Sin devueltos, sin "sin carta", sin sandbox. Solo
  usuario, avatar, carta y valor (nada de órdenes, pagos ni contacto); `noindex`. Se actualiza cada 15 s mientras vende.
- **Se acaba solo**: al sacar la última carta el pool pasa a `DRAFT` con `soldOutAt`; sigue recibiendo compras
  (`receivingMysteryPool`) como sorteos "sin carta" (video `soldOut`, reembolso) hasta que el dueño le mueva. Si regresa
  una carta, se reactiva solo. Pausado A MANO o cerrado = el sistema no decide: esas compras salen en el panel de salud
  («compras sin sorteo»); al reactivar salen solas (`activatedAt` es la PRIMERA activación) o se marcan «Ignorar»
  (`dismiss_order` → sorteo sin carta `returnReason: "ignorada"`).
- **Stock de Palmstreet** (`lib/live-stream/productStock.ts`, modelo `PlatformProductStock`): la extensión 0.6.0 lee
  cada ~3 min, en cualquier página del portal, la lista de Listings (`POST shop/product_groups/seller_index`, públicos
  y privados; mismo `product_id` que las compras) → ingest `{ stock }` (solo id, nombre, cantidad, disponibilidad,
  precio). `getMysteryStockCheck` (panel de salud) compara la suma de los productos cuyo nombre contiene `productMatch`
  contra las cartas del pool + las que salieron después de la lectura: `over` (rojo: venderían sobres sin carta),
  `under`, `no_match`, `no_data`; lectura de >15 min = vieja. `set_quantity` del aviso de compra NO sirve (va a saltos).
- **Regreso automático**: tras cada lote de `orders` en `ingest.ts`, `returnVoidedMysteryDraws()` regresa al pool las
  cartas de órdenes canceladas/reembolsadas en Palmstreet (`isPlatformVoided`; `returnReason` cancelada | reembolsada |
  manual). Los "sin carta" pendientes de reembolso salen en un aviso del admin.
- **Carrusel** «Puedes ganar» (`showShowcase` del pool; `MysteryShowcase` en `scenes/MysteryExtras.tsx`): banda infinita
  con TODAS las cartas distintas del pool (hits primero), cada una gira de vez en cuando; resta su alto al escenario.
  El dueño no quiere que se quiten: las que ya salieron (`left` 0) siguen, en gris con «Ya salió».
- **Videos de Ohara chan** (sin voz, sin modelo en vivo; `MysterySettings` id=1, `videosEnabled` + `videos` JSON
  `{ url, durationMs, tearAtMs }`): **reposos al azar** `idles[]` (hasta 40 clips cortos de la misma pose base; `IdleRotation`
  en `scenes/MysteryExtras.tsx`: 2 `<video>` que se pasan la estafeta con fundido de 160 ms, bolsa barajada sin repetir el
  último, vigilante = duración + 2 s; tapado por venta/apertura se pausa y al volver arranca uno nuevo desde el cuadro 0;
  admin: «Subir reposos», varios a la vez, `op: idle_clip`; **ritmo** (dueño 2026-12-15): al acabar una acción se congela
  en la pose neutral 0.12 s antes del final —hay clips de IA que terminan en negro— y descansa 1 s; NUNCA empieza una acción
  que no alcance a terminar antes de la siguiente compra (`nextRevealAt`): espera neutral; el servidor agenda cada compra con
  `mysteryLeadMs` = acción más larga + 1.2 s (~6.3 s) para que la que iba a la mitad termine: la venta entra siempre desde neutral;
  después de cada apertura descansa en neutral antes de seguir); `idle` único = respaldo (video o imagen fija), `sale` en cada sobre (va al estante), `opening` cada sobre (`tearAtMs` = segundo en que se rompe; NINGÚN reposo puede mostrar un sobre: el 14 y el 17 de Ohara chan se quitaron por eso), `hit|good|normal` cuando sale la carta, `soldOut`.
  **Ciclo completo por sobre** (decisión del dueño 2026-12-15): CADA sobre lleva venta → apertura → carta 4 s (la apertura se queda
  CONGELADA en su último cuadro mientras se ve la carta; luego vuelven los reposos) o la reacción entera si hay video de reacción, haya fila o no; nada se corta ni se salta (una compra de 3 sobres = 3 ciclos completos, uno por uno).
  **Tiempos por sobre** (`mysteryTiming`, fijados al sortear en `MysteryDraw.introMs/cardMs/durationMs`): venta hasta
  `introMs` → apertura → la carta sale 1.1 s después de romperse (`cardMs`) → carta 4 s / reacción (máx. 60 s el sobre). La fila
  (`nextRevealSlot`, repeticiones, `compactRevealQueue`) usa la duración de cada sobre. Sin videos = los 11 s de siempre.
  `mysteryVideoAt` decide (puro); `MysteryVideoLayer` los pinta a pantalla completa DETRÁS del HUD (`isolate` + `z-[-1]`),
  precargados, con fundido de 350 ms entre videos (un video que termina antes se queda en su último cuadro). Con video de
  apertura la escena no dibuja el sobre animado. El admin mide la duración en el navegador al subir/pegar (y la de los viejos
  sola). Formato: MP4 H.264 8 bits 1080×1920 (HEVC puede no reproducirse en OBS); SOLO venta y apertura llevan audio (decisión del dueño 2026-12-15; en OBS «Controlar audio vía OBS»), los reposos van sin pista de audio. Se suben en Admin → Videos (R2;
  en localhost no sube por CORS: pegar link). Taparían la cámara: apagarlos en un live normal.
- **Franja arriba (live normal)** (dueño 2026-12-18; `MysteryLayout` en `lib/live-overlay/mystery.ts`, guardada en
  `MysterySettings.videos.layout` sin columna nueva; `op: layout`; /studio/mystery → Overlay → «Dónde sale en OBS»):
  `full` = como el 24/7; `band` = TODO Mystery (videos de Ohara chan + escena del sobre escalada y centrada, confeti
  incluido) en una franja de arriba (`top`/`height` en % del lienzo; por defecto 1/3 justo bajo la barra de Palmstreet,
  19 %) y abajo la cámara. Video `wide` (recortado, `focus` = qué parte) o `window` (completo, chico). `onlyOnSale` = la
  franja solo se ve mientras se abre un sobre. Los videos siguen necesitando «Videos de Ohara chan» prendido.
- **Live 24/7 sin nadie (robustez)**:
  - Reloj: el overlay usa la hora del servidor (`serverNow` en `/api/live-overlay/state`, `lib/live-overlay/clock.ts`);
    una compu de OBS con el reloj mal no se salta revelados.
  - Revelado visto: el overlay de OBS (página de arriba, no iframe) confirma al salir la carta
    (`POST /api/live-overlay/mystery-shown` → `MysteryDraw.shownAt`). Su sondeo lleva `main=1`: deja latido
    (`LiveOverlayState.mainSeenAt`). Lo que OBS nunca confirmó NO se repite (antes se reponía y parecía que la carta se
    vendió dos veces): sale en el panel de salud para avisarle al comprador. Fila con candado (`pg_advisory_xact_lock`), y
    `compactRevealQueue` recorre la fila cuando se devuelven sobres que no habían salido (sin minutos muertos).
  - Sorteo: barre TODAS las órdenes de 7 días (sin tope de N), 60 por corrida; también con cada lista de órdenes y
    con el cron `/api/cron/mystery` (cada minuto: sorteos pendientes + devoluciones). Hasta 100 sobres por orden.
    Devolver y quitar cartas toman el candado del pool (una carta nunca queda con dos dueños).
  - Imagen o video que no carga: nombre de la carta / inicial / se oculta el video (nunca ícono roto ni pantalla negra).
  - Panel de salud en `/studio/mystery` (`getMysteryHealth`): extensión y OBS vivos, compras sin sorteo, revelados
    que nadie vio.

---

## 🧾 Centro de ventas (`/studio/pedidos`)

Todo lo vendido en un lugar, por comprador (o por fecha), con dos pasos: **Empacado** y **Enviado** (decisión del dueño:
nada de "Entregado"). **Solo Mystery y Carpeta se empacan aquí** (dueño 2026-12-17, `lib/sales/packing.ts`): lo del stream
se vende y prepara por fuera en el live. La pestaña **Empaque** (`/studio/pedidos`, `components/sales/PackingClient.tsx`,
`GET /api/admin/sales?packing=1`) es SOLO el control de empacado de Mystery y Carpeta (pestañas «Por empacar» y «Empacadas
sin enviar»; lo enviado lo marca J&T al imprimir la guía y sale de aquí, nada se marca dos veces; lo que se mueve se queda
a la vista y en su lugar hasta recargar): por comprador, separado en un
bloque **Mystery** y uno **Carpeta**, cada uno con su botón («Empacar Mystery» / «Empacar Carpeta»; ya empacado =
«Regresar»), cada carta con su lugar en la carpeta. Mystery va **carta por carta** (una compra de 10 sobres = 10 filas,
cada una con su estado; llave `draw:<MysteryDraw.id>` que solo acepta `op: pack`, precio repartido entre los sobres). Siempre se puede corregir (dueño 2026-12-17): el estado de cada venta
es un botón Pendiente ⇄ Empacada y tras cada cambio sale «Deshacer» 10 s. Sin stream, sin guías ni envíos (eso es
Generar guía / Envíos J&T).
**«Por comprador» | «Por carta»** (dueño 2026-12-18; `?view=cartas`): «Por carta» es TODO lo pendiente en una sola lista
(cada carta con su comprador, lugar y estado), ordenada como la colección (`getPrefixIndex`: OP → EB → ST → P → PRB; código con
números rellenos) y los premios que no son carta (`SaleItem.product` = sorteo con rareza «Sellado») al final, bajo «Productos».
`SalesClient` sigue para la ficha del cliente (solo lectura).

- `lib/sales/center.ts` (`loadSales`): junta **stream** (LiveStreamOrder de Palmstreet que no es Mystery; sin rechazadas,
  canceladas/reembolsadas ni `sandbox-local`), **mystery** (orden con MysteryDraw: una venta por orden con sus cartas; sin
  devueltas) y **folder** (UserListClaim `PAID`, sin reservas `reserved:`; pesos del link de Mercado Pago si lo hubo).
- Estado: `SaleFulfillment` (`saleKey` = `stream:<orderId>` | `mystery:<orderId>` | `folder:<claimId>`: `packedAt`, `shippedAt`,
  `trackingNumber`). El empacado de Mystery es `MysteryDraw.packedAt` (solo se marca aquí; el botón Empaque de /studio/mystery trae aquí).
- Compradores = Clientes (ver abajo): cada venta trae su cuenta (`sourceBuyerKey`) y se agrupa por `c:<customerId>`.
  Se unen A MANO («Es la misma persona» = `mergeCustomers`; «Separar» = `splitIdentity`). Mismo nombre en otro canal =
  solo sugerencia con botón «Unir». `SaleBuyerAlias` es obsoleta (el backfill la convierte).
- API `app/api/admin/sales` (GET `?days=30|90|365|all`, trae `presets` de J&T; POST `op: pack | ship | merge | unmerge |
  guide | tracking`). Cada comprador trae `shipping` (ver Ohara Studio → Pedidos).
- UI `components/sales/SalesClient.tsx`: números (por empacar / por enviar / vendido), filtros de etapa y canal, buscador
  (comprador, carta, producto, guía), tarjeta por comprador (✓ por venta, «Empacar», «Marcar enviado» + guía opcional) y
  ⋯ → «Marcar enviadas las de antes de…» (arranque: lo viejo ya se mandó).

---

## 👥 Clientes (`/studio/clientes`)

Una persona = un `Customer` con varias `CustomerIdentity` (`key` única): `ps:<viewerKeyOf>` (Palmstreet: userId o
`name:<usuario>`), `u:<User.id>` (carpeta con cuenta), `g:<guestKey sha256>` (invitado de carpeta), `tt:<userId>` (TikTok LIVE: comentó o regaló). Todo lo que lee
de aquí ve a la persona completa: unir o hacer VIP afecta a toda la app.

- `lib/customers/index.ts`: `ensureCustomers` (crea al cliente la primera vez que ve la cuenta; Ventas lo llama en
  cada carga), `mergeCustomers` (mueve las cuentas; el viejo queda con `mergedIntoId`), `splitIdentity`,
  `siblingKeys`, `resolveCustomerRef` (id o cuenta → cliente), `unifyPalmstreetNames` (única unión automática:
  `ps:name:x` + `ps:<id>` del mismo usuario de Palmstreet). Backfill idempotente: `npm run customers:backfill [-- --dry]`.
- **Quién es quién aunque cambie de nombre** (dueño 2026-12-26: «necesitamos tener blindado este tema»; `lib/customers/palmstreetNames.ts`): lo que
  nunca cambia es el id de su cuenta (`ps:<userId>`); el @ es solo cómo se llama hoy (Palmstreet crea nombres tipo «card_lucky_grove_01» y la gente
  luego pone el suyo).
  - **Al instante** `registerPalmstreetPeople`, con cada lote de `ingest.ts`: quien escribe o compra por primera vez ya es cliente; quien escribe,
    compra o solo ENTRA con otro nombre cambia en su cuenta, su cliente (si no lo puso el dueño a mano), sus fichas y `LiveViewer` (el viejo queda
    en `aliases`). Quien solo entra y no conocíamos NO se crea. Un aviso de hace > 10 min no renombra.
  - **De respaldo** `syncPalmstreetNames`: el último nombre POR HORA entre chat, entradas, compras y la lista de envíos. Corre cada minuto con live y
    al leer los envíos (también sin live). Junta las fichas `ps:name:x` con su cuenta solo si ese nombre ha sido de UNA cuenta.
- **Buscar a una persona = `searchPeople`** (`lib/customers/search.ts`, `GET /api/admin/customers?mode=find&q=`; en pantalla `useFindPeople` +
  `ensurePerson` + `personHint` de `components/customers/useFindPeople.ts`): directo en la base con cada letra y se repite sola cada 2.5 s, nada de listas
  guardadas. Encuentra por el @ de hoy, por los de antes («Antes @x»), por el nombre de la ficha o cuenta web, y a quien solo ha entrado al live (su
  ficha se crea al elegirlo). Ignora mayúsculas, acentos, `_`, puntos y espacios. Lo usan el buscador de etiquetas del live, las fichas y tandas de
  los juegos, Dar/quitar Berries y «Vendida a…». Un buscador nuevo de personas en Studio = este.
- Conectado: **Ventas** agrupa por cliente; **VIP** (`getVipMatcher`) también vale para las otras cuentas de Palmstreet
  del cliente; **Envíos** (`addressesFor`) usa la dirección de cualquiera de sus cuentas.
- **Lista** (`listCustomers` → `GET /api/admin/customers` = `{ customers, vips }`): también crea el cliente de cada
  `LiveViewer` (quien solo platica tiene ficha). Filtros Todos · Compraron · Por enviar · VIP · En el chat · Con notas ·
  !olvidame (`?filter=`), orden (recientes, gastado, mensajes, lives, nuevos) y el resumen de Muse en cada fila.
  El buscador de la lista encuentra por CUALQUIER dato (`findIn`): @ de hoy o de antes, a nombre de quién recibe, teléfono, dirección,
  C.P. o correo, como suena (Carvajal = Carbajal) y dice por qué salió («Recibe como …»); si nadie coincide, los que se parecen por una
  letra. También enseña cuentas web sin ficha.
- **¿Misma persona?** (dueño 2026-12-27: «a veces hacen cuentas múltiples… no usamos toda la info»; `lib/customers/matching.ts` puro +
  `facts.ts` servidor): compara TODO lo que tenemos (Palmstreet, la dirección que nos dio, la que anotaste, la de antes, el export, cuenta
  web, @ de antes, contacto de carpetas). Correo o teléfono igual = 3 · dirección (mismo C.P. + número + calle aunque la escriban distinto;
  otro departamento = vecinos, no cuenta) = 2 · nombre = 2 (1 si solo son dos palabras y viven en otro lado) · usuario igual = 2, casi
  igual = 1. Desde 2 sale: Por revisar · 3 Probable · 4+ Casi seguro. Incluye cuentas web sin ficha (id negativo; la ficha se crea al
  unir). Nunca se une solo: «Comparar» enseña los datos lado a lado y avisa si la cuenta web va a ver lo de la otra. «No son la misma» =
  `CustomerNotSame` (por CUENTA, para siempre, con «Deshacer»). La ficha avisa «Puede tener otra cuenta» (`?twins=1`) → Clientes
  `?misma=<id>`; el cajón de unir (`MergeDrawer`) usa las mismas reglas.
- **Ficha** `lib/customers/profile.ts` + `app/api/admin/customers/[ref]` (GET; POST `op: notes | rename | merge | split | vip
  | muse`). `/studio/clientes/<id o cuenta>`: con una cuenta (`ps:…`, `?name=`) crea el cliente y salta a su id. Pestañas
  Compras, Chat, Muse y Envío. **La ficha es SOLO informativa** (decisión del dueño 2026-12-15): Compras = `CustomerSales`
  `readOnly` (estado empacada/enviada, sin botones) y Envío = la dirección con la que sale la guía (`guideAddress`, Palmstreet
  manda) + sus guías (sin las canceladas). Empacar, enviar, links y direcciones se hacen en Pedidos: links «Ver en Envíos
  J&T» / «Ver en Direcciones» con `?q=<usuario>` (el tablero abre en la etapa donde está).
  - Muse (antes Muse → Comunidad): perfil, **tus notas para Muse** (`LiveViewer.ownerNotes` de su cuenta con más mensajes),
    lore, lo que recibe Muse, «Rehacer perfil» y «Olvidar» (= `!olvidame` en TODAS sus cuentas). `op: muse`
    (`updateCustomerMuse`). Las **notas privadas** (`Customer.ownerNotes`) NUNCA le llegan a Muse.
- **Cumpleaños** (dueño 2026-12-18; `lib/customers/birthday.ts` puro + `birthdays.ts`; `Customer.birthMonth/birthDay/
  birthdaySource/birthdayText/birthdayAt`): SOLO día y mes (el año nunca). Llega solo del chat (`ingest.ts` →
  `saveBirthdaysFromChat`): «mi cumpleaños es el 18 de diciembre», «cumplo el 3 de mayo», «my birthday is…», dd/mm, o «hoy
  es mi cumple» / «tío es mi cumple» (= día del mensaje en México). Se ignoran: de otra persona («el cumple de mi hijo»,
  «Soy X, mi cumpleaños…»), aniversarios («cumplo 3 meses comprando»), dos fechas distintas y fechas imposibles. Del chat
  manda lo último; lo que pone el dueño en la ficha (tarjeta 🎂, `op: birthday`, se guarda al elegir) manda sobre el chat.
  Al unir clientes se queda el del dueño o el más reciente. Backfill: `npm run customers:birthdays [-- --dry]`. Muse:
  `quien_es` («🎂 Cumpleaños: …» / «¡HOY es su cumpleaños!») e «Ideas para ti» («🎉 HOY es su CUMPLEAÑOS: @x», «Cumple
  pronto»); el cumpleaños ya no va en «NO tocar» del perfil (se filtra en `normalizeViewerProfile`).
- **Regalos y donaciones** (dueño 2027-01-01; `lib/customers/support.ts`): propinas de Palmstreet (pesos) y regalos de TikTok (monedas; nunca se suman ni se convierten), de todas sus cuentas
  unidas. Salen de los eventos del live ya guardados (sin tabla nueva). Lista: columna «Donó», filtro «Donaron» y orden «Más donado»; ficha: pestaña «Donaciones». No son compras: no cuentan en
  «Gastado», Berries ni ranking.
- **Un solo lugar**: `components/customers/VipDrawer.tsx` (lista de VIPs: agregar/quitar, cada uno abre su ficha; en Clientes
  y en el live con «Probar anuncio») y `components/customers/MergeDrawer.tsx` («Es la misma persona que…», en la ficha y en
  Pedidos; busca entre TODOS los clientes). La corona de la ficha y la de una orden siguen como atajo.
- Links a la ficha (`lib/customers/links.ts`): Ventas, detalle de orden, ⋯ de la orden en Compras, VIPs,
  Envíos y el panel del dueño de la carpeta. Muse nunca recibe datos de aquí (contacto, dirección, pagos).

---

## 📦 Envíos y guías J&T (`/envio`, Live Desk → Envíos)

Los compradores del stream dejan su dirección en Ohara y el panel arma la guía de J&T sin teclear.

- Modelos: `ShippingAddress` (una por comprador: `platform + buyerKey`, `viewerKeyOf`), `ShippingLink`
  (solo sha256 del token), `Shipment` (guía: órdenes, dirección/paquete congelados, `opened|created|cancelled`,
  rastreo a mano) y `ShippingSettings` (id=1: valores por defecto de J&T y paquetes: sobre/caja chica/mediana).
- `lib/shipping/`: `address.ts` (validación, límites de J&T, `jtPayload`), `postal.ts` (CP → estado + colonias:
  catálogo de Correos `PostalSettlement`, zippopotam.us de respaldo), `colonia.ts` (`matchColonia`, puro), `merge.ts`
  (`palmstreetAddress`, `palmstreetFirst`), `links.ts`, `shipments.ts` (`shippingOverview`, `prepareGuide`), `rateLimit.ts`.
- Cómo llega la dirección: **link personal** `/envio/<token>` (`PersonalEnvio.tsx`, 7 días; uno nuevo anula
  los anteriores; se cuentan aperturas `openCount`) o **formulario abierto** `/envio` (el que se anuncia en el
  live / WhatsApp). **Sin código** (decisión del dueño 2026-12-14): pide SOLO lo que Palmstreet no da (`mode:
  "extras"`: usuario, quién recibe, teléfono, **correo** (obligatorio desde 2026-12-15; J&T no lo pide, lo queremos nosotros), C.P. + colonia de la lista, **calle y número** (desde 2026-12-15), interior/referencias opcionales) y `submitOpen` lo guarda al instante a
  nombre de ese usuario (`resolveBuyer`: snapshot o sus órdenes) juntándolo con su `PlatformShippingSnapshot`
  (`applyExtras`: Palmstreet manda; su calle/nombre solo llenan si allá faltan). Sin NADA nuestro (ni Palmstreet ni
  guardada): con eso ya es dirección completa (estado y ciudad del C.P., `saveExtrasAlone`) en `pendingReview` (el
  formulario abierto no comprueba quién es). Registros viejos sin calle esperan y se juntan cuando la extensión la
  lea (`applyPendingExtras`, también por usuario; «Dio su teléfono» en Por confirmar). Teléfono distinto al
  guardado o «A otra dirección» (completa) = `pendingReview` (el dueño la acepta antes de la guía: nadie desvía un
  paquete ajeno). La respuesta es igual siempre y NUNCA muestra datos. Los `!envio 1234` viejos siguen
  (`confirmFromChat`). Las líneas `!envio` nunca llegan a Muse (`chat.ts`).
- **Link personal = datos TAPADOS** (`lib/shipping/mask.ts`: «Juan P. P.», «Av. Ins••• #•••», CP «03•••»,
  tel «••••78»; ciudad y estado completos). Base: la dirección guardada o, si no hay, la de Palmstreet
  (`baseFor`). «Sí, son mis datos» (`mode: "confirm"`) SOLO llena lo que falta (`missingOf`: quién recibe,
  teléfono, colonia, correo, y **calle y número** si la de Palmstreet no trae número; interior/referencias si estaban
  vacíos). Sin nada nuestro, el link enseña el formulario completo (el C.P. llena estado, ciudad y colonias). El correo es obligatorio en los formularios
  del comprador (`validateAddress(…, { requireEmail })`); el panel del dueño y la guía no lo exigen: no se puede cambiar lo tapado así.
  «Corregir» = dirección completa de nuevo; si ya había una guardada distinta queda `pendingReview` +
  `previous` y `prepareGuide` NO hace guía hasta que el dueño la acepte («Está bien, usarla» = `review_ok`).
  Nunca muestra Muse, notas, chat ni pagos.
- **Direcciones de Palmstreet** (extensión 0.7.0, `inject.js` `syncShipping` cada 10 min): lee «Ready to ship»
  (`POST /oms/order/bundle/users/summary`, solo lectura) → ingest `{ shippingAddresses }` →
  `lib/shipping/platformImport.ts` guarda `PlatformShippingSnapshot` por comprador (sin teléfono: Palmstreet
  no lo da; estado ISO → nombre J&T `MX_STATES`; colonia adivinada por CP `guessColonia`). NO toca
  `ShippingAddress`: es solo la base que el comprador confirma en su link.
- **Correo de la cuenta vinculada** (dueño 2026-12-22: «con la vinculación obtenemos el correo»): si su dirección no trae
  correo, `baseFor` (`lib/shipping/links.ts`) usa el de su cuenta web unida (`accountEmailFor`: identidad `u:` del mismo
  cliente → `User.email`). Así Berries/Vincular, /perfil, el link, «Mis direcciones» y «Pedir datos» ya no dicen «Falta
  correo»; se guarda en `ShippingAddress` la próxima vez que confirme o complete algo. Las guías ya hacían lo mismo
  (`guideEmails`).
- **Mis direcciones** (`/envio` con sesión y Palmstreet vinculado por «!cuenta»; dueño 2026-12-21): NO pide su usuario;
  ve sus direcciones COMPLETAS (las mismas 3 de Studio: Palmstreet · la que nos dio · la que anotó Ohara) y cuál usa la
  guía («Con esta te enviamos»). «Completar» llena solo lo que le falta a la que se usa (directo, `confirmMissing`, como su
  link). «Agregar otra» / «Usar esta» = `pendingReview` + `previous` y `useAddress` → la guía NO sale hasta que el dueño la
  acepte (`review_ok`; elegir dirección en Studio, `chooseCustomerAddress`, también la da por revisada).
  `lib/shipping/myAddresses.ts` + `GET/POST /api/envio/mias` + `components/shipping/MyAddresses.tsx`. Sin vincular: aviso
  «Vincular» → /perfil; sin sesión: «Inicia sesión».
- **Campos del comprador** (`components/shipping/BuyerInputs.tsx`, dueño 2026-12-21): teléfono solo números con formato
  («664 123 4567»; +52/044 se quitan al salir) y avisa cuántos faltan; correo con `emailProblem` (estricto, `EMAIL_STRICT_RE`)
  y «¿Quisiste decir …@gmail.com?» (`emailTypoFix`); calle y número exterior en DOS campos + «Sin número» (se guardan
  juntos: «Av. Juárez #25»). En /envio, el link personal, «Mis direcciones» y `AddressFields look="public"` (Studio igual).
- **«Llenaron el formulario»** (`lib/shipping/formLog.ts` + `FormSubmissionsCard.tsx`, arriba de Envíos; GET
  `?view=form`): cada envío de /envio con a quién se unió (automático por usuario) y su estado: Completa ·
  Revisar (nueva vs antes, «Aceptar» = `review_ok`) · Esperando su dirección de Palmstreet · No encontrado
  (escribió mal su usuario: «Unir» = `op: link_submission` → `linkSubmission`, sin revisión porque lo hizo el dueño).
- **«Por confirmar dirección»** (`lib/shipping/confirmQueue.ts` + `ConfirmQueueCard.tsx`, arriba de Envíos):
  compradores con ventas sin enviar (o vistos en Palmstreet) sin dirección guardada o con cambio por revisar.
  «Mandar link» crea el link y, con la extensión 0.7.0, abre su chat de Palmstreet (`?user_id=`) con el
  mensaje YA ESCRITO (`ps-message.js`: revisa que el encabezado diga su @usuario, no pisa texto) — **nunca
  lo envía** (ni Enter ni clic): el dueño presiona Enter. Sin extensión: copia el mensaje. Plantilla (`linkMessage` en `app/api/admin/shipping/route.ts`, dueño 2026-12-16):
  saludo + «LINK:» + el link solo en su renglón + aviso de 7 días, con renglones en blanco (la extensión pone el texto con
  el setter, no teclea Enter, así que los saltos no lo envían).
- API pública: `app/api/envio` (con límite por IP); admin: `app/api/admin/shipping` (GET `?view=confirm`;
  `op: link | save_address | confirm_draft | delete_draft | guide | tracking | cancel_guide | settings |
  review_ok`).
- «Generar guía»: `components/shipping/extensionBridge.ts` → `postMessage` → extensión v0.4.0
  (`ohara-page.js` → `background.js` → `jt-fill.js` en `vip.jtjms-mx.com/singleOrder`). Llena con el setter
  nativo + `input/change`; los selects de Element UI se eligen abriendo SOLO el menú que se abrió ahora.
  **Nunca** aprieta «Realizar pedido» (genera cobro). Sin extensión: copia el texto para el relleno inteligente.
- **Envíos J&T** (`/studio/pedidos/guias`, `lib/shipping/board.ts`, `components/shipping/board/`; decisión del dueño
  2026-12-15: «Preparar órdenes» de Skydropx pero SOLO con J&T, sin DHL ni API de Skydropx):
  - Etapas: **Por preparar** (compradores con ventas sin enviar fuera de un envío; sin `no_card`/`in_queue`) →
    **Preparadas** (`Shipment.status = "prepared"`, `customerId`, paquete + `saleKeys`; una caja por comprador; también
    `opened` = ya se mandó a J&T con «Número de pedido del cliente» = `OHARA-<shipment.id>`, con aviso «sin guía» o «Guía X ·
    falta imprimir»; sin etapa «En J&T», dueño 2026-12-17) → **Enviadas** (`created`: la extensión trajo la guía YA IMPRESA o
    recogida → `setShipped` de esas ventas; con guía sin imprimir se queda en Preparadas con su número. Guía a mano = enviada).
  - **«⚠ Faltan N por empacar»** (dueño 2026-12-17; `BoardSale.unpacked`, `unpackedOf` en `lib/sales/packing.ts`): en Por
    preparar, Preparadas y el panel del envío, si la caja lleva cartas de Mystery/Carpeta sin empacar (link «Ir a Empaque»).
    Solo avisa, no bloquea; el stream no cuenta.
  - Destino al momento: guardada > la de Palmstreet (sin teléfono) > escrita para el envío (`source`); `missing` dice qué falta.
    Corregir en el panel guarda la dirección del comprador (`upsertAddress`).
  - Mandar a J&T: varios = Excel de «Pedido múltiple» (`lib/shipping/jtExcel.ts`, plantilla «sin remitente», .xls BIFF8;
    solo los completos, con teléfono y colonia) que la extensión 0.9.0 sube sola en `/batchOrder` (sin extensión se descarga);
    uno = «Llenar en J&T» (Pedido individual, como antes). **«Realizar pedido» SIEMPRE lo aprieta el dueño.**
  - Guías de regreso: `jt-fill.js` (0.9.0) lee «Pedidos en línea» (`POST vipgw…/vip/order/list` con el `YL_TOKEN` de la
    página; el token no sale de J&T) al cargar, cada 2 min y tras «Realizar pedido», y manda SOLO los `OHARA-…`
    (pedido, guía, horas, costo) → ingest `{ jtOrders }` → `applyJtOrders`: guía → Enviadas; cancelada en J&T → Preparadas
    (y las ventas vuelven a sin enviar); `carrierStatus` wait_print | printed | picked | cancelled. «Revisar J&T» en el panel
    = `jt_sync`. Las etiquetas se imprimen en J&T.
  - **Generar guía** (`/studio/guia`, sección propia; decisión del dueño 2026-12-16): directorio de TODOS los clientes
    (`loadGuideDirectory` → `GET /api/admin/shipping/board?view=directory`) con el destino con el que saldría su guía
    (mismo `destinationOf` + colonia oficial) y «N por enviar» = SOLO cartas de Mystery y Carpeta que siguen en «Por empacar»
    (`unpackedOf` / `toPackCards` en `lib/sales/packing.ts`; ya empacadas aunque falte enviarlas NO cuentan, dueño 2026-12-20,
    caso Fanno; lo del stream/tienda tampoco; la ficha y la lista de Clientes usan la misma regla). **Sencillo** (dueño 2026-12-20: «nada de guías en curso, es confuso»): «Generar guía» abre el panel sin preguntar qué va
    (sus ventas de Mystery/Carpeta por enviar) y **NO guarda nada** (dueño 2026-12-28: «no tiene caso que guardemos eso si no lo hemos mandado a
    J&T»): `op: draft` (`draftGuide`, `id: 0`). La guía nace hasta «Llenar en J&T» = `op: send` (`sendGuide`: primero los candados, luego un Shipment
    `origin: "direct"` con el paquete de la pantalla; si ya tenía una Preparada sin mandar, reutiliza esa). Cerrar el panel no deja rastro.
    Sin «¿Qué va en esta guía?», sin etiquetas de guías en curso ni «última guía». Botones de la fila: «Corregir» y «Pedir
    datos» `secondary` con texto, «Generar guía» `primary`. Usa el MISMO `ShipmentPanel` del tablero (paquete, contenido,
    «Llenar en J&T»); el número de guía regresa solo por `OHARA-<id>`. «Cancelar guía» solo sale en una que ya
    se mandó o ya estaba en Preparadas. En el
    tablero salen como «Guía suelta». Clientes sin ventas en el año entran al tablero con `buyersOf` (`shippingForCustomers`).
    **Solo quien ha comprado** (dueño 2026-12-28: «si no tengo compras de un cliente, que no me aparezca»; `bought` = ventas en Ohara o en el historial de
    Palmstreet sin canceladas, o guía en curso): los demás solo salen al buscarlos. Clientes igual: abre en «Compraron»; «En el chat» y «Todos» siguen ahí.
  - **Direcciones con errores: 3 capas** (dueño 2026-12-20, caso belze_deuz: «falta calle» y era la calle SIN número):
    1. **Se corrige solo lo seguro** (`readLine2` en `lib/shipping/merge.ts`, `typoColonia` en `colonia.ts`): línea 2 de
       Palmstreet «50 int 89» = exterior + interior, «Lt.22»/«Mz 4 Lt 3» se pega a la calle sin número, «D 201»/«local 1»/
       «Torre D depto 8» = interior (nunca colonia), colonia con error de dedo SOLO si hay una única candidata a 1–2 letras
       y los números son iguales («Chihuahua 2000» nunca es «Chihuahua 2094»). Cada corrección queda en
       `BoardDestination.fixes` → «Lista» + etiqueta azul «Corregida sola». Estado/ciudad NO importan para J&T (los saca
       del C.P.); el C.P. y la colonia sí.
    2. **Se sugiere lo probable** (en `AddressDesk`, ver «A dónde se manda»; `loadAddressDoctor` +
       `GET ?view=address&customerId=` / `op: save_address` de `/api/admin/shipping/board`): qué falta y por qué
       (`lib/shipping/addressDoctor.ts`, «Falta número exterior» ≠ «Falta calle»), de dónde sale cada dato (Palmstreet ·
       guardada · guía), colonias parecidas, «es colonia de OTRO C.P. del municipio» (caso luisbalsi) y «la ciudad no es la
       del C.P.». Un clic aplica y guarda (para todas sus guías). C.P. distinto al de Palmstreet = `fixesPalmstreetCp` automático.
    3. **Al comprador se le pide SOLO lo que falta**: el mensaje de «Pedir datos» dice qué (`linkAsks`, nunca sus datos) y
       si su calle ya está, el link pide solo «Número de tu casa» o «Mi casa no tiene número» (`streetNumber` →
       `houseNumber`; la calle se arma en el servidor, el comprador la ve tapada).
  - **Aduanas** (`/studio/pedidos/aduanas`, dueño 2026-12-21: «todas mis guías ya impresas… a partir de ahí me cobran
    impuestos»; `lib/shipping/customs.ts` `loadCustomsLog` → `GET /api/admin/shipping/board?view=customs`,
    `components/shipping/customs/CustomsClient.tsx`): cada `Shipment` `created` (impresa / recogida / guía a mano) con lo
    declarado (`Parcel.declared`: producto × cantidad × valor c/u, total y el texto de «Observaciones»), la dirección
    CONGELADA con la que se mandó a J&T (`Shipment.address`), el paquete (empaque, medidas, peso masa/volumétrico/cotizado),
    flete de J&T y sus ventas. Se ve como «Mis envíos» de Skydropx (pedido del dueño): una tarjeta por guía y el ojo abre
    «Detalles del envío» (Rastreo · Paquetería y pago · Origen = la de la cuenta de J&T, no la tenemos · Destino · Paquete
    · Productos; sin «Pedido en Ohara», dueño 2026-12-21). Cifras arriba, filtro por mes, buscador, «Exportar» = CSV (una fila por producto
    declarado, fecha ISO) y «Copiar» = texto para el agente aduanal. Solo lectura.
  - **Paquetes** (`/studio/pedidos/paquetes`): `ShippingSettings.presets` (nombre, empaque, medidas, peso, contenido, principal).
  - **Qué lleva (aduana; se envía desde Tijuana)**: `Parcel.declared` (producto, cantidad, valor c/u en MXN). El valor lo pone
    el DUEÑO, nunca sale de lo vendido (decisión del dueño 2026-12-15): «Mis productos» (`/studio/pedidos/paquetes#productos`,
    `ContentProduct`, guardado en `ShippingSettings.defaults.contentProducts`). El PRIMERO es el fijo (decisión del dueño
    2026-12-16: «50 Cartas» a $150): toda guía nueva ya lo trae con cantidad 1 (`buildParcel`) y el dueño solo
    cambia cuántos sobres; se pueden agregar otros. `guideRemarks` (`lib/shipping/address.ts`) lo pone en «Observaciones»
    así, sin «Contenido:»: «11 x (50 Cartas) $150 c/u Tot. $1,650». La etiqueta impresa solo enseña ~38 letras
    (`LABEL_REMARKS_MAX`; J&T acepta 256): se prueba del más claro al más corto (con MXN → sin MXN → «11x(50 Cartas) $150c/u»
    → sin precio c/u) y se queda el primero que cabe. Ahí SOLO va lo de aduana, sin @usuario. **«Contenido» de J&T dice lo mismo sin el valor** (dueño 2026-12-28; `guideContent`, caben 20
    letras: «11 x (50 Cartas)»); si no cabe o no se declaró nada, el contenido general («Cartas TCG»). Lo mandado queda en `Parcel.sentContent` (Aduanas). Ya NO hay «Paquetitos adentro» ni «Nota extra» (el dueño los quitó:
    «Qué lleva» lo cubre; `innerPackets`/`remarks` se guardan en 0/vacío). El paquete del panel se guarda SOLO (0.8 s después de
    escribir, al cerrar y antes de «Llenar en J&T»): no hay botón «Guardar paquete». «Piezas»
    de J&T = bultos con etiqueta (siempre 1 por caja), NO cartas ni sobres. Correo de la guía: el de la dirección o,
    si no trae, el de su cuenta web (`guideEmails`); J&T acepta máx. 30 letras.
  - **Palmstreet manda** (decisión del dueño 2026-12-15: a todos se les ha enviado con la dirección de su pedido; lo que
    escriben se confunde o se repite). `lib/shipping/merge.ts`: `palmstreetAddress` (snapshot → dirección; la línea 2 que es
    un número va a la calle o al interior, otra cosa a referencias) y `palmstreetFirst` (calle, C.P., ciudad, estado y nombre
    SIEMPRE de Palmstreet; de lo guardado solo teléfono, correo y, si es del mismo C.P., colonia/interior/referencias de
    respaldo). Lo usan el tablero (`destinationOf` + `verifyColonias`), `prepareSalesGuide` y el link (`baseFor`). El link
    personal ya no deja «Corregir» la calle si hay dirección de Palmstreet («cámbiala en Palmstreet») y el formulario abierto
    ya no ofrece «A otra dirección» (solo sale para un registro viejo).
  - **Varias direcciones, una para la guía** (dueño 2026-12-20, caso Ruisu: se mudó a Acapulco y Palmstreet sigue con la de
    Tampico en todos sus pedidos; cada pedido guarda la dirección de cuando compró). Hasta 3 por cliente: **Palmstreet**,
    **la que llenó** (la fila `ShippingAddress`) y **la que escribiste tú** (`ShippingAddress.ownerAddress`). `useAddress`
    null = automático (Palmstreet manda, como siempre) · `saved` · `owner`: la elegida va COMPLETA (calle, C.P., colonia,
    ciudad, estado); nombre/teléfono/correo vacíos salen de las otras. Todo pasa por `chosenAddress` en
    `lib/shipping/merge.ts` (`palmstreetFirst` y `effectivePostalCode` la respetan: tablero, guías, link, ficha). Solo el
    dueño elige (`op: use_address`; con `address` = editar y usar esa: editar la de Palmstreet la guarda como la tuya).
    `useChosenPs` = huella de Palmstreet al elegir (o, en automático, de TODO lo que había: `decisionPrint`): si cambia, se vuelve a preguntar.
  - **A dónde se manda** (dueño 2026-12-28: «¿cómo sé cuál dirección es la correcta?… muy visual… que ahí mismo pueda hacer lo que tenga que
    hacer… no quiero mandar ningún paquete por error»). UNA pieza, `components/shipping/guide/AddressDesk.tsx`, en el panel de la guía, Envíos J&T, Direcciones
    y «Revisar / Completar / Direcciones» de la tabla: letrero (verde = lista · ámbar = tú decides · rojo = qué falta), la dirección como en la
    etiqueta y ahí mismo se completa (número, «¿Es Col. X?», teléfono) o se edita.
    - **TODAS las direcciones a la vista, también las incompletas** (dueño 2026-12-30: la buena era la de Palmstreet, le faltaba un dato y no salía; nunca
      volver a plegarlas ni esconderlas). En verde SOLO la que se manda; abajo «Otras direcciones que tenemos» (`AddressDoctor.others`): Palmstreet TAL COMO
      VIENE en su pedido (sin rellenarla con lo guardado: rellena quedaba igual a otra y desaparecía), la que llenó, la que escribiste, las que escribiste
      antes, la de antes de un cambio, sus otras cuentas y a donde ya se le mandó una guía. Cada una dice qué le falta y trae «Mandar aquí» / «Corregir» o
      «Completar y mandar aquí». Lo corregido se guarda como «La que escribiste tú» y no borra las demás: las tuyas de antes quedan en
      `ownerAddress.antes` (máx. 4, `ownerJson` / `olderOwnerAddresses` en `merge.ts`; todo lo que escriba `ownerAddress` pasa por ahí).
    - **Una sola regla de «¿se puede mandar?»**: `lib/shipping/guideStatus.ts` (`guideStateOf`, `guideBlock`, `guideLabel`), en la tabla, los paneles, el Excel y el
      servidor. Nunca volver a escribir «completa» a mano. Filtros de la tabla: Listas · Por revisar · Les falta algo · Sin dirección (cada cliente en uno).
    - **Direcciones distintas** (`addressConflict` en `merge.ts`, `placeDiff` en `samePlace.ts`: escribirla de otra manera no cuenta): si dos llevan a
      lugares distintos y nadie ha dicho cuál, no está lista ni sale a J&T; se pregunta a cuál, con botones iguales. «Mandar aquí» en la que saldría hoy =
      `op: confirm_address`.
    - **Qué cambió** (dueño 2026-12-28: «no me queda claro qué se cambió»; `lib/shipping/review.ts`): lo que escribe el cliente solo pide revisión si de verdad
      cambia algo que sale en la guía (`needsReview`; usar eso, nunca `pendingReview` a secas). Cuadro «Antes | Ahora» solo con lo distinto y «Usar lo nuevo» /
      «Dejar lo de antes» (regresa solo eso). La tabla dice qué: «Revisar: cambió teléfono · pidió otra dirección · dirección nueva».
    - **Dos cuentas de Palmstreet unidas con casas distintas**: también se pregunta a cuál (`BuyerShipping.others`, `AddressDoctor.accounts`).
    - **Candados antes de J&T**: el servidor rechaza si hay que decidir o falta algo (sin teléfono sí deja), si la dirección cambió desde que se
      abrió el panel (`seen`), y el botón se apaga con una edición sin guardar. Abajo siempre dice «Se manda a: …». Los flujos viejos (`prepareSalesGuide`,
      `prepareGuide`) también se detienen.
  - **Colonia segura con el catálogo de Correos** (SEPOMEX, «Catálogo Nacional de Códigos Postales», tabla `PostalSettlement`
    ~160 mil filas; `npm run postal:import -- --file=CPdescarga.txt [--dry]`; el TXT NO va en el repo: su licencia no deja
    redistribuirlo). `lookupPostalCode` lee el catálogo primero (GeoNames solo de respaldo, caché 1 h). `guessColonia`
    (Palmstreet) NUNCA adivina con la calle ni la ciudad: C.P. de una sola colonia, la línea 2, o un pedazo tras coma/«Col.»;
    si no, null y se pide. El tablero (`verifyColonias`) pone el nombre oficial o marca «falta colonia» (no entra al Excel).
    /envio pide C.P. + colonia de una lista (`components/shipping/ColoniaPicker.tsx`); el link personal la pide si la de la
    base no es oficial. **Solo colonias oficiales** (dueño 2026-12-19, caso luisbalsi: escribió una colonia de otro C.P.): los
    formularios del comprador (/envio, link personal, `AddressFields officialOnly`) ya NO dejan escribirla y el servidor
    (`officialColonia` en `lib/shipping/links.ts`) rechaza la que no es de su C.P.; solo se escribe si el C.P. no está en el
    catálogo. El panel del dueño sí puede escribirla. `/api/envio/cp/<cp>` es dinámica (CDN 1 día).
  - **La colonia que falta, con IA** (dueño 2026-12-28: «solo cambiaremos las certezas altas… dejar evidencia»; casi nadie la escribe en
    Palmstreet): Generar guía → «Buscar colonias (N)» (de 4 en 4, `op: find_colonias`) o en su dirección. `lib/shipping/coloniaFinder.ts` busca en orden:
    envíos por Skydropx a esa persona en ese C.P. (`PastDelivery`) y sus guías de J&T a esa calle (sin gastar IA) → Gemini en Google Maps Y en Google,
    cada una con sus fuentes, y otra lectura elige de la lista OFICIAL del C.P. solo con lo que encontró (`searchWithGemini` en `lib/ai/json.ts`: en JSON
    Gemini no da las fuentes, por eso son dos pasos). A Gemini va calle, C.P., municipio y lo que escribió de colonia; NUNCA nombre, usuario ni teléfono.
    - **La certeza no la dice la IA** (sola, «segura» falla 1 de cada 10), la decide `decideColonia` (`coloniaEvidence.ts`, puro): **alta** = ya le
      enviamos ahí, o Maps y Google coinciden, los dos seguros y con fuentes (medido: 26 de 27), o coinciden y es la que escribió → se pone sola · **media** = coinciden con dudas, o choca
      con lo que escribió → «¿Es Col. X?» y el dueño la acepta · **baja** = no se toca. El C.P. nunca se cambia.
    - Se guarda como «La que escribiste tú» (`ownerAddress`, `useAddress: "owner"`, sin nombre ni teléfono para que sigan saliendo de las otras). Si el
      comprador cambia su dirección (Palmstreet, link o /envio) se suelta sola (`releaseColonia`), salvo que el dueño la haya editado después.
    - **Evidencia** (`AddressColoniaCheck`, una por comprador; vale mientras no cambien calle y C.P.): etiqueta azul «Colonia por IA» con
      su filtro, las que hay que confirmar en «Por revisar» y, en su dirección, qué dijo cada fuente con sus links + «Quitar esa colonia» (no se vuelve a
      poner sola). Envíos de Skydropx: `npm run shipping:import-deliveries -- --file=…` (`nombre|C.P.|colonia`; el archivo nunca al repo).
  - **Estado y ciudad automáticos** (dueño 2026-12-21: «evitar errores»; `lib/shipping/states.ts` puro + `places.ts`): en los
    formularios del comprador (`AddressFields officialOnly`) NO se escriben: con C.P. del catálogo salen solos («Ciudad y
    estado», `cityOf`: la ciudad o, en CDMX, la alcaldía); con C.P. que no está se eligen de listas (32 estados →
    municipios/ciudades del catálogo, `GET /api/envio/municipios?estado=`). El servidor (`officialPlace`) los pone del
    catálogo y rechaza un estado/ciudad que no existe (link personal, /envio y «Mis direcciones»). El panel del dueño los escribe.
  - **C.P. corregido por el dueño** (2026-12-19, luisbalsi escribió 45136 en Palmstreet y es 45117):
    `ShippingAddress.fixesPalmstreetCp` = el C.P. de Palmstreet que se corrige. Mientras Palmstreet siga diciendo ese C.P.,
    `palmstreetFirst` usa C.P., estado, ciudad y colonia de la guardada (`effectivePostalCode` para buscar colonias). Si
    Palmstreet cambia, deja de aplicar solo. Hoy se pone a mano en la base (no hay botón).
  - **Calle completa** (`streetIncomplete`, `lib/shipping/address.ts`, la MISMA regla en tablero, links, formularios y
    ficha): letras + número exterior o «S/N» («Calle secundaria Luis», «72777», «Canal» = falta). Línea 2 «SN» de
    Palmstreet = «S/N» de la calle. Si la de Palmstreet no trae número y la guardada (mismo C.P.) sí, `palmstreetFirst` usa
    la guardada (se la pidió el link). Lo que viene de Palmstreet sin pedírselo se guarda aunque falte el número
    (`validateAddress(…, { baseStreet })`) para no perder su teléfono; el panel lo marca.
  - **Teléfono**: un solo formato, 10 dígitos de México como texto (`normalizePhone`: quita +52, 52 1, 0052, 044/045,
    01, espacios, «=» y «.0» de Excel; «5.29E+11» escrito como texto = vacío). Así va al Excel de J&T (celda de texto) y a
    «Llenar en J&T». Teléfonos/correos del dueño en Excel: `npm run shipping:import-contacts -- --file=… [--dry]`
    (solo llena vacíos; con dirección de Palmstreet crea la guardada `owner`; repetible).
  - **Dirección limpia** (caso Ozen 2026-12-15: escribió su calle otra vez en «Número interior»): `interiorRepeatsStreet`
    borra el interior repetido (también «21» si la calle ya dice «interior 21») al guardar y en la guía. El panel del envío
    (`ColoniaCheck`) avisa si la colonia no es del C.P. y deja elegir.
  - API `app/api/admin/shipping/board` (GET tablero / `?view=packages`; POST `op: prepare | update | remove | fill | batch |
    tracking | reopen | ship_without_guide | packages`).
- Datos de envío: solo ADMIN, nunca en URLs ni para el asistente.

---

## 📥 Historial y teléfonos de Palmstreet (export de órdenes)

El export del Seller Hub (Orders → Export) es lo ÚNICO de Palmstreet que trae el **teléfono** del comprador y el
historial completo (la tienda abrió el 18 nov 2026; Ohara lee el live desde el 5 dic). `lib/palmstreet/orderExport.ts`.

- Llega sola: la extensión **0.10.0** (`inject.js` §7) llama cada ~6 h `POST /oms/order/bundle/exportOrders`
  `{ start_time, end_time, include_customer: true }` (el mismo botón; la 1.ª vez todo desde 2025, luego 45 días) → Palmstreet
  regresa un link firmado de `storage.googleapis.com/export-signed-file/seller_hub/orders/…xlsx` → a Ohara sale SOLO ese
  link (ingest `{ orderExport: { url } }`, `ORDER_EXPORT_URL_RE`) y el servidor lo baja (el navegador no puede: CORS).
  A mano: `npm run palmstreet:import-orders -- --file=export.xlsx [--dry]`. El .xlsx trae datos de todos: nunca al repo.
- Historial: `PlatformOrderRecord` (una fila por artículo; único `orderNumber + itemTitle`; `buyerKey` = viewerKeyOf).
  NO crea `LiveStreamOrder`: lo viejo no sale en la fila, Mystery ni Pedidos. Precio = de LISTA y en PESOS aunque la
  columna diga USD (lo cobrado con descuento está en `LiveStreamOrder.priceCents`). «Order Date(PDT)» = hora de Los
  Ángeles (`pacificToDate`). Estado de Palmstreet (Ready to Ship / Label Created / Delivered…) solo informa: el dueño
  envía por J&T por fuera, «Ready to Ship» no significa que falte enviar.
- Teléfono → `PlatformShippingSnapshot.phone` (la lectura de «Ready to ship» no lo trae ni lo pisa). `palmstreetAddress`
  lo incluye y `palmstreetFirst` usa el guardado (`ShippingAddress`) y si no, este: tablero, guías, links y ficha lo ven
  solos. Teléfono guardado distinto = se queda el guardado (el script los lista). Sin dirección de Palmstreet: se crea la
  del último pedido con envío (`seenAt` = fecha del pedido, para no parecer lectura fresca). Correos = reenvío
  `@privaterelay.palmstreet.com`: no se guardan.
- Ficha del cliente → pestaña «Historial Palmstreet» (`platformHistoryOf`: órdenes, total de lista, fechas, estado).
- **Números de cada live y saldo** (extensión 0.11.0, `lib/palmstreet/liveStats.ts`; dueño 2026-12-18: «obtén toda esa
  info»): `PlatformLiveStats` (uno por live, del «View summary» = `/live/liveshows/{id}/summary/v2`: vistas, pico,
  seguidores nuevos, comentarios/quién comentó, likes, compartidos, compradores y primerizos, sin vender, suscriptores,
  ventas, comisiones, IVA, neto, propinas; los de < 3 días se releen) y `PlatformBalanceEntry` (Earnings → Payout: monto
  firmado, `kind` sale | tip | payout | refund | other, número de orden). Solo números/ids: nada de bancos ni compradores.
  Lo usan Historial de lives (`palmstreet` en `view=lives`; ventas/compradores/propinas de los lives sin resumen del
  ledger) y `numeros_live` («Según Palmstreet», live terminado y por periodo). Los comentarios en sí ya están completos
  en `LiveStreamEvent` desde el 5 dic (3,482 de 3,483 el 17 dic).

## 🤖 Asistente del live: "Ohara chan" en Muse (`/studio/muse`)

El dueño le habla por voz a su Muse Charm (Meta) durante el live; en el stream el chat le dice
"Ohara chan". Muse no escucha el chat solo: lee lo que Ohara le arma, por un **conector MCP**.

- **Qué IA usa cada cosa** (`lib/ai/json.ts`, `callJson`; dueño 2026-12-25: sin crédito de Claude, todo a Gemini con `GEMINI_API_KEY`):
  resumen, perfiles y lore = `gemini-3.8-flash` (`GEMINI_JSON_MODEL`; el lite olvidaba el inicio del live y guardó un dato delicado);
  leer cartas (escáner y /scan) = `gemini-3.5-flash-lite` (`fast`, `GEMINI_FAST_MODEL`); voz = `LIVE_VOICE_MODEL` (también Gemini).
  Si Gemini falla intenta Claude y luego DeepSeek (las que tengan llave); `AI_PROVIDER=claude` regresa Claude al frente.
- Un live que se abre horas antes «termina» vacío: su pasada final se repite si `endedAt` es posterior a `consolidatedAt` (`run.ts`).
- Memoria:
  - `LiveStreamDigest`: resumen vivo de cada live (`digest.ts`): resumen acumulado, "ahorita",
    ánimo, preguntas sin responder (también las de "Ohara chan", caducan a 30 min) y momentos.
  - `LiveViewer`: un perfil por espectador (`viewers.ts` números por SQL, `profiles.ts` la IA):
    gustos, frases, material para carrilla, momentos, amigos, datos con el `#id` del mensaje y
    "no tocar". Notas del dueño (`ownerNotes`) mandan. Lotes de 5 personas, muestra de 180 msgs.
  - `LiveCommunityLore`: chistes recurrentes, apodos, momentos (`lore.ts`, al terminar un live).
    Lo que el dueño agrega queda fijado; la IA no lo cambia.
- Ruido fuera (`chat.ts`): mensajes que son solo números (picks/votos), el live `sandbox-local`,
  la cuenta de la tienda (`PALMSTREET_SELLER_ID`) y quien escribió **`!olvidame`** (`optOut`:
  sin perfil ni mensajes para Muse; `!recuerdame` lo revierte). Nunca contacto ni pagos.
- Cron `/api/cron/live-assistant` cada minuto (`run.ts`, ~50 s): en vivo → resumen si hay chat
  nuevo + perfiles de quien lleva ≥8 mensajes nuevos; live terminado (aviso `live_end` de Palmstreet
  → `LiveStreamLive.endedAt`, +3 min; o 20 min sin latido; últimos 7 días) → resumen completo, todos sus perfiles y lore. Retoma donde se quedó.
  Backfill manual: `npm run live-assistant:backfill [-- --dry | --only=digests|lore|profiles]`.
- Conector: `app/api/mcp/route.ts` (MCP Streamable HTTP sin estado, solo POST/JSON, solo lectura).
  Llave `Authorization: Bearer` creada en el panel (se guarda su sha256) o `LIVE_ASSISTANT_KEY`.
  **URL con www** (`https://www.oharatcg.com/api/mcp`): `oharatcg.com` redirige a www y la bóveda de
  Muse solo pone la llave en el host con el que se registró (si no, manda otro valor → 401). El
  último rechazo se guarda sin la llave (`LiveAssistantConfig.lastReject`) y el panel explica la causa.
  Herramientas (`context.ts`, texto compacto para voz): `live_ahora` (todo en una llamada: estado,
  fila, duelo, encuesta, ventas, resumen, preguntas, "te hablan a ti", últimos 30 msgs, gente
  activa con mini perfil, lore, cómo es el stream), `quien_es` (búsqueda tolerante a cómo se oye
  el nombre), `buscar_chat`, `chisme`, `precio_carta` y `comunidad` (todos, paginado: `lista` 200 por
  página o `perfiles` 40; `cambios_desde` para que Muse actualice su memoria diario; sin quien pidió
  `!olvidame` y le pide a Muse borrar a quien ya no aparezca), `que_dije` (lo que dijo el dueño en
  voz, con las reacciones del chat del minuto siguiente) y **`numeros_live`** (`rankings.ts`, dueño 2026-12-17: Muse
  dijo mal quién comentó más porque contaba los ~30 mensajes que veía): todo contado con SQL sobre el live COMPLETO —
  quién comentó más (sin números sueltos), quién compró más ($, órdenes, artículos), compra más grande, total (el de
  Palmstreet), primera compra, regalos, propinas (`send_tip`), suscripciones (solo el aviso del sistema), likes,
  compartidos, seguidores y pendientes (fila u órdenes sin despachar); `cual: anterior`, `minutos`, `top`. `live_ahora`
  trae el top 5 de todo eso, así una sola llamada contesta. Regla para Muse: nunca contar mensajes.
  `numeros_live` con **`periodo: semana | mes | todo`** junta varios lives (`buyerTotals`: órdenes del live + export de
  Palmstreet sin duplicar; más comentarios, más lives, propinas, mejores hits de Mystery).
- **Muse conoce a la gente** (`lib/live-assistant/person.ts`, dueño 2026-12-17: «que sus respuestas tengan sentido en
  contexto de la gente»): `quien_es` suma `personDossier` — todas sus cuentas unidas en Clientes (`siblingKeys`), compras
  del live + historial del export (total, lugar entre los compradores de siempre, lo que más compra, regalos, si hoy fue su
  primera compra), Mystery (sobres, hits, mejor carta), lugar en la fila y fecha del último envío REGISTRADO (casi todo se
  envía por fuera: nunca «por enviar»; nada de dirección/teléfono/guía), VIP desde, lo que hizo en este live, si regresó
  tras >7 días, y lo que Ohara o Muse le dijeron en voz (para no repetirse). `live_ahora` al aire trae **«Ideas para ti»**
  (`liveIdeas`, sobre quien escribió en los últimos 45 min): regresó después de mucho, primera vez en el chat, cumple
  5/10/15… lives, VIPs, compradores nuevos, el que más espera en la fila y conocidos que entraron callados; quita a quien ya
  se mencionó en voz en el live.
- **Muse como persona del chat** (`lib/live-assistant/social.ts`, conector 1.6.0; dueño 2026-12-17: «implementa todos estos
  puntos»): `quien_es` suma lo que TÚ (Ohara chan) ya le dijiste con fecha y si contestó (retomar el chiste, no repetirlo),
  primera compra y «cumplemeses» (`monthsaryNear`, días de calendario de México), mala racha de Mystery (`isUnlucky`: 6+
  sobres sin hit, o 3+ y sus cartas valen menos de lo que pagó) y rivales/amigos. `live_ahora` suma el **ánimo del chat**
  (`chatMoodLines`: ritmo de 5 min vs el promedio del live, compras, si acabas de hablar o habla Ohara → «no interrumpas» /
  «propón encuesta o juego») y tus apuestas; «Ideas para ti» suma cumplemeses y malas rachas. Herramientas nuevas:
  **`recuerdos`** (tema y/o usuario en lore, momentos de cada live, perfiles, voz, chat y juegos, con fecha), **`rivales`**
  (duelos cara a cara, juegos ganados, carrera de hits del mes, quién se arroba con quién), **`apuestas`** (estado de duelo /
  break / palabra / encuesta + lo que Ohara chan apostó en voz, detectado con `BET_RE`, y el resultado que vino después) y
  **`a_quien_premiar`** (3 candidatos con razón: más fiel sin regalo en 30 días, peor suerte, más comentó hoy; + extras).
  **Historia de juegos** (`lib/live-stream/gameLog.ts`): al terminar un duelo (`finishDuel`), un break («Nuevo break» con
  sobres) o «Adivina la palabra» se guarda un `LiveStreamEvent` `kind: "game"` del live (solo con el token de OBS, la vista
  previa no deja rastro). Los duelos de antes salen de las órdenes despachadas «Duelo #N» (sin ganador). `who.ts`:
  `matchViewers`, `whoOf` (todas las cuentas unidas) compartidos.
- **Voz del dueño** (`/studio/ajustes/voz`, `lib/live-assistant/voice.ts`, `components/live-voice/`): una
  pestaña escucha el micrófono, corta en las pausas (detector por energía en `audio.ts`, 16 kHz) y
  guarda cada frase como `LiveStreamEvent` `kind: "speech"` (`source: "mic"`, `username: "OHARA"`)
  en el live al aire (o `sandbox-local`). Se deja prendida todo el live: el servidor decide en cada frase si hay live (sin live no guarda); "Modo prueba" no guarda nunca. `createdAt` = cuándo lo
  dijo + retraso del stream (cuando el chat lo escuchó); lo real va en `payload.spokenAt`. Resumen,
  `live_ahora` y `que_dije` la leen (`ASSISTANT_EVENT_KINDS` en `chat.ts`); estadísticas y perfiles
  solo cuentan `chat`. Dos motores: **Gemini** (`LIVE_VOICE_MODEL`, por defecto
  `gemini-3.5-flash-lite`, US$0.30/M entrada · US$2.50/M salida ≈ US$0.35–0.50 por live de 4 h; responde JSON
  `partes[{t,texto}]` = una frase por tema/persona con su segundo, y la página manda `x-time-map` (pausas recortadas →
  hora real) para guardar cada parte con su hora. Muse NO suena en el cuarto: Ohara lee en voz sus respuestas; esas partes
  (`voz:"ohara_chan"`, o seguro si dice «Ohara chan dice…», `splitAssistantCue`) se guardan con
  `username = ASSISTANT_VOICE_USERNAME` ("OHARA_CHAN") → 🤖 en el resumen, en `live_ahora` («Lo que ya dijiste tú…» +
  reacción del chat, para que no se repita) y en «Ver conversación». Para Muse «tú» = Ohara chan; Ohara = Ohara: escribe
  bien los @usuarios porque recibe una lista CORTA — Gemini no recuerda entre llamadas y la lista
  viaja con cada envío — de quien escribe en ese live (45) + los de siempre (25), ~430 tokens; las
  frases se juntan en trozos de ~12 s y los silencios de en medio se recortan (`audio.ts`); los alias `*-latest` piensan y tardan 30–60 s; los 3.x rechazan
  `thinkingBudget`; sin saldo → 402 y la página ofrece cambiar a Whisper; si Gemini se atora (parte palabra por
  palabra o repite caracteres de control hasta el tope de tokens) `readPieces` rescata las partes completas,
  `mergeFragments` junta las palabras sueltas y `cleanSpeech` quita la basura: nunca se guarda el JSON crudo) y **Whisper** gratis en el
  navegador (transformers.js desde jsdelivr en un Web Worker, WebGPU o WASM; solo llega el texto).
- Panel (`components/live-assistant/`, una pestaña por archivo + `shared.tsx`; `?tab=` en la URL):
  estado arriba (live, Muse, memoria, comunidad → Clientes); Lives (horario real = tramo continuo de bloques de
  10 min con ≥5 mensajes, no los latidos; mensajes, personas, compras, top, momentos, preguntas; «Ver conversación»
  = `ConversationDrawer`: voz + chat + compras en orden, `view=conversation`, cada frase al FINAL de su trozo);
  Lore (filtros,
  editar = fija); Muse (pasos con ✓, llave, "cómo es tu stream" + personalidad); Vista previa. Los perfiles de cada
  persona (antes «Comunidad») están en Clientes → ficha → Muse.
- Local: `LIVE_ASSISTANT_READONLY=1` en `.env.local` = el conector solo lee (no actualiza
  resúmenes ni stats) — la base local es la de producción.
- `LIVE_ASSISTANT_NAME` (por defecto "Ohara chan"): cómo le dice el chat al asistente.

---

## 🔎 Escáner de cartas en vivo (`/studio/en-vivo/escaner`)

La cámara del stream (cenital, arriba de la mesa) ve la carta y una etiqueta muestra su precio.

- `lib/cards/scanIdentify.ts` — reconocimiento compartido con `/scan`. La IA (Gemini,
  `lib/ai/json.ts`; donde abajo dice «Claude» = la IA) lee nombre, costo, poder, color
  y, si se alcanza, el código impreso (por webcam casi nunca: no debe inventar dígitos). Se buscan
  candidatas por código + nombre y se ordenan por esos datos; `pickVariant` compara el arte contra
  todas las versiones (normal, alterna, manga, SP…) porque el precio cambia mucho entre ellas.
- `app/api/admin/live-card-scan` — `mode=read` (lee; devuelve la carta o las versiones a comparar)
  y `mode=pick` (elige la versión). Dos pasos para mostrar el nombre rápido (~2.5 s) y el precio
  después (~5 s). Las cartas vienen con la forma de `show_card` del overlay.
- `components/live-scan/LiveScanClient.tsx` — cámara + zona (clic para moverla, carta acostada),
  detector local (movimiento / cambio / zona vacía aprendida: la IA solo se llama con algo nuevo y
  quieto), Espacio = escanear ya, historial con total, opción de mandar al overlay (`show_card`).
- **Sets que abres** (chips, `localStorage` `ohara-scan-sets`, por defecto OP18 + EB05): `sets=` en `mode=read`
  → `findCandidates(…, { sets })` toma el set COMPLETO por `Card.setCode` (no por el prefijo del código: las
  SP/alternas traen el código de otro set) y el puntaje decide; si lo mejor ahí queda < 0.3, busca en todo.
- **Carta en pantalla con el pedal** (idea del dueño 2026-12-16, como la streamer «Dopamina»): el pedal manda
  `scan_hit` a `/api/live/device` → escena `scan` del overlay (no se dibuja) → la pestaña del escáner la
  escucha (WebSocket o cada 2 s) y lee la carta (si la que ya leyó sigue en el recuadro, sale al instante; un
  pedal sin carta en 20 s se descarta). Qué sale lo elige la tarjeta «Pedal» (`localStorage` `ohara-scan-pedal`):
  - **Mostrar carta** (por defecto): `show_card` normal (carta + precio) con `hideAfterMs` 3/4/5/8 s (3 por defecto) → el servidor
    pone `LiveOverlayCard.hideAt` con SU reloj y el overlay la quita solo a esa hora (`overlayNow`), aunque se
    cierre el escáner; luego el escáner manda `clear_card` si sigue siendo esa carta (una puesta a mano no se toca).
  - **¡HIT!**: escena `hit` (`components/live-overlay/scenes/HitCard.tsx`, 9 s en la zona segura: rayos, ¡HIT!,
    nombre, código, «Vale ≈ $X MXN», confeti; esconde el HUD; no sale durante un Mystery).
  También botón «Mostrar N s» / «¡HIT! al stream» o tecla H. Va al overlay aunque «Mandar al overlay» esté apagado.
  «Leer antes» (antes «Automático») arranca PRENDIDO (dueño 2026-12-16: «lo más rápido posible»): lee la carta en
  cuanto queda quieta SIN mandarla (eso es «Mandar al overlay», apagado) y el pedal la muestra al instante.
  Cámara: el teléfono entra a OBS y el escáner usa **OBS Virtual Camera** (la escena del zoom a la carta).
- Costo aprox.: US$0.0006 por carta.
- **Huella de imagen** (`docs/ESCANER_HUELLA.md`; «Huella primero», prendido: si la huella está SEGURA la carta sale al instante; si duda, Claude; Claude corre por
  detrás para comparar y avisa si no coincide; `GET /api/admin/live-card-scan?ids=` trae las cartas): DINOv2-small
  (transformers.js, WebGPU, Web Worker: `components/live-scan/embedder.ts`) contra TODAS las cartas **región US**
  (`CardEmbedding`, índice binario `GET /api/admin/live-card-scan/index` con ETag; las que falten las calcula el escáner
  al abrirse). Preprocesado único en `lib/cards/scanEmbedding.ts` (cambiarlo = cambiar `SCAN_EMBED_MODEL` y recalcular).
  ANTES de la huella se endereza la carta (`lib/cards/scanRectify.ts`, `drawRectified`): sin eso acierta ~15 %, con eso
  ~92 %. **Versión** (`lib/cards/scanVersions.ts`): otro dibujo = huella; casi iguales (sello/marco) = comparar solo las
  zonas donde difieren; misma imagen = la que sale de tus sobres (`isPackCard`: el grupo de BOOSTER de TCGplayer del producto, NO
  `alternateArt` —hay promos LT01/ST/torneo etiquetadas «Alternate Art»—; sin producto: set + base/AA/SP/Manga/TR;
  bono 0.04, no muro; sin producto las PRB no cuentan; Double/Dash Pack y Special Set tampoco). Código empatado → zonas
  entre las 2 (`resolveCode`, nunca cambia de una del sobre a una de fuera). Nunca «segura»: acabados PRB (Reprint /
  Jolly Roger / Textured) ni DON!! normal vs dorado. «Segura» o «por confirmar» (todos los OP/EB/PRB, 3 semillas: 0 seguras
  mal, 99 % de versión; OP/EB ~97 % seguras, PRB ~40 %). Prioridad
  del dueño: lo de sus sobres SIEMPRE bien; promos con sello casi no se escanean. Cada lectura guarda foto (R2
  `card-scans/…bin`, privada) + Claude + huella en `CardScanSample`; el dueño marca ✓/✗ en el panel «Huella de imagen».

---

## 🔐 Authentication / Autenticación

### NextAuth Configuration / Configuración

Ubicación: `app/api/auth/[...nextauth]/route.js`

**Providers**:
- Google OAuth
- Discord OAuth

**Roles**:
- `USER` - Usuario normal
- `ADMIN` - Acceso a panel de administración

### Protected Routes / Rutas Protegidas

Middleware: `middleware.ts`
- `/admin/*` → Requiere rol ADMIN
- `/api/admin/*` → Requiere rol ADMIN **por defecto** (401/403 JSON). Excepciones
  explícitas en `PUBLIC_READ_API` (GET del catálogo que usan páginas públicas)
  y decks del propio usuario. Al crear rutas admin nuevas no hay que hacer nada.
- Redirección a `/login` si no autenticado
- Redirección a `/unauthorized` si no es admin

---

## 🖼️ Image Handling / Manejo de Imágenes

### Image Sources / Fuentes de Imágenes

| Fuente | Uso | Patrón |
|--------|-----|--------|
| Cloudflare R2 | Principal | `images.oharatcg.com` |
| KeyCDN | Fallback | `*.kxcdn.com` |
| DigitalOcean Spaces | Legacy | `*.digitaloceanspaces.com` |
| static.dotgg.gg | Terceros | `static.dotgg.gg` |

### Remote Patterns (next.config.mjs)

```javascript
images: {
  remotePatterns: [
    { hostname: "images.oharatcg.com" },
    { hostname: "*.r2.dev" },
    { hostname: "*.digitaloceanspaces.com" },
    // ... más patrones
  ],
  formats: ["image/webp", "image/avif"],
}
```

### Cloudflare Worker

Ubicación: `cloudflare/`
- Endpoint: `https://images.oharatcg.com`
- Funciones: WebP conversion, resizing, caching
- Headers: `cache-control: public, max-age=31536000, immutable`

---

## 📱 PWA Configuration / Configuración PWA

### Instalar la app (dueño 2026-12-23: «mejores prácticas… modal que aparezca y desaparezca bien… un lugar donde siempre se pueda descargar, iPhone y Android»)

- **Reglas puras** `lib/pwa/install.ts`: `detectDevice` (cada navegador se instala distinto: `ios-safari` Compartir →
  «Agregar a inicio» · `ios-browser` Chrome/Edge de iPhone, igual desde su Compartir · `in-app` Instagram/TikTok/Facebook
  NO instalan → «Abrir en Safari/Chrome» + «Copiar link» · `android` botón «Instalar» si el navegador lo da, si no ⋮ /
  Samsung ☰ · `desktop-chromium` · `desktop-safari` Archivo → Agregar al Dock · `desktop-other` Firefox no instala) y
  `shouldAutoPrompt` (CUÁNDO sale solo).
- **Cuándo sale solo el aviso**: SOLO en celular/tablet; nunca al entrar (1.ª visita: 60 s con la pestaña a la vista + 3
  páginas; visitas que regresan: 20 s); una vez por sesión; nunca en `/pago`, `/envio`, `/login`, `/studio`, `/admin`,
  `/overlay`, `/app`…; nunca encima de otra ventana (anuncio, login, «Más»: espera); en Android con Chrome/Edge/Samsung
  solo si el navegador ofrece el botón (si no, casi siempre ya la tiene). «Ahora no»/cerrar el que salió solo = 7 días,
  el 2.º = 30 días, al 3.º ya no sale solo. Abrirlo desde el menú y cerrarlo NO cuenta. Instalada (`appinstalled`,
  abierta como app o `getInstalledRelatedApps`) = nunca más. Memoria en `localStorage["ohara-pwa-install"]`.
- **Navegador**: `lib/pwa/installScript.ts` (script en `<head>`: guarda `beforeinstallprompt` aunque llegue antes que
  React y evita la barrita automática de Chrome) + `lib/pwa/installStore.ts` (zustand `usePwaInstall`; analytics
  `pwa_install_*` de Vercel). `components/pwa/PwaInstallHost.tsx` va una vez en ClientLayout (web pública) y pinta el aviso
  (`InstallSheet`, hoja en celular / diálogo en computadora; pasos en `InstallGuide.tsx`) y el «¡Listo!» al instalar.
- **Siempre a la mano** (no salen dentro de la app): «Instalar la app» en la hoja «Más» y en el menú de tu foto
  (`InstallAppMenuRow`), tarjeta en /perfil (`InstallAppCard`, bloque «App») y **`/app`** = página para compartir (live,
  redes: «oharatcg.com/app»): este teléfono (un toque o sus pasos), pestañas iPhone/Android/Computadora, QR en computadora,
  preguntas. Nunca promete «sin internet». Las notificaciones van aparte (ver «Notificaciones push»).
- **Íconos y arranque**: `npx tsx scripts/pwa-assets.ts` (del logo transparente sobre marino #102642): maskable 192/512
  con zona segura, apple-touch-icon y una splash por pantalla de iPhone/iPad (`lib/pwa/splash.ts`; iPhone nuevo = una
  fila + correr el script). Capturas del manifest en `public/screenshots/` (Android enseña una ficha tipo tienda).

### Notificaciones push (dueño 2026-12-24)

v1 = **mensajes escritos en Studio** + **recordatorio de Berries por reclamar** (NO «empezó el live» ni compras todavía).
Cualquiera puede activarlas; las Berries solo llegan con cuenta. Web Push = gratis (Google, Apple, Mozilla, Microsoft).

- **Llaves**: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` en Vercel (`npm run pwa:vapid` UNA vez; cambiarlas deja
  sin notificaciones a todos los suscritos; opcional `VAPID_SUBJECT`). Sin llaves todo se esconde (menú, perfil, aviso).
- **Tablas**: `PushSubscription` (una por teléfono: `endpoint` único, llaves, `userId` si tenía sesión, idioma, zona,
  `device` ios/android/desktop, `standalone`, `topics` news/berries, `failCount`), `PushCampaign` (cada envío;
  `targetUserId` si fue a una persona), `PushDelivery` (una fila por teléfono por envío: `sending → sent | failed | gone`
  + `receivedAt` / `clickedAt`), `PushNotice` (llave única para no repetir avisos automáticos) y `PushSettings` (id=1,
  JSON de los ajustes de Automáticas, `normalizePushSettings`).
- **«¡Te toca!» de los juegos** (`lib/push/gameTurn.ts`, dueño 2026-12-25): al dar acceso a una tanda, una vez por persona y tanda; abre
  /juegos. A quien tiene cuenta con notificaciones y a quien tocó «Avísame cuando me toque» (`TurnAlert`, también sin cuenta:
  `PushSubscription.customerId`; ese botón NO suscribe a novedades). Se apaga en Notificaciones → Automáticas. En /juegos no salen solos
  «¿Te avisamos?» ni el de instalar (tapaban el turno).
- **Reglas puras** `lib/push/rules.ts`: solo endpoints de los servicios reales (`isPushEndpoint`; el servidor les manda un
  POST), links solo a páginas de Ohara (`cleanPushUrl`), texto en inglés si el teléfono está en inglés y el mensaje lo trae
  (`messageFor`), `berryReminder` y `shouldOfferPush`.
- **Enviar** `lib/push/send.ts` (`deliver`, 25 a la vez): crea las `PushDelivery` ANTES de mandar (así un acuse rápido
  no se pierde); 404/410 = el teléfono ya no existe → se borra; 5 fallos seguidos → se borra.
- **¿Llegó?** (dueño 2026-12-24: «ver qué tan bien funciona»): cada notificación lleva `c` (envío), `s` (teléfono) y
  `k` = HMAC de los dos (`deliveryKey`, NEXTAUTH_SECRET, 16 letras). El service worker avisa al pintarla
  (`POST /api/push/ack` → `receivedAt`) y al tocarla (`/api/push/click` → `clickedAt`); sin `k` válida no cuenta.
  Estados en Studio: Mandada → Llegó → La abrió · Sin confirmar (Google/Apple la aceptaron y el teléfono no avisó en
  3 min: apagado, sin internet o iPhone con la app cerrada a veces) · Falló · Ya no existe.
- **Service worker propio** `worker/index.ts` (next-pwa lo compila a `public/worker-<hash>.js`, ignorado en git, y `sw.js`
  lo importa): pinta la notificación (ícono maskable + badge `public/icons/badge-96x96.png`, silueta blanca del logo:
  `npx tsx scripts/pwa-assets.ts --badge`) y manda el acuse, al tocarla abre/enfoca la página y avisa el clic, y
  `pushsubscriptionchange` la vuelve a guardar con la misma cuenta.
- **Navegador** `lib/push/pushStore.ts` (zustand `usePush`): `unconfigured | unsupported | needs-install` (iPhone/iPad sin
  instalar: en iOS SOLO llegan a la app instalada, iOS 16.4+) `| denied | ready`. `enable()` pide el permiso PRIMERO, directo
  del toque (Safari lo exige). `PushHost` (ClientLayout) vuelve a guardar el teléfono al cambiar de cuenta (una vez al día)
  y ofrece «¿Te avisamos?» (ventanita propia con «Sí, avísame»; el permiso del navegador se pide SOLO al tocarlo, porque
  su «Bloquear» es para siempre) **al entrar** (dueño 2026-12-24: 3 s a la vista). En la app instalada a todos; en el
  navegador (Android y compu) solo a quien ya regresó (`sessions ≥ 2` de la memoria de instalar) o tiene sesión; iPhone
  solo en la app instalada. UNA invitación por visita: si ya salió la de instalar, esta espera (y al revés). Dónde (al entrar · solo en la app), cuándo y prendido = Automáticas
  (`GET /api/push/config`). Una vez por sesión, nunca en las rutas silenciosas ni encima de otra ventana; «Ahora no» = 7 días, 30 días, al 3.º ya no sale solo. También: botón «Activar
  avisos» en el «¡Listo!» de instalar (Android/compu), «Notificaciones» en el menú (hoja «Más» y menú de tu foto) y tarjeta
  en /perfil (bloque «App»): Novedades · Berries por reclamar (sin sesión, «Inicia sesión») · «Apagar en este teléfono».
- **Studio → Notificaciones** (`components/studio/push/`, `GET/POST /api/admin/push`), 3 pestañas:
  - **Mandar** (`/studio/notificaciones`): cifras (teléfonos, con cuenta, novedades, % que llega y % que abren en 30 días,
    fallos), mensaje (título 60, texto 180, inglés opcional, página que abre, imagen solo Android/compu), vista previa
    iPhone/Android, a quién: Solo mis teléfonos · **Una persona** (buscador; le llega aunque tenga apagadas las Novedades) ·
    Todos · Con cuenta; mandar a todos pide confirmación. Borrador guardado solo. Historial: mandadas · llegaron · la
    abrieron · fallaron.
  - **Personas** (`/personas`, `pushPeople` / `pushPerson`): quién las tiene (cuenta + @ de Palmstreet, teléfonos, qué recibe,
    cuántas le llegan y abre en 30 días). Tocar = ficha: sus teléfonos, «Mandarle una notificación» (prueba editable) y
    «Probar su recordatorio de Berries» (`op: berry_test`, el real aunque sea fuera de horario) y «Lo que le ha llegado»
    con el estado de cada una (se refresca cada 3 s el primer minuto). Los teléfonos sin cuenta no se pueden elegir.
  - **Automáticas** (`/automaticas`, `lib/push/settings.ts`, `op: settings`, se guarda solo): recordatorio de Berries
    (prendido, horario, mínimo de ฿, urgente con N h y desde qué hora, si el +5 diario cuenta solo; ejemplos y últimas
    corridas) y «¿Te avisamos?» (prendido, dónde y cuándo).
- **Berries** (`lib/push/berriesReminder.ts`, cron `/api/cron/push-berries` a los :05 de cada hora): a quien tiene cuenta y
  Berries prendido, con lo de `pendingRewardsFor` (lo mismo que el punto dorado). UNA al día por persona (`berries:<userId>:<su
  día>`), por defecto 18:00–20:59 de SU hora; si sus lives se pierden en ≤ 12 h, desde las 9:00 (todo eso se cambia en
  Automáticas). Nunca dice cuánto valen en pesos.

### Service Worker Strategy / Estrategia del SW

Ubicación: `next.config.mjs`. **Sin precarga** (2026-12-23: antes cada visitante bajaba ~49 MB de `public/` + ~450 JS
de todas las páginas): `additionalManifestEntries: []`, `exclude: [/.*/]`, `cleanupOutdatedCaches`. Todo se guarda al
usarse (`runtimeCaching`). Workbox compara la URL COMPLETA: los patrones van con `^https?://[^/]+/_next/static/…`
(con `^\/_next` nunca aplicaban). No cachea páginas ni API (TanStack Query maneja los datos).

### Manifest

`public/manifest.json`: «Ohara TCG», `start_url` `/card-list?source=pwa` (sin redirección), `id` "/" (no cambiarlo: sería
otra app), marino `#102642` de fondo y tema, vertical (como `OrientationLock`), `launch_handler` navigate-existing,
`related_applications` webapp (para saber si ya está instalada), atajos Cartas · Carpetas · Tienda · Mi perfil. Sin
`share_target`.

---

## 🧪 Testing & Debugging / Pruebas y Depuración

### Service Worker Debugging

```bash
# Desarrollo
npm run build && npm start

# DevTools
Application → Service Workers → "Unregister" y recarga
```

### TanStack Query DevTools

- Solo disponible en desarrollo
- Botón flotante en esquina inferior izquierda
- Inspeccionar cache, queries, mutations

### Common Issues / Problemas Comunes

**Service Worker no registra:**
1. Verificar HTTPS (localhost funciona sin HTTPS)
2. Application → Clear storage → Rebuild

**Caché de imágenes no funciona:**
1. Application → Clear storage
2. Reconstruir: `npm run build`
3. Hard reload: Ctrl+Shift+F5

**Error "Cannot find name 'R2Bucket'":**
- Ya resuelto: `tsconfig.json` excluye directorio `cloudflare/`
- Vercel NO compila el worker

---

## 🚀 Deployment / Despliegue

### Vercel (Frontend)

```bash
git push origin main  # Auto-deploy
```

### Cloudflare Worker (Images)

```bash
cd cloudflare
npm run deploy:staging     # Testing
npm run deploy:production  # Producción
npm run tail              # Logs en tiempo real
```

### Environment Variables Required / Variables Requeridas

```bash
# Database
DATABASE_URL
DATABASE_URL_UNPOOLED

# NextAuth
NEXTAUTH_URL
NEXTAUTH_SECRET

# OAuth
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
DISCORD_CLIENT_ID
DISCORD_CLIENT_SECRET

# Cloudflare R2
R2_ACCOUNT_ID
R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY
R2_BUCKET_NAME
NEXT_PUBLIC_WORKER_URL

# APIs
GEMINI_API_KEY

# Live (overlay/desk)
LIVE_OVERLAY_TOKEN   # token del overlay /overlay/[token]
LIVE_DEVICE_KEY      # llave de /api/live/device (Logitech, AutoHotkey…); ver integrations/logitech/README.md
LIVE_STREAM_INGEST_KEY # llave de la extensión de Chrome → /api/live/stream/ingest (si falta, usa LIVE_DEVICE_KEY); ver integrations/chrome-extension/README.md
# (TCGplayer ya no usa llaves: precios y catálogo vienen de tcgcsv.com)

# Cobro de apartados con Mercado Pago (lib/lists/checkout.ts)
MERCADOPAGO_ACCESS_TOKEN    # credencial de PRODUCCIÓN (APP_USR-…) de tu app en mercadopago.com.mx/developers
MERCADOPAGO_WEBHOOK_SECRET  # clave secreta de Webhooks (valida x-signature); URL: /api/payments/mercadopago/webhook, evento "Pagos"
MERCADOPAGO_LABEL           # opcional: nombre de la cuenta principal en el panel
# Más cuentas (cada carpeta elige cuál recibe su dinero en «Editar carpeta»), N = 2…5:
MERCADOPAGO_ACCOUNT_N_TOKEN   # APP_USR-… de esa cuenta
MERCADOPAGO_ACCOUNT_N_SECRET  # clave del webhook de esa app; URL: /api/payments/mercadopago/webhook?cuenta=N
MERCADOPAGO_ACCOUNT_N_LABEL   # nombre que se ve (ej. «Cuenta de Ana»)
JUEGOS_URL                  # dirección del worker ohara-juegos (mesas de 4; ver cloudflare-juegos/README.md)
JUEGOS_SECRET               # llave solo de los juegos: el MISMO valor en Vercel y en el worker ohara-juegos (no es la del overlay)
# REALTIME_APP_ID / REALTIME_APP_SECRET van SOLO en el worker ohara-juegos (wrangler secret put): tu voz dentro de los juegos
BANXICO_TOKEN               # opcional: FIX oficial de Banxico; sin él se usa open.er-api.com (gratis, diario)
```

---

## 📝 Code Style Guidelines / Guías de Estilo

### TypeScript

- Usar `type` para tipos, `interface` para objetos que se extienden
- Path alias: `@/` para imports desde root
- Strict mode habilitado

### React Components

```typescript
// Nomenclatura de archivos
ComponentName.tsx        # Componente principal
ComponentName.module.scss # Estilos modulares (si aplica)

// Ejemplo de estructura
"use client";           # Si necesita hooks del cliente

import { useState } from "react";
import { useCardsQuery } from "@/hooks/queries/useCardsQuery";

interface Props {
  cardId: string;
}

export function CardComponent({ cardId }: Props) {
  const { data, isLoading } = useCardsQuery();
  // ...
}
```

### Hora: la de cada quien + la de la tienda para lo compartido (dueño 2026-12-22)

Antes todo era «America/Mexico_City» y para el dueño (Tijuana) cambiaba 2 h antes. Ahora hay DOS relojes
(`lib/time/shopZone.ts`):

- **Lo personal = hora local de cada quien**: el navegador manda su zona (`x-tz`, `timeZoneHeaders()` de
  `lib/time/localZone.ts`) y el servidor la lee con `timeZoneOf(request)` (`lib/time/requestZone.ts`; inválida = la de la
  tienda). Así va el diario de Berries (`dailyState`/`claimDaily` con `timeZone`; «ya reclamó» = tiene un día ≥ su hoy, así
  cambiar la zona del teléfono no da otro diario), «Tus compras» por día (`purchaseHistoryOf`), «Viniste al live del…» y el
  aviso de pendientes. Las fechas de la web pública (perfil, compras, intercambios, canje, Mystery) se pintan con
  `browserTimeZone()` (solo en el navegador: esos datos llegan por fetch; si una fecha se pinta en el servidor, ojo con la
  hidratación).
- **Lo que es uno para todos = hora de la tienda** `SHOP_TZ = "America/Tijuana"` (la del dueño; el dueño eligió «tu hora»
  para el ranking): ranking Rey/Yonko (lunes 00:00 a domingo 23:59, `shopWeekStart`), Berries de la semana, fin de día de un
  VIP, cumpleaños del chat, Muse y todo Studio. Tijuana cambia de horario (UTC−8/−7): nunca un desfase fijo ni «semana =
  7 × 24 h». Donde este archivo dice «hora de México» para algo compartido = hora de la tienda.
- Instantes fijos (`PURCHASES_SINCE`, `LIVES_SINCE`) no cambian; el export de Palmstreet sigue en hora de Los Ángeles.

### Idioma de la página: inglés y español (dueño 2026-12-22)

TODA la web pública va en los dos idiomas (Studio, /admin y el overlay siguen solo en español: solo los ve el dueño).
El menú (globo en escritorio, «Más» en celular) dice **«Idioma» / «Language»** primero: es el idioma de la PÁGINA, no el de
las cartas (eso es la región, y en Proxies el «idioma de las cartas» impresas, que es otra cosa).

- **Cómo se elige** (`lib/i18n/lang.ts`, puro): 1) lo que eligió en el menú (cookie `ohara-lang`, 1 año) → 2) el idioma
  de su teléfono/navegador (`Accept-Language`) si es español o inglés → 3) si su teléfono está en otro idioma, por país
  (`x-vercel-ip-country`): México = español, resto = inglés.
- **Sin parpadeo**: `app/layout.tsx` lo calcula en el servidor (`getRequestLang()` de `lib/i18n/server.ts`), pone
  `<html lang>` y lo pasa a `ClientLayout` → `I18nProvider initialLang` (UN solo proveedor arriba de todo). Cambiarlo en
  el menú escribe la cookie y hace `router.refresh()`.
- **Para traducir un texto**: `const { tx, lang, locale } = useI18n(); tx("Imprimir", "Print")` (con variables:
  `` tx(`${n} cartas`, `${n} cards`) ``; `locale` = es-MX / en-US para fechas y números). Fuera de un componente:
  `tx(lang, es, en)` de `lib/i18n/lang.ts`; en el servidor `getRequestLang()`, y en una ruta de API
  `langFromRequest(request)` para los mensajes que ve el cliente. El diccionario viejo `t(key)` (`messages.ts`) sigue para
  lo que ya lo usaba; lo nuevo usa `tx` en su mismo lugar. **Todo texto nuevo de la web pública va con `tx`.**
- Menú: `PRIMARY_NAV`/`MORE_NAV` (`components/oh/shell/nav.ts`) traen `labelEn`/`hintEn`.

### Tema Ohara (web pública)

Dueño 2026-12-20: la web pública usa el **Tema Ohara** de `docs/diseno.md` (azul marino `#102642` + dorado `#E9B83F`,
blanco para superficies, carbón `#20252D` para texto; el fondo crema `#F3EFE4` se cambió el 2026-12-21 por el gris azulado
suave `#F4F6F9` de la «hoja», ver abajo). Reemplaza los colores, letras y píldoras de Noir &
Oro (`docs/DESIGN_NOIR_ORO.md` sigue valiendo para «celular y escritorio por pieza»). Studio NO cambia (`--st-*`).

- Tokens `--oh-*` en `app/globals.css` (claro en `:root`, oscuro «Noche» = azul marino en `[data-theme="noche"]`).
  Nuevos: `heading` (títulos: marino en claro, claro en Noche), `border-strong` (#D9D5CC, botones secundarios y campos),
  `navy`, y la barra de arriba `bar` / `on-bar` / `bar-subtle` / `bar-field` (marina en los dos modos).
- `gold-ink` = texto destacado: **marino en claro, dorado en Noche**. Para títulos usar `text-oh-heading`.
- Primario = marino (en Noche, dorado). Dorado SOLO para acciones comerciales («Pagar», «Comprar») y detalles. Filtros
  activos en marino (`bg-oh-primary`), inactivos blancos con borde.
- Letra: Plus Jakarta Sans (`font-oh-display` = 700, `font-oh-sans`); `font-oh-mono` ya es la misma familia con cifras
  tabulares (no hay letra mono).
- Radios: `rounded-oh-control` 8 px (botones, inputs, selects, pestañas) · `rounded-oh-card` 12 px · `rounded-oh-modal`
  14 px · `rounded-oh-badge` 6 px. Nada de píldoras en botones; `rounded-full` solo para avatares, puntos y contadores.
- Sombras casi invisibles (`shadow-oh-card`), sin gradientes de fondo. **Sin resplandores** en los encabezados (dueño 2026-12-21:
  quitó el brillo dorado de la esquina de la banda): la banda es azul liso.
- **Modo oscuro de lo que trae colores fijos** (dueño 2026-12-21: el detalle de carta se veía blanco/mezclado en Noche):
  grises y blancos → tokens `oh-*`; acentos (azul, verde, ámbar) con la variante `noche:` (tailwind.config.ts,
  `:root[data-theme="noche"] &`), así en claro se ve igual que antes. Así quedaron CardModal, DonModal, CardPreviewDialog
  y CardDetails (solo colores: su contenido sigue siendo el original). La fruta del bloque lleva un filo claro en Noche.
  En celular el detalle también pide la familia completa de la carta (sus versiones) al abrirse, como en escritorio.
- `DisplayTitle` pone su interlineado DESPUÉS del `className` (tailwind-merge borra un `leading-*` que va antes de
  `text-[NNpx]`).

### Piezas estándar de la web pública (dueño 2026-12-20: «estandarizar todo… reutiliza componentes»)

UNA pieza por cosa, todas en `components/oh`; nada de versiones propias por página (si falta algo, se agrega ahí):

- **Encabezado = `PageBand` en TODAS las páginas principales** (dueño 2026-12-21: «mismo diseño en todas»; Cartas lleva «Juega con Ohara»):
  Carpetas y Proxies (`maxWidth="max-w-none"`), Tienda, Mystery, Cameos, Intercambios, Mis
  compras, Envío, Canje y Perfil (estos dos con su portada propia + `SheetCap`/`PageSheet`). Con `ShopHero`
  es `band`. Pestañas de la página = `BandTabs` como hijos de la banda (Carpetas). `PageHeader` queda solo para lo viejo.
  Excepción: la carpeta por dentro (/lists/[id]) conserva su encabezado compacto (dueño 2026-12-20: el alto es para la
  carpeta). En celular (dueño 2026-12-22: «las cartas se ven más pequeñas») es UN renglón (volver · título · vista
  con menú · ⋯; el precio de venta del admin va en el ⋯) y las páginas ‹ 3/22 › van en la barra de abajo junto a la venta
  (`FolderPageNav` en `FolderSaleBar`): la carpeta en celular se limita por el alto y cada renglón le quitaba tamaño.
  **Tamaño de la carpeta** (`fitFolderToArea`, `hooks/useFolderDimensions.ts`; dueño 2026-12-22: «lo mejor en todas partes»):
  celular = una página; fuera del celular se calculan una y dos páginas y gana dos solo si sus cartas miden ≥ 80 %
  (`TWO_PAGES_MIN_RATIO`; iPad vertical = una página con cartas ~2.5× más grandes, laptop/iPad horizontal = dos). El área
  se mide SIN la barra de páginas (si no, iba y venía entre las dos). Márgenes de una sola fuente: `FOLDER_FIT` y
  FolderPage usa `dimensions.pagePadding` (nada de `md:p-6`). El libro se arma una vez, ya medido (sin brinco), y en una
  página arranca en la página 1 (la cubierta sigue a un ‹). Cada casilla pide la imagen de R2 de su tamaño
  (`FolderCardImage` en CardGrid: thumb/small/medium por ancho × densidad, ~12× menos peso; si falta, la original). Título 30/40 px SIEMPRE,
  sin etiqueta arriba, una línea de explicación, acciones a la derecha, número junto al título solo si no lo dicen las
  pestañas. `ShopHero` (shop/kit) ya es solo un envoltorio de esos dos (`band` = vitrina). Regreso = `BackLink`.
- **Ancho** (dueño 2026-12-20: «Cartas, Carpetas y Proxies tienen padding diferente»): las herramientas de catálogo
  (Cartas, Carpetas, Proxies) van a TODO el ancho (`PageBand maxWidth="max-w-none"`, contenido `px-4 md:px-8`): el título
  cae en el mismo lugar en las tres. Vitrinas y lo demás de la tienda, centrado en `max-w-7xl px-4 md:px-8`.
- **Junto al título**: el número o dato va en `PageMeta` (lo pone `PageHeader`/`PageBand` con `meta`); no pasar otra
  pastilla adentro (p. ej. `NeedsLogin` ya es solo ícono + texto).
- **/card-list al hacer scroll** (dueño 2026-12-20; desde 2026-12-31 en lugar del título va «Juega con Ohara»): se va con el scroll; se
  quedan buscador, «?», Ordenar, Filtros, las vistas (Imágenes · Alternas · Descripción, a la derecha de esa fila) y los
  filtros rápidos. Sin botón de refrescar.
- **Filtros** (`components/oh/filters.tsx`): barra `SearchFilterBar` (buscador + `sort` + «Filtros») → `FilterPanel`
  (celular = hoja completa, escritorio = panel a la derecha; «Limpiar» + «Ver N …») con `FilterSection` + `FilterChoice`
  (una) / `FilterMultiChoice` (varias; listas largas con buscador y «Ver todas») / `FilterToggle`; abajo
  `ActiveFilterChips`. Nada de `<select>` nativos ni columnas de filtros.
- **Ordenar = su propio botón** (dueño 2026-12-21: «no me gusta que esté dentro de Filtros»): `SortButton` junto a
  «Filtros» (celular = ícono → hoja; escritorio = «Ordenar» o el orden elegido → menú con ✓). NUNCA dentro del panel,
  no cuenta en el número de «Filtros», no sale en las pastillas y «Limpiar» no lo toca. En /card-list, /proxies,
  /intercambios, /lists, la carpeta (/lists/[id]) y Cameos.
- **Filtros importantes a la vista** (dueño 2026-12-21, su lista: código, color, tipo, costo, rareza y efecto; colores en
  menú, no pastillas sueltas): `FilterDropdown` (botón con lo elegido → menú en escritorio / hoja con «Listo» en celular,
  con la MISMA pieza del panel). En cartas = `CardQuickFilters`: Código · Color · Tipo · Costo · Rareza · Efecto (con el
  nombre de la carta: Blocker, Rush, On Play…; se busca también en español), iguales en celular (fila que se desliza) y
  escritorio, + «Limpiar» (borra TODO, también lo del panel; en celular va primero). Con `useCardQuick()` lo que está a
  la vista NO sale en el panel, ni en las pastillas (`ActiveFilterChips hideClear`), ni en el número de «Filtros». El
  panel de cartas ya no trae «Set» (dueño: no se necesita) y «Precio que se muestra» (ADMIN) va al final (`after`).
- **Filtros de cartas en celular** (dueño 2026-12-21, eligió «A + Mostrar» en el lienzo de opciones): fila 1 = buscador +
  «Ordenar» (solo ícono) + «Más filtros» (solo ícono con número); fila 2 (se desliza, orilla desvanecida) = ✕ roja de
  «Limpiar» al principio (solo con algo prendido) · **Mostrar** (Solo legales · Solo cartas base, interruptores) · Código ·
  Color · Tipo · Costo · Rareza · Efecto, sin íconos en las pastillas. Escritorio igual, con «Limpiar» en texto al final.
  Cada filtro tiene su forma propia (`components/oh/cardFilterPickers.tsx`, también en el panel completo): Código
  agrupado (Lo más nuevo · Booster · Extra booster · Premium y promos · Mazos de inicio plegados), Color con muestras
  grandes y, con 2+, «Rojo o Azul / Rojo y Azul» (`colorsAll`: la carta trae TODOS; `?colorsAll=true` → `AND` en
  `buildWhere`/`buildDirectWhere`), Tipo y Rareza en cuadros, Costo como teclado 0–10 y Efecto con «Los más usados» + A–Z.
  Elegido = borde marino + palomita; la hoja dice «Ver N cartas». **Al bajar** en /card-list (celular; dueño 2026-12-22) se
  van el título y los filtros rápidos, pero la fila del buscador + Ordenar + Filtros se queda fija arriba. Todo con el
  scroll nativo (el encabezado va DENTRO de la lista y la fila es `sticky`, como Proxies): NADA de animar alturas, que
  hacía brincar las cartas y re-medir la cuadrícula virtual en cada cuadro (se sentía con lag); la cuadrícula del celular
  recibe `scrollMargin` = dónde empiezan las cartas. Ahí
  «Filtros» cambia según lo que se ve: arriba (filtros rápidos a la vista) abre «Más filtros» = solo los secundarios; ya
  abajo abre TODOS (y su número cuenta todos menos «Solo legales»). Abajo flota `CardsMobileBar` (marina, encima de las
  pestañas `--oh-tabbar-h`): Limpiar (todo; apagado si no hay nada) · Solo base · Legales (dorados cuando filtran) ·
  Subir. Cambiar un filtro regresa la lista arriba. El botón de subir (FAB) queda solo en escritorio. **«Limpiar» con
  «Deshacer»** (dueño 2026-12-22; barra de abajo y ✕ de los filtros rápidos): antes de borrar se guarda la foto
  (`snapshotCardFilters` / `restoreCardFilters` de `cardFilters.tsx`) y sale `UndoNotice` (`components/oh/UndoNotice.tsx`,
  la pieza estándar de «Deshacer» en la web pública) 8 s; se va también en cuanto se cambia otro filtro.
- **Filtros de cartas** (`components/oh/cardFilters.tsx`): `CardFiltersPanel` + `CardQuickFilters` + `useCardQuick` + `cardFilterChips` +
  `countCardFilters`/`clearCardFilters`. Lo usan /card-list, /proxies e /intercambios; lo propio de la página
  («Solo cartas base», precio Market/Median) entra con `before`. `FiltersSidebar`/`MobileFiltersDrawer`
  quedan solo para lo viejo (deckbuilder, admin, add-cards).
- **La hoja** (dueño 2026-12-21, eligió «Hoja + Lienzo» entre 7 opciones; luego «en todas las secciones»): la banda azul
  termina en `SheetCap` (ya viene en `PageBand`): el contenido sube como una hoja gris azulado suave (`oh-bg` #F4F6F9) con
  esquinas redondeadas (20 px celular / 28 px escritorio), y todo va en tarjetas BLANCAS encima. Entre secciones NO hay
  franjas, rayas, cápsulas con etiqueta ni trazos: separa el ritmo (mismo espacio) y el título de cada una. Si algo
  cuelga de la portada (tarjeta del perfil) = `PageSheet hang`. En Noche la hoja es más oscura que el azul, con un filo
  casi invisible (nada de dorado: se veía como un arco dibujado). Barras fijas de buscador: `oh-sticky-bar` (sin raya;
  sombra suave solo al bajar).
- **Movimiento** (dueño 2026-12-21: «premium, sin cargarlo»): entrada `oh-rise` escalonada (la banda ya la trae), secciones
  que aparecen al llegar `oh-reveal` (CSS atado al scroll, sin JS; en secciones, nunca en cada tarjeta de una lista
  larga), cartas `oh-lift` + `oh-sheen` (suben y brilla al pasar el mouse). Todo el hover solo
  con mouse (`@media (hover: hover)`) y todo se apaga con «reducir movimiento».
- **Botones**: `Button` (primary marino · secondary blanco con borde · gold solo para pagar/comprar · onBar sobre la
  banda / onBarSecondary; `Segmented onBar`) e `IconButton` (`tone="onBar"`). Controles secundarios SIEMPRE blancos con
  borde sobre la hoja.
- **Pastillas** `Chip` (con `count`), **pestañas** `Segmented` (`ShopTabs` ya lo usa), **cifras** `StatCard`
  (`ShopStat` y el `Stat` de Cameos lo usan), buscador `SearchField` (`DropdownSearch` lo usa: busca al dejar de
  escribir, sin botón «Buscar»).

### Cajones (BaseDrawer) dentro de Studio

`components/ui/BaseDrawer.tsx` usa los tokens st-* dentro de `[data-studio]` (fondo, borde, letra): con los de la web pública
salía blanco con letra clara en Noche (dueño 2026-12-22). Vale para todos los cajones de Studio (historial de Berries, VIP, unir…).

### Error tras un deploy

`app/error.tsx` y `app/global-error.tsx` (dueño 2026-12-22: «después de los cambios en perfil tronó; al refrescar ya no»):
si una página truena, recargan solas UNA vez por minuto (`lib/app/recoverOnce.ts`, solo producción) con «Cargando la
versión nueva…»; si vuelve a tronar, «Algo no cargó bien» + Recargar. Causa típica: la pestaña (o la app instalada) venía de
antes del deploy y pide archivos que ya no existen. Lo de raíz es «Skew Protection» en Vercel.

### Rendimiento: reglas (2026-12-20, auditoría del dueño: «arregla toda mala práctica»)

- **URL que solo guarda lo que ves** (vista, pestaña, carpeta elegida, detalle abierto): `window.history.replaceState`
  (o `pushState` si «atrás» debe regresar), NUNCA `router.replace/push` a la misma página: en el App Router eso le pide
  la página al servidor (RSC) y la pantalla espera la respuesta. Next 14.2 sincroniza `useSearchParams` con ambos.
- **Proveedores de la raíz con el MISMO tipo siempre**: cambiar de componente tras montar (p. ej. `QueryClientProvider`
  → `PersistQueryClientProvider`) vuelve a montar TODA la app y duplica cada pedido inicial.
- **Listas largas: una sola forma.** Nada de tabla `hidden md:block` + tarjetas `md:hidden` sobre los mismos datos:
  `useIsDesktopNow()` (lo que solo se dibuja en el navegador) o `useIsDesktopAfterMount()` (lo que viene del servidor),
  en `components/oh/useMedia.ts`.
- **Sondeos solo cuando sirven** (las ventas de la carpeta preguntan cada 5 s SOLO con ventas prendidas) y nada de pedir
  dos veces mientras carga la sesión (`status === "loading"` → esperar).

### Styling / Estilos

- Tailwind para estilos rápidos
- SCSS modules para estilos complejos (ej: `event.module.scss`)
- Variables CSS en `globals.css` para theming

---

## 🔒 Security Considerations / Consideraciones de Seguridad

1. **Middleware**: Siempre verificar rol ADMIN en rutas `/admin/*`
2. **API Routes**: Verificar sesión en rutas sensibles
3. **Env vars**: Nunca exponer keys privadas en cliente
4. **Images**: Validar uploads a R2 (tipos MIME, tamaño)

---

## 📚 Additional Documentation / Documentación Adicional

- `DEPLOYMENT-GUIDE.md` - Guía completa de despliegue
- `PWA_README.md` - Documentación de PWA
- `TANSTACK_QUERY_IMPLEMENTATION.md` - Guía de TanStack Query
- `MIGRATION-GUIDE.md` - Guías de migración
- `cloudflare/README-START-HERE.md` - Cloudflare Worker

---

## 🆘 Quick Reference / Referencia Rápida

| Task | Command |
|------|---------|
| Start dev | `npm run dev` |
| Build | `npm run build` |
| DB migrate | `npm run prisma:migrate` |
| DB studio | `npm run prisma:studio` |
| Deploy worker | `cd cloudflare && npm run deploy:production` |
| View worker logs | `cd cloudflare && npm run tail` |

---

*Última actualización: Diciembre 2026*
