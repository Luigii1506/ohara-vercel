# Noir & Oro — diseño de la web pública de Ohara

> **Colores, letra y formas: REEMPLAZADOS por el Tema Ohara** (dueño 2026-12-20, `docs/diseno.md`: azul marino + crema +
> dorado, Plus Jakarta Sans, botones rectangulares de 8 px). Lo de abajo sobre colores, Bricolage/Space Mono y píldoras ya
> no aplica; la regla de «dos versiones de cada cosa» (celular / escritorio) y la estructura de piezas siguen vigentes.

> Decisión del dueño (2026-12-20): la web pública (cartas, carpetas, proxies, tienda y lo demás que ve la gente)
> pasa al diseño **Noir & Oro**, con **modo claro «Marfil»** y **modo oscuro «Noche»**, *mobile first* y
> **cada pieza con su versión de celular y su versión de escritorio**. Studio tiene su propio sistema
> (`docs/STUDIO_DESIGN_SYSTEM.md`, rama `feat/studio-marfil`); los dos comparten la familia marfil / tinta / oro.
> Propuesta visual aprobada: lienzo «Ohara: A vs D en tus secciones» (opción A).

Rama de trabajo: `feat/noir-oro` (sale de `feat/carpetas-compartidas`, así ya trae las pestañas y las carpetas
compartidas). Al final se une con la rama de Studio y, después, se hace la limpieza de «una sola letra».

---

## 1. La regla de oro: dos versiones de cada cosa

Un elemento que se ve bien en celular casi nunca es el mismo que se ve bien en escritorio. **Todo** (modales, filtros,
tarjetas, menús, barras de acciones, tablas, visores) se diseña dos veces:

| Pieza | Celular (< 768 px) | Escritorio (≥ 768 px) |
|---|---|---|
| Navegación | Barra superior compacta + **barra de pestañas abajo** (al alcance del pulgar) | Barra superior completa con enlaces |
| Modal / confirmación | **Hoja que sube desde abajo** (bottom sheet), con jalador, cierra deslizando o con ✕ | Diálogo centrado con fondo difuminado |
| Filtros | Hoja de pantalla completa con «Ver N cartas» fijo abajo | Panel lateral fijo (o popover por filtro) |
| Lista de cartas | 3 columnas, precio primero | 5–8 columnas, hover con brillo y vista rápida |
| Tarjetas de carpeta | Lista de una columna, toda la tarjeta se toca, ⋯ para el resto | Cuadrícula de 2–4 columnas con acciones visibles al pasar el mouse |
| Barra de acción (Generar PDF, Pagar…) | Fija abajo, sobre la barra de pestañas | En el panel lateral o en la barra superior de la sección |
| Menús (⋯) | Hoja de acciones | Menú desplegable |
| Tablas | Tarjetas apiladas | Tabla de verdad |

### Cómo se escribe en el código

- **Breakpoint único para el cambio de forma: `md` (768 px).** `lg`/`xl` solo agregan columnas o espacio, nunca cambian la forma.
- Componentes de **forma distinta**: carpeta del componente con `Thing.tsx` (elige), `Thing.mobile.tsx` y
  `Thing.desktop.tsx`. `Thing.tsx` no tiene lógica de negocio: recibe los mismos datos y los pasa a los dos.
  - Lo que se ve al cargar la página (barras, listas): se renderizan los dos y se esconde uno con CSS
    (`md:hidden` / `hidden md:flex`). Así no hay saltos ni errores de hidratación.
  - Lo que se abre al tocar (modales, hojas, menús): `useIsDesktop()` (`components/oh/useMedia.ts`) elige uno al abrir.
- Componentes de **misma forma** que solo cambian de tamaño (botón, chip, insignia): uno solo, con clases responsivas.
- Primitivas en `components/oh/`: `Sheet` (celular) + `Dialog` (escritorio) se juntan en `ResponsiveModal`; `ActionMenu`
  (hoja en celular, desplegable en escritorio); `FilterSurface` (hoja completa / panel lateral).

## 2. Colores (tokens `oh-*`)

Variables CSS en canales RGB (para que funcione la opacidad de Tailwind: `bg-oh-gold/20`). Viven en `:root` (Marfil) y
`:root[data-theme="noche"]` (Noche). **Prohibido en vistas nuevas**: `zinc-*`, `slate-*`, `gray-*`, `dark:` y hex sueltos.

| Token | Marfil (claro) | Noche (oscuro) | Para qué |
|---|---|---|---|
| `oh-bg` | `#FAF7F0` | `#0B0A0D` | Fondo de la página |
| `oh-surface` | `#FFFFFF` | `#15131A` | Tarjetas, barras |
| `oh-raised` | `#FFFFFF` | `#1D1A22` | Hojas, menús, popovers |
| `oh-muted` | `#F1ECE2` | `#1F1C25` | Pistas de pestañas, rellenos suaves |
| `oh-border` | `#E6DFD2` | `#2A2631` | Bordes (1 px) |
| `oh-ink` | `#17140C` | `#F4EFE6` | Texto principal |
| `oh-subtle` | `#625B4E` | `#A39E93` | Texto secundario (pasa AA) |
| `oh-faint` | `#8E8676` | `#6F6A62` | Solo decorativo / deshabilitado (no para leer) |
| `oh-primary` | `#17140C` (tinta) | `#E2C275` (oro) | Acción principal |
| `oh-on-primary` | `#FAF7F0` | `#17140C` | Texto sobre la acción principal |
| `oh-gold` | `#E2C275` | `#E2C275` | Oro de relleno (insignias, brillos) |
| `oh-gold-ink` | `#7A5C14` | `#E2C275` | Oro como TEXTO (precios, «estás aquí») |
| `oh-gold-soft` | `#F4E7C4` | `#2B2618` | Fondo de lo elegido (chips activos, pestaña activa) |
| `oh-on-gold` | `#17140C` | `#17140C` | Texto sobre oro |
| `oh-live` / `-soft` | `#B42335` / `#FBE6E8` | `#FF8A98` / `#2A1519` | Vendida, en vivo, error |
| `oh-ok` / `-soft` | `#1F7A4D` / `#E3F4EA` | `#4ADE9B` / `#12261C` | Pagada, disponible |
| `oh-warn` / `-soft` | `#8A5A00` / `#FBF0D9` | `#F7C25C` / `#2A2212` | Por empacar, revisión |

Reglas: el oro claro (`#E2C275`) **nunca** es texto sobre fondo claro (no se lee); para eso está `oh-gold-ink`.
Tinta = acción en claro, oro = acción en oscuro. Los colores de estado siempre con su fondo suave.

## 3. Letra

- **Una sola familia: Bricolage Grotesque** (la de la propuesta «Neón Live»; decisión del dueño 2026-12-20: Fraunces
  «está muy feo»). Títulos `font-oh-display` = Bricolage cargada SOLO en 700/800 (un título sin peso sale grueso);
  texto `font-oh-sans` = Bricolage completa con tamaño óptico (es la letra del `<body>` público).
- **Space Mono** para códigos de carta (OP12-041), precios y cantidades, con `tabular-nums`. `font-oh-mono` (pesos 400/700:
  `font-medium` se ve 400 y `font-semibold` 700).
- Se cargan en `app/layout.tsx` (`--font-oh-display`, `--font-oh-sans`, `--font-oh-mono`); Studio sigue en Geist.
- **Logo**: SIEMPRE el de siempre (`public/assets/images/LOGO_OHARA.svg`, el «⊗HARA»; dueño 2026-12-20), con
  `<OharaLogo />` (`components/oh/OharaLogo.tsx`: máscara pintada con el color del texto, sirve en Marfil y Noche). Nunca
  «OHARA.» escrito con letra.
- Tamaños celular: texto 15–16 px, secundarios 13–14 px, mínimo 12 px (códigos). Inputs ≥ 16 px (iOS no hace zoom).

## 4. Forma

- Radios: tarjetas `rounded-2xl` (16 px), mosaicos e imágenes `rounded-xl`/`rounded-[10px]`, botones, chips e inputs **píldora** (`rounded-full`).
- Bordes de 1 px `border-oh-border`. Sombras: en Marfil una sombra suave; en Noche no hay sombra, hay **brillo dorado** al pasar el mouse.
- Toques ≥ 44 px (chips 40 px de alto, con área de toque ≥ 44 px). Espaciado de 4 en 4.
- Íconos: `lucide-react`, trazo 2, 18–20 px. Nunca emojis como íconos.

## 5. Movimiento (que se sienta premium)

- Curva única `--oh-ease: cubic-bezier(.2,.7,.2,1)`; duraciones 150 (presionar), 250 (hover/cambios), 450 (entradas).
- **Entrada de página**: `oh-rise` (sube 12 px + aparece), escalonada 40 ms por elemento en listas (máx. 12).
- **Hover de carta (escritorio)**: sube 6 px, brillo que cruza la carta (`oh-sheen`), sombra dorada en Noche.
- **Presionar (celular)**: `scale(.97)` 150 ms; nada de hover en pantallas táctiles (`@media (hover: hover)`).
- **Hojas**: suben con resorte (`oh-sheet-in` 380 ms), fondo se difumina. **Diálogos**: aparecen con escala .96 → 1.
- **Cambio de tema**: transición de colores de 250 ms solo durante el cambio (`oh-theme-fade`).
- **Cargando**: esqueletos con brillo suave (`oh-shimmer`), nunca spinners solos en listas.
- Todo se apaga con `prefers-reduced-motion: reduce`. Nada se mueve solo en bucle salvo el punto «en vivo».

## 6. Modo claro / oscuro

- `data-theme="marfil" | "noche"` en `<html>`; preferencia del usuario en `localStorage["ohara-theme"]` (`marfil`,
  `noche` o `system`, por defecto `system`). Script en `<head>` antes de pintar (sin parpadeo); `ThemeProvider` lo mantiene.
- `<meta name="theme-color">` cambia con el tema (barra del navegador del celular).
- Los componentes shadcn (dialog, popover, select…) siguen el tema: sus variables se sobrescriben en Noche
  **fuera de Studio** (`body:not([data-studio])`). Studio sigue con su propio tema.
- Botón de tema: en la barra superior (celular y escritorio) y en «Más».

## 7. Plan por fases

Cada fase se prueba en celular (390 px) y escritorio (1280 px), en Marfil y en Noche, antes de pasar a la siguiente.

| Fase | Qué | Estado |
|---|---|---|
| **F0 Fundamentos** | Tokens, letras, tema + script sin parpadeo, animaciones, `useIsDesktop`, primitivas `components/oh/` (Button, IconButton, Chip, Segmented, SearchField, Surface, Badge, Skeleton, Sheet, Dialog, ResponsiveModal, ActionMenu, PageHeader, ThemeToggle) | Hecho |
| **F1 Marco** | `NavBar` nuevo: escritorio (barra completa) + celular (barra compacta + pestañas abajo + hoja «Más» con región, idioma, redes, admin). Fondo `oh-bg` en `ClientLayout` | Hecho |
| **F2 Lista de cartas** `/card-list` | Encabezado, buscador, chips de filtros activos, filtros (hoja / panel), orden, cuadrícula (celular 3 col / escritorio 5–8), mosaico de carta, detalle de carta (hoja / diálogo), alternas, esqueletos | Hecho (falta revisar el detalle de carta nuevo) |
| **F3 Carpetas** `/lists`, `/lists/[id]`, crear, agregar cartas | Pestañas, invitaciones, tarjeta de carpeta (lista / cuadrícula), compartir, vista de carpeta (páginas, cuadrícula, lista), visor de carta, carrito y «Mis compras», panel «Ventas» | Hecho («Agregar cartas», historial y reporte incluidos) |
| **F4 Proxies** `/proxies` | Catálogo, selección con ×N, barra «Generar PDF» (abajo / lateral), vista previa | Hecho |
| **F5 Tienda** `/tienda` | Encabezado, ranking, accesos, carpetas a la venta, Mystery, preguntas | Hecho (el kit de la tienda ya pinta /compras, /intercambios y /envio con tokens) |
| **F6 Secundarias** | `/compras`, `/intercambios`, `/mystery`, `/master-sets` (Cameos), `/login` + `LoginModal`, `/pago`, 404 / sin conexión / sin permiso | Hecho, incluido `/envio` (`AddressFields`/`AddressSummary` con `look="public"`; Studio sigue con su aspecto), `StoreCard` (`look="public"` en la vista «Descripción»), avisos, esqueletos y consignatarios. Falta: el PDF del reporte (sigue en inglés) |
| **F7 Cierre** | Revisión de contraste y movimiento, Lighthouse en celular, unir con `feat/studio-marfil`, una sola letra | Pendiente |

### Notas de lo que ya se hizo

- **Alcance (dueño 2026-12-20): SOLO lo que sale en el menú** (Cartas, Carpetas, Tienda, Proxies y «Más»: Mis compras,
  Intercambios, Mi dirección, Mystery, Cameos). Las páginas ocultas (deckbuilder, decks, eventos, torneos, colección,
  mercado, productos, logs, simulador, escáner…) se quedan como están.
- `/admin` va siempre en Marfil (`ThemeProvider paused`, el script de tema la salta y no se muestra el botón de modo):
  son herramientas internas con su estilo de siempre.
- **/tienda → Carpetas** (dueño 2026-12-20: «está horrible»): celular = lista de una columna (`FolderRow`: mini portada,
  nombre, cuántas cartas, «desde $X», flecha; 4 + «Ver las N» si hay 6 o más); escritorio = cuadrícula de portadas
  (`FolderTile`). La portada (`FolderCover`) es una carpeta de verdad: color de la carpeta, lomo con argollas, rejilla de
  micas y las cartas más caras en abanico. Accesos (Mis compras, Intercambios, Mi dirección) = renglones en celular.
- Ojo: `app/globals.css` trae `p { all: unset }` (todo `<p>` es inline): un `<p>` con márgenes o `max-w-*` necesita `block`.

- `BaseDrawer` ya es oscuro en Noche. Los ~35 lugares que lo usan y aún traen `bg-white`/`text-slate-*` adentro se
  arreglan en su fase; mientras, en Noche alguno puede verse con poco contraste.
- Studio/overlay: `ClientLayout` quita `data-theme` al entrar navegando (sin recargar), para que Studio no se quede en Noche.
- Pendiente para `components/oh/`: un interruptor (switch) propio y título opcional en `ActionMenu` de escritorio.
- `components/ListCard.tsx` no se usa en ningún lado (se puede borrar).
- `/card-list/[id]` es una página vieja: lee `/api/admin/cards` (solo ADMIN), su detalle trae textos de ejemplo fijos y
  solo la ligan 3 enlaces de `/admin/limitless-sync` (con id de carta, no de set). No se rediseñó: candidata a borrar.

### Al unir con Studio (`feat/studio-marfil`)

- Los dos agregan `geist` a `package.json` (misma línea → sin conflicto) y bloques al final de `app/globals.css` y a
  `tailwind.config.ts` (conflictos triviales: quedarse con los dos bloques).
- Studio usa `--st-*` dentro de `[data-studio]`; lo público usa `--oh-*`. No se pisan.

## 8. Lista para revisar cada pantalla

- [ ] Celular 390 px y escritorio 1280 px, Marfil y Noche.
- [ ] Nada de `zinc/slate/gray`, `dark:` ni hex sueltos en lo nuevo.
- [ ] Modales/filtros/menús: hoja en celular, diálogo/panel/desplegable en escritorio.
- [ ] Toques ≥ 44 px, inputs ≥ 16 px, contraste AA.
- [ ] Animación de entrada + hover (escritorio) + presionar (celular), y todo apagado con «reducir movimiento».
- [ ] Esqueletos al cargar; estados vacíos con texto claro y una acción.
