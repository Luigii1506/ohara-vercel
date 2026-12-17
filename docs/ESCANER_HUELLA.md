# Escáner por huella de imagen (cómo lo hacen los escáneres rápidos)

Investigación completa: `reports/Reconocimiento rápido de cartas TCG.md` (local, no va al repo).

**Idea:** en vez de pedirle a una IA que *lea* la carta (Claude: 4–6 s, se equivoca con cartas parecidas), se
saca la «huella» de la imagen de la cámara y se busca la imagen oficial más parecida entre **todas las cartas
región US**. Así trabajan ManaBox, TCGplayer/Roca, PokeScope y TCG-AR (paper 2026 para streams con cámara cenital).

## Fases

| Fase | Qué | Estado |
|---|---|---|
| 0 · Medir | Cada lectura guarda la foto del recuadro (R2 privado) + lo que dijo Claude + ✓/✗ del dueño (`CardScanSample`). | ✅ |
| 1 · Sombra | La huella corre junto a Claude en el navegador y solo se registra; el panel «Huella de imagen (prueba)» la enseña. | ✅ |
| 2 · Manda la huella | Cuando acierte ≥ Claude con 0 errores «seguros»: sale directo al stream; Claude solo para las dudosas. | pendiente |
| 3 · Versiones | Gold vs Alternate Art (mismo arte, cambia el marco), reimpresiones y sellos: reglas + «versión por confirmar». | pendiente |

## Cómo funciona (fase 1)

- **Modelo:** DINOv2-small (`Xenova/dinov2-small`, ~88 MB fp32) con transformers.js 3.8.1 en un Web Worker con
  **WebGPU** (`components/live-scan/embedder.ts`). Se descarga una vez y queda en la caché del navegador.
- **Huella** (`lib/cards/scanEmbedding.ts`, IGUAL para cámara e imagen oficial): carta completa estirada a 224×224,
  franja «SAMPLE» de las imágenes oficiales tapada con gris (también en la cámara), CLS ‖ promedio de parches, L2,
  int8. Si cambia cualquier paso, cambia `SCAN_EMBED_MODEL` y se recalcula todo.
- **Enderezar la carta** (`lib/cards/scanRectify.ts`, puro; `drawRectified` en `embedder.ts`): es LO QUE MÁS
  importa. Con un poco de mesa en el recuadro o unos grados de giro la huella acertaba ~15 %; enderezada, **92 % top‑1
  y 97 % top‑5** (prueba sintética: 99 fotos con margen 10–22 %, ±6°, reflejo, luz, desenfoque, JPEG, contra 507
  cartas). Los fallos que quedan son la MISMA carta en otra versión (base vs Release event / AA) → fase 3. Cómo: recorte
  del recuadro + 25 % → bordes (Sobel) en una copia de 360 px → giro dominante (±10°) → el borde exterior de cada lado
  → caja con forma de carta (63×88 ±12 %) → se dibuja derecha a 224 desde la resolución grande (~4 ms). Sin caja clara
  = el recuadro tal cual (el panel dice «sin enderezar»; `embedModel` termina en `|rect` o `|zona`).
  Referencias «aumentadas» (8 fotos simuladas por carta) solo llegaron a 47 %: no se usan.
- **Índice:** tabla `CardEmbedding` (solo cartas `region = US` con imagen real). `GET /api/admin/live-card-scan/index`
  da el binario (~5.5 MB para ~7,400 cartas, con ETag). Las cartas que falten (sets nuevos, imagen cambiada) las
  calcula el propio escáner al abrirse y las sube (`?missing=1&before=<id>` + `POST`, ~5 cartas/s; el índice
  completo tardó ~25 min UNA vez): no hay que correr nada.
- **Búsqueda:** coseno contra TODAS las cartas US + bono `SCAN_SET_BONUS` (0.02) a los «Sets que abres»: empujan, no
  encierran (el error OP12-037 → OP18-057 era porque hoy Claude solo busca dentro de esos sets).
- **Medir:** cada `mode=read` crea un `CardScanSample` (foto en `card-scans/<mes>/<uuid>.bin`, extensión que el Worker
  público no sirve). El escáner le agrega lo que dijo Claude y la huella (top 5, tiempo). El dueño marca
  «Claude acertó» / «Era otra» (o elige otra versión en la etiqueta). Resumen: `GET /api/admin/live-card-scan/samples`.

## Para pasar a la fase 2

Con ~150–300 lecturas revisadas (comunes, AA, SP, TR, Manga, Gold y algunas de otros sets):
1. ¿La huella acierta al menos lo que Claude? (panel: «Revisadas N: huella acertó X · Claude Y»).
2. Umbrales: similitud mínima T y margen δ contra la segunda (empezar con δ ≈ 0.04) calibrados para **cero**
   aciertos «seguros» equivocados; lo demás va a Claude.
3. Medir el tiempo real de la huella en la Mac con OBS al aire (el panel lo enseña en ms).
