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
| 2 · Manda la huella | «Huella primero» (ajuste, prendido; dueño 2026-12-17 «lo más rápido posible»): huella SEGURA → sale al instante; si duda, Claude. Claude corre por detrás para comparar y avisa «Ojo: Claude leyó…» si no coincide. | ✅ |
| 3 · Versiones | La huella da el código; entre sus versiones: otro dibujo = huella, casi iguales = zonas, misma imagen = la de tus sobres; «versión por confirmar» si no es claro. | ✅ |

**Huella primero** (`scan` en `LiveScanClient.tsx`): huella y Claude arrancan con el MISMO cuadro. Si la huella está
segura y la carta se enderezó, `GET /api/admin/live-card-scan?ids=` trae la carta (y sus gemelas) con precio y sale
(etiqueta «Huella · 0.x s»); la siguiente lectura ya puede empezar. Claude termina por detrás: guarda la muestra para
el panel y, si leyó otra carta, avisa. Al abrir el escáner se precargan las versiones de los sets que abres
(`warmSets`) para que la primera lectura no espere imágenes. Apagar el ajuste = todo como antes (Claude decide).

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
- **Búsqueda:** coseno contra TODAS las cartas US + bono `SCAN_SET_BONUS` (0.04) a **lo que sale de tus sobres**
  (`isPackCard`: la carta está en el grupo de BOOSTER de TCGplayer de un set que abres, `boosterSetsOfGroup`; sin
  producto de TCGplayer: set + versión base/AA/SP/Manga/TR): empujan, no encierran (el error OP12-037 → OP18-057 era porque hoy Claude solo busca dentro de esos sets).
- **Medir:** cada `mode=read` crea un `CardScanSample` (foto en `card-scans/<mes>/<uuid>.bin`, extensión que el Worker
  público no sirve). El escáner le agrega lo que dijo Claude y la huella (top 5, tiempo). El dueño marca
  «Claude acertó» / «Era otra» (o elige otra versión en la etiqueta). Resumen: `GET /api/admin/live-card-scan/samples`.

## Para pasar a la fase 2

Con ~150–300 lecturas revisadas (comunes, AA, SP, TR, Manga, Gold y algunas de otros sets):
1. ¿La huella acierta al menos lo que Claude? (panel: «Revisadas N: huella acertó X · Claude Y»).
2. Umbrales: similitud mínima T y margen δ contra la segunda (empezar con δ ≈ 0.04) calibrados para **cero**
   aciertos «seguros» equivocados; lo demás va a Claude.
3. Medir el tiempo real de la huella en la Mac con OBS al aire (el panel lo enseña en ms).

## Versiones (`lib/cards/scanVersions.ts`, `components/live-scan/versionClient.ts`)

Prioridad del dueño (2026-12-17): **lo que sale de los sobres que abre debe salir bien SIEMPRE**; promos con sello
(Pre-Release, Judge, Release event, Winner…), reimpresiones y aniversarios casi no se escanean.

0. **Qué sale de un sobre lo dice TCGplayer, no `alternateArt`**: la BD tiene como «Alternate Art» del set OP12 promos
   de LT01, ST-32 y torneos (mismo arte + sello). El índice trae `pack` = sets del grupo de booster de su producto
   («OP18: …» sí; «… Release Event Cards», starters, LT01 y «Promotion Cards» no). Con eso las 3 «seguras» equivocadas
   de OP12-027/028 desaparecieron.
1. Las versiones US del código se agrupan: misma imagen (`TWIN_DIFF`) = gemelas → gana la del sobre, si no la base.
2. Si la huella prefiere un grupo por ≥ `EMBED_CLEAR` (0.04) es otro dibujo (base vs AA/Manga/SP): decide la huella.
3. Si quedan casi iguales (sello, marco, firma): **zonas** = se compara la foto solo donde esas versiones difieren
   (160 px, desenfocada, igualada en luz/color, un reflejo no decide). Una versión que no sale de sobres gana solo si
   se ve claramente (`PROMO_RATIO`).
4. **Segura** = la segunda opción queda lejos (`SURE_RATIO`), las gemelas no dejan duda y el código le saca ≥
   `CODE_SURE_MARGIN` (0.03) a cualquier otro código. Si no: «versión por confirmar» (luego: Claude o elegir con un toque).
5. **Código empatado** (`resolveCode`): si la huella no le saca 0.03 al segundo código, se comparan las dos cartas por
   zonas (`codeTieBreak`). Solo cambia de código con ventaja ≥ `CODE_TIE_RATIO` (1.5) y nunca de una carta del sobre a
   una de fuera (`tieFlips`); el código queda seguro si la ganadora es del sobre y la ventaja es clara.
6. **Lo que la cámara NO puede ver** (nunca «segura», se ofrecen las otras para elegir con un toque):
   - Acabados PRB (`FINISH_VERSIONS`: Reprint, Jolly Roger Foil, Textured Foil): mismo dibujo, cambia el brillo.
   - DON!! normal vs dorado del mismo personaje (cambia el color; la luz lo engaña).
   - Una promo / Pre-Errata que la huella prefiere habiendo una del sobre: deciden las zonas con preferencia por el sobre.
7. **Datos**: gemelas = primero la que tiene producto de TCGplayer (la BD trae duplicados sin producto: «base de PRB01»,
   DON!! de PRB). Sin producto, las PRB NO cuentan como del sobre. Dentro del grupo de un booster, los productos
   `NON_BOOSTER_PRODUCT` (Double Pack, Dash Pack, Special Set) tampoco.

Prueba 2026-12-17 con el índice REAL (7,387 cartas US; fotos simuladas: margen, ±6°, reflejo, luz, desenfoque, JPEG):

| 426 cartas de sobre (OP12, OP18, EB05) | Versión correcta | Seguras | Seguras equivocadas |
|---|---|---|---|
| Solo huella (sin zonas) | ~85 % | — | — |
| Huella + zonas + sobres, carta 420–640 px | 98.6 % | 93.5 % | **0** |
| + votación de 3 cuadros | 99.5 % | 85 % | **0** |
| + votación, carta chica 300–420 px | 94.2 % | 63 % | **0** |

**Todos los sets** (2026-12-17; OP01–OP18, EB01–EB05, PRB01–02; 674 cartas de sobre por corrida, cada una con SOLO su
set abierto; 3 semillas):

| | Código | Versión | Seguras | Seguras equivocadas |
|---|---|---|---|---|
| Antes de las reglas 5–7 | 99.5 % | 96.6 % | 90 % | 2 (acabados PRB) |
| Con las reglas 5–7 | 99.7 % | 98.6–99.2 % | 86–88 % | **0 / 0 / 0** |

- OP y EB: ~97 % seguras (dentro de cada booster no hay dos cartas con la misma imagen).
- PRB: ~40 % seguras — es lo esperado: Reprint / Jolly Roger / Textured son la misma imagen; ahí decide un toque.

- **La carta GRANDE en cámara** (escena de zoom) es lo que más ayuda.
- Lo que falla son cartas de otro código con el MISMO dibujo (reimpresiones OP18-014 / OP14-050): salen «por confirmar».
- Las promos con sello que en la imagen oficial se ven idénticas a la base salen como la base (decisión: prioridad a los
  sobres).

## En el live real (17–18 dic) NO funcionó todavía

31 lecturas con huella: **0** coincidieron con Claude. Similitudes 0.50–0.74 y siempre las mismas cartas «imán»
(DON!!, OP02-034, EB05-002). 2 salieron «seguras» y mal (al instante, en vivo). Las fotos guardadas lo explican:

- **El recuadro abarcaba toda la mesa** (cajas, árbol, sobres, manos): la carta ocupa una fracción chica o no está.
  La huella compara la imagen entera contra la oficial: sin la carta llenando el recuadro no hay nada que encontrar.
- **Carta en la mano** (mica, dedos encima, inclinada hacia la cámara): el enderezador solo corrige giro plano ±10°,
  no perspectiva; falló en 19/31 (`zona` = sin enderezar). Las pruebas sintéticas no tenían mica, manos ni perspectiva.

Arreglo inmediato: `SCAN_SURE_MIN_SCORE` (0.85, coseno sin bono): sin eso la huella NO manda (decide Claude).
Siguiente: recuadro pegado a un lugar fijo de la mesa (o la escena de zoom) + enderezar con perspectiva (4 esquinas →
homografía) + medir con lecturas reales revisadas (✓/✗) antes de volver a dejarla decidir.
