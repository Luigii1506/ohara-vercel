# Ohara Studio — Design System Standard

> Guía única de diseño para todas las vistas dentro de `/studio/*`.
> Inspirada en **Linear, Vercel (Geist) y shadcn/ui**: neutra, acromática, precisa, con bordes de `1px` y aprovechamiento total del espacio.

---

## 1. Principios (No Negociables)

1. **Una sola app, un solo lenguaje**: Todas las rutas de `/studio/*` comparten paleta, tipografía, alturas de control, radios y encabezados.
2. **Acromático por defecto**: Negro/zinc (`zinc-900`) para la acción principal; el color se reserva **exclusivamente** para estados semánticos (En vivo, OK, Alerta, Error) o datos propios del dominio (colores de opciones de encuesta/break).
3. **Cero fondos beige ni cambios bruscos de tema**: Nunca usar `#f0ecdc`, `#f2eede`, ni bloques `bg-neutral-950` de página completa dentro de `/studio`.
4. **Cero encabezados duplicados**: `StudioShell` es dueño del título de sección y las pestañas principales (`h-12`). Las vistas **no repiten `<h1>`**; arrancan directo con su `StudioToolbar` o área de trabajo.
5. **Aprovechar el espacio real**: En escritorio las vistas de trabajo usan todo el ancho (`max-w-[1440px]` por defecto o `full` en split workspaces). Nunca encerrar tablas, listas de ventas o clientes en `max-w-3xl`.

---

## 2. Paleta de Colores (Escala Neutral `zinc`)

| Rol | Clase Tailwind | Uso |
|---|---|---|
| **Canvas (fondo de app)** | `bg-zinc-50` | Fondo general de `/studio` y paneles de trabajo |
| **Superficie (tarjetas / barras)** | `bg-white` | Cards, header, toolbar, inputs, listas |
| **Superficie sutil / Sidebar** | `bg-zinc-50/80` o `bg-zinc-100/70` | Sidebar, footers de tarjeta, pistas de segmented control |
| **Borde estándar** | `border-zinc-200` | Tarjetas, headers, divisores, inputs |
| **Borde sutil / divisor interno** | `border-zinc-100` o `divide-zinc-100` | Filas internas de listas/tablas |
| **Texto primario** | `text-zinc-950` | Títulos, valores KPI, nombres |
| **Texto secundario** | `text-zinc-600` | Descripciones, labels, metadata |
| **Texto apagado** | `text-zinc-500` / `text-zinc-400` | Placeholders, horas, contadores secundarios |
| **Acción primaria** | `bg-zinc-900 text-white hover:bg-zinc-800` | Botón principal, estado activo fuerte |
| **Acción secundaria** | `bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950` | Botones secundarios, filtros |

### Estados Semánticos (solo para feedback y estado)

| Estado | Texto / Dot | Fondo / Borde |
|---|---|---|
| **Live / Error / Destructivo** | `text-rose-700` / `bg-rose-500` | `bg-rose-50 border-rose-200` |
| **OK / Conectado / Éxito** | `text-emerald-700` / `bg-emerald-500` | `bg-emerald-50 border-emerald-200` |
| **Advertencia / Atención** | `text-amber-800` / `bg-amber-500` | `bg-amber-50 border-amber-200` |
| **Info / En curso** | `text-sky-700` / `bg-sky-500` | `bg-sky-50 border-sky-200` |

---

## 3. Tipografía, Alturas y Geometría

- **Fuente**: `Inter` (aplicada en `app/studio/layout.tsx`) con `antialiased`.
- **Números**: `tabular-nums` obligatorio en precios, contadores, relojes, porcentajes y badges numéricos.
- **Pesos**: Preferir `font-medium` (500) y `font-semibold` (600). Evitar abusar de `font-black` (solo en cifras hero muy grandes).

### Alturas de Control (Estrictas)

| Control | Altura | Radio |
|---|---|---|
| Top bar de `StudioShell` | `h-12` (48px) | — |
| Workspace sub-bar (En vivo / Rail) | `h-11` (44px) | — |
| Botón / Input / Select / Search estándar | `h-9` (36px) | `rounded-lg` |
| Botón / Segmented / Toolbar compacto | `h-8` (32px) | `rounded-lg` |
| CTA principal destacada (ej. Despachar) | `h-10` (40px) | `rounded-lg` |
| Tarjetas, paneles, banners, popovers | — | `rounded-xl` |
| Badges y status pills | `h-6` / `h-7` | `rounded-md` o `rounded-full` |

> **Prohibido**: `rounded-3xl`, inputs/selects `rounded-full`, sombras fuertes `shadow-xl` en tarjetas normales, o mezclar alturas `h-10`/`h-11`/`h-12` en la misma fila.

---

## 4. Layout y Espaciado

- **Páginas estándar** (`StudioPage`): `w-full max-w-[1440px] mx-auto px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-4`
- **Formularios / Ajustes** (`StudioPage size="narrow"`): `max-w-4xl`
- **Workspaces divididos** (`/studio/en-vivo`, `/studio/en-vivo/escaner`): `flex-1 min-h-0 w-full` sin padding exterior extra; paneles separados por `border-zinc-200`.
- **Padding de tarjetas**: `p-4` (compacto / rail) o `p-5` (principal).
- **Alineación de barras**: En vistas divididas (como `/studio/en-vivo`), el header de la columna izquierda y el de la columna derecha comparten exactamente `h-11 border-b border-zinc-200 bg-white` para formar una sola línea continua.

---

## 5. Primitivas Compartidas (`@/components/studio/ui`)

Todas las vistas nuevas o refactorizadas deben importar sus controles desde `@/components/studio/ui`:

- **Contenedores**: `StudioPage`, `StudioToolbar`, `StudioCard`, `StudioCardHeader`, `StudioCardBody`, `StudioCardFooter`
- **Navegación**: `StudioTabs` (subrayado), `StudioSegmented` (selector segmentado)
- **Controles**: `StudioButton`, `StudioIconButton`, `StudioInput`, `StudioSearchInput`, `StudioSelect`, `StudioTextarea`, `StudioField`
- **Feedback y datos**: `StudioBadge`, `StudioBanner`, `StudioStat`, `StudioEmpty`
