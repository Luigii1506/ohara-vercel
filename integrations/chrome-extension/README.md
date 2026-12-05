# Ohara Live — extensión de Chrome (Palmstreet)

Lee el chat del broadcast de Palmstreet (`seller.palmstreet.com/seller/broadcast…`)
y lo manda a Ohara. Allí se arma la **cola de compras**, las **encuestas por
emoji/palabra** y el feed de chat: `/admin/live-stream`.

```
Pestaña del broadcast (con tu sesión de Palmstreet)
  inject.js   (mundo de la página) escucha el WebSocket wss.palmstreet.com/socket.io
  content.js  junta los frames y cada 1 s los pasa al service worker
  background.js  POST {baseUrl}/api/live/stream/ingest  (Bearer <llave>)
                    ▼
Ohara: lib/live-stream/palmstreet.ts (parser) → LiveStreamEvent
       → cola de compras (LiveStreamOrder) · votos (LiveStreamPollVote)
```

La extensión **solo lee**: no manda nada a Palmstreet ni usa tu sesión para
otra cosa. El parser vive en el servidor, así que si Palmstreet cambia el
formato se corrige en Ohara **sin reinstalar** la extensión (los eventos que
no se entienden aparecen en la pestaña *Depurar* del panel).

## Instalar (modo desarrollador, sin Chrome Web Store)

1. Abre `chrome://extensions` y prende **Modo de desarrollador** (arriba a la derecha).
2. **Cargar descomprimida** → elige esta carpeta `integrations/chrome-extension`.
3. Fija el ícono (🧩 → 📌) y ábrelo:
   - **URL de Ohara**: `https://www.oharatcg.com` (producción; con `www`: sin él hay una redirección que pierde la llave) o `http://localhost:3000` (dev).
   - **Llave**: el valor de `LIVE_STREAM_INGEST_KEY` (o `LIVE_DEVICE_KEY`) de ese entorno.
   - **Guardar** → **Probar conexión** debe decir "Conexión OK".
4. **Recarga la pestaña del broadcast** (la extensión se engancha al cargar la página).
5. El badge del ícono dice **ON** cuando está enviando y **ERR** si algo falla.

Tras editar los archivos de la extensión: `chrome://extensions` → ↻ en la
tarjeta de Ohara Live, y recarga la pestaña de Palmstreet.

## Consejos

- Deja la pestaña del broadcast abierta durante el live (es la que lee el chat).
- Desactiva el ahorro de memoria para ese sitio: `chrome://settings/performance`
  → "Mantener siempre activos estos sitios" → `seller.palmstreet.com`.
- **Respaldo: leer compras de la pantalla** (apagado por defecto): además del
  WebSocket, detecta en el DOM los avisos `X purchased "…"`. El servidor descarta
  duplicados, pero el chat de Palmstreet es una lista virtualizada, así que úsalo
  solo si el WebSocket deja de funcionar.

## Servidor

| Pieza | Archivo |
|---|---|
| Ingesta (Bearer key) | `app/api/live/stream/ingest/route.ts` |
| Parser de Palmstreet | `lib/live-stream/palmstreet.ts` |
| Guardado + procesadores | `lib/live-stream/ingest.ts` |
| API del panel (ADMIN) | `app/api/admin/live-stream/route.ts` |
| Panel | `app/admin/live-stream` → `components/live-stream/LiveStreamClient.tsx` |

Variable de entorno: `LIVE_STREAM_INGEST_KEY` (si no existe se acepta `LIVE_DEVICE_KEY`).
