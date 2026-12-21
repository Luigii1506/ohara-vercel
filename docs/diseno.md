# OHARA --- Sistema de diseño

## Dirección visual

**Concepto:** premium editorial + tecnología moderna.

OHARA debe sentirse como una plataforma especializada en coleccionismo:
confiable, contemporánea, elegante y fácil de usar. La interfaz debe dar
protagonismo a las cartas y al contenido, no a la decoración.

### Paleta de colores

  Uso               Color         HEX
  ----------------- ------------- -----------
  Principal         Azul marino   `#102642`
  Fondo principal   Gris azulado  `#F4F6F9` (antes crema `#F3EFE4`; cambio del 2026-12-21)
  Acento            Dorado        `#E9B83F`
  Superficies       Blanco        `#FFFFFF`
  Texto principal   Carbón        `#20252D`

**Uso recomendado:** - Gris azulado suave para el fondo general (la «hoja» que sube redondeada bajo la banda azul). - Azul marino para
navegación, identidad y acciones principales. - Blanco para cards,
tablas y superficies de contenido. - Dorado solo para acciones
comerciales importantes y detalles destacados. - Carbón para texto y
elementos de alto contraste.

No utilizar dorado en todos los botones ni como color decorativo
dominante.

## Tipografía

**Familia principal: Plus Jakarta Sans.**

Usar una sola familia tipográfica en toda la plataforma para mantener
consistencia.

  Elemento                  Peso
  ----------------------- ------
  Títulos principales        700
  Títulos de sección         700
  Subtítulos                 600
  Botones                    600
  Texto normal               400
  Etiquetas y metadatos      500
  Precios                    700

Características: - Geométrica y ligeramente redondeada. - Moderna y
legible. - Evitar fuentes excesivamente redondas, infantiles o
rígidas. - Usar cifras tabulares para precios, cantidades y
estadísticas.

## Botones

Los botones deben ser rectangulares con esquinas ligeramente
redondeadas. Evitar el estilo píldora como patrón general.

### Variantes

**Primario** - Fondo: `#102642` - Texto: `#FFFFFF` - Uso: acción
principal de cada pantalla.

**Secundario** - Fondo: `#F3EFE4` - Texto: `#102642` - Borde:
`#D9D5CC` - Uso: acciones alternativas.

**Acento** - Fondo: `#E9B83F` - Texto: `#102642` - Uso: acciones
comerciales destacadas, como "Comprar ahora". Usar con moderación.

**Terciario** - Sin fondo. - Texto: `#102642` - Uso: cancelar, volver o
acciones de baja prioridad.

### Dimensiones y comportamiento

-   Altura: 40--44 px.
-   Radio: 8--10 px.
-   Padding horizontal: 16--20 px.
-   Peso tipográfico: 600.
-   Hover: cambio sutil de luminosidad.
-   Transiciones discretas y rápidas.
-   Estados disabled claramente diferenciados.

## Tablas

**Estilo:** minimalista, editorial y orientado a datos.

-   Encabezados pequeños, grises y semibold.
-   Filas de 56--64 px cuando incluyen imágenes.
-   Separadores horizontales sutiles.
-   Sin bordes verticales.
-   Hover con fondo ligeramente más oscuro que la superficie.
-   Precios y cantidades alineados a la derecha.
-   Estados representados con badges discretos.
-   Mantener suficiente espacio entre columnas.

En móvil, convertir las tablas complejas en filas tipo tarjeta. No
comprimirlas hasta volverlas ilegibles.

## Cards y contenedores

### Cards de cartas

-   Fondo blanco.
-   Imagen de la carta como protagonista.
-   Borde muy sutil.
-   Radio: 10--12 px.
-   Información organizada y fácil de escanear.
-   Evitar sombras fuertes.

### Cards de dashboard

-   Fondo blanco o crema, según la jerarquía.
-   Espaciado amplio.
-   Sombra prácticamente imperceptible.
-   Radio: 12 px.

## Inputs, filtros y badges

  Componente          Especificación
  ------------------- ---------------------
  Inputs              Altura de 44--48 px
  Inputs y selects    Radio de 8 px
  Filtros activos     Azul marino
  Filtros inactivos   Fondo crema
  Badges              Radio de 6 px
  Modales             Radio de 14 px
  Tooltips            Oscuros y discretos

Los filtros deben facilitar la búsqueda por colección, rareza, precio,
edición, idioma y condición de las cartas.

## Bordes y espaciado

### Radios

  Elemento             Radio
  ------------------ -------
  Inputs y botones      8 px
  Cards                12 px
  Modales              14 px
  Badges                6 px

### Espaciado

  Uso                          Espaciado
  -------------------------- -----------
  Entre elementos pequeños          8 px
  Entre componentes                16 px
  Entre secciones              24--32 px

Mantener un sistema consistente de espaciado en todas las pantallas.

## Qué evitar

-   Fuentes excesivamente redondas o infantiles.
-   Botones en forma de píldora por todas partes.
-   Gradientes morados, azules o rosas usados como decoración.
-   Sombras pronunciadas.
-   Dorado en todos los botones.
-   Demasiados colores para representar estados.
-   Bordes alrededor de absolutamente todos los elementos.
-   Animaciones que distraigan de las cartas.
-   Cards excesivamente redondeadas o con demasiados efectos.

## Resumen de decisiones

  Elemento     Decisión
  ------------ -----------------------------------
  Identidad    Premium editorial
  Tipografía   Plus Jakarta Sans
  Forma        Geométrica ligeramente redondeada
  Botones      Rectangulares, radio de 8 px
  Cards        Radio de 12 px
  Tablas       Minimalistas, separadores sutiles
  Inputs       Limpios, radio de 8 px
  Badges       Compactos, radio de 6 px
  Colores      Azul marino + crema + dorado
  Sombras      Muy sutiles
  Espaciado    Generoso y consistente

## Principio rector

OHARA debe sentirse premium por su composición, tipografía, fotografía
de las cartas y consistencia, no por llenar la interfaz de dorado o
efectos visuales.

La meta es construir un sistema visual reconocible, accesible y
suficientemente atemporal para seguir funcionando durante los próximos
años.
