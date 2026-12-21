# Ohara Studio — Design System v2.1 «Marfil y Tinta» (+ modo «Noche»)

> Guía única de diseño para todas las vistas dentro de `/studio/*`.
> Decisión del dueño (2026-12-20): **Marfil y Tinta** es el tema de Studio y **Noche** es su modo oscuro.
> Referencia visual: lienzo «Ohara Studio: propuestas de diseño» (A = Marfil y Tinta, B = Noche).
> Reemplaza a la v1 (zinc estilo Linear/Vercel). Mientras dure la migración (§11) las vistas viejas siguen en zinc;
> **todo lo nuevo o lo que se toque se escribe con los tokens `st-*` de esta guía.**
>
> **v2.1 (dueño, 2026-12-20): el layout.** Después de comparar «Hoy» contra «Propuesta» vista por vista (lienzo «Ohara
> Studio: hoy vs propuesta»), el dueño pidió que TODAS las secciones sigan las mismas reglas de acomodo: encabezado de una
> línea, un solo estilo de pestañas, filtros en una barra con chips, un solo botón principal por pantalla, seleccionado =
> borde oro, avisos en una línea y tablas donde se comparan números. Están en §6.1 (anatomía de una vista) y en §7–§8.

---

## 1. Principios (no negociables)

1. **Claro, cálido y sereno.** Studio es una herramienta de trabajo: se lee rápido, no cansa y no compite con las cartas.
2. **Un tema, dos modos.** Marfil (claro, por defecto) y Noche (oscuro). Las MISMAS clases sirven para los dos: el color
   vive en variables CSS (`--st-*`) y el modo solo cambia sus valores. **Nunca** escribir `dark:` ni un hex suelto en
   una vista de Studio.
3. **Tinta = acción, oro = dónde estás, color = estado.**
   - La acción principal es **tinta** (máximo contraste: negro en Marfil, luz en Noche).
   - El **oro** solo marca la ubicación (sección activa, pestaña activa) y lo destacado; nunca un estado.
   - Rojo, verde, ámbar y azul solo dicen **estados** (en vivo/error, listo, pendiente/alerta, en revisión/info).
4. **Cero encabezados duplicados.** `StudioShell` es dueño del título y la descripción de la sección
   (`label` + `hint` de `lib/studio/nav.ts`). Las vistas no repiten `<h1>`, ni pestañas, ni botón «← Volver» a su
   propia sección.
5. **Aprovechar el espacio.** Tablas y listas de trabajo a todo lo ancho (`max-w-[1440px]`); nunca en `max-w-3xl`.
6. **Sin botones «Guardar».** Todo se guarda solo (regla del dueño); se confirma con un aviso discreto.
7. **Una sola acción principal por pantalla** (v2.1). El botón de tinta es LA acción de la pantalla (Despachar,
   Empacar todo, Preparar N); lo que se repite en cada fila es `secondary` o `ghost`.
8. **Movimiento con propósito.** Animaciones cortas (150–500 ms) que explican un cambio; siempre con
   `prefers-reduced-motion`.

---

## 2. Los dos modos

| | **Marfil** (claro) | **Noche** (oscuro) |
|---|---|---|
| Cuándo | Por defecto. Trabajo de día, empaque, envíos, clientes | Lives largos de noche, cuarto oscuro junto a OBS |
| Fondo | Marfil cálido `#F6F4EF` | Casi negro `#0E0E11` |
| Tarjetas | Papel blanco `#FFFFFF` | Panel `#17171B` |
| Acción principal | Tinta `#1A1814` | Luz `#EDEDF0` |
| Oro | `#B8862B` (texto `#8A6110`) | `#E2C275` |

**Cómo se elige y se guarda**
- Botón sol/luna en la barra de arriba de `StudioShell` (junto a «Voz») + opción en `/studio/ajustes`:
  **Marfil · Noche · Como el sistema**.
- Se guarda en `localStorage["ohara-studio-theme"]` = `"marfil" | "noche" | "sistema"` (por defecto `"marfil"`).
- Se aplica con `data-studio-theme="noche"` en el contenedor raíz de Studio (el `div` de `app/studio/layout.tsx`),
  NUNCA en `<html>`: la web pública no cambia.
- Un script en línea en `app/studio/layout.tsx` pone el atributo ANTES de pintar (sin parpadeo), ver §10.3.

**Lo que NO cambia de modo**
- El **overlay de OBS** y su **vista previa** (iframes de `/overlay/...`): conservan su propio estilo.
- Imágenes de cartas, avatares y videos: nunca filtros ni opacidad por modo.
- Colores propios del dominio: opciones de encuesta, lugares del Break de colores y colores de carpeta.

---

## 3. Tokens de color

Todos los tokens se usan como clases de Tailwind `*-st-<token>` (ej. `bg-st-surface`, `text-st-ink`,
`border-st-border`). Definición técnica en §10.

### 3.1 Superficies y texto

| Token | Marfil | Noche | Uso |
|---|---|---|---|
| `st-canvas` | `#F6F4EF` | `#0E0E11` | Fondo de la app |
| `st-sidebar` | `#EFECE4` | `#0A0A0C` | Barra lateral (escritorio) y barra de abajo (celular) |
| `st-surface` | `#FFFFFF` | `#17171B` | Tarjetas, barra de arriba, inputs, popovers, tablas |
| `st-raised` | `#FFFFFF` | `#1E1E23` | Popovers, menús y cajones (en Noche se separan del panel) |
| `st-muted` | `#EFECE4` | `#1E1E23` | Pista del segmentado, pie de tarjeta, chips neutros, item activo en Noche |
| `st-hover` | `#FAF8F3` | `#1C1C21` | Hover de filas y de items de menú |
| `st-border` | `#E4DED2` | `#2A2A31` | Bordes de tarjeta, input y divisor principal |
| `st-border-soft` | `#EFEBE3` | `#222228` | Divisores internos (filas de lista o tabla) |
| `st-ink` | `#1A1814` | `#EDEDF0` | Texto principal: títulos, nombres, valores |
| `st-text` | `#3E3A33` | `#C9C9D1` | Texto normal de controles y celdas |
| `st-subtle` | `#6B655A` | `#9A9AA4` | Descripciones, etiquetas, horas (pasa 4.5:1 sobre canvas y surface) |
| `st-faint` | `#9A9488` | `#6E6E78` | SOLO placeholders, deshabilitado e íconos decorativos (no para texto que hay que leer) |

### 3.2 Acción y marca

| Token | Marfil | Noche | Uso |
|---|---|---|---|
| `st-primary` | `#1A1814` | `#EDEDF0` | Fondo del botón principal, item activo del menú (Marfil) |
| `st-on-primary` | `#F6F4EF` | `#0E0E11` | Texto sobre `st-primary` |
| `st-primary-hover` | `#2E2A23` | `#FFFFFF` | Hover del principal |
| `st-gold` | `#B8862B` | `#E2C275` | Raya de pestaña activa, ícono de sección activa, indicadores |
| `st-gold-ink` | `#8A6110` | `#E2C275` | Texto en oro (links, «Destacado») sobre surface |
| `st-gold-soft` | `#F5EAD2` | `#2B2618` | Fondo del botón «Destacado», avatar por defecto, chip Mystery |
| `st-on-gold` | `#1A1405` | `#1A1405` | Texto sobre `st-gold` lleno (logo, CTA dorada) |
| `st-focus` | `#B8862B` | `#E2C275` | Anillo de foco (al 35 %) |

### 3.3 Estados (semánticos)

Cada estado tiene 5 tokens: `-ink` (texto), `-soft` (fondo), `-line` (borde), `-dot` (punto/ícono) y `-strong`
(fondo lleno: botón «danger», chip sólido; su texto va en `text-st-on-strong`). En Marfil `-strong` es el tono oscuro
del estado y `st-on-strong` es blanco; en Noche `-strong` = `-dot` y `st-on-strong` es casi negro.

| Estado | Significa | Marfil ink / soft / line / dot | Noche ink / soft / line / dot |
|---|---|---|---|
| `st-live` | En vivo, error, destructivo | `#B0213A` / `#FCE8EA` / `#F3C7CD` / `#D7263D` | `#FF8A96` / `#2A1519` / `#5A2630` / `#FF6B7A` |
| `st-ok` | Listo, empacada, conectado | `#1F7A4D` / `#E3F4EA` / `#BFE3CD` / `#2E9E63` | `#4ADE9B` / `#12261C` / `#1F4A34` / `#4ADE9B` |
| `st-warn` | Pendiente, faltan datos, alerta | `#8A5A00` / `#FBF0D9` / `#EED9A8` / `#D69A1F` | `#F7C25C` / `#2A2212` / `#5A4520` / `#F7C25C` |
| `st-info` | En revisión, en curso, información | `#1F5F99` / `#E5F0FA` / `#C3DCF2` / `#3B82C4` | `#7CC4FF` / `#121F2C` / `#1F3E5C` / `#7CC4FF` |

**Sombra**: `--st-shadow` (tinta en Marfil, negro en Noche) alimenta `shadow-st-xs|card|pop`.

**Sobre `bg-st-primary`** (tarjeta de tinta, botón elegido, aviso «Deshacer»): todo lo de adentro va en
`st-on-primary` con opacidad (`text-st-on-primary/60`, `bg-st-on-primary/10`), nunca `text-white`, `st-subtle` ni colores
de estado: en Noche `st-primary` es claro y se invierte.

**Sobre video/cámara** (`bg-black` fijo, el contenido es imagen): `text-white/…`, `border-white/…` y los `-dot` (brillan en
los dos modos). Es la única excepción a «solo tokens».

**Canales de venta** (chips): **Mystery** = oro (`st-gold-soft` + `st-gold-ink`), **Carpeta** = info, **Stream** =
neutro (`st-muted` + `st-text`).

---

## 4. Tipografía

- **Geist Sans** para todo y **Geist Mono** para códigos de carta (`OP01-120`), lugares de carpeta
  (`Pág 4 · F1 · C2`), horas, relojes, números de guía y atajos de teclado.
  Paquete `geist` (Vercel): `import { GeistSans } from "geist/font/sans"` y `GeistMono` de `geist/font/mono`;
  Next 14.2 no lo trae en `next/font/google`. Se aplican SOLO en `app/studio/layout.tsx`.
- `antialiased` y `font-variant-numeric: tabular-nums` (`tabular-nums`) en precios, contadores, porcentajes y relojes.

| Rol | Tamaño / alto | Peso | Clase |
|---|---|---|---|
| Cifra grande (KPI) | 30 / 33 px, `-0.02em` | 650 | `text-[30px] leading-[1.1] font-semibold tracking-tight tabular-nums` |
| Título de sección (barra) | 18 / 24 px | 650 | `text-lg font-semibold` |
| Título de tarjeta | 15 / 20 px | 600–650 | `text-[15px] font-semibold` |
| Texto normal | 14 / 20 px | 400–500 | `text-sm` |
| Secundario | 13 / 18 px | 400–500 | `text-[13px] text-st-subtle` |
| Pie / etiqueta | 12 / 16 px | 500–600 | `text-xs` |
| Etiqueta de grupo (mayúsculas) | 11–12 px, `0.1em` | 600 | `text-[11px] font-semibold uppercase tracking-[0.1em] text-st-subtle` |
| Mono | 12 px | 400–500 | `font-mono text-xs` |

Pesos permitidos: 400, 500, 600, 650 (KPI y títulos). Nada de `font-black`.

---

## 5. Forma, alturas y sombras

| Elemento | Altura | Radio |
|---|---|---|
| Barra de arriba de `StudioShell` | `h-14` (56 px): título · pestañas · píldoras, en UNA línea | — |
| Pestañas dentro de una vista (`StudioTabs`) | `h-11` (44 px) | — |
| Chip de filtro (`StudioChips`) | `h-8` (32 px) | `rounded-full` |
| Botón / input / select estándar | `h-9` (36 px) | `rounded-st` (10 px) |
| Botón compacto / segmentado | `h-8` (32 px) | `rounded-st-sm` (8 px) |
| CTA principal (Despachar, Empacar todo) | `h-10` (40 px) | `rounded-st` |
| Item del menú lateral | `h-[38px]` | `rounded-st-sm` |
| Chip de estado (badge) | `h-6` (24 px) | `rounded-md` (6 px) |
| Píldora de estado en la barra (En vivo, OBS) | `h-[30px]` | `rounded-full` |
| Tarjeta de cifra (stat) | — | `rounded-st-md` (12 px) |
| Tarjeta / panel / cajón | — | `rounded-st-lg` (14 px) |
| Miniatura de carta | 40×56 (lista), 30×42 (tabla) | `rounded` (4 px) |

- Las cajas de texto (inputs, selects) NUNCA son `rounded-full`. Píldoras redondas solo para estados en la barra y para
  los chips de filtro.
- **Sombras** (tokens): `shadow-st-xs` controles (`0 1px 2px` tinta 6 %), `shadow-st-card` hover de tarjeta en Marfil
  (`0 10px 30px -12px` tinta 25 %), `shadow-st-pop` popovers. En **Noche** la tarjeta en hover no lleva sombra
  negra: borde `#4A4335` + brillo dorado suave (`0 0 0 1px` oro 18 %, `0 18px 40px -20px` oro 35 %).
- **Prohibido**: `rounded-3xl`, `shadow-xl`/`2xl` en tarjetas normales, gradientes de fondo, tarjetas con borde
  izquierdo de color, emojis como íconos (usar `lucide-react`), mezclar alturas `h-9`/`h-10`/`h-11` en una misma fila.

---

## 6. Espaciado y layout

- Escala de 4 px. Huecos: `gap-2` (8) entre controles, `gap-3.5` (14) entre cifras, `gap-4`/`gap-[18px]` entre bloques.
- **Página** (`StudioPage`): `w-full max-w-[1440px] mx-auto px-4 py-5 sm:px-7 sm:py-6 flex flex-col gap-[18px]`.
- **Formularios / ajustes** (`StudioPage size="narrow"`): `max-w-4xl`.
- **Espacios divididos** (`/studio/en-vivo`, escáner): `flex-1 min-h-0 w-full`; paneles separados por
  `border-st-border`; las barras de las dos columnas comparten `h-11 border-b border-st-border bg-st-surface`.
- **Padding de tarjeta**: `px-[18px] py-3.5` encabezado, `px-[18px] py-2.5` filas, `p-5` tarjeta sola.
- **Celular**: la barra lateral pasa abajo (5 secciones + «Más»); filas que no caben hacen `flex-wrap`; tablas anchas
  en una caja con `overflow-x-auto`. Áreas táctiles ≥ 44 px.

### 6.1 Anatomía de una vista (v2.1, todas las secciones)

De arriba abajo, siempre en este orden; lo que no aplica se omite:

1. **Encabezado** — lo pone `StudioShell` (§7.2). La vista no agrega título, descripción, pestañas ni «← Volver».
2. **Barra de control** (si la vista tiene un «objeto» que se elige y se prende: pool de Mystery, live): selector a la
   izquierda (`h-10`), interruptor compacto (`role="switch"`), ajustes `secondary`, links (`ghost`/`secondary`) a la
   derecha. Una sola fila; nunca tarjetas grandes de «Vendiendo / Pausado».
3. **Avisos** — `StudioAlerts` (§8.5): el más importante en una línea con su acción; el resto detrás de «+N avisos».
4. **Cifras** — `StudioStatStrip` (§8.7): UNA tira con divisores, no 4–6 tarjetas sueltas. Si hay barra de progreso,
   va en la misma tarjeta que la tira.
5. **Barra de filtros** — UNA fila, siempre igual: **buscador → chips de filtro (con conteo) → | → a la derecha: vista,
   orden, periodo y refrescar** (`ghost icon-sm`). Varias familias de chips se separan con `StudioDivider`. En celular la
   fila hace `flex-wrap`; si la lista es larga la barra es `sticky top-0` con `bg-st-canvas/95 backdrop-blur`.
6. **Contenido** — tabla si se comparan números entre filas (clientes, historial, ventas), lista compacta si se trabaja
   fila por fila (empaque), cuadrícula si lo importante es la imagen (cartas).
7. **Acción principal** — un solo `primary` (en la tarjeta «Ahora», en la barra de selección «Preparar N», en el pie de
   un panel). Todo lo que se repite por fila: `secondary` (la acción de la fila) o `ghost` (lo demás).

**Patrones ya hechos (copiar de aquí):**
- **Mesa de control** (`LiveDeskClient`): cuadrícula de cartas = imagen sola `rounded-[10px]` sin caja; precio en una
  pastilla mono sobre la imagen (abajo a la derecha, `bg-black/75 text-white`: va sobre imagen, el blanco fijo se
  permite); debajo nombre 12.5 px semibold y «`código` · versión» en mono; la que está en pantalla lleva
  `ring-[3px] ring-st-live-dot ring-offset-2`. Links secundarios (TCGplayer) aparecen al pasar el mouse.
- **Fila de compras** (`OrdersPanel` → `NowCard`): etiqueta «Ahora» en oro, avatar 44 px, nombre 17 px, producto · hora
  en mono, «Despachar» `primary lg` a todo lo ancho (`h-11`) + deshacer `h-11 w-11`; pie «Sigue X · N en fila · $».
- **Panel del stream** (`LiveStreamClient`): dos columnas desde `xl` (trabajo | chat fijo `sticky`); el aviso de la
  extensión vieja vive SOLO en la píldora del encabezado.
- **Mystery** (`MysteryAdminClient` → `PoolHero`): barra de control (§6.1-2) + tarjeta con progreso y tira de cifras +
  `StudioTabs` con íconos y puntos de estado.
- **Empaque** (`PackingClient`): fila compacta = casilla (`role="checkbox"`) · miniatura 40×56 · nombre + código y
  lugar en mono · etiqueta de canal · estado en texto con punto (ancho fijo). Cada comprador con progreso «3/5 empacadas»
  + barra fina en lugar de un chip.
- **Clientes** (`CustomersClient`): tabla en escritorio (`StudioTable`), lista en celular; «¿Misma persona? N» es un
  botón de la barra que abre el bloque, no una tarjeta fija arriba.
- **Historial** (`LivesTab`): tira de cifras, chips, fila de encabezados por mes y «Revisar» `ghost`.

---

## 7. El marco: `StudioShell`

### 7.1 Barra lateral (escritorio, 236 px)
- Fondo `st-sidebar`, borde derecho `st-border`, `px-3.5 py-5`.
- Arriba: logo (cuadro 32 px `rounded-[9px]` `bg-st-primary` con «O» en oro) + «Ohara Studio» / «Panel del stream».
- **Menú agrupado** (tomado de Noche, decisión 2026-12-20), etiquetas de grupo en mayúsculas `text-st-subtle`:
  - **Durante el live**: En vivo · Mystery 24/7 · Ranking · Muse
  - **Ventas y envíos**: Pedidos · Generar guía · Clientes
  - **Archivo**: Historial · Archivos · Ajustes
  Los grupos van en `lib/studio/nav.ts` (campo `group`); una sección nueva se agrega ahí con su grupo.
- Item: ícono lucide 18 px (trazo 1.8) + texto `text-sm font-medium`, `h-[38px] px-2.5 rounded-st-sm`.
  - Normal: `text-st-text hover:bg-st-hover hover:text-st-ink` (Noche: `text-st-subtle`).
  - **Activo** (v2.1, igual en los dos modos): `bg-st-raised text-st-ink font-semibold` + borde interior
    `st-border` + sombra `xs`, ícono en `text-st-gold` y una **raya oro de 3 px** a la izquierda del item. Ya NO es un
    bloque negro (en Marfil gritaba más que la acción principal). Clase `st-nav-active` (§10.2).
- Modo «immersive» (`/studio/en-vivo`): solo íconos (64 px) con su nombre en `title`/`aria-label`.

### 7.2 Barra de arriba (`h-14`, `bg-st-surface`, `border-b border-st-border`, `px-7`) — UNA línea
- Izquierda: título de la sección (`text-lg font-semibold text-st-ink`). La descripción (`hint`) ya NO se escribe:
  va en el `title` del título (tooltip) y en un `sr-only`.
- Centro: divisor de 18 px y las **pestañas de la sección** (`tabs` de `lib/studio/nav.ts`) en la misma línea (§7.3).
  En celular, las secciones normales las pasan a una segunda fila (`md:hidden`, con scroll horizontal); las
  «immersive» las mantienen en la línea con su nombre corto (`short`).
- Derecha, en este orden, píldoras `h-[30px]` de 13 px:
  1. **En vivo** `bg-st-live-soft text-st-live-ink` con punto que late + reloj en mono (solo al aire).
  2. **Extensión 0.x** y **OBS**: borde `st-border`, punto `st-ok-dot` (o `st-warn-dot` si está vieja o no se ve).
  3. **Voz**: prendida = `bg-st-primary text-st-on-primary`; apagada = secundaria.
  4. **Modo** sol/luna (botón ícono 30 px, `aria-label="Cambiar a modo Noche"`).

### 7.3 Pestañas — UN solo estilo: raya oro abajo
- Pestañas de sección (en la barra de arriba, `StudioShell`) y pestañas dentro de una vista (`StudioTabs`) se ven
  igual: texto `text-[13px]`/`text-sm font-medium text-st-subtle`; activa `font-semibold text-st-ink` con raya inferior
  de 2 px `bg-st-gold`. Número opcional en mono 11 px (`text-st-gold-ink` en la activa, `text-st-subtle` en las demás);
  punto de estado opcional (`dot`: warn / live).
- **Nunca** pestañas con fondo, pastilla o caja. Lo que filtra una lista NO son pestañas: son chips (§8.3).
- Debajo de `xl` se usa el nombre corto (`short`) si lo tiene.

---

## 8. Componentes (`@/components/studio/ui`)

Todas las vistas importan de aquí. Los nombres no cambian; cambian sus clases a tokens.

### 8.1 Botones — `StudioButton`
| Variante | Clases | Uso |
|---|---|---|
| `primary` | `bg-st-primary text-st-on-primary hover:bg-st-primary-hover font-semibold` | LA acción principal de la pantalla (Despachar, Empacar todo, Preparar N, pie de un panel). **Nunca** repetida en cada fila |
| `secondary` | `bg-st-surface text-st-text border border-st-border hover:bg-st-hover hover:text-st-ink` | Acciones de apoyo (Abrir ficha, Regresar) |
| `ghost` | `text-st-subtle hover:bg-st-hover hover:text-st-ink` | Acciones de bajo peso, en menús y barras |
| `gold` *(nueva)* | `bg-st-gold-soft text-st-gold-ink font-semibold hover:brightness-95` | Lo destacado que no es urgente (Probar en OBS, Ver Mystery) |
| `danger` | `bg-st-live-dot text-white` | Solo para confirmar algo destructivo en un diálogo |
| `danger-ghost` | `bg-st-surface text-st-live-ink border border-st-live-line hover:bg-st-live-soft` | Soltar carta, Cancelar guía |
- Tamaños: `xs` h-7 · `sm` h-8 · `md` h-9 (por defecto) · `lg` h-10 · `icon` 36 · `icon-sm` 32.
- Presionado: `active:scale-[0.97]` (150 ms). Cargando: spinner 14 px en lugar del ícono, mismo ancho.
- **En filas** (v2.1): la acción de la fila = `secondary` (Copiar link, Generar guía, Empacar, Aceptar); lo demás =
  `ghost`. Un `primary` dentro de una lista solo si es una barra de selección («Preparar 4», «Copiar 3 links»).
  **Excepción del dueño (2026-12-20)**: en Generar guía, «Generar guía» va en `primary` en cada fila (es LA acción
  de esa pantalla) y «Corregir» / «Pedir datos» en `secondary` con su texto visible: nunca `ghost` (no parecían botones).
- **Seleccionado / prendido** (toggle, «solo repetidos», filtro activo): variante `gold` (o `StudioIconButton active`),
  NUNCA `primary`. La tinta es para actuar, no para decir «esto está elegido».

### 8.2 Campos — `StudioInput`, `StudioSearchInput`, `StudioSelect`, `StudioTextarea`, `StudioField`
- `h-9 rounded-st border border-st-border bg-st-surface px-3 text-sm text-st-ink placeholder:text-st-faint
  hover:border-st-subtle/40 shadow-st-xs`.
- Foco (todos los controles, `STUDIO_FOCUS`): `focus-visible:outline-none focus-visible:ring-[3px]
  focus-visible:ring-st-focus/35 focus-visible:border-st-gold`.
- Buscador: lupa 16 px `text-st-faint` a la izquierda; atajo `/` en un `kbd` a la derecha.
- `StudioField`: etiqueta `text-[13px] font-medium text-st-text`, ayuda `text-xs text-st-subtle`, error
  `text-xs text-st-live-ink` + borde `st-live-line`.
- Deshabilitado: `bg-st-muted text-st-faint cursor-not-allowed`.

### 8.3 Filtros y modos — `StudioChips` vs `StudioSegmented`
- **`StudioChips`** (v2.1) = **filtrar una lista** (etapa, canal, tipo, estado). Chips `h-8 rounded-full border px-3
  text-[13px]`; elegido `border-st-gold bg-st-raised font-semibold text-st-ink shadow-st-xs`; los demás
  `border-st-border text-st-subtle`. Conteo en mono (`count`), punto de color opcional (`dot`), `aria-pressed`.
  Mismas opciones que `StudioSegmented` (`{ value, label, count?, dot? }`), sin `size`. Si un conteo es 0 la opción se
  puede omitir (salvo «Todos»).
- **`StudioSegmented`** = **cambiar de vista o de modo** (Por comprador | Por carta, Tarjeta | Cartel, Oculta | Mini |
  Lista). Pista `bg-st-muted p-[3px] rounded-st gap-0.5`; opción `h-8 px-3.5 rounded-st-sm text-sm`; elegida
  `bg-st-surface text-st-ink font-semibold shadow-st-xs` (Noche: `bg-st-border`), la pastilla se desliza (200 ms). Va a
  la DERECHA de la barra de filtros.
- `StudioDivider` (raya vertical de 18 px) separa dos familias de chips o los chips de lo de la derecha.

### 8.4 Chips de estado — `StudioBadge`
- `h-6 px-2.5 rounded-md text-xs font-semibold` + tono: `bg-st-<estado>-soft text-st-<estado>-ink`.
- Tonos: `neutral` (`bg-st-muted text-st-text`), `live`, `success`→`ok`, `warning`→`warn`, `danger`→`live`, `info`,
  y `gold` (Mystery, destacado).
- Con punto: 7 px `bg-st-<estado>-dot`; solo `live` late.
- **Estado en una fila de trabajo** (Pendiente / Empacada): sin fondo, ícono o punto + texto en `-ink`, ancho fijo
  (112 px) para que las filas no bailen; el botón de al lado cambia (Empacar = `secondary`, Regresar = `ghost`).

### 8.5 Avisos — `StudioBanner` y `StudioAlerts`
- `StudioBanner`: compacto (v2.1) `rounded-st-md border px-3.5 py-2 text-[13px] leading-snug flex-wrap` +
  `bg-st-<estado>-soft border-st-<estado>-line text-st-<estado>-ink`. Ícono lucide a la izquierda, primera frase en
  **negrita** (qué pasa) y luego qué hacer; la acción (`StudioButton xs`) a la derecha.
- **`StudioAlerts`** (v2.1) cuando puede haber más de uno: `alerts={[{ key, tone, content, action? }]}` ordenados del
  más grave al menos (rojo → ámbar → azul). Enseña el primero en una línea y «+N avisos» / «Ver menos» para el resto.
  **Nunca** apilar 3+ `StudioBanner` sueltos.
- Lo que ya dice una píldora del encabezado (extensión vieja, OBS, en vivo) NO se repite como aviso en la vista.

### 8.6 Tarjetas — `StudioCard`, `StudioCardHeader`, `StudioCardBody`, `StudioCardFooter`
- `bg-st-surface border border-st-border rounded-st-lg overflow-hidden`; hover (solo si se puede tocar) con
  `shadow-st-card -translate-y-0.5` (250 ms) y en Noche el brillo dorado (`st-card-hover`, §10.2).
- Encabezado: avatar/ícono 38 px + título 15 px + metadatos 13 px `text-st-subtle` + acciones a la derecha;
  divisor `border-st-border-soft`.
- Filas: `px-[18px] py-2.5 border-b border-st-border-soft hover:bg-st-hover`; la última sin borde.
- Pie: `bg-st-muted/60 border-t border-st-border-soft`.

### 8.7 Cifras — `StudioStatStrip` (por defecto) y `StudioStat`
- **`StudioStatStrip`** (v2.1): UNA tarjeta con las cifras en fila separadas por divisores (`sm:flex`), `grid-cols-2`
  en celular. `items={[{ label, value, sub?, tone?: "ok" | "warn" | "live" | "gold" }]}`. Es la forma normal de poner
  3–6 números arriba de una vista.
- `StudioStat` (tarjeta suelta `rounded-st-md p-4`: etiqueta 13 px → cifra 30 px `tabular-nums` → nota 12 px) solo
  cuando la cifra es además un **filtro que se toca** (Pedidos). Elegida (v2.1): `border-st-gold bg-st-raised
  ring-[3px] ring-st-gold/15`, etiqueta en `text-st-gold-ink`.
- **Seleccionado en general** (tarjeta, carta, fila, cifra): borde oro + halo `ring-st-gold/15`. Nunca relleno de tinta.
- Entrada escalonada (`st-rise`, 60 ms entre cada una). La cifra que cambia hace un destello `st-gold-soft` de 600 ms.

### 8.8 Tablas — `StudioTable` + `STUDIO_TH` / `STUDIO_TD` / `STUDIO_TR`
- **Cuándo** (v2.1): si en la lista se comparan números entre filas (gastado, mensajes, vendido, órdenes), es tabla.
  En celular (`md:hidden`) la misma información vuelve a ser lista.
- `StudioTable` = tarjeta + `overflow-x-auto` + `<table>` con `minWidth` (720 por defecto). Encabezado con `STUDIO_TH`
  (`bg-st-muted/60 text-xs font-semibold text-st-subtle`), celdas `STUDIO_TD` (`px-3.5 py-2`), filas `STUDIO_TR`
  (divisor `border-st-border-soft`, hover `bg-st-hover`). Fila que abre algo: `cursor-pointer` + `onClick` y el nombre
  como `<Link>` real (para abrir en otra pestaña).
- Números a la derecha y en `tabular-nums`; códigos y lugares en mono.
- Listas por grupos (Historial por mes): una fila de encabezados de columna arriba de cada grupo (`md+`) y las celdas
  solo con el valor, sin repetir la etiqueta.

### 8.9 Vacío y cargando — `StudioEmpty`, esqueletos
- Vacío: ícono 32 px en un círculo `bg-st-muted`, título 15 px, una línea de ayuda y, si aplica, una acción.
- Cargando: esqueletos `bg-st-muted` con brillo que pasa (1.4 s), nunca spinners de página completa.

### 8.10 Cajones, menús y diálogos
- Cajón lateral (`VipDrawer`, `MergeDrawer`, paneles): `bg-st-raised`, borde izquierdo `st-border`, entra desde la
  derecha en 250 ms; fondo `bg-st-ink/30` (Marfil) o `bg-black/60` (Noche).
- Menú / popover: `bg-st-raised border border-st-border rounded-st-md shadow-st-pop p-1`; items `h-8 rounded-st-sm
  hover:bg-st-hover`.
- **Deshacer** (10 s, regla del dueño): toast abajo al centro, `bg-st-primary text-st-on-primary rounded-st
  shadow-st-pop`, con «Deshacer» como botón `font-semibold underline underline-offset-2` en el mismo color (el oro no
  da contraste sobre la luz de Noche).

---

## 9. Movimiento

| Nombre | Qué hace | Duración / curva |
|---|---|---|
| `st-rise` | Entrada de bloques: de `opacity 0, translateY(10px)` a su lugar | 500 ms `cubic-bezier(.2,.7,.2,1)` |
| `st-pulse` | Punto de «En vivo» | 1.6 s, infinito |
| hover de tarjeta | Sube 2 px + sombra (Marfil) / brillo dorado (Noche) | 250 ms |
| hover de fila / menú | Cambio de fondo | 150 ms |
| botón presionado | `scale(.97)` | 100 ms |
| cambio de modo | `background-color`, `color`, `border-color` del contenedor | 200 ms |

- Cada elemento tiene su aspecto final en su estilo; la animación solo dice de dónde viene (nada empieza oculto).
- `@media (prefers-reduced-motion: reduce)`: sin animaciones ni transiciones de movimiento.

---

## 10. Implementación técnica

### 10.1 Variables (en `app/globals.css`, capa `@layer base`)

Los valores van como canales RGB para que funcione la opacidad de Tailwind (`bg-st-ink/30`).

```css
[data-studio] {
  --st-canvas: 246 244 239;   --st-sidebar: 239 236 228;  --st-surface: 255 255 255;
  --st-raised: 255 255 255;   --st-muted: 239 236 228;    --st-hover: 250 248 243;
  --st-border: 228 222 210;   --st-border-soft: 239 235 227;
  --st-ink: 26 24 20;         --st-text: 62 58 51;        --st-subtle: 107 101 90;  --st-faint: 154 148 136;
  --st-primary: 26 24 20;     --st-on-primary: 246 244 239; --st-primary-hover: 46 42 35;
  --st-gold: 184 134 43;      --st-gold-ink: 138 97 16;   --st-gold-soft: 245 234 210; --st-on-gold: 26 20 5;
  --st-focus: 184 134 43;
  --st-live-ink: 176 33 58;   --st-live-soft: 252 232 234; --st-live-line: 243 199 205; --st-live-dot: 215 38 61;
  --st-ok-ink: 31 122 77;     --st-ok-soft: 227 244 234;   --st-ok-line: 191 227 205;   --st-ok-dot: 46 158 99;
  --st-warn-ink: 138 90 0;    --st-warn-soft: 251 240 217; --st-warn-line: 238 217 168; --st-warn-dot: 214 154 31;
  --st-info-ink: 31 95 153;   --st-info-soft: 229 240 250; --st-info-line: 195 220 242; --st-info-dot: 59 130 196;
  color-scheme: light;
}
[data-studio][data-studio-theme="noche"] {
  --st-canvas: 14 14 17;      --st-sidebar: 10 10 12;     --st-surface: 23 23 27;
  --st-raised: 30 30 35;      --st-muted: 30 30 35;       --st-hover: 28 28 33;
  --st-border: 42 42 49;      --st-border-soft: 34 34 40;
  --st-ink: 237 237 240;      --st-text: 201 201 209;     --st-subtle: 154 154 164; --st-faint: 110 110 120;
  --st-primary: 237 237 240;  --st-on-primary: 14 14 17;  --st-primary-hover: 255 255 255;
  --st-gold: 226 194 117;     --st-gold-ink: 226 194 117; --st-gold-soft: 43 38 24;  --st-on-gold: 26 20 5;
  --st-focus: 226 194 117;
  --st-live-ink: 255 138 150; --st-live-soft: 42 21 25;   --st-live-line: 90 38 48;   --st-live-dot: 255 107 122;
  --st-ok-ink: 74 222 155;    --st-ok-soft: 18 38 28;     --st-ok-line: 31 74 52;     --st-ok-dot: 74 222 155;
  --st-warn-ink: 247 194 92;  --st-warn-soft: 42 34 18;   --st-warn-line: 90 69 32;   --st-warn-dot: 247 194 92;
  --st-info-ink: 124 196 255; --st-info-soft: 18 31 44;   --st-info-line: 31 62 92;   --st-info-dot: 124 196 255;
  color-scheme: dark;
}
```

### 10.2 Tailwind (`tailwind.config.*` → `theme.extend`)

```js
const st = (v) => `rgb(var(--st-${v}) / <alpha-value>)`;
// colors:
st: {
  canvas: st("canvas"), sidebar: st("sidebar"), surface: st("surface"), raised: st("raised"),
  muted: st("muted"), hover: st("hover"), border: st("border"), "border-soft": st("border-soft"),
  ink: st("ink"), text: st("text"), subtle: st("subtle"), faint: st("faint"),
  primary: st("primary"), "on-primary": st("on-primary"), "primary-hover": st("primary-hover"),
  gold: st("gold"), "gold-ink": st("gold-ink"), "gold-soft": st("gold-soft"), "on-gold": st("on-gold"),
  focus: st("focus"),
  // + live/ok/warn/info con -ink, -soft, -line, -dot
},
// borderRadius:
"st-sm": "8px", st: "10px", "st-md": "12px", "st-lg": "14px",
// boxShadow:
"st-xs": "0 1px 2px rgb(var(--st-ink) / 0.06)",
"st-card": "0 10px 30px -12px rgb(var(--st-ink) / 0.25)",
"st-pop": "0 12px 32px -12px rgb(var(--st-ink) / 0.3)",
// fontFamily:
"st-sans": ["var(--font-geist-sans)", "system-ui", "sans-serif"],
"st-mono": ["var(--font-geist-mono)", "ui-monospace", "monospace"],
```

Clases de ayuda en `globals.css` (`@layer components`) para lo que cambia de FORMA entre modos, no solo de color:
`.st-nav-active` (fondo `st-raised` + ícono oro, igual en los dos modos), `.st-card-hover` (sombra vs. brillo
dorado), `.st-rise`, `.st-pulse`. Son las ÚNICAS reglas que miran `[data-studio-theme="noche"]`.

### 10.3 Raíz y sin parpadeo (`app/studio/layout.tsx`)

```tsx
<div data-studio className={`${GeistSans.variable} ${GeistMono.variable} font-st-sans antialiased
  bg-st-canvas text-st-ink selection:bg-st-gold-soft selection:text-st-ink`}>
  <script dangerouslySetInnerHTML={{ __html:
    `try{var t=localStorage.getItem("ohara-studio-theme")||"marfil";
    if(t==="sistema")t=matchMedia("(prefers-color-scheme: dark)").matches?"noche":"marfil";
    document.currentScript.parentElement.setAttribute("data-studio-theme",t)}catch(e){}` }} />
  <StudioShell>{children}</StudioShell>
</div>
```
- `suppressHydrationWarning` en ese `div`. Un hook `useStudioTheme()` (en `components/studio/ui`) lee y cambia el
  modo, escucha `prefers-color-scheme` cuando es «sistema» y actualiza el atributo.
- Portales (Radix, cajones, toasts) que se montan en `<body>`: envolver su contenido en un `div data-studio
  data-studio-theme={modo}` para que hereden los tokens.

---

## 11. Migración desde la v1 (zinc)

**Tabla de cambio** (de lo más usado a lo menos):

| v1 | v2 |
|---|---|
| `bg-zinc-50` (fondo) | `bg-st-canvas` |
| `bg-white` (tarjeta, input) | `bg-st-surface` |
| `bg-zinc-50/80`, `bg-zinc-100/70` (sidebar, pistas) | `bg-st-sidebar` / `bg-st-muted` |
| `bg-zinc-100`, `bg-zinc-200` (chips, pistas) | `bg-st-muted` |
| `hover:bg-zinc-50`, `hover:bg-zinc-100` | `hover:bg-st-hover` |
| `border-zinc-200`, `border-zinc-200/80` | `border-st-border` |
| `border-zinc-100`, `divide-zinc-100` | `border-st-border-soft`, `divide-st-border-soft` |
| `border-zinc-300`, `border-zinc-400` | `border-st-subtle/40` |
| `text-zinc-950`, `text-zinc-900` | `text-st-ink` |
| `text-zinc-800`, `text-zinc-700` | `text-st-text` |
| `text-zinc-600`, `text-zinc-500` | `text-st-subtle` |
| `text-zinc-400`, `text-zinc-300` | `text-st-faint` (solo decorativo; si es texto que se lee → `text-st-subtle`) |
| `bg-zinc-900 text-white`, `bg-zinc-800` | `bg-st-primary text-st-on-primary`, `hover:bg-st-primary-hover` |
| `ring-zinc-900/10…15`, `border-zinc-900` (foco/activo) | `ring-st-focus/35`, `border-st-gold` |
| `bg-rose-50 text-rose-700 border-rose-200` | `bg-st-live-soft text-st-live-ink border-st-live-line` |
| `bg-emerald-50 text-emerald-700 border-emerald-200` | `bg-st-ok-soft text-st-ok-ink border-st-ok-line` |
| `bg-amber-50 text-amber-800 border-amber-200` | `bg-st-warn-soft text-st-warn-ink border-st-warn-line` |
| `bg-sky-50 text-sky-700 border-sky-200` | `bg-st-info-soft text-st-info-ink border-st-info-line` |
| `bg-rose-500`/`emerald-500`/`amber-500`/`sky-500` (puntos) | `bg-st-live-dot` / `st-ok-dot` / `st-warn-dot` / `st-info-dot` |
| `rounded-lg` (controles), `rounded-xl` (tarjetas) | `rounded-st`, `rounded-st-lg` |

**Estado (2026-12-20)**: las 5 fases están hechas en la rama `feat/studio-marfil` (todas las vistas de Studio en tokens,
revisadas en Marfil, Noche y a 390 px). El modo se elige en Ajustes → General → Apariencia o con la luna de arriba.

**Fases**
1. **Base**: tokens (§10.1–10.2), paquete `geist`, raíz con `data-studio` + script de modo, `useStudioTheme`.
   Aún no se ve distinto salvo la letra.
2. **Primitivas** (`components/studio/ui/*`): botones, campos, segmentado, chips, avisos, tarjetas, cifras, vacío.
   Desde aquí todo lo que usa primitivas ya sale en Marfil y en Noche.
3. **Marco**: `StudioShell` (barra lateral agrupada, barra de arriba, botón de modo, barra de abajo en celular) +
   `lib/studio/nav.ts` (`group`).
4. **Secciones**, una por PR, con la tabla de cambio: Pedidos → Clientes → Mystery → Generar guía → Historial →
   Ranking → Archivos → Muse → Ajustes → En vivo (la mesa de control al final: se prueba fuera del aire).
5. **Limpieza**: buscar `zinc-`, `rose-`, `emerald-`, `amber-`, `sky-` y hex sueltos dentro de las vistas de Studio
   (`rg "zinc-|#[0-9a-fA-F]{6}" components/studio app/studio …`); lo que quede debe ser color de dominio (§2).

Cada fase se revisa en los dos modos y a 390 px de ancho antes de subirla.

---

## 12. Lista para revisar una vista

- [ ] Sin `zinc-*`, sin `dark:`, sin hex sueltos: solo tokens `st-*` (salvo colores de dominio).
- [ ] Se ve bien en **Marfil** y en **Noche** (contraste ≥ 4.5:1 en texto que se lee).
- [ ] Una sola acción `primary` por pantalla; en filas `secondary`/`ghost`; el oro solo marca ubicación o lo destacado.
- [ ] Sigue la anatomía de §6.1: control → avisos → cifras → barra de filtros → contenido.
- [ ] Sin título, pestañas ni «← Volver» propios (los da el encabezado).
- [ ] Filtros = `StudioChips` con conteo; `StudioSegmented` solo para vista/modo; todo en UNA barra.
- [ ] Seleccionado = borde oro + halo (o variante `gold`), nunca relleno de tinta.
- [ ] Avisos con `StudioAlerts` (uno visible + «+N avisos»); nada que ya diga una píldora del encabezado.
- [ ] Cifras en `StudioStatStrip`; números comparables en `StudioTable`.
- [ ] Estados con su color y con texto o ícono (nunca solo color).
- [ ] Sin `<h1>` propio; arranca con su barra de herramientas o su área de trabajo.
- [ ] Números en `tabular-nums`; códigos, lugares y horas en mono.
- [ ] Botones reales (`<button>`, `<a href>`), `aria-label` en botones de solo ícono, foco visible.
- [ ] A 390 px: nada se corta, filas con `flex-wrap`, tablas con scroll, toques ≥ 44 px.
- [ ] Animaciones cortas y apagadas con `prefers-reduced-motion`.
- [ ] Nada de «Guardar»: se guarda solo.
